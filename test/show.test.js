'use strict';
const test = require('node:test');
const assert = require('node:assert');
const T = require('../public/wrap/timeline.js');
const { createServer } = require('../src/server');
const { ranged } = require('../src/media');
const content = require('../public/wrap/content.json');

const shots = (n, secs = 5) => Array.from({ length: n }, (_, i) => ({ id: String(i), secs }));
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, ...new Array(3000).fill(7)]);

test('the show lasts three to nine minutes, with or without photos', () => {
  for (const n of [0, 9, 15, 24]) {
    const line = T.build(content.cards, shots(n, 7), content.live.secs);
    assert.ok(line.total >= 200000 && line.total <= 540000, `${n} photos: ${line.total / 1000}s`);
    line.steps.forEach((s, i) => { assert.equal(s.from, i ? line.steps[i - 1].to : 0); assert.ok(s.to - s.from >= 3000); });
  }
});

test('every phone is on the card that the time says', () => {
  const line = T.build(content.cards, shots(2), 300);
  assert.equal(T.at(line, 0, 5).k, 'none');
  assert.deepEqual(T.at(line, 1000, 400), { k: 'wait', left: 600 });
  assert.equal(T.at(line, 1000, 1000).i, line.steps[0].i);
  const s = line.steps[5];
  assert.equal(T.at(line, 1000, 1000 + s.from).i, s.i);
  assert.equal(T.at(line, 1000, 1000 + s.to - 1).i, s.i);
  assert.equal(T.at(line, 1000, 1000 + line.total).k, 'end');
});

test('partial requests for videos', () => {
  const b = Uint8Array.from({ length: 10 }, (_, i) => i);
  assert.equal(ranged(b, 'x', null).status, 200);
  assert.deepEqual([...ranged(b, 'x', 'bytes=2-4').body], [2, 3, 4]);
  assert.deepEqual([...ranged(b, 'x', 'bytes=-3').body], [7, 8, 9]);
  assert.equal(ranged(b, 'x', 'bytes=8-99').headers['Content-Range'], 'bytes 8-9/10');
  assert.equal(ranged(b, 'x', 'bytes=10-').status, 416);
});

async function withServer(opts, fn) {
  const srv = createServer({ port: 0, hostKey: 'k', wrapContent: { ...content, live: { startAt: '2099-01-01T00:00:00Z', secs: 300 } }, ...opts });
  const base = `http://localhost:${await srv.listen()}/api/wrap`;
  const call = async (method, path, body, key) => {
    const r = await fetch(base + path, { method, body, headers: { 'Content-Type': 'application/octet-stream', ...(key && { 'x-key': key }) } });
    return { status: r.status, json: await r.json() };
  };
  try { await fn(call, base); } finally { await srv.close(); }
}

test('nobody can change the show without the key', async () => {
  const key = 'a-long-enough-test-key';
  const keyHash = require('crypto').createHash('sha256').update(key).digest('hex');
  await withServer({ keyHash: undefined }, async (call) => {
    assert.equal((await call('POST', '/show', '{"action":"now"}', key)).status, 403);
    assert.equal((await call('POST', '/media', JPEG)).status, 403);
  });
  await withServer({ keyHash }, async (call, base) => {
    assert.equal((await call('POST', '/show', '{"action":"now"}', 'wrong-key-wrong-key')).status, 403);
    await fetch(base, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'device-0000-0000-0001', answers: { dawn: 1 }, v: 1 }) });
    const r = await call('POST', '/show', '{"action":"now"}', key);
    assert.equal(r.status, 200);
    assert.ok(Math.abs(r.json.startAt - r.json.now - 10000) < 200);
    assert.equal((await (await fetch(base)).json()).people, 1, 'votes survive a start outside a trial');
    const r2 = await call('POST', '/show', '{"action":"planned"}', key);
    assert.equal(r2.json.run, undefined);
    assert.equal((await (await fetch(base)).json()).people, 1, 'and going back to the plan');
  });
});

test('photos: add, read, remove, and locked while the show runs', async () => {
  await withServer({ trial: true }, async (call, base) => {
    assert.equal((await call('POST', '/media', new Uint8Array(50))).status, 400);
    const { item } = (await call('POST', '/media?caption=hi', JPEG)).json;
    const r = await fetch(base + '/media/' + item.id);
    assert.equal(r.headers.get('content-type'), 'image/jpeg');
    assert.deepEqual(new Uint8Array(await r.arrayBuffer()), JPEG);
    assert.equal((await (await fetch(base)).json()).live.media[0].caption, 'hi');
    await call('POST', '/show', JSON.stringify({ action: 'at', at: Date.now() - 1000 }));
    assert.equal((await call('DELETE', '/media/' + item.id)).status, 409);
    await call('POST', '/show', '{"action":"planned"}');
    assert.equal((await call('DELETE', '/media/' + item.id)).status, 200);
    assert.equal((await fetch(base + '/media/' + item.id)).status, 404);
  });
});

test('the photo that belongs on a card: one at a time, and no card of its own', async () => {
  await withServer({ trial: true }, async (call, base) => {
    const T = require('../public/wrap/timeline.js');
    assert.equal((await call('POST', '/media?place=nowhere', JPEG)).status, 400);
    const one = (await call('POST', '/media?place=onsen', JPEG)).json.item;
    const two = (await call('POST', '/media?place=onsen', JPEG)).json.item;
    const { media } = (await (await fetch(base)).json()).live;
    assert.deepEqual(media.map((x) => x.id), [two.id]);
    assert.equal((await fetch(base + '/media/' + one.id)).status, 404);
    assert.equal(T.build(content.cards, media, 480).total, T.build(content.cards, [], 480).total);
    // A cut-out (see-through) goes on a card, and nowhere else.
    const webp = new Uint8Array([...'RIFF1234WEBP'].map((c) => c.charCodeAt()).concat(new Array(3000).fill(7)));
    for (const [type, bytes] of [['image/png', new Uint8Array([0x89, 0x50, 0x4e, 0x47, ...new Array(3000).fill(7)])], ['image/webp', webp]]) {
      assert.equal((await call('POST', '/media', bytes)).status, 400);
      const { item } = (await call('POST', '/media?place=onsen', bytes)).json;
      const r = await fetch(base + '/media/' + item.id);
      assert.equal(r.headers.get('content-type'), type);
      assert.deepEqual(new Uint8Array(await r.arrayBuffer()), bytes);
      assert.deepEqual((await (await fetch(base)).json()).live.media.map((x) => [x.id, x.type]), [[item.id, type]]);
      // A WebP is a strip with photos for behind the words: the card stays two seconds longer.
      const cards = [{ type: 'farewell', secs: 10, photo: 'onsen' }]; // no card asks for it in tonight's show
      assert.equal(T.build(cards, [item], 480).total - T.build(cards, [], 480).total, type === 'image/webp' ? 2000 : 0);
    }
  });
});

test('a trial can go back to the waiting screen and begin again from zero', async () => {
  await withServer({ trial: true }, async (call, base) => {
    const vote = async (run) => (await fetch(base, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'device-0000-0000-0001', answers: { dawn: 1 }, run, v: 1 }) })).json();
    assert.equal((await vote()).people, 1);
    const back = (await call('POST', '/show', '{"action":"planned"}')).json;
    assert.equal(back.startAt, back.planned);
    assert.ok(back.run);
    assert.equal((await (await fetch(base)).json()).people, 0);
    // A phone that was closed meanwhile sends what it answered before.
    const old = await vote();
    assert.equal(old.people, 0);
    assert.equal(old.mine, undefined);
    assert.equal(old.live.run, back.run);
    assert.equal((await vote(back.run)).people, 1);
    await new Promise((r) => setTimeout(r, 5));
    assert.notEqual((await call('POST', '/show', '{"action":"now"}')).json.run, back.run);
    assert.equal((await (await fetch(base)).json()).people, 0);
  });
});

test('the unsent messages are over before their card is, with many photos too', (test) => {
  global.window = {};
  require('../public/wrap/unsent.js');
  const i = content.cards.findIndex((c) => c.type === 'unsent'), c = content.cards[i];
  if (!c) return test.skip('the card has been taken out');
  const last = window.WRAP_UNSENT.times(c.runs.reduce((n, r) => n + r.n, 0), c.replies.says.length, c.replies.pause).at(-1);
  delete global.window;
  for (const n of [0, 12, 40]) {
    const s = T.build(content.cards, shots(n), content.live.secs).steps.find((x) => x.i === i);
    assert.ok(s.to - s.from >= last + 1500, `${n} photos`);
  }
});

test('a solo room waits until its person starts it, whatever the real start time is', async () => {
  await withServer({ trial: true, solo: true }, async (call, base) => {
    const live = (await (await fetch(base)).json()).live;
    assert.equal(live.solo, true);
    assert.ok(live.startAt - live.now > 30 * 864e5);
    const r = (await call('POST', '/show', '{"action":"now"}')).json;
    assert.ok(Math.abs(r.startAt - r.now - 10000) < 200);
  });
});

test('a song for the whole Wrap is no photo: the show stays as long as it was', async () => {
  const { Media } = require('../src/media');
  const T = require('../public/wrap/timeline.js');
  const cards = require('../public/wrap/content.json').cards;
  const store = new Map();
  const media = new Media({ get: async (k) => store.get(k), put: async (k, v) => { store.set(k, v); }, delete: async (k) => { store.delete(k); } });
  const m4a = new Uint8Array(2000); m4a.set([0, 0, 0, 28, 0x66, 0x74, 0x79, 0x70]);
  assert.ok((await media.add(m4a, { secs: 90, finale: true })).item);
  const before = T.build(cards, media.items);
  assert.equal((await media.add(m4a, { place: 'song' })).item.place, 'song');
  assert.deepEqual(T.build(cards, media.items), before);
  assert.equal((await media.add(m4a, { place: 'song' })).item.finale, undefined);
  assert.equal(media.items.length, 2, 'a new song takes the place of the old one');
  assert.equal((await media.add(new Uint8Array([0xff, 0xd8, 0xff, 0, 0]), { place: 'song' })).error, 'not a song');
  const big = new Uint8Array(3 * 1024 * 1024 + 1); big.set(m4a);
  assert.equal((await media.add(big, { place: 'song' })).error, 'not a song');
  assert.equal((await media.add(m4a, { place: 'onsen' })).error, 'not a photo');
});

test('the cut-out that was sent through the box for photos is on its card, with no card of its own', async () => {
  const { Media } = require('../src/media');
  const T = require('../public/wrap/timeline.js');
  const cards = require('../public/wrap/content.json').cards;
  const video = { id: 'v', type: 'video/mp4', size: 9, secs: 56.8, caption: '', finale: true }, photo = { type: 'image/jpeg', size: 40869, secs: 5, caption: '' };
  const kept = [video, { id: '9af94a835637e8a5834962d7', ...photo }, { id: 'another', ...photo }];
  const store = new Map([['media', kept]]);
  const media = new Media({ get: async (k) => store.get(k), put: async (k, v) => { store.set(k, v); }, delete: async (k) => { store.delete(k); } });
  await media.load();
  assert.deepEqual(media.items, [video, { ...kept[1], place: 'onsen', flat: true }, kept[2]]);
  assert.deepEqual(kept[1], { id: '9af94a835637e8a5834962d7', ...photo }, 'the stored list stays as it is');
  assert.deepEqual(T.build(cards, media.items), T.build(cards, [video, kept[2]]));
  // Sent once more, through the right box, it takes the place of this one.
  const { item } = await media.add(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0]), { place: 'onsen' });
  await media.load();
  assert.deepEqual(media.items, [video, kept[2], item]);
  assert.equal(item.flat, undefined);
});
