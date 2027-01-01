'use strict';
const test = require('node:test');
const assert = require('node:assert');
const WebSocket = require('ws');
const { Room, addStamps, EXTRA } = require('../src/room');
const { Crowd, GUEST_PREFIX, cleanName, publicId, MASK } = require('../src/crowd');
const { Made, SHAPES, COLORS, MAX_CHARS } = require('../src/made');
const { createServer } = require('../src/server');
const content = require('../public/wrap/content.json');
const stamps = require('fs').readFileSync(require('path').join(__dirname, '../public/wrap/stamps.js'), 'utf8');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const id = (n) => 'device-0000-0000-' + String(n).padStart(4, '0');
const fr = (e, ...a) => JSON.stringify({ e, a });
function fake() {
  const got = [];
  return { readyState: 1, got, send: (m) => got.push(JSON.parse(m)), last: (e) => got.filter((m) => m.e === e).at(-1)?.a[0] };
}

test('stamps: only your own building and the shared ones, sent with who tapped', async () => {
  const s = fake(), other = fake(), dead = { readyState: 1, send() { throw new Error('closed'); } };
  const room = new Room(() => [dead, s, other]);
  new Crowd({ room, buildings: 5, save: async () => {}, every: 5 });
  addStamps(room, 10);
  room.message(s, fr('stamp', [1, 0, 0, 0, 0, 0, 0]));
  await wait(30);
  assert.equal(other.last('stamps'), undefined, 'nothing before coming in');
  room.message(s, fr('join', { id: id(1), b: 2, name: 'a' }));
  for (const bad of ['x', 'null', '{"e":"nope"}', fr('stamp', [1, 0]), fr('stamp', [99, 0, 0, 0, 0, 0, 0]), fr('stamp', [-1, 0, 0, 0, 0, 0, 0]), fr('stamp', ['1', 0, 0, 0, 0, 0, 0]), fr('stamp', [0, 0, 0, 0, 0, 0, 0]), fr('stamp', null)]) room.message(s, bad);
  await wait(30);
  assert.equal(other.last('stamps'), undefined);
  room.message(s, fr('stamp', [2, 1, 0, 0, 0, 0, 0]));
  room.message(s, fr('stamp', [1, 0, 0, 1, 1, 0, 0]));
  await wait(30);
  const p = publicId(id(1));
  assert.deepEqual(other.last('stamps').sort((x, y) => (String(x[1]) < String(y[1]) ? -1 : 1)), [[p, 2, 3], [p, 'laugh', 1], [p, 'mochu', 1], [p, 'pine', 1]]);
});

test('stamps: one person has a share, and a crowd is not slowed down', async () => {
  const s = [fake(), fake(), fake()], got = fake();
  const room = new Room(() => [...s, got]);
  new Crowd({ room, buildings: 5, save: async () => {}, every: 5 });
  addStamps(room, 5);
  s.forEach((x, i) => room.message(x, fr('join', { id: id(i), b: 0 })));
  const sum = () => got.got.filter((m) => m.e === 'stamps').flatMap((m) => m.a[0]).reduce((n, r) => n + r[2], 0);
  for (let i = 0; i < 10; i++) room.message(s[0], fr('stamp', [3, 2, 0, 0, 0, 0, 0]));
  await wait(20);
  assert.ok(sum() >= 8 && sum() <= 12, 'one: ' + sum());
  const before = sum();
  for (const x of s.slice(1)) room.message(x, fr('stamp', [5, 0, 0, 0, 0, 0, 0]));
  await wait(20);
  assert.equal(sum() - before, 10, 'the others have their own');
  await wait(700);
  room.message(s[0], fr('stamp', [2, 0, 0, 0, 0, 0, 0]));
  await wait(20);
  assert.equal(sum() - before, 12, 'and it comes back');
});

test('names are short, plain and may be empty', () => {
  assert.equal(cleanName('  た\u202eろ\n\u200bう  '), 'た ろ う');
  assert.equal(cleanName('あ'.repeat(50)), 'あ'.repeat(10));
  assert.equal(cleanName('e' + '\u0301\u0302\u0303\u0304\u0305\u0306'.repeat(20)).length <= 3, true);
  assert.equal(cleanName('😀'.repeat(20)), '😀'.repeat(10));
  for (const x of [null, 5, {}, '   ']) assert.equal(cleanName(x), '');
});

test('crowd: once the show is over other people are masked, and nothing stored changes', async () => {
  const [a, b] = [fake(), fake()], kept = new Map();
  let over = false;
  const room = new Room(() => [a, b]);
  const crowd = new Crowd({ room, buildings: 5, save: async () => {}, store: { put: (k, v) => kept.set(k, v) }, every: 5, masked: () => over });
  room.message(a, fr('join', { id: id(1), b: 0, name: 'さむ' }));
  over = true;
  room.message(b, fr('join', { id: id(2), b: 1 }));
  const p = publicId(id(1)), q = publicId(id(2));
  assert.deepEqual(b.last('crowd').add, [[p, 0, MASK], [q, 1, '']]);
  room.message(a, fr('join', { id: id(1), b: 0, name: 'さむ' }));
  assert.deepEqual(a.last('me'), { p, name: 'さむ' }, 'your own stays readable');
  assert.equal(kept.get('guest:' + p).name, 'さむ');
  assert.deepEqual((await crowd.admin({ action: 'list' }))[1].people, [[p, 0, 'さむ']]);
  crowd.stop();
});

test('crowd: arrivals, two tabs, leaving, and hiding a name for good', async () => {
  const [a, a2, b] = [fake(), fake(), fake()];
  let open = [a, a2, b], saved = null;
  const room = new Room(() => open);
  const crowd = new Crowd({ room, buildings: 5, save: async (v) => { saved = v; }, every: 5 });
  for (const j of [null, { id: 'x', b: 1 }, { id: id(1), b: 5 }, { id: id(1), b: '1' }]) room.message(a, fr('join', j));
  assert.equal(crowd.people().size, 0);
  room.message(a, fr('join', { id: id(1), b: 0, name: 'さむ' }));
  room.message(a2, fr('join', { id: id(1), b: 0, name: 'さむ' }));
  assert.equal(crowd.watching(), 2, 'two tabs are one, and one is at the entrance');
  room.message(b, fr('join', { id: id(2), b: 1 }));
  assert.equal(crowd.watching(), 2);
  const p = publicId(id(1)), q = publicId(id(2));
  assert.deepEqual(b.last('crowd'), { all: true, add: [[p, 0, 'さむ'], [q, 1, '']], del: [] });
  assert.ok(!JSON.stringify(b.got).includes(id(1)), 'ids stay on the server');
  await wait(20);
  open = [a, b]; room.close(a2); await wait(20);
  assert.deepEqual(b.last('crowd').del, [], 'still here in the other tab');
  assert.deepEqual((await crowd.admin({ action: 'remove', p }))[1].people, []);
  assert.deepEqual(a.last('me'), { p, name: '' });
  await wait(20);
  assert.deepEqual(b.last('crowd').add, [[p, 0, '']]);
  room.message(a, fr('join', { id: id(1), b: 0, name: 'again' }));
  assert.equal(a.last('me').name, '');
  const next = new Crowd({ room: new Room(() => []), buildings: 5, save: async () => {}, every: 5 });
  next.load(saved);
  assert.ok(next.hidden.has(p));
  room.message(b, fr('join', { id: id(2), b: 1, name: 'びー' }));
  await crowd.admin({ action: 'names', on: false }); await wait(20);
  assert.ok(a.last('crowd').add.every((x) => x[2] === ''));
  open = [a]; room.close(b); await wait(20);
  assert.deepEqual([...crowd.people().keys()], [p, q], 'whoever closes the page stays');
  assert.deepEqual([...crowd.online().keys()], [p]);
  await crowd.forget(id(2)); await wait(20);
  assert.deepEqual(a.last('crowd').del, [q], 'whoever starts over goes');
  assert.equal((await crowd.admin({ action: 'x' }))[0], 400);
});

test('crowd: stored, back after a restart, and early arrivals keep their building', async () => {
  const kept = new Map(), store = { put: async (k, v) => { kept.set(k, structuredClone(v)); }, delete: async (k) => { kept.delete(k); } };
  const rows = () => [...kept].map(([k, v]) => [k.slice(GUEST_PREFIX.length), v]);
  const make = (open) => { const room = new Room(() => open); return { room, crowd: new Crowd({ room, buildings: 5, save: async () => {}, store, every: 5 }) }; };
  const a = fake(), one = make([a]);
  one.room.message(a, fr('join', { id: id(1), b: 0, name: 'さむ' }));
  assert.ok(!JSON.stringify([...kept]).includes(id(1)), 'the id is not in it');
  const b = fake(), votes = [[id(1), { bld: 0 }], [id(2), { bld: 3 }], [id(3), {}], [id(4), { bld: 9 }]];
  const two = make([b]);
  two.crowd.load(null, rows(), votes);
  two.room.message(b, fr('peek'));
  const p = publicId(id(1)), q = publicId(id(2));
  assert.deepEqual(b.last('crowd'), { all: true, add: [[q, 3, ''], [p, 0, 'さむ']], del: [] });
  two.room.message(b, fr('join', { id: id(2), b: 3, name: 'びー' })); await wait(20);
  assert.deepEqual(b.last('crowd').add, [[q, 3, 'びー']], 'the name comes with the next visit');
  assert.equal(kept.size, 2);
  await two.crowd.admin({ action: 'remove', p });
  assert.equal(kept.get(GUEST_PREFIX + p).name, '', 'a name can go though its phone is away');
  two.room.message(b, fr('join', { id: id(2), b: 1, name: 'びー' })); await wait(20);
  assert.equal(kept.get(GUEST_PREFIX + q).b, 1);
  await two.crowd.forget(id(1));
  assert.deepEqual([...kept.keys()], [GUEST_PREFIX + q]);
});

test('made stamps: limits, everyone can press them, and /admin takes the words away', async () => {
  const [a, b] = [fake(), fake()], kept = new Map();
  const store = { put: async (k, v) => { kept.set(k, v); } };
  const room = new Room(() => [a, b]);
  new Crowd({ room, buildings: 5, save: async () => {}, every: 5 });
  const made = new Made({ room, store, every: 5 });
  addStamps(room, 5, made);
  const make = (s, text, shape = 'sign', color = 1) => { room.message(s, fr('make', { text, shape, color })); return s.last('making'); };
  assert.equal(make(a, 'x'), undefined, 'not before coming in');
  room.message(a, fr('join', { id: id(1), b: 0 }));
  room.message(b, fr('join', { id: id(2), b: 1 }));
  for (const bad of [['', 'sign', 1], ['123456789', 'sign', 1], ['a', 'star', 1], ['a', 'sign', 8], [{}, 'sign', 1]]) assert.deepEqual(make(a, ...bad), { error: 'no' });
  const p = publicId(id(1));
  assert.deepEqual(make(a, ' 優勝 '), { id: 'm1' });
  assert.deepEqual(make(b, '優勝'), { id: 'm1' }, 'the same stamp is not made twice');
  await wait(20);
  assert.deepEqual(b.last('made').add, [['m1', p, '優勝', 'sign', 1]]);
  room.message(b, fr('stamp', [0, 0, 0, 0, 0, 0, 0], { m1: 2, m9: 1, laugh: 1, __proto__: 1 }));
  await wait(20);
  assert.deepEqual(a.last('stamps'), [[publicId(id(2)), 'm1', 2]]);
  make(a, 'に'); make(a, 'さん');
  assert.deepEqual(make(a, 'よん'), { error: 'full' });
  room.message(b, fr('unmake', 'm2'));
  assert.ok(made.ok('m2'), "only one's own");
  room.message(a, fr('unmake', 'm2'));
  assert.deepEqual(make(a, 'よん'), { id: 'm4' });
  await made.admin({ action: 'hide', id: 'm1' }); await wait(20);
  assert.ok(b.last('made').del.includes('m1'));
  assert.deepEqual(make(b, '優勝', 'pill', 3), { error: 'no' });
  const late = fake(), next = new Made({ room: new Room(() => [late]), store, every: 5 });
  next.load([...kept].map(([k, v]) => [k.slice(5), v]), false);
  next.room.open(late);
  assert.deepEqual(late.last('made').add.map((x) => x[0]), ['m3', 'm4']);
  assert.equal(next.last, 4);
  await next.admin({ action: 'off' }); await wait(20);
  assert.equal(late.last('made').off, true);
  assert.equal(next.ok('m3'), false);
  assert.equal((await made.admin({}))[0], 400);
});

test('stamp colours follow content.json', () => {
  const colors = [...stamps.matchAll(/^ {4}\d: .*color: '(#\w+)'/gm)].map((m) => m[1]);
  assert.deepEqual(colors, content.buildings.map((b) => b.color));
});

test('the phone and the server list the same extra stamps', () => {
  assert.deepEqual([...stamps.match(/EXTRA = \[(.*?)\]/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]), EXTRA);
  assert.deepEqual([...stamps.match(/ SHAPES = \[(.*?)\]/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]), SHAPES);
  assert.equal(stamps.match(/ COLORS = \[(.*?)\]/)[1].split(',').length, COLORS);
  assert.equal(Number(stamps.match(/MAX_CHARS = (\d+)/)[1]), MAX_CHARS);
});

test('names need the admin key', async () => {
  const srv = createServer({ port: 0, hostKey: 'k', trial: false });
  try {
    const r = await fetch(`http://localhost:${await srv.listen()}/api/wrap/crowd`, { method: 'POST', body: '{"action":"list"}' });
    assert.equal(r.status, 403);
  } finally { await srv.close(); }
});

test('270 phones see each other and keep messages small', async () => {
  const srv = createServer({ port: 0, hostKey: 'k' });
  const base = `ws://localhost:${await srv.listen()}`;
  try {
    const phones = await Promise.all(Array.from({ length: 270 }, (_, i) => new Promise((ok, no) => {
      const ws = new WebSocket(base + '/api/wrap/ws');
      const p = { ws, seen: new Set(), frames: 0, max: 0 };
      ws.on('message', (d) => {
        const m = JSON.parse(d);
        if (m.e === 'crowd') { m.a[0].add.forEach((x) => p.seen.add(x[0])); m.a[0].del.forEach((x) => p.seen.delete(x)); }
        if (m.e === 'stamps') { p.frames++; p.max = Math.max(p.max, d.length); }
      });
      ws.on('open', () => { ws.send(fr('join', { id: id(i), b: i % 5, name: 'なまえ' + i })); ok(p); }).on('error', no);
    })));
    await wait(1200);
    for (const p of phones) assert.equal(p.seen.size, 270);
    for (let r = 0; r < 5; r++) { phones.forEach((p) => p.ws.send(fr('stamp', [2, 1, 0, 1, 1, 1, 0]))); await wait(100); }
    await wait(600);
    for (const p of phones) { assert.ok(p.frames >= 1 && p.frames <= 6); assert.ok(p.max < 600, 'bytes: ' + p.max); }
    phones[0].ws.close();
    await wait(900);
    assert.equal(srv.room.size, 269);
    assert.equal(phones[1].seen.size, 270, 'whoever closes the page stays');
    const old = new WebSocket(base + '/ws');
    await new Promise((r) => old.on('open', r));
    old.send('{"t":"ping"}');
    assert.equal(String((await new Promise((r) => old.on('message', r)))), '{"t":"pong"}');
  } finally { await srv.close(); }
});
