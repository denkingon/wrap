'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Cheer, MOST } = require('../src/cheer');
const T = require('../public/wrap/timeline.js');
const show = require('../public/wrap/content.json');
// Not in the show of 2026. Tried here where it would go: right before the results.
const content = { ...show, cards: [...show.cards.filter((c) => c.type !== 'cheer' && c.type !== 'results'), { type: 'cheer', theme: 'night', secs: [4, 8, 4] }, show.cards.find((c) => c.type === 'results')] };

const card = content.cards.findIndex((c) => c.type === 'cheer');
const line = T.build(content.cards, [], content.live.secs);
const ask = line.steps.find((s) => s.i === card && s.phase === 'ask');

function setup(startAt) {
  const sent = [], handlers = {}, kept = new Map();
  const room = { on: (e, fn) => { handlers[e] = fn; }, broadcast: (e, x) => sent.push(x) };
  const store = { put: async (k, v) => kept.set(k, v), delete: async (k) => kept.delete(k) };
  const show = { startAt, line: () => line };
  const cheer = new Cheer({ room, store, cards: content.cards, clock: () => show, every: 10 });
  const phone = (p, b) => { const got = []; return { tag: p && { p, b }, got, emit: (e, x) => got.push(x) }; };
  return { cheer, sent, kept, show, phone, tap: (...a) => handlers.cheer(...a) };
}
const rest = (ms) => new Promise((r) => setTimeout(r, ms));

test('it is the last card before the results, and as long as it says', () => {
  assert.strictEqual(content.cards[card - 1].type, 'finale');
  assert.strictEqual(content.cards[card + 1].type, 'results');
  const mine = line.steps.filter((s) => s.i === card);
  assert.deepStrictEqual(mine.map((s) => [s.phase, (s.to - s.from) / 1000]), [['title', 4], ['ask', 8], ['show', 4]], 'never squeezed');
  // Also with the longest video it is over well before midnight's countdown.
  assert.ok(T.build(content.cards, [{ id: 'x', finale: true, secs: 90 }], content.live.secs).total <= 8 * 60 * 1000);
});

test('taps are added up and everyone hears who is at it', async () => {
  const s = setup(Date.now() - ask.from - 3000), a = s.phone('a', 0), b = s.phone('b', 3);
  s.tap(a, 5); s.tap(b, 7);
  await rest(30);
  assert.strictEqual(s.sent.length, 1, 'one message for all of them');
  assert.strictEqual(s.sent[0].n, 12);
  assert.strictEqual(s.sent[0].p, 2, 'and how many people');
  assert.deepStrictEqual(s.sent[0].who.sort(), [['a', 0, 5], ['b', 3, 7]]);
  assert.strictEqual(s.kept.get('cheer').n, 12, 'and stored');
  s.tap(a, 0);
  assert.deepStrictEqual(a.got, [{ n: 12, p: 2 }], 'someone who comes late is told');
  s.cheer.stop();
});

test('nonsense, strangers and floods do not count', async () => {
  const s = setup(Date.now() - ask.from - 3000), a = s.phone('a', 0);
  for (const x of [-1, 1.5, '3', null, MOST + 1, 1e9, undefined]) s.tap(a, x);
  s.tap(s.phone(null), 5);
  assert.strictEqual(s.cheer.told.n, 0);
  for (let i = 0; i < 20; i++) s.tap(a, MOST);
  assert.ok(s.cheer.told.n <= MOST + 19 * 2);
  s.cheer.stop();
});

test('only while it is time, and each show begins at zero', async () => {
  const s = setup(Date.now() - ask.from + 60000), a = s.phone('a', 0);
  s.tap(a, 5);
  assert.strictEqual(s.cheer.told.n, 0, 'too early');
  s.show.startAt = Date.now() - ask.from - 1000;
  s.tap(a, 5);
  assert.strictEqual(s.cheer.told.n, 5);
  s.show.startAt += 500; // moved, or a new trial
  assert.strictEqual(s.cheer.told.n, 0);
  s.tap(s.phone('b', 1), 2);
  assert.deepStrictEqual(s.cheer.told, { n: 2, p: 1 });
  s.cheer.stop();
});

test('once it is over, taps are passed on and not counted', async () => {
  const s = setup(Date.now() - ask.to - 3000), a = s.phone('a', 0);
  s.tap(a, 3);
  await rest(30);
  assert.deepStrictEqual(s.sent, [{ n: 0, p: 0, who: [['a', 0, 3]] }]);
  assert.strictEqual(s.kept.size, 0);
  s.show.startAt -= 20000; // the results
  s.tap(a, 3);
  await rest(30);
  assert.strictEqual(s.sent.length, 1);
  s.cheer.stop();
});

test('a room with a big crowd sends short messages', async () => {
  const s = setup(Date.now() - ask.from - 3000);
  for (let i = 0; i < 130; i++) s.tap(s.phone('p' + i, i % 5), 6);
  await rest(30);
  assert.strictEqual(s.sent[0].n, 780);
  assert.strictEqual(s.sent[0].p, 130);
  assert.strictEqual(s.sent[0].who.length, 14);
  assert.ok(JSON.stringify(s.sent[0]).length < 400);
  s.cheer.stop();
});
