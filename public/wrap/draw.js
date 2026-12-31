// The drawing card: a pad for one finger, then everyone's drawings together.
// One element is reused across redraws, so nothing drawn is lost when the card
// is drawn again. Server: src/draws.js. Later the drawings jump (fence.js).
(function () {
  'use strict';
  const { el, t } = window.HV;
  const live = window.WRAP_LIVE, crowd = window.WRAP_CROWD;
  const { encode, decode, svg, SIZE } = window.WRAP_STROKES;
  const KEY = 'hvwrap26:drawing'; // { s: drawing, sent: true once the server has it }
  const UI = {
    undo: { ja: 'もどす', en: 'Undo' },
    pad: { ja: 'ここに指で描く', en: 'Draw here with your finger' },
    count: { ja: '{n}匹', en: '{n}' },
  };
  let opts = null;
  let mine = null; // this phone's drawing, as text
  let sent = false, lines = [], line = null, open = false;
  const all = new Map(); // p -> { b, s }
  const L = (k, v = {}) => t(UI[k], opts.lang()).replace(/\{(\w+)\}/g, (_, n) => v[n]);
  try { ({ s: mine = null, sent = false } = JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* nothing yet */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ s: mine, sent })); } catch { /* private mode */ } };

  // ---------- the pad ----------
  const pad = el('canvas', { class: 'pad', role: 'img' });
  const undo = el('button', { type: 'button', class: 'undo', onclick: () => { lines.pop(); ink(); } });
  const count = el('div', { class: 'num' });
  const grid = el('div', { class: 'herd' });
  const here = el('p', { class: 'here', 'aria-hidden': 'true' }); // until the first line
  const drawBox = el('div', { class: 'padbox' }, pad, here, undo);
  const showBox = el('div', { class: 'herdbox' }, count, grid);
  const box = el('div', { class: 'drawbox' }, drawBox, showBox);
  const g = pad.getContext('2d');

  function ink() {
    const w = pad.clientWidth, k = window.devicePixelRatio || 1;
    if (!w) return;
    if (pad.width !== Math.round(w * k)) pad.width = pad.height = Math.round(w * k);
    g.setTransform(pad.width, 0, 0, pad.width, 0, 0);
    g.clearRect(0, 0, 1, 1);
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = 2.8 / (SIZE + 5);
    g.strokeStyle = '#111';
    for (const l of lines) {
      g.beginPath();
      g.moveTo(...l[0]);
      if (l.length === 1) g.lineTo(l[0][0] + 1e-4, l[0][1]);
      for (let i = 1; i < l.length - 1; i++) g.quadraticCurveTo(...l[i], (l[i][0] + l[i + 1][0]) / 2, (l[i][1] + l[i + 1][1]) / 2);
      if (l.length > 1) g.lineTo(...l[l.length - 1]);
      g.stroke();
    }
    undo.disabled = !lines.length;
    here.hidden = !!lines.length;
  }
  new ResizeObserver(ink).observe(pad);
  function point(ev) {
    const r = pad.getBoundingClientRect();
    const p = [ev.clientX - r.left, ev.clientY - r.top].map((v) => Math.max(0, Math.min(1, v / r.width)));
    const last = line[line.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.008) line.push(p);
  }
  pad.addEventListener('pointerdown', (ev) => {
    if (!open || line) return; // one finger at a time
    ev.preventDefault();
    try { pad.setPointerCapture(ev.pointerId); } catch { /* already lifted */ }
    line = [];
    line.id = ev.pointerId;
    lines.push(line);
    point(ev);
    ink();
  });
  pad.addEventListener('pointermove', (ev) => {
    if (!line || line.id !== ev.pointerId) return;
    const more = ev.getCoalescedEvents?.() || [];
    for (const x of more.length ? more : [ev]) point(x);
    ink();
  });
  const lift = (ev) => { if (line && line.id === ev.pointerId) line = null; };
  pad.addEventListener('pointerup', lift);
  pad.addEventListener('pointercancel', lift);
  // Without this, some in-app browsers scroll or pull to refresh under the finger.
  pad.addEventListener('touchmove', (ev) => ev.preventDefault(), { passive: false });

  // Time is up, or "done" was pressed.
  function finish() {
    line = null;
    if (!lines.length) return;
    mine = encode(lines);
    lines = [];
    sent = false;
    keep();
    send();
  }
  function send() {
    if (!mine || sent) return;
    const p = crowd.me.p;
    if (p && !all.has(p)) all.set(p, { b: crowd.me.b, s: mine }); // at once on this phone
    if (live.connected && p) live.emit('draw', mine);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && open && lines.length) { const l = lines; finish(); lines = l; } });

  // ---------- all of them ----------
  let page = 0, until = 0, timer = null;
  const tiles = new Map(); // p -> element
  // Your own first, then in the order they came in.
  const list = () => [...all].map(([p, x]) => ({ p, ...x, mine: p === crowd.me.p })).sort((a, b) => b.mine - a.mine);
  function herd() {
    if (open || !opts) return;
    const xs = list();
    const n = xs.length;
    count.textContent = L('count', { n });
    count.hidden = !n;
    // As big as they can be with everyone on one page. A big crowd takes turns.
    const fit = (cols) => cols * Math.max(1, Math.floor((box.clientHeight - count.offsetHeight - 14) / (box.clientWidth / cols + (cols > 4 ? 0 : 18))));
    let cols = 2;
    while (cols < 7 && fit(cols) < n) cols++;
    if (fit(cols) < n) cols = 6;
    const pages = Math.max(1, Math.ceil(n / fit(cols)));
    const per = Math.ceil(n / pages) || 1;
    page %= pages;
    grid.style.setProperty('--cols', cols);
    grid.classList.toggle('small', cols > 4);
    const now = xs.slice(page * per, page * per + per);
    const here = new Set(now.map((x) => x.p));
    for (const [p, x] of tiles) if (!here.has(p)) { x.remove(); tiles.delete(p); }
    now.forEach((x, i) => {
      if (tiles.has(x.p)) return;
      const name = crowd.nameOf(x.p) || (x.mine && crowd.me.name);
      const tile = el('div', { class: x.mine ? 'mine' : null, style: `--c:${opts.buildings[x.b]?.color};--i:${Math.min(i, 24)}` }, svg(x.s), el('small', null, name || ''));
      tiles.set(x.p, tile);
      grid.append(tile);
    });
    clearTimeout(timer);
    // Every page gets the same share of the time that is left.
    if (pages > 1 && box.isConnected) timer = setTimeout(() => { page++; herd(); }, Math.max(1800, (until - Date.now()) / (pages - page)));
  }

  const hello = () => { if (live.connected && crowd.me.p) { live.emit('draws'); send(); } };
  live.on('me', hello);
  live.on('drew', () => { sent = true; keep(); });
  live.on('draws', (rows) => {
    for (const [p, b, s] of rows) {
      if (s) all.set(p, { b, s }); else all.delete(p);
      tiles.get(p)?.remove();
      tiles.delete(p);
    }
    if (box.isConnected) herd();
  });

  function words() {
    if (!opts) return;
    undo.textContent = L('undo');
    pad.setAttribute('aria-label', L('pad'));
    here.textContent = L('pad');
    herd();
  }

  window.WRAP_DRAW = {
    start(o) { opts = o; words(); hello(); },
    // left: ms that the card stays, during the show
    box(isOpen, left) {
      if (open && !isOpen) finish();
      if (!isOpen && (open || !box.isConnected)) { page = 0; for (const x of tiles.values()) x.remove(); tiles.clear(); }
      open = isOpen;
      until = Date.now() + (left || 0);
      drawBox.hidden = !open;
      showBox.hidden = open;
      requestAnimationFrame(open ? ink : herd);
      return box;
    },
    finish,
    has: () => !!mine,
    list,
    relang: words,
    reset() { mine = null; sent = false; lines = []; line = null; all.clear(); for (const x of tiles.values()) x.remove(); tiles.clear(); keep(); ink(); },
  };
})();
