'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Game, cleanName } = require('../src/game');

function makeGame(steps) {
  let t = 1000000;
  let id = 0;
  const g = new Game({ steps }, { now: () => t, idGen: () => 'p' + ++id });
  return { g, advance: (ms) => (t += ms) };
}
const quiz = { type: 'quiz', question: 'Q', choices: ['a', 'b', 'c', 'd'], answer: 2, time: 10 };

test('join validates name and building', () => {
  const { g } = makeGame([{ type: 'lobby' }]);
  assert.equal(g.join({ name: '  ', building: 'basil' }).reason, 'name_required');
  assert.equal(g.join({ name: 'A', building: 'nope' }).reason, 'building_required');
  const r = g.join({ name: 'Aki', building: 'basil' });
  assert.ok(r.ok);
  assert.equal(g.join({ playerId: r.player.id }).rejoined, true);
  assert.equal(g.players.size, 1);
});

test('cleanName strips control chars and caps length', () => {
  assert.equal(cleanName('a\u0000b   c'), 'ab c');
  assert.equal(cleanName('x'.repeat(50)).length, 20);
});

test('quiz scoring rewards correct and fast answers', () => {
  const { g, advance } = makeGame([{ type: 'lobby' }, quiz, { type: 'end' }]);
  const a = g.join({ name: 'A', building: 'paprika' }).player;
  const b = g.join({ name: 'B', building: 'basil' }).player;
  const c = g.join({ name: 'C', building: 'basil' }).player;
  g.next();
  assert.equal(g.step.type, 'quiz');
  assert.ok(g.answer(a.id, 2).ok);
  advance(5000);
  assert.ok(g.answer(b.id, 2).ok);
  assert.equal(g.answer(b.id, 1).reason, 'already_answered');
  assert.ok(g.answer(c.id, 0).ok);
  assert.equal(g.stepState.phase, 'locked', 'locks when everyone answered');
  assert.equal(g.next(), 'revealed');
  assert.equal(a.score, 1000);
  assert.equal(b.score, 750);
  assert.equal(c.score, 0);
  assert.deepEqual(g.distribution(), [1, 0, 2, 0]);
  const board = g.buildingBoard();
  assert.equal(board[0].id, 'paprika');
  assert.equal(board[1].average, 375);
});

test('answers after the deadline are rejected and tick locks', () => {
  const { g, advance } = makeGame([quiz]);
  const a = g.join({ name: 'A', building: 'paprika' }).player;
  g.join({ name: 'B', building: 'paprika' });
  advance(10001);
  assert.equal(g.answer(a.id, 2).reason, 'closed');
  assert.equal(g.tick(), true);
  assert.equal(g.stepState.phase, 'locked');
  g.addTime(10);
  assert.ok(g.answer(a.id, 2).ok);
});

test('player view hides the answer until reveal', () => {
  const { g } = makeGame([quiz]);
  const a = g.join({ name: 'A', building: 'rosemary' }).player;
  g.join({ name: 'B', building: 'rosemary' });
  let v = g.playerView(a.id);
  assert.equal(v.correctAnswer, undefined);
  assert.equal(v.distribution, undefined);
  assert.equal(JSON.stringify(v).includes('"answer"'), false);
  g.answer(a.id, 2);
  g.reveal();
  v = g.playerView(a.id);
  assert.equal(v.correctAnswer, 2);
  assert.equal(v.result.correct, true);
});

test('replay undoes points; poll gives no points', () => {
  const { g } = makeGame([quiz, { type: 'poll', question: 'P', choices: ['x', 'y'] }]);
  const a = g.join({ name: 'A', building: 'turmeric' }).player;
  g.answer(a.id, 2);
  g.reveal();
  assert.ok(a.score > 0);
  g.replayStep();
  assert.equal(a.score, 0);
  assert.equal(g.stepState.phase, 'open');
  g.goto(1);
  g.answer(a.id, 0);
  g.reveal();
  assert.equal(a.score, 0);
});

test('invalid shows are rejected', () => {
  assert.throws(() => new Game({ steps: [] }));
  assert.throws(() => new Game({ steps: [{ type: 'quiz', question: 'q', choices: ['a', 'b'], answer: 5 }] }));
  assert.throws(() => new Game({ steps: [{ type: 'wat' }] }));
});

test('bundled show.json is valid', () => {
  const show = require('../content/show.json');
  assert.doesNotThrow(() => new Game(show));
});

test('snapshot/restore keeps players, scores and answers', () => {
  const { Game } = require('../src/game');
  const show = { steps: [{ type: 'lobby' }, { type: 'quiz', question: 'Q', choices: ['a', 'b'], answer: 0, time: 30 }] };
  const g = new Game(show);
  const p = g.join({ name: 'A', building: 'basil' }).player;
  g.next();
  g.answer(p.id, 0);
  g.reveal();
  const snap = JSON.parse(JSON.stringify(g.snapshot()));
  const g2 = new Game(show);
  assert.ok(g2.restore(snap));
  assert.equal(g2.players.get(p.id).score, g.players.get(p.id).score);
  assert.equal(g2.players.get(p.id).connected, false);
  assert.equal(g2.stepIndex, 1);
  assert.equal(g2.stepState.phase, 'revealed');
  assert.equal(g2.stepState.answers.get(p.id).choice, 0);
});
