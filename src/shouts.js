'use strict';
// Short remarks that everyone can throw in while a quiz's result is on screen:
// cards with "shouts" in content.json (the ones to tap), up to "chars" long. They
// run past on every phone like the comments of a live stream. On the card of the
// number game's winner (src/champ.js) theirs always get through. Nicknames are not kept with
// them: phones look the name up under p (src/crowd.js).
//
// Events:  shout    phone -> server  question, text
//          shouted  server -> that phone  question, true if it went out
//          shouts   phone -> server  asks for the latest
//                   server -> phones  question, [[n, p, building, text or null if removed, { ja, en }]]
//                   The last only once it is translated (src/words.js): the row comes again.
const { clean, keyOf } = require('./text');
const { rude } = require('./rude');

const PREFIX = 'shouts:'; // shouts:<question> -> [{ n, p, b, text, hidden }]
const MAX_CHARS = 20;
const MAX_KEPT = 400; // per question, the oldest go first
const MAX_EACH = 30; // from one phone
const LATEST = 40; // for a phone that has just come in
const PAUSE = 400; // ms between two from one phone

class Shouts {
  // first(p): is this phone's remark one that nobody may miss?
  // said(id, row): told of every remark that went out (src/record.js).
  constructor({ room, store, cards, words, first = () => false, said, every = 300, pause = PAUSE }) {
    Object.assign(this, { room, store, words, first, said, every, pause });
    this.quick = new Set(cards.flatMap((c) => [...(c.shouts || []), ...(c.says || [])]).map((x) => x.ja)); // translated already
    this.max = new Map(cards.map((c) => [c.id, c.chars || MAX_CHARS]));
    this.qs = new Map(cards.filter((c) => c.shouts).map((c) => [c.id, []]));
    this.banned = new Set(); // what /admin took away cannot be sent again
    this.last = new Map(); // p -> when
    this.news = new Map(); // question -> rows to send out
    this.timer = null;
    room.on('shout', (conn, id, text) => conn.emit('shouted', id, this.add(conn, id, text)));
    room.on('shouts', (conn) => { if (conn.tag) for (const [id, all] of this.qs) conn.emit('shouts', id, this.latest(all.filter((x) => !x.hidden)).map((x) => this.row(id, x))); });
  }
  // entries: [question, rows]
  load(entries) {
    for (const [id, all] of entries) if (this.qs.has(id)) { this.qs.set(id, all); for (const x of all) if (x.hidden) this.banned.add(keyOf(x.text)); }
  }
  // The last few, and what the winner said before that.
  latest(rows) { return rows.filter((x, i) => i >= rows.length - LATEST || this.first(x.p)); }
  row(id, x) {
    const other = !x.hidden && this.words?.get(id, x.text);
    return [x.n, x.p, x.b, x.hidden ? null : x.text, ...(other ? [other] : [])];
  }
  // These texts have a translation now.
  translated(id, texts) {
    const rows = (this.qs.get(id) || []).filter((x) => !x.hidden && texts.includes(x.text) && this.words.get(id, x.text)).slice(-LATEST);
    if (rows.length) this.room.broadcast('shouts', id, rows.map((x) => this.row(id, x)));
  }

  add(conn, id, said) {
    const who = conn.tag, all = this.qs.get(id), text = clean(said, this.max.get(id)), now = Date.now();
    if (!who || !all || !text || rude(text) || this.banned.has(keyOf(text))) return false;
    if (now - (this.last.get(who.p) || 0) < this.pause || all.filter((x) => x.p === who.p).length >= MAX_EACH) return false;
    this.last.set(who.p, now);
    const x = { n: (all.at(-1)?.n || 0) + 1, p: who.p, b: who.b, text };
    all.push(x);
    this.said?.(id, x);
    if (all.length > MAX_KEPT) all.splice(Math.max(0, all.findIndex((y) => !this.first(y.p))), 1);
    this.tell(id, x);
    if (!this.quick.has(text)) this.words?.want(id, text);
    return true;
  }

  // A burst becomes a few messages, and as few writes.
  tell(id, x) {
    if (!this.news.has(id)) this.news.set(id, []);
    this.news.get(id).push(x);
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      const news = [...this.news];
      this.news.clear();
      for (const [q, rows] of news) {
        this.room.broadcast('shouts', q, this.latest(rows).map((x) => this.row(q, x)));
        this.store.put(PREFIX + q, this.qs.get(q));
      }
    }, this.every);
    this.timer.unref?.();
  }
  stop() { clearTimeout(this.timer); this.timer = null; }

  async clear() {
    this.news.clear();
    this.last.clear();
    for (const id of this.qs.keys()) this.qs.set(id, []);
    await Promise.all([...this.qs.keys()].map((id) => this.store.delete(PREFIX + id)));
  }

  // From /admin, after the key was checked. Returns [status, json]. Taking one
  // away takes away every one that says the same.
  async admin(b) {
    const all = this.qs.get(b?.id);
    if ((b?.action === 'hide' || b?.action === 'show') && all && typeof b.key === 'string' && b.key.length <= 100) {
      const hidden = b.action === 'hide';
      if (hidden) this.banned.add(b.key); else this.banned.delete(b.key);
      const same = all.filter((x) => keyOf(x.text) === b.key);
      for (const x of same) x.hidden = hidden;
      for (let i = 0; i < same.length; i += LATEST) this.room.broadcast('shouts', b.id, same.slice(i, i + LATEST).map((x) => this.row(b.id, x)));
      await this.store.put(PREFIX + b.id, all);
    } else if (b?.action !== 'list') return [400, { error: 'bad request' }];
    return [200, [...this.qs].map(([id, xs]) => {
      const seen = new Map();
      for (const x of xs) { const key = keyOf(x.text), y = seen.get(key); if (y) y.n++; else seen.set(key, { key, text: x.text, n: 1, hidden: !!x.hidden }); }
      return { id, list: [...seen.values()].reverse() };
    })];
  }
}

module.exports = { Shouts, PREFIX, MAX_CHARS };
