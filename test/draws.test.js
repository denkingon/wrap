'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Room } = require('../src/room');
const { Crowd, publicId } = require('../src/crowd');
const { Draws, PREFIX, HIDDEN } = require('../src/draws');
const S = require('../public/wrap/strokes.js');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fake = () => ({ readyState: 1, got: [], send(t) { this.got.push(JSON.parse(t)); }, all(e) { return this.got.filter((m) => m.e === e).map((m) => m.a[0]); } });
const fr = (e, ...a) => JSON.stringify({ e, a });
const id = (n) => 'device-0000-0000-' + String(n).padStart(4, '0');

test('a drawing survives being turned into text, however much was drawn', () => {
  const [line] = S.encode([[[0, 0], [0.5, 0.5], [1, 0]]]);
  assert.deepEqual(S.decode(line), [[0, 0], [46, 46], [92, 0]]);
  assert.deepEqual(S.decode(S.encode([[[0.5, 0.5]]])[0]), [[46, 46]]);
  const mess = Array.from({ length: 120 }, () => Array.from({ length: 200 }, () => [Math.random(), Math.random()]));
  for (const lines of [mess, [mess.flat()]]) {
    const s = S.encode(lines);
    assert.ok(S.valid(s));
    assert.ok(fr('draw', s).length < 4096, 'fits in one message');
  }
  for (const bad of [null, [], [''], ['a'], ['a"'], ['a\\'], ['ああ'], [5], Array(81).fill('aa'), ['aa'.repeat(1001)]]) assert.equal(S.valid(bad), false);
});

test('drawings reach everyone, /admin removes them for good, a trial clears them', async () => {
  const [a, b] = [fake(), fake()], kept = new Map();
  const store = { put: async (k, v) => { kept.set(k, v); }, delete: async (k) => { kept.delete(k); } };
  const room = new Room(() => [a, b]);
  new Crowd({ room, buildings: 5, save: async () => {}, every: 5 });
  const draws = new Draws({ room, store, every: 5 });
  room.message(a, fr('draw', ['aabb']));
  assert.equal(kept.size, 0, 'not before coming in');
  room.message(a, fr('join', { id: id(1), b: 2 }));
  room.message(b, fr('join', { id: id(2), b: 0 }));
  room.message(a, fr('draw', ['no"']));
  assert.equal(kept.size, 0);
  room.message(a, fr('draw', ['aabb']));
  const p = publicId(id(1));
  assert.equal(a.all('drew').length, 1);
  assert.deepEqual(kept.get(PREFIX + p), { b: 2, s: ['aabb'] });
  await wait(20);
  assert.deepEqual(b.all('draws'), [[[p, 2, ['aabb']]]]);

  assert.equal((await draws.admin({ action: 'hide', p }))[1][0].hidden, true);
  await wait(20);
  assert.deepEqual(b.all('draws').at(-1), [[p, 2, null]]);
  room.message(a, fr('draw', ['ccdd']));
  await wait(20);
  assert.equal(b.all('draws').length, 2, 'the next one from there stays out too');
  room.message(b, fr('draws'));
  assert.equal(b.all('draws').length, 2);
  assert.equal((await draws.admin({ action: 'hide', p: 'x' }))[0], 400);

  const again = new Draws({ room, store, every: 5 });
  again.load([[p, kept.get(PREFIX + p)]], kept.get(HIDDEN));
  await again.admin({ action: 'show', p });
  room.message(b, fr('draws'));
  assert.deepEqual(b.all('draws').at(-1), [[p, 2, ['ccdd']]]);
  await again.clear();
  assert.equal(kept.has(PREFIX + p), false);
});
