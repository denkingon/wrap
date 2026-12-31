// When everyone watches together: which card is on screen, given the time since
// the start. Every phone works this out from the same start time, so nothing
// has to be pushed for the cards to change. Shared by the page and the server.
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.WRAP_TIMELINE = make();
})(typeof self === 'undefined' ? this : self, function () {
  'use strict';
  // Seconds per card. Questions have [time to answer, time to see the result].
  const SECS = {
    quiz: [18, 11], number: [24, 12], poll: [13, 10], map: [18, 12], write: [32, 12],
    start: 3, stat: 8, people: 9, tags: 9, farewell: 9, bow: 8, pair: 26,
  };
  const TALK = 20000; // ms: pairs can talk for the last part of their card, and never after it
  const FIXED = new Set(['pair']); // never stretched
  const TARGET = 480; // seconds for the whole show
  const MEDIA_SHARE = 0.21; // photos and videos take at most this much of it

  function build(cards, media, target) {
    target = target || TARGET;
    const parts = [];
    cards.forEach((c, i) => {
      if (c.type === 'photos') {
        (media || []).filter((x) => !x.finale).forEach((x, m) => parts.push({ i, m, phase: 'show', secs: x.secs, media: true }));
      } else if (c.type === 'finale') {
        const x = (media || []).find((y) => y.finale);
        if (x) parts.push({ i, phase: 'show', secs: x.secs, fixed: true }); // to the end, never squeezed
      } else if (SECS[c.type]) { // cover, building and results are outside the show
        const [ask, show] = Array.isArray(SECS[c.type]) ? SECS[c.type] : [0, SECS[c.type]];
        const fixed = FIXED.has(c.type);
        if (ask) parts.push({ i, phase: 'ask', secs: ask, fixed });
        if (show) parts.push({ i, phase: 'show', secs: show, fixed });
      }
    });
    // Whatever the number of photos, stretch or squeeze to about the target.
    const sum = (test) => parts.reduce((t, p) => t + (test(p) ? p.secs : 0), 0);
    const inMedia = sum((p) => p.media);
    const fixed = sum((p) => p.fixed);
    const mk = inMedia ? Math.min(1, (target * MEDIA_SHARE) / inMedia) : 1;
    const ck = Math.min(1.15, Math.max(0.8, (target - fixed - inMedia * mk) / sum((p) => !p.media && !p.fixed)));
    let at = 0;
    const steps = parts.map((p) => {
      // Even seconds, so that music at 120 beats a minute changes with the cards.
      const ms = p.fixed ? Math.ceil((p.secs - 0.1) / 2) * 2000 : Math.max(1, Math.round((p.secs * (p.media ? mk : ck)) / 2)) * 2000;
      const s = { i: p.i, m: p.m, phase: p.phase, from: at, to: at + ms };
      at = s.to;
      return s;
    });
    return { steps, total: at };
  }

  // k: 'none' (no start time), 'wait', 'live' or 'end'
  function at(line, startAt, now) {
    if (!startAt) return { k: 'none' };
    const e = now - startAt;
    if (e < 0) return { k: 'wait', left: -e };
    const s = line.steps.find((x) => e < x.to);
    return s ? { k: 'live', ...s, left: s.to - e } : { k: 'end' };
  }

  return { build, at, TALK };
});
