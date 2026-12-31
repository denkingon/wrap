'use strict';
const test = require('node:test');
const assert = require('node:assert');
const T = require('../public/wrap/timeline.js');
const { createServer } = require('../src/server');
const { ranged } = require('../src/media');
const content = require('../public/wrap/content.json');

const shots = (n, secs = 5) => Array.from({ length: n }, (_, i) => ({ id: String(i), secs }));
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, ...new Array(3000).fill(7)]);

test('the show lasts about five minutes with any number of photos', () => {
  for (const n of [0, 1, 6, 12, 24]) {
    const line = T.build(content.cards, shots(n, 7), 300);
    assert.ok(line.total >= 260000 && line.total <= 310000, `${n} photos: ${line.total / 1000}s`);
    line.steps.forEach((s, i) => { assert.equal(s.from, i ? line.steps[i - 1].to : 0); assert.ok(s.to - s.from >= 3000); });
  }
});

test('every phone is on the card that the time says', () => {
  const line = T.build(content.cards, shots(2), 300);
  assert.equal(T.at(line, 0, 5).k, 'none');
  assert.deepEqual(T.at(line, 1000, 400), { k: 'wait', left: 600 });
  assert.equal(T.at(line, 1000, 1000).i, line.steps[0].i);
  const s = line.steps[5];
  assert.equal(T.at(line, 1000, 1000 + s.from).i, s.i);
  assert.equal(T.at(line, 1000, 1000 + s.to - 1).i, s.i);
  assert.equal(T.at(line, 1000, 1000 + line.total).k, 'end');
});

test('partial requests for videos', () => {
  const b = Uint8Array.from({ length: 10 }, (_, i) => i);
  assert.equal(ranged(b, 'x', null).status, 200);
  assert.deepEqual([...ranged(b, 'x', 'bytes=2-4').body], [2, 3, 4]);
  assert.deepEqual([...ranged(b, 'x', 'bytes=-3').body], [7, 8, 9]);
  assert.equal(ranged(b, 'x', 'bytes=8-99').headers['Content-Range'], 'bytes 8-9/10');
  assert.equal(ranged(b, 'x', 'bytes=10-').status, 416);
});

async function withServer(opts, fn) {
  const srv = createServer({ port: 0, hostKey: 'k', wrapContent: { ...content, live: { startAt: '2099-01-01T00:00:00Z', secs: 300 } }, ...opts });
  const base = `http://localhost:${await srv.listen()}/api/wrap`;
  const call = async (method, path, body, key) => {
    const r = await fetch(base + path, { method, body, headers: { 'Content-Type': 'application/octet-stream', ...(key && { 'x-key': key }) } });
    return { status: r.status, json: await r.json() };
  };
  try { await fn(call, base); } finally { await srv.close(); }
}

test('nobody can change the show without the key', async () => {
  const key = 'a-long-enough-test-key';
  const keyHash = require('crypto').createHash('sha256').update(key).digest('hex');
  await withServer({ keyHash: undefined }, async (call) => {
    assert.equal((await call('POST', '/show', '{"action":"now"}', key)).status, 403);
    assert.equal((await call('POST', '/media', JPEG)).status, 403);
  });
  await withServer({ keyHash }, async (call, base) => {
    assert.equal((await call('POST', '/show', '{"action":"now"}', 'wrong-key-wrong-key')).status, 403);
    await fetch(base, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'device-0000-0000-0001', answers: { hour: 1 } }) });
    const r = await call('POST', '/show', '{"action":"now"}', key);
    assert.equal(r.status, 200);
    assert.ok(Math.abs(r.json.startAt - r.json.now - 10000) < 200);
    assert.equal((await (await fetch(base)).json()).people, 1, 'votes survive a start outside a trial');
  });
});

test('photos: add, read, remove, and locked while the show runs', async () => {
  await withServer({ trial: true }, async (call, base) => {
    assert.equal((await call('POST', '/media', new Uint8Array(50))).status, 400);
    const { item } = (await call('POST', '/media?caption=hi', JPEG)).json;
    const r = await fetch(base + '/media/' + item.id);
    assert.equal(r.headers.get('content-type'), 'image/jpeg');
    assert.deepEqual(new Uint8Array(await r.arrayBuffer()), JPEG);
    assert.equal((await (await fetch(base)).json()).live.media[0].caption, 'hi');
    await call('POST', '/show', JSON.stringify({ action: 'at', at: Date.now() - 1000 }));
    assert.equal((await call('DELETE', '/media/' + item.id)).status, 409);
    await call('POST', '/show', '{"action":"planned"}');
    assert.equal((await call('DELETE', '/media/' + item.id)).status, 200);
    assert.equal((await fetch(base + '/media/' + item.id)).status, 404);
  });
});

test('the clock answer keeps the time a phone asked apart from the number of phrases', async () => {
  const WebSocket = require('ws');
  await withServer({}, async (call, base) => {
    const ws = new WebSocket(base.replace('http', 'ws') + '/ws');
    await new Promise((r) => ws.once('open', r));
    const info = await new Promise((r) => {
      ws.on('message', (raw) => { const m = JSON.parse(raw); if (m.e === 'sync') r(m.a[0]); });
      ws.send(JSON.stringify({ e: 'sync', a: [1798700000000] }));
    });
    ws.close();
    assert.equal(info.asked, 1798700000000);
    assert.equal(info.sent, 0);
  });
});
