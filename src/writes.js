'use strict';
// Questions people answer by writing: cards of type "write", and polls or maps with
// a choice that has "write": true, for those who pick it. Everyone taps as
// many ideas as they like and can write their own, which then shows up on every
// phone for others to tap. Kept per phone under its public number (src/crowd.js).
//
// Events:  write   phone -> server  question, [texts] (all of that phone's), or null to ask
//          wrote   server -> that phone  question, [texts]
//          writes  server -> phones  { question: [[text, people, { ja, en }]] }, in the order they
//                  appeared. The third only once it is translated (src/words.js).
const { clean, keyOf } = require('./text');
const { rude } = require('./rude');

const PREFIX = 'write:'; // write:<question>:<p>
const HIDDEN = 'writesHidden';
const MAX_CHARS = 16;
const MAX_EACH = 20; // from one phone
const MAX_LIST = 60; // sent to the phones

class Question {
  // ideas: [{ ja, en }]. They are sent and counted in Japanese.
  constructor(ideas) {
    this.stock = new Map((ideas || []).map((x, i) => [keyOf(x.ja), { text: x.ja, i }]));
    this.people = new Map(); // p -> [texts]
    this.hidden = new Set(); // keys removed in /admin
    this.born = new Map(); // key -> { text, i }, in the order they appeared
  }
  // Remembers a new one. Returns the spelling that everyone sees.
  note(text) {
    const key = keyOf(text);
    if (this.stock.has(key)) return this.stock.get(key).text;
    if (!this.born.has(key)) this.born.set(key, { text, i: this.stock.size + this.born.size });
    return this.born.get(key).text;
  }
  ranked() {
    const n = new Map([...this.stock.keys()].map((k) => [k, 0]));
    for (const texts of this.people.values()) for (const t of texts) { const k = keyOf(t); n.set(k, (n.get(k) || 0) + 1); }
    return [...n].map(([key, count]) => ({ key, ...(this.stock.get(key) || this.born.get(key)), n: count, hidden: this.hidden.has(key) }))
      .sort((a, b) => b.n - a.n || a.i - b.i);
  }
  list() { return this.ranked().filter((w) => !w.hidden).slice(0, MAX_LIST).sort((a, b) => a.i - b.i).map((w) => [w.text, w.n]); }
}

class Writes {
  constructor({ room, store, cards, words, every = 800, maxPeople = 3000 }) {
    Object.assign(this, { room, store, words, every, maxPeople });
    this.qs = new Map(cards.flatMap((c) => (c.also ? [c, c.also] : [c])).filter((c) => c.type === 'write' || (c.choices || c.places)?.some((x) => x.write)).map((c) => [c.id, new Question(c.ideas)]));
    this.news = new Set(); // questions to send out
    this.timer = null;
    room.on('write', (conn, id, texts) => this.set(conn, id, texts));
  }

  // entries: ["<question>:<p>", texts]
  load(entries, hidden) {
    for (const [k, texts] of entries) {
      const at = k.lastIndexOf(':');
      const q = this.qs.get(k.slice(0, at));
      if (q) { q.people.set(k.slice(at + 1), texts); texts.forEach((t) => q.note(t)); }
    }
    for (const [id, keys] of Object.entries(hidden || {})) if (this.qs.has(id)) this.qs.get(id).hidden = new Set(keys);
  }

  set(conn, id, texts) {
    const p = conn.tag?.p;
    const q = this.qs.get(id);
    if (!p || !q) return;
    if (Array.isArray(texts) && texts.length <= MAX_EACH && (q.people.has(p) || q.people.size < this.maxPeople)) {
      const mine = new Map();
      for (const x of texts) { const s = clean(x, MAX_CHARS); if (s && !q.hidden.has(keyOf(s)) && !rude(s)) mine.set(keyOf(s), s); }
      const list = [...mine.values()].map((t) => q.note(t));
      q.people.set(p, list);
      this.store.put(PREFIX + id + ':' + p, list);
      for (const t of list) if (!q.stock.has(keyOf(t))) this.words?.want(id, t);
      this.tell(id);
    }
    conn.emit('wrote', id, q.people.get(p) || []);
    if (!Array.isArray(texts)) conn.emit('writes', { [id]: this.list(id) });
  }
  list(id) { return this.qs.get(id).list().map(([text, n]) => { const x = this.words?.get(id, text); return x ? [text, n, x] : [text, n]; }); }

  tell(id) {
    this.news.add(id);
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.room.broadcast('writes', Object.fromEntries([...this.news].map((x) => [x, this.list(x)])));
      this.news.clear();
    }, this.every);
    this.timer.unref?.();
  }
  translated(id) { if (this.qs.has(id)) this.tell(id); }
  stop() { clearTimeout(this.timer); this.timer = null; }

  async clear() {
    const gone = [];
    for (const [id, q] of this.qs) {
      for (const p of q.people.keys()) gone.push(this.store.delete(PREFIX + id + ':' + p));
      q.people.clear();
      q.born.clear();
      this.tell(id);
    }
    await Promise.all(gone);
  }

  // From /admin, after the key was checked. Returns [status, json].
  async admin(b) {
    const q = this.qs.get(b?.id);
    if ((b?.action === 'hide' || b?.action === 'show') && q && typeof b.key === 'string' && b.key.length <= 100) {
      if (b.action === 'hide') q.hidden.add(b.key); else q.hidden.delete(b.key);
      await this.store.put(HIDDEN, Object.fromEntries([...this.qs].map(([id, x]) => [id, [...x.hidden]])));
      this.tell(b.id);
    } else if (b?.action !== 'list') return [400, { error: 'bad request' }];
    return [200, [...this.qs].map(([id, x]) => ({ id, people: x.people.size, list: x.ranked().filter((w) => w.n || w.hidden).map(({ key, text, n, hidden }) => ({ key, text, n, hidden })) }))];
  }
}

module.exports = { Writes, PREFIX, HIDDEN, MAX_CHARS, MAX_EACH };
