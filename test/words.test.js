'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Words, clean, keyOf } = require('../src/words');
const { createServer } = require('../src/server');
const content = require('../public/wrap/content.json');

const FILL = content.cards.find((c) => c.type === 'vote').fill;
const id = (n) => 'device-0000-0000-' + String(n).padStart(4, '0');
const mem = () => { const m = new Map(); return { m, get: async (k) => m.get(k), put: async (k, v) => { m.set(k, v); }, delete: async (k) => { m.delete(k); } }; };

test('what may be sent', () => {
  assert.equal(clean('  えぐい\n'), 'えぐい');
  assert.equal(clean('あ'.repeat(14)).length, 14);
  for (const bad of ['', '   ', 'あ'.repeat(15), '\u200b\u202e', null, 5]) assert.equal(clean(bad), null);
  assert.equal(clean('a\u202eb'), 'ab');
  assert.equal(keyOf('ヤバい！'), keyOf('やばい'));
  assert.equal(keyOf('ＢＲＯ'), keyOf('bro~'));
  assert.notEqual(keyOf('🔥'), keyOf('🙇'));
});

test('same words are merged, most people first, one word per phone', async () => {
  const w = new Words(mem(), FILL);
  await w.send(id(1), 'A'); await w.send(id(2), 'やばい'); await w.send(id(3), 'ヤバい！'); await w.send(id(4), 'やばい');
  await w.send(id(1), 'B');
  assert.deepEqual(w.ranked().map((x) => [x.text, x.n]), [['やばい', 3], ['B', 1]]);
  for (let i = 10; i < 25; i++) await w.send(id(i), 'w' + i);
  await w.close();
  assert.equal(w.choices().length, 8);
  assert.equal((await w.send(id(99), 'late')).error, 'closed');
});

test('stock phrases fill in only when there are too few', async () => {
  const w = new Words(mem(), FILL);
  await w.send(id(1), 'BRO'); await w.send(id(2), 'x');
  await w.close();
  assert.deepEqual(w.choices(), [FILL[1], 'x', FILL[0], FILL[2], FILL[3]]);
  const v = new Words(mem(), FILL);
  for (const [i, t] of ['a', 'b', 'c', 'd'].entries()) await v.send(id(i), t);
  await v.close();
  assert.equal(v.choices().length, 4);
});

test('a removed word keeps its place, and everything survives a restart', async () => {
  const s = mem();
  const w = new Words(s, FILL);
  for (const [i, t] of ['a', 'b', 'c', 'd', 'e'].entries()) await w.send(id(i), t);
  await w.hide('e', true);
  await w.close();
  await w.hide('b', true);
  assert.deepEqual(w.choices(), ['a', null, 'c', 'd']);
  assert.equal(w.canVote(1), false);
  assert.equal(w.canVote(2), true);
  assert.equal(w.canVote(7), false);
  const r = new Words(s, FILL);
  await r.load([...s.m].filter(([k]) => k.startsWith('word:')).map(([k, v]) => [k.slice(5), v]));
  assert.deepEqual(r.choices(), w.choices());
  assert.equal(r.sent.size, 5);
});

test('over HTTP: send, start, vote, remove, put off', async () => {
  const srv = createServer({ port: 0, hostKey: 'k', trial: true, wrapContent: { ...content, live: { startAt: '2099-01-01T00:00:00Z', secs: 300 } } });
  const base = `http://localhost:${await srv.listen()}/api/wrap`;
  const post = async (path, body) => { const r = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, json: await r.json() }; };
  try {
    for (const [i, t] of ['a', 'b', 'c', 'd'].entries()) assert.equal((await post('/word', { id: id(i), text: t })).status, 200);
    assert.equal((await post('/word', { id: id(9), text: '' })).status, 400);
    assert.deepEqual((await post('', { id: id(1), answers: { phrase: 0 } })).json.mine, {}, 'no vote before the start');
    assert.equal((await post('/show', { action: 'at', at: Date.now() - 1000 })).json.phrases.length, 4);
    assert.equal((await post('/word', { id: id(9), text: 'late' })).json.error, 'closed');
    await post('/show', { action: 'at', at: Date.now() + 60000 });
    assert.equal((await post('/word', { id: id(9), text: 'late' })).status, 200, 'open again when nobody had voted');
    await post('/show', { action: 'at', at: Date.now() - 1000 });
    assert.deepEqual((await post('/show', { action: 'hide', key: 'b' })).json.phrases, ['a', null, 'c', 'd', 'late']);
    assert.deepEqual((await post('', { id: id(1), answers: { phrase: 1 } })).json.mine, {});
    assert.deepEqual((await post('', { id: id(1), answers: { phrase: 2 } })).json.mine, { phrase: 2 });
    assert.equal((await post('/show', { action: 'at', at: Date.now() + 60000 })).json.phrases.length, 5, 'fixed once there are votes');
  } finally { await srv.close(); }
});

test('words to tap: only what two or more people sent, then the stock phrases', async () => {
  const w = new Words(mem(), FILL);
  await w.send(id(1), '足湯'); await w.send(id(2), '足湯'); await w.send(id(3), 'ひとりだけ'); await w.send(id(4), 'BRO'); await w.send(id(5), 'bro');
  assert.deepEqual(w.ideas(), ['足湯', FILL[1], FILL[0], FILL[2], FILL[3], FILL[4]]);
  await w.hide(keyOf('えぐい'), true);
  assert.ok(!w.ideas().includes(FILL[3]));
});
