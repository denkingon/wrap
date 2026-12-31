// Questions people answer by writing: ideas to tap, and a line to write your
// own, which then appears on every phone. Each question has one element that is
// reused across redraws, so half-typed text is never lost. Server: src/writes.js.
(function () {
  'use strict';
  const { el, t } = window.HV;
  const live = window.WRAP_LIVE;
  const MAX = 16; // same limits as src/writes.js
  const MAX_EACH = 20;
  const KEY = 'hvwrap26:write:';
  const UI = {
    write: { ja: '自分で書く（16文字まで）', en: 'Write your own (max 16)' },
    what: { ja: '何する？', en: 'do what?' },
    add: { ja: '追加', en: 'Add' },
    long: { ja: '16文字までにしてください。', en: 'Please keep it to 16 letters.' },
    people: { ja: '{n}人', en: '{n}' },
  };
  let lang = () => 'ja';
  const L = (k) => t(UI[k], lang());
  const qs = new Map();
  // Ideas lie about: each has its own tilt and place, always the same one. All are one size, but for one marked "big".
  function strew(b, text) {
    let h = 7;
    for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
    const r = () => { h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; return (h >>> 8) / 16777216; };
    for (const [k, v] of Object.entries({ '--t': (r() * 18 - 9).toFixed(1) + 'deg', '--mx': Math.round(r() * 26) + 'px', '--y': Math.round(r() * 20 - 10) + 'px' })) b.style.setProperty(k, v);
  }

  // lead: optional words that every idea starts with. They are shown once, never sent.
  function question(id, ideas, lead) {
    const said = new Map(); // text -> { ja, en }
    let open = true, list = ideas.map((x) => [x.ja, 0]), mine = [], unanswered = 0, long = false;
    try { mine = JSON.parse(localStorage.getItem(KEY + id)) || []; } catch { /* nothing yet */ }
    // Ideas from content.json are counted in Japanese and shown in either language.
    // What people wrote comes with a translation a moment later.
    const say = (text) => { const idea = ideas.find((x) => x.ja === text); return idea ? t(idea, lang()) : said.get(text)?.[lang()] || text; };
    const big = (text) => !!ideas.find((x) => x.ja === text)?.big;
    const first = () => (lead ? t(lead, lang()) + (lang() === 'ja' ? '' : ' ') : '');
    const bare = (text) => { for (const x of Object.values(lead || {})) if (text.startsWith(x)) return text.slice(x.length).trim(); return text; };

    const input = el('input', { type: 'text', enterkeyhint: 'send', autocomplete: 'off', maxlength: 60 });
    const start = el('b', { hidden: !lead, 'aria-hidden': 'true' });
    const field = el('label', { class: 'field' }, start, input);
    const add = el('button', { type: 'submit', onpointerdown: (ev) => ev.preventDefault() }); // keeps the keyboard open
    const form = el('form', { class: 'line-in', onsubmit: (ev) => { ev.preventDefault(); write(); } }, field, add);
    const err = el('p', { class: 'err', role: 'status', hidden: true });
    const chips = el('div', { class: 'writes' });
    const wall = el('div', { class: 'writes wall' });
    const box = el('div', { class: 'writebox' }, form, err, chips, wall);
    const buttons = new Map(); // text -> button; they never change places under a finger

    const keep = () => { try { localStorage.setItem(KEY + id, JSON.stringify(mine)); } catch { /* private mode */ } };
    function send() {
      keep();
      if (live.connected) { unanswered++; live.emit('write', id, mine); }
      draw();
    }
    function toggle(text) {
      if (mine.includes(text)) mine = mine.filter((x) => x !== text);
      else if (mine.length < MAX_EACH) mine = [...mine, text];
      send();
    }
    function write() {
      const text = bare(input.value.trim());
      if (!text) return;
      long = Array.from(text).length > MAX;
      if (!long && mine.length < MAX_EACH) {
        input.value = '';
        if (!mine.includes(text)) { mine = [...mine, text]; send(); }
      }
      draw();
    }

    function draw() {
      form.hidden = chips.hidden = !open;
      wall.hidden = open;
      start.textContent = first();
      input.placeholder = L(lead ? 'what' : 'write');
      input.setAttribute('aria-label', first() + L('write'));
      add.textContent = L('add');
      err.hidden = !long || !open;
      err.textContent = L('long');
      const all = new Map(list);
      for (const x of mine) if (!all.has(x)) all.set(x, 1);
      if (open) {
        for (const [text, b] of buttons) if (!all.has(text)) { b.remove(); buttons.delete(text); }
        for (const [text, n] of all) {
          let b = buttons.get(text);
          if (!b) {
            b = el('button', { type: 'button', class: 'new', onclick: () => toggle(text) }, el('span'), el('small'));
            strew(b, text);
            if (big(text)) b.classList.add('big');
            buttons.set(text, b);
            chips.append(b);
          }
          b.setAttribute('aria-pressed', String(mine.includes(text)));
          b.firstChild.textContent = say(text);
          b.lastChild.textContent = n || '';
        }
      } else {
        const some = [...all].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
        const top = some[0]?.[1] || 1;
        wall.replaceChildren(lead && some.length ? el('p', { class: 'lead' }, first()) : '', ...some.map(([text, n], i) => el('span', { class: mine.includes(text) ? 'mine' : null, style: `--k:${big(text) ? Math.max(.5, n / top) : n / top};--i:${Math.min(i, 20)}` }, el('b', null, say(text), el('small', null, L('people').replace('{n}', n))))));
      }
    }
    draw();

    return {
      draw,
      box(isOpen) {
        if (open && !isOpen && input.value.trim()) write(); // time ran out while typing
        open = isOpen;
        draw();
        return box;
      },
      flush() { if (open && input.value.trim()) write(); },
      focus: () => input.focus(),
      list: () => list.filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([text, n]) => ({ text: first() + say(text), n, mine: mine.includes(text) })),
      hello() { unanswered = 0; if (mine.length) { unanswered++; live.emit('write', id, mine); } unanswered++; live.emit('write', id, null); },
      wrote(texts) {
        unanswered = Math.max(0, unanswered - 1);
        if (unanswered || JSON.stringify(texts) === JSON.stringify(mine)) return;
        mine = texts;
        keep();
        draw();
      },
      got(x) { list = x.map(([text, n]) => [text, n]); for (const [text, , other] of x) if (other) said.set(text, other); draw(); },
      reset() { mine = []; input.value = ''; long = false; if (window.WRAP_CROWD.me.p) send(); else { keep(); draw(); } },
    };
  }

  const hello = () => { if (live.connected && window.WRAP_CROWD.me.p) for (const q of qs.values()) q.hello(); };
  live.on('me', hello);
  live.on('wrote', (id, texts) => qs.get(id)?.wrote(texts));
  live.on('writes', (all) => { for (const [id, list] of Object.entries(all)) qs.get(id)?.got(list); });

  window.WRAP_WRITE = {
    start(o) {
      lang = o.lang;
      for (const c of o.cards.flatMap((x) => (x.also ? [x, x.also] : [x]))) if (c.type === 'write' || (c.choices || c.places)?.some((x) => x.write)) qs.set(c.id, question(c.id, c.ideas || [], c.lead));
      hello();
    },
    box: (id, open) => qs.get(id).box(open),
    flush: (id) => qs.get(id).flush(),
    focus: (id) => qs.get(id).focus(),
    list: (id) => qs.get(id).list(),
    relang() { for (const q of qs.values()) q.draw(); },
    reset() { for (const q of qs.values()) q.reset(); },
  };
})();
