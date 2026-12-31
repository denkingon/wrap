// Coming in: pick a building and, if you like, a nickname. Keeps the list of
// who is here for the waiting screen and the stamps. Opens the page's one
// realtime connection, window.WRAP_LIVE. Server side: src/crowd.js.
(function () {
  'use strict';
  const { el, t } = window.HV;
  const live = window.WRAP_LIVE = window.io({ path: '/api/wrap/ws' });
  const UI = {
    name: { ja: 'ニックネーム（なくてもOK）', en: 'Nickname (optional)' },
    hint: { ja: '10文字まで。みんなの画面に出ます。', en: 'Up to 10 letters. Everyone will see it.' },
    enter: { ja: '入る', en: 'Come in' },
    save: { ja: '決定', en: 'Save' },
    anew: { ja: 'もう一度ニックネーム入れてもらってもいいですか？', en: 'Could you enter your nickname one more time?' },
    bad: { ja: 'この名前は使えません。書き直してください。', en: "This name can't be used. Please change it." },
    you: { ja: 'あなた', en: 'You' },
    three: { ja: '同じ棟の3人でいっしょに押すと、でかくなる。', en: 'Tap it together, three of you, and it gets huge.' },
    why: { ja: '選んだ棟の絵と色で、みんなの画面に出ます。', en: 'You’ll appear on everyone’s screen as this.' },
    more: { ja: 'ほか{n}人', en: '+{n} more' },
    here: { ja: '{n}人', en: '{n}' },
    hereLabel: { ja: 'いま見ている人 {n}人', en: '{n} watching now' },
    total: { ja: ['合計', '人'], en: ['', ' total'] },
  };
  const NAME_MAX = 10; // same as src/crowd.js
  const app = document.getElementById('app');
  const stage = document.getElementById('stage');
  const count = document.getElementById('watching');
  const people = new Map(); // p -> { b, name }
  const chips = new Map(); // p -> element
  const box = el('div', { id: 'crowd' });
  const mine = el('button', { class: 'chip mine', onclick: () => gate(true) });
  const more = el('span', { class: 'chip more', hidden: true });
  const team = el('p', { class: 'team', hidden: true }); // your building, and how many of you there are
  // How many have come in altogether: next to your own name, and at the entrance.
  const sum = el('p', { class: 'total', hidden: true }), sumAtDoor = el('p', { class: 'total', hidden: true });
  let total = 0;
  function drawTotal(pop) {
    if (!opts) return;
    const [a, z] = UI.total[opts.lang()] || UI.total.en;
    for (const n of [sum, sumAtDoor]) {
      n.hidden = !total;
      n.replaceChildren(...[a && el('small', null, a), el('b', null, String(total)), el('small', null, z)].filter(Boolean));
      if (pop) n.animate?.([{ transform: 'scale(1.25)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2, 1.6, .35, 1)' });
    }
  }
  box.append(mine, sum, team, more);
  // As many as fit in five lines (three on a short phone); the rest become a number.
  let fitting = false;
  function fit() {
    if (fitting) return;
    fitting = true;
    requestAnimationFrame(() => {
      fitting = false;
      if (!box.isConnected || !opts) return;
      const all = [...box.children].filter((n) => n !== more && n !== mine && n !== sum && n !== team);
      for (const n of all) n.hidden = false;
      more.hidden = true;
      const limit = mine.offsetTop + mine.offsetHeight * (innerHeight > 640 ? 6.3 : 3.9);
      const low = (n) => n.offsetTop + n.offsetHeight > limit;
      let show = all.findIndex(low);
      if (show < 0) return;
      for (const n of all.slice(show)) n.hidden = true;
      more.hidden = false;
      const label = () => { more.textContent = L(UI.more).replace('{n}', all.length - show); };
      label();
      while (show > 0 && low(more)) { all[--show].hidden = true; label(); }
    });
  }
  new ResizeObserver(fit).observe(box);
  const me = { p: null, b: undefined, name: '' };
  let opts = null, here = 0, sheet = null, first = true;

  const L = (x) => t(x, opts.lang());
  const NAME = 'hvwrap26:name', ASKED = 'hvwrap26:asked';
  try { me.name = localStorage.getItem(NAME) || ''; } catch { /* private mode */ }
  function keepName(v) { me.name = v; try { localStorage.setItem(NAME, v); } catch { /* private mode */ } }

  const join = () => { if (opts && me.b !== undefined && live.connected) live.emit('join', { id: opts.id, b: me.b, name: me.name }); };

  // ---------- who is here ----------
  function chip(p, x) {
    let n = chips.get(p);
    if (!n) {
      n = el('span', { class: 'chip' + (first ? '' : ' new') });
      chips.set(p, n);
      mine.after(n); // the newest is next to you
    }
    n.style.setProperty('--c', opts.buildings[x.b].color);
    n.textContent = x.name;
  }
  const everyone = () => { const all = [...people].map(([p, x]) => ({ b: x.b, name: p === me.p ? me.name : x.name, me: p === me.p })); if (me.b !== undefined && !people.has(me.p)) all.push({ b: me.b, name: me.name, me: true }); return all; };
  function drawTeam() {
    if (!opts || me.b === undefined) return;
    const n = everyone().filter((x) => x.b === me.b).length;
    team.hidden = n < 2;
    team.style.setProperty('--c', opts.buildings[me.b].color);
    team.replaceChildren(...[window.WRAP_SPICE?.svg(me.b), el('b', null, L(opts.buildings[me.b])), el('span', null, L(UI.here).replace('{n}', n)), n > 2 && me.b < 4 && el('small', null, L(UI.three))].filter(Boolean));
  }
  function drawMine() {
    if (!opts || me.b === undefined) return;
    drawTeam();
    mine.style.setProperty('--c', opts.buildings[me.b].color);
    mine.textContent = me.name || L(UI.you);
    mine.setAttribute('aria-label', `${mine.textContent} ✎`);
    fit();
  }
  live.on('crowd', ({ all, add, del }) => {
    if (!opts) return;
    if (all) { people.clear(); for (const n of chips.values()) n.remove(); chips.clear(); first = true; }
    for (const p of del) { people.delete(p); chips.get(p)?.remove(); chips.delete(p); }
    for (const [p, b, name] of add) {
      if (!opts.buildings[b]) continue;
      people.set(p, { b, name });
      if (p !== me.p) chip(p, { b, name });
    }
    first = false;
    drawTeam();
    fit();
  });
  live.on('me', (x) => { me.p = x.p; keepName(x.name); drawMine(); if (x.bad) refused(); else setTimeout(askName, 700); });
  let typed = '';
  function refused() {
    asked = false;
    try { localStorage.removeItem(ASKED); } catch { /* private mode */ }
    if (sheet || app.dataset.mode === 'live' || app.classList.contains('ten')) return;
    over(UI.bad);
  }
  // Someone who came in without a name is asked for it, once, while waiting. An
  // empty answer is fine. The show itself is never covered.
  let asked = false;
  try { asked = !!localStorage.getItem(ASKED); } catch { /* private mode */ }
  function wasAsked() { asked = true; try { localStorage.setItem(ASKED, '1'); } catch { /* private mode */ } }
  const quietTime = () => app.dataset.mode === 'wait' && !app.classList.contains('ten') && !app.classList.contains('ny');
  function askName() {
    if (asked || sheet || !me.p || me.name || !quietTime()) return;
    over(UI.anew);
  }
  function over(words) {
    gate(true, words);
    if (words === UI.bad) sheet.querySelector('input').value = typed;
    const n = sheet, watch = setInterval(() => { if (sheet !== n) clearInterval(watch); else if (app.dataset.mode === 'live' || app.classList.contains('ten')) shut(); }, 300);
  }
  // Who is at the door already sees who is in.
  const peek = () => { if (opts && me.b === undefined && live.connected) live.emit('peek'); };
  live.on('connect', () => { join(); peek(); });

  function drawHere() {
    count.hidden = !here;
    if (!here || !opts) return;
    count.textContent = L(UI.here).replace('{n}', here);
    count.setAttribute('aria-label', L(UI.hereLabel).replace('{n}', here));
  }

  // ---------- coming in ----------
  function gate(edit, anew) {
    if (sheet) return;
    let pick = me.b;
    const go = el('button', { class: 'go', disabled: pick === undefined }, L(edit ? UI.save : UI.enter));
    const input = el('input', { id: 'nick', type: 'text', maxlength: NAME_MAX * 2, autocomplete: 'off', enterkeyhint: 'done', 'aria-describedby': 'nickhint' });
    input.value = me.name;
    const list = edit ? null : el('div', { class: 'blds' }, opts.buildings.map((b, i) => el('button', { type: 'button', class: 'opt', 'aria-pressed': 'false', onclick: (ev) => {
      pick = i;
      for (const x of list.children) { x.classList.toggle('no', x !== ev.currentTarget); x.setAttribute('aria-pressed', String(x === ev.currentTarget)); }
      go.disabled = false;
    } }, el('b', { style: `background:${b.color}` }), el('span', null, L(b)))));
    const other = opts.lang() === 'ja' ? 'en' : 'ja';
    sheet = el('form', { id: 'gate', class: 'card black' + (anew ? ' anew' : '') },
      !edit && el('button', { type: 'button', class: 'swap', lang: other, onclick: () => { keepName(input.value); shut(); opts.setLang(other); gate(); } }, other === 'en' ? 'English' : '日本語'),
      el('div', { class: 'body' },
        !edit && el('h2', null, L(opts.title), el('small', null, L(UI.why))), !edit && sumAtDoor, list,
        anew && el('p', { class: 'anew' }, L(anew)),
        el('div', { class: 'nick' }, el('label', { for: 'nick' }, L(UI.name)), input, el('p', { class: 'note', id: 'nickhint' }, L(UI.hint)))),
      go);
    sheet.addEventListener('submit', (ev) => {
      ev.preventDefault();
      if (pick === undefined) return;
      keepName(typed = [...input.value.trim()].slice(0, NAME_MAX).join(''));
      const news = me.b === undefined;
      wasAsked();
      me.b = pick;
      join();
      shut();
      if (news) opts.onEnter(pick);
      changed();
    });
    stage.inert = true;
    app.append(sheet);
    if (edit && !anew) input.focus();
  }
  function shut() { sheet?.remove(); sheet = null; stage.inert = false; }

  const watchers = [];
  function changed() { drawMine(); drawHere(); drawTotal(); for (const fn of watchers) fn(); }

  window.WRAP_CROWD = {
    me, box,
    everyone, // [{ b, name, me }], whoever has come in, still there or not
    building: (b) => L(opts.buildings[b]),
    nameOf: (p) => people.get(p)?.name || '',
    buildingOf: (p) => (p === me.p ? me.b : people.get(p)?.b),
    isHere: (p) => people.has(p),
    all: () => [...people], // [[p, { b, name }]]
    onChange(fn) { watchers.push(fn); },
    here(n) { here = n; drawHere(); },
    total(n) { if (n === total) return; const more = total && n > total; total = n; drawTotal(more); fit(); },
    relang: changed,
    // o: { id, b, buildings, title, lang(), setLang(k), onEnter(b) }
    start(o) {
      opts = o;
      me.b = o.b;
      if (me.b === undefined) { gate(); peek(); } else join();
      changed();
    },
  };
})();
