// From the end of the show until midnight, everyone's drawings jump a fence, in
// a strip above whatever people are looking at, with the drawer's name. Whoever
// taps the strip gets it over the whole screen. There, for the last two minutes,
// each one jumps exactly once and is counted: the last lands ten seconds before
// midnight, when newyear.js takes over. It never opens by itself.
// Every phone works the times out for itself, so they all show the same animal.
(function () {
  'use strict';
  const { el, t } = window.HV;
  const { svg } = window.WRAP_STROKES;
  const crowd = window.WRAP_CROWD;
  const UI = { count: { ja: '{n}匹', en: '{n}' }, close: { ja: 'とじる', en: 'Close' } };
  const JUMP = 3000; // ms from one side to the other
  const STROLL = 4000; // ms between two animals in the strip
  const FINAL = 120000; // the counted round takes at most this long
  const app = document.getElementById('app');
  const count = el('div', { class: 'num' });
  const lane = el('div', { class: 'lane' });
  const field = el('div', { class: 'meadow' });
  const shut = el('button', { class: 'skipout', onclick: (ev) => { ev.stopPropagation(); opened = 0; draw(); } });
  const box = el('div', { id: 'fence', hidden: true }, count, lane, el('div', { class: 'posts' }, el('i'), el('i'), el('i'), el('i')), field, shut);
  app.append(box);
  for (const n of [box, document.getElementById('until')]) n.addEventListener('click', () => { if (!box.hidden && opened !== s.at) { opened = s.at; draw(); } });

  // s: { at: midnight, from: end of the show, now(), bar: the show is over, lang, colors }
  let s = null, timer = null, opened = 0, herd = null, counted = 0;
  const jumping = new Map(); // key -> element
  const landed = new Map(); // p -> element

  // The same order on every phone. The keys are as good as random.
  const everyone = () => window.WRAP_DRAW.list().sort((a, b) => (a.p < b.p ? -1 : 1));
  // When the counted round starts and how fast it goes.
  function plan(n) {
    const end = s.at - 10300;
    const room = Math.min(FINAL, (end - s.from) * 0.75);
    const pace = n > 1 ? Math.min(3000, Math.max(700, 60000 / n), Math.max(50, (room - JUMP) / (n - 1))) : 3000;
    return { pace, start: end - JUMP - (n - 1) * pace };
  }

  function jump(key, x, since) {
    if (jumping.has(key)) return;
    const name = crowd.nameOf(x.p) || (x.mine && crowd.me.name);
    const n = el('div', { class: 'jumper', style: `--l:${-Math.round(since)}ms;--w:${lane.clientWidth}px` },
      el('div', { class: 'hop' }, svg(x.s, true)), name && el('span', null, name));
    n.dataset.p = x.p;
    jumping.set(key, n);
    lane.append(n);
  }
  // Those that made it stand around in the field, front ones over back ones.
  function land(x, i, n) {
    if (landed.has(x.p) || !field.clientWidth) return;
    const w = field.clientWidth, h = field.clientHeight;
    const size = Math.max(30, Math.min(110, Math.sqrt((w * h) / n) * 1.45));
    const spread = (k) => (i * k + 0.37) % 1; // even, but not in rows
    const y = spread(0.7548776662), node = el('div', { style: `left:${(spread(0.5698402910) * (w - size)).toFixed()}px;top:${(y * (h - size)).toFixed()}px;width:${size.toFixed()}px;z-index:${Math.round(y * 100)}` }, svg(x.s, true));
    landed.set(x.p, node);
    field.append(node);
  }
  function empty() {
    for (const m of [jumping, landed]) { for (const n of m.values()) n.remove(); m.clear(); }
    herd = null;
    counted = 0;
  }

  function draw() {
    clearTimeout(timer);
    const time = s ? s.now() : 0;
    const on = !!s && s.bar && s.at - time > 10000 && s.at - time < 3600000;
    const xs = on ? herd || everyone() : [];
    if (!xs.length) {
      if (!box.hidden) { box.hidden = true; app.classList.remove('fence', 'counting'); empty(); }
      if (on) timer = setTimeout(draw, 1000);
      return;
    }
    const { pace, start } = plan(xs.length);
    const big = opened === s.at, counting = big && time >= start;
    if (box.hidden || big !== app.classList.contains('counting')) {
      empty();
      box.hidden = false;
      app.classList.add('fence');
      app.classList.toggle('counting', big);
      box.classList.toggle('fast', pace < 500); // too close together to read the names
      shut.textContent = t(UI.close, s.lang);
    }
    if (counting) {
      herd = xs; // whoever draws from now on is too late for this round
      let over = 0;
      const gone = new Set(xs.map((x) => x.p));
      for (const x of window.WRAP_DRAW.list()) gone.delete(x.p); // what is left was removed in /admin
      xs.forEach((x, i) => {
        const since = time - start - i * pace;
        if (since < 0) return;
        if (since >= JUMP * 0.5) over++;
        if (gone.has(x.p)) return;
        if (since < JUMP) jump(x.p, x, since); else land(x, i, xs.length);
      });
      for (const p of gone) landed.get(p)?.remove();
      if (over !== counted) {
        counted = over;
        count.textContent = t(UI.count, s.lang).replace('{n}', over);
        count.style.animation = 'none';
        void count.offsetWidth; // starts the little bounce again
        count.style.animation = '';
        document.dispatchEvent(new CustomEvent('wrap:sheep', { detail: { n: over, of: xs.length } })); // for fx.js
      }
    } else {
      if (big) count.textContent = '';
      const k = Math.floor((time - s.from) / STROLL), since = (time - s.from) % STROLL;
      if (k >= 0 && since < JUMP && (!big || time - since + JUMP < start)) jump('k' + k, xs[k % xs.length], since);
    }
    for (const [key, n] of jumping) if (n.getAnimations && !n.getAnimations().some((a) => a.playState === 'running')) { n.remove(); jumping.delete(key); }
    timer = setTimeout(draw, 100);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) draw(); });

  window.WRAP_FENCE = { set(state) { s = { ...s, ...state }; if (s.bar || !box.hidden) draw(); } };
})();
