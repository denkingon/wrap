// Stamps: tap one and it floats up on every phone that has the Wrap open.
// Opens the page's one realtime connection, window.WRAP_LIVE.
(function () {
  'use strict';
  // Same order and colours as "buildings" in content.json.
  const STAMPS = [
    { letter: 'P', name: 'パプリカ / Paprika', color: '#ff4a3d' },
    { letter: 'B', name: 'バジル / Basil', color: '#1fae5f' },
    { letter: 'R', name: 'ローズマリー / Rosemary', color: '#7a5cff' },
    { letter: 'T', name: 'ターメリック / Turmeric', color: '#ffb800' },
  ];
  const SEND_EVERY = 200; // ms
  const MAX_PER_SEND = 10; // same limit as src/room.js
  const MAX_ON_SCREEN = 40;
  const FLY_MS = 2600;

  const live = window.WRAP_LIVE = window.io({ path: '/api/wrap/ws' });
  const bar = document.getElementById('stamps');
  const sky = document.getElementById('sky');
  const zero = () => STAMPS.map(() => 0);
  let taps = zero(); // tapped, not sent yet
  let echo = zero(); // sent, will come back in the shared count
  let timer = null;

  function fly(i) {
    if (sky.childElementCount >= MAX_ON_SCREEN) return;
    const n = document.createElement('i');
    n.className = 'stamp';
    n.textContent = STAMPS[i].letter;
    n.style.cssText = `--c:${STAMPS[i].color};--x:${(4 + Math.random() * 78).toFixed(1)}%;--s:${Math.round(56 + Math.random() * 30)}px;--r:${Math.round(Math.random() * 36 - 18)}deg;--dx:${Math.round(Math.random() * 60 - 30)}px`;
    sky.append(n);
    setTimeout(() => n.remove(), FLY_MS);
  }

  function flush() {
    timer = null;
    if (!live.connected || !taps.some(Boolean)) { taps = zero(); return; }
    live.emit('stamp', taps);
    taps.forEach((n, i) => { echo[i] += n; });
    taps = zero();
    timer = setTimeout(flush, SEND_EVERY);
  }

  STAMPS.forEach((s, i) => {
    const b = document.createElement('button');
    b.setAttribute('aria-label', s.name);
    const face = document.createElement('i');
    face.className = 'stamp';
    face.style.setProperty('--c', s.color);
    face.textContent = s.letter;
    b.append(face);
    b.addEventListener('click', () => {
      if (!live.connected || taps[i] >= MAX_PER_SEND) return;
      taps[i]++;
      fly(i); // at once on this phone; the others get it from the server
      if (!timer) timer = setTimeout(flush, 0);
    });
    bar.append(b);
  });

  // Our own taps are in the shared count too, and are already on screen.
  live.on('stamps', (sum) => sum.forEach((n, i) => {
    const own = Math.min(n, echo[i]);
    echo[i] -= own;
    if (document.hidden) return;
    for (let k = 0; k < Math.min(n - own, 12); k++) setTimeout(fly, Math.random() * SEND_EVERY, i);
  }));

  const status = () => { bar.classList.toggle('off', !live.connected); if (!live.connected) echo = zero(); };
  live.on('connect', status).on('disconnect', status);
  status();
})();
