'use strict';
// What everyone draws on the card of type "draw". Drawings are kept per phone
// under its public number (src/crowd.js) and go to every phone, which shows them
// together afterwards and once more before midnight (public/wrap/fence.js).
//
// Events:  draw   phone -> server  the drawing (public/wrap/strokes.js)
//          drew   server -> that phone  it is kept
//          draws  phone -> server  asks for all of them
//                 server -> phones  [[p, building, drawing or null if removed]]
const { valid } = require('../public/wrap/strokes.js');

const PREFIX = 'draw:'; // draw:<p>
const HIDDEN = 'drawsHidden';
const CHUNK = 80; // drawings in one message

class Draws {
  constructor({ room, store, every = 500, maxPeople = 1500 }) {
    Object.assign(this, { room, store, every, maxPeople });
    this.all = new Map(); // p -> { b, s }
    this.hidden = new Set(); // removed in /admin: that phone's drawings stay out
    this.news = new Set();
    this.timer = null;
    room.on('draw', (conn, s) => this.draw(conn, s));
    room.on('draws', (conn) => { if (conn.tag) for (const rows of this.chunks([...this.all.keys()].filter((p) => !this.hidden.has(p)))) conn.emit('draws', rows); });
  }
  load(entries, hidden) {
    this.all = new Map(entries);
    this.hidden = new Set(hidden || []);
  }

  row(p) { const x = this.all.get(p); return [p, x?.b ?? 0, x && !this.hidden.has(p) ? x.s : null]; }
  chunks(ps) {
    const out = [];
    for (let i = 0; i < ps.length; i += CHUNK) out.push(ps.slice(i, i + CHUNK).map((p) => this.row(p)));
    return out;
  }

  draw(conn, s) {
    const who = conn.tag;
    if (!who || !valid(s) || (!this.all.has(who.p) && this.all.size >= this.maxPeople)) return;
    const x = { b: who.b, s };
    this.all.set(who.p, x);
    this.store.put(PREFIX + who.p, x);
    conn.emit('drew');
    if (!this.hidden.has(who.p)) this.tell(who.p);
  }

  // Everyone's drawings arrive within a second or two and leave in few messages.
  tell(p) {
    this.news.add(p);
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      const ps = [...this.news];
      this.news.clear();
      for (const rows of this.chunks(ps)) this.room.broadcast('draws', rows);
    }, this.every);
    this.timer.unref?.();
  }
  stop() { clearTimeout(this.timer); this.timer = null; }

  async clear() {
    const ps = [...this.all.keys()];
    this.all.clear();
    this.news.clear();
    await Promise.all(ps.map((p) => this.store.delete(PREFIX + p)));
  }

  // From /admin, after the key was checked. Returns [status, json].
  async admin(b) {
    if ((b?.action === 'hide' || b?.action === 'show') && typeof b.p === 'string' && this.all.has(b.p)) {
      if (b.action === 'hide') this.hidden.add(b.p); else this.hidden.delete(b.p);
      await this.store.put(HIDDEN, [...this.hidden]);
      this.tell(b.p);
    } else if (b?.action !== 'list') return [400, { error: 'bad request' }];
    return [200, [...this.all].map(([p, x]) => ({ p, b: x.b, s: x.s, hidden: this.hidden.has(p) }))];
  }
}

module.exports = { Draws, PREFIX, HIDDEN };
