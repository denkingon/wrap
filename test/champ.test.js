'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Room } = require('../src/room');
const { Crowd, publicId } = require('../src/crowd');
const { Shouts } = require('../src/shouts');
const { Champ } = require('../src/champ');
const T = require('../public/wrap/timeline.js');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fake = () => ({ readyState: 1, got: [], send(t) { this.got.push(JSON.parse(t)); }, all(e) { return this.got.filter((m) => m.e === e).map((m) => m.a); } });
const fr = (e, ...a) => JSON.stringify({ e, a });
const id = (n) => 'device-0000-0000-' + String(n).padStart(4, '0');
const cards = [{ type: 'building', id: 'bld' }, { type: 'number', id: 'num', max: 30 }, { type: 'champ', id: 'champ', chars: 40, shouts: [{ ja: 'えぐい' }], says: [{ ja: '疲れた' }] }];
const line = T.build(cards, []);
const asked = line.steps.find((s) => s.phase === 'ask').to;

function setup(picks) {
  const kept = new Map(), store = { put: async (k, v) => { kept.set(k, structuredClone(v)); }, delete: async (k) => { kept.delete(k); } };
  const phones = picks.map(fake), room = new Room(() => phones);
  new Crowd({ room, buildings: 5, save: async () => {}, every: 5 });
  const people = new Map(picks.map((num, i) => [id(i), { bld: i % 5, ...(num && { num }) }]));
  const clock = { startAt: Date.now(), line: () => line };
  const champ = new Champ({ room, store, cards, people: () => people, clock: () => clock });
  const shouts = new Shouts({ room, store, cards, first: (p) => champ.isWinner(p), every: 5, pause: 0 });
  phones.forEach((x, i) => room.message(x, fr('join', { id: id(i), b: i % 5 })));
  return { kept, phones, room, people, clock, champ, shouts };
}

test('the smallest number that only one person picked wins, once the time is up', () => {
  const x = setup([2, 2, 7, 5, 9, undefined]);
  x.room.message(x.phones[0], fr('champ'));
  assert.equal(x.phones[0].all('champ').length, 0, 'not while people pick');
  x.clock.startAt -= asked + 1000;
  x.room.message(x.phones[0], fr('champ'));
  assert.equal(x.phones[0].all('champ').length, 0, 'picks may still be on their way');
  x.clock.startAt -= 2000;
  x.room.message(x.phones[0], fr('champ'));
  const won = { n: 5, p: publicId(id(3)), b: 3 };
  for (const f of x.phones) assert.deepEqual(f.all('champ'), [[won]]);
  // It stays that person, whoever plays later, and after the room slept.
  x.people.set(id(77), { bld: 0, num: 1 });
  x.room.message(x.phones[1], fr('champ'));
  assert.deepEqual(x.phones[1].all('champ'), [[won], [won]]);
  assert.equal(x.phones[2].all('champ').length, 1);
  assert.equal(x.champ.number(), won.n, 'the totals say the same');
  const again = new Champ({ room: new Room(() => []), store: {}, cards, people: () => x.people, clock: () => x.clock });
  again.load(x.kept.get('champ'));
  assert.deepEqual(again.won(), won);
  assert.ok(again.isWinner(won.p) && !again.isWinner(publicId(id(0))) && !again.isWinner(undefined));
  // Another show has another winner.
  x.clock.startAt -= 1;
  assert.equal(x.champ.won().n, 1);
});

test('nobody wins when every number was picked twice, or nobody played', () => {
  for (const picks of [[2, 2, 7, 7], [undefined, undefined]]) {
    const x = setup(picks);
    x.clock.startAt -= asked + 3000;
    x.room.message(x.phones[0], fr('champ'));
    assert.deepEqual(x.phones[1].all('champ'), [[{ n: 0 }]]);
    assert.equal(x.champ.isWinner(undefined), false);
  }
});

test('what the winner says gets through, however many others shout', async () => {
  const x = setup([2, 2, 7]), winner = publicId(id(2));
  x.clock.startAt -= asked + 3000;
  x.room.message(x.phones[0], fr('champ'));
  const said = '色々分析して、本当に疲れました。応援してくれた人ありがとう';
  x.room.message(x.phones[2], fr('shout', 'champ', said));
  const add = (p, text) => x.shouts.add({ tag: { p, b: 0 } }, 'champ', text);
  for (let i = 0; i < 500; i++) assert.ok(add('p' + (i % 50), 'えぐい') || i >= 1500);
  await wait(20);
  assert.ok(x.phones[0].all('shouts').at(-1)[1].some((r) => r[1] === winner && r[3] === said));
  assert.ok(x.shouts.qs.get('champ').length <= 400);
  assert.equal(add('q', 'あ'.repeat(41)), false);
  // And to someone who comes in late.
  x.room.message(x.phones[1], fr('shouts'));
  assert.ok(x.phones[1].all('shouts').at(-1)[1].some((r) => r[3] === said));
});
