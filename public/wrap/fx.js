// The look in motion. Listens to what the page says is happening (the "wrap:…"
// events) and throws spice powder at it: four buildings, four spices. It never
// changes what the page does. Take look.css, sound.js and fx.js out of
// index.html and the Wrap works the same, only quieter.
(function () {
  'use strict';
  const { el } = window.HV;
  const app = document.getElementById('app');
  const stage = document.getElementById('stage');
  const header = app.querySelector('header');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const full = /[?&]fx=full/.test(location.search); // for trying it out on a slow computer
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const now = () => performance.now();
  const sound = (name, ...a) => { try { window.WRAP_SOUND?.play?.(name, ...a); } catch { /* silent */ } };

  // Paprika, basil, rosemary, turmeric.
  const SPICE = ['#ff3b2f', '#00b85c', '#7b4dff', '#ffb800'];
  // Each card's background, and what the four powders look like on it.
  const THEMES = {
    black: ['#0d0a12', ...SPICE],
    red: ['#ff2a1c', '#8f0018', '#ff7ab8', '#ffe9c9', '#ffb800'],
    purple: ['#5a17e8', '#ff3ea5', '#16c7ff', '#2b0a93', '#ffc400'],
    blue: ['#0b52ff', '#ff4f6d', '#00ddb8', '#001c8a', '#ffe100'],
    navy: ['#08215c', '#ff6a3d', '#00c2a8', '#2a6bff', '#ffc043'],
    yellow: ['#ffc41f', '#ff4d1a', '#fff6d6', '#ff8fb8', '#ff8a00'],
    green: ['#008f4c', '#ffe100', '#c2ff3d', '#00512d', '#ffffff'],
    pink: ['#f0146c', '#ffb800', '#ff9ac6', '#6a1bff', '#8a003c'],
    night: ['#080b24', '#ff8f6b', '#5fd0c5', '#6a5cff', '#ffd27a'],
  };
  const SPICE_OF = { '#ff4a3d': 0, '#1fae5f': 1, '#7a5cff': 2, '#ffb800': 3 }; // the buildings' colours elsewhere on the page
  const DEEP = ['#c0170c', '#007a3d', '#4b22d9', '#b26a00', '#3b404d']; // a whole screen in one building's colour
  // Ten to one: background, then powders dark or strong enough for a white number.
  const TEN = [['#ff2a1c', '#8f0018', '#ff8a00', '#1a0a24', '#ff4f8f'], ['#0b52ff', '#001c8a', '#00b8c4', '#0d0a12', '#7b4dff'], ['#008f4c', '#00401f', '#ff8a00', '#0d0a12', '#00b8a0'], ['#5a17e8', '#24066b', '#f0146c', '#0d0a12', '#0b52ff'], ['#f0146c', '#6a1bff', '#ff8a00', '#5c0030', '#ff2a1c']];

  app.classList.add('on');
  if (still) app.classList.add('still');

  // ---------- layers ----------
  let P = null, canvas = null;
  function plain() { P = null; canvas?.remove(); app.classList.add('plain'); }
  function powder() {
    if (still) return plain();
    canvas = el('canvas', { id: 'powder', 'aria-hidden': 'true' });
    app.prepend(canvas);
    try { P = window.WRAP_POWDER?.(canvas) || null; } catch (e) { console.error(e); }
    if (P) app.classList.remove('plain'); else plain();
  }
  powder();
  // A phone that was locked for a while may have thrown the picture away. Start
  // it again when someone looks: they wait for hours, and then comes the show.
  let tries = 0;
  function lost() {
    const level = P.level;
    plain();
    if (tries++ > 5) return;
    const again = () => {
      if (P) return;
      if (document.hidden) return document.addEventListener('visibilitychange', again, { once: true });
      powder();
      if (!P) return;
      for (let i = 0; i < level; i++) P.worse();
      Object.assign(P.look, CALM);
      paint(THEMES[theme] ? theme : 'black', .5, .5, 0);
    };
    setTimeout(again, 600);
  }
  const CALM = { wind: [0, 0], fade: 1.7, drag: 1.6, curl: 14 };

  // Two drawing layers: one behind the words, one in front of everything.
  function layer(id) {
    const c = el('canvas', { id, 'aria-hidden': 'true' });
    const x = c.getContext('2d');
    const items = [];
    let drawn = null;
    const api = {
      c, x, items,
      always: 0, // how many of the items never end
      rest: () => 'empty', // what those show while nothing in them moves; '' when something does
      size(w, h) { const k = Math.min(2, devicePixelRatio || 1); c.width = Math.round(w * k); c.height = Math.round(h * k); x.setTransform(k, 0, 0, k, 0, 0); drawn = null; },
      add(fn) { if (items.length < 900) items.push(fn); }, // fn(dt, x) draws itself; false when it is over
      frame(dt) {
        // Nothing moves: leave the picture as it is and let the phone rest.
        const key = items.length > api.always ? '' : api.rest();
        if (key && key === drawn) return;
        drawn = key;
        x.clearRect(0, 0, box.w, box.h);
        let k = 0;
        for (let i = 0; i < items.length; i++) { x.save(); const go = items[i](dt, x); x.restore(); if (go !== false) items[k++] = items[i]; }
        items.length = k;
      },
    };
    return api;
  }
  const box = { w: 390, h: 660, top: 0, left: 0 };
  const behind = layer('deep'), front = layer('bits');
  stage.before(behind.c);
  const flashes = el('div', { id: 'flash', 'aria-hidden': 'true' });
  app.append(front.c, flashes);
  function measure() {
    const r = app.getBoundingClientRect();
    if (!r.width || app.classList.contains('typing')) return;
    Object.assign(box, { w: r.width, h: r.height, top: r.top, left: r.left });
    behind.size(box.w, box.h);
    front.size(box.w, box.h);
    P?.resize();
  }
  new ResizeObserver(measure).observe(app);
  measure();
  const row = document.getElementById('stamps');
  const dockTop = () => { const r = row?.getBoundingClientRect(); return r?.height ? r.top - box.top : box.h; }; // where the row of stamps begins
  const where = (node) => { const r = node.getBoundingClientRect(); return { x: (r.left + r.width / 2 - box.left) / box.w, y: (r.top + r.height / 2 - box.top) / box.h, r }; };

  // ---------- powder ----------
  function burst(x, y, { n = 20, power = 1, kinds = [0, 1, 2, 3], amount = 1.5 } = {}) {
    if (!P) return;
    const asp = box.w / box.h, big = Math.sqrt(power), turn = rnd(0, 6.283);
    P.bang(x, y, .08 * big, .5 * power, 220);
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * 6.283 + rnd(-.25, .25), v = rnd(.8, 2.8) * power, long = rnd(1.8, 4.5), r = rnd(.025, .06) * big, d = r * long * .6;
      P.throw(x + (Math.cos(a) * d) / asp, y + Math.sin(a) * d, r, kinds[Math.floor((i / n) * kinds.length)], rnd(.6, 1.4) * amount, Math.cos(a) * v, Math.sin(a) * v, long);
    }
    kinds.forEach((k, i) => { const a = turn + ((i + .5) / kinds.length) * 6.283; P.throw(x + (Math.cos(a) * .07 * big) / asp, y + Math.sin(a) * .07 * big, rnd(.07, .11) * big, k, .7 * amount); });
  }
  // A pinch: for taps and stamps.
  let pinches = 0;
  function pinch(x, y, kind, size = 1) {
    if (!P || pinches > 14) return;
    pinches++;
    setTimeout(() => pinches--, 120);
    P.bang(x, y, .03 * size, .22 * size, 120);
    for (let i = 0; i < 5; i++) { const a = rnd(0, 6.283), v = rnd(.3, .9) * size; P.throw(x + Math.cos(a) * .02, y + Math.sin(a) * .015, rnd(.018, .034) * size, kind < 0 ? Math.floor(rnd(0, 4)) : kind, rnd(.8, 1.6), Math.cos(a) * v, Math.sin(a) * v, rnd(1, 2.4)); }
  }
  // From an edge inwards, so that the words in the middle stay clear.
  function gust(kind = Math.floor(rnd(0, 4)), power = 1) {
    if (!P) return;
    const side = Math.random() < .5 ? 0 : 1, y = rnd(.08, .95);
    for (let i = 0; i < 4; i++) P.throw(side ? rnd(.98, 1.04) : rnd(-.04, .02), y + rnd(-.05, .05), rnd(.03, .06), i === 3 ? Math.floor(rnd(0, 4)) : kind, rnd(.7, 1.3), (side ? -1 : 1) * rnd(.3, .9) * power, rnd(-.7, .2) * power, rnd(1.5, 3));
  }
  let theme = 'black';
  function paint(name, x = .5, y = .5, ms = 420) {
    theme = name;
    const [bg, ...dust] = THEMES[name];
    app.style.setProperty('--bg', bg);
    if (P) { P.look.dust = dust.flatMap(rgb); P.base(rgb(bg), x, y, ms); }
  }
  function flood(color, x = .5, y = .5, ms = 420) {
    app.style.setProperty('--bg', color);
    P?.base(rgb(color), x, y, ms);
  }

  paint('black', .5, .5, 0);

  // ---------- things that fly ----------
  const px = (v) => v * box.w, py = (v) => v * box.h;
  function chips(n, x, y, { colors = SPICE, power = 1, up = 1, life = 2.6, on = front } = {}) {
    if (still) return;
    for (let i = 0; i < n; i++) {
      const a = up ? rnd(-2.75, -.4) : rnd(0, 6.283), v = rnd(260, 980) * power, w = rnd(6, 13), h = w * rnd(.4, 1.5), c = pick(colors);
      let X = px(x), Y = py(y), vx = Math.cos(a) * v, vy = Math.sin(a) * v, t = 0, r = rnd(0, 6), vr = rnd(-9, 9), f = rnd(0, 6), vf = rnd(6, 16);
      const round = Math.random() < .25, end = life * rnd(.7, 1.1);
      on.add((dt, g) => {
        t += dt; vy += 980 * dt; vx *= Math.exp(-1.7 * dt); vy *= Math.exp(-1.5 * dt); X += vx * dt; Y += vy * dt; r += vr * dt; f += vf * dt;
        if (t > end || Y > box.h + 30) return false;
        g.globalAlpha = Math.min(1, (end - t) * 3); g.translate(X, Y); g.rotate(r); g.scale(1, Math.cos(f)); g.fillStyle = c;
        if (round) { g.beginPath(); g.arc(0, 0, w * .5, 0, 7); g.fill(); } else g.fillRect(-w / 2, -h / 2, w, h);
      });
    }
  }
  function sparks(n, x, y, { colors = ['#fff', '#ffe9a8', '#ffb800'], power = 1, life = .55, on = front } = {}) {
    if (still) return;
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 6.283), v = rnd(120, 720) * power, c = pick(colors), end = life * rnd(.5, 1.2);
      let X = px(x), Y = py(y), vx = Math.cos(a) * v, vy = Math.sin(a) * v, t = 0;
      on.add((dt, g) => {
        t += dt; if (t > end) return false;
        vy += 500 * dt; const k = Math.exp(-3 * dt); vx *= k; vy *= k; X += vx * dt; Y += vy * dt;
        g.globalAlpha = 1 - t / end; g.strokeStyle = c; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(X, Y); g.lineTo(X - vx * .035, Y - vy * .035); g.stroke();
      });
    }
  }
  function ring(x, y, { color = '#fff', size = 1, ms = 520, width = 26, on = behind } = {}) {
    if (still) return;
    let t = 0;
    on.add((dt, g) => {
      t += dt * 1000; const k = t / ms; if (k > 1) return false;
      const e = 1 - Math.pow(1 - k, 3);
      g.globalAlpha = 1 - k; g.strokeStyle = color; g.lineWidth = Math.max(.5, width * (1 - e)); g.beginPath(); g.arc(px(x), py(y), e * box.h * .62 * size, 0, 7); g.stroke();
    });
  }
  // Lines rushing in from the edges, as in comics.
  function rush(ms = 420, { color = '#fff', x = .5, y = .45, open = .3, n = 46, on = behind } = {}) {
    if (still) return;
    let t = 0, tick = 1, set = [];
    on.add((dt, g) => {
      t += dt * 1000; if (t > ms) return false;
      tick += dt; if (tick > .045) { tick = 0; set = Array.from({ length: n }, () => [rnd(0, 6.283), rnd(.006, .03), rnd(open, open + .22)]); }
      const R = Math.hypot(box.w, box.h) * .75;
      g.globalAlpha = Math.min(1, (ms - t) / 160) * .9; g.fillStyle = color; g.translate(px(x), py(y)); g.beginPath();
      for (const [a, w, r] of set) { const q = r * box.h * .7; g.moveTo(Math.cos(a) * q, Math.sin(a) * q); g.lineTo(Math.cos(a - w) * R, Math.sin(a - w) * R); g.lineTo(Math.cos(a + w) * R, Math.sin(a + w) * R); }
      g.fill();
    });
  }
  const drawn = new Map();
  function sprite(key, size, draw) {
    const id = key + ':' + size;
    if (!drawn.has(id)) { const c = document.createElement('canvas'), k = Math.min(2, devicePixelRatio || 1); c.width = c.height = Math.ceil(size * k); const g = c.getContext('2d'); g.scale(k, k); draw(g, size); drawn.set(id, c); if (drawn.size > 260) drawn.delete(drawn.keys().next().value); }
    return drawn.get(id);
  }
  const emoji = (e, size) => sprite(e, size, (g, s) => { g.font = `${s * .8}px "Apple Color Emoji", "Noto Color Emoji", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, s / 2, s * .55); });
  function rain(e, n, ms = 1600, on = behind) {
    if (still) return;
    for (let i = 0; i < n; i++) {
      const size = Math.round(rnd(3, 8)) * 10, pic = emoji(e, size), x = rnd(0, box.w), wait = rnd(0, ms) / 1000, vr = rnd(-3, 3);
      let t = -wait, Y = -size, v = rnd(200, 520), r = rnd(-1, 1);
      on.add((dt, g) => { t += dt; if (t < 0) return; v += 700 * dt; Y += v * dt; r += vr * dt; if (Y > box.h + size) return false; g.translate(x, Y); g.rotate(r); g.drawImage(pic, -size / 2, -size / 2, size, size); });
    }
  }
  // Speech bubbles flying at you, as many as were sent this year.
  function storm(total, ms) {
    if (still) return;
    const pics = [['#ff8a7d', 0], ['#b30d04', 1], ['#ffb38a', 1], ['#8f0018', 0]].map(([c, flip], i) => sprite('bubble' + i, 64, (g) => {
      g.fillStyle = c; if (flip) { g.translate(64, 0); g.scale(-1, 1); }
      g.beginPath(); g.roundRect(8, 14, 50, 32, 14); g.fill(); g.beginPath(); g.moveTo(12, 34); g.lineTo(4, 52); g.lineTo(26, 44); g.fill();
      g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(18, 24, 30, 4); g.fillRect(18, 32, 20, 4);
    }));
    const all = [], t0 = now(); let made = 0;
    behind.add((dt, g) => {
      const t = now() - t0; // by the clock: on a slow phone too it ends in time
      const k = Math.min(1, t / ms), want = Math.round(total * k * k);
      for (; made < want; made++) { const a = rnd(0, 6.283); all.push([a, rnd(.02, .09), 1 + rnd(0, .5), pics[made % 4], rnd(.9, 1.5)]); }
      const gone = clamp((t - ms) / 900, 0, 1); // once the number stands, the words come first
      if (gone >= 1) return false;
      let j = 0;
      for (const b of all) {
        b[2] -= dt * b[4] * (1 + k * .8); if (b[2] < .06) continue; all[j++] = b;
        const z = 1 / b[2], d = b[1] * z * box.h * .9, X = box.w / 2 + Math.cos(b[0]) * d, Y = box.h * .45 + Math.sin(b[0]) * d, s = 13 * z;
        if (X < -s || X > box.w + s || Y < -s || Y > box.h + s) { j--; continue; }
        g.globalAlpha = Math.min(1, (1.5 - b[2]) * 2.2) * (1 - gone); g.drawImage(b[3], X - s / 2, Y - s / 2, s, s);
      }
      all.length = j;
    });
  }
  function firework(x, y, colors = SPICE, size = 1) {
    if (still) return;
    const X0 = px(x), Y0 = py(y); let t = 0, sent = false; const from = box.h * .98, up = .75;
    behind.add((dt, g) => {
      t += dt;
      if (t < up) { const k = 1 - Math.pow(1 - t / up, 2), Y = from + (Y0 - from) * k; g.strokeStyle = '#ffe9a8'; g.lineWidth = 3; g.lineCap = 'round'; g.globalAlpha = 1 - k * .5; g.beginPath(); g.moveTo(X0, Y); g.lineTo(X0, Y + 34 * (1 - k) + 6); g.stroke(); return; }
      if (!sent) {
        sent = true; sound('firework'); pinch(x, y, colors === SPICE ? -1 : Math.max(0, SPICE.indexOf(colors[0])), 2.4 * size);
        const n = Math.round(46 * size), c1 = pick(colors), c2 = pick(colors);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * 6.283 * 2, v = (i % 2 ? rnd(250, 290) : rnd(120, 170)) * size, c = i % 2 ? c1 : c2; let X = X0, Y = Y0, vx = Math.cos(a) * v, vy = Math.sin(a) * v, q = 0; const end = rnd(.9, 1.4);
          behind.add((d, h) => { q += d; if (q > end) return false; vy += 150 * d; const f = Math.exp(-1.5 * d); vx *= f; vy *= f; X += vx * d; Y += vy * d; h.globalAlpha = Math.min(1, (end - q) * 2) * (q > end * .6 ? rnd(.4, 1) : 1); h.strokeStyle = c; h.lineWidth = 3; h.lineCap = 'round'; h.beginPath(); h.moveTo(X, Y); h.lineTo(X - vx * .06, Y - vy * .06); h.stroke(); });
        }
      }
      return false;
    });
  }

  // ---------- impact ----------
  function quake(size = 8, ms = 340) {
    if (still) return;
    const n = 9, k = Array.from({ length: n + 1 }, (_, i) => { const f = i === n ? 0 : Math.pow(1 - i / n, 1.4) * size; return { transform: `translate(${rnd(-f, f).toFixed(1)}px, ${rnd(-f, f).toFixed(1)}px) rotate(${(rnd(-f, f) * .07).toFixed(2)}deg)` }; });
    stage.animate(k, { duration: ms });
  }
  const flashed = [];
  function flash(color = '#fff', strength = .8, ms = 220) {
    if (still) return;
    while (flashed.length && now() - flashed[0] > 1000) flashed.shift();
    if (flashed.length > 1) return; // never more than two in a second: fast flashing can make people ill
    flashed.push(now());
    flashes.style.background = color;
    flashes.animate([{ opacity: strength }, { opacity: 0 }], { duration: ms, easing: 'ease-out' });
  }
  const buzz = (p) => { try { navigator.vibrate?.(p); } catch { /* not allowed */ } };
  // The big one. Most of the show is calm, so that the few big moments are big:
  // Start, a right answer, the title of the number game, "hold on!" and midnight.
  function boom(x = .5, y = .45, { power = 1, kinds, colors, shake = 0, light = 0, lines = false, bits = 0 } = {}) {
    burst(x, y, { power, kinds });
    ring(x, y, { size: power * .8 });
    if (lines) rush(320 + 120 * power, { x, y });
    if (light) flash('#fff', light, 200);
    if (shake) quake(shake * power, 380);
    if (bits) chips(bits, x, y, { colors, power: Math.min(1.25, .75 + power * .3), up: 0 });
    buzz(power > 1 ? [40, 30, 60] : 30);
  }
  // Words that fill the screen for a moment.
  function cut(text, cls = '', ms = 1000, wide = Math.max(2.4, Array.from(text || '').length)) {
    if (still || !text) return;
    const n = el('div', { class: 'cut ' + cls, 'aria-hidden': 'true' }, Array.from(text).map((c, i) => el('b', { style: `--i:${i}` }, c)));
    n.style.setProperty('--n', wide);
    app.append(n);
    setTimeout(() => n.remove(), ms);
  }

  // ---------- the beat ----------
  // 120 a minute, counted from the start of the show, so that every phone in
  // the room moves together. Cards change on even seconds: always on a beat.
  let zero = now(), lastBeat = 0, kick = 0, energy = .5;
  const loop = (ms) => -Math.round((((now() - zero) % ms) + ms) % ms) + 'ms';

  let hush = 0, hushTo = 0, hushFrom = 0, running = true, slow = 0, seen = 0, last = 0, odd = false;
  let stirred = now(); // when someone last did something here
  document.addEventListener('visibilitychange', () => { stirred = now(); tries = 0; });
  function beat(n) {
    kick = energy;
    if (P && (energy > .7 ? n % 4 === 0 : pit.on && n % (now() - stirred < 90000 ? 24 : 120) === 0)) gust(undefined, .5 + energy * .5);
    scene?.beat?.(n);
    wave(n);
  }
  function frame(t) {
    requestAnimationFrame(frame);
    const gap = t - last;
    last = t;
    if (gap <= 0) return;
    const dt = Math.min(.05, gap / 1000);
    // Too much for this phone? Do less, before anyone notices.
    const seenNow = running && app.dataset.card !== 'cheer'; // that one covers it all (cheer.js)
    if (!full && gap < 400 && P && seenNow) {
      slow += gap; seen++;
      if (seen >= 80) { const mean = slow / seen; slow = seen = 0; if (mean > 27 && !P.worse() && mean > 42) plain(); }
    }
    const b = Math.floor((t - zero) / 500);
    if (b !== lastBeat) { lastBeat = b; beat(b); }
    kick *= Math.exp(-dt * 7);
    hush += ((t > hushFrom ? hushTo : 0) - hush) * Math.min(1, dt * 5);
    odd = !odd;
    if (P) {
      if (P.lost) lost();
      else if (seenNow) { P.look.kick = kick; P.look.hush = hush; if (P.level < 2) P.frame(dt); else if (odd) P.frame(Math.min(.05, dt * 2)); }
    }
    behind.frame(dt);
    front.frame(dt);
  }
  requestAnimationFrame(frame);

  // ---------- the cards ----------
  let content = null;
  fetch('/wrap/content.json').then((r) => r.json()).then((c) => { content = c; }).catch(() => {});
  const about = (d) => content?.cards.find((c) => c.type === d.type && c.id === d.id);
  let champion = false; // you won the number game
  window.WRAP_LIVE?.on('champ', (x) => { champion = !!x?.n && x.p === window.WRAP_CROWD?.me?.p; });

  let cur = null, scene = null, timers = [], back = null; // back: photos behind the words
  const later = (ms, fn) => { if (ms > -350) timers.push(setTimeout(() => { try { fn(); } catch (e) { console.error(e); } }, Math.max(0, ms))); };
  const ORIGINS = [[.5, .45], [.15, .8], [.85, .25], [.5, .95], [.12, .2], [.88, .75]];
  let turn = 0;
  // The words need a calm place to be read. Powder keeps to the edges there.
  function quiet(node, after = 550, much = .88) {
    const all = [...(node.querySelector('.body') || node).children].filter((n) => n.offsetHeight && !n.matches('.rays, .crowdof'));
    if (!all.length || !P) return;
    let l = 1e9, t = 1e9, r = 0, b = 0;
    for (const n of all) { const q = n.getBoundingClientRect(); l = Math.min(l, q.left); r = Math.max(r, q.right); t = Math.min(t, q.top); b = Math.max(b, q.bottom); }
    P.look.calm = [((l + r) / 2 - box.left) / box.w, 1 - ((t + b) / 2 - box.top) / box.h, (r - l) / 2 / box.w, (b - t) / 2 / box.h];
    hushTo = much;
    hushFrom = now() + after;
  }

  // What to add to a card every time it is drawn. It may be drawn again half way
  // through, so everything timed counts from --s, the time since it came up.
  const em = (text) => Array.from(text).reduce((t, c) => t + (c < '\u0300' ? .74 : '、。！？'.includes(c) ? .55 : 1), 0); // width in letters
  function fill(node) { // a title with every line as wide as the screen
    const lines = [...node.querySelectorAll('.slam span')], room = box.w - 46, all = lines.map((n) => Math.min(room / em(n.textContent), box.h * .185)), k = Math.min(1, (box.h - 190) / (all.reduce((a, b) => a + b, 0) * 1.12));
    lines.forEach((n, i) => { n.style.fontSize = Math.floor(all[i] * k) + 'px'; });
  }
  // Whatever the phone and the language, the whole card is on the screen: its title gets smaller until it is.
  function fit(node) {
    const over = () => node.scrollHeight - node.clientHeight > 1;
    if (!over()) return;
    node.classList.add('measured'); // buttons that are still flying in would count as too low
    const all = [...node.querySelectorAll('h2, .wall > *')].map((n) => [n, parseFloat(getComputedStyle(n).fontSize)]);
    for (let z = .95; z > .64 && over(); z -= .05) for (const [n, px] of all) n.style.fontSize = Math.max(13, px * z).toFixed(1) + 'px';
    node.classList.remove('measured');
  }
  // Titles break between phrases, on an iPhone too (phrase.js).
  function keep(node) {
    if (!window.WRAP_PHRASES) return;
    for (const h of node.querySelectorAll('h2, .once')) {
      for (const n of [...h.childNodes]) if (n.nodeType === 3 && /[ぁ-ん]/.test(n.data)) n.replaceWith(...n.data.split('\n').flatMap((line, i) => [...(i ? ['\n'] : []), ...window.WRAP_PHRASES(line).flatMap((p, k) => (k ? [el('wbr'), p] : [p]))]));
      h.classList.add('kept');
    }
  }
  const dress = {
    stat: reels, people: reels,
    quiz(node, d) {
      const list = node.querySelector('.opts');
      if (!list) return;
      [...list.children].forEach((b, i) => b.style.setProperty('--i', i));
      const title = node.querySelector('h2');
      if (title && title.textContent.length > 26) title.classList.add('long');
      if (node.querySelector('.chart')) list.classList.add('mini');
      if (d.phase === 'show') node.classList.add(d.right ? 'hit' : 'miss');
      // One short word per choice: small enough not to break in the middle.
      const one = list.firstElementChild, room = one ? one.clientWidth - 26 : 140;
      for (const b of list.children) { const n = b.querySelector(':scope > span:not(.pct):not(.tag)'), w = n && !/\s/.test(n.textContent) ? em(n.textContent) : 0; if (w > 3 && w < 10 && room / w < parseFloat(getComputedStyle(n).fontSize)) n.style.fontSize = Math.max(12, Math.floor(room / w)) + 'px'; }
    },
    slam: fill,
    poll(node) { node.querySelectorAll('.opt').forEach((b, i) => b.style.setProperty('--i', i)); },
    number(node, d) {
      // The title: every line as wide as the screen.
      if (d.phase === 'title') fill(node);
      node.querySelectorAll('.cell').forEach((b, i) => { b.style.setProperty('--i', i); b.style.setProperty('--c', ['#ff3b2f', '#ff7a1a', '#ffb800', '#00b85c', '#16a7ff', '#7b4dff'][i % 6]); });
    },
    write(node, d) {
      const wall = node.querySelector('.wall');
      // Late words make the page draw the wall again: carry on, don't start over.
      if (wall && d.phase === 'show') { const at = cur.at; new MutationObserver(() => { node.style.setProperty('--s', Math.round(now() - at) + 'ms'); fit(node); }).observe(wall, { childList: true }); }
    },
    farewell(node) {
      node.querySelectorAll('.lines h2').forEach((h, i) => {
        const text = h.textContent, pics = [...h.children].filter((x) => x.localName !== 'wbr'), gaps = new Set();
        let at = 0;
        if (window.WRAP_PHRASES) for (const p of text.split('\n').flatMap((line, l) => [...(l ? ['\n'] : []), ...window.WRAP_PHRASES(line)])) { gaps.add(at); at += Array.from(p).length; }
        h.setAttribute('aria-label', text);
        h.style.setProperty('--l', i);
        for (const x of pics) x.style.setProperty('--k', text.length + 2);
        h.replaceChildren(...Array.from(text).flatMap((c, k) => (c === '\n' ? [el('br')] : [...(k && gaps.has(k) ? [el('wbr')] : []), el('span', { style: `--k:${k}`, class: 'ch', 'aria-hidden': 'true' }, c)])), ...pics);
      });
    },
    bow(node) {
      const e = node.querySelector('.emoji')?.textContent || '🙇';
      node.prepend(el('div', { class: 'crowdof', 'aria-hidden': 'true' }, Array.from({ length: 54 }, (_, i) => el('i', { style: `--x:${i % 6};--y:${Math.floor(i / 6)};--o:${Math.round(Math.hypot((i % 6) - 2.5, Math.floor(i / 6) - 3.5) * 100) / 100}` }, e))));
    },
    // The results open with a card of your own, for people to photograph: your
    // name in your building's colour, your drawing and what you want to do next
    // year. No score: nobody cares for it.
    results(node) {
      const all = [...node.querySelectorAll('.res > section')], own = all.find((x) => x.querySelector('.go.line')), me = window.WRAP_CROWD?.me;
      all.slice(all.indexOf(own) + 1).forEach((x, i) => { x.classList.add('r' + i); });
      if (!own || !(me?.b >= 0)) return;
      const lang = document.documentElement.lang === 'en' ? 'en' : 'ja', wide = (text) => Array.from(text).reduce((w, c) => w + (c < '\u0300' ? .62 : 1), 0);
      const name = me.name || content?.buildings[me.b][lang] || '', drawn = window.WRAP_DRAW?.list().find((x) => x.mine);
      const wish = content?.cards.find((c) => c.type === 'write' && c.lead), lead = wish?.lead[lang] || '';
      const wants = wish ? window.WRAP_WRITE.list(wish.id).filter((x) => x.mine).sort((a, b) => a.n - b.n).slice(0, 2).map((x) => x.text.slice(x.text.startsWith(lead) ? lead.length : 0).trim()) : []; // what few others said comes first
      own.classList.add('mycard');
      own.querySelector('h3')?.remove();
      own.querySelector('.score')?.remove();
      own.prepend(el('div', { class: 'ticket' + (drawn ? '' : ' bare'), style: `--c:${['#f02a1e', '#00914a', '#6f3dff', '#e07f00', '#4b5160'][me.b]};--n:${Math.max(3.4, wide(name)).toFixed(1)}` },
        el('i', { class: 'letter', 'aria-hidden': 'true' }, window.WRAP_SPICE?.svg(me.b) || 'PBRTH'[me.b]),
        el('b', { class: 'brand' }, 'H Village Wrap 2026'),
        el('strong', null, name),
        drawn ? el('div', { class: 'drawn' + (champion ? ' won' : '') }, window.WRAP_STROKES.svg(drawn.s, true)) : null,
        wants.length ? el('div', { class: 'wants' }, el('p', null, lead), wants.map((x) => el('span', null, x))) : null));
    },
    photos(node) {
      const img = node.querySelector('.shot img');
      if (img) { const back = img.cloneNode(); back.className = 'back'; back.alt = ''; back.setAttribute('aria-hidden', 'true'); node.prepend(back); }
    },
  };
  // A number that spins and stops one digit at a time.
  function reels(node, d) {
    const c = about(d), num = node.querySelector('.num');
    if (!c || !num || still) return;
    const text = c.value.toLocaleString('en-US');
    let k = 0;
    num.firstChild.classList.add('gone');
    num.prepend(el('span', { class: 'reels', 'aria-hidden': 'true' }, Array.from(text).map((ch) => {
      if (ch < '0' || ch > '9') return el('span', { class: 'mark' }, ch);
      const n = 12 + k * 5, strip = Array.from({ length: n + 1 }, (_, i) => (i === n ? ch : (Number(ch) + n - i) % 10));
      return el('span', { class: 'reel', style: `--k:${n};--n:${k++}` }, el('i', null, strip.map((x) => el('b', null, x))));
    })));
    node.style.setProperty('--stop', 750 + (k - 1) * 250 + 'ms');
    node.dataset.digits = k;
  }

  // One ball for each of the dots on the card: they rain down, find their places
  // and hop along with the beat. Tapping scatters them.
  let flock = null;
  function swarm(node, wait) {
    if (still) return;
    const colors = ['#ffffff', '#ff3ea5', '#ffc400', '#16c7ff', '#ff5a3c'];
    const all = [...node.querySelectorAll('.dots i')].map((n, i) => {
      const r = n.getBoundingClientRect(), x = r.left - box.left + r.width / 2, y = r.top - box.top + r.height / 2;
      return { i, hx: x, hy: y, r: r.width / 2 + .5, x: x + rnd(-60, 60), y: -rnd(20, 500), vx: 0, vy: 0, at: wait / 1000 + (i % 15) * .018 + Math.floor(i / 15) * .05, c: pick(colors) };
    });
    const mine = flock = { all };
    const t0 = now();
    behind.add((dt, g) => {
      if (flock !== mine) return false;
      const t = (now() - t0) / 1000;
      for (const b of all) {
        if (t < b.at) continue;
        b.vx += ((b.hx - b.x) * 130 - b.vx * 9) * dt; b.vy += ((b.hy - b.y) * 130 - b.vy * 9) * dt; b.x += b.vx * dt; b.y += b.vy * dt;
        g.fillStyle = b.c; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill();
      }
    });
  }
  // What happens once, when a card comes up or turns to its answer.
  const HIT = 1000; // two beats of not knowing, then the answer
  const scenes = {
    start() {
      energy = .8;
      if (P) Object.assign(P.look, { fade: 1.6 });
      boom(.5, .5, { power: 1.7, shake: 12, light: .85, lines: true, bits: 90 });
      sound('drop');
      // Then the four buildings, one after another.
      [[.2, .2], [.82, .3], [.18, .78], [.84, .82]].forEach(([x, y], k) => later(500 + k * 500, () => { burst(x, y, { power: .9, kinds: [k] }); sound('stop', k); }));
    },
    stat(d, s) {
      energy = .2;
      const digits = Number(d.node.dataset.digits) || 4, end = 750 + (digits - 1) * 250;
      if (s < 300) storm(1722, end + 200);
      sound('spin', end / 1000);
      for (let i = 0; i < digits; i++) later(750 + i * 250 - s, () => { sound('stop', i); buzz(15); });
      later(end - s, () => { boom(.5, .42, { power: .8, shake: 6 }); sound('hit'); });
    },
    people(d, s) {
      energy = .2;
      const digits = Number(d.node.dataset.digits) || 3, end = 750 + (digits - 1) * 250;
      sound('spin', end / 1000);
      for (let i = 0; i < digits; i++) later(750 + i * 250 - s, () => { sound('stop', i); buzz(15); });
      later(end - s, () => { boom(.5, .3, { power: .7, shake: 5 }); sound('hit'); });
      requestAnimationFrame(() => swarm(d.node, end + 200 - s));
    },
    ask(d, s) { // any question
      energy = .15;
      later(100, () => sound('pops', d.node.querySelectorAll('.opt').length || 4));
      for (let k = 3; k > 0; k--) later(d.left - k * 1000, () => heart(k));
    },
    quizshow(d, s) {
      energy = .15;
      sound('roll', HIT / 1000);
      later(HIT - s, () => {
        const text = d.node.querySelector('.verdict')?.textContent || '';
        const good = stage.querySelector('.opt.yes'), at = good ? where(good) : { x: .5, y: .4 };
        if (d.right) {
          cut(text, 'win', 1000);
          boom(.5, .42, { power: 1.2, shake: 8, light: .4, bits: 60 });
          sound('win');
          buzz([60, 40, 140]);
        } else {
          sound('lose');
          buzz(120);
        }
        later(700, () => ring(at.x, at.y, { color: '#ffe100', size: .35, width: 16, on: front }));
        const c = about(d);
        if (c?.big) later(300, () => rain(c.choices[c.answer].ja, 9));
      });
    },
    reveal(d, s) { // the words and drawings of everyone
      energy = .15;
      later(150 - s, () => sound('pops', 8));
    },
    // Everyone lights up on the map, one after another, and each one is heard.
    japan(d, s) {
      energy = .15;
      later(40 - s, () => {
        const dots = [...d.node.querySelectorAll('.map .dot, .map-places i')].sort(() => Math.random() - .5), n = Math.min(26, dots.length);
        for (let i = 0; i < n; i++) later(120 + Math.sqrt(i / n) * 1450 - s, () => {
          const at = where(dots[i]), c = dots[i].lastElementChild?.getAttribute('fill') || dots[i].style.background;
          pinch(at.x, at.y, SPICE_OF[c] ?? -1, .8);
          if (i % 2 === 0) sound('stop', (i / 2) % 12);
        });
      });
      later(1750 - s, () => { const me = d.node.querySelector('.map .me'), at = me ? where(me) : { x: .5, y: .5 }; ring(at.x, at.y, { size: .4, width: 12 }); sound('hit'); });
    },
    // Line by line, and the last one hits.
    title(d, s) {
      energy = 0;
      sound('whoosh');
      const lines = [...d.node.querySelectorAll('.slam span')], n = lines.length;
      lines.forEach((line, i) => later(430 + i * 260 - s, () => {
        const at = where(line), last = i === n - 1;
        if (last) boom(.5, at.y, { power: 1.8, shake: 14, light: .8, lines: true, bits: 90 }); else { quake(4 + i, 180); pinch(.5, at.y, i % 4, 2.4); }
        sound('slam', i, last);
      }));
    },
    number(d, s) {
      energy = .15;
      sound('roll', HIT / 1000);
      later(HIT - s, () => { const n = stage.querySelector('.bigpick') || d.node, at = where(n); boom(at.x, at.y, { power: 1, shake: 6, bits: 36 }); sound('hit'); });
    },
    photos() { energy = .1; flash('#fff', .5, 260); sound('shutter'); },
    farewell(d, s) {
      energy = 0;
      const pic = d.node.querySelector('.left-behind img'), strip = pic?.closest('.strip');
      if (strip) requestAnimationFrame(() => { if (pic.isConnected) back = behindWords(pic, s); });
      if (pic && !still) arrival(pic, strip ? s - LATE : s);
      if (P) Object.assign(P.look, { wind: [0, 26], fade: .6, curl: 8 });
      sound('calm');
      scene = { beat(n) { if (n % 2) P?.throw(rnd(.02, .98), rnd(.98, 1.04), rnd(.008, .018), pick([0, 3, 3, 2]), rnd(1, 1.6), rnd(-.06, .06), rnd(-.3, -.12), 1); embers(2); } };
      embers(16);
    },
    // Every message that is taken back is heard, higher and higher. Then not a
    // sound, until people write back. The music is there again with the last of them.
    unsent(d, s) {
      energy = .1;
      const all = [...d.node.querySelectorAll('.unsent [data-at]')], last = all.filter((n) => n.className === 'gone').length - 1;
      all.forEach((n, i) => later(n.dataset.at - s, () => {
        if (i <= last) { sound('stop', i * 11 / last); if (i === last && all[i + 1]) sound('silence', all.at(-1).dataset.at - n.dataset.at); return; }
        quake(4, 180);
        sound('hit');
        buzz(20);
      }));
    },
    bow() {
      energy = .3;
      boom(.5, .5, { power: 1.2, shake: 8, light: .35, bits: 50 });
      sound('hit');
    },
    // The bars shoot up one after another, then the hour slams in.
    chart(d, s) {
      energy = .2;
      const bars = [...d.node.querySelectorAll('.chart i')], n = bars.length, top = bars.findIndex((b) => b.classList.contains('hi'));
      for (let i = 0; i < n; i += 2) later(350 + i * 48 - s, () => sound('stop', (i / 2) % 8));
      later(1600 - s, () => {
        const at = bars[top] ? where(bars[top]) : { x: .8, y: .5, r: { top: box.h / 2 } };
        boom(at.x, (at.r.top - box.top) / box.h, { power: .7, shake: 6 });
        sound('hit');
      });
    },
    champ(d, s) {
      energy = .5;
      later(350 - s, () => {
        if (d.node.querySelector('.none')) { quake(8); sound('lose'); return; } // nobody won
        cut(d.node.querySelector('.me .kicker')?.textContent, 'win', 1000, 8.4); // only on the winner's own phone
        boom(.3, .22, { power: 1.2, shake: 8, light: .5, bits: 90 });
        sound('win');
      });
    },
    // Straight from the show: everything goes, the music too, and one word says
    // that it is over. Only then come the results.
    results(d, s) {
      energy = .3;
      if (now() - held < 400) return;
      if (s > -200) { boom(.5, .2, { power: .9, bits: 70 }); sound('win'); return; }
      energy = 0;
      const word = ending(d);
      app.classList.add('over');
      app.append(el('div', { id: 'theend', role: 'status' }, el('b', { style: `--n:${em(word).toFixed(2)}` }, word)));
      later(OVER - 3050, () => { quake(6, 300); sound('end'); buzz(60); });
      later(-s, () => { clear(); energy = .3; });
    },
    finale() { energy = 0; later(700, () => { running = false; }); }, // once it is black behind the video
  };
  // Glowing specks drifting up, for the quiet part.
  function embers(n) {
    if (still) return;
    for (let i = 0; i < n; i++) {
      let x = rnd(0, box.w), y = rnd(box.h * .3, box.h * 1.05), t = 0; const v = rnd(18, 60), r = rnd(1, 3.2), end = rnd(3, 6.5), w = rnd(0, 6), c = pick(['#ffd27a', '#fff1cf', '#ff8f6b']);
      behind.add((dt, g) => { t += dt; if (t > end) return false; y -= v * dt; x += Math.sin(t * 1.4 + w) * 12 * dt; g.globalAlpha = Math.sin((t / end) * 3.14) * .9; g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha *= .25; g.beginPath(); g.arc(x, y, r * 3.4, 0, 7); g.fill(); });
    }
  }
  // The last three seconds of a question.
  function heart(k) {
    sound('tick', k);
    buzz(20);
    app.animate([{ boxShadow: 'inset 0 0 0 8px rgba(255, 225, 0, .85)' }, { boxShadow: 'inset 0 0 0 0 rgba(255, 225, 0, 0)' }], { duration: 420, easing: 'ease-out', pseudoElement: '::after' });
  }

  const ASKS = new Set(['quiz', 'poll', 'map', 'write', 'number', 'draw']);
  const OVER = 3500; // ms that the end stands there
  const clear = () => { document.getElementById('theend')?.remove(); app.classList.remove('over'); };
  const ending = (d) => { const x = about(d)?.end; return x && (document.documentElement.lang === 'en' ? x.en : x.ja); };
  function onCard(d) {
    const { node } = d;
    const name = Object.keys(THEMES).find((k) => node.classList.contains(k)) || 'black';
    const key = `${d.type} ${d.id || ''} ${d.mode === 'wait'}`;
    const fresh = !cur || cur.key !== key || d.how === 'fwd' || d.how === 'back';
    const turned = !fresh && cur.phase !== d.phase;
    if (d.t !== null) zero = now() - d.t;
    // Only as the show ends: whoever comes back later, maybe right before midnight, has the results at once.
    const over = fresh && d.type === 'results' && Math.abs(Date.now() - cur?.ends) < 8000 && now() - held > 400 && ending(d) ? OVER : 0;
    if (fresh || turned) cur = { key, phase: d.phase, ends: d.mode === 'live' ? Date.now() + d.left : 0, at: now() - (d.since || 0) + over };
    const s = now() - cur.at;
    cur.node = node;
    node.classList.remove('calm');
    node.classList.add('fx', 'p-' + d.phase);
    node.style.setProperty('--s', Math.round(s) + 'ms');
    node.style.setProperty('--b', loop(4000));
    keep(node);
    dress[d.type]?.(node, d);
    // The video fills the phone when it is nearly the same shape.
    if (d.type === 'finale') { const v = node.querySelector('video'), full = () => { const r = v.videoWidth / v.videoHeight / (v.clientWidth / v.clientHeight); v.style.objectFit = r > .74 && r < 1.35 ? 'cover' : ''; }; if (v) { full(); v.addEventListener('loadedmetadata', full); } }
    queueMicrotask(() => { // after the page has set its own
      if (!['cover', 'draw', 'results', 'photos', 'finale'].includes(d.type)) fit(node);
      const bg = THEMES[name][0];
      app.style.backgroundColor = bg;
      document.querySelector('meta[name=theme-color]').content = bg;
    });
    if (!fresh && !turned) { if (theme !== name) paint(name, .5, .5, 0); return; }

    for (const x of timers) clearTimeout(x);
    timers = [];
    back?.remove();
    back = null;
    clear();
    scene = flock = null;
    running = true;
    hushTo = 0;
    if (P) Object.assign(P.look, CALM);
    if (fresh) {
      const [x, y] = ORIGINS[turn++ % ORIGINS.length];
      if (theme !== name || !cur) paint(name, x, y, s > 1500 ? 0 : 420);
      app.dataset.card = d.type;
      if (d.mode !== 'wait' && d.phase !== 'title' && !['start', 'slam', 'stat', 'people', 'bow', 'chart', 'finale', 'photos', 'farewell', 'results'].includes(d.type) && s < 1200) { burst(x, y, { power: .5, n: 8, amount: .9 }); sound('whoosh'); }
      if (d.type === 'farewell') burst(x, y, { power: .4, n: 6 });
      if (['stat', 'people', 'chart'].includes(d.type)) { burst(x, y, { power: .5, n: 8, amount: .9 }); sound('whoosh'); }
    }
    pit.on = d.type === 'cover';
    if (d.type !== 'photos' && d.type !== 'finale') quiet(node, d.type === 'start' ? 5000 : 650, d.type === 'cover' ? .5 : .88);
    const key2 = d.phase === 'title' || d.type === 'slam' ? 'title' : d.phase === 'show' ? { quiz: 'quizshow', map: 'japan', poll: 'reveal', write: 'reveal', draw: 'reveal' }[d.type] || d.type : ASKS.has(d.type) ? 'ask' : d.type;
    if (s < 1800 || ['farewell', 'finale'].includes(d.type) || key2 === 'ask') scenes[key2]?.(d, s);
    else energy = .15;
    window.WRAP_SOUND?.scene?.({ type: d.type, id: d.id, phase: d.phase, mode: d.mode, left: d.left, since: s, right: d.right, zero, held: now() - held < 400 });
  }
  // The show is over, the music stops: hold on!
  let held = -1e9;
  document.addEventListener('wrap:hold', () => {
    const node = document.getElementById('hold');
    held = now();
    if (!node) return;
    fill(node);
    sound('hold');
    [...node.querySelectorAll('.slam span')].forEach((n, i, all) => setTimeout(() => { const last = i === all.length - 1; flash('#fff', last ? .9 : .5, 200); node.animate(still ? [] : [{ transform: `translate(${last ? 14 : 8}px, -6px)` }, { transform: `translate(-${last ? 11 : 6}px, 7px)` }, { transform: 'none' }], { duration: 260 }); ring(.5, .5, { size: 1.2, width: 36, on: front }); if (last) chips(50, .5, .55, { power: 1.1, up: 0 }); buzz(last ? [60, 40, 90] : 40); sound('slam', i * 3, last); }, 420 + i * 260));
  });
  // Two people who did not know it a second ago.
  document.addEventListener('wrap:match', () => {
    const b = window.WRAP_PAIR?.box, r = b?.isConnected ? where(b).r : null, y = r ? clamp((r.top + 60 - box.top) / box.h, .15, .8) : .3;
    boom(.5, y, { power: 1.2, shake: 6, light: .3, bits: 70 });
    sound('win');
  });
  // What the others chose, one after another; and the map becoming the world.
  document.addEventListener('wrap:peers', ({ detail: { n } }) => { for (let i = 0; i < Math.min(n, 9); i++) setTimeout(() => sound('stop', i), 130 + i * 95); });
  document.addEventListener('wrap:world', ({ detail: { to, all } }) => { sound('whoosh'); if (all && to) boom(.5, .45, { power: .8, shake: 4, bits: 30 }); else burst(.5, .5, { power: .5, n: 8, amount: .9 }); });
  // The winner has said something.
  document.addEventListener('wrap:says', ({ detail: { node } }) => { const at = where(node); boom(at.x, at.y, { power: 1, shake: 6, light: .3, bits: 50 }); sound('hit'); buzz([40, 30, 70]); });
  const safely = (fn) => (ev) => { try { fn(ev.detail || {}, ev); } catch (e) { console.error(e); } };
  document.addEventListener('wrap:card', safely(onCard));

  document.addEventListener('wrap:answer', safely(({ node }) => {
    if (!node) return;
    const at = where(node), own = window.WRAP_CROWD?.me?.b, i = node.closest('.map') ? (own < 4 ? own : -1) : [...node.parentNode.children].indexOf(node) % 4;
    pinch(at.x, at.y, i, 1.8);
    ring(at.x, at.y, { size: .28, ms: 420, width: 14, on: front });
    buzz([15, 25, 45]);
    sound('lock');
  }));

  // ---------- ten, nine, eight ----------
  document.addEventListener('wrap:ten', safely(({ n }) => {
    const x = n % 2 ? .3 : .7, [bg, ...dust] = TEN[n === 1 ? 0 : (n + 1) % 5];
    flood(bg, x, .5, 260);
    if (P) P.look.dust = dust.flatMap(rgb);
    hushTo = 0;
    theme = 'ten';
    pit.jump(1.1);
    burst(.5, .5, { power: .6 + (10 - n) * .11 });
    ring(.5, .5, { size: 1, width: 24 });
    if (n <= 3) { rush(300, { open: .34 }); flash('#fff', .5, 160); }
    quake(3 + (10 - n) * .8, 300);
    buzz(n <= 3 ? [50, 40, 80] : 35);
    sound('count', n);
  }));

  document.addEventListener('wrap:sheep', safely(({ n, of }) => {
    if (!n) return;
    const last = n === of;
    if (last) { chips(50, .5, .55, { power: 1 }); quake(6, 300); sound('hit'); } else sound('stop', n % 8);
  }));

  // ---------- midnight ----------
  let year = false;
  document.addEventListener('wrap:newyear', safely(({ late }) => {
    year = true;
    paint('black', .5, .5, late > 3000 ? 0 : 500);
    hushTo = 0;
    energy = 1;
    sound('newyear');
    if (P) Object.assign(P.look, { fade: .7, drag: 1.2, curl: 16 });
    boom(.5, .45, { power: 2.2, shake: 14, light: 1, lines: true, bits: 140 });
    // A minute of fireworks, then fewer, for whoever leaves the greeting open.
    const from = now();
    const shoot = () => { const t = now() - from; if (!year || t > 240000) return; if (!document.hidden) firework(rnd(.12, .88), rnd(.1, .42), Math.random() < .5 ? SPICE : [pick(SPICE), '#fff'], rnd(.8, 1.4)); setTimeout(shoot, rnd(300, 900) * (t > 60000 ? 4 : 1)); };
    setTimeout(shoot, 700);
  }));
  const card = document.getElementById('newyear');
  if (card) new MutationObserver(() => {
    const hi = card.classList.contains('hi');
    app.classList.toggle('ny', hi);
    if (!hi && year) { year = false; energy = .3; sound('after'); if (cur?.node) { const name = Object.keys(THEMES).find((k) => cur.node.classList.contains(k)) || 'black'; paint(name, .5, .2); quiet(cur.node, 0); } }
  }).observe(card, { attributes: true, attributeFilter: ['class'] });

  // ---------- stamps ----------
  // Moved to a layer of their own: the page stops at 40 at once, which cut off
  // anyone tapping fast. Each one flies inside the screen and ends in a puff.
  const air = el('div', { id: 'air' });
  document.getElementById('sky').append(air);
  // When the air is full, other people's are only heard: nobody's stamp stops half way.
  const MANY = 110, ROOM = 26;
  let shot = 0, newest = null;
  addEventListener('wrap:stamp', safely(({ node, color, mine }) => {
    heat += mine ? 1.2 : 1;
    sound('shout', mine);
    if (!mine && air.childElementCount >= ROOM) { node.remove(); if (!still) fan(SPICE_OF[color] ?? -1, false); return; }
    while (air.childElementCount >= MANY) air.firstChild.remove();
    if (mine) { newest?.classList.remove('own'); newest = node; node.classList.add('own'); } // only your newest one goes over the words
    air.append(node);
    if (still) return;
    const w = node.offsetWidth || 80, h = node.offsetHeight || 80, kind = SPICE_OF[color] ?? -1;
    const from = fan(kind, mine);
    const x = clamp(from - w / 2 + rnd(-8, 8), 6, Math.max(8, box.w - w - 6)), top = rnd(.12, .62) * box.h, drift = clamp(rnd(-40, 40), 6 - x, box.w - w - 6 - x), r = rnd(-16, 16), big = mine ? 1.18 : .82, ms = rnd(1500, 2100);
    node.style.left = '0';
    node.style.animation = 'none';
    const at = (y, k, rot, dx = 0) => `translate(${(x + dx).toFixed(1)}px, ${(-y).toFixed(1)}px) rotate(${rot.toFixed(1)}deg) scale(${k})`;
    const rise = box.h - top;
    node.animate([
      { transform: at(-h, .3, 0), easing: 'cubic-bezier(.1, .8, .3, 1)' },
      { transform: at(rise * .34, 1.3 * big, r), offset: .16, easing: 'cubic-bezier(.3, 0, .6, 1)' },
      { transform: at(rise * .4, .96 * big, -r * .6, drift * .2), offset: .3, easing: 'linear' },
      { transform: at(rise * .94, big, r * .8, drift * .9), offset: .9, easing: 'ease-in' },
      { transform: at(rise, 1.7 * big, r, drift), opacity: 1, offset: .98 },
      { transform: at(rise, 2, r, drift), opacity: 0 },
    ], { duration: ms, fill: 'both' });
    const cx = (x + w / 2) / box.w;
    pinch(cx, .97, kind, mine ? 1.1 : .6);
    setTimeout(() => { if (!node.isConnected && year) return; if (mine) pinch((x + drift + w / 2) / box.w, (top + h / 2 - h) / box.h, kind, 1); if (year && (mine || now() - shot > 260)) { shot = now(); firework((x + drift + w / 2) / box.w, clamp(top / box.h * .7, .08, .5), kind < 0 ? SPICE : [SPICE[kind], '#fff'], mine ? 1.3 : .8); } }, ms * .97);
    if (mine) { buzz(12); sound('stamp'); }
  }));

  // The photo beside the mark of the last line (/admin) comes like a stamp too:
  // the crowd throws it, it pops up and lands in its place. Then more of it fly by.
  const LANDS = 5000; // ms into the card, as in look.css
  // A WebP is a strip: three photos (3:4) for behind the words, one after the
  // other, and then the cut-out (1:1), all of the same height.
  const LATE = 1950; // the words take that much longer then
  function behindWords(pic, s) {
    const W = box.w, H = box.h, img = (k, w, x, y) => el('i', { style: `--at:${[0, 3000, 4700][k]}ms` }, el('b', { style: `left:${x}px;top:${y}px;width:${w}px;height:${w / .75}px;background-image:url("${pic.src}");background-position:${k * 30}% 0` }));
    const cover = (k) => { const w = Math.max(W, H * .75); return img(k, w, (W - w) * .45, (H - w / .75) / 2); };
    // The tub stands where the cut-out lands, so that it comes out of the water.
    const r = pic.getBoundingClientRect(), x = r.left - box.left + pic.offsetWidth / 2, y = r.top - box.top + pic.offsetHeight * .97;
    const w = Math.max(pic.offsetWidth * 3, (x / .56), (W - x) / .44, (H - y) / .46 * .75);
    const n = el('div', { class: 'scenes', style: `--s:${Math.round(s)}ms` }, ...(still ? [] : [cover(0), cover(1)]), img(2, w, x - w * .56, y - w / .75 * .54));
    air.before(n);
    return n;
  }
  function arrival(pic, s) {
    const copy = (px) => el('div', { class: pic.parentNode.className.replace('left-behind', 'fly thrown'), style: `--s:${Math.round(px)}px` }, el('img', { src: pic.src, alt: '' }));
    later(LANDS - 1150 - s, () => {
      const r = pic.getBoundingClientRect(), n = copy(pic.offsetWidth), size = pic.offsetWidth, from = fan(-1, false);
      const x = r.left + r.width / 2 - box.left, y = box.h - (r.top + r.height / 2 - box.top); // y: up from the bottom
      const at = (k, up, scale, turn) => `translate(${(from + (x - from) * k - size / 2).toFixed(1)}px, ${(size / 2 - up).toFixed(1)}px) rotate(${turn}deg) scale(${scale})`;
      n.style.left = '0';
      n.style.animation = 'none';
      air.append(n);
      sound('shout', true);
      n.animate([
        { transform: at(0, -size / 2, .3, 0), easing: 'cubic-bezier(.1, .8, .3, 1)' },
        { transform: at(.45, y + box.h * .17, 1.15, 16), offset: .4, easing: 'cubic-bezier(.3, 0, .6, 1)' },
        { transform: at(.75, y + box.h * .15, .9, -10), offset: .66, easing: 'cubic-bezier(.6, 0, .9, .5)' },
        { transform: at(1, y, 1.3, 3) },
      ], { duration: 1150, fill: 'both' });
      setTimeout(() => { n.remove(); if (!pic.isConnected) return; pinch(x / box.w, 1 - y / box.h, -1, 1.5); sound('stamp'); quake(4, 180); buzz(20); }, 1150);
    });
    for (let i = 1; i <= 12; i++) later(LANDS + i * 250 - s, () => { const n = copy(rnd(92, 138)); dispatchEvent(new CustomEvent('wrap:stamp', { detail: { node: n, color: null, mine: false } })); setTimeout(() => n.remove(), 2600); });
  }

  // ---------- the audience ----------
  // Every stamp comes from someone in the crowd, holding a light in their
  // building's colour. The more people stamp, the more of them there are, the
  // higher they stand and the louder it gets. They stay behind the words.
  let heat = 0, level = 0, told = 0, toldAt = 0, peaked = 0;
  const fans = [], ROWS = [[8, 0, 1], [9, .3, .88], [11, .56, .76]]; // people across, how far up, size
  const HAIR = 5;
  const dark = () => (theme === 'yellow' ? ['#c25a00', '#cf6a08', '#da7a14'] : ['#0d0a12', '#1b1524', '#2a2137']);
  function fan(kind, mine) {
    const free = [];
    for (let r = 0; r < 3 && !free.length; r++) for (let i = 0; i < ROWS[r][0]; i++) if (!fans.some((f) => f.r === r && f.i === i)) free.push([r, i]);
    if (!free.length) { // full house: someone who is already there goes again
      const f = pick(fans.filter((x) => x.kind === kind)) || pick(fans);
      f.t = 0; f.hv = 420; if (kind >= 0) f.kind = kind;
      return f.x;
    }
    const middle = (a) => Math.abs((a[1] + .5) / ROWS[a[0]][0] - .5), [r, i] = mine ? free.sort((a, b) => middle(a) - middle(b))[0] : pick(free);
    const f = { r, i, kind, mine, x: ((i + .5 + rnd(-.22, .22) + (r === 1 ? .1 : 0)) / ROWS[r][0]) * box.w, t: 0, life: rnd(2.2, 3.4), up: 0, v: 0, h: 0, hv: 0, look: Math.floor(rnd(0, HAIR)), w: rnd(-.3, .3), tall: rnd(.92, 1.08) };
    fans.push(f);
    fans.sort((a, b) => b.r - a.r);
    return f.x;
  }
  // Seen from behind: head, shoulders, back. 100 units tall up to the top of the head.
  const person = (color, look, size, edge) => sprite(`fan ${color} ${look} ${edge}`, size, (g, s) => {
    const k = s / 160; g.scale(k, k); g.translate(80, 160);
    const draw = () => {
      g.beginPath(); g.moveTo(-34, 6); g.bezierCurveTo(-36, -40, -40, -58, -14, -64); g.lineTo(-9, -76); g.lineTo(9, -76); g.lineTo(14, -64); g.bezierCurveTo(40, -58, 36, -40, 34, 6); g.closePath(); g.moveTo(22, -88);
      g.arc(0, -90, look === 3 ? 25 : 21, 0, 7);
      if (look === 1) { g.moveTo(10, -116); g.arc(0, -117, 10, 0, 7); }
      if (look === 4) { g.moveTo(-20, -88); g.lineTo(-25, -52); g.lineTo(25, -52); g.lineTo(20, -88); }
    };
    if (edge) { g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = '#fff'; draw(); g.stroke(); }
    g.fillStyle = color; draw(); g.fill();
    if (look === 2) { g.fillStyle = '#fff'; g.fillRect(-21, -97, 42, 7); g.beginPath(); g.moveTo(0, -94); g.lineTo(15, -78); g.lineTo(7, -74); g.lineTo(0, -88); g.lineTo(-7, -74); g.lineTo(-15, -78); g.fill(); }
  });
  const LIGHT = [...SPICE, '#e9ecf5'];
  const stick = (kind) => sprite('stick' + kind, 120, (g, s) => {
    const c = LIGHT[kind < 0 ? 4 : kind], glow = g.createRadialGradient(0, 0, 0, 0, 0, 50);
    g.translate(s / 2, s / 2);
    g.save(); g.scale(.62, 1.12); glow.addColorStop(0, c); glow.addColorStop(.35, c + '88'); glow.addColorStop(1, c + '00'); g.fillStyle = glow; g.fillRect(-60, -60, 120, 120); g.restore();
    g.lineCap = 'round'; g.strokeStyle = c; g.lineWidth = 15; g.beginPath(); g.moveTo(0, 22); g.lineTo(0, -26); g.stroke();
    g.strokeStyle = '#fff'; g.lineWidth = 7; g.stroke();
  });
  let ground = 0, groundAt = 0;
  function audience(dt, g) {
    heat *= Math.exp(-dt / 1.35);
    const goal = Math.min(1, Math.log2(1 + heat) / Math.log2(27));
    level += (goal - level) * Math.min(1, dt / (goal > level ? .09 : .5));
    if (heat < .05 && level < .015) level = 0;
    const t = now();
    if (t - toldAt > 90 && (level !== told)) { toldAt = t; told = level; try { window.WRAP_SOUND?.crowd?.(level); } catch { /* silent */ } }
    if (still) return;
    if (level > .84 && t - peaked > 3200 && app.dataset.card !== 'farewell') { // the whole place goes up
      peaked = t;
      const on = app.classList.contains('asking') ? behind : front;
      chips(36, -.02, .82, { power: 1.3, on }); chips(36, 1.02, .82, { power: 1.3, on });
      buzz([30, 30, 60]);
    }
    if (!fans.length) return;
    if (t - groundAt > 500) { groundAt = t; ground = dockTop(); }
    // Beams of light over their heads.
    if (level > .5) {
      const a = Math.min(1, (level - .5) * 2.6) * .2;
      for (let i = 0; i < 4; i++) {
        const X = box.w * (i + .5) / 4, q = Math.sin(t / 900 + i * 1.9) * .5, L = box.h * .95, tx = X + Math.sin(q) * L, ty = ground - Math.cos(q) * L, beam = g.createLinearGradient(X, ground, tx, ty);
        beam.addColorStop(0, '#fff'); beam.addColorStop(1, 'rgba(255,255,255,0)');
        g.globalAlpha = a; g.fillStyle = beam; g.beginPath(); g.moveTo(X - 7, ground); g.lineTo(X + 7, ground); g.lineTo(tx + 62, ty); g.lineTo(tx - 62, ty); g.fill();
      }
    }
    const tones = dark(), asking = app.classList.contains('asking'), S = clamp(box.h * .2, 104, 150) * (app.dataset.card === 'farewell' ? .55 : asking ? .8 : .92 + level * .28), sway = ((t - zero) / 1000) * 3.1416;
    let k = 0;
    for (const f of fans) {
      f.t += dt;
      const goal = f.t < f.life ? 1 : 0;
      f.v += ((goal - f.up) * 300 - f.v * 19) * dt; f.up += f.v * dt;
      f.hv -= 2300 * dt; f.h += f.hv * dt; if (f.h < 0) { f.h = 0; f.hv = 0; }
      if (!goal && f.up < .03) continue;
      fans[k++] = f;
      const [, high, size] = ROWS[f.r], s = S * size * f.tall * (f.mine ? 1.08 : 1), y = ground + 4 - high * S * .62 * Math.min(1, .55 + level) + (1 - f.up) * s * 1.35 - f.h, u = s / 160, swing = Math.sin(sway + f.x * .004) * .36 + f.w * .4;
      const color = f.mine && f.kind >= 0 ? DEEP[f.kind] : tones[f.r];
      const hx = f.x + swing * 44 * u, hy = y - 150 * u, sx = f.x + 24 * u, ox = f.x - 27 * u + swing * 20 * u, oy = y - (112 + 26 * Math.sin(sway * 2 + f.i)) * u;
      g.globalAlpha = 1; g.lineCap = 'round'; g.lineJoin = 'round';
      const arms = () => { g.beginPath(); g.moveTo(sx, y - 54 * u); g.quadraticCurveTo(f.x + 48 * u, y - 96 * u, hx + 20 * u, hy); g.moveTo(f.x - 24 * u, y - 54 * u); g.quadraticCurveTo(f.x - 52 * u, y - 84 * u, ox, oy); g.stroke(); };
      if (f.mine) { g.strokeStyle = '#fff'; g.lineWidth = 23 * u; arms(); }
      const p = person(color, f.look, 160, f.mine ? 1 : 0);
      g.drawImage(p, f.x - s / 2, y - s, s, s);
      if (y < box.h) { g.fillStyle = color; g.fillRect(f.x - 34 * u, y - 3, 68 * u, box.h - y + 3); if (f.mine) { g.fillStyle = '#fff'; g.fillRect(f.x - 38.5 * u, y - 3, 4.5 * u, box.h - y + 3); g.fillRect(f.x + 34 * u, y - 3, 4.5 * u, box.h - y + 3); } } // legs, when they jump
      g.strokeStyle = color; g.lineWidth = 14 * u; arms();
      g.save(); g.translate(hx + 20 * u, hy); g.rotate(swing * 1.5 + .12); const l = 128 * u; g.drawImage(stick(f.kind), -l / 2, -l * .78, l, l); g.restore();
    }
    fans.length = k;
  }
  // They jump on the beat, and the powder goes up with them.
  function wave(n) {
    if (!fans.length) return;
    for (const f of fans) if (f.t < f.life && f.h === 0) f.hv = 170 + level * 330 + rnd(0, 60);
    if (level > .5) for (let i = 0; i < level * 3; i++) { const f = pick(fans); P?.throw(f.x / box.w, ground / box.h, rnd(.03, .06), f.kind < 0 ? n % 4 : f.kind, .8 + level, rnd(-.3, .3), -(.7 + level * 2.2) * rnd(.7, 1.2), 2.6); }
  }

  // ---------- live, and how many are watching ----------
  const count = document.getElementById('watching');
  const digits = el('span', { class: 'roll' }), word = el('span');
  const tag = el('div', { id: 'onair', 'aria-hidden': 'true', hidden: true }, el('b', null, el('i'), 'LIVE'), el('span', { class: 'n' }, digits, word));
  count?.after(tag);
  let people = -1;
  function drawCount() {
    const n = Number(count.textContent.replace(/\D/g, '')) || 0;
    tag.hidden = count.hidden || !n;
    word.textContent = document.documentElement.lang === 'en' ? ' watching' : '人が視聴中';
    if (n === people) return;
    const text = n.toLocaleString('en-US'), old = [...digits.children];
    if (old.length !== text.length) digits.replaceChildren(...Array.from(text).map((c) => el('span', { style: `--v:${Number(c) || 0}` }, c === ',' ? ',' : Array.from('0123456789', (x) => el('b', null, x)))));
    else Array.from(text).forEach((c, i) => { if (c !== ',') old[i].style.setProperty('--v', c); });
    if (people >= 0 && n > people && !still) { tag.animate([{ transform: 'scale(1.22)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2, 1.6, .35, 1)' }); if (pit.on) sound('join'); }
    people = n;
  }
  if (count) { new MutationObserver(drawCount).observe(count, { childList: true, characterData: true, subtree: true, attributes: true }); drawCount(); }

  // ---------- waiting: everyone is a ball ----------
  // Whoever comes in drops from above in their building's colour. Tap to make
  // them all jump.
  const pit = (() => {
    const balls = new Map();
    const live = window.WRAP_LIVE;
    let floor = 0, unit = 1, W = 0, dirty = true, looked = 0, bottom = 0, calm = 0, checked = 0;
    const LETTER = ['P', 'B', 'R', 'T', 'H'], FILL = [...SPICE, '#8a8f98'];
    function put(p, b, name) {
      const old = balls.get(p);
      if (old) { if (old.name !== name || old.b !== b) { Object.assign(old, { b, name, pic: null }); dirty = true; } return; }
      balls.set(p, { p, b, name, x: rnd(40, Math.max(60, box.w - 40)), y: -rnd(40, 400), lo: 0, hi: W || box.w, fl: floor || box.h, vx: rnd(-60, 60), vy: 0, a: rnd(-.3, .3), w: 0, r: 20, pic: null });
      dirty = true;
      if (api.on && !document.hidden) setTimeout(() => sound('drop1'), 450);
    }
    live?.on('crowd', ({ all, add, del }) => { if (all) { const here = new Set(add.map((x) => x[0])); for (const p of balls.keys()) if (!here.has(p)) balls.delete(p); } for (const p of del) balls.delete(p); for (const [p, b, name] of add) put(p, b, name); dirty = true; });
    // At the entrance everyone stands on the pillar of their own building.
    let cols = null, seen = '', turn = 0;
    function look() {
      if (now() - looked < (cols ? 90 : 400)) return;
      looked = now(); bottom = dockTop() - 4;
      const row = app.classList.contains('gated') && app.dataset.mode === 'wait' ? document.querySelector('#gate .blds') : null;
      cols = row ? [...row.children].slice(0, 4).map((n) => { const r = n.getBoundingClientRect(); return { lo: r.left - box.left, hi: r.right - box.left, top: r.top - box.top }; }) : null;
      const s = cols ? cols.map((c) => Math.round(c.top)).join() : '';
      if (s !== seen) { seen = s; dirty = true; calm = 0; }
    }
    function stand() {
      const picked = app.classList.contains('picking'), low = (document.querySelector(picked ? '#left' : '#gate h2')?.getBoundingClientRect().bottom || box.top) - box.top;
      const all = [...balls.values()].reverse().sort((a, b) => !!b.name - !!a.name); // the newest first, those with a name before the rest
      for (const b of all) if (!cols[b.b]) b.off = true;
      cols.forEach((c, i) => {
        const line = all.filter((b) => b.b === i), wide = c.hi - c.lo, two = line.length > 2, r = two ? wide / 4 - .5 : Math.min(picked ? 23 : 33, wide / 2 - 8);
        const room = Math.max(two ? 2 : 1, Math.floor((c.top - low) / (r * 1.9)) * (two ? 2 : 1)), from = line.length > room ? turn % line.length : 0;
        line.forEach((b, k) => {
          const away = b.off || b.lo !== c.lo;
          b.off = (k - from + line.length) % line.length >= room; // they take turns
          if (b.off) return;
          if (away) { b.x = rnd(c.lo + r, c.hi - r); b.vx = rnd(-30, 30); if (turn) { b.y = -r - rnd(0, 80); b.vy = 0; } }
          Object.assign(b, { lo: c.lo, hi: c.hi, fl: c.top, r, pic: null });
        });
      });
    }
    function layout() {
      dirty = false;
      if (cols) return stand();
      const named = [...balls.values()];
      for (const b of named) { if (b.off) { b.x = rnd(40, W - 40); b.y = -rnd(40, 600); b.vy = 0; } Object.assign(b, { lo: 0, hi: W, fl: floor, off: false }); }
      const area = named.reduce((t, b) => t + Math.pow(b.name ? 33 : 22, 2) * 3.14, 0);
      const free = W * Math.max(120, floor - top()) * (named.length > 40 ? .75 : .5);
      unit = clamp(Math.sqrt(free / (area || 1)), .42, 1.35);
      for (const b of named) { b.r = (b.name ? 33 : 22) * unit; b.pic = null; }
    }
    const top = () => { const n = stage.querySelector('.t-cover .stack, .t-cover #crowd'); return n ? n.getBoundingClientRect().bottom - box.top : box.h * .5; };
    function picture(b) {
      const s = Math.ceil(b.r * 2 + 4);
      const spice = window.WRAP_SPICE?.image(b.b, () => { dirty = true; }); // whoever gave no name wears it
      return sprite(`ball ${b.b} ${b.name} ${Math.round(b.r)}${spice ? '' : ' plain'}`, s, (g) => {
        const c = s / 2, r = b.r;
        g.fillStyle = FILL[b.b]; g.beginPath(); g.arc(c, c, r, 0, 7); g.fill();
        g.save(); g.clip(); g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.arc(c, c + r * .32, r * 1.18, 0, 7); g.rect(s, 0, -s, s); g.fill('evenodd'); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(c - r * .34, c - r * .58, r * .3, r * .15, -.5, 0, 7); g.fill(); g.restore();
        if (spice && !b.name) { g.drawImage(spice, c - r * .8, c - r * .8, r * 1.6, r * 1.6); return; }
        g.fillStyle = b.b === 3 ? '#1d1000' : '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
        const text = b.name || LETTER[b.b], chars = Array.from(text), wide = chars.reduce((t, ch) => t + (ch < '\u0300' ? .62 : 1), 0);
        const rows = b.name && wide > 4.4 ? 2 : 1, size = Math.min(r * (b.name ? .72 : 1.15), (r * (rows === 2 ? 3.1 : 1.72)) / wide);
        const font = (px) => { g.font = `900 ${px}px Dela, "Hiragino Sans", "Noto Sans JP", sans-serif`; };
        const h = rows === 1 ? chars.length : Math.ceil(chars.length / 2), lines = [chars.slice(0, h).join(''), chars.slice(h).join('')];
        font(size);
        const px = size * Math.min(1, (r * (rows === 1 ? 1.76 : 1.62)) / Math.max(1, ...lines.map((x) => g.measureText(x).width))); // Latin letters can be wide
        font(px);
        if (rows === 1) g.fillText(text, c, c + px * .04); else { g.fillText(lines[0], c, c - px * .52); g.fillText(lines[1], c, c + px * .58); }
      });
    }
    function step(dt) {
      const all = [...balls.values()].filter((b) => !b.off);
      for (const b of all) {
        b.vy += 2300 * dt; b.vx *= .999; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt; b.w *= .985;
        if (b.x < b.lo + b.r) { b.x = b.lo + b.r; b.vx = Math.abs(b.vx) * .5; }
        if (b.x > b.hi - b.r) { b.x = b.hi - b.r; b.vx = -Math.abs(b.vx) * .5; }
        if (b.y > b.fl - b.r) { b.y = b.fl - b.r; b.vy = Math.abs(b.vy) > 60 ? -Math.abs(b.vy) * .42 : 0; b.vx *= .94; b.w = b.w * .6 + (b.vx / b.r) * .4; }
      }
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
        const a = all[i], b = all[j], dx = b.x - a.x, dy = b.y - a.y, m = a.r + b.r;
        if (dx > m || dx < -m || dy > m || dy < -m) continue;
        const q = dx * dx + dy * dy; if (q >= m * m || !q) continue;
        const d = Math.sqrt(q), nx = dx / d, ny = dy / d, push = (m - d) * .5 * .8;
        a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
        const v = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (v < 0) { const f = v * .66; a.vx += nx * f; a.vy += ny * f; b.vx -= nx * f; b.vy -= ny * f; const tw = ((b.vx - a.vx) * -ny + (b.vy - a.vy) * nx) * .004; a.w += tw; b.w += tw; }
      }
    }
    const api = {
      on: false,
      get size() { return balls.size; },
      // At the entrance: where there are more than fit, others come down.
      next() { if (cols) { turn++; dirty = true; } },
      // Everyone jumps, or is thrown away from a point.
      jump(power = 1, x, y) {
        calm = 0;
        for (const b of balls.values()) {
          if (x === undefined) { b.vy -= rnd(500, 1100) * power; b.vx += rnd(-260, 260) * power; b.w += rnd(-6, 6); continue; }
          const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1, f = Math.max(0, 1 - d / 260) * 1500 * power;
          b.vx += (dx / d) * f; b.vy += (dy / d) * f - f * .5; b.w += rnd(-8, 8) * (f / 1500);
        }
      },
      get away() { return still || !api.on || !balls.size || ['ny', 'ten'].some((c) => app.classList.contains(c)) || (app.classList.contains('gated') && !cols); },
      // Once all of them lie still, nothing is drawn until someone comes, goes, taps or stamps.
      rest() {
        look();
        if (api.away) return 'away';
        return calm > 2 && !dirty && bottom === floor && W === box.w ? 'asleep' : '';
      },
      frame(dt, g) {
        look();
        if (api.away) return;
        const f = bottom;
        if (dirty || f !== floor || W !== box.w) { floor = f; W = box.w; calm = 0; layout(); }
        if (calm < 3) for (let i = 0; i < 2; i++) step(dt / 2);
        if (now() - checked > 500) {
          let far = 0;
          for (const b of balls.values()) { far = Math.max(far, Math.abs(b.x - (b.ox ?? 1e6)) + Math.abs(b.y - (b.oy ?? 1e6))); b.ox = b.x; b.oy = b.y; }
          checked = now();
          calm = far < 2 ? calm + 1 : 0;
        }
        for (const b of balls.values()) {
          if (b.off) continue;
          b.pic ||= picture(b);
          const s = Math.ceil(b.r * 2 + 4);
          g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.drawImage(b.pic, -s / 2, -s / 2, s, s); g.restore();
        }
      },
      get floor() { return floor; },
    };
    behind.items.push((dt, g) => { api.frame(dt, g); });
    behind.items.push((dt, g) => { audience(dt, g); });
    behind.always = 2;
    behind.rest = () => (fans.length || level || level !== told || heat > .05 ? '' : api.rest());
    return api;
  })();

  // ---------- fingers ----------
  // Wherever someone touches, powder follows.
  let lastTouch = null;
  const point = (e) => { const p = e.touches?.[0] || e; return { x: (p.clientX - box.left) / box.w, y: (p.clientY - box.top) / box.h, t: now() }; };
  function touch(e) {
    const p = point(e), button = e.target.closest?.('button, input, a, label');
    lastTouch = p;
    stirred = now();
    if (!button) { pinch(p.x, p.y, -1, 1.5); sound('pop'); }
    if (!button) flock?.blast(px(p.x), py(p.y));
    if (pit.on && !button) { pit.jump(1, px(p.x), py(p.y)); ring(p.x, p.y, { size: .3, ms: 380, width: 14 }); buzz(10); }
  }
  function drag(e) {
    if (!lastTouch || !P) return;
    const p = point(e), dt = Math.max(8, p.t - lastTouch.t);
    if (dt < 22) return;
    const vx = ((p.x - lastTouch.x) * (box.w / box.h) * 1000) / dt, vy = ((p.y - lastTouch.y) * 1000) / dt;
    if (Math.hypot(vx, vy) > .05) P.throw(p.x, p.y, .03, Math.floor(p.t / 400) % 4, .8, clamp(vx, -3, 3), clamp(vy, -3, 3), 1.6);
    if (pit.on) pit.jump(.12, px(p.x), py(p.y));
    lastTouch = p;
  }
  app.addEventListener('pointerdown', touch, { passive: true });
  app.addEventListener('touchmove', drag, { passive: true });
  app.addEventListener('mousemove', (e) => { if (e.buttons) drag(e); }, { passive: true });
  addEventListener('pointerup', () => { setTimeout(() => { lastTouch = null; }, 30); });
  app.addEventListener('click', (e) => {
    const b = e.target.closest('.go, .writes button, .cell, .line-in button');
    if (!b) return;
    const at = where(b);
    pinch(at.x, at.y, -1, 1.6);
    sound('pop');
  });

  // ---------- the fuse ----------
  // The time left burns down to the bomb. When it gets there, the answer goes off.
  const clock = document.getElementById('clock');
  let burn = 0;
  front.always = 1;
  front.rest = () => (!still && app.classList.contains('asking') ? '' : 'empty');
  front.items.push((dt, g) => {
    if (still || !app.classList.contains('asking')) return;
    const bar = clock.children[1].firstElementChild;
    if (!bar) return;
    const r = clock.children[1].getBoundingClientRect(), a = bar.getAnimations?.()[0], k = a?.effect?.getComputedTiming().progress;
    if (k == null) return;
    const x = r.left - box.left + r.width * (1 - k), y = r.top - box.top + r.height / 2, hot = clock.classList.contains('soon') ? 1.7 : 1;
    burn += dt;
    const s = (9 + Math.sin(burn * 47) * 2 + rnd(0, 3)) * hot, glow = g.createRadialGradient(x, y, 0, x, y, s * 2.6);
    glow.addColorStop(0, 'rgba(255,255,255,1)'); glow.addColorStop(.22, 'rgba(255,236,150,.95)'); glow.addColorStop(.5, 'rgba(255,140,20,.5)'); glow.addColorStop(1, 'rgba(255,80,0,0)');
    g.fillStyle = glow; g.fillRect(x - s * 3, y - s * 3, s * 6, s * 6);
    g.strokeStyle = '#fff3c4'; g.lineWidth = 1.8; g.lineCap = 'round'; g.beginPath();
    for (let i = 0; i < 6; i++) { const q = rnd(0, 6.283), l = rnd(.8, 2.4) * s; g.moveTo(x + Math.cos(q) * s * .4, y + Math.sin(q) * s * .4); g.lineTo(x + Math.cos(q) * l, y + Math.sin(q) * l); }
    g.stroke();
    if (Math.random() < dt * 34 * hot) { let X = x, Y = y, vx = rnd(10, 160), vy = rnd(-190, 30), t = 0; const end = rnd(.25, .6); front.add((d, h) => { t += d; if (t > end) return false; vy += 620 * d; X += vx * d; Y += vy * d; h.globalAlpha = 1 - t / end; h.fillStyle = '#ffd76a'; h.fillRect(X, Y, 2.6, 2.6); }); }
  });

  // ---------- coming in ----------
  // How many have come in from each building: that is how high the pillars stand.
  let came = null;
  function pillars() {
    const tiles = document.querySelectorAll('#gate .blds .opt');
    if (!came || !tiles.length) return;
    const most = Math.max(6, ...came.slice(0, 4)), unit = document.documentElement.lang === 'en' ? '' : '人';
    tiles.forEach((b, i) => { const n = came[i] || 0; b.style.setProperty('--n', i < 4 ? n / most : 0); b.dataset.n = n ? n + unit : ''; });
  }
  const arrived = (t) => { came = t?.q?.bld || came; pillars(); if (came) window.WRAP_CROWD?.total(came.reduce((s, n) => s + n, 0)); if (t?.here) window.WRAP_CROWD?.here(t.here); };
  window.WRAP_LIVE?.on('totals', arrived);
  // Now and then a wave goes through them, and throws up whoever stands on top:
  // here is something to touch. Not in CSS: a running animation up here left an
  // empty strip across the page in Chromium.
  let waves = 0;
  function hop(form, tiles) {
    clearInterval(waves);
    if (still) return;
    let n = 0;
    waves = setInterval(() => {
      if (!form.isConnected || form.classList.contains('picked') || ++n > 40) return clearInterval(waves);
      if (!document.hidden) tiles.slice(0, 4).forEach((b, i) => { setTimeout(() => b.style.setProperty('--hop', '12px'), i * 120); setTimeout(() => b.style.removeProperty('--hop'), i * 120 + 170); });
      if (!document.hidden) pit.next();
    }, 3200);
  }
  // The question goes right under the words of the waiting screen.
  function ask() {
    const last = [...(stage.querySelector('.t-cover:last-child')?.querySelectorAll('h1, .left, .note') || [])].pop();
    for (const n of document.querySelectorAll('#gate h2, #gate .total')) n.style.top = (app.dataset.mode === 'live' || !last ? 60 : last.getBoundingClientRect().bottom - box.top + 14) + 'px';
  }
  document.addEventListener('wrap:card', () => { if (document.getElementById('gate')) requestAnimationFrame(ask); });
  addEventListener('resize', () => requestAnimationFrame(ask));
  function dressGate(form) {
    const tiles = [...form.querySelectorAll('.blds .opt')];
    app.classList.add('gated');
    app.classList.remove('picking');
    form.classList.toggle('picked', !tiles.length); // only the name, to change it
    if (tiles.length) { ask(); pillars(); hop(form, tiles); if (!came) fetch('/api/wrap').then((r) => r.json()).then(arrived).catch(() => {}); }
    tiles.forEach((b, i) => {
      b.style.setProperty('--c', [...SPICE, '#8a8f98'][i]);
      b.style.setProperty('--i', i);
      const spice = window.WRAP_SPICE?.svg(i);
      if (spice) b.prepend(spice); else b.dataset.letter = 'PBRTH'[i];
      b.addEventListener('click', () => {
        const at = where(b);
        form.classList.add('picked');
        app.classList.add('picking');
        flood(DEEP[i], at.x, at.y, 460);
        if (P) P.look.dust = (i < 4 ? [SPICE[i], '#ffffff', SPICE[i], '#ffe9c9'] : ['#ffffff', '#c9ced8', '#8a8f98', '#ffffff']).flatMap(rgb);
        theme = 'gate';
        boom(at.x, at.y, { power: 1.35, shake: 10, light: .35, lines: false });
        quiet(form.querySelector('.nick'), 0, .92);
        sound('choose', i);
      });
    });
    if (tiles.length && theme !== 'black') paint('black', .5, .5, 0);
    if (P) Object.assign(P.look, { fade: 1, drag: 1.6, curl: 14 });
    form.addEventListener('submit', () => { sound('enter'); window.WRAP_SOUND?.unlock?.(); });
  }
  new MutationObserver((list) => {
    for (const m of list) {
      for (const n of m.addedNodes) if (n.id === 'gate') dressGate(n);
      for (const n of m.removedNodes) if (n.id === 'gate' && !document.getElementById('gate')) {
        app.classList.remove('gated', 'picking');
        const name = cur?.node ? Object.keys(THEMES).find((k) => cur.node.classList.contains(k)) || 'black' : 'black';
        paint(name, .5, .92, 520);
        boom(.5, .9, { power: 1.7, shake: 12, light: .7, bits: 70 });
        pit.jump(.8);
      }
    }
  }).observe(app, { childList: true });

  window.WRAP_FX = { get level() { return level; }, boom, burst, pinch, chips, rain, firework, flash, quake, cut, get powder() { return P; } };
})();
