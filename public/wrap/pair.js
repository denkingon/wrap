// Your pair: whoever answered most like you, and a chat only you two see that is
// open for the last seconds of the card. One
// element is reused across redraws, so a half-typed message is never lost.
// Server side: src/pairs.js.
(function () {
  'use strict';
  const { el, t } = window.HV;
  const live = window.WRAP_LIVE;
  const MAX = 100; // same limit as src/pairs.js
  const KEY = 'hvwrap26:pair'; // the show this phone was paired in
  const LETTERS = ['P', 'B', 'R', 'T', 'H']; // same as the stamps
  const UI = {
    finding: { ja: '答えが似ている人を\nさがしています', en: 'Finding someone\nwho answered like you' },
    none: { ja: 'ペアのチャットは終わりました。', en: 'The pair chats have closed.' },
    title: { ja: 'あなたと答えが似ていた人', en: 'You two answered alike' },
    from: { ja: '{b}の人', en: 'Someone in {b}' },
    other: { ja: 'ほかの棟の人', en: 'Someone from elsewhere' },
    both: { ja: '2人とも', en: 'You both said' },
    three: { ja: '3人とも', en: 'All three said' },
    nothing: { ja: '同じ答えは、ひとつもなかった2人です。', en: 'Not one answer in common.' },
    here: { ja: 'いま見ています', en: 'Here now' },
    away: { ja: 'いまは見ていません', en: 'Not here right now' },
    private: { ja: '{n}人だけに見えます。1日で消えます。', en: 'Only the {n} of you can see this. Gone in a day.' },
    soon: { ja: 'このあと{s}秒だけ、\n話せます。', en: 'You get\n{s} seconds to talk.' },
    over: { ja: '時間になりました。', en: 'Time’s up.' },
    ph: { ja: 'メッセージ', en: 'Message' },
    send: { ja: '送る', en: 'Send' },
    leave: { ja: '抜ける', en: 'Leave' },
    sure: { ja: 'もう一度押すと抜けます', en: 'Tap again to leave' },
    left: { ja: 'チャットから抜けました。', en: 'You left this chat.' },
    gone: { ja: '相手がチャットから抜けました。', en: 'The other person left.' },
    off: { ja: 'チャットは止まっています。', en: 'The chat is paused.' },
    lost: { ja: 'つながっていません。つながったら送れます。', en: 'Not connected. Try again in a moment.' },
  };
  // One tap says hello, so nobody has to think of a first line.
  const HELLO = [
    { ja: 'はじめまして！', en: 'Nice to meet you!' },
    { ja: 'どこに住んでる？', en: 'Where do you live?' },
    { ja: '来年、一緒にやろう！', en: 'Let’s do it together next year!' },
  ];
  let opts = null, state = null, wanted = false, sure = null;
  let phase = 'over', secs = 0; // 'meet', then 'talk', then 'over'; and how long the talk lasts
  const L = (k, v = {}) => t(UI[k], opts.lang()).replace(/\{(\w+)\}/g, (_, n) => v[n]);
  const me = () => window.WRAP_CROWD.me.p;

  const who = el('div', { class: 'who' });
  const both = el('div', { class: 'both' });
  const log = el('div', { class: 'log', role: 'log', 'aria-live': 'polite' });
  const hello = el('div', { class: 'hello' });
  const input = el('input', { type: 'text', enterkeyhint: 'send', autocomplete: 'off', maxlength: MAX });
  const go = el('button', { type: 'submit', onpointerdown: (ev) => ev.preventDefault() }); // keeps the keyboard open
  const form = el('form', { class: 'line-in', onsubmit: (ev) => { ev.preventDefault(); if (say(input.value)) input.value = ''; } }, input, go);
  const soon = el('p', { class: 'soon' });
  const small = el('small');
  const leave = el('button', { type: 'button', onclick: bye });
  const foot = el('div', { class: 'foot' }, small, leave);
  const finding = el('div', { class: 'finding', role: 'status' }, el('div', { class: 'two', 'aria-hidden': 'true' }, el('i'), el('i')), el('h2'));
  const box = el('div', { class: 'pairbox' }, finding, who, both, soon, log, hello, form, foot);

  function say(text) {
    text = text.trim();
    if (!text) return false;
    if (!live.connected) { small.textContent = L('lost'); return false; }
    live.emit('say', text);
    return true;
  }
  function bye() {
    if (!sure) {
      leave.textContent = L('sure');
      sure = setTimeout(() => { sure = null; draw(); }, 3500);
      return;
    }
    clearTimeout(sure);
    sure = null;
    live.emit('bye');
  }
  const color = (b) => opts.buildings[b]?.color;
  const nameOf = (x) => x.name || (x.b < 4 ? L('from', { b: t(opts.buildings[x.b], opts.lang()) }) : L('other'));
  const bottom = () => { log.scrollTop = log.scrollHeight; };

  function bubble([p, text], prev) {
    const x = state.with.find((y) => y.p === p);
    return el('p', { class: p === me() ? 'mine' : null, style: x ? `--c:${color(x.b)}` : null },
      x && state.with.length > 1 && prev?.[0] !== p && el('small', null, nameOf(x)), text);
  }
  function draw() {
    if (!opts) return;
    const on = !!state?.with;
    finding.hidden = on;
    for (const n of [who, both, soon, log, hello, form, foot]) n.hidden = !on;
    finding.classList.toggle('none', state === false);
    finding.lastChild.textContent = L(state === false ? 'none' : 'finding');
    if (!on) return;
    const { with: them, msgs, left } = state;
    who.replaceChildren(el('p', { class: 'kicker' }, L('title')), ...them.map((x) => el('div', { class: 'person' },
      el('b', { style: `--c:${color(x.b)}` }, LETTERS[x.b]),
      el('span', null, el('strong', null, nameOf(x)), el('small', { class: window.WRAP_CROWD.isHere(x.p) ? 'here' : null }, L(window.WRAP_CROWD.isHere(x.p) ? 'here' : 'away'))))));
    const same = [...state.q.map(opts.answerText), ...state.w.map(([id, text]) => window.WRAP_WRITE.full(id, text))].filter(Boolean).slice(0, 6);
    both.replaceChildren(el('small', null, L(!same.length ? 'nothing' : them.length > 1 ? 'three' : 'both')), ...same.map((x) => el('span', null, x)));
    log.replaceChildren(...msgs.map((m, i) => bubble(m, msgs[i - 1])));
    const out = left.includes(me());
    const alone = them.every((x) => left.includes(x.p));
    const over = phase === 'over';
    const shut = state.off || out || alone || over;
    box.classList.toggle('meet', phase === 'meet');
    soon.hidden = phase !== 'meet';
    soon.textContent = L('soon', { s: secs });
    log.hidden = foot.hidden = phase === 'meet';
    if (shut) log.append(el('p', { class: 'info' }, L(state.off ? 'off' : out ? 'left' : over ? 'over' : 'gone')));
    if (shut && document.activeElement === input) input.blur(); // puts the keyboard away
    form.hidden = shut || phase !== 'talk';
    hello.hidden = form.hidden || msgs.some((m) => m[0] === me());
    hello.replaceChildren(...HELLO.map((x) => el('button', { type: 'button', onclick: () => say(t(x, opts.lang())) }, t(x, opts.lang()))));
    input.placeholder = L('ph');
    input.setAttribute('aria-label', L('ph'));
    go.textContent = L('send');
    small.textContent = L('private', { n: them.length + 1 });
    leave.hidden = out || over;
    if (!sure) leave.textContent = L('leave');
    bottom();
    requestAnimationFrame(bottom);
  }

  const ask = () => { if (live.connected && me()) live.emit('pair'); };
  live.on('me', () => { if (wanted) ask(); });
  live.on('pair', (x) => {
    if (!opts) return;
    const was = !!state?.with;
    state = x === null ? false : x;
    if (state.with) try { localStorage.setItem(KEY, String(state.run)); } catch { /* private mode */ }
    draw();
    if (was !== !!state.with) opts.onNews();
  });
  live.on('said', (m) => {
    if (!state?.with) return;
    state.msgs.push(m);
    draw();
    small.textContent = L('private', { n: state.with.length + 1 });
  });
  live.on('crowd', () => { if (state?.with && box.isConnected) draw(); });

  window.WRAP_PAIR = {
    box, bottom,
    start(o) {
      opts = o;
      try { wanted = !!localStorage.getItem(KEY); } catch { /* private mode */ }
      draw();
      if (wanted) ask();
    },
    // The card came up: get into the draw, or read what is there.
    ask() { wanted = true; if (!state?.with) ask(); requestAnimationFrame(bottom); },
    has: () => !!state?.with,
    // Called by the show's clock.
    at(now, ms) { if (now === phase) return; phase = now; secs = Math.round(ms / 1000); draw(); },
    relang: draw,
    reset() { state = null; wanted = false; input.value = ''; try { localStorage.removeItem(KEY); } catch { /* private mode */ } draw(); },
  };
})();
