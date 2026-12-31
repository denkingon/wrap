// Your match: at the top of the results, a random other person, and one text
// each that only you two see. One element is reused across redraws, so a
// half-typed text is never lost. Server side: src/pairs.js.
// A screen that says "wait" comes first, while the server gathers everyone.
(function () {
  'use strict';
  const { el, t } = window.HV;
  const live = window.WRAP_LIVE;
  const MAX = 100; // same limit as src/pairs.js
  const LETTERS = ['P', 'B', 'R', 'T', 'H']; // same as the stamps
  const HOLD = 2600; // ms, a little longer than GATHER in src/pairs.js
  const UI = {
    hold: { ja: 'ちょっと\n待った！', en: 'Hold\non!' },
    title: { ja: 'ランダムに\nマッチしました！', en: 'You got\na random match!' },
    once: { ja: 'テキストを一回だけ送りあうことができます！', en: 'You can send each other one text. Just one!' },
    finding: { ja: '相手をさがしています', en: 'Finding someone' },
    from: { ja: '{b}の人', en: 'Someone in {b}' },
    other: { ja: 'ほかの棟の人', en: 'Someone from elsewhere' },
    here: { ja: 'いま見ています', en: 'Here now' },
    away: { ja: 'いまは見ていません', en: 'Not here right now' },
    private: { ja: '{n}人だけに見えます。1日で消えます。', en: 'Only the {n} of you can see this. Gone in a day.' },
    yet: { ja: '相手のテキストは、まだ届いていません。', en: 'Nothing from them yet.' },
    ph: { ja: 'テキスト', en: 'Text' },
    send: { ja: '送る', en: 'Send' },
    off: { ja: 'いまは止まっています。', en: 'Paused right now.' },
    bad: { ja: 'このテキストは送れません。書き直してください。', en: "This text can't be sent. Please change it." },
    lost: { ja: 'つながっていません。つながったら送れます。', en: 'Not connected. Try again in a moment.' },
  };
  let opts = null, state = null, wanted = false, bad = false;
  const L = (k, v = {}) => t(UI[k], opts.lang()).replace(/\{(\w+)\}/g, (_, n) => v[n]);
  const me = () => window.WRAP_CROWD.me.p;

  const title = el('h2');
  const who = el('div', { class: 'who' });
  const once = el('p', { class: 'once' });
  const log = el('div', { class: 'log', role: 'log', 'aria-live': 'polite' });
  const input = el('input', { type: 'text', enterkeyhint: 'send', autocomplete: 'off', maxlength: MAX });
  const go = el('button', { type: 'submit', onpointerdown: (ev) => ev.preventDefault() }); // keeps the keyboard open
  const form = el('form', { class: 'line-in', onsubmit: (ev) => { ev.preventDefault(); say(); } }, input, go);
  const small = el('p', { class: 'note' });
  const dots = el('div', { class: 'two', 'aria-hidden': 'true' }, el('i'), el('i'));
  const box = el('section', { class: 'pairbox', hidden: true }, dots, title, who, once, log, form, small);

  const hold = el('div', { id: 'hold', class: 'red', role: 'status', hidden: true });
  document.getElementById('app').append(hold);
  let holding = null;
  function letGo() {
    if (!holding) return;
    clearTimeout(holding);
    holding = null;
    hold.classList.add('gone');
    setTimeout(() => { if (!holding) hold.hidden = true; }, 350);
    found();
  }
  const found = () => { if (state?.with && !holding) document.dispatchEvent(new CustomEvent('wrap:match')); }; // for fx.js

  // The text stays in the line until the server has it: there is only one.
  function say() {
    if (!input.value.trim()) return;
    if (!live.connected) { small.textContent = L('lost'); return; }
    live.emit('say', input.value);
    go.disabled = true;
    setTimeout(() => { go.disabled = false; }, 2000);
  }
  const nameOf = (x) => x.name || (x.b < 4 ? L('from', { b: t(opts.buildings[x.b], opts.lang()) }) : L('other'));

  function draw() {
    if (!opts) return;
    const on = !!state?.with;
    box.hidden = !on && !state?.wait;
    if (box.hidden) return;
    dots.hidden = on;
    title.textContent = L(on ? 'title' : 'finding');
    for (const n of [who, once, log, form, small]) n.hidden = !on;
    if (!on) return;
    const { with: them, msgs, off } = state;
    const isHere = window.WRAP_CROWD.isHere;
    who.replaceChildren(...them.map((x) => el('div', { class: 'person' },
      el('b', { style: `--c:${opts.buildings[x.b]?.color}` }, LETTERS[x.b]),
      el('span', null, el('strong', null, nameOf(x)), el('small', { class: isHere(x.p) ? 'here' : null }, L(isHere(x.p) ? 'here' : 'away'))))));
    const sent = msgs.some((m) => m[0] === me());
    once.textContent = L('once');
    once.hidden = sent || off;
    log.hidden = !msgs.length && !off;
    log.replaceChildren(...msgs.map(([p, text, , other]) => {
      const x = them.find((y) => y.p === p);
      return el('p', { class: x ? null : 'mine' }, x && them.length > 1 && el('small', null, nameOf(x)), text, x && other?.[opts.lang()] && el('span', { class: 'other' }, other[opts.lang()]));
    }), off ? el('p', { class: 'info' }, L('off')) : sent && msgs.length === 1 ? el('p', { class: 'info' }, L('yet')) : '');
    if ((sent || off) && document.activeElement === input) input.blur(); // puts the keyboard away
    form.hidden = sent || off;
    input.placeholder = L('ph');
    input.setAttribute('aria-label', L('ph'));
    go.textContent = L('send');
    small.classList.toggle('bad', bad && !sent);
    small.textContent = bad && !sent ? L('bad') : L('private', { n: them.length + 1 });
  }

  input.addEventListener('input', () => { if (bad) { bad = false; draw(); } });

  const ask = () => { if (live.connected && me()) live.emit('pair'); };
  live.on('me', () => { if (wanted) ask(); });
  live.on('pair', (x) => {
    const was = !!state?.with;
    state = x;
    draw();
    if (!x) letGo(); // no match to wait for
    else if (!was) found();
  });
  live.on('unsaid', () => { bad = true; go.disabled = false; draw(); input.focus(); });
  live.on('said', (m) => {
    if (!state?.with) return;
    state.msgs.push(m);
    const mine = m[0] === me();
    if (mine) input.value = '';
    draw();
    if (mine) box.closest('.card')?.scrollTo({ top: 0, behavior: 'smooth' });
    else if (document.activeElement === input) input.scrollIntoView({ block: 'nearest' }); // it was pushed down
  });
  live.on('crowd', () => { if (state?.with && box.isConnected) draw(); });

  window.WRAP_PAIR = {
    box,
    start(o) { opts = o; draw(); },
    // The show just ended in front of this person.
    hold() {
      if (state?.with || !live.connected) return;
      clearTimeout(holding);
      holding = setTimeout(letGo, HOLD);
      hold.replaceChildren(el('h1', { class: 'slam' }, L('hold').split('\n').map((x, i) => el('span', { style: `--i:${i}` }, x))));
      hold.classList.remove('gone');
      hold.hidden = false;
      document.dispatchEvent(new CustomEvent('wrap:hold')); // for fx.js
    },
    // The results came up: get into the draw, or read what is there.
    ask() { wanted = true; if (!state?.with) ask(); },
    relang: draw,
    reset() { state = null; wanted = bad = false; input.value = ''; letGo(); draw(); },
  };
})();
