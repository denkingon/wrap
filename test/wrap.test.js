'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Wrap } = require('../src/wrap');
const { createServer } = require('../src/server');
const content = require('../public/wrap/content.json');

const id = (n) => 'device-0000-0000-' + String(n).padStart(4, '0');

test('first answer counts, bad values are ignored', () => {
  const w = new Wrap(content);
  assert.equal(w.merge('x', {}).ok, false);
  assert.equal(w.merge(id(1), null).ok, false);
  assert.equal(w.merge(id(1), { borrow: 9, dawn: '2', nope: 1, __proto__: { bug: 0 } }).changed, false);
  assert.equal(w.results().people, 0);
  assert.equal(w.merge(id(1), { bld: 1, borrow: 3 }).changed, true);
  assert.equal(w.merge(id(1), { borrow: 0, dawn: 0 }).answers.borrow, 3);
  const r = w.results();
  assert.deepEqual(r.q.borrow, [0, 0, 0, 1]);
  assert.deepEqual(r.buildings[1], { id: 'basil', people: 1, answered: 2, correct: 1 });
});

test('number game counts from 1 and the size limit holds', () => {
  const w = new Wrap(content, { maxPeople: 2 });
  w.merge(id(1), { num: 1 });
  w.merge(id(2), { num: 30 });
  assert.equal(w.merge(id(3), { num: 2 }).error, 'full');
  const { num } = w.results().q;
  assert.equal(num[0], 1);
  assert.equal(num[29], 1);
});

test('answers to removed questions stay stored but are not counted', () => {
  const w = new Wrap(content);
  w.load([[id(1), { bld: 0, borrow: 3, dawn: 3, hour: 2, cloth: 3, type: 1 }]]);
  const r = w.results();
  assert.equal(r.people, 1);
  assert.deepEqual(r.q.dawn, [0, 0, 0, 1]);
  assert.equal(r.q.hour, undefined);
  assert.equal(r.q.cloth, undefined);
  assert.deepEqual(r.buildings[0], { id: 'paprika', people: 1, answered: 2, correct: 2 });
  assert.deepEqual(w.merge(id(1), { bug: 0 }).answers, { bld: 0, borrow: 3, dawn: 3, hour: 2, cloth: 3, type: 1, bug: 0 });
});

test('content is complete in both languages', () => {
  const walk = (o, path) => {
    if (!o || typeof o !== 'object') return;
    if ('ja' in o || 'en' in o) assert.ok(o.ja && o.en, path);
    for (const [k, v] of Object.entries(o)) walk(v, path + '/' + k);
  };
  walk(content, '');
  for (const c of content.cards) if (c.type === 'quiz') assert.ok(c.choices[c.answer], c.id);
});

test('GET and POST /api/wrap', async () => {
  const srv = createServer({ port: 0, hostKey: 'k' });
  const url = `http://localhost:${await srv.listen()}/api/wrap`;
  const post = (body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    assert.equal((await post({ id: 'short', answers: {}, v: 1 })).status, 400);
    const old = await (await post({ id: id(2), answers: { bug: 0 } })).json(); // a page from before the live show
    assert.equal(old.mine, undefined);
    assert.equal(old.people, 0);
    const r = await (await post({ id: id(1), answers: { bug: 0 }, v: 1 })).json();
    assert.deepEqual(r.mine, { bug: 0 });
    assert.equal((await (await fetch(url)).json()).q.bug[0], 1);
    await post({ id: id(3), answers: { bug: 0 }, v: 1 });
    assert.equal((await (await post({ id: id(4), leave: true, v: 1 })).json()).people, 2, 'someone who never came in');
    const left = await (await post({ id: id(1), leave: true, v: 1 })).json(); // one phone starts over
    assert.equal(left.people, 1);
    assert.equal(left.q.bug[0], 1, 'the other one stays');
  } finally { await srv.close(); }
});
