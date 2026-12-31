'use strict';
// Writing cards, pairs and their chat.
const test = require('node:test');
const assert = require('node:assert');
const { createServer } = require('../src/server');
const { publicId } = require('../src/crowd');
const { match, KEEP } = require('../src/pairs');
const { clean } = require('../src/text');
const { MAX_CHARS } = require('../src/writes');
const { WebSocket } = require('ws');
const content = require('../public/wrap/content.json');
const T = require('../public/wrap/timeline.js');
const JAPAN = require('../public/wrap/japan.js');

const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const idOf = (i) => 'device-0000-0000-' + String(i).padStart(4, '0');

async function phone(base, i, b, name = '') {
  const ws = new WebSocket(base.replace('http', 'ws') + '/api/wrap/ws');
  const got = {};
  const all = [];
  ws.on('message', (d) => { const m = JSON.parse(d); if (m.e) { got[m.e] = m.a; all.push(m); } });
  await new Promise((r) => ws.on('open', r));
  const send = (e, ...a) => ws.send(JSON.stringify({ e, a }));
  send('join', { id: idOf(i), b, name });
  while (!got.me) await nap(5);
  return { ws, got, all, send, p: got.me[0].p };
}
const TOTAL = T.build(content.cards, [], 480).total; // the pair card is the last one
async function withServer(fn, cards = content.cards) {
  const srv = createServer({ port: 0, hostKey: 'k', trial: true, wrapContent: { ...content, cards, live: { startAt: '2099-01-01T00:00:00Z', secs: 480 } } });
  srv.pairs.gather = 60;
  const base = `http://localhost:${await srv.listen()}`;
  const admin = async (path, body) => (await fetch(`${base}/api/wrap/${path}`, { method: 'POST', body: JSON.stringify(body) })).json();
  const vote = (i, answers) => fetch(base + '/api/wrap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: idOf(i), answers }) });
  try { await fn({ srv, base, admin, vote }); } finally { await srv.close(); }
}

test('ideas in content.json are short enough to be sent', () => {
  for (const c of content.cards.filter((x) => x.type === 'write')) for (const x of c.ideas || []) { assert.equal(clean(x.ja, MAX_CHARS), x.ja); assert.ok(!c.lead || !x.ja.startsWith(c.lead.ja)); }
});

test('what one phone writes shows up on the others, spellings count together, and it can be removed', async () => {
  await withServer(async ({ base, admin }) => {
    const [a, b] = [await phone(base, 1, 0), await phone(base, 2, 1)];
    a.send('write', 'wish', ['カラオケ', '鍋']);
    await nap(50);
    b.send('write', 'wish', ['からおけ！', 'x'.repeat(40)]);
    await nap(1000);
    assert.deepEqual(b.got.wrote, ['wish', ['カラオケ']]);
    const list = new Map(b.got.writes[0].wish);
    assert.equal(list.get('カラオケ'), 2);
    assert.equal(list.get('鍋'), 1);
    const r = await admin('writes', { action: 'hide', id: 'wish', key: 'からおけ' });
    assert.ok(r.find((q) => q.id === 'wish').list.find((w) => w.key === 'からおけ').hidden);
    await nap(1000);
    assert.ok(!new Map(a.got.writes[0].wish).has('カラオケ'));
    a.send('write', 'nothing', ['x']);
    a.send('write', '__proto__', ['x']);
    await nap(50);
  });
});

test('matching: most alike together, other buildings first, nobody left over', () => {
  const p = (b, a, w = []) => ({ b, a, w: new Map(w.map((x) => [x, x])) });
  const five = [p(0, { x: 1, y: 1 }), p(1, { x: 2, y: 2 }), p(0, { x: 2, y: 2 }), p(1, { x: 1, y: 1 }), p(2, { x: 1, y: 3 })];
  const g = match(five).map((x) => x.sort());
  assert.deepEqual(g.sort(), [[0, 3, 4], [1, 2]]);
  assert.deepEqual(match([p(0, {})]), []);
  assert.deepEqual(match([]), []);
  // Same answers either way: the one from the other building wins.
  assert.deepEqual(match([p(0, { x: 1 }), p(0, { x: 1 }), p(1, { x: 1 }), p(1, { x: 1 })]).every(([i, j]) => (i < 2) !== (j < 2)), true);
  const many = Array.from({ length: 271 }, (_, i) => p(i % 4, { x: i % 5, y: i % 3 }));
  const t0 = Date.now();
  const all = match(many);
  assert.ok(Date.now() - t0 < 500);
  assert.equal(new Set(all.flat()).size, 271);
  assert.ok(all.every((x) => x.length === 2 || x.length === 3));
});

test('a pair can talk, nobody else sees it, and either can leave', async () => {
  await withServer(async ({ srv, base, admin, vote }) => {
    const four = [await phone(base, 1, 0, 'あ'), await phone(base, 2, 1, 'い'), await phone(base, 3, 0, 'う'), await phone(base, 4, 1, 'え')];
    four[0].send('pair');
    await nap(100);
    assert.deepEqual(four[0].got.pair, [null], 'not before the card has come up');
    for (const [i, a] of [[1, 0], [2, 0], [3, 1], [4, 1]]) await vote(i, { where: a, hour: a, bld: 0 });
    four[0].send('write', 'wish', ['鍋']);
    four[1].send('write', 'wish', ['鍋', '旅行']);
    await admin('show', { action: 'at', at: Date.now() - TOTAL + 15000 });
    for (const x of four) x.send('pair');
    await nap(200);
    const [v0, v1, v2] = four.map((x) => x.got.pair[0]);
    assert.deepEqual(v0.with, [{ p: four[1].p, b: 1, name: 'い' }]);
    assert.deepEqual(v0.q.sort(), ['hour', 'where'], 'the building itself is not a match');
    assert.deepEqual(v0.w, [['wish', '鍋']]);
    assert.equal(v2.with[0].name, 'え');
    assert.equal(v1.with[0].p, publicId(idOf(1)));

    four[0].send('say', ' パプリカの\u202e3階 ');
    await nap(50);
    assert.equal(four[1].got.said[0][1], 'パプリカの3階');
    assert.equal(four[2].got.said, undefined);
    assert.ok(!JSON.stringify(four[2].all).includes('パプリカの3階'));
    assert.ok(!JSON.stringify(await admin('pairs', { action: 'list' })).includes('パプリカの3階'));

    // Coming back: the same pair, with what was said.
    four[1].ws.terminate();
    const back = await phone(base, 2, 1, 'い');
    back.send('pair');
    await nap(50);
    assert.equal(back.got.pair[0].msgs[0][1], 'パプリカの3階');

    // Someone late waits, the next late one becomes the pair.
    four[2].send('say', 'やあ');
    const late = await phone(base, 5, 2);
    late.send('pair');
    await nap(150);
    assert.deepEqual(late.got.pair, [{ wait: true }]);
    const later = await phone(base, 6, 3);
    later.send('pair');
    await nap(150);
    assert.equal(late.got.pair[0].with[0].p, later.p);
    // ... or joins two who have not begun to talk.
    const third = await phone(base, 7, 0);
    third.send('pair');
    await nap(150);
    assert.equal(third.got.pair[0].with.length, 2);
    assert.equal(late.got.pair[0].with.length, 2);

    await admin('crowd', { action: 'remove', p: four[0].p });
    back.send('bye');
    await nap(50);
    assert.deepEqual(four[0].got.pair[0].left, [back.p]);
    assert.equal(back.got.pair[0].with[0].name, '', 'a removed name is gone here too');
    four[0].send('say', 'まだいる？');
    await nap(400);
    assert.equal(back.got.said, undefined);

    await admin('pairs', { action: 'off' });
    four[2].send('say', '止まってる？');
    await nap(50);
    assert.equal(four[3].got.said[0][1], 'やあ');
    assert.equal(four[3].got.pair[0].off, true);

    // The time is up: what was said stays, nothing is added, and no new pairs.
    await admin('pairs', { action: 'on' });
    await admin('show', { action: 'at', at: Date.now() - TOTAL - 3000 });
    four[2].send('say', '遅かった');
    const missed = await phone(base, 8, 0);
    missed.send('pair');
    await nap(150);
    assert.deepEqual(missed.got.pair, [null]);
    assert.deepEqual(four[3].got.pair[0].msgs.map((m) => m[1]), ['やあ']);
    assert.equal(four[3].got.said[0][1], 'やあ');

    await srv.pairs.tidy(Date.now() + KEEP);
    assert.equal(srv.pairs.chats.size + srv.pairs.groups.length, 0, 'gone after a day');
  });
});

test('people talk for the last 20 seconds of the pair card, not before', async () => {
  for (const secs of [300, 480, 900]) {
    const { steps } = T.build(content.cards, [], secs);
    const s = steps.at(-1);
    assert.equal(content.cards[s.i].type, 'pair');
    assert.equal(s.to - s.from, 26000);
  }
  await withServer(async ({ base, admin }) => {
    const [a, b] = [await phone(base, 1, 0), await phone(base, 2, 1)];
    await admin('show', { action: 'at', at: Date.now() - TOTAL + 25000 });
    for (const x of [a, b]) x.send('pair');
    await nap(150);
    a.send('say', '早い');
    await nap(50);
    assert.equal(b.got.said, undefined);
    await admin('show', { action: 'at', at: Date.now() - TOTAL + 19000 });
    a.send('say', 'はじめまして');
    await nap(50);
    assert.equal(b.got.said[0][1], 'はじめまして');
  });
});

test('prefectures: 47, each in its own square, and a dot for everyone', async () => {
  assert.equal(new Set(JAPAN.PREFS.map((p) => p.ja)).size, 47);
  const squares = JAPAN.PREFS.flatMap((p) => Array.from({ length: p.w * p.h }, (_, i) => `${p.x + (i % p.w)},${p.y + Math.floor(i / p.w)}`));
  assert.equal(new Set(squares).size, squares.length);
  assert.ok(JAPAN.PREFS.every((p) => p.x + p.w <= JAPAN.COLS && p.y + p.h <= JAPAN.ROWS));
  const { all, size } = JAPAN.dots(JAPAN.PREFS.map((p) => (p.ja === '東京' ? 200 : 2)));
  assert.equal(all.length, 292);
  assert.ok(all.every((d) => d.x >= size / 2 && d.y >= size / 2 && d.x <= JAPAN.COLS && d.y <= JAPAN.ROWS));
  await withServer(async ({ vote }) => {
    await vote(1, { where: 46 });
    await vote(2, { where: 49 }); // not a place
    const t = await (await vote(3, { where: 48 })).json();
    assert.equal(t.q.where.length, 49);
    assert.deepEqual([t.q.where[46], t.q.where[48], t.people], [1, 1, 2]);
  });
});

test('a poll is counted by building', async () => {
  await withServer(async ({ base, vote }) => {
    await vote(1, { bld: 1, best: 2 });
    const t = await (await vote(2, { bld: 1, best: 2 })).json();
    assert.deepEqual(t.by.best[2], [0, 2, 0, 0, 0]);
  }, [...content.cards, { type: 'poll', id: 'best', choices: ['a', 'b', 'c'] }]);
});
