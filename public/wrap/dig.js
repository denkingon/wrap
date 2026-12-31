// A card of type "dig": everyone taps. Each building digs its own hole, straight
// down from its house; at the bottom the four holes become one, and together
// they get through the last rock, until a hot spring comes up and everyone sits
// in it. How deep they are follows the shared clock, a layer a bar of the music,
// so that every phone shows the same place and nobody can hold it up. The taps
// throw the earth about, put a building a little ahead, and are counted.
// Server side: src/dig.js. Words: content.json.
(function () {
  'use strict';
  const { el } = window.HV;
  const room = window.WRAP_LIVE, crowd = window.WRAP_CROWD;
  const BAR = 2000, BEAT = 500; // ms, the music's
  const LAYER = 300, ROCK = 210; // px
  const SEND = 500; // ms between two messages
  const MOST = 14; // taps in one message, as in src/dig.js
  const JOIN = 1300; // ms for the word that the holes have met
  const UP = 250, OUT = 1750, BATH = 3700; // ms into the last part: the water comes, is out, is a bath
  const COLORS = ['#ff4a3d', '#1fae5f', '#7a5cff', '#ffb800', '#8a8f98'];
  const INK = '#1d1000', YELLOW = '#ffe100';
  const GROUND = [['#ffc933', '#b87412'], ['#ff5b2e', '#a82a0a'], ['#6d2fe0', '#3a1290']]; // each layer: earth, the hole in it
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

  let c = null, L = null, names = [], still = false, phase = 'title', from = 0, k = 1, W = 390, H = 592;
  let layers = 3, down = 1, sum = 0, people = 0, by = [0, 0, 0, 0, 0], mine = 0, unsent = 0, waiting = null, ready = false, running = false;
  const ms = () => performance.now() - from;

  // ---------- the pictures, made once ----------
  const sheets = new Map();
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
  const CAVE = [.03, .97]; // where the four holes are one
  const HOUSE = [[.02, .225, .30], [.265, .21, .36], [.515, .22, .33], [.76, .22, .38]]; // the four buildings: x, width, height. Each digs under itself.
  const middle = (b) => (HOUSE[b][0] + HOUSE[b][1] / 2) * W;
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
  // One layer of earth, as wide as the screen.
  function earth(i) {
    return sheet('e' + i, W, LAYER + EDGE + 2, (x) => {
      const [base, dark] = GROUND[i], r = seeded(i * 77 + 9);
      wavy(x, r, W); x.fillStyle = base; x.fill(); x.save(); x.clip();
      stones(x, r, W, LAYER, 40, [mix(base, dark, .28), mix(base, '#ffffff', .3), mix(base, dark, .16)]);
      x.lineWidth = 3; x.strokeStyle = mix(base, dark, .3);
      for (let j = 0; j < 4; j++) { const Y = 60 + j * 66 + r() * 20, X = r() * W; x.beginPath(); x.moveTo(X - 60, Y); x.quadraticCurveTo(X, Y - 16 + r() * 32, X + 60, Y + 6); x.stroke(); }
      x.restore();
      wavy(x, seeded(i * 77 + 9), W); x.lineWidth = 6; x.strokeStyle = mix(base, '#ffffff', .55); x.stroke();
    });
  }
  // What has been dug out of it: the wall behind, darker, with ragged sides. Four
  // holes; in the rock, and in the last earth once they have met ('open'), one.
  function hole(i) {
    const open = i === 'open', rock = i === layers, h = rock ? ROCK : LAYER;
    return sheet('h' + i, W, h + 2, (x) => {
      const r = seeded((open ? 9 : i) * 31 + 5), dark = rock ? '#241d2b' : GROUND[open ? layers - 1 : i][1];
      const cuts = rock || open ? [CAVE] : HOUSE.map(([a, w]) => [a + .012, a + w - .012]);
      for (const [a, b] of cuts.map((q) => q.map((v) => v * W))) {
        x.save(); x.beginPath();
        const roof = []; if (open) for (let X = a; X <= b; X += 15) roof.push([X, 12 + r() * 24]); else roof.push([a, 0], [b, 0]);
        for (const q of roof) x.lineTo(...q);
        for (let Y = open ? 45 : 15; Y < h - 8; Y += 15) x.lineTo(b + (r() - .5) * 9, Y);
        x.lineTo(b, h + 2); x.lineTo(a, h + 2);
        for (let Y = h - 15; Y > (open ? 40 : 8); Y -= 15) x.lineTo(a + (r() - .5) * 9, Y);
        x.closePath(); x.fillStyle = dark; x.fill(); x.clip();
        stones(x, r, W, h, 22, [mix(dark, '#000000', .16), mix(dark, '#ffffff', .08)]);
        for (const [m, z] of [[a - 6, a + 26], [b + 6, b - 26]]) { const q = x.createLinearGradient(m, 0, z, 0); q.addColorStop(0, 'rgba(0,0,0,.42)'); q.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = q; x.fillRect(Math.min(m, z), 0, 32, h + 2); }
        x.restore();
      }
    });
  }
  // The hard rock at the bottom.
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
  // Others who are digging right now, each under their own building.
  const SLOTS = [[.2, 0], [.8, 0], [.5, 7], [.0, 14], [1, 14]]; // places in a hole: across, and how far back
  const crew = [[], [], [], []]; // of each hole: { p, b, at: last seen, hits }
  const side = (p, b) => (b >= 0 && b < 4 ? b : [...String(p)].reduce((n, x) => n + x.charCodeAt(0), 0) % 4); // everybody else helps somewhere
  const mySide = () => side(crowd.me.p, crowd.me.b);
  function seen(rows) {
    const t = performance.now();
    for (const [p, b, n] of rows) {
      if (p === crowd.me.p) continue;
      const d = side(p, b), row = crew[d], m = Math.min(n, 5);
      let x = row.find((y) => y && y.p === p);
      if (!x) {
        let i = SLOTS.findIndex((_, j) => !row[j] && !(j === 2 && d === mySide())); // that one is mine
        if (i < 0) { i = 0; for (let j = 1; j < SLOTS.length; j++) if (row[j] && row[j].at < row[i].at) i = j; if (t - row[i].at < 900) continue; }
        x = row[i] = { p, b, at: t, came: t, hits: [] };
      }
      x.at = t; x.b = b; x.hits = Array.from({ length: m * 3 }, (_, j) => t + (j + Math.random()) * (SEND / m)); // and on, until the next message
    }
  }
  // ys: where the bottom of each hole is.
  function team(ys, tones, names) {
    const real = performance.now(), R = clamp(W * .037, 12, 16), tags = [];
    for (let d = 0; d < 4; d++) for (let j = SLOTS.length - 1; j >= 0; j--) {
      const x = crew[d][j];
      if (!x) continue;
      if (real - x.at > 2600) { crew[d][j] = null; continue; }
      const [u, back] = SLOTS[j], X = (HOUSE[d][0] + HOUSE[d][1] * (.17 + u * .66)) * W;
      while (x.hits.length && x.hits[0] < real) { x.hits.shift(); x.last = real; if (Math.random() < .5) dirt(X, ys[d], 2, tones, .7); }
      const s = (real - (x.last || -1e9)) / 170, hit = s < 1 ? Math.sin(s * 3.14) : 0, come = pop((real - x.came) / 320), Y = ys[d] - R * come - back - Math.abs(hit) * 7;
      ball(X, Y, R * come, COLORS[x.b] || COLORS[4], { hat: 'helmet', hit, lean: (j % 2 ? -1 : 1) * hit * .2 });
      const name = names && j < 2 && crowd.nameOf(x.p);
      if (name) tags.push([name, middle(d) + (j ? 1 : -1) * W * .022, Y - R * (j ? 3.7 : 2.4), 11]);
    }
    const r = clamp(W * .056, 18, 24), hit = clamp(swing), d = mySide();
    ball(middle(d), ys[d] - r - hit * 9, r, COLORS[crowd.me.b] || YELLOW, { hat: 'helmet', hit: Math.sin(hit * 3.14), lean: Math.sin(hit * 3.14) * .22, me: true });
    for (const x of tags) if (x[2] > H * .6 - 74) tag(...x); // not into the words above
  }

  // ---------- digging ----------
  // How deep, in px, ms after the digging began: a quarter of a layer on every beat.
  function depth(t) {
    const deep = layers * LAYER, end = layers * BAR;
    if (t >= end) return deep + ROCK * .42 * clamp((t - end) / (down - end));
    const b = Math.max(0, t) / BEAT, i = Math.floor(b), f = b - i;
    return Math.max(0, (i + f * .55 + out(f / .42) * .45) * LAYER / 4);
  }
  const at = (y) => clamp(Math.floor(y / LAYER), 0, layers);
  function ground(cam) {
    const rest = layers * LAYER;
    for (let i = 0; i <= layers; i++) {
      const y = i * LAYER - cam;
      if (y > H || (i < layers && y + LAYER < -EDGE)) continue;
      if (i < layers) { const s = earth(i); g.drawImage(s, 0, y - EDGE, W, s.height / k); } else { const s = rock(); g.drawImage(s, 0, rest - cam - EDGE, W, s.height / k); }
    }
  }
  // deep: how deep each building is. open: they have met.
  function shaft(cam, deep, open) {
    for (let i = 0; i <= layers; i++) {
      const h = i < layers ? LAYER : ROCK, top = i * LAYER, y = top - cam;
      if (y > H || y + h < 0) continue;
      const s = hole(i), cut = (a, w, to) => { if (to > 0) g.drawImage(s, a * k, 0, w * k, Math.max(1, to * k), a, y, w, to + .6); };
      if (i === layers) { cut(0, W, Math.min(h, deep[0] - top)); continue; }
      HOUSE.forEach(([a, w], b) => cut((a - .008) * W, (w + .016) * W, Math.min(h, deep[b] - top)));
      if (open && i === layers - 1) { const o = hole('open'); g.drawImage(o, 0, y, W, o.height / k); }
    }
  }
  // More taps than the others: a little ahead of them.
  const lead = [0, 0, 0, 0];
  function ahead(t, dt, end) {
    const mean = (by[0] + by[1] + by[2] + by[3]) / 4, much = clamp(t / 1500) * clamp((end - t) / 700);
    return lead.map((x, b) => { lead[b] = x + ((mean ? clamp((by[b] / mean - 1) * 48, -36, 36) : 0) - x) * Math.min(1, dt * 3); return lead[b] * much; });
  }
  let done = 0, rising = false;
  function digging(t, dt) {
    const D = depth(t), F = H * .6 + (1 - out(t / 700)) * H * .13, end = layers * BAR;
    const wobble = still ? 0 : jolt;
    const cam = D - F + (still ? 0 : kick), i = at(D), open = t > end, deep = ahead(t, dt, end).map((x) => Math.max(0, D + x)), ys = deep.map((x) => x - cam);
    g.save();
    if (wobble > .2) g.translate(rnd(-wobble, wobble), rnd(-wobble, wobble) * .6);
    if (cam < 4) sky(-cam, t);
    ground(cam);
    if (cam < 4) { g.fillStyle = '#fff'; g.fillRect(-9, -cam - 7, W + 18, 12); } // snow in the yard
    shaft(cam, deep, open);
    const tones = i < layers ? [GROUND[i][0], mix(GROUND[i][0], GROUND[i][1], .35), mix(GROUND[i][0], '#ffffff', .4)] : ['#8c829e', '#574f66', '#ffb84a', '#fff1c2'];
    // At the bottom: loose earth.
    const r = seeded(Math.floor(t / 130));
    g.fillStyle = i < layers ? GROUND[i][0] : '#4a4356';
    for (let q = 0; q < 12; q++) { const b = Math.floor(q / 3), X = open ? (CAVE[0] + (q + .5) * (CAVE[1] - CAVE[0]) / 12) * W : middle(b) + (q % 3 - 1) * W * .06; g.beginPath(); g.ellipse(X, ys[b] + 7, open ? 22 : W * .037, 8 + r() * 8, 0, 0, 7); g.fill(); }
    if (t > end) cracks(D - cam, (t - end) / (down - end));
    if (i > done && i < layers) { done = i; HOUSE.forEach((_, b) => dirt(middle(b), ys[b], 9, tones, 1.3)); sound('hit'); buzz(30); jolt = Math.max(jolt, 7); } // through to the next layer
    if (open && !rising) { // the walls between them fall
      rising = true; jolt = 14; sound('hit'); buzz([40, 40, 60]);
      for (let b = 0; b < 3; b++) for (let q = 0; q < 5; q++) dirt((HOUSE[b][0] + HOUSE[b][1] + .018) * W, ys[b] - 20 - q * 48, 7, [GROUND[layers - 1][0], mix(GROUND[layers - 1][0], '#ffffff', .4), GROUND[layers - 1][1]], 1.1);
      if (down - t > 1500) sound('rise', (down - t) / 1000); }
    team(ys.map((y) => y + 2), tones, true);
    loose(dt);
    HOUSE.forEach(([, w], b) => { line(L(names[b]), middle(b), ys[b] + 30, w * W - 4, 14, '#fff'); line(by[b].toLocaleString('en-US'), middle(b), ys[b] + 53, w * W - 4, 25, YELLOW); });
    if (open && t < end + 260) { g.globalAlpha = (1 - (t - end) / 260) * .85; g.fillStyle = '#fff'; g.fillRect(-20, 0, W + 40, H); g.globalAlpha = 1; }
    if (t > end) jolt = Math.max(jolt, 2 + (t - end) / (down - end) * 7);
    g.restore();
    // How far it still is, always in the same place.
    if (t > 250) {
      const q = clamp((t - end) / (down - end)), met = open && t < end + JOIN, u = pop((met ? t - end : open ? t - end - JOIN : t - 250) / 280);
      const n = t < end ? Math.ceil(100 - 90 * D / (layers * LAYER)) : Math.max(1, Math.ceil(10 * (1 - q)));
      line(met ? L(c.met) : L(c.left).replace('{n}', n), W / 2 + (still || t < end ? 0 : rnd(-1, 1) * q * 5), Math.max(F - 118, 200), W - 44, (60 + q * 16) * (.5 + .5 * u), met ? '#fff' : YELLOW);
    }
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
      ground(cam); shaft(cam, [deep, deep, deep, deep], true);
      // The water rises, through all four holes.
      const top = t < UP ? H * .6 : H * (.6 - .22 * Math.sin(u * 3.14));
      const lid = (layers - 1) * LAYER - cam + 26, wide = CAVE.map((x) => x * W);
      if (top < lid) HOUSE.forEach(([a, w]) => water((a + .02) * W, (a + w - .02) * W, top, t, Math.min(H, lid + 14)));
      if (lid < H) water(wide[0] + 5, wide[1] - 5, Math.max(top, lid), t, H, top >= lid);
      if (t > UP && u > .02 && u < .97) { for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(255,255,255,.5)'; const X = ((i * 97 + 31) % W); g.fillRect(X, ((i * 211 + t * 2.4) % (H + 220)) - 220, 3, 190); } }
      if (!burst) drops(middle(Math.floor(rnd(0, 4))), top, 4, .8, 2);
    } else {
      if (!burst) { burst = true; sound('drop'); sound('blast'); jolt = 18; buzz([60, 40, 90, 40, 60]); drops(W / 2, y0, 120, 1.9, 2.4); }
      yard(t, dt, y0);
    }
    loose(dt);
    clouds(dt, .24);
    g.restore();
    if (t < 260) { g.globalAlpha = 1 - t / 260; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  }
  function water(a, b, top, t, to = H, foam = true) {
    const s = g.createLinearGradient(0, top, 0, H + 1); s.addColorStop(0, '#8df0ff'); s.addColorStop(.35, '#22c6ea'); s.addColorStop(1, '#0a86c9');
    g.fillStyle = s; g.fillRect(a, top, b - a, to - top + 4);
    g.fillStyle = 'rgba(255,255,255,.6)';
    const deep = Math.max(1, to - top), n = Math.round((b - a) / 24);
    for (let i = 0; i < n; i++) { const X = a + 6 + ((i * 53) % (b - a - 12)), Y = top + ((i * 137 - t * 1.1) % deep + deep) % deep; g.beginPath(); g.ellipse(X, Y, 4, 15, 0, 0, 7); g.fill(); }
    if (!foam) return;
    g.fillStyle = '#fff';
    const m = Math.max(3, Math.round((b - a) / 27));
    for (let i = 0; i <= m; i++) { g.beginPath(); g.arc(a + (b - a) * i / m, top + Math.sin(t / 60 + i * 2) * 7, 15 + Math.sin(t / 90 + i) * 5, 0, 7); g.fill(); }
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
    thanks(t, y0);
    if (Math.random() < .5) steam.push(puff(x + rnd(-a, a) * .8, y + rnd(-b, b) * .5, rnd(20, 46)));
  }
  // What each building did, on its house.
  function thanks(t, y0) {
    const say = (i) => L(c.mine).replace('{n}', by[i].toLocaleString('en-US')).replace(/[!！]$/, '');
    HOUSE.forEach(([X, w], i) => {
      const u = pop((t - BATH + 300 - i * 130) / 320), x = (X + w / 2) * W;
      if (u <= 0 || !by[i]) return;
      line(L(names[i]), x, y0 - 72, w * W - 3, 17 * u, '#fff');
      line(say(i), x, y0 - 45, w * W, 25 * u, YELLOW);
    });
    if (by[4] && t > BATH + 300) tag(L(names[4]) + ' ' + say(4), W / 2, y0 - 10, 11);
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
    for (let i = 0; i <= layers; i++) { const n = sheets.size; if (i < layers) earth(i); else rock(); hole(i); if (i === layers) hole('open'); if (sheets.size > n) break; }
    sky(y, t);
    g.save(); g.translate(0, y); g.drawImage(earth(0), 0, -EDGE, W, LAYER + EDGE + 2); g.restore();
    g.fillStyle = '#fff'; g.fillRect(0, y - 7, W, 12);
    swing = Math.max(0, 1 - (t % BEAT) / 230) * .6;
    team([y - 4, y - 4, y - 4, y - 4], ['#fff', '#d4e8ff']);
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
  function write() {
    const [a, z] = L(phase === 'show' ? c.dug : c.count).replace('{p}', Math.max(people, mine ? 1 : 0)).split('{n}');
    before.textContent = a; after.textContent = z;
    count.textContent = shown().toLocaleString('en-US'); total.hidden = phase === 'show' && !shown();
  }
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
      const i = at(depth(ms())), tones = i < layers ? [GROUND[i][0], mix(GROUND[i][0], '#ffffff', .4), GROUND[i][1]] : ['#ffb84a', '#fff1c2', '#8c829e'];
      dirt(middle(mySide()) + rnd(-20, 20), H * .6, 6, tones);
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
  room.on('dig', (x) => { sum = Math.max(sum, x.n); if (x.by) { by = x.by; people = x.p; } if (!c) return; if (x.who) (phase === 'show' ? hop : seen)(x.who); write(); });

  // o: { card, L, phase, since (ms this part has been up), secs, still }
  window.WRAP_DIG = {
    box(o) {
      const news = c !== o.card || o.phase !== phase || !box.isConnected;
      c = o.card; L = o.L; still = o.still; phase = o.phase;
      from = performance.now() - o.since;
      layers = c.layers; names = o.names; down = c.secs[1] * 1000;
      if (news && phase !== 'show') { burst = rising = false; landed = 0; done = phase === 'ask' ? at(depth(o.since)) : 0; bits = []; steam = []; }
      if (news && phase === 'title') { sum = mine = unsent = wet = people = 0; by = [0, 0, 0, 0, 0]; crew.forEach((x) => { x.length = 0; }); lead.fill(0); }
      if (news && phase === 'show') { gather(); burst = o.since > OUT + 400; flush(); if (o.since < 600) { sound('hit'); sound('roll', 1.4); } }
      if (news && room.connected) room.emit('dig', 0); // how many so far
      box.className = 'dig ' + phase;
      order.textContent = L({ title: c.ready, ask: c.call, show: c.splash }[phase]);
      words.replaceChildren(...(phase === 'title' ? [el('h1', { class: 'slam' }, L(c.title).split('\n').map((x, i) => el('span', { style: `--i:${i}` }, x)))] : phase === 'show' ? [el('strong', null, L(c.out)), el('h2', null, L(c.end))] : []));
      write();
      ready = false;
      if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
      document.fonts?.load?.(face(40), 'あとつながった連打！').catch(() => {});
      return box;
    },
  };
})();
