// Stamps: your building's and a few for everyone. Tap one and it floats up on every phone
// that has the Wrap open, with your nickname if you gave one.
(function () {
  'use strict';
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
    mochu: { word: 'もっちゅ〜', name: 'もっちゅ〜' },
    pine: { emoji: '🍍', name: 'パイナップル / Pineapple' },
    goat: { emoji: '🐐', name: 'ヤギ / Goat' },
  };
  const EXTRA = ['laugh', 'cry', 'mochu', 'pine', 'goat']; // same order as src/room.js
  const SEND_EVERY = 200; // ms
  const MAX_PER_SEND = 10; // same limit as src/room.js
  const MAX_ON_SCREEN = 40;
  const FLY_MS = 2600;

  const live = window.WRAP_LIVE, crowd = window.WRAP_CROWD, me = crowd.me;
  const bar = document.getElementById('stamps');
  const sky = document.getElementById('sky');
  const none = () => [0, ...EXTRA.map(() => 0)];
  let taps = none(); // own building first, then EXTRA; not sent yet
  let timer = null;

  const face = (kind) => {
    const s = STAMPS[kind];
    const n = document.createElement('i');
    n.className = 'stamp' + (s.emoji ? ' emo' : s.word ? ' word' : '');
    if (s.color) n.style.setProperty('--c', s.color);
    n.textContent = s.letter || s.emoji || s.word;
    return n;
  };

  function fly(kind, name) {
    if (sky.childElementCount >= MAX_ON_SCREEN) return;
    const n = document.createElement('div');
    n.className = 'fly';
    n.style.cssText = `--x:${(4 + Math.random() * 74).toFixed(1)}%;--s:${Math.round(56 + Math.random() * 30)}px;--r:${Math.round(Math.random() * 36 - 18)}deg;--dx:${Math.round(Math.random() * 60 - 30)}px`;
    n.append(face(kind));
    if (name) { const s = document.createElement('span'); s.textContent = name; n.append(s); }
    sky.append(n);
    setTimeout(() => n.remove(), FLY_MS);
  }

  function flush() {
    timer = null;
    if (live.connected && taps.some(Boolean)) {
      live.emit('stamp', taps);
      timer = setTimeout(flush, SEND_EVERY);
    }
    taps = none();
  }

  function draw() {
    bar.replaceChildren(...(me.b === undefined ? [] : [me.b, ...EXTRA]).map((kind, i) => {
      const b = document.createElement('button');
      b.setAttribute('aria-label', STAMPS[kind].name || '自分の棟 / My building');
      b.append(face(kind));
      b.addEventListener('click', () => {
        if (!live.connected || taps[i] >= MAX_PER_SEND) return;
        taps[i]++;
        fly(kind, me.name); // at once on this phone; the others get it from the server
        if (!timer) timer = setTimeout(flush, 0);
      });
      return b;
    }));
  }
  crowd.onChange(draw);

  // Our own taps come back too, and are already on screen.
  live.on('stamps', (rows) => {
    if (document.hidden) return;
    for (const [p, kind, n] of rows) {
      if (p === me.p || !STAMPS[kind]) continue;
      for (let k = 0; k < Math.min(n, 3); k++) setTimeout(fly, Math.random() * SEND_EVERY, kind, crowd.nameOf(p));
    }
  });

  const status = () => bar.classList.toggle('off', !live.connected);
  live.on('connect', status).on('disconnect', status);
  status();
})();
