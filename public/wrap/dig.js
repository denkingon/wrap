// A card of type "dig": everyone taps and digs one hole in the courtyard. It
// goes back from December, a month a bar of the music, to the night in July when
// a hot spring was promised, and there it comes up. How deep the hole is
// follows the shared clock, so that every phone shows the same place and nobody
// can hold it up. The taps throw the earth about and are counted for everyone.
// Server side: src/dig.js. Drawings: dig-art.js. Words: content.json.
(function () {
  'use strict';
  const { el } = window.HV;
  const room = window.WRAP_LIVE, crowd = window.WRAP_CROWD, ART = window.WRAP_DIG_ART;
  const BAR = 2000, BEAT = 500; // ms, the music's
  const LAYER = 300, ROCK = 210; // px
  const SEND = 500; // ms between two messages
  const MOST = 14; // taps in one message, as in src/dig.js
  const UP = 250, OUT = 1750, BATH = 4100; // ms into the last part: the water comes, is out, is a bath
  const COLORS = ['#ff4a3d', '#1fae5f', '#7a5cff', '#ffb800', '#8a8f98'];
  const INK = '#1d1000', YELLOW = '#ffe100';
  // The ground of each month: earth, the hole in it, what lies about (small), how large the find is.
  const GROUND = {
    12: ['#d4e8ff', '#6f98cc', '❄️🎁🍨⛄', 150], 11: ['#ffc933', '#b87412', '🎮👠🍫🍂', 140], 10: ['#6d2fe0', '#3a1290', '🎃🚗👻💧', 186],
    9: ['#ff5b2e', '#a82a0a', '🌽🎺🍖🔥', 168], 8: ['#0f74e0', '#083c86', '👻🍉🌻🐟', 236],
  };
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const out = (x) => 1 - (1 - clamp(x)) ** 3;
  const both = (x) => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2; };
  const pop = (x) => { x = clamp(x); return 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2; }; // a little too far, and back
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const sound = (name, ...a) => { try { window.WRAP_SOUND?.play?.(name, ...a); } catch { /* silent */ } };
  const buzz = (x) => { try { navigator.vibrate?.(x); } catch { /* not on this phone */ } };

  // ---------- what is on the card ----------
  const canvas = el('canvas', { 'aria-hidden': 'true' });
  let g = canvas.getContext('2d');
  const before = el('span'), count = el('b', null, '0'), after = el('span');
  const total = el('p', { class: 'sum' }, before, count, after);
  const finger = el('i', { 'aria-hidden': 'true' }), order = el('span');
  const call = el('p', { class: 'call' }, finger, order);
  const words = el('div', { class: 'words' });
  const box = el('div', { class: 'dig' }, canvas, words, total, call);

  let c = null, L = null, still = false, phase = 'title', from = 0, k = 1, W = 390, H = 592;
  let months = [], down = 1, sum = 0, mine = 0, unsent = 0, waiting = null, ready = false, running = false;
  const ms = () => performance.now() - from;

  // ---------- the pictures, made once ----------
  const pics = {}, sheets = new Map();
  for (const [name, [w, h, svg]] of Object.entries(ART)) {
    const img = new Image(w * 2, h * 2);
    img.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h * 2}" viewBox="-12 -24 ${w + 24} ${h + 36}">${svg}</svg>`);
    img.decode?.().catch(() => {});
    pics[name] = { img, r: (h + 36) / (w + 24) };
  }
  function sheet(key, w, h, paint) {
    let s = sheets.get(key);
    if (s) return s;
    s = document.createElement('canvas');
    s.width = Math.ceil(w * k); s.height = Math.ceil(h * k);
    const x = s.getContext('2d');
    x.scale(k, k);
    paint(x);
    sheets.set(key, s);
    return s;
  }
  // An iPhone keeps a canvas's memory until it is made empty.
  function tidy() { for (const s of sheets.values()) s.width = s.height = 0; sheets.clear(); }
  const mix = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
  const LEFT = () => W * .15, RIGHT = () => W * .85;
  function stones(x, r, w, h, n, tones) {
    for (let i = 0; i < n; i++) {
      const X = r() * w, Y = 26 + r() * (h - 30), s = 4 + r() * r() * 17, q = r() * 6.3;
      x.fillStyle = tones[Math.floor(r() * tones.length)];
      x.beginPath();
      for (let a = 0; a < 6; a++) { const v = q + a * 1.047, d = s * (.75 + r() * .4); x.lineTo(X + Math.cos(v) * d * 1.25, Y + Math.sin(v) * d * .85); }
      x.fill();
    }
  }
  const EDGE = 18; // how far a layer reaches into the one above
  function wavy(x, r, w) {
    x.beginPath(); x.moveTo(0, 400);
    const a = r() * 6, b = 2 + r() * 2;
    for (let X = 0; X <= w + 8; X += 8) x.lineTo(X, EDGE + Math.sin(a + X / w * b * 6.3) * 7 + Math.sin(a * 2 + X / 23) * 3);
    x.lineTo(w + 8, 400); x.closePath();
  }
  // One month's earth, as wide as the screen.
  function earth(i) {
    return sheet('e' + i, W, LAYER + EDGE + 2, (x) => {
      const m = months[i], [base, dark, bits] = GROUND[m.m], r = seeded(m.m * 77);
      wavy(x, r, W); x.fillStyle = base; x.fill(); x.save(); x.clip();
      stones(x, r, W, LAYER, 34, [mix(base, dark, .28), mix(base, '#ffffff', .3), mix(base, dark, .16)]);
      x.lineWidth = 3; x.strokeStyle = mix(base, dark, .3);
      for (let j = 0; j < 4; j++) { const Y = 60 + j * 66 + r() * 20, X = r() * W; x.beginPath(); x.moveTo(X - 60, Y); x.quadraticCurveTo(X, Y - 16 + r() * 32, X + 60, Y + 6); x.stroke(); }
      x.restore();
      wavy(x, seeded(m.m * 77), W); x.lineWidth = 6; x.strokeStyle = mix(base, '#ffffff', .55); x.stroke();
      // Small things in the walls, where the hole does not reach.
      const small = window.Intl?.Segmenter ? Array.from(new Intl.Segmenter('ja').segment(bits), (s) => s.segment) : Array.from(bits);
      small.forEach((e, j) => {
        const left = j % 2 === 0, X = left ? W * .075 : W * .925, Y = 72 + Math.floor(j / 2) * 138 + (left ? 0 : 58);
        x.save(); x.translate(X, Y); x.rotate((r() - .5) * .9); x.font = `${Math.round(W * .092)}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e, 0, 0); x.restore();
      });
    });
  }
  // The hole through it: the wall behind, darker, with ragged sides.
  function hole(i) {
    const rock = i >= months.length, h = rock ? ROCK : LAYER;
    return sheet('h' + i, W, h + 2, (x) => {
      const r = seeded(i * 31 + 5), dark = rock ? '#241d2b' : GROUND[months[i].m][1], sides = [[], []];
      for (let Y = 0; Y <= h + 2; Y += 15) { sides[0].push([LEFT() + (r() - .5) * 13, Y]); sides[1].push([RIGHT() + (r() - .5) * 13, Y]); }
      sides[0][0][0] = sides[0].at(-1)[0] = LEFT(); sides[1][0][0] = sides[1].at(-1)[0] = RIGHT();
      x.beginPath(); for (const p of sides[0]) x.lineTo(...p); x.lineTo(LEFT(), h + 2); x.lineTo(RIGHT(), h + 2); for (const p of sides[1].reverse()) x.lineTo(...p); x.closePath();
      x.fillStyle = dark; x.fill(); x.clip();
      stones(x, r, W, h, 26, [mix(dark, '#000000', .16), mix(dark, '#ffffff', .08)]);
      for (const [a, b] of [[LEFT() - 8, LEFT() + 34], [RIGHT() + 8, RIGHT() - 34]]) { const s = x.createLinearGradient(a, 0, b, 0); s.addColorStop(0, 'rgba(0,0,0,.42)'); s.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = s; x.fillRect(Math.min(a, b), 0, 42, h + 2); }
    });
  }
  // The hard rock at the bottom, with the night it all began cut into it.
  function rock() {
    return sheet('rock', W, H + ROCK, (x) => {
      const r = seeded(419), h = H + ROCK;
      wavy(x, r, W); x.lineTo(W + 8, h); x.lineTo(0, h); x.fillStyle = '#4a4356'; x.fill(); x.fillRect(0, 300, W, h);
      for (let i = 0; i < 70; i++) { const X = r() * W, Y = 30 + r() * h, s = 16 + r() * 34; x.fillStyle = pickBy(r, ['#574f66', '#3d3748', '#655c75', '#332d3d']); x.beginPath(); x.moveTo(X - s, Y); x.lineTo(X - s * .3, Y - s * .7); x.lineTo(X + s, Y - s * .25); x.lineTo(X + s * .5, Y + s * .5); x.closePath(); x.fill(); }
      wavy(x, seeded(419), W); x.lineWidth = 6; x.strokeStyle = '#8c829e'; x.stroke();
    });
  }
  const pickBy = (r, a) => a[Math.floor(r() * a.length)];
  // The courtyard and its four buildings on the last night of the year. y: where the ground is.
  const HOUSE = [[.02, .225, .30], [.265, .21, .36], [.515, .22, .33], [.76, .22, .38]]; // x, width, height
  function houses() {
    const h = Math.round(H * .4);
    return sheet('houses', W, h, (x) => {
      HOUSE.forEach(([X, w, up], i) => {
        const a = X * W, b = w * W, t = up * H * .92, y = h - t, r = seeded(i + 11);
        x.fillStyle = COLORS[i]; x.fillRect(a, y, b, t);
        x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(a + b * .8, y, b * .2, t);
        x.fillStyle = '#fff'; x.fillRect(a - 2, y - 5, b + 4, 8); // snow on the roof
        const cols = 3, rows = Math.floor((t - 14) / 25), s = b / (cols * 2 + 1);
        for (let q = 0; q < rows; q++) for (let p = 0; p < cols; p++) { x.fillStyle = r() < .62 ? '#fff0a8' : 'rgba(0,0,0,.34)'; x.fillRect(a + s * (1 + p * 2), y + 13 + q * 25, s, 14); }
      });
    });
  }
  const stars = Array.from({ length: 60 }, ((r) => () => [r(), r(), .6 + r() * 1.5])(seeded(2026)));
  const flakes = Array.from({ length: 34 }, ((r) => () => [r(), r(), 1.4 + r() * 2.2, .5 + r()])(seeded(31)));
  function sky(y, t) {
    const s = g.createLinearGradient(0, y - H * .8, 0, y);
    s.addColorStop(0, '#070a26'); s.addColorStop(.6, '#16226b'); s.addColorStop(1, '#3a3fa6');
    g.fillStyle = s; g.fillRect(0, 0, W, Math.max(0, y + 2));
    g.fillStyle = '#fff';
    for (const [a, b, r] of stars) { const Y = y - b * H * .95; if (Y < -4) continue; g.globalAlpha = .55 + .45 * Math.sin(t / 420 + a * 40); g.fillRect(a * W, Y, r, r); }
    g.globalAlpha = 1;
    const h = houses();
    g.drawImage(h, 0, y - h.height / k + 1, W, h.height / k);
    g.fillStyle = '#fff';
    for (const [a, b, r, v] of flakes) { const Y = ((b * H + t * .03 * v) % H); if (Y > y) continue; g.globalAlpha = .8; g.beginPath(); g.arc((a * W + Math.sin(t / 900 + b * 9) * 14 + W) % W, Y, r, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  }

  // ---------- loose things ----------
  let bits = [], pluses = [], kick = 0, jolt = 0, swing = 0;
  function dirt(x, y, n, tones, power = 1) {
    for (let i = 0; i < n && bits.length < 190; i++) bits.push({ x: x + rnd(-14, 14), y, vx: rnd(-230, 230) * power, vy: rnd(-520, -160) * power, r: rnd(3, 9) * Math.sqrt(power), q: rnd(0, 6), w: rnd(-12, 12), c: pick(tones), end: rnd(.5, .95), t: 0 });
  }
  function drops(x, y, n, power = 1, wide = 1) {
    for (let i = 0; i < n && bits.length < 260; i++) bits.push({ x: x + rnd(-10, 10) * wide, y, vx: rnd(-190, 190) * power * wide, vy: rnd(-560, -200) * power, r: rnd(2.5, 7), wet: true, c: pick(['#fff', '#c9f6ff', '#7fe3f7']), end: rnd(.5, 1.1), t: 0 });
  }
  function loose(dt) {
    let n = 0;
    for (const b of bits) {
      b.t += dt; if (b.t > b.end) continue;
      bits[n++] = b;
      b.vy += 1500 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      g.fillStyle = b.c; g.globalAlpha = Math.min(1, (b.end - b.t) * 6);
      if (b.wet) { g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill(); } else { g.save(); g.translate(b.x, b.y); g.rotate(b.q += b.w * dt); g.fillRect(-b.r, -b.r * .8, b.r * 2, b.r * 1.6); g.restore(); }
    }
    bits.length = n; n = 0;
    for (const p of pluses) {
      p.t += dt; if (p.t > .6) continue;
      pluses[n++] = p;
      g.globalAlpha = Math.min(1, (0.6 - p.t) * 5);
      type(p.text, p.x, p.y - out(p.t / .6) * 54, p.size, p.c);
    }
    pluses.length = n;
    g.globalAlpha = 1;
  }
  const face = (px) => `400 ${px}px Dela, "Hiragino Sans", "Noto Sans JP", sans-serif`;
  function type(text, x, y, px, color = '#fff', edge = INK, wide = .24) {
    g.font = face(px); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    if (edge) { g.strokeStyle = edge; g.lineWidth = px * wide; g.strokeText(text, x, y); }
    g.fillStyle = color; g.fillText(text, x, y);
  }
  // As large as fits in w.
  function line(text, x, y, w, px, color, edge) { g.font = face(px); type(text, x, y, Math.min(px, px * w / g.measureText(text).width), color, edge); }

  // ---------- people: one ball each, in the colour of their building ----------
  // hat: 'helmet' or 'towel'. hit: 0 to 1, how far down the pick is.
  function ball(x, y, r, color, { hat, hit = 0, lean = 0, glad = false, me = false } = {}) {
    g.save(); g.translate(x, y); g.rotate(lean);
    if (hat === 'helmet') { // the pick, behind
      g.save(); g.translate(r * .55, r * .1); g.rotate(-1.15 + hit * 1.75);
      g.fillStyle = '#a8693a'; g.fillRect(-r * .1, -r * 1.75, r * .2, r * 1.9);
      g.fillStyle = '#e4e8f0'; g.beginPath(); g.moveTo(-r * .95, -r * 1.35); g.quadraticCurveTo(0, -r * 2.15, r * .95, -r * 1.35); g.quadraticCurveTo(0, -r * 1.72, -r * .95, -r * 1.35); g.fill();
      g.restore();
    }
    if (me) { g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, r + 3.5, 0, 7); g.fill(); }
    g.fillStyle = color; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.34)'; g.beginPath(); g.ellipse(-r * .4, -r * .32, r * .2, r * .3, .6, 0, 7); g.fill();
    g.strokeStyle = g.fillStyle = INK; g.lineWidth = r * .15; g.lineCap = 'round';
    for (const s of [-1, 1]) {
      g.beginPath();
      if (glad) { g.arc(s * r * .36, r * .1, r * .17, 3.5, 5.93); g.stroke(); } else { g.arc(s * r * .34, r * .06, r * .12, 0, 7); g.fill(); }
    }
    g.beginPath(); if (glad) g.arc(0, r * .26, r * .2, .3, 2.84); else { g.moveTo(-r * .16, r * .42); g.lineTo(r * .16, r * .42); } g.stroke();
    if (hat === 'helmet') { g.fillStyle = YELLOW; g.beginPath(); g.arc(0, -r * .22, r * .92, 3.14, 0); g.fill(); g.fillRect(-r * 1.14, -r * .34, r * 2.28, r * .2); g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(-r * .13, -r * 1.1, r * .26, r * .78); }
    if (hat === 'towel') { g.fillStyle = '#fff'; pill(-r * .56, -r * 1.24, r * 1.12, r * .44, r * .14); g.fillStyle = '#ff6a9a'; g.fillRect(-r * .4, -r * 1.24, r * .14, r * .44); }
    g.restore();
  }
  function pill(x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fill(); }
  function tag(text, x, y, px = 12) {
    g.font = `800 ${px}px "Hiragino Sans", "Noto Sans JP", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = g.measureText(text).width + 12;
    g.fillStyle = 'rgba(0,0,0,.62)'; pill(x - w / 2, y - px * .75, w, px * 1.5, px * .75);
    g.fillStyle = '#fff'; g.fillText(text, x, y + .5);
  }
  // Others who are digging right now, each in a place of their own.
  const PLACES = [.27, .73, .36, .64, .205, .795, .43, .57, .315, .685];
  const crew = []; // { p, b, at: last seen, hit }
  function seen(rows) {
    const t = performance.now();
    for (const [p, b, n] of rows) {
      if (p === crowd.me.p) continue;
      let x = crew.find((y) => y && y.p === p);
      if (!x) {
        let i = PLACES.findIndex((_, j) => !crew[j]);
        if (i < 0) { i = 0; for (let j = 1; j < PLACES.length; j++) if (crew[j].at < crew[i].at) i = j; if (t - crew[i].at < 900) continue; }
        x = crew[i] = { p, b, at: t, came: t, hits: [] };
      }
      x.at = t; x.b = b;
      for (let i = 0; i < Math.min(n, 5); i++) x.hits.push(t + (i + Math.random()) * (SEND / Math.min(n, 5)));
    }
  }
  function team(y, tones, names) {
    const real = performance.now(), R = clamp(W * .046, 15, 19);
    crew.forEach((x, i) => {
      if (!x) return;
      if (real - x.at > 2600) { crew[i] = null; return; }
      while (x.hits.length && x.hits[0] < real) { x.hits.shift(); x.last = real; if (Math.random() < .6) dirt(PLACES[i] * W, y, 2, tones, .8); }
      const s = (real - (x.last || -1e9)) / 170, hit = s < 1 ? Math.sin(s * 3.14) : 0, come = pop((real - x.came) / 320);
      const X = PLACES[i] * W, Y = y - R * come - Math.abs(hit) * 7 - (i % 3) * 3;
      ball(X, Y, R * come, COLORS[x.b] || COLORS[4], { hat: 'helmet', hit, lean: (i % 2 ? -1 : 1) * hit * .2 });
      const name = crowd.nameOf(x.p);
      if (names && name && i < 6) tag(name, X, Y - R * 2.5, 11);
    });
    const r = clamp(W * .064, 21, 27), hit = clamp(swing);
    ball(W / 2, y - r - hit * 9, r, COLORS[crowd.me.b] || YELLOW, { hat: 'helmet', hit: Math.sin(hit * 3.14), lean: Math.sin(hit * 3.14) * .22, me: true });
  }

  // ---------- digging ----------
  // How deep, in px, ms after the digging began: a quarter of a month on every beat.
  function depth(t) {
    const deep = months.length * LAYER, end = months.length * BAR;
    if (t >= end) return deep + ROCK * .42 * clamp((t - end) / (down - end));
    const b = Math.max(0, t) / BEAT, i = Math.floor(b), f = b - i;
    return Math.max(0, (i + f * .55 + out(f / .42) * .45) * LAYER / 4);
  }
  const at = (y) => clamp(Math.floor(y / LAYER), 0, months.length);
  const monthName = (m) => L(c.month).replace('{m}', m).replace('{name}', ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]);
  function ground(cam) {
    const rest = months.length * LAYER;
    for (let i = 0; i <= months.length; i++) {
      const y = i * LAYER - cam;
      if (y > H || (i < months.length && y + LAYER < -EDGE)) continue;
      if (i < months.length) { const s = earth(i); g.drawImage(s, 0, y - EDGE, W, s.height / k); } else { const s = rock(); g.drawImage(s, 0, rest - cam - EDGE, W, s.height / k); }
    }
  }
  function shaft(cam, D) {
    for (let i = 0; i <= months.length; i++) {
      const h = i < months.length ? LAYER : ROCK, top = i * LAYER, y = top - cam, to = Math.min(h, D - top);
      if (to <= 0 || y > H || y + h < 0) continue;
      const s = hole(i);
      g.drawImage(s, 0, 0, s.width, Math.max(1, to * k), 0, y, W, to + .6);
    }
  }
  function find(i, x, y, size, q = 0, dim = 0) {
    const m = months[i], p = pics[m.art];
    if (!p) return;
    if (!p.img.complete || !p.img.naturalWidth) return; // not loaded yet
    const full = SIZE(i) * 1.05, s = sheet('a' + m.art, full, full * p.r, (z) => z.drawImage(p.img, 0, 0, full, full * p.r));
    g.save(); g.translate(x, y); g.rotate(q); if (dim) g.globalAlpha = 1 - dim;
    g.drawImage(s, -size / 2, -size * p.r / 2, size, size * p.r);
    g.restore();
  }
  const SIZE = (i) => GROUND[months[i].m][3] * clamp(Math.min(W / 390, H / 592), .74, 1.12);
  const SPOT = .5; // where in its month the find lies: on the beat

  let done = -1, rising = false;
  function digging(t, dt) {
    const D = depth(t), F = H * .6 + (1 - out(t / 700)) * H * .13, end = months.length * BAR;
    const cut = t - end - 900, roomy = F > 345; // the words in the rock, once the last find is gone; the month above them, if it fits
    const wobble = still ? 0 : jolt;
    const cam = D - F + (still ? 0 : kick), i = at(D);
    g.save();
    if (wobble > .2) g.translate(rnd(-wobble, wobble), rnd(-wobble, wobble) * .6);
    if (cam < 4) sky(-cam, t);
    ground(cam);
    if (cam < 4) { g.fillStyle = '#fff'; g.fillRect(-9, -cam - 7, W + 18, 12); } // snow in the yard
    shaft(cam, D);
    // The finds still in the ground.
    for (let j = i; j < months.length && j < i + 3; j++) {
      const y = (j + SPOT) * LAYER, s = SIZE(j);
      if (D < y - s * pics[months[j].art].r * .32) find(j, W / 2, y - cam + s * .12, s, (j % 2 ? .16 : -.16));
    }
    const tones = i < months.length ? [GROUND[months[i].m][0], mix(GROUND[months[i].m][0], GROUND[months[i].m][1], .35), mix(GROUND[months[i].m][0], '#ffffff', .4)] : ['#8c829e', '#574f66', '#ffb84a', '#fff1c2'];
    // The bottom of the hole: loose earth.
    const soil = i < months.length ? GROUND[months[i].m][0] : '#4a4356', r = seeded(Math.floor(t / 130));
    g.fillStyle = soil;
    for (let q = 0; q < 9; q++) { g.beginPath(); g.ellipse(LEFT() + (q + .5) * (RIGHT() - LEFT()) / 9, D - cam + 7, 24, 8 + r() * 9, 0, 0, 7); g.fill(); }
    if (t > end) cracks(D - cam, (t - end) / (down - end));
    // The find of this month, just dug out.
    const j = Math.floor(t / BAR), into = t - j * BAR - SPOT * BAR;
    const now = into >= 0 ? j : j - 1, gone = into >= 0 ? into : into + BAR;
    if (now >= 0 && now < months.length && gone < BAR - 130) {
      const s = SIZE(now), u = pop(gone / 380), leave = clamp((gone - BAR + 420) / 290), lift = F - 150 * clamp(H / 592, .8, 1.15);
      const y = (D - cam) + (lift - (D - cam)) * u - leave * leave * 420;
      if (!still) rays(W / 2, y, s * .95, t, (1 - leave) * .5);
      find(now, W / 2, y, s * (.55 + .5 * u), Math.sin(t / 130) * .06 + (1 - u) * .8);
      if (done < now) { done = now; dirt(W / 2, D - cam, 22, tones, 1.5); sound('hit'); buzz(30); jolt = Math.max(jolt, 7); }
    }
    if (t > end && !rising) { rising = true; jolt = 12; sound('hit'); if (down - t > 1500) sound('rise', (down - t) / 1000); }
    team(D - cam + 2, tones, t > end);
    loose(dt);
    if (now >= 0 && now < months.length && gone < BAR - 130) {
      const m = months[now], u = pop(gone / 260), leave = clamp((gone - BAR + 360) / 200), y = F - 62;
      g.globalAlpha = 1 - leave;
      line(L(m), W / 2, y, W - 34, 35 * (.6 + .4 * u), '#fff');
      g.globalAlpha = 1;
    }
    if (t > end) {
      const q = (t - end) / (down - end), w = c.rock.map(L), each = (down - end - 900) / w.length;
      const n = clamp(Math.floor(cut / each), 0, w.length - 1), u = pop((cut - n * each) / 260);
      if (cut > 0) line(w[n], W / 2 + (still ? 0 : rnd(-1, 1) * q * 4), roomy ? F - 102 : Math.max(F - 150, 186), W - (roomy ? 60 : 40), 54 * (.6 + .4 * u) * (1 + q * .08), YELLOW);
      jolt = Math.max(jolt, 2 + q * 7);
    }
    g.restore();
    // The month, always in the same place.
    // It changes with the find, not with the earth, so that the two always belong together.
    if (t > 250 && (t < end + 600 || (cut > 0 && roomy))) {
      const which = Math.max(0, now), u = pop((cut > 0 ? cut : now < 0 ? t - 250 : gone + (which ? 0 : BAR)) / 280), px = 58 * (.5 + .5 * u);
      const name = monthName(cut > 0 ? c.rockMonth : months[which].m), z = px * clamp(W / 390, .85, 1.1);
      g.font = face(z);
      type(name, 14 + g.measureText(name).width / 2, Math.max(184, F - 168), z, YELLOW);
    }
  }
  function rays(x, y, r, t, a) {
    g.save(); g.translate(x, y); g.rotate(t / 1600); g.fillStyle = '#fff'; g.globalAlpha = a * .55;
    for (let i = 0; i < 12; i++) { g.rotate(.5236); g.beginPath(); g.moveTo(0, 0); g.lineTo(r * .16, -r); g.lineTo(-r * .16, -r); g.fill(); }
    g.restore();
  }
  function cracks(y, u) {
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [w, col] of [[15, 'rgba(255,120,30,.55)'], [7, '#ffd23f'], [2.5, '#fff']]) {
      g.lineWidth = w * (.4 + u * .8); g.strokeStyle = col; const q = seeded(9);
      for (let i = 0; i < 7; i++) {
        let X = W / 2 + (i - 3) * 14, Y = y + 8, a = 1.57 - (i - 3) * .42 + (q() - .5) * .3; const n = Math.ceil(9 * clamp(u * 1.5 - i % 3 * .12));
        g.beginPath(); g.moveTo(X, Y);
        for (let j = 0; j < 9; j++) { a += (q() - .5) * 1.1; const d = 16 + q() * 16; X += Math.cos(a) * d; Y += Math.abs(Math.sin(a)) * d; if (j < n) g.lineTo(X, Y); }
        g.stroke();
      }
    }
    g.restore();
    if (u > .3 && Math.random() < u * .5) steam.push(puff(W / 2 + rnd(-90, 90), y + rnd(0, 60), rnd(16, 34)));
  }

  // ---------- steam ----------
  let steam = [];
  const puff = (x, y, r) => ({ x, y, r, t: 0, end: rnd(1.4, 2.6), v: rnd(26, 60), w: rnd(0, 6) });
  function clouds(dt, a = .3) {
    const s = sheet('puff', 64, 64, (x) => { const q = x.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,.95)'); q.addColorStop(.5, 'rgba(255,255,255,.4)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(0, 0, 64, 64); });
    let n = 0;
    for (const p of steam) { p.t += dt; if (p.t > p.end) continue; steam[n++] = p; p.y -= p.v * dt; const u = p.t / p.end, R = p.r * (1 + u * 1.8); g.globalAlpha = Math.sin(u * 3.14) * a; g.drawImage(s, p.x + Math.sin(p.t * 2 + p.w) * 9 - R, p.y - R, R * 2, R * 2); }
    steam.length = n; g.globalAlpha = 1;
  }

  // ---------- the water ----------
  let burst = false, landed = 0, folk = [];
  function gather() { // everyone who has come in, and where they sit
    const all = (crowd.all?.() || []).filter(([p]) => p !== crowd.me.p).slice(0, 129), n = all.length;
    folk = all.map(([p, x], i) => { const r = Math.sqrt((i + 1.2) / (n + 1.6)), a = i * 2.39996, q = seeded(i * 7 + 3); return { p, b: x.b, name: x.name, x: Math.cos(a) * r, y: Math.sin(a) * r, go: q() * 700, fly: 900 + q() * 700, up: .3 + q() * .35, w: q() * 6 }; });
    const me = { p: crowd.me.p, b: crowd.me.b, me: true, x: 0, y: .66, go: 120, fly: 1500, up: .62, w: 0 };
    for (const f of folk) if (Math.hypot(f.x - me.x, (f.y - me.y) * .9) < .24) { f.x += f.x < 0 ? -.2 : .2; f.y -= .12; }
    folk.push(me);
    folk.sort((a, b) => a.y - b.y);
  }
  function spring(t, dt) {
    const deep = depth(down), low = deep - H * .6, high = -H * .56;
    const u = both((t - UP) / (OUT - UP)), cam = low + (high - low) * u, y0 = -cam; // y0: the ground on the screen
    const inBath = t > OUT;
    if (jolt > .2 && !still) { g.save(); g.translate(rnd(-jolt, jolt), rnd(-jolt, jolt) * .6); } else g.save();
    if (cam < H * .1) sky(y0, t);
    if (!inBath) {
      ground(cam); shaft(cam, deep);
      // The water rises through the hole, all through the year.
      const top = t < UP ? H * .6 : H * (.6 - .22 * Math.sin(u * 3.14));
      water(LEFT() + 6, RIGHT() - 6, top, t);
      const m = months[at(cam + H * .5)];
      if (t > UP && u > .02 && u < .97) { for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(255,255,255,.5)'; const X = ((i * 97 + 31) % W); g.fillRect(X, ((i * 211 + t * 2.4) % (H + 220)) - 220, 3, 190); } if (m) type(monthName(m.m), W / 2, H * .3, 96, YELLOW); }
      if (!burst) drops(W / 2, top, 3, .8, 5);
    } else {
      if (!burst) { burst = true; sound('drop'); sound('blast'); jolt = 18; buzz([60, 40, 90, 40, 60]); drops(W / 2, y0, 120, 1.9, 2.4); }
      yard(t, dt, y0);
    }
    loose(dt);
    clouds(dt, .24);
    g.restore();
    if (t < 260) { g.globalAlpha = 1 - t / 260; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  }
  function water(a, b, top, t) {
    const s = g.createLinearGradient(0, top, 0, H); s.addColorStop(0, '#8df0ff'); s.addColorStop(.35, '#22c6ea'); s.addColorStop(1, '#0a86c9');
    g.fillStyle = s; g.fillRect(a, top, b - a, H - top + 4);
    g.fillStyle = 'rgba(255,255,255,.6)';
    for (let i = 0; i < 16; i++) { const X = a + ((i * 53) % (b - a)), Y = top + ((i * 137 - t * 1.1) % (H - top) + (H - top)) % (H - top); g.beginPath(); g.ellipse(X, Y, 4, 15, 0, 0, 7); g.fill(); }
    g.fillStyle = '#fff';
    for (let i = 0; i <= 10; i++) { g.beginPath(); g.arc(a + (b - a) * i / 10, top + Math.sin(t / 60 + i * 2) * 7, 17 + Math.sin(t / 90 + i) * 5, 0, 7); g.fill(); }
  }
  // The courtyard with the bath in the middle of the four buildings.
  let POOL = { x: 195, y: 440, a: 170, b: 78 };
  function yard(t, dt, y0) {
    const s = t - OUT, grow = pop(s / 650), calm = clamp((t - BATH) / 900);
    POOL = { x: W / 2, y: y0 + (H - y0) * .43, a: W * .45, b: (H - y0) * .34 };
    const { x, y, a, b } = POOL;
    g.fillStyle = '#e9f1ff'; g.fillRect(-20, y0 - 1, W + 40, H - y0 + 20);
    g.fillStyle = '#cbd9f2'; g.fillRect(-20, y0 - 1, W + 40, 9);
    const A = a * grow, B = b * grow, wide = a + 32, high = b + 32;
    const pool = sheet('pool', wide * 2, high * 2, (z) => {
      z.translate(wide, high);
      z.fillStyle = '#6d7388'; z.beginPath(); z.ellipse(0, 7, a + 15, b + 13, 0, 0, 7); z.fill(); // stones round it
      for (let i = 0; i < 26; i++) { const q = i / 26 * 6.283, r = 11 + (i * 7 % 5); z.fillStyle = ['#8f96ab', '#a9b0c4', '#7a8198'][i % 3]; z.beginPath(); z.ellipse(Math.cos(q) * (a + 7), 3 + Math.sin(q) * (b + 6), r, r * .72, 0, 0, 7); z.fill(); }
      const w = z.createLinearGradient(0, -b, 0, b); w.addColorStop(0, '#5fe3f2'); w.addColorStop(1, '#12a9d6');
      z.fillStyle = w; z.beginPath(); z.ellipse(0, 0, a, b, 0, 0, 7); z.fill();
    });
    g.drawImage(pool, x - wide * grow, y - high * grow, wide * 2 * grow, high * 2 * grow);
    g.save(); g.beginPath(); g.ellipse(x, y, A, B, 0, 0, 7); g.clip();
    g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 3;
    for (let i = 0; i < 4; i++) { const q = ((t / 2600 + i / 4) % 1); g.globalAlpha = 1 - q; g.beginPath(); g.ellipse(x, y - B * .3, A * q, B * q, 0, 0, 7); g.stroke(); }
    g.globalAlpha = 1;
    g.restore();
    // The jet, high at first and then only bubbling.
    const tall = (y - B * .3 - H * .16) * (1 - out((s - 1700) / 1500)) * out(s / 260) + 26 * calm, jx = x, jy = y - B * .3;
    jet(jx, jy, tall, t, 1 - calm * .55);
    // Everybody.
    const n = folk.length, R = clamp(Math.sqrt(a * b * 1.5 / Math.max(n, 9)) * .56, 8.5, 19);
    const real = performance.now();
    let labels = 0;
    for (const f of folk) {
      const X = x + f.x * a * .86, Y = y + f.y * b * .74, r = f.me ? Math.max(R * 1.3, 17) : R, q = (s - f.go) / f.fly;
      if (q < 0) continue;
      if (q < 1) { // still in the air
        const px = x + (X - x) * q, py = jy + (Y - jy) * q - Math.sin(q * 3.1416) * H * f.up * 1.15;
        g.save(); g.translate(px, py); g.rotate(q * 9 * (f.w > 3 ? 1 : -1)); const s = doll(f, r, false), z = r * 1.7; g.drawImage(s, -z, -z, z * 2, z * 2); g.restore();
        continue;
      }
      if (!f.in) { f.in = true; if (landed++ < 40) { drops(X, Y, f.me ? 16 : 5, f.me ? .7 : .45); if (f.me) sound('drop1'); } }
      while (f.hops?.length && f.hops[0] < real) { f.hops.shift(); f.jump = real; drops(X, Y, 5, .5); }
      const jump = f.jump ? Math.max(0, 1 - (real - f.jump) / 420) : 0, bob = Math.sin(t / 520 + f.w) * 2.2 - Math.sin(jump * 3.14) * 34;
      // Only what is above the water.
      const sprite = doll(f, r, true), z = r * 1.7, dry = clamp((r * .42 + z - bob + (jump ? 14 : 0)) / (z * 2));
      g.drawImage(sprite, 0, 0, sprite.width, sprite.height * dry, X - z, Y + bob - z, z * 2, z * 2 * dry);
      g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2; g.beginPath(); g.ellipse(X, Y + r * .42, r * 1.25, r * .34, 0, 0, 7); g.stroke();
      // Names: of those who jump, and otherwise of a few in turn.
      const jumped = f.jump && real - f.jump < 1300;
      if (f.name && !f.me && labels < 12 && (jumped || (labels < 6 && (Math.floor(t / 1700) + Math.floor(f.w * 9)) % Math.max(1, Math.ceil(n / 7)) === 0))) { labels++; f.tag = [f.name, X, Y - r * 1.75 + (jumped ? bob : 0)]; } else f.tag = null;
    }
    for (const f of folk) if (f.tag) tag(...f.tag, 11);
    if (Math.random() < .5) steam.push(puff(x + rnd(-a, a) * .8, y + rnd(-b, b) * .5, rnd(20, 46)));
  }
  // A ball as a picture: with this many, drawing each one again takes too long.
  function doll(f, r, bathing) {
    const z = r * 1.7;
    return sheet(`d${f.b} ${!!f.me} ${bathing}`, z * 2, z * 2, (x) => { const was = g; g = x; try { ball(z, z, r, COLORS[f.b] || COLORS[4], bathing ? { hat: 'towel', glad: true, me: f.me } : { me: f.me }); } finally { g = was; } });
  }
  function jet(x, y, h, t, a) {
    if (h < 6) return;
    const w = 26 + h * .1;
    const s = g.createLinearGradient(x - w, 0, x + w, 0); s.addColorStop(0, '#9af1ff'); s.addColorStop(.5, '#fff'); s.addColorStop(1, '#6fdcf5');
    g.fillStyle = s; g.beginPath(); g.moveTo(x - w * .9, y + 6); g.quadraticCurveTo(x - w * .45, y - h * .5, x - w * .62, y - h); g.lineTo(x + w * .62, y - h); g.quadraticCurveTo(x + w * .45, y - h * .5, x + w * .9, y + 6); g.fill();
    g.fillStyle = '#fff';
    for (let i = 0; i < 9; i++) { const q = i / 8 - .5; g.beginPath(); g.arc(x + q * w * 2.6, y - h + Math.abs(q) * h * .22 + Math.sin(t / 55 + i * 2.1) * 6, w * (.55 - Math.abs(q) * .4) + 5, 0, 7); g.fill(); }
    for (let i = 0; i < 7; i++) { const q = i / 6 - .5; g.beginPath(); g.ellipse(x + q * w * 2.5, y + 5 + Math.sin(t / 70 + i * 1.7) * 3, w * .42, w * .26, 0, 0, 7); g.fill(); }
    if (h > 60) drops(x, y - h, 3, .5 * a + .2, 2.2);
  }

  // ---------- before ----------
  function waitingUp(t) {
    const y = H * .73;
    // One picture a frame for what comes, so that nothing stops later.
    for (let i = 0; i <= months.length; i++) { const n = sheets.size; if (i < months.length) { earth(i); find(i, 0, -999, 9); } else rock(); hole(i); if (sheets.size > n) break; }
    sky(y, t);
    g.save(); g.translate(0, y); g.drawImage(earth(0), 0, -EDGE, W, LAYER + EDGE + 2); g.restore();
    g.fillStyle = '#fff'; g.fillRect(0, y - 7, W, 12);
    find(0, W / 2, y + LAYER * SPOT, SIZE(0), -.16);
    swing = Math.max(0, 1 - (t % BEAT) / 230) * .6;
    team(y - 4, ['#fff', '#d4e8ff']);
  }

  // ---------- each frame ----------
  let last = 0, slow = 0, many = 0;
  function size() {
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    const w = Math.round(r.width), h = Math.round(r.height), s = Math.min(2, window.devicePixelRatio || 1) * scale;
    ready = true;
    if (fitted && w === W && h === H && s === k) return; // the pictures are still good
    [W, H, k, fitted] = [w, h, s, true];
    canvas.width = Math.round(W * k); canvas.height = Math.round(H * k);
    tidy();
  }
  const full = /[?&]fx=full/.test(location.search); // as in fx.js
  let scale = 1, fitted = false;
  addEventListener('resize', () => { ready = false; });
  function frame(now) {
    if (!box.isConnected) { running = fitted = false; tidy(); canvas.width = canvas.height = 0; return; } // over: give the memory back
    requestAnimationFrame(frame);
    const gap = now - last; last = now;
    const dt = Math.min(.05, gap / 1000);
    // Too much for this phone: a coarser picture. Not at 30 frames a second, which is what an iPhone saving its battery gives.
    if (!full && gap < 300 && ++many > 40) { slow += gap; if (many === 90) { if (slow / 50 > 40 && scale > .6) { scale *= .75; size(); } many = slow = 0; } }
    if (!ready) size();
    if (!ready) return;
    g.setTransform(k, 0, 0, k, 0, 0);
    kick *= Math.exp(-dt * 11); jolt *= Math.exp(-dt * 7); if (phase !== 'title') swing = Math.max(0, swing - dt * 6);
    try {
      const t = ms();
      if (phase === 'title') waitingUp(t); else if (phase === 'ask') digging(t, dt); else spring(t, dt);
      spoken(t);
    } catch (e) { console.error(e); }
  }
  // Words that come by themselves, by the clock.
  function spoken(t) {
    if (phase !== 'show') return;
    box.classList.toggle('out', t >= OUT && t < BATH - 200);
    box.classList.toggle('bath', t >= BATH - 200);
  }

  // ---------- tapping ----------
  const shown = () => sum + unsent;
  function write() { count.textContent = shown().toLocaleString('en-US'); total.hidden = phase === 'show' && !shown(); }
  let wet = 0; // splashes nobody else has seen yet
  function flush() {
    waiting = null;
    if (!room.connected) return;
    if (wet && !unsent) { room.emit('dig', Math.min(wet, MOST)); wet = 0; waiting = setTimeout(flush, SEND); return; }
    if (!unsent) return;
    const n = Math.min(unsent, MOST);
    room.emit('dig', n);
    sum += n; unsent -= n; // until the server has counted them
    waiting = setTimeout(flush, SEND);
  }
  function tap(ev) {
    ev.preventDefault();
    const r = canvas.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
    if (phase === 'ask') {
      if (ms() > down + 300) return;
      mine++; unsent++;
      write();
      swing = 1; kick = Math.min(26, kick + 9); jolt = Math.min(9, jolt + 3.2);
      const i = at(depth(ms())), tones = i < months.length ? [GROUND[months[i].m][0], mix(GROUND[months[i].m][0], '#ffffff', .4), GROUND[months[i].m][1]] : ['#ffb84a', '#fff1c2', '#8c829e'];
      dirt(W / 2 + rnd(-30, 30), H * .6, 6, tones);
      dirt(x, Math.max(y, H * .6), 4, tones, .8);
      const many = mine % 25 === 0;
      pluses.push({ x: many ? W / 2 : x + rnd(-12, 12), y: many ? H * .74 : y - 26, t: many ? -.35 : 0, size: many ? 64 : 26 + Math.min(16, mine / 6), text: many ? L(c.mine).replace('{n}', mine) : '+1', c: many ? '#fff' : YELLOW });
      sound('dig', mine); buzz(12);
      count.animate?.([{ transform: 'scale(1.16)' }, { transform: 'none' }], { duration: 130 });
      if (!waiting) waiting = setTimeout(flush, 60);
    } else if (phase === 'show' && ms() > BATH - 900) {
      drops(x, y, 9, .6); sound('drop1'); buzz(10);
      const me = folk.find((f) => f.me); if (me) me.jump = performance.now();
      wet++; if (!waiting) waiting = setTimeout(flush, 60);
    } else if (phase === 'title') { dirt(x, y, 4, ['#fff', '#d4e8ff'], .7); sound('pop'); }
  }
  canvas.addEventListener('pointerdown', tap);
  canvas.addEventListener('touchstart', (ev) => ev.preventDefault(), { passive: false }); // no zooming, no selecting
  function hop(rows) {
    const t = performance.now();
    for (const [p, , n] of rows) { const f = p !== crowd.me.p && folk.find((x) => x.p === p), m = Math.min(n, 3); if (f) f.hops = Array.from({ length: m }, (_, i) => t + (i + Math.random() * .6) * (SEND / m)); }
  }
  room.on('dig', (x) => { sum = Math.max(sum, x.n); if (x.who) (phase === 'show' ? hop : seen)(x.who); write(); });

  // o: { card, L, phase, since (ms this part has been up), secs, still }
  window.WRAP_DIG = {
    box(o) {
      const news = c !== o.card || o.phase !== phase || !box.isConnected;
      c = o.card; L = o.L; still = o.still; phase = o.phase;
      from = performance.now() - o.since;
      months = c.months; down = c.secs[1] * 1000;
      if (news && phase !== 'show') { burst = rising = false; landed = 0; done = phase === 'ask' ? Math.floor((o.since - SPOT * BAR) / BAR) : -1; bits = []; steam = []; }
      if (news && phase === 'title') { sum = mine = unsent = wet = 0; crew.length = 0; }
      if (news && phase === 'show') { gather(); burst = o.since > OUT + 400; flush(); if (o.since < 600) { sound('hit'); sound('roll', 1.4); } }
      if (news && room.connected) room.emit('dig', 0); // how many so far
      box.className = 'dig ' + phase;
      const [a, z] = L(phase === 'show' ? c.dug : c.count).split('{n}');
      before.textContent = a; after.textContent = z;
      order.textContent = L({ title: c.ready, ask: c.call, show: c.splash }[phase]);
      words.replaceChildren(...(phase === 'title' ? [el('h1', { class: 'slam' }, L(c.title).split('\n').map((x, i) => el('span', { style: `--i:${i}` }, x)))] : phase === 'show' ? [el('strong', null, L(c.out)), el('h2', null, L(c.end))] : []));
      write();
      ready = false;
      if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
      document.fonts?.load?.(face(40), '月連打！').catch(() => {});
      return box;
    },
  };
})();
