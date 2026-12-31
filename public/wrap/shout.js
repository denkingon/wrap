// Remarks under a quiz's result: a few to tap and a line to write your own. They
// run past on every phone, the newest at the bottom. The winner of the number
// game (champ.js) has others to tap and a longer line. One element per question is
// reused, so a half-typed remark is never lost. Server side: src/shouts.js.
(function () {
  'use strict';
  const { el, t } = window.HV;
  const live = window.WRAP_LIVE, crowd = window.WRAP_CROWD;
  const MAX = 20; // same limit as src/shouts.js, where a card can have its own (chars)
  const SHOWN = 40;
  const UI = {
    ph: { ja: 'チャット', en: 'Chat' },
    send: { ja: '送る', en: 'Send' },
    win: { ja: '感想', en: 'Your thoughts' },
  };
  let opts = null;
  const qs = new Map();

  function question({ id, shouts, says = [], chars }) {
    const quick = [...shouts, ...says];
    const rows = new Map(); // n -> element
    const latest = new Map(); // p -> their last one
    let won = false; // this phone has won, watch = whom to tell about new ones
    let watch = null;
    const log = el('div', { class: 'stream', role: 'log', 'aria-live': 'off' });
    const taps = quick.map((x) => el('button', { type: 'button', onclick: (ev) => { send(x.ja, ev.currentTarget); } }));
    const input = el('input', { type: 'text', enterkeyhint: 'send', autocomplete: 'off', maxlength: MAX });
    const go = el('button', { type: 'submit', onpointerdown: (ev) => ev.preventDefault() }); // keeps the keyboard open
    const form = el('form', { class: 'line-in', onsubmit: (ev) => { ev.preventDefault(); if (input.value.trim()) send(input.value, go); } }, input, go);
    const box = el('div', { class: 'shouts' }, log, el('div', { class: 'taps' }, taps), form);
    const dress = () => { taps.forEach((b, i) => { b.hidden = (i >= shouts.length) !== won; }); input.maxLength = won ? chars || MAX : MAX; };
    dress();
    let typed = null; // sent from the line, not yet answered

    function send(text, b) {
      if (!live.connected) return;
      if (b === go) typed = text;
      live.emit('shout', id, text);
      b.disabled = true;
      setTimeout(() => { b.disabled = false; }, 500); // the server wants a short pause
    }
    function relang() {
      const lang = opts.lang();
      taps.forEach((b, i) => { b.textContent = t(quick[i], lang); });
      input.placeholder = t(won ? UI.win : UI.ph, lang);
      input.setAttribute('aria-label', input.placeholder);
      go.textContent = t(UI.send, lang);
      for (const n of rows.values()) n.lastChild.textContent = say(n);
    }
    // The ones to tap are sent in Japanese and shown in either language.
    // What people wrote comes a second time, with a translation.
    const say = ({ text, other }) => { const q = quick.find((x) => x.ja === text); return q ? t(q, opts.lang()) : other?.[opts.lang()] || text; };

    return {
      box, relang,
      crown(on, fn) { won = on; watch = fn; dress(); relang(); },
      last: (p) => { const row = latest.get(p); return row && { text: say(row) }; },
      busy: () => document.activeElement === input,
      got(all) {
        for (const [n, p, b, text, other] of all) {
          if (text === null) { for (const [who, row] of latest) if (row.n === n) latest.delete(who); rows.get(n)?.remove(); rows.delete(n); continue; }
          if (rows.has(n)) { const row = rows.get(n); if (other) { row.other = other; row.lastChild.textContent = say(row); } continue; }
          const name = p === crowd.me.p ? crowd.me.name : crowd.nameOf(p);
          const row = el('p', { class: p === crowd.me.p ? 'mine' : null, style: `--c:${opts.buildings[b]?.color}` }, name && el('small', null, name), el('span', null, say({ text, other })));
          Object.assign(row, { n, text, other });
          rows.set(n, row);
          latest.set(p, row);
          log.prepend(row); // the box is upside down, so it stays at the newest one
        }
        while (rows.size > SHOWN) { const [n, row] = rows.entries().next().value; row.remove(); rows.delete(n); }
        watch?.();
      },
      answered(ok) {
        if (typed === null) return;
        if (ok && input.value === typed) input.value = '';
        if (!ok) { form.classList.remove('nope'); void form.offsetWidth; form.classList.add('nope'); }
        typed = null;
      },
      reset() { for (const n of rows.values()) n.remove(); rows.clear(); latest.clear(); input.value = ''; typed = null; },
    };
  }

  const ask = () => { if (qs.size && live.connected && crowd.me.p) live.emit('shouts'); };
  live.on('me', ask);
  live.on('shouts', (id, rows) => qs.get(id)?.got(rows));
  live.on('shouted', (id, ok) => qs.get(id)?.answered(ok));

  window.WRAP_SHOUT = {
    // o: { cards, lang(), buildings }
    start(o) {
      opts = o;
      for (const c of o.cards) if (c.shouts) qs.set(c.id, question(c));
      this.relang();
      ask();
    },
    box: (id) => qs.get(id)?.box,
    busy: (id) => !!qs.get(id)?.busy(),
    // Whether this phone won, and whom to tell when there is something new.
    crown: (id, on, fn) => qs.get(id)?.crown(on, fn),
    last: (id, p) => qs.get(id)?.last(p),
    relang() { for (const q of qs.values()) q.relang(); },
    reset() { for (const q of qs.values()) q.reset(); },
  };
})();
