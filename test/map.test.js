'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { CELLS, GLOBE, PLACE, WORLD, km, farthest, round } = require('../public/wrap/map.js');
const dot = (x, y) => WORLD + GLOBE.findIndex(([a, b]) => a === x && b === y);
const near = (got, want, by) => assert.ok(Math.abs(got - want) <= by, `${got} is not about ${want}`);

test('distances between dots are about right', () => {
  const dorm = 240; // Fujisawa
  near(km(dorm, 0), 1145, 45); // Cape Soya
  near(km(dorm, CELLS.length - 5), 1500, 60); // Okinawa
  near(km(dorm, CELLS.length - 2), 1900, 60); // Yaeyama
  near(km(dorm, dot(3.5, 4.33)), 9560, 400); // London
  near(km(dorm, dot(26, 17.32)), 7800, 400); // Sydney
  assert.strictEqual(km(dorm, dorm), 0);
  for (let i = 0; i < CELLS.length; i++) assert.ok(km(dorm, i) < 2100);
  for (let i = 0; i < GLOBE.length; i++) assert.ok(km(dorm, WORLD + i) <= 20016);
});

test('the two farthest apart, and nothing for one place', () => {
  const all = [240, 0, 100, dot(3.5, 4.33), dot(49, 17.32)];
  const best = farthest(all);
  for (const a of all) for (const b of all) assert.ok(km(a, b) <= best.d);
  assert.strictEqual(farthest([]), null);
  assert.strictEqual(farthest([240]), null);
  assert.ok(PLACE > CELLS.length);
});

test('no finer than the dots', () => {
  assert.strictEqual(round(1234), 1230);
  assert.strictEqual(round(17949), 17900);
});
