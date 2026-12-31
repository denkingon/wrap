// A card of type "cheer", the very last one of the show: everyone makes noise
// together. The more everybody taps, the wilder it gets on every phone: the
// crowd jumps, paper and the pictures of the buildings fly, the roar grows. Then
// one big shout, all at once. Server side: src/cheer.js. Words: content.json.
(function () {
  'use strict';
  const { el } = window.HV;
  const room = window.WRAP_LIVE, crowd = window.WRAP_CROWD;
  const BEAT = 500; // ms, the music's
  const SEND = 500; // ms between two messages
  const MOST = 14; // taps in one message, as in src/cheer.js
  const HOT = 3; // taps a second from each person: as wild as it gets
  const COLORS = ['#ff4a3d', '#1fae5f', '#7a5cff', '#ffb800', '#8a8f98'];
  const PAPER = ['#ff4a3d', '#1fae5f', '#7a5cff', '#ffe100', '#ffffff', '#ff6ab0', '#35d6ff'];
  const INK = '#1d1000', YELLOW = '#ffe100';
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const out = (x) => 1 - (1 - clamp(x)) ** 3;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const mix = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
  const sound = (name, ...a) => { try { window.WRAP_SOUND?.play?.(name, ...a); } catch { /* silent */ } };
  const buzz = (x) => { try { navigator.vibrate?.(x); } catch { /* not on this phone */ } };

  // ---------- what is on the card ----------
  const canvas = el('canvas', { 'aria-hidden': 'true' });
  let g = canvas.getContext('2d');
  const before = el('span'), count = el('b', null, '0'), after = el('span');
  const total = el('p', { class: 'sum' }, before, count, after);
  const order = el('span'), call = el('p', { class: 'call' }, el('i', { 'aria-hidden': 'true' }), order);
  const spoken = el('p', { class: 'spoken' }); // the big words are drawn; these are for a screen reader
  const box = el('div', { class: 'cheer' }, canvas, spoken, total, call);

  let c = null, L = null, still = false, phase = 'title', from = 0, k = 1, W = 390, H = 592, end = 10000, last4 = 4000;
  let sum = 0, people = 0, mine = 0, unsent = 0, waiting = null, ready = false, running = false;
  let wild = 0, trace = [], taps = [], kick = 0, jolt = 0, told = 0;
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
  const face = (px) => `400 ${px}px Dela, "Hiragino Sans", "Noto Sans JP", sans-serif`;
  // The big words: every line as wide as the screen, or as high as there is room.
  const HIGH = () => H * .47 - 58;
  function big(text, color) {
    const w = W + 40, h = HIGH() + 40;
    return sheet('w' + text + color, w, h, (x) => {
      const lines = text.split('\n');
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
      x.font = face(100);
      let sizes = lines.map((s) => Math.min(200, 100 * (W - 26) / x.measureText(s).width));
      const all = sizes.reduce((a, b) => a + b * 1.04, 0), fit = Math.min(1, HIGH() / all);
      sizes = sizes.map((s) => s * fit);
      let y = h / 2 - sizes.reduce((a, b) => a + b * 1.04, 0) / 2;
      const rows = lines.map((s, i) => { y += sizes[i] * 1.04; return [s, sizes[i], y - sizes[i] * .52]; });
      for (const [s, px, Y] of rows) { x.font = face(px); x.lineWidth = Math.min(26, px * .24); x.strokeStyle = INK; x.strokeText(s, w / 2, Y + px * .03); }
      for (const [s, px, Y] of rows) { x.font = face(px); x.fillStyle = color; x.fillText(s, w / 2, Y); }
    });
  }
  function say(text, color, scale, lean = 0, part = 1) { // part: how much of it is said already
    const s = big(text, color), w = W + 40, h = HIGH() + 40;
    g.save(); g.translate(W / 2 + rnd(-jolt, jolt), 58 + HIGH() / 2 + rnd(-jolt, jolt) * .6); g.rotate(lean); g.scale(scale, scale);
    g.drawImage(s, 0, 0, s.width * part, s.height, -w / 2, -h / 2, w * part, h); g.restore();
  }

  // ---------- people: one ball each, in the colour of their building ----------
  function ball(x, y, r, color, { glad = false, me = false } = {}) {
    g.save(); g.translate(x, y); g.lineCap = 'round';
    if (glad) for (const [w, col] of me ? [[r * .3 + 6, '#fff'], [r * .3, color]] : [[r * .3, color]]) { // arms up
      g.lineWidth = w; g.strokeStyle = col;
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * r * .8, r * .25); g.lineTo(s * r * 1.42, -r * .75); g.stroke(); }
    }
    if (me) { g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, r + 3.5, 0, 7); g.fill(); }
    g.fillStyle = color; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.34)'; g.beginPath(); g.ellipse(-r * .42, -r * .42, r * .2, r * .3, .6, 0, 7); g.fill();
    g.strokeStyle = g.fillStyle = INK; g.lineWidth = r * .15;
    for (const s of [-1, 1]) { g.beginPath(); if (glad) { g.arc(s * r * .36, -r * .02, r * .17, 3.5, 5.93); g.stroke(); } else { g.arc(s * r * .34, -r * .04, r * .12, 0, 7); g.fill(); } }
    if (glad) { g.fillStyle = '#7a0f1c'; g.beginPath(); g.ellipse(0, r * .42, r * .27, r * .34, 0, 0, 7); g.fill(); } // shouting
    else { g.beginPath(); g.moveTo(-r * .16, r * .36); g.lineTo(r * .16, r * .36); g.stroke(); }
    g.restore();
  }
  // As a picture: with this many, drawing each one again takes too long.
  const doll = (f, glad) => sheet(`d${f.b} ${!!f.me} ${glad}`, f.r * 3.6, f.r * 3.6, (x) => { const was = g; g = x; try { ball(f.r * 1.8, f.r * 1.95, f.r, COLORS[f.b] || COLORS[4], { glad, me: f.me }); } finally { g = was; } });
  let folk = [];
  function gather() { // everyone who has come in, in rows, me in the middle of the front
    const all = crowd.everyone().filter((x) => !x.me).slice(0, 139), n = all.length + 1;
    const top = H * .62, low = H - (H < 560 ? 70 : 84);
    let r = 25, rows = 1;
    for (; r > 8; r -= .5) { rows = Math.ceil(n / Math.max(1, Math.floor(W / (r * 1.86)))); if (rows * r * 1.25 + r <= low - top) break; }
    folk = [];
    let i = 0;
    for (let q = 0; q < rows; q++) {
      const m = Math.floor(n / rows) + (q < n % rows ? 1 : 0), step = Math.min(W / m, r * 2.5);
      for (let j = 0; j < m; j++) {
        const f = { x: W / 2 + (j - (m - 1) / 2) * step, y: low - r - q * r * 1.25, r, w: Math.random() * .3, z: rnd(.6, 1.15), wait: rnd(0, 130), hops: [], jump: -1e9 };
        if (!q && j === m >> 1) Object.assign(f, { p: crowd.me.p, b: crowd.me.b, me: true, r: Math.max(r * 1.3, 19) }); else { const x = all[i++]; f.p = x.p; f.b = x.b; f.name = x.name; }
        folk.push(f);
      }
    }
    folk.sort((a, b) => (a.me ? 1 : 0) - (b.me ? 1 : 0) || a.y - b.y);
  }
  function rowsOf(t, leap) {
    const real = performance.now(), tags = [];
    for (const f of folk) {
      while (f.hops.length && f.hops[0] < real) { f.hops.shift(); f.jump = real; paper(f.x, f.y - f.r, 3, .85); if (Math.random() < .3) fly(f.b, f.x, f.y - f.r); if (Math.random() < .2) sound('shout', false); }
      const s = (real - f.jump) / 400, hop = s < 1 ? Math.sin(s * 3.1416) * f.r * (1.5 + wild) : 0;
      const bounce = Math.abs(Math.sin((t / BEAT + f.w) * 3.1416)) * f.r * .85 * wild * wild;
      const l = leap === undefined ? 0 : Math.sin(clamp((leap - f.wait) / 760) * 3.1416) * H * .2 * f.z;
      const crouch = phase === 'title' ? clamp((t - READY) / 900) * f.r * .36 : phase === 'show' ? 46 * clamp(t / 500) : 0; // then also where the yellow words were
      const glad = s < 1 || phase === 'show' || (phase === 'ask' && wild > .3 + f.w * 1.6), Z = f.r * 3.6, y = f.y - Math.max(hop, bounce, l) + crouch;
      g.drawImage(doll(f, glad), f.x - Z / 2, y - f.r * 1.95, Z, Z * (phase === 'title' ? .94 : 1));
      if (f.name && phase !== 'title' && real - f.jump < 900 && tags.length < 7) tags.push([f.name, f.x, y - f.r * 1.7]);
    }
    for (const x of tags) tag(...x);
  }
  function pill(x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fill(); }
  function tag(text, x, y, px = 11) {
    g.font = `800 ${px}px "Hiragino Sans", "Noto Sans JP", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = g.measureText(text).width + 12; x = clamp(x, w / 2 + 3, W - w / 2 - 3);
    g.fillStyle = 'rgba(0,0,0,.66)'; pill(x - w / 2, y - px * .75, w, px * 1.5, px * .75);
    g.fillStyle = '#fff'; g.fillText(text, x, y + .5);
  }

  // ---------- what flies ----------
  let bits = [], pics = [], pluses = [];
  function paper(x, y, n, up = 1, wide = 1) {
    for (let i = 0; i < n && bits.length < 230; i++) bits.push({ x: x + rnd(-10, 10), y, vx: rnd(-250, 250) * wide, vy: rnd(-820, -300) * up, r: rnd(3.5, 7), q: rnd(0, 6), w: rnd(-9, 9), f: rnd(5, 12), c: pick(PAPER), t: 0, end: rnd(1.2, 2.4) });
  }
  function rain(n) { for (let i = 0; i < n && bits.length < 230; i++) bits.push({ x: rnd(0, W), y: -10, vx: rnd(-40, 40), vy: rnd(90, 240), r: rnd(3.5, 7), q: rnd(0, 6), w: rnd(-9, 9), f: rnd(5, 12), c: pick(PAPER), t: 0, end: 3 }); }
  function fly(b, x, y, up = 1) { if (pics.length < 24) pics.push({ b, x, y, vx: rnd(-150, 150), vy: -rnd(560, 880) * up, s: rnd(36, 62), q: rnd(-.5, .5), w: rnd(-3.5, 3.5), t: 0, end: 1.7 }); }
  function loose(dt) {
    let n = 0;
    for (const b of bits) {
      b.t += dt; if (b.t > b.end || b.y > H + 20) continue;
      bits[n++] = b;
      b.vy = Math.min(b.vy + 1050 * dt, 230); b.vx *= 1 - 1.2 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.q += b.w * dt;
      const a = Math.cos(b.q), s = Math.sin(b.q), v = Math.cos(b.t * b.f);
      g.globalAlpha = Math.min(1, (b.end - b.t) * 4); g.fillStyle = b.c;
      g.setTransform(k * a, k * s, -k * s * v, k * a * v, k * b.x, k * b.y); g.fillRect(-b.r, -b.r * .65, b.r * 2, b.r * 1.3);
    }
    bits.length = n; n = 0;
    g.setTransform(k, 0, 0, k, 0, 0);
    for (const p of pics) {
      p.t += dt; if (p.t > p.end || p.y > H + 60) continue;
      pics[n++] = p;
      p.vy += 1150 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.q += p.w * dt;
      const img = window.WRAP_SPICE?.image(p.b); if (p.b < 4 && !img) continue;
      const s = sheet('p' + p.b, 64, 64, (x) => { if (img) { x.fillStyle = '#fff'; x.beginPath(); x.arc(32, 32, 31, 0, 7); x.fill(); x.drawImage(img, 5, 5, 54, 54); } else { const was = g; g = x; try { ball(32, 34, 19, COLORS[p.b] || COLORS[4], { glad: true }); } finally { g = was; } } });
      g.save(); g.globalAlpha = Math.min(1, (p.end - p.t) * 4); g.translate(p.x, p.y); g.rotate(p.q); g.drawImage(s, -p.s / 2, -p.s / 2, p.s, p.s); g.restore();
    }
    pics.length = n; n = 0;
    for (const p of pluses) {
      p.t += dt; if (p.t > .6) continue;
      pluses[n++] = p;
      g.globalAlpha = Math.min(1, (.6 - p.t) * 5); g.font = face(p.size); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.strokeStyle = INK; g.lineWidth = p.size * .24; const y = p.y - out(p.t / .6) * 54; g.strokeText('+1', p.x, y); g.fillStyle = YELLOW; g.fillText('+1', p.x, y);
    }
    pluses.length = n;
    g.globalAlpha = 1;
  }

  // ---------- the hall ----------
  // Colder or hotter, but never a sudden change: nothing flashes here.
  function hall(t) {
    const s = g.createLinearGradient(0, 0, 0, H);
    s.addColorStop(0, mix('#07041a', '#b4004e', wild)); s.addColorStop(.62, mix('#241060', '#ff5a1f', wild)); s.addColorStop(1, mix('#0a0626', '#8a1040', wild));
    g.fillStyle = s; g.fillRect(-20, -20, W + 40, H + 40);
    const n = 6, r = H * 1.05;
    for (let i = 0; i < n; i++) { // the lights
      const x = W * (i + .5) / n, a = Math.sin(t / (900 - 260 * wild) + i * 1.7) * .62, w = .075 + .05 * wild;
      g.globalAlpha = .1 + .2 * wild; g.fillStyle = [YELLOW, '#35d6ff', '#ff6ab0'][i % 3];
      g.beginPath(); g.moveTo(x, -12); g.lineTo(x + Math.sin(a - w) * r, Math.cos(a - w) * r); g.lineTo(x + Math.sin(a + w) * r, Math.cos(a + w) * r); g.fill();
    }
    g.globalAlpha = 1;
  }
  function white(a) { if (a <= 0 || still) return; g.globalAlpha = a; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }

  // How wild it is now, from 0 to 1: by how fast each of us taps. A little by itself.
  function heat(t, dt) {
    const real = performance.now();
    while (trace.length > 2 && real - trace[0][0] > 1500) trace.shift();
    while (taps.length && real - taps[0] > 1000) taps.shift();
    const a = trace[0], b = trace[trace.length - 1];
    const all = a && b !== a && real - b[0] < 1300 ? (b[1] - a[1]) / Math.max(.4, (b[0] - a[0]) / 1000) / Math.max(1, people) : 0;
    const least = .34 * clamp(t / 2500) + .26 * clamp((t - end + 2500) / 2500);
    const goal = phase === 'title' ? 0 : phase === 'show' ? 1 : Math.max(least, clamp(all / HOT), clamp(taps.length / 7) * .8);
    wild += (goal - wild) * Math.min(1, dt * (goal > wild ? 4 : 1.1));
    if (real - told > 100) { told = real; try { window.WRAP_SOUND?.uproar?.(phase === 'ask' ? Math.max(.05, wild) : phase === 'title' ? .02 : 0); } catch { /* silent */ } }
  }

  // ---------- each frame ----------
  const READY = 2000; // ms, then "se-no"
  let last = 0, slow = 0, many = 0, burst = 0, said = 0;
  function draw(t, dt) {
    heat(t, dt);
    if (phase === 'title') {
      g.save(); hall(t); g.translate(0, (1 - out(t / 800)) * H * .4); rowsOf(t); g.restore(); loose(dt);
      const s = t - READY, w = L(c.title), cut = w.length === 3 ? (29 + (W - 26) * 2 / 3) / (W + 40) : 1; // "se-", and a beat later "no"
      while (s >= said * BEAT * 2 && said < 2) { sound('slam', said * 3); buzz(40); kick = .16; said++; }
      if (s > 0) say(w, '#fff', (.6 + .28 * out(s / 200)) * (1 + kick), -.05, s < BEAT * 2 ? cut : 1);
      return;
    }
    const pulse = Math.exp(-(t % BEAT) / 130) * .05 * (.4 + wild);
    if (phase === 'ask') {
      hall(t); jolt = Math.max(jolt, still ? 0 : wild * wild * 3.4);
      if (Math.random() < wild * wild * dt * 46) rain(1);
      if (Math.random() < wild * dt * 5) { const f = pick(folk); if (f) fly(f.b, f.x, f.y); }
      rowsOf(t); loose(dt);
      say(L(c.big), YELLOW, (1 + 1.7 * (1 - out(t / 230))) * (.97 + pulse + kick), -.045);
      white(.7 - t / 330);
      return;
    }
    // All at once.
    while (burst < 5 && t >= burst * 480) { const s = burst++ ? .8 : 1; paper(0, H * .8, 26 * s, 1.35 * s, 1.6); paper(W, H * .8, 26 * s, 1.35 * s, 1.6); for (let i = 0; i < 5; i++) { const f = pick(folk); if (f) fly(f.b, f.x, f.y - f.r, 1.15); } if (burst > 1) sound('firework'); }
    if (Math.random() < dt * 60) rain(1);
    hall(t); rowsOf(t, t % 1000 < 900 && t < 3000 ? t % 1000 : undefined); loose(dt);
    say(L(c.peak), '#fff', (1 + 1.9 * (1 - out(t / 200))) * (.97 + pulse * 1.3), .04);
    white(.85 - t / 340);
    const dark = clamp((t - last4 + 420) / 400); if (dark) { g.globalAlpha = dark; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
    box.classList.toggle('all', t > 700 && t < last4 - 330);
  }
  function size() {
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    const w = Math.round(r.width), h = Math.round(r.height), s = Math.min(2, window.devicePixelRatio || 1) * scale;
    ready = true;
    if (fitted && w === W && h === H && s === k) return; // the pictures are still good
    const moved = !fitted || w !== W || h !== H;
    [W, H, k, fitted] = [w, h, s, true];
    canvas.width = Math.round(W * k); canvas.height = Math.round(H * k);
    tidy();
    if (moved) gather();
  }
  const full = /[?&]fx=full/.test(location.search); // as in fx.js
  let scale = 1, fitted = false;
  addEventListener('resize', () => { ready = false; });
  function frame(now) {
    if (!box.isConnected) { // over: give the memory back
      running = fitted = false; tidy(); canvas.width = canvas.height = 0; folk = []; bits = []; pics = [];
      try { window.WRAP_SOUND?.uproar?.(0); } catch { /* silent */ }
      return;
    }
    requestAnimationFrame(frame);
    const gap = now - last; last = now;
    const dt = Math.min(.05, gap / 1000);
    // Too much for this phone: a coarser picture. Not at 30 frames a second, which is what an iPhone saving its battery gives.
    if (!full && gap < 300 && ++many > 40) { slow += gap; if (many === 90) { if (slow / 50 > 40 && scale > .6) { scale *= .75; size(); } many = slow = 0; } }
    if (!ready) size();
    if (!ready) return;
    g.setTransform(k, 0, 0, k, 0, 0);
    kick *= Math.exp(-dt * 12); jolt *= Math.exp(-dt * 7);
    try { draw(ms(), dt); } catch (e) { console.error(e); }
  }

  // ---------- tapping ----------
  const shown = () => sum + unsent;
  function write() {
    const [a, z] = L(phase === 'show' ? c.sum : c.count).replace('{p}', Math.max(people, mine ? 1 : 0)).split('{n}');
    before.textContent = a; after.textContent = z;
    count.textContent = shown().toLocaleString('en-US'); total.hidden = phase === 'show' && !shown();
  }
  let jumps = 0; // taps after it is over, which nobody else has seen yet
  function flush() {
    waiting = null;
    if (!room.connected) return;
    if (jumps && !unsent) { room.emit('cheer', Math.min(jumps, MOST)); jumps = 0; waiting = setTimeout(flush, SEND); return; }
    if (!unsent) return;
    const n = Math.min(unsent, MOST);
    room.emit('cheer', n);
    sum += n; unsent -= n; // until the server has counted them
    waiting = setTimeout(flush, SEND);
  }
  function tap(ev) {
    ev.preventDefault();
    const r = canvas.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top, me = folk[folk.length - 1];
    if (me) me.jump = performance.now();
    paper(x, y, phase === 'title' ? 3 : 7, .8);
    if (phase === 'title') { sound('pop'); return; }
    fly(crowd.me.b ?? 4, x, y);
    sound('shout', true); buzz(12);
    if (phase === 'ask' && ms() < end + 300) {
      mine++; unsent++; taps.push(performance.now());
      kick = Math.min(.12, kick + .035);
      pluses.push({ x: x + rnd(-12, 12), y: y - 26, t: 0, size: 26 + Math.min(18, mine / 5) });
      write();
      count.animate?.([{ transform: 'scale(1.16)' }, { transform: 'none' }], { duration: 130 });
    } else jumps++;
    if (!waiting) waiting = setTimeout(flush, 60);
  }
  canvas.addEventListener('pointerdown', tap);
  canvas.addEventListener('touchstart', (ev) => ev.preventDefault(), { passive: false }); // no zooming, no selecting
  room.on('cheer', (x) => {
    sum = Math.max(sum, x.n); people = Math.max(people, x.p);
    const t = performance.now();
    trace.push([t, x.n]);
    if (!c) return;
    for (const [p, , n] of x.who || []) { const f = p !== crowd.me.p && folk.find((y) => y.p === p), m = Math.min(n, 3); if (f) f.hops = Array.from({ length: m }, (_, i) => t + (i + Math.random() * .6) * (SEND / m)); }
    write();
  });

  const early = setInterval(() => { if (window.WRAP_SOUND?.hall?.()) clearInterval(early); }, 6000 + Math.random() * 6000); // its sound, well before

  // o: { card, L, phase, since (ms this part has been up), still }
  window.WRAP_CHEER = {
    box(o) {
      const news = c !== o.card || o.phase !== phase || !box.isConnected;
      c = o.card; L = o.L; still = o.still; phase = o.phase;
      from = performance.now() - o.since;
      end = c.secs[1] * 1000; last4 = c.secs[2] * 1000;
      if (news && phase === 'title') { sum = mine = unsent = jumps = people = wild = 0; trace = []; taps = []; said = o.since > READY + 300 ? 2 : 0; }
      if (news && phase === 'ask' && o.since < 700) { sound('slam', 0, true); buzz([60, 40, 60]); jolt = 13; }
      if (news && phase === 'show') {
        flush(); burst = o.since > 700 ? 5 : 0;
        if (o.since < 700) { sound('uwaa'); buzz([90, 40, 90, 40, 160]); jolt = 20; }
      }
      if (news && room.connected) room.emit('cheer', 0); // how many so far
      box.className = 'cheer ' + phase;
      order.textContent = L(phase === 'title' ? c.ready : c.call);
      spoken.textContent = L({ title: c.title, ask: c.big, show: c.peak }[phase]).replace(/\n/g, '');
      write();
      ready = false;
      if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
      return box;
    },
  };
})();
