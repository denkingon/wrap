'use strict';
// Stamps people make themselves: a few letters, a shape and a colour. Everyone
// can press them. Kept in storage under a number, so they survive a restart.
//
// Events:  make    phone -> server  { text, shape, color }
//          unmake  phone -> server  id (only one's own)
//          making  server -> that phone  { id } or { error: 'full' | 'no' }
//          made    server -> phones  { add: [[id, p, text, shape, color]], del: [id], off }
//                  everything when a phone connects, then only what changed
// Pressing them goes through src/room.js with the other stamps.
const { clean, keyOf } = require('./text');
const { rude } = require('./rude');

const PREFIX = 'made:'; // made:<id>
const OFF = 'madeOff';
const MAX_CHARS = 8;
const MAX_EACH = 3; // from one phone at a time
const MAX_TRIES = 12; // from one phone in all
const MAX_ALL = 500;
const SHAPES = ['pill', 'sign', 'round']; // same as public/wrap/stamps.js
const COLORS = 8;

class Made {
  constructor({ room, store, every = 300 }) {
    Object.assign(this, { room, store, every });
    this.all = new Map(); // id -> { p, text, shape, color, gone?, hidden? }
    this.off = false; // nobody can make or press them
    this.last = 0;
    this.touched = new Set();
    this.timer = null;
    room.onOpen((conn) => conn.emit('made', this.news([...this.all.keys()])));
    room.on('make', (conn, x) => this.make(conn, x));
    room.on('unmake', (conn, id) => {
      const s = this.all.get(id);
      if (s && conn.tag?.p === s.p && this.ok(id)) this.set(id, { ...s, gone: true });
    });
  }

  load(entries, off) {
    this.off = !!off;
    for (const [id, s] of entries) {
      // Made before the word list knew it. /admin can still bring it back.
      this.all.set(id, s.hidden === undefined && rude(s.text) ? { ...s, hidden: true } : s);
      this.last = Math.max(this.last, Number(id.slice(1)) || 0);
    }
  }

  ok(id) { const s = this.all.get(id); return !!s && !this.off && !s.gone && !s.hidden; }
  news(ids) {
    const add = [], del = [];
    for (const id of ids) {
      const s = this.all.get(id);
      if (this.ok(id)) add.push([id, s.p, s.text, s.shape, s.color]); else del.push(id);
    }
    return { add, del, off: this.off };
  }

  make(conn, x) {
    const p = conn.tag?.p;
    if (!p || !x) return;
    const text = clean(x.text, MAX_CHARS);
    if (this.off || !text || !SHAPES.includes(x.shape) || !Number.isInteger(x.color) || x.color < 0 || x.color >= COLORS || rude(text)) return conn.emit('making', { error: 'no' });
    const key = keyOf(text);
    let live = 0, mine = 0, tries = 0;
    for (const [id, s] of this.all) {
      if (s.hidden && keyOf(s.text) === key) return conn.emit('making', { error: 'no' }); // taken away in /admin
      if (this.ok(id)) {
        if (s.text === text && s.shape === x.shape && s.color === x.color) return conn.emit('making', { id });
        live++;
        if (s.p === p) mine++;
      }
      if (s.p === p) tries++;
    }
    if (mine >= MAX_EACH || tries >= MAX_TRIES || live >= MAX_ALL || this.all.size >= MAX_ALL * 3) return conn.emit('making', { error: 'full' });
    const id = 'm' + ++this.last;
    this.set(id, { p, text, shape: x.shape, color: x.color });
    conn.emit('made', this.news([id])); // before the answer, so the phone can draw it
    conn.emit('making', { id });
  }

  set(id, s) {
    this.all.set(id, s);
    this.tell([id]);
    return this.store.put(PREFIX + id, s);
  }

  tell(ids) {
    for (const id of ids) this.touched.add(id);
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.room.broadcast('made', this.news(this.touched));
      this.touched.clear();
    }, this.every);
    this.timer.unref?.();
  }
  stop() { clearTimeout(this.timer); this.timer = null; }

  // From /admin, after the key was checked. Returns [status, json].
  async admin(b) {
    if ((b?.action === 'hide' || b?.action === 'show') && this.all.has(b.id)) {
      // The same words in another colour go too.
      const key = keyOf(this.all.get(b.id).text);
      await Promise.all([...this.all].filter(([, s]) => keyOf(s.text) === key).map(([id, s]) => this.set(id, { ...s, hidden: b.action === 'hide' })));
    } else if ((b?.action === 'off' || b?.action === 'on')) {
      this.off = b.action === 'off';
      await this.store.put(OFF, this.off);
      this.tell(this.all.keys());
    } else if (b?.action !== 'list') return [400, { error: 'bad request' }];
    return [200, { off: this.off, list: [...this.all].filter(([, s]) => !s.gone).reverse().map(([id, s]) => ({ id, p: s.p, text: s.text, hidden: !!s.hidden })) }];
  }
}

module.exports = { Made, PREFIX, OFF, MAX_CHARS, MAX_EACH, SHAPES, COLORS };
