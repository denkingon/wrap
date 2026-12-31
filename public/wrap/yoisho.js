// "よいしょー": while the answer of the last quiz is lifted into the next card, the
// row of stamps becomes one big button. A tap flies up on every phone, calls out
// and pushes the answer a little higher. Three times all phones call together:
// down on "yoi", up on "sho".
(function () {
  'use strict';
  const { el } = window.HV;
  const bar = document.getElementById('stamps'), app = document.getElementById('app');
  const GROW = 6000, EACH = 2000, UP = 480; // ms, the same steps as swell() in wrap.js
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sound = (...a) => { try { window.WRAP_SOUND?.play?.(...a); } catch { /* silent */ } };
  const word = () => (document.documentElement.lang === 'en' ? 'Yoisho!' : 'よいしょー！');
  let finger = null; // where the button was touched
  const button = el('button', { type: 'button', class: 'heave', onclick: (ev) => { finger = ev.clientX || null; push(2); window.WRAP_STAMPS.press('yoisho'); } }); // more taps than one person's share still push here

  let timers = [], lift = null, called = 0;
  const later = (ms, f) => { timers.push(setTimeout(f, Math.max(0, ms))); };

  document.addEventListener('wrap:card', ({ detail: d }) => {
    timers.forEach(clearTimeout);
    timers = [];
    const live = d.mode === 'live' && d.phase === 'show', box = d.node.querySelector('.swell');
    lift = box?.querySelector('.lift') || null;
    if (!live || !(box || (still && d.id === 'emoji'))) {
      sound('heaving', false); // the crowd is let loose again as it lands
      if (bar.classList.contains('yoi')) later(d.type === 'bow' ? 900 : 0, stop); // not under a finger that is still tapping
      return;
    }
    const first = d.left - GROW;
    later(first - 400, start);
    for (let i = 0; i < 3; i++) if (first + i * EACH > -150) later(first + i * EACH, () => heave(i));
  });

  function start() {
    sound('heaving', true);
    button.textContent = word();
    if (!button.isConnected) bar.append(button);
    bar.classList.add('yoi');
  }
  function stop() { bar.classList.remove('yoi'); }

  function heave(i) {
    if (performance.now() - called < 1000) return; // the card was only drawn again
    called = performance.now();
    sound('heave', i);
    if (!still) button.animate([{ transform: 'none' }, { transform: 'scale(.95, .84)', offset: .22 }, { transform: 'scale(1.04, 1.16)', offset: .32 }, { transform: 'none', offset: .5 }, { transform: 'none' }], { duration: EACH });
    later(UP, () => {
      navigator.vibrate?.(30);
      const w = el('div', { class: 'heaveword', 'aria-hidden': 'true', style: `--r:${[-5, 4, -3][i]}deg;--k:${[.8, .9, 1][i]}` }, word());
      app.append(w);
      setTimeout(() => w.remove(), 1250);
    });
  }

  // How far the answer is pushed up right now: a spring, so that taps add up.
  let y = 0, v = 0, at = 0, running = false;
  function push(k) {
    if (!lift || still) return;
    v += k;
    if (!running) { running = true; at = performance.now(); requestAnimationFrame(swing); }
  }
  function swing(t) {
    const dt = Math.min(.034, Math.max(0, t - at) / 1000);
    at = t;
    v += (-260 * y - 11 * v) * dt;
    y = Math.max(-.6, Math.min(1.1, y + v * dt));
    running = !!lift && (Math.abs(y) > .004 || Math.abs(v) > .05);
    if (!running) y = v = 0;
    if (lift) lift.style.transform = running ? `translateY(${(-y * 46).toFixed(1)}px) scale(${(1 - y * .05).toFixed(3)}, ${(1 + y * .15).toFixed(3)})` : '';
    if (running) requestAnimationFrame(swing);
  }

  // Each one flies from the bottom to just under the answer, and pushes.
  addEventListener('wrap:stamp', ({ detail: { node, mine } }) => {
    if (!node.querySelector('.yoi')) return;
    if (!lift || still) return;
    if (!node.isConnected) { push(1.5); return; }
    const a = app.getBoundingClientRect(), f = lift.firstElementChild.getBoundingClientRect(), w = node.offsetWidth, h = node.offsetHeight;
    const to = Math.max(8, Math.min(a.width - w - 8, f.left - a.left + f.width * (.18 + Math.random() * .64) - w / 2));
    const from = Math.max(4, Math.min(a.width - w - 4, mine && finger ? finger - a.left - w / 2 : Math.random() * a.width - w / 2));
    const high = Math.max(56, a.bottom - f.bottom + f.height * .1 - h), r = Math.random() * 24 - 12, big = mine ? 1.1 : .8, ms = mine ? 260 : 400;
    const place = (x, up, k, turn) => `translate(${x.toFixed(1)}px, ${(-up).toFixed(1)}px) rotate(${turn.toFixed(1)}deg) scale(${k})`;
    node.classList.add('lifting');
    node.getAnimations().forEach((x) => x.cancel());
    node.style.left = '0';
    node.style.animation = 'none';
    node.animate([
      { transform: place(from, 20, .5 * big, 0), opacity: 1, easing: 'cubic-bezier(.3, 0, .8, .7)' },
      { transform: place(to, high, big, r), opacity: 1, offset: .4, easing: 'cubic-bezier(.2, .8, .4, 1)' },
      { transform: place(to, high - 14, big * 1.12, r), opacity: 1, offset: .55 },
      { transform: place(to, high - 14, big, r * 1.3), opacity: 1, offset: .8 },
      { transform: place(to, high - 40, big * .7, r * 2), opacity: 0 },
    ], { duration: ms / .4, fill: 'both' });
    setTimeout(push, ms, mine ? 5 : 3);
  });
})();
