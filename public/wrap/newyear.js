// Midnight: after the show a bar counts down to the new year, the last ten
// seconds fill the screen, and every phone turns over at the same moment.
// wrap.js tells it where things stand; it keeps its own time from there.
(function () {
  'use strict';
  const { el, t } = window.HV;
  const UI = {
    until: { ja: '2027年まで', en: 'Until 2027' },
    happy: { ja: 'あけまして\nおめでとう', en: 'Happy\nNew Year' },
    close: { ja: 'とじる', en: 'Close' },
  };
  const SHOW_FOR = 60000; // someone opening the page this late still sees it
  const app = document.getElementById('app');
  const bar = el('div', { id: 'until', role: 'timer', 'aria-live': 'off' }, el('span'), el('b'));
  const full = el('div', { id: 'newyear' });
  app.querySelector('header').append(bar);
  app.append(full);

  // s: { at, now(), ready: not in the middle of the show, bar: the show is over, lang, colors }
  let s = null, timer = null, shown = '', closed = 0;
  const two = (x) => String(x).padStart(2, '0');

  function greet() {
    const bits = matchMedia('(prefers-reduced-motion: reduce)').matches ? [] : Array.from({ length: 44 }, (_, i) =>
      el('i', { style: `--c:${s.colors[i % s.colors.length]};--x:${(Math.random() * 100).toFixed(1)}%;--w:${(2.6 + Math.random() * 2.6).toFixed(2)}s;--l:${(Math.random() * 2.4).toFixed(2)}s;--r:${Math.round(Math.random() * 720 - 360)}deg` }));
    return [el('div', { class: 'confetti', 'aria-hidden': 'true' }, bits),
      el('div', { class: 'stripes', 'aria-hidden': 'true' }, [62, 100, 44, 82].map((h, i) => el('i', { style: `height:${h}%;background:${s.colors[i]};--i:${i}` }))),
      el('div', { class: 'hello', role: 'status' }, el('strong', null, '2027'), el('h2', null, t(UI.happy, s.lang))),
      el('button', { class: 'shut', onclick: () => { closed = s.at; draw(); } }, t(UI.close, s.lang))];
  }

  function draw() {
    clearTimeout(timer);
    if (!s || !s.at) return;
    const left = s.at - s.now();
    const sec = Math.ceil(left / 1000);
    const counting = s.bar && left > 0 && left < 3600000;
    app.classList.toggle('until', counting);
    if (counting) {
      bar.firstChild.textContent = t(UI.until, s.lang);
      bar.lastChild.textContent = `${Math.floor(sec / 60)}:${two(sec % 60)}`;
    }
    // What fills the screen: '' for nothing, a number, or the greeting.
    const want = !s.ready || closed === s.at ? '' : left > 0 ? (sec <= 10 ? String(sec) : '') : left > -SHOW_FOR || shown.startsWith('hi') ? 'hi' + s.lang : '';
    if (want !== shown) {
      shown = want;
      full.className = want.startsWith('hi') ? 'hi' : want ? 'count' : '';
      full.replaceChildren(...(want.startsWith('hi') ? greet() : want ? [el('b', null, want)] : []));
    }
    if (left > 0) timer = setTimeout(draw, Math.min(left, (left % 1000) || 1000, 20000) + 5);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) draw(); });

  window.WRAP_NEWYEAR = {
    set(state) { s = { ...s, ...state }; draw(); },
    // Keep the screen on for the last stretch.
    near: () => !!s?.at && s.bar && s.at - s.now() > -SHOW_FOR && s.at - s.now() < 1200000,
  };
})();
