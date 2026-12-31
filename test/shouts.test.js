'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Room } = require('../src/room');
const { Crowd, publicId } = require('../src/crowd');
const { Shouts, PREFIX } = require('../src/shouts');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fake = () => ({ readyState: 1, got: [], send(t) { this.got.push(JSON.parse(t)); }, all(e) { return this.got.filter((m) => m.e === e).map((m) => m.a); } });
const fr = (e, ...a) => JSON.stringify({ e, a });
const id = (n) => 'device-0000-0000-' + String(n).padStart(4, '0');
const cards = [{ type: 'quiz', id: 'bug', shouts: [{ ja: '早い', en: 'Fast' }] }, { type: 'quiz', id: 'other' }];

test('remarks reach everyone, and only fit ones', async () => {
  const [a, b] = [fake(), fake()], kept = new Map();
  const store = { put: async (k, v) => { kept.set(k, structuredClone(v)); }, delete: async (k) => { kept.delete(k); } };
  const room = new Room(() => [a, b]);
  new Crowd({ room, buildings: 5, save: async () => {}, every: 5 });
  const shouts = new Shouts({ room, store, cards, every: 5, pause: 0 });
  room.message(a, fr('shout', 'bug', '早い'));
  await wait(20);
  assert.equal(b.all('shouts').length, 0, 'not before coming in');
  room.message(a, fr('join', { id: id(1), b: 2, name: 'ひなた' }));
  room.message(b, fr('join', { id: id(2), b: 0 }));
  for (const [q, text] of [['bug', '早い'], ['bug', ' '], ['bug', 'あ'.repeat(21)], ['other', '早い'], ['none', '早い'], ['bug', 5]]) room.message(a, fr('shout', q, text));
  room.message(b, fr('shout', 'bug', '虫博士いる？'));
  await wait(20);
  const p = publicId(id(1)), q = publicId(id(2));
  assert.deepEqual(a.all('shouted').map((x) => x[1]), [false, true, false, false, false, false, false]);
  assert.deepEqual(b.all('shouts'), [['bug', [[1, p, 2, '早い'], [2, q, 0, '虫博士いる？']]]]);
  assert.ok(!JSON.stringify([...kept]).includes('ひなた'), 'nicknames are not kept');

  // Taken away in /admin: gone everywhere, and not again in another spelling.
  const key = shouts.qs.get('bug')[0].text;
  assert.equal((await shouts.admin({ action: 'hide', id: 'bug', key }))[1][0].list.at(-1).hidden, true);
  assert.deepEqual(b.all('shouts').at(-1), ['bug', [[1, p, 2, null]]]);
  room.message(b, fr('shout', 'bug', '早い！'));
  assert.equal(b.all('shouted').at(-1)[1], false);

  // After the room slept, and for someone who comes later.
  const again = new Shouts({ room, store, cards, every: 5, pause: 0 });
  again.load([...kept].map(([k, v]) => [k.slice(PREFIX.length), v]));
  room.message(b, fr('shouts'));
  assert.deepEqual(b.all('shouts').at(-1), ['bug', [[2, q, 0, '虫博士いる？']]]);
  room.message(b, fr('shout', 'bug', '早い'));
  assert.equal(b.all('shouted').at(-1)[1], false);
  await again.clear();
  assert.equal(kept.size, 0);
  assert.equal((await again.admin({ action: 'what' }))[0], 400);
});

test('nobody can flood it', () => {
  const a = fake(), room = new Room(() => [a]);
  new Crowd({ room, buildings: 5, save: async () => {}, every: 5 });
  const shouts = new Shouts({ room, store: { put: async () => {}, delete: async () => {} }, cards });
  room.message(a, fr('join', { id: id(1), b: 2 }));
  for (let i = 0; i < 20; i++) room.message(a, fr('shout', 'bug', '早い'));
  assert.equal(shouts.qs.get('bug').length, 1);
  shouts.stop();
});
