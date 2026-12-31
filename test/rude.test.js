'use strict';
// The real list is not readable here, so these tests use a harmless word that is
// blocked by hand, and check that everyday words pass.
const test = require('node:test');
const assert = require('node:assert');
const LIST = require('../src/rude.json');
const { hash } = require('../src/rude');

test('a blocked word is found however it is written', () => {
  const path = require.resolve('../src/rude'), data = require.resolve('../src/rude.json');
  const keep = require.cache[data].exports;
  delete require.cache[path];
  require.cache[data].exports = { fine: ['てすとら', 'テストラ'], words: { plain: [hash('てすと')], short: [hash('てすと')], blank: [hash('て*と')], latin: [hash('test')], kata: [], whole: [hash('たぶん')] } };
  try {
    const { rude } = require('../src/rude');
    for (const x of ['てすと', 'テスト', 'ﾃｽﾄ', 'てーすーと', 'て す と', 'て、す・と', 'て🍣す🍣と', 'て○と', 'テ＊ト', 'の\u200bてすと！', 'TEST', 't e s t', 't.3.s.t', 'ｔｅｓｔ', 'たぶん']) assert.equal(rude(x), true, x);
    for (const x of ['てすとら', 'テストラ', 'てと', 'たぶんね', 'late start', 'te', '🍣']) assert.equal(rude(x), false, x);
  } finally { require.cache[data].exports = keep; delete require.cache[path]; }
});

test('everyday words are not blocked, and the list is not readable', () => {
  const { rude } = require('../src/rude');
  for (const x of ['駐違車反', '優勝', '半額半額', 'おはよう', '帰ろう', 'かえろう', 'ピエロ', 'パチンコ', 'まんげつ', 'いっぱい', 'あけおめことよろ', 'たいへんたいへん', '肉まん♡', '○○さん', '★', '🍣🍣', '455', '07/21', 'yes exam', 'cocktail', 'Essex', 'GOOD', 'H棟', 'うまい棒']) assert.equal(rude(x), false, x);
  for (const way of Object.values(LIST.words)) { assert.ok(way.length); assert.ok(way.every((h) => /^[0-9a-z]{6,12}$/.test(h))); }
});

test('a nickname and a written answer with a blocked word are left out', async () => {
  const { Room } = require('../src/room');
  const { Crowd } = require('../src/crowd');
  const { Writes } = require('../src/writes');
  const got = [];
  const room = new Room(() => []);
  const crowd = new Crowd({ room, buildings: 5, save: async () => {} });
  const writes = new Writes({ room, store: { put: async () => {} }, cards: [{ id: 'q', type: 'write', ideas: [] }] });
  const conn = { tag: null, emit: (...a) => got.push(a) };
  room.handlers.get('join')(conn, { id: 'device-0000-0000-0001', b: 0, name: 'S e x' });
  assert.equal(conn.tag.name, '');
  room.handlers.get('join')(conn, { id: 'device-0000-0000-0001', b: 0, name: 'ひなた' });
  assert.equal(conn.tag.name, 'ひなた');
  room.handlers.get('write')(conn, 'q', ['こたつ', 'sex']);
  assert.deepEqual(got.at(-1), ['wrote', 'q', ['こたつ']]);
  crowd.stop(); writes.stop();
  const content = require('../public/wrap/content.json');
  const { rude } = require('../src/rude');
  for (const c of content.cards.flatMap((x) => (x.also ? [x, x.also] : [x]))) for (const x of c.ideas || []) assert.equal(rude(x.ja), false, x.ja);
});

test('the stamp maker refuses a blocked word', () => {
  const { Made } = require('../src/made');
  const { Room } = require('../src/room');
  const got = [];
  const room = new Room(() => []);
  const made = new Made({ room, store: { put: async () => {} } });
  // "sex" is also an everyday word on forms, so it can stand here.
  room.handlers.get('make')({ tag: { p: 'x' }, emit: (...a) => got.push(a) }, { text: 'S.E.X', shape: 'pill', color: 0 });
  assert.deepEqual(got, [['making', { error: 'no' }]]);
  made.load([['m1', { p: 'x', text: 'sex', shape: 'pill', color: 0 }]], false);
  assert.equal(made.ok('m1'), false);
  made.stop();
});
