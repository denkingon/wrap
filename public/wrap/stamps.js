// Stamps: your building's, a few for everyone, and the ones people make. Tap one
// and it floats up on every phone that has the Wrap open, with your nickname if
// you gave one. The + opens the maker. Server: src/room.js and src/made.js.
(function () {
  'use strict';
  const { el, t } = window.HV;
  // Same order and colours as "buildings" in content.json. The last building
  // there is "other", which gets the H of H Village.
  const STAMPS = {
    0: { letter: 'P', color: '#ff4a3d' },
    1: { letter: 'B', color: '#1fae5f' },
    2: { letter: 'R', color: '#7a5cff' },
    3: { letter: 'T', color: '#ffb800' },
    4: { letter: 'H', color: '#8a8f98' },
    laugh: { emoji: '😂', name: '笑う / Laugh' },
    cry: { emoji: '😭', name: '泣く / Cry' },
    mochu: { word: ['もっ', 'ちゅ〜'], name: 'もっちゅ〜' }, // two lines in the row, one in the air
    pine: { emoji: '🍍', name: 'パイナップル / Pineapple' },
    goat: { emoji: '🐐', name: 'ヤギ / Goat' },
    sign: { text: '駐違車反', shape: 'sign', color: 1, name: '駐違車反 / No parking' },
  };
  const EXTRA = ['laugh', 'cry', 'mochu', 'pine', 'goat', 'sign']; // same order as src/room.js
  const ORDER = ['sign', 'laugh', 'cry', 'mochu', 'pine', 'goat']; // in the row
  const COLORS = ['#ff5d9e', '#e0281c', '#ffb800', '#1fae5f', '#1f7bff', '#7a5cff', '#111111', '#ffffff'];
  const DARK = [2, 7]; // these need dark letters
  const SHAPES = ['pill', 'sign', 'round']; // same as src/made.js
  const MAX_CHARS = 8; // same as src/made.js
  const SEND_EVERY = 200; // ms
  const MAX_PER_SEND = 10; // same limits as src/room.js
  const MAX_KINDS = 5;
  const SHARE = 8; // one person: this many at once,
  const SHARE_RATE = 3; // then this many a second (src/room.js checks it too)
  const MAX_ON_SCREEN = 60;
  const MAX_ROW = 12; // made ones kept in the row
  const FLY_MS = 2600;
  const KEY = 'hvwrap26:row';
  const UI = {
    open: { ja: 'スタンプを作る', en: 'Make a stamp' },
    hint: { ja: '8文字まで。みんなが押せるようになります。', en: 'Up to 8 letters. Everyone can use it.' },
    text: { ja: 'スタンプの文字', en: 'Letters on the stamp' },
    make: { ja: '作る', en: 'Make it' },
    close: { ja: 'とじる', en: 'Close' },
    all: { ja: 'みんなが作ったスタンプ', en: 'Stamps people made' },
    tap: { ja: '押すと送れて、下の列にも入ります。', en: 'Tap to send. It also joins your row.' },
    full: { ja: '作れるのは3つまでです。', en: 'You can make up to 3.' },
    no: { ja: 'このスタンプは作れません。', en: "This stamp can't be made." },
    long: { ja: '8文字までにしてください。', en: 'Please keep it to 8 letters.' },
    drop: { ja: '消す', en: 'Delete' },
    sample: { ja: 'もじ', en: 'Hi' },
  };
  const L = (k) => t(UI[k], document.documentElement.lang === 'en' ? 'en' : 'ja');

  const live = window.WRAP_LIVE, crowd = window.WRAP_CROWD, me = crowd.me;
  const bar = document.getElementById('stamps');
  const sky = document.getElementById('sky');
  const app = document.getElementById('app');
  const made = new Map(); // id -> { p, text, shape, color }
  const none = () => [0, ...EXTRA.map(() => 0)];
  let taps = none(); // own building first, then EXTRA; not sent yet
  let more = {}; // id -> taps, for the made ones
  let timer = null;
  let row = []; // made ones in my row, newest first
  let off = false;
  try { row = JSON.parse(localStorage.getItem(KEY)) || []; } catch { /* nothing yet */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(row)); } catch { /* private mode */ } };

  // The letters of a made stamp, broken into rows so that they fill its shape.
  function draw(s) {
    const n = el('i', { class: 'stamp made ' + s.shape });
    const chars = window.Intl?.Segmenter ? Array.from(new Intl.Segmenter('ja').segment(s.text), (x) => x.segment) : Array.from(s.text);
    const cols = s.shape === 'pill' ? 1 : Math.ceil(Math.sqrt(chars.length)) || 1;
    if (s.shape === 'pill') n.textContent = s.text;
    else for (let i = 0; i < chars.length; i += cols) n.append(el('span', null, chars.slice(i, i + cols).join('')));
    n.style.cssText = `--c:${COLORS[s.color]};--n:${cols}` + (DARK.includes(s.color) ? ';color:#111' : '') + (s.color === 7 ? ';border-color:#111' : '');
    return n;
  }
  const kindOf = (kind) => STAMPS[kind] || made.get(kind);
  function face(kind) {
    const s = kindOf(kind);
    if (s.shape) return draw(s);
    const spice = s.letter && window.WRAP_SPICE?.svg(kind);
    const n = el('i', { class: 'stamp' + (s.emoji ? ' emo' : s.word ? ' word' : '') }, spice || s.letter || s.emoji || s.word.map((x) => el('b', null, x)));
    if (s.color) n.style.setProperty('--c', s.color);
    return n;
  }

  // Each one also raises "wrap:stamp" on window, with the colour of the building it came from.
  // Your own always appears: when the screen is full, someone else's oldest makes room.
  const flying = []; // { n, mine }, oldest first
  function land(x) {
    const i = flying.indexOf(x);
    if (i >= 0) flying.splice(i, 1);
    x.n.remove();
  }
  function fly(kind, p) {
    if (!kindOf(kind)) return;
    const mine = p === me.p;
    if (flying.length >= MAX_ON_SCREEN) {
      if (!mine) return;
      land(flying.find((x) => !x.mine) || flying[0]);
    }
    const name = mine ? me.name : crowd.nameOf(p);
    const n = el('div', { class: 'fly' }, face(kind), name && el('span', null, name));
    n.style.cssText = `--x:${(4 + Math.random() * 92).toFixed(1)}%;--s:${Math.round(56 + Math.random() * 30)}px;--r:${Math.round(Math.random() * 36 - 18)}deg;--dx:${Math.round(Math.random() * 40 - 20)}px`;
    sky.append(n);
    const x = { n, mine };
    flying.push(x);
    dispatchEvent(new CustomEvent('wrap:stamp', { detail: { node: n, color: STAMPS[crowd.buildingOf(p)]?.color || null, mine } }));
    setTimeout(land, FLY_MS, x);
    if (kind in TOGETHER) together(kind, p);
  }

  // When three people of one building send its stamp at about the same time, it
  // rises once more, large, on every phone. Not over the quiet cards.
  const TOGETHER = [new Map(), new Map(), new Map(), new Map()]; // by building: p -> when
  const NEED = 3, WITHIN = 2500, REST = () => (app.dataset.mode === 'live' ? 12000 : 5000); // people, ms, ms until the next one
  const QUIET = ['farewell', 'finale', 'unsent', 'draw', 'map', 'chart', 'cheer', 'bow'];
  let rose = -Infinity;
  function together(b, p) {
    const now = performance.now(), who = TOGETHER[b];
    who.set(p, now);
    for (const [k, at] of who) if (now - at > WITHIN) who.delete(k);
    if (who.size < NEED || now - rose < REST() || QUIET.includes(app.dataset.card) || app.classList.contains('ten') || app.classList.contains('ny')) return;
    const pic = window.WRAP_SPICE?.svg(b);
    if (!pic) return;
    rose = now;
    // Who joins in within the next moment is counted too.
    setTimeout(() => {
      const count = el('span', null, t({ ja: `${who.size}人`, en: `×${who.size}` }, document.documentElement.lang === 'en' ? 'en' : 'ja'));
      const n = el('div', { class: 'united', style: `--c:${STAMPS[b].color}` }, pic, el('p', null, el('b', null, crowd.building(b)), count));
      sky.append(n);
      try { window.WRAP_SOUND?.play('choose', b); } catch { /* silent */ }
      setTimeout(() => n.remove(), 2600);
    }, 350);
  }

  function flush() {
    timer = null;
    if (live.connected && (taps.some(Boolean) || Object.keys(more).length)) {
      live.emit('stamp', taps, more);
      timer = setTimeout(flush, SEND_EVERY);
    }
    taps = none();
    more = {};
  }
  // The row dims for a moment while the next one is on its way.
  let left = SHARE, leftAt = 0, rest = null;
  function refill() {
    const now = performance.now();
    left = Math.min(SHARE, left + ((now - leftAt) / 1000) * SHARE_RATE);
    leftAt = now;
    return left >= 1;
  }
  function spend() {
    left--;
    if (left >= 1 || rest) return;
    bar.classList.add('rest');
    rest = setTimeout(() => { rest = null; bar.classList.remove('rest'); }, ((1 - left) / SHARE_RATE) * 1000);
  }
  function press(kind) {
    if (!live.connected || !refill()) return;
    const i = kind === me.b ? 0 : EXTRA.indexOf(kind) + 1;
    if (i || kind === me.b) {
      if (taps[i] >= MAX_PER_SEND) return;
      taps[i]++;
    } else {
      if (!made.has(kind) || more[kind] >= MAX_PER_SEND || (!more[kind] && Object.keys(more).length >= MAX_KINDS)) return;
      more[kind] = (more[kind] || 0) + 1;
    }
    spend();
    fly(kind, me.p); // at once on this phone; the others get it from the server
    if (!timer) timer = setTimeout(flush, 0);
  }
  function button(kind) {
    const s = kindOf(kind);
    return el('button', { type: 'button', 'aria-label': s.name || s.text || '自分の棟 / My building', onclick: () => press(kind) }, face(kind));
  }

  // ---------- the row ----------
  const line = el('div', { class: 'line' });
  const plus = el('button', { type: 'button', class: 'plus', onclick: () => (sheet ? shut() : open()) }, '＋');
  function bars() {
    bar.hidden = me.b === undefined;
    plus.hidden = off;
    plus.setAttribute('aria-label', L('open'));
    if (me.b !== undefined) line.replaceChildren(...[me.b, ...row.filter((id) => made.has(id)), ...ORDER].map(button));
    if (!plus.isConnected) bar.replaceChildren(line, plus);
  }
  function pin(id) {
    if (row.includes(id)) return;
    row = [id, ...row.filter((x) => made.has(x))].slice(0, MAX_ROW);
    keep();
    bars();
    line.scrollTo({ left: 0, behavior: 'smooth' });
  }

  // ---------- the maker ----------
  let sheet = null, wall = null, note = null, waiting = false;
  let shape = 'pill', color = 0, half = ''; // half-typed letters stay when it closes
  function shut() { sheet?.remove(); sheet = wall = null; waiting = false; }
  function open() {
    const input = el('input', { type: 'text', maxlength: 40, autocomplete: 'off', enterkeyhint: 'done', placeholder: L('text'), 'aria-label': L('text') });
    const go = el('button', { type: 'submit', class: 'go', onpointerdown: (ev) => ev.preventDefault() }, L('make'));
    const shapes = el('div', { class: 'shapes' });
    const colors = el('div', { class: 'colors' }, COLORS.map((c, i) => el('button', { type: 'button', style: `--c:${c}`, 'aria-label': `色 / Colour ${i + 1}`, onclick: () => { color = i; look(); } })));
    note = el('p', { class: 'note', role: 'status' }, L('hint'));
    wall = el('div', { class: 'wallof' });
    const look = () => {
      half = input.value;
      const text = half.trim();
      const long = Array.from(text).length > MAX_CHARS;
      note.textContent = L(long ? 'long' : 'hint');
      go.disabled = !text || long;
      shapes.replaceChildren(...SHAPES.map((x) => el('button', { type: 'button', 'aria-label': x, 'aria-pressed': String(x === shape), onpointerdown: (ev) => ev.preventDefault(), onclick: () => { shape = x; look(); } },
        draw({ text: Array.from(text || L('sample')).slice(0, MAX_CHARS).join(''), shape: x, color }))));
      [...colors.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === color)));
    };
    input.value = half;
    input.addEventListener('input', look);
    sheet = el('form', { id: 'maker', onsubmit: (ev) => {
      ev.preventDefault();
      if (go.disabled || waiting || !live.connected) return;
      waiting = true;
      live.emit('make', { text: input.value.trim(), shape, color });
    } },
      el('div', { class: 'top' }, el('h3', null, L('open')), el('button', { type: 'button', class: 'x', onclick: shut }, L('close'))),
      input, note, shapes, colors, go, wall);
    look();
    walls();
    document.getElementById('app').append(sheet);
  }
  function walls() {
    if (!wall) return;
    const ids = [...made.keys()].reverse();
    wall.replaceChildren(...(ids.length ? [el('h3', null, L('all')), el('p', { class: 'note' }, L('tap')), el('div', { class: 'tiles' }, ids.map((id) => {
      const b = button(id);
      b.addEventListener('click', () => pin(id));
      return made.get(id).p === me.p ? el('div', { class: 'mine' }, b, el('button', { type: 'button', class: 'drop', onclick: () => live.emit('unmake', id) }, L('drop'))) : b;
    }))] : []));
  }
  live.on('making', ({ id, error }) => {
    waiting = false;
    if (error) { if (note?.isConnected) note.textContent = L(error); return; }
    half = '';
    shut();
    document.activeElement?.blur();
    pin(id);
    press(id);
  });
  live.on('made', (x) => {
    for (const id of x.del) made.delete(id);
    for (const [id, p, text, sh, c] of x.add) if (SHAPES.includes(sh) && COLORS[c]) made.set(id, { p, text, shape: sh, color: c });
    const was = off;
    off = x.off;
    if (off) shut();
    // Redraw the row only if something in it changed, not under a finger.
    if (was !== off || x.del.some((id) => row.includes(id)) || x.add.some(([id]) => row.includes(id))) bars();
    walls();
  });

  crowd.onChange(() => { bars(); if (sheet) { shut(); open(); } });

  // Our own taps come back too, and are already on screen.
  live.on('stamps', (rows) => {
    if (document.hidden) return;
    for (const [p, kind, n] of rows) {
      if (p === me.p || !kindOf(kind)) continue;
      for (let k = 0; k < Math.min(n, 3); k++) setTimeout(fly, Math.random() * SEND_EVERY, kind, p);
    }
  });

  const status = () => { bar.classList.toggle('off', !live.connected); if (!live.connected) waiting = false; };
  live.on('connect', status).on('disconnect', status);
  status();
})();
