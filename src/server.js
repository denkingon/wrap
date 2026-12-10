'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');
const QRCode = require('qrcode');
const { Game } = require('./game');

const ROOT = path.join(__dirname, '..');

function loadShowFile(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function lanAddress() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) return a.address;
  }
  return 'localhost';
}

function createServer(opts = {}) {
  const port = opts.port ?? Number(process.env.PORT || 3000);
  const hostKey = opts.hostKey || process.env.HOST_KEY || crypto.randomBytes(4).toString('hex');
  const showFile = opts.showFile || process.env.SHOW_FILE ||
    (fs.existsSync(path.join(ROOT, 'content/show.local.json'))
      ? path.join(ROOT, 'content/show.local.json')
      : path.join(ROOT, 'content/show.json'));
  const game = opts.game || new Game(loadShowFile(showFile));
  let publicUrl = opts.publicUrl || process.env.PUBLIC_URL || null;

  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, { cors: { origin: false }, pingInterval: 10000, pingTimeout: 8000 });

  app.disable('x-powered-by');
  app.set('trust proxy', true);
  app.use(express.static(path.join(ROOT, 'public'), { extensions: ['html'] }));
  app.use('/media', express.static(path.join(ROOT, 'content/media')));

  const isHost = (k) => typeof k === 'string' && k.length > 0 &&
    k.length === hostKey.length && crypto.timingSafeEqual(Buffer.from(k), Buffer.from(hostKey));

  function joinUrl(req) {
    if (publicUrl) return publicUrl.replace(/\/$/, '') + '/';
    // If the screen was opened through a tunnel/public host, use that same address.
    const h = req && req.get('host');
    if (h && !/^(localhost|127\.|\[::1\])/.test(h)) return `${req.protocol}://${h}/`;
    return `http://${lanAddress()}:${server.address() ? server.address().port : port}/`;
  }

  app.get('/api/join-info', async (req, res) => {
    const url = joinUrl(req);
    const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
    res.json({ url, svg });
  });

  app.get('/api/results', (req, res) => {
    if (!isHost(req.query.key)) return res.status(403).json({ error: 'forbidden' });
    res.json(game.exportResults());
  });

  app.get('/healthz', (req, res) => res.send('ok'));

  // ---------- broadcasting ----------
  let pending = null;
  function broadcast() {
    if (pending) return;
    pending = setTimeout(() => {
      pending = null;
      io.to('host').emit('state', game.hostView());
      for (const [, sock] of io.of('/').sockets) {
        if (sock.data.role === 'player') sock.emit('state', game.playerView(sock.data.playerId));
      }
    }, 60);
  }

  const timer = setInterval(() => {
    if (game.tick()) broadcast();
  }, 250);

  io.on('connection', (socket) => {
    const auth = socket.handshake.auth || {};

    if (auth.role === 'host') {
      if (!isHost(auth.key)) {
        socket.emit('auth_error', 'bad_key');
        return socket.disconnect(true);
      }
      socket.data.role = 'host';
      socket.join('host');
      socket.emit('state', game.hostView());

      const commands = {
        next: () => game.next(),
        prev: () => game.prev(),
        goto: (a) => game.goto(Number(a)),
        lock: () => game.lock(),
        reveal: () => game.reveal(),
        addTime: (a) => game.addTime(Number(a) || 10),
        replay: () => game.replayStep(),
        restartShow: () => game.restartShow(),
        resetAll: () => game.reset(),
        kick: (a) => game.kick(String(a)),
        reloadShow: () => game.loadShow(loadShowFile(showFile)),
        setPublicUrl: (a) => { publicUrl = typeof a === 'string' && /^https?:\/\//.test(a) ? a : null; },
      };
      socket.on('cmd', (name, arg, ack) => {
        if (typeof arg === 'function') { ack = arg; arg = undefined; }
        const fn = commands[name];
        let result = { ok: false, reason: 'unknown_command' };
        if (fn) {
          try { result = { ok: true, value: fn(arg) }; } catch (e) { result = { ok: false, reason: e.message }; }
        }
        if (name === 'resetAll') io.emit('reset');
        if (name === 'kick') {
          for (const [, s] of io.of('/').sockets) if (s.data.playerId === String(arg)) { s.emit('kicked'); s.data.playerId = null; }
        }
        broadcast();
        if (typeof ack === 'function') ack(result);
      });
      socket.on('players', (ack) => {
        if (typeof ack === 'function') ack([...game.players.values()]);
      });
      return;
    }

    // ---------- players ----------
    socket.data.role = 'player';
    socket.data.playerId = null;

    if (auth.playerId && game.players.has(auth.playerId)) {
      socket.data.playerId = auth.playerId;
      game.setConnected(auth.playerId, true);
      broadcast();
    }
    socket.emit('state', game.playerView(socket.data.playerId));

    socket.on('join', (payload, ack) => {
      if (typeof ack !== 'function') return;
      const r = game.join({ name: payload && payload.name, building: payload && payload.building });
      if (!r.ok) return ack(r);
      socket.data.playerId = r.player.id;
      ack({ ok: true, playerId: r.player.id });
      broadcast();
    });

    socket.on('answer', (choice, ack) => {
      const r = game.answer(socket.data.playerId, choice);
      if (typeof ack === 'function') ack(r);
      if (r.ok) broadcast();
    });

    socket.on('disconnect', () => {
      const id = socket.data.playerId;
      if (!id) return;
      // Only mark offline if no other socket holds the same player.
      for (const [, s] of io.of('/').sockets) if (s.data.playerId === id) return;
      game.setConnected(id, false);
      broadcast();
    });
  });

  function listen() {
    return new Promise((resolve) => server.listen(port, () => resolve(server.address().port)));
  }
  function close() {
    clearInterval(timer);
    if (pending) clearTimeout(pending);
    io.close();
    return new Promise((resolve) => server.close(() => resolve()));
  }

  return { app, server, io, game, hostKey, listen, close, joinUrl };
}

if (require.main === module) {
  const s = createServer();
  s.listen().then((port) => {
    const lan = `http://${lanAddress()}:${port}`;
    console.log('\n  H Village Wrap is running\n');
    console.log(`  Projector screen : ${lan}/host?key=${s.hostKey}`);
    console.log(`  Remote control   : ${lan}/remote?key=${s.hostKey}`);
    console.log(`  Players join at  : ${process.env.PUBLIC_URL || lan + '/'}`);
    console.log(`  Results (JSON)   : ${lan}/api/results?key=${s.hostKey}\n`);
  });
}

module.exports = { createServer };
