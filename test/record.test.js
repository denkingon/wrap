'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Room, addStamps } = require('../src/room');
const { Crowd, publicId } = require('../src/crowd');
const { Shouts } = require('../src/shouts');
const { Record } = require('../src/record');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fake = () => ({ readyState: 1, send() {} });
const fr = (e, ...a) => JSON.stringify({ e, a });
const ID = 'device-0000-0000-0001';
function setup(over = {}) {
  const kept = new Map(), a = fake(), room = new Room(() => [a]);
  const store = { get: async (k) => kept.get(k), put: async (k, v) => { kept.set(k, structuredClone(v)); }, delete: async (k) => { kept.delete(k); }, list: async ({ prefix }) => new Map([...kept].filter(([k]) => k.startsWith(prefix))) };
  const people = new Map([[ID, { bld: 2, num: 7 }]]);
  let k = 'live';
  const clock = { startAt: 1000, at: () => ({ k }), totals: () => ({ people: people.size }) };
  const record = new Record({ store, clock: () => clock, people: () => people, writes: () => [['wish', 'x', ['鍋']]], draws: () => new Map([['x', { b: 1, s: 'abc' }]]), here: () => 1, every: 10, ...over });
  const crowd = new Crowd({ room, buildings: 5, save: async () => {}, store, every: 5 });
  addStamps(room, 5, null, (p, kind, n) => record.stamp(p, kind, n));
  const shouts = new Shouts({ room, store, cards: [{ type: 'quiz', id: 'bug', shouts: [{ ja: '早い' }] }], every: 5, pause: 0, said: (id, x) => record.shout(id, x) });
  room.message(a, fr('join', { id: ID, b: 2, name: 'ひなた' }));
  return { kept, a, room, people, clock, record, shouts, crowd, end: () => { k = 'end'; } };
}

test('stamps and remarks are logged', async () => {
  const { a, room, record, kept } = setup(), p = publicId(ID);
  room.message(a, fr('stamp', [2, 0, 0, 1, 0, 0, 0]));
  room.message(a, fr('stamp', [1, 0, 0, 0, 0, 0, 0]));
  room.message(a, fr('shout', 'bug', '早い'));
  await wait(40);
  const [, log] = [...kept].find(([k]) => k.startsWith('rec:log:'));
  assert.deepEqual(log, { here: 1, stamps: [[p, 2, 3], [p, 'mochu', 1]], shouts: [['bug', 1, p, 2, '早い']] });
  const n = kept.size;
  await wait(30);
  assert.equal(kept.size, n, 'nothing is written while nothing happens');
  record.stop();
});

test('the end is kept once, before later answers', async () => {
  const s = setup();
  s.record.look(2000);
  assert.equal(s.kept.has('rec:end:1000'), false, 'not during the show');
  s.end();
  s.record.look(3000);
  s.people.set('device-0000-0000-0002', { bld: 0, num: 1 });
  s.record.look(9000);
  const end = s.kept.get('rec:end:1000');
  assert.deepEqual(end.answers, [[publicId(ID), { bld: 2, num: 7 }]]);
  assert.equal(end.totals.people, 1);
  assert.deepEqual(s.kept.get('rec:draws:1000:0'), [['x', { b: 1, s: 'abc' }]]);
  assert.deepEqual(s.kept.get('rec:writes:1000:0'), [['wish', 'x', ['鍋']]]);
  // After a restart it is not written again.
  const again = new Record({ store: s.record.store, clock: () => s.clock, people: () => s.people, writes: () => [], draws: () => new Map(), here: () => 0 });
  again.load([['end:1000', end]]);
  again.look(20000);
  assert.equal(s.kept.get('rec:end:1000').totals.people, 1);
});

test('everything comes out, but no device ids and no private texts', async () => {
  const { record, kept } = setup();
  kept.set('wrap:' + ID, { bld: 2 });
  kept.set('chat:0', [['x', 'ひみつ', 1]]);
  const [status, all] = await record.admin({ action: 'all' });
  assert.equal(status, 200);
  assert.deepEqual(all.rows['wrap:'], [[publicId(ID), { bld: 2 }]]);
  assert.equal(all.rows['guest:'][0][1].name, 'ひなた');
  const text = JSON.stringify(all);
  assert.ok(!text.includes(ID) && !text.includes('ひみつ'));
  assert.equal((await record.admin({}))[0], 400);
});

test('a failing store or a mistake here never reaches the show', async () => {
  const { a, room, record, end } = setup({ store: { put: async () => { throw new Error('full'); } }, writes: () => { throw new Error('oops'); } });
  room.message(a, fr('stamp', [1, 0, 0, 0, 0, 0, 0]));
  end();
  record.look(3000);
  await wait(30);
  record.stop();
});
