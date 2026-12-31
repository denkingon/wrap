'use strict';
// The phrase of the year: before the show each phone sends one word, and the
// words sent by the most people become the choices of the vote. The choices are
// fixed when the show starts, so that every phone has the same list and a vote
// (a place in that list) keeps its meaning.

const PREFIX = 'word:';
const LIST = 'finalists';
const HIDDEN = 'wordsHidden';
const MAX_CHARS = 14;
const MAX_CHOICES = 8;
const ENOUGH = 4; // fewer than this, and the stock phrases fill in ...
const FILL_TO = 5; // ... up to this many
const ID_RE = /^[A-Za-z0-9-]{16,40}$/;

// One line, no invisible or direction-changing characters. Null if unusable.
function clean(text) {
  if (typeof text !== 'string' || text.length > 200) return null;
  const s = text.normalize('NFC').replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, ' ').replace(/[\p{Cf}\p{Co}\p{Cn}\p{Cs}]/gu, (c) => (c === '\u200d' ? c : ''))
    .replace(/\p{M}{3,}/gu, '').replace(/\s+/g, ' ').trim();
  return s && Array.from(s).length <= MAX_CHARS && /[^\s\u200d]/u.test(s) ? s : null;
}

// Two spellings of the same word: width, case, kana and punctuation don't matter.
function keyOf(text) {
  const s = text.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  return s.replace(/[\s\p{P}\p{S}]/gu, '') || s.replace(/\s/g, '');
}

class Words {
  // store: { get, put, delete }, all async. fill: stock phrases, [{ ja, en }].
  constructor(store, fill, { maxPeople = 3000 } = {}) {
    Object.assign(this, { store, fill, maxPeople });
    this.sent = new Map(); // device id -> { text, at }
    this.hidden = new Set(); // keys removed in /admin
    this.finalists = null; // [{ key, text }], text is a string or { ja, en }
  }

  async load(entries) {
    for (const [id, v] of entries) this.sent.set(id, v);
    this.hidden = new Set((await this.store.get(HIDDEN)) || []);
    this.finalists = (await this.store.get(LIST)) || null;
  }

  async send(id, text) {
    if (typeof id !== 'string' || !ID_RE.test(id)) return { error: 'bad id' };
    if (this.finalists) return { error: 'closed' };
    const s = clean(text);
    if (!s) return { error: 'bad word' };
    if (!this.sent.has(id) && this.sent.size >= this.maxPeople) return { error: 'full' };
    const v = { text: s, at: Date.now() };
    this.sent.set(id, v);
    await this.store.put(PREFIX + id, v);
    return { word: s };
  }

  // Every different word: most people first, then the one sent earliest.
  // A stock phrase keeps its own spelling, which has an English version too.
  ranked() {
    const stock = new Map(this.fill.map((x) => [keyOf(x.ja), x]));
    const by = new Map();
    for (const { text, at } of [...this.sent.values()].sort((a, b) => a.at - b.at)) {
      const key = keyOf(text);
      const g = by.get(key);
      if (g) { g.n++; g.forms.set(text, (g.forms.get(text) || 0) + 1); } else by.set(key, { key, n: 1, at, forms: new Map([[text, 1]]) });
    }
    return [...by.values()].sort((a, b) => b.n - a.n || a.at - b.at)
      .map((g) => ({ key: g.key, n: g.n, text: stock.get(g.key) || [...g.forms].sort((a, b) => b[1] - a[1])[0][0], hidden: this.hidden.has(g.key) }));
  }

  async close() {
    if (this.finalists) return;
    const list = this.ranked().filter((w) => !w.hidden).slice(0, MAX_CHOICES).map(({ key, text }) => ({ key, text }));
    if (list.length < ENOUGH) {
      for (const text of this.fill) {
        const key = keyOf(text.ja);
        if (list.length < FILL_TO && !this.hidden.has(key) && !list.some((x) => x.key === key)) list.push({ key, text });
      }
    }
    this.finalists = list;
    await this.store.put(LIST, list);
  }

  async reopen() { this.finalists = null; await this.store.delete(LIST); }

  // Works during the show too: the place in the list stays, but empty.
  async hide(key, on) {
    if (typeof key !== 'string' || key.length > 100) return;
    if (on) this.hidden.add(key); else this.hidden.delete(key);
    await this.store.put(HIDDEN, [...this.hidden]);
  }

  async clear() {
    await Promise.all([...this.sent.keys()].map((id) => this.store.delete(PREFIX + id)));
    this.sent.clear();
    await this.reopen();
  }

  // Words to tap instead of writing one: what two or more people sent, then the
  // stock phrases. A word from a single person is not shown to anyone yet.
  ideas() {
    const list = this.ranked().filter((w) => !w.hidden && w.n > 1).slice(0, 5).map((w) => ({ key: w.key, text: w.text }));
    for (const text of this.fill) {
      const key = keyOf(text.ja);
      if (!this.hidden.has(key) && !list.some((x) => x.key === key)) list.push({ key, text });
    }
    return list.map((x) => x.text);
  }

  // What the phones get. null in the list = removed.
  choices() { return this.finalists && this.finalists.map((x) => (this.hidden.has(x.key) ? null : x.text)); }
  canVote(i) { return !!this.finalists?.[i] && !this.hidden.has(this.finalists[i].key); }
}

module.exports = { Words, clean, keyOf, PREFIX, MAX_CHARS, MAX_CHOICES };
