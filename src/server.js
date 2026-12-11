'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { WebSocketServer } = require('ws');
const QRCode = require('qrcode');
const { Game } = require('./game');
const { Hub, safeEqual } = require('./hub');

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

  app.disable('x-powered-by');
  app.set('trust proxy', true);
  app.use(express.static(path.join(ROOT, 'public'), { extensions: ['html'] }));
  app.use('/media', express.static(path.join(ROOT, 'content/media')));

  const isHost = (k) => safeEqual(k, hostKey);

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

  // ---------- realtime ----------
  const hub = new Hub({
    game,
    hostKey,
    reloadShow: () => loadShowFile(showFile),
    onPublicUrl: (u) => { publicUrl = u; },
  });
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });
  wss.on('connection', (ws) => {
    const h = hub.connect(ws);
    ws.on('message', (data) => h.message(data.toString()));
    ws.on('close', () => h.close());
    ws.on('error', () => {});
  });
  const timer = setInterval(() => hub.tick(), 250);

  function listen() {
    return new Promise((resolve) => server.listen(port, () => resolve(server.address().port)));
  }
  function close() {
    clearInterval(timer);
    hub.stop();
    for (const ws of wss.clients) ws.terminate();
    wss.close();
    return new Promise((resolve) => server.close(() => resolve()));
  }

  return { app, server, hub, game, hostKey, listen, close, joinUrl };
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
