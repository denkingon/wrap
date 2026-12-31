// The big moments. The last ten seconds before the show, and before midnight,
// are one number filling the screen. After the show a bar counts down to the new
// year, and every phone turns over at the same moment.
// wrap.js tells it where things stand; it keeps its own time from there.
(function () {
  'use strict';
  const { el, t } = window.HV;
  const UI = {
    until: { ja: '2027年まで', en: 'Until 2027' },
    happy: { ja: 'あけまして\nおめでとう', en: 'Happy\nNew Year' },
    close: { ja: 'とじる', en: 'Close' },
  };
  const TEN = ['#e8322a', '#0b63d6', '#14783f', '#5a22cc', '#d01f6d']; // the cards' own colours, all fine with white
  const SHOW_FOR = 60000; // someone opening the page this late still sees it
  const app = document.getElementById('app');
  const bar = el('div', { id: 'until', role: 'timer', 'aria-live': 'off' }, el('span'), el('b'));
  const full = el('div', { id: 'newyear' });
  app.querySelector('header').append(bar);
  const ten = el('div', { id: 'ten', role: 'timer', 'aria-live': 'off' });
  app.append(full, ten);

  // s: { start: when the show begins, if waiting, at, now(), ready: not in the middle of the show, bar: the show is over, lang, colors }
  let s = null, timer = null, shown = '', number = '', closed = 0;
  let told = 0; // the midnight already announced
  const tell = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail })); // for fx.js
  const two = (x) => String(x).padStart(2, '0');

  function greet() {
    const bits = matchMedia('(prefers-reduced-motion: reduce)').matches ? [] : Array.from({ length: 44 }, (_, i) =>
      el('i', { style: `--c:${s.colors[i % s.colors.length]};--x:${(Math.random() * 100).toFixed(1)}%;--w:${(2.6 + Math.random() * 2.6).toFixed(2)}s;--l:${(Math.random() * 2.4).toFixed(2)}s;--r:${Math.round(Math.random() * 720 - 360)}deg` }));
    return [el('div', { class: 'confetti', 'aria-hidden': 'true' }, bits),
      el('div', { class: 'stripes', 'aria-hidden': 'true' }, [62, 100, 44, 82].map((h, i) => el('i', { style: `height:${h}%;background:${s.colors[i]};--i:${i}` }))),
      el('div', { class: 'greet', role: 'status' }, el('strong', null, '2027'), el('h2', null, t(UI.happy, s.lang))),
      el('button', { class: 'shut', onclick: () => { closed = s.at; draw(); } }, t(UI.close, s.lang))];
  }

  function draw() {
    clearTimeout(timer);
    if (!s) return;
    const left = s.at ? s.at - s.now() : -Infinity;
    const sec = Math.ceil(left / 1000);
    const begins = s.start ? s.start - s.now() : -Infinity;
    // The number, and nothing else.
    const next = begins > 0 ? begins : s.ready ? left : 0;
    const big = next > 0 && next <= 10000 ? String(Math.ceil(next / 1000)) : '';
    if (big !== number) {
      number = big;
      ten.style.background = TEN[big % TEN.length];
      ten.replaceChildren(big && el('b', { class: big === '10' ? 'two' : '' }, big));
      app.classList.toggle('ten', !!big);
      if (big) tell('wrap:ten', { n: Number(big), for: begins > 0 ? 'show' : 'newyear' });
    }
    const counting = s.bar && left > 0 && left < 3600000;
    app.classList.toggle('until', counting);
    if (counting) {
      bar.firstChild.textContent = t(UI.until, s.lang);
      bar.lastChild.textContent = `${Math.floor(sec / 60)}:${two(sec % 60)}`;
    }
    const want = !s.at || !s.ready || closed === s.at || left > 0 ? '' : left > -SHOW_FOR || shown ? s.lang : '';
    if (want !== shown) {
      shown = want;
      full.className = want && 'hi';
      full.replaceChildren(...(want ? greet() : []));
      if (want && told !== s.at) { told = s.at; tell('wrap:newyear', { late: -left }); }
    }
    const waits = [left, begins].filter((x) => x > 0).flatMap((x) => [x, x % 1000 || 1000]);
    if (waits.length) timer = setTimeout(draw, Math.min(...waits) + 5);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) draw(); });

  window.WRAP_NEWYEAR = {
    set(state) { s = { ...s, ...state }; draw(); },
    // Keep the screen on for the last stretch.
    near: () => !!s?.at && s.bar && s.at - s.now() > -SHOW_FOR && s.at - s.now() < 1200000,
  };
})();
