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
const { Wrap } = require('./wrap');
const { Room, addStamps } = require('./room');
const { Crowd } = require('./crowd');
const { Made } = require('./made');
const { Writes } = require('./writes');
const { Words } = require('./words');
const { Draws } = require('./draws');
const { Shouts } = require('./shouts');
const { Champ } = require('./champ');
const { Cheer } = require('./cheer');
const { Pairs } = require('./pairs');
const { Record } = require('./record');
const { ShowClock } = require('./show-clock');
const { Media, ranged, MAX_BYTES } = require('./media');
const wrapContent = require('../public/wrap/content.json');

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
    if (publicUrl) return publicUrl.replace(/\/$/, '') + '/live';
    // If the screen was opened through a tunnel/public host, use that same address.
    const h = req && req.get('host');
    if (h && !/^(localhost|127\.|\[::1\])/.test(h)) return `${req.protocol}://${h}/live`;
    return `http://${lanAddress()}:${server.address() ? server.address().port : port}/live`;
  }

  // Votes are kept in memory here; the Cloudflare version stores them.
  const wrap = new Wrap(opts.wrapContent || wrapContent);
  const wrapWss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
  const room = new Room(() => wrapWss.clients);
  const kept = new Map();
  const store = { get: async (k) => kept.get(k), put: async (k, v) => { kept.set(k, v); }, delete: async (k) => { kept.delete(k); }, list: async ({ prefix }) => new Map([...kept].filter(([k]) => k.startsWith(prefix))) };
  const crowd = new Crowd({ room, buildings: wrapContent.buildings.length, save: async () => {}, store, moved: () => clock.changed(), masked: () => !!(opts.wrapContent || wrapContent).live.maskNames && clock.over() });
  const media = new Media(store);
  const made = new Made({ room, store });
  const record = new Record({
    store, clock: () => clock, people: () => wrap.people, here: () => crowd.watching(),
    writes: () => [...writes.qs].flatMap(([id, q]) => [...q.people].map(([p, texts]) => [id, p, texts])), draws: () => draws.all, every: opts.recordEvery || 10000,
  });
  addStamps(room, undefined, made, (p, kind, n) => record.stamp(p, kind, n));
  // There is no translator here, unless a test brings one.
  const words = new Words({
    store, cards: (opts.wrapContent || wrapContent).cards, run: opts.translate,
    changed: (id, texts) => { if (id === 'pair') pairs.translated(texts); else { writes.translated(id); shouts.translated(id, texts); } },
  });
  const writes = new Writes({ room, store, words, cards: (opts.wrapContent || wrapContent).cards });
  const draws = new Draws({ room, store });
  const champ = new Champ({ room, store, cards: wrapContent.cards, people: () => wrap.people, clock: () => clock });
  const shouts = new Shouts({ room, store, words, cards: wrapContent.cards, first: (p) => champ.isWinner(p), said: (id, x) => record.shout(id, x) });
  const cheer = new Cheer({ room, store, cards: (opts.wrapContent || wrapContent).cards, clock: () => clock });
  const pairs = new Pairs({
    room, crowd, store, words, open: () => (opts.wrapContent || wrapContent).live.match !== false && clock.over(), startAt: () => clock.startAt,
  });
  const clock = new ShowClock({
    content: opts.wrapContent || wrapContent, room, desks: { crowd, made, writes, draws, shouts, pairs, record }, media, results: () => ({ ...wrap.results(), won: champ.number() }),
    trial: opts.trial ?? process.env.WRAP_TRIAL === '1', solo: opts.solo ?? process.env.WRAP_SOLO === '1', keyHash: opts.keyHash || process.env.KEY_HASH,
    saved: null, save: async () => {}, reset: async () => { wrap.people.clear(); await Promise.all([words.clear(), writes.clear(), draws.clear(), shouts.clear(), champ.clear(), cheer.clear(), pairs.clear(), crowd.clear()]); },
  });
  app.get('/api/wrap/media/:id', async (req, res) => {
    const f = await media.read(req.params.id);
    if (!f) return res.status(404).end();
    const r = ranged(f.bytes, f.type, req.headers.range);
    res.status(r.status).set(r.headers).end(r.body && Buffer.from(r.body));
  });
  app.all(['/api/wrap/show', '/api/wrap/crowd', '/api/wrap/made', '/api/wrap/writes', '/api/wrap/draws', '/api/wrap/shouts', '/api/wrap/pairs', '/api/wrap/record', '/api/wrap/media', '/api/wrap/media/:id'], express.raw({ type: () => true, limit: MAX_BYTES }), async (req, res) => {
    const bytes = Buffer.isBuffer(req.body) ? new Uint8Array(req.body) : null;
    const [status, json] = await clock.admin(req.method, req.path, req.get('x-key'), new URLSearchParams(req.query), bytes);
    res.status(status).json(json);
  });
  app.get('/api/wrap', (req, res) => res.json({ ...clock.totals(), balls: crowd.count(), live: clock.info() }));
  app.post('/api/wrap', express.json({ limit: '4kb' }), (req, res) => {
    record.look();
    if (clock.stale(req.body)) return res.json({ ...clock.totals(), live: clock.info() });
    if (req.body.leave) {
      crowd.forget(req.body.id);
      if (wrap.leave(req.body.id)) clock.changed();
      return res.json({ ...clock.totals(), live: clock.info() });
    }
    const r = wrap.merge(req.body?.id, req.body?.answers);
    if (!r.ok) return res.status(400).json({ error: r.error });
    if (r.changed) { kept.set('wrap:' + req.body.id, r.answers); clock.changed(); }
    res.json({ ...clock.totals(), live: clock.info(), mine: r.answers });
  });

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
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
  wss.on('connection', (ws) => {
    const h = hub.connect(ws);
    ws.on('message', (data) => h.message(data.toString()));
    ws.on('close', () => h.close());
    ws.on('error', () => {});
  });
  wrapWss.on('connection', (ws) => {
    room.open(ws);
    ws.on('message', (data) => { record.look(); room.message(ws, data.toString()); });
    ws.on('close', () => room.close(ws));
    ws.on('error', () => {});
  });
  const sockets = { '/ws': wss, '/api/wrap/ws': wrapWss };
  server.on('upgrade', (req, socket, head) => {
    const target = sockets[req.url.split('?')[0]];
    if (!target) return socket.destroy();
    target.handleUpgrade(req, socket, head, (ws) => target.emit('connection', ws, req));
  });
  const timer = setInterval(() => hub.tick(), 250);

  function listen() {
    return new Promise((resolve) => server.listen(port, () => resolve(server.address().port)));
  }
  function close() {
    clearInterval(timer);
    hub.stop();
    clock.stop();
    crowd.stop();
    made.stop();
    writes.stop();
    draws.stop();
    shouts.stop();
    cheer.stop();
    pairs.stop();
    record.stop();
    for (const s of [wss, wrapWss]) { for (const ws of s.clients) ws.terminate(); s.close(); }
    return new Promise((resolve) => server.close(() => resolve()));
  }

  return { app, server, hub, room, crowd, made, words, writes, draws, shouts, champ, cheer, pairs, record, game, hostKey, listen, close, joinUrl };
}

if (require.main === module) {
  const s = createServer();
  s.listen().then((port) => {
    const lan = `http://${lanAddress()}:${port}`;
    console.log('\n  H Village Wrap is running\n');
    console.log(`  Projector screen : ${lan}/host?key=${s.hostKey}`);
    console.log(`  Remote control   : ${lan}/remote?key=${s.hostKey}`);
    console.log(`  Players join at  : ${(process.env.PUBLIC_URL || lan).replace(/\/$/, '') + '/live'}`);
    console.log(`  Results (JSON)   : ${lan}/api/results?key=${s.hostKey}\n`);
  });
}

module.exports = { createServer };
