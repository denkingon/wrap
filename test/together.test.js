'use strict';
// Writing cards, and one text to a random match.
const test = require('node:test');
const assert = require('node:assert');
const { createServer } = require('../src/server');
const { match, KEEP } = require('../src/pairs');
const { clean } = require('../src/text');
const { MAX_CHARS } = require('../src/writes');
const { WebSocket } = require('ws');
const content = require('../public/wrap/content.json');
const T = require('../public/wrap/timeline.js');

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
const TOTAL = T.build(content.cards, [], 480).total;
async function withServer(fn, cards = content.cards, live = {}) {
  const srv = createServer({ port: 0, hostKey: 'k', trial: true, wrapContent: { ...content, cards, live: { startAt: '2099-01-01T00:00:00Z', secs: 480, ...live } } });
  srv.pairs.gather = 60;
  const base = `http://localhost:${await srv.listen()}`;
  const admin = async (path, body) => (await fetch(`${base}/api/wrap/${path}`, { method: 'POST', body: JSON.stringify(body) })).json();
  const vote = (i, answers) => fetch(base + '/api/wrap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: idOf(i), answers, v: 1 }) });
  try { await fn({ srv, base, admin, vote }); } finally { await srv.close(); }
}

test('ideas in content.json are short enough to be sent', () => {
  for (const c of content.cards.flatMap((x) => (x.also ? [x, x.also] : [x])).filter((x) => x.type === 'write')) for (const x of c.ideas || []) { assert.equal(clean(x.ja, MAX_CHARS), x.ja); assert.ok(!c.lead || !x.ja.startsWith(c.lead.ja)); }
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
    b.send('write', 'best', ['夜行バス']); // a poll with a choice to write
    await nap(900);
    assert.deepEqual(a.got.writes[0].best, [['夜行バス', 1]]);
    a.send('write', 'nothing', ['x']);
    a.send('write', '__proto__', ['x']);
    await nap(50);
  }, [...content.cards, { type: 'poll', id: 'best', choices: [{ ja: 'a' }, { ja: 'b', write: true }] }]);
});

test('matching is random, in twos, with three at the end if someone is left over', () => {
  const people = Array.from({ length: 271 }, (_, i) => 'p' + i);
  const all = match(people);
  assert.equal(new Set(all.flat()).size, 271);
  assert.deepEqual(all.map((x) => x.length).sort().slice(-2), [2, 3]);
  assert.notDeepEqual(match(people), all);
  assert.deepEqual(match(['a']), []);
  assert.deepEqual(match([]), []);
  assert.equal(match(['a', 'b', 'c'])[0].length, 3);
});

test('after the show people are matched and can send one text each, which nobody else sees', async () => {
  await withServer(async ({ srv, base, admin }) => {
    const four = [await phone(base, 1, 0, 'あ'), await phone(base, 2, 1, 'い'), await phone(base, 3, 0, 'う'), await phone(base, 4, 1, 'え')];
    await admin('show', { action: 'at', at: Date.now() - TOTAL + 10000 });
    four[0].send('pair');
    await nap(100);
    assert.deepEqual(four[0].got.pair, [null], 'not before the show is over');
    await admin('show', { action: 'at', at: Date.now() - TOTAL });
    for (const x of four) x.send('pair');
    await nap(200);
    const a = four[0];
    const b = four.find((x) => x.p === a.got.pair[0].with[0].p);
    const [c, d] = four.filter((x) => x !== a && x !== b);
    assert.equal(b.got.pair[0].with[0].name, 'あ');
    assert.equal(c.got.pair[0].with[0].p, d.p);

    a.send('say', 'S.E.X しよ');
    await nap(50);
    assert.ok(a.got.unsaid && !b.got.unsaid && !b.got.said, 'refused, and the one text is still there');
    a.send('say', ' パプリカの\u202e3階 ');
    await nap(50);
    assert.deepEqual(b.got.said[0].slice(0, 2), [a.p, 'パプリカの3階']);
    assert.equal(a.got.said[0][1], 'パプリカの3階');
    assert.ok(!JSON.stringify([c.all, d.all]).includes('パプリカの3階'));
    const list = await admin('pairs', { action: 'list' });
    assert.ok(!JSON.stringify(list).includes('パプリカの3階'));
    assert.deepEqual([list.pairs, list.texts], [2, 1]);

    // Once means once.
    a.send('say', 'もう一回');
    b.send('say', 'よろしく');
    await nap(50);
    assert.equal(a.got.said[0][1], 'よろしく');
    assert.deepEqual(srv.pairs.chats.get(srv.pairs.of.get(a.p)).map((m) => m[1]), ['パプリカの3階', 'よろしく']);

    // Coming back: the same match, with what was sent.
    b.ws.terminate();
    const back = await phone(base, four.indexOf(b) + 1, 1);
    back.send('pair');
    await nap(50);
    assert.deepEqual(back.got.pair[0].msgs.map((m) => m[1]), ['パプリカの3階', 'よろしく']);

    // Someone late waits while the others are writing, and the next late one is the match.
    c.send('say', 'やあ');
    await nap(50);
    const late = await phone(base, 5, 2);
    late.send('pair');
    await nap(150);
    assert.deepEqual(late.got.pair, [{ wait: true }]);
    const later = await phone(base, 6, 3);
    later.send('pair');
    await nap(150);
    assert.equal(late.got.pair[0].with[0].p, later.p);
    // ... or joins two who have not written yet.
    const third = await phone(base, 7, 0);
    third.send('pair');
    await nap(150);
    assert.equal(third.got.pair[0].with.length, 2);
    assert.equal(late.got.pair[0].with.length, 2);

    await admin('crowd', { action: 'remove', p: a.p });
    back.send('pair');
    await nap(50);
    assert.equal(back.got.pair[0].with[0].name, '', 'a removed name is gone here too');

    await admin('pairs', { action: 'off' });
    d.send('say', '止まってる？');
    await nap(50);
    assert.deepEqual([d.got.pair[0].off, d.got.pair[0].msgs], [true, []]);
    await admin('pairs', { action: 'on' });
    await nap(50);
    assert.deepEqual(d.got.pair[0].msgs.map((m) => m[1]), ['やあ']);

    await srv.pairs.tidy(Date.now() + KEEP);
    assert.equal(srv.pairs.chats.size + srv.pairs.groups.length, 0, 'gone after a day');
  });
});

test('a poll is counted by building', async () => {
  await withServer(async ({ base, vote }) => {
    await vote(1, { bld: 1, best: 2 });
    const t = await (await vote(2, { bld: 1, best: 2 })).json();
    assert.deepEqual(t.by.best[2], [0, 2, 0, 0, 0]);
  }, [...content.cards, { type: 'poll', id: 'best', choices: ['a', 'b', 'c'] }]);
});

test('a pin on the map stands in a dot', () => {
  const { CELLS } = require('../public/wrap/map.js');
  const pins = content.cards.filter((c) => c.type === 'map').flatMap((c) => c.places).filter((p) => p.at !== undefined);
  assert.deepEqual(pins.map((p) => p.ja), ['寮']);
  for (const p of pins) assert.ok(CELLS[p.at]);
});

test('on the map people can move, and only dots with someone on them are sent', async () => {
  const { CELLS, PLACE } = require('../public/wrap/map.js');
  await withServer(async ({ vote }) => {
    await vote(1, { bld: 1, spot: 7 });
    await vote(1, { spot: 30, borrow: 1 });
    await vote(1, { borrow: 2 });
    await vote(2, { bld: 0, spot: CELLS.length });
    const t = await (await vote(3, { bld: 2, spot: PLACE + 1 })).json();
    assert.deepEqual(t.by.spot, { 30: [0, 1, 0, 0, 0], [PLACE + 1]: [0, 0, 1, 0, 0] });
    assert.deepEqual(t.q.spot, [2]);
    assert.equal(t.q.borrow[1], 1, 'other answers stay as they were');
  }, [...content.cards.filter((c) => c.id !== 'spot'), { type: 'map', id: 'spot', places: [{ ja: '寮' }, { ja: 'その他', write: true }] }]);
});

test('people abroad stand on the world, and its button is not an answer', async () => {
  const { PLACE, WORLD, GLOBE } = require('../public/wrap/map.js');
  const at = content.cards.find((c) => c.id === 'spot').places.findIndex((p) => p.world);
  await withServer(async ({ vote }) => {
    await vote(1, { bld: 1, spot: WORLD + 18 });
    await vote(2, { bld: 0, spot: PLACE });
    await vote(3, { bld: 0, spot: PLACE + at });
    const t = await (await vote(4, { bld: 2, spot: WORLD + GLOBE.length })).json();
    assert.deepEqual(t.by.spot, { [PLACE]: [1, 0, 0, 0, 0], [WORLD + 18]: [0, 1, 0, 0, 0] });
  }, content.cards);
});

test('a quiz tells who chose what by building, the number game does not', async () => {
  await withServer(async ({ vote }) => {
    await vote(1, { bld: 1, borrow: 2, num: 4 });
    const t = await (await vote(2, { bld: 3, borrow: 2 })).json();
    assert.deepEqual(t.by.borrow[2], [0, 1, 0, 1, 0]);
    assert.equal(t.by.num, undefined);
  }, content.cards);
});

test('nobody is matched while it is switched off in content.json', async () => {
  await withServer(async ({ base, admin }) => {
    const two = [await phone(base, 1, 0), await phone(base, 2, 1)];
    await admin('show', { action: 'at', at: Date.now() - TOTAL - 1000 });
    for (const x of two) x.send('pair');
    await nap(200);
    for (const x of two) assert.deepEqual(x.all.filter((m) => m.e === 'pair').map((m) => m.a), [[null]]);
  }, content.cards, { match: false });
});
