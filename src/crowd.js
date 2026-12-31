'use strict';
// Who is here: each phone's building and optional nickname. They ride on the
// phone's own connection (conn.tag) and are gone when it closes. Only what the
// organiser hid is stored.
//
// Events:  join   phone -> server  { id, b, name }
//          peek   phone -> server  who is in, for someone who has not come in yet
//          me     server -> that phone  { p, name }
//          crowd  server -> phones  { all?, add: [[p, b, name]], del: [p] }
// p is a short public number for a phone. The id itself is never sent out,
// because votes are kept under it.

const { rude } = require('./rude');

const ID_RE = /^[A-Za-z0-9-]{16,40}$/;
const NAME_MAX = 10;
const JOIN_MAX = 20; // name changes per connection

function cleanName(v) {
  if (typeof v !== 'string') return '';
  const s = v.slice(0, 200).normalize('NFKC').replace(/[\p{C}\p{Z}]+/gu, ' ').replace(/(\p{M})\p{M}+/gu, '$1').trim();
  return [...s].slice(0, NAME_MAX).join('').trim();
}

// 53 bits of a random 128-bit id: tells phones apart, cannot be turned back.
function publicId(id) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < id.length; i++) {
    const c = id.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

class Crowd {
  // opts: { room, buildings: how many, save({ off, hidden }), every }
  constructor({ room, buildings, save, every = 500 }) {
    Object.assign(this, { room, buildings, save, every });
    this.off = false; // all names hidden
    this.hidden = new Set(); // phones that may not show a name
    this.touched = new Set();
    this.timer = null;
    room.on('join', (conn, j) => this.join(conn, j));
    room.on('peek', (conn) => { if (!conn.tag) this.show(conn); });
    room.onClose((conn) => { if (conn.tag) this.touch(conn.tag.p); });
  }

  load(saved) {
    this.off = !!saved?.off;
    this.hidden = new Set(saved?.hidden || []);
  }

  // Phones that have come in, one entry each even with two tabs open.
  people() {
    const all = new Map();
    for (const c of this.room.conns()) { const t = c.tag; if (t) all.set(t.p, t); }
    return all;
  }
  row(t) { return [t.p, t.b, this.off || this.hidden.has(t.p) ? '' : t.name]; }

  join(conn, j) {
    if (!j || typeof j.id !== 'string' || !ID_RE.test(j.id)) return;
    if (!Number.isInteger(j.b) || j.b < 0 || j.b >= this.buildings) return;
    const old = conn.tag;
    if (old && old.n >= JOIN_MAX) return;
    const p = publicId(j.id);
    const typed = cleanName(j.name);
    const name = this.hidden.has(p) || rude(typed) ? '' : typed;
    conn.tag = { p, b: j.b, name, n: (old?.n || 0) + 1 };
    conn.emit('me', { p, name });
    if (!old) this.show(conn);
    this.touch(p);
  }
  show(conn) { conn.emit('crowd', { all: true, add: [...this.people().values()].map((t) => this.row(t)), del: [] }); }

  // Many arrivals become one message.
  touch(p) {
    this.touched.add(p);
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      const all = this.people(), add = [], del = [];
      for (const x of this.touched) { const t = all.get(x); if (t) add.push(this.row(t)); else del.push(x); }
      this.touched.clear();
      this.room.broadcast('crowd', { add, del });
    }, this.every);
    this.timer.unref?.();
  }
  stop() { clearTimeout(this.timer); this.timer = null; }

  // From /admin, after the key was checked. Returns [status, json].
  async admin(b) {
    if (b?.action === 'remove' && typeof b.p === 'string' && b.p.length <= 12) {
      this.hidden.add(b.p);
      for (const c of this.room.conns()) {
        const t = c.tag;
        if (t?.p === b.p) { c.tag = { ...t, name: '' }; c.emit('me', { p: t.p, name: '' }); }
      }
      this.touch(b.p);
    } else if (b?.action === 'names' && typeof b.on === 'boolean') {
      this.off = !b.on;
      for (const p of this.people().keys()) this.touch(p);
    } else if (b?.action !== 'list') return [400, { error: 'bad request' }];
    if (b.action !== 'list') await this.save({ off: this.off, hidden: [...this.hidden] });
    return [200, { off: this.off, people: [...this.people().values()].filter((t) => t.name).map((t) => [t.p, t.b, t.name]) }];
  }
}

module.exports = { Crowd, cleanName, publicId, NAME_MAX };
