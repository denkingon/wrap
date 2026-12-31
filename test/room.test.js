'use strict';
const test = require('node:test');
const assert = require('node:assert');
const WebSocket = require('ws');
const { Room, addStamps } = require('../src/room');
const { createServer } = require('../src/server');
const stamps = require('fs').readFileSync(require('path').join(__dirname, '../public/wrap/stamps.js'), 'utf8');
const content = require('../public/wrap/content.json');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const frame = (taps) => JSON.stringify({ e: 'stamp', a: [taps] });

test('taps are added up and bad messages are ignored', async () => {
  const got = [];
  const s = { readyState: 1, send: (m) => got.push(JSON.parse(m)) };
  const dead = { readyState: 1, send() { throw new Error('closed'); } };
  const room = new Room(() => [dead, s]);
  addStamps(room, 10);
  for (const bad of ['x', 'null', '{"e":"nope"}', frame([1, 1]), frame([99, 0, 0, 0]), frame([-1, 0, 0, 0]), frame(['1', 0, 0, 0]), frame([0, 0, 0, 0]), frame(null)]) room.message(s, bad);
  await wait(30);
  assert.deepEqual(got, []);
  room.message(s, frame([2, 0, 0, 1]));
  room.message(s, frame([1, 0, 3, 0]));
  await wait(30);
  assert.deepEqual(got, [{ e: 'stamps', a: [[3, 0, 3, 1]] }]);
});

test('stamp colours follow content.json', () => {
  const colors = [...stamps.matchAll(/color: '(#\w+)'/g)].map((m) => m[1]);
  assert.deepEqual(colors, content.buildings.slice(0, 4).map((b) => b.color));
});

test('270 phones all receive every stamp, and /ws still answers', async () => {
  const srv = createServer({ port: 0, hostKey: 'k' });
  const base = `ws://localhost:${await srv.listen()}`;
  try {
    const phones = await Promise.all(Array.from({ length: 270 }, () => new Promise((ok, no) => {
      const ws = new WebSocket(base + '/api/wrap/ws');
      const p = { ws, sum: [0, 0, 0, 0], frames: 0 };
      ws.on('message', (d) => { const m = JSON.parse(d); if (m.e === 'stamps') { p.frames++; m.a[0].forEach((n, i) => { p.sum[i] += n; }); } });
      ws.on('open', () => ok(p)).on('error', no);
    })));
    assert.equal(srv.room.size, 270);
    for (let r = 0; r < 5; r++) { phones.forEach((p, i) => { const t = [0, 0, 0, 0]; t[i % 4] = 2; p.ws.send(frame(t)); }); await wait(100); }
    await wait(600);
    for (const p of phones) { assert.deepEqual(p.sum, [680, 680, 670, 670]); assert.ok(p.frames <= 6); }
    let left = 0;
    srv.room.onClose(() => { left++; });
    phones[0].ws.close();
    await wait(100);
    assert.deepEqual([left, srv.room.size], [1, 269]);
    const old = new WebSocket(base + '/ws');
    await new Promise((r) => old.on('open', r));
    old.send('{"t":"ping"}');
    assert.equal(String((await new Promise((r) => old.on('message', r)))), '{"t":"pong"}');
    await assert.rejects(new Promise((ok, no) => new WebSocket(base + '/nope').on('open', ok).on('error', no)));
  } finally { await srv.close(); }
});
