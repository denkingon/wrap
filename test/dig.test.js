'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Dig, MOST } = require('../src/dig');
const T = require('../public/wrap/timeline.js');
const content = require('../public/wrap/content.json');

const card = content.cards.findIndex((c) => c.type === 'dig');
const line = T.build(content.cards, [], content.live.secs);
const ask = line.steps.find((s) => s.i === card && s.phase === 'ask');

function setup(startAt) {
  const sent = [], handlers = {};
  const kept = new Map();
  const room = { on: (e, fn) => { handlers[e] = fn; }, broadcast: (e, x) => sent.push(x) };
  const store = { put: async (k, v) => kept.set(k, v), delete: async (k) => kept.delete(k) };
  const show = { startAt, line: () => line };
  const dig = new Dig({ room, store, cards: content.cards, clock: () => show, every: 10 });
  const phone = (p, b) => { const got = []; return { tag: p && { p, b }, got, emit: (e, x) => got.push(x) }; };
  return { dig, sent, kept, show, phone, tap: (...a) => handlers.dig(...a) };
}
const rest = (ms) => new Promise((r) => setTimeout(r, ms));

test('everyone digs: a layer is a bar of the music, and the rock takes the rest', () => {
  const c = content.cards[card], [, secs] = c.secs;
  assert.strictEqual(secs, c.layers * 2 + 4);
  assert.strictEqual(ask.to - ask.from, secs * 1000, 'never squeezed');
});

test('taps are added up and everyone hears who is digging', async () => {
  const s = setup(Date.now() - ask.from - 3000), a = s.phone('a', 0), b = s.phone('b', 3);
  s.tap(a, 5); s.tap(b, 7);
  await rest(30);
  assert.strictEqual(s.sent.length, 1, 'one message for all of them');
  assert.strictEqual(s.sent[0].n, 12);
  assert.deepStrictEqual(s.sent[0].by, [5, 0, 0, 7, 0], 'each building');
  assert.strictEqual(s.sent[0].p, 2, 'and how many people');
  assert.deepStrictEqual(s.sent[0].who.sort(), [['a', 0, 5], ['b', 3, 7]]);
  assert.strictEqual(s.kept.get('dig').n, 12, 'and stored');
  s.tap(a, 0);
  assert.deepStrictEqual(a.got, [{ n: 12, p: 2, by: [5, 0, 0, 7, 0] }], 'someone who comes late is told');
  s.dig.stop();
});

test('nonsense, strangers and floods do not count', async () => {
  const s = setup(Date.now() - ask.from - 3000), a = s.phone('a', 0);
  for (const x of [-1, 1.5, '3', null, MOST + 1, 1e9, undefined]) s.tap(a, x);
  s.tap(s.phone(null), 5);
  assert.strictEqual(s.dig.count, 0);
  for (let i = 0; i < 20; i++) s.tap(a, MOST);
  assert.ok(s.dig.count <= MOST + 19 * 2);
  s.dig.stop();
});

test('only while it is time to dig, and each show begins at zero', async () => {
  const s = setup(Date.now() - ask.from + 60000), a = s.phone('a', 0);
  s.tap(a, 5);
  assert.strictEqual(s.dig.count, 0, 'too early');
  s.show.startAt = Date.now() - ask.from - 1000;
  s.tap(a, 5);
  assert.strictEqual(s.dig.count, 5);
  s.show.startAt += 500; // moved, or a new trial
  assert.strictEqual(s.dig.count, 0);
  s.tap(s.phone('b', 1), 2);
  assert.deepStrictEqual(s.dig.told, { n: 2, p: 1, by: [0, 2, 0, 0, 0] });
  s.dig.stop();
});

test('in the hot spring taps only splash', async () => {
  const s = setup(Date.now() - ask.to - 6000), a = s.phone('a', 0);
  s.tap(a, 3);
  await rest(30);
  assert.deepStrictEqual(s.sent, [{ n: 0, p: 0, by: [0, 0, 0, 0, 0], who: [['a', 0, 3]] }], 'the others see it, the total stays');
  assert.strictEqual(s.kept.size, 0);
  s.show.startAt -= 20000; // the next card
  s.tap(a, 3);
  await rest(30);
  assert.strictEqual(s.sent.length, 1);
  s.dig.stop();
});

test('a room with a big crowd sends short messages', async () => {
  const s = setup(Date.now() - ask.from - 3000);
  for (let i = 0; i < 130; i++) s.tap(s.phone('p' + i, i % 5), 6);
  await rest(30);
  assert.strictEqual(s.sent[0].n, 780);
  assert.strictEqual(s.sent[0].p, 130);
  assert.strictEqual(s.sent[0].who.length, 10);
  assert.ok(JSON.stringify(s.sent[0]).length < 400);
  s.dig.stop();
});
