'use strict';
// Who has come in: each phone's building and optional nickname. They ride on the
// phone's own connection (conn.tag) and are stored too, so someone who closes
// the page stays on everyone's screen. forget() takes one person out again.
//
// Events:  join   phone -> server  { id, b, name }
//          peek   phone -> server  who is in, for someone who has not come in yet
//          me     server -> that phone  { p, name, bad? }  bad: that name can't be used
//          crowd  server -> phones  { all?, add: [[p, b, name]], del: [p] }
// p is a short public number for a phone. The id itself is never sent out,
// because votes are kept under it.

const { rude } = require('./rude');

const ID_RE = /^[A-Za-z0-9-]{16,40}$/;
const NAME_MAX = 10;
const JOIN_MAX = 20; // name changes per connection
const MASK = '■□■'; // instead of a name once the show is over: the same for everyone, so it says nothing
const GUEST_PREFIX = 'guest:'; // + p -> { b, name, t }
const GUESTS_MAX = 600; // more than the village; past it people show only while connected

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
  // opts: { room, buildings: how many, save({ off, hidden }), store, moved(): someone came in, every,
  //   masked(): phones may no longer see other people's names. What is stored and what /admin reads stays as it is. }
  constructor({ room, buildings, save, store, moved, every = 500, masked = () => false }) {
    Object.assign(this, { room, buildings, save, store, moved, every, masked });
    this.guests = new Map(); // p -> { b, name, t }
    this.off = false; // all names hidden
    this.hidden = new Set(); // phones that may not show a name
    this.touched = new Set();
    this.timer = null;
    this.asked = { door: 0, join: 0 }; // since the server started: phones at the entrance, phones that are in
    room.on('join', (conn, j) => { this.asked.join++; this.join(conn, j); });
    room.on('peek', (conn) => { this.asked.door++; if (!conn.tag) this.show(conn); });
    room.onClose((conn) => { if (conn.tag && !this.guests.has(conn.tag.p)) this.touch(conn.tag.p); });
  }

  // guests: [[p, { b, name, t }]]. votes: [[id, answers]], for those who came in
  // before guests were stored: their building is known, their name is not.
  load(saved, guests = [], votes = []) {
    this.off = !!saved?.off;
    this.hidden = new Set(saved?.hidden || []);
    const known = new Set(guests.map(([p]) => p));
    for (const [id, a] of votes) {
      const p = publicId(id);
      if (!known.has(p) && Number.isInteger(a?.bld) && a.bld >= 0 && a.bld < this.buildings) this.guests.set(p, { b: a.bld, name: '', t: 0 });
    }
    for (const [p, g] of [...guests].sort((x, y) => x[1].t - y[1].t)) this.guests.set(p, g);
  }

  // Phones connected right now, one entry each even with two tabs open.
  online() {
    const all = new Map();
    for (const c of this.room.conns()) { const t = c.tag; if (t) all.set(t.p, t); }
    return all;
  }
  // How many are watching: a phone with two tabs, or with an old connection that
  // has not been closed yet, is one. At the entrance every connection counts.
  watching() { return this.online().size + this.door(); }
  door() { return this.room.conns().filter((c) => !c.tag).length; }
  // Everyone who has come in, connected or not.
  people() {
    const all = new Map();
    for (const [p, g] of this.guests) all.set(p, { p, b: g.b, name: g.name });
    for (const [p, t] of this.online()) all.set(p, t);
    return all;
  }
  // Numbers only, for checking from outside. early: closed the page before names
  // were stored, and have not been back.
  count() {
    const all = [...this.people().values()], on = [...this.online().values()];
    return { all: all.length, named: all.filter((t) => t.name).length, online: on.length, tabs: this.room.size - this.door(), door: this.door(), onlineNamed: on.filter((t) => t.name).length, early: [...this.guests].filter(([, g]) => !g.t).length, asked: this.asked, off: this.off, removed: this.hidden.size };
  }
  // Each phone keeps its own name from 'me', so it is masked for the others only.
  row(t) { return [t.p, t.b, this.off || this.hidden.has(t.p) || !t.name ? '' : this.masked() ? MASK : t.name]; }

  join(conn, j) {
    if (!j || typeof j.id !== 'string' || !ID_RE.test(j.id)) return;
    if (!Number.isInteger(j.b) || j.b < 0 || j.b >= this.buildings) return;
    const old = conn.tag;
    if (old && old.n >= JOIN_MAX) return;
    const p = publicId(j.id);
    const typed = cleanName(j.name);
    const name = this.hidden.has(p) || rude(typed) ? '' : typed;
    conn.tag = { p, b: j.b, name, n: (old?.n || 0) + 1 };
    conn.emit('me', typed && !name && !this.hidden.has(p) ? { p, name, bad: true } : { p, name });
    this.keep(p, j.b, name);
    if (!old) { this.show(conn); this.moved?.(); }
    this.touch(p);
  }
  keep(p, b, name) {
    const g = this.guests.get(p);
    if (g ? g.t && g.b === b && g.name === name : this.guests.size >= GUESTS_MAX) return;
    const next = { b, name, t: g?.t || Date.now() };
    this.guests.set(p, next);
    this.store?.put(GUEST_PREFIX + p, next);
  }
  // One phone starts over (/?again): its entry goes, on every screen.
  async forget(id) {
    if (typeof id !== 'string' || !ID_RE.test(id)) return;
    const p = publicId(id);
    for (const c of this.room.conns()) if (c.tag?.p === p) c.tag = null;
    this.guests.delete(p);
    this.touch(p);
    await this.store?.delete(GUEST_PREFIX + p);
  }
  // Trial only: whoever is not connected goes.
  async clear() {
    const here = this.online(), gone = [...this.guests.keys()].filter((p) => !here.has(p));
    for (const p of gone) { this.guests.delete(p); this.touch(p); }
    await Promise.all(gone.map((p) => this.store?.delete(GUEST_PREFIX + p)));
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
      const g = this.guests.get(b.p);
      if (g) this.keep(b.p, g.b, '');
      this.touch(b.p);
    } else if (b?.action === 'names' && typeof b.on === 'boolean') {
      this.off = !b.on;
      for (const p of this.people().keys()) this.touch(p);
    } else if (b?.action !== 'list') return [400, { error: 'bad request' }];
    if (b.action !== 'list') await this.save({ off: this.off, hidden: [...this.hidden] });
    return [200, { off: this.off, people: [...this.people().values()].filter((t) => t.name).map((t) => [t.p, t.b, t.name]) }];
  }
}

module.exports = { Crowd, GUEST_PREFIX, cleanName, publicId, NAME_MAX, MASK };
