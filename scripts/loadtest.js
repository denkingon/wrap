'use strict';
// Load test against a running server (local or deployed). Uses the "demo" flow:
// N players join, answer the current quiz, host reveals. Does NOT reset the show afterwards
// unless --reset is passed.
//   node scripts/loadtest.js https://h-village-wrap.xxx.workers.dev HOSTKEY 120 [--reset]
const { io } = require('../test/helpers/client');

const [url, key, nArg] = process.argv.slice(2);
const N = Number(nArg || 120);
const RESET = process.argv.includes('--reset');
if (!url || !key) { console.error('usage: node scripts/loadtest.js URL HOST_KEY [N] [--reset]'); process.exit(1); }

const latest = new WeakMap();
const track = (s) => { s.on('state', (v) => latest.set(s, v)); return s; };
const once = (s, ev, pred = () => true, ms = 15000) => new Promise((res, rej) => {
  if (ev === 'state' && latest.has(s) && pred(latest.get(s))) return res(latest.get(s));
  const t = setTimeout(() => rej(new Error('timeout waiting for ' + ev)), ms);
  const h = (v) => { if (pred(v)) { s.off(ev, h); clearTimeout(t); res(v); } };
  s.on(ev, h);
});
const ack = (s, ...a) => new Promise((res) => s.emit(...a, res));

(async () => {
  const t0 = Date.now();
  const host = track(io(url, { auth: { role: 'host', key } }));
  const h0 = await Promise.race([once(host, 'state'), once(host, 'auth_error').then((e) => { throw new Error('auth_error ' + e); })]);
  console.log(`host ok: step ${h0.stepIndex + 1}/${h0.stepCount}, players ${h0.players}`);
  if (RESET) { await ack(host, 'cmd', 'resetAll'); }

  const blds = ['paprika', 'basil', 'rosemary', 'turmeric'];
  const players = await Promise.all(Array.from({ length: N }, async (_, i) => {
    const s = track(io(url, { auth: { role: 'player' } }));
    await once(s, 'state');
    const r = await ack(s, 'join', { name: 'LT' + i, building: blds[i % 4] });
    if (!r.ok) throw new Error('join failed ' + JSON.stringify(r));
    return s;
  }));
  const joined = await once(host, 'state', (v) => v.connected >= N);
  console.log(`${N} players joined in ${Date.now() - t0}ms (connected ${joined.connected})`);

  // Walk to the first quiz.
  let st = latest.get(host);
  for (let i = 0; i < st.stepCount && st.step.type !== 'quiz'; i++) {
    await ack(host, 'cmd', 'next');
    st = await once(host, 'state', (v) => v.version > st.version);
  }
  if (st.step.type !== 'quiz') throw new Error('no quiz in show');
  const q = st.step;
  await Promise.all(players.map((s) => once(s, 'state', (v) => v.phase === 'open' && v.stepIndex === st.stepIndex)));
  const ta = Date.now();
  const acks = await Promise.all(players.map((s, i) => ack(s, 'answer', i % 4 === 0 ? q.answer : (q.answer + 1) % q.choices.length)));
  console.log(`answers ok: ${acks.filter((a) => a.ok).length}/${N} in ${Date.now() - ta}ms`);
  await once(host, 'state', (v) => v.answered === N);
  await ack(host, 'cmd', 'reveal');
  const revs = await Promise.all(players.map((s) => once(s, 'state', (v) => v.phase === 'revealed')));
  const right = revs.filter((v) => v.result && v.result.correct).length;
  console.log(`revealed: ${right} correct (expected ${Math.ceil(N / 4)})`);
  const res = await fetch(url.replace(/\/$/, '') + '/api/results?key=' + encodeURIComponent(key));
  console.log('results status', res.status);
  if (RESET) await ack(host, 'cmd', 'resetAll');
  players.forEach((s) => s.close());
  host.close();
  console.log(`DONE in ${Date.now() - t0}ms`);
  setTimeout(() => process.exit(right === Math.ceil(N / 4) ? 0 : 1), 300);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
