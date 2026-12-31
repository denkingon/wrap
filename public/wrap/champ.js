// The number game's winner, shown to everyone and asked for a few words. What
// they say comes up large on every phone, while the others can tap or write
// their remarks below (shout.js). Server side: src/champ.js.
(function () {
  'use strict';
  const { el, t } = window.HV;
  const live = window.WRAP_LIVE, crowd = window.WRAP_CROWD, shouting = window.WRAP_SHOUT;
  const UI = {
    won: { ja: '優勝者はこの人！', en: 'And the winner is' },
    you: { ja: '優勝はあなた！', en: 'You won!' },
    from: { ja: '{b}の人', en: 'Someone in {b}' },
    other: { ja: 'ほかの棟の人', en: 'Someone from elsewhere' },
    none: { ja: '全員失格です。', en: 'Everyone is disqualified.' },
    ask: { ja: '優勝\u200bおめでとう\u200bございます！\n今の気持ちを\u200b聞きたいです。', en: 'Congratulations!\nHow do you feel right now?' },
  };
  let opts = null, c = null, won = null, timer = null, ticking = null, left = () => 0, said = null, since = 0;
  const num = el('div', { class: 'num' });
  const label = el('p', { class: 'kicker' });
  const who = el('strong');
  const prize = el('p', { class: 'prize' });
  const top = el('div', { class: 'crown' }, num, el('div', null, label, who, prize));
  const words = el('p', { class: 'says' });
  const count = el('b', { 'aria-hidden': 'true' });
  // Someone with a microphone asks, until the winner answers.
  const face = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  face.setAttribute('viewBox', '0 0 200 200');
  face.setAttribute('aria-hidden', 'true');
  face.innerHTML = window.WRAP_ICONS.reporter; // our own static drawing
  const line = el('span');
  const reporter = el('div', { class: 'reporter' }, face, el('p', null, line, count));
  const box = el('div', { class: 'body reveal' }, top, reporter, words);

  // Until the server says who it is. Whoever asks first makes it tell everyone.
  function ask(after = 0) {
    clearTimeout(timer);
    timer = setTimeout(() => { if (won) return; if (live.connected) live.emit('champ'); ask(1500); }, after);
  }
  function name() {
    if (won.p === crowd.me.p) return crowd.me.name;
    const b = opts.buildings[won.b];
    return crowd.nameOf(won.p) || (b.id === 'other' ? t(UI.other, opts.lang()) : t(UI.from, opts.lang()).replace('{b}', t(b, opts.lang())));
  }
  function paint() {
    if (!opts || !c) return;
    const lang = opts.lang(), mine = !!won && won.p === crowd.me.p && !!won.n;
    box.classList.toggle('none', !!won && !won.n);
    box.classList.toggle('me', mine);
    num.hidden = !won?.n;
    num.textContent = won?.n || '';
    label.textContent = won?.n ? t(mine ? UI.you : UI.won, lang) : '';
    who.textContent = !won ? '…' : won.n ? name() : t(UI.none, lang);
    top.style.setProperty('--c', won?.n ? opts.buildings[won.b]?.color : 'transparent');
    prize.textContent = won?.n && c.prize ? t(c.prize, lang) : '';
    prize.hidden = !prize.textContent;
    const got = won?.n ? shouting.last(c.id, won.p) : null;
    words.hidden = !got;
    reporter.hidden = !won?.n || !!got;
    line.textContent = t(UI.ask, lang);
    words.classList.toggle('got', !!got);
    if (got) words.textContent = got.text;
    if (got) words.style.setProperty('--n', Array.from(got.text).reduce((n, x) => n + (x < '\u0300' ? .6 : 1), 0).toFixed(1)); // as large as fits on a line
    if (got && got.text !== said && box.isConnected) {
      words.style.animation = 'none';
      void words.offsetWidth; // starts it again
      words.style.animation = '';
      document.dispatchEvent(new CustomEvent('wrap:says', { detail: { node: words, mine } })); // for fx.js
    }
    said = got ? got.text : null;
  }
  function tick() {
    const s = Math.ceil(left() / 1000);
    count.textContent = s > 0 ? s : '';
    if (!box.isConnected || s <= 0) { clearInterval(ticking); ticking = null; }
  }
  live.on('champ', (x) => {
    if (!won) since = Date.now();
    won = x;
    clearTimeout(timer);
    if (c) shouting.crown(c.id, !!x.n && x.p === crowd.me.p, paint);
    paint();
    opts?.changed();
  });
  for (const e of ['crowd', 'me']) live.on(e, () => { if (won && box.isConnected) paint(); });

  window.WRAP_CHAMP = {
    get won() { return won; }, // { n, p, b }, once the server has said it
    get since() { return since; }, // when it did
    // o: { cards, lang(), buildings, changed(): the winner is known }
    start(o) {
      opts = o;
      c = o.cards.find((x) => x.type === 'champ');
      if (!c) return;
      shouting.crown(c.id, false, paint);
      box.append(shouting.box(c.id));
    },
    // The time to pick is up: the winner is known in a moment.
    soon() { if (c) { this.reset(); ask(3000 + Math.random() * 1500); } },
    // ms: how long the card still stays
    box(ms) {
      left = ms;
      if (!won) ask();
      paint();
      queueMicrotask(tick);
      ticking = ticking || setInterval(tick, 250);
      return box;
    },
    relang: paint,
    reset() { won = null; said = null; clearTimeout(timer); if (c) shouting.crown(c.id, false, paint); },
  };
})();
