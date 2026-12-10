'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { io } = require('socket.io-client');
const { createServer } = require('../src/server');
const { Game } = require('../src/game');

// Remember the latest state per socket so a wait never misses an event that already arrived.
const latest = new WeakMap();
function track(sock) {
  sock.on('state', (v) => latest.set(sock, v));
  return sock;
}
const once = (sock, ev, pred = () => true) => new Promise((res) => {
  if (ev === 'state' && latest.has(sock) && pred(latest.get(sock))) return res(latest.get(sock));
  const h = (v) => { if (pred(v)) { sock.off(ev, h); res(v); } };
  sock.on(ev, h);
});
const emitAck = (sock, ...args) => new Promise((res) => sock.emit(...args, res));

test('host + many players play a quiz end to end', async () => {
  const game = new Game({ steps: [
    { type: 'lobby' },
    { type: 'quiz', question: 'Q', choices: ['a', 'b', 'c', 'd'], answer: 1, time: 30 },
    { type: 'buildings' },
  ] });
  const srv = createServer({ port: 0, hostKey: 'secret', game, publicUrl: 'https://example.test' });
  const port = await srv.listen();
  const url = `http://localhost:${port}`;
  const N = 120;
  const blds = ['paprika', 'basil', 'rosemary', 'turmeric'];
  try {
    // Bad host key is rejected.
    const bad = io(url, { auth: { role: 'host', key: 'nope' }, transports: ['websocket'] });
    await once(bad, 'auth_error');
    bad.close();

    const host = track(io(url, { auth: { role: 'host', key: 'secret' }, transports: ['websocket'] }));
    await once(host, 'state');

    const players = await Promise.all(Array.from({ length: N }, async (_, i) => {
      const s = track(io(url, { auth: { role: 'player' }, transports: ['websocket'], forceNew: true }));
      await once(s, 'state');
      const r = await emitAck(s, 'join', { name: 'P' + i, building: blds[i % 4] });
      assert.ok(r.ok);
      return s;
    }));

    const lobby = await once(host, 'state', (v) => v.players === N);
    assert.equal(lobby.buildingCounts.paprika, N / 4);

    const r = await emitAck(host, 'cmd', 'next');
    assert.ok(r.ok);
    const quizStates = await Promise.all(players.map((s) => once(s, 'state', (v) => v.step.type === 'quiz')));
    assert.ok(quizStates.every((v) => v.correctAnswer === undefined));

    // Paprika answers right, others wrong.
    const acks = await Promise.all(players.map((s, i) => emitAck(s, 'answer', i % 4 === 0 ? 1 : 2)));
    assert.ok(acks.every((a) => a.ok));
    const locked = await once(host, 'state', (v) => v.answered === N);
    assert.equal(locked.phase, 'locked');

    await emitAck(host, 'cmd', 'next');
    const rev = await once(players[0], 'state', (v) => v.phase === 'revealed');
    assert.equal(rev.result.correct, true);
    assert.ok(rev.result.points >= 500);
    const hostRev = await once(host, 'state', (v) => v.phase === 'revealed');
    assert.deepEqual(hostRev.distribution, [0, N / 4, (3 * N) / 4, 0]);

    await emitAck(host, 'cmd', 'next');
    const b = await once(host, 'state', (v) => v.step.type === 'buildings');
    assert.equal(b.buildingBoard[0].id, 'paprika');

    // Reconnect keeps identity and score.
    const id = rev.me.id;
    players[0].close();
    const again = io(url, { auth: { role: 'player', playerId: id }, transports: ['websocket'], forceNew: true });
    const st = await once(again, 'state');
    assert.equal(st.me.id, id);
    assert.equal(st.me.score, rev.me.score);
    again.close();

    const info = await (await fetch(url + '/api/join-info')).json();
    assert.equal(info.url, 'https://example.test/');
    assert.ok(info.svg.startsWith('<svg'));
    assert.equal((await fetch(url + '/api/results?key=x')).status, 403);
    const results = await (await fetch(url + '/api/results?key=secret')).json();
    assert.equal(results.players.length, N);

    for (const p of ['/', '/host?key=secret', '/remote?key=secret', '/socket.io/socket.io.js']) {
      const res = await fetch(url + p);
      assert.equal(res.status, 200, p);
    }

    players.forEach((s) => s.close());
    host.close();
  } finally {
    await srv.close();
  }
});
