// A card of type "unsent": the night one phone took back message after message.
// LINE's own line comes up again and again, faster and faster, and then what
// people wrote back. Only the wording of the chat, and nobody's name.
(function () {
  'use strict';
  const LINE = 52, REPLY = 66, FIRST = 500, BREAK = 1000, BEAT = 500; // px, px, ms, ms, ms (the music's)

  // When each one comes up, in ms from the start of the card. The last reply waits a little longer.
  function times(lines, replies, pause = 0) {
    const at = [];
    let t = FIRST;
    for (let i = 0; i < lines; i++) { at.push(t); t += Math.max(95, 900 * 0.72 ** i); }
    t = Math.ceil((t + BREAK) / BEAT) * BEAT;
    for (let i = 0; i < replies; i++) { if (i && i === replies - 1) t += pause; at.push(t); t += BEAT; }
    return at.map(Math.round);
  }

  // since: how long the card has been up already, as it can be drawn again.
  function box(c, L, since, still) {
    const { el } = window.HV;
    const says = c.replies ? c.replies.says : [], clocks = [];
    const items = c.runs.flatMap((r) => Array.from({ length: r.n }, () => { clocks.push(r.at); return el('p', { class: 'gone' }, el('span', null, L(c.text))); }))
      .concat(says.map((x) => { clocks.push(c.replies.at); return el('p', { class: 'said' + (x.same ? ' same' : '') }, el('i', { 'aria-hidden': 'true' }), el('span', null, L(x))); }));
    const at = times(items.length - says.length, says.length, c.replies?.pause), end = at.at(-1) + 400;
    const clock = el('b', null, clocks[0]);
    const list = el('div', { class: 'list' }, items);
    items.forEach((n, i) => { n.dataset.at = at[i]; });
    // The list hangs under the bottom edge and is pulled up one item at a time.
    let y = 0;
    const steps = [{ transform: 'translateY(0)', offset: 0 }];
    items.forEach((n, i) => {
      const next = at[i + 1] ?? end, h = n.classList.contains('said') ? REPLY : LINE;
      steps.push({ transform: `translateY(${-y}px)`, offset: at[i] / end, easing: 'cubic-bezier(.2, .8, .3, 1)' });
      y += h;
      steps.push({ transform: `translateY(${-y}px)`, offset: Math.min(next, at[i] + 170) / end });
    });
    steps.push({ transform: `translateY(${-y}px)`, offset: 1 }); // and there it stays
    if (still) list.style.transform = `translateY(${-y}px)`;
    else {
      list.animate(steps, { duration: end, delay: -since, fill: 'both' });
      items.forEach((n, i) => n.animate([{ opacity: 0, scale: n.classList.contains('said') ? '.3' : '.8' }, { opacity: 1, scale: '1' }], { duration: n.classList.contains('said') ? 260 : 150, delay: at[i] - since, easing: 'cubic-bezier(.2, 1.7, .35, 1)', fill: 'both' }));
    }
    clocks.forEach((x, i) => { if (x !== clocks[i - 1]) { if (still || at[i] <= since) clock.textContent = x; else setTimeout(() => { clock.textContent = x; }, at[i] - since); } });
    return el('div', { class: 'unsent' }, el('p', { class: 'when' }, el('span', null, c.day), clock), el('div', { class: 'room' }, list));
  }

  window.WRAP_UNSENT = { box, times };
})();
