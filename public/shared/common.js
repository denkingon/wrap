// Shared helpers for host, player and remote pages.
(function () {
  'use strict';

  // L = string | {ja, en}
  function t(l, lang) {
    if (l == null) return '';
    if (typeof l === 'string' || typeof l === 'number') return String(l);
    return (lang && l[lang]) || l.ja || l.en || '';
  }

  // Both languages, for the projector. Returns [primary, secondary|null].
  function both(l) {
    if (l == null) return ['', null];
    if (typeof l === 'string' || typeof l === 'number') return [String(l), null];
    const ja = l.ja || '';
    const en = l.en || '';
    if (ja && en && ja !== en) return [ja, en];
    return [ja || en, null];
  }

  function el(tag, attrs, ...children) {
    const n = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') n.className = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(n.style, v);
        else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
        else n.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const c of children.flat()) {
      if (c == null || c === false) continue;
      n.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return n;
  }

  // Bilingual block: big primary line, smaller secondary line.
  function bi(l, cls) {
    const [a, b] = both(l);
    return el('div', { class: 'bi ' + (cls || '') }, el('div', { class: 'bi-main' }, a), b ? el('div', { class: 'bi-sub' }, b) : null);
  }

  // Server-clock offset so countdowns agree across devices.
  let offset = 0;
  function syncClock(serverNow) {
    if (typeof serverNow === 'number') offset = serverNow - Date.now();
  }
  function now() {
    return Date.now() + offset;
  }

  const CHOICE_COLORS = ['#ff4d6d', '#3a86ff', '#ffbe0b', '#2ec4b6', '#9b5de5', '#fb5607'];
  const CHOICE_MARKS = ['A', 'B', 'C', 'D', 'E', 'F'];

  function buildingOf(buildings, id) {
    return (buildings || []).find((b) => b.id === id) || { id, ja: id, en: id, color: '#999' };
  }

  function fmt(n) {
    return typeof n === 'number' ? n.toLocaleString('en-US') : n;
  }

  window.HV = { t, both, el, bi, syncClock, now, CHOICE_COLORS, CHOICE_MARKS, buildingOf, fmt };
})();
