'use strict';
// The Wrap's one realtime connection (/api/wrap/ws), shared by every feature on
// the page. Runs the same way in Node (ws) and in a Cloudflare Durable Object.
// Frames are the ones public/shared/socket.js speaks: {e: name, a: [args]}.
//
// The Durable Object may hibernate between messages, so nothing here is kept
// for longer than a moment. Anything that must last belongs in storage.

const PING = '{"t":"ping"}';
const PONG = '{"t":"pong"}';

class Room {
  // sockets(): every open socket. Each needs send(text) and readyState.
  constructor(sockets) {
    this.sockets = sockets;
    this.handlers = new Map();
    this.openers = [];
    this.closers = [];
  }

  // fn(conn, ...args); conn.emit(name, ...args) answers that phone only.
  on(name, fn) { this.handlers.set(name, fn); return this; }

  // fn(conn) when a phone connects and after one leaves.
  onOpen(fn) { this.openers.push(fn); return this; }
  onClose(fn) { this.closers.push(fn); return this; }

  // How many phones are connected right now.
  get size() { return this.live().length; }
  live() { return [...this.sockets()].filter((s) => s.readyState === 1); }

  // conn.tag: a small value that stays with the phone's connection. On Cloudflare
  // it is attached to the socket, so it outlives hibernation.
  conn(socket) {
    const cf = typeof socket.serializeAttachment === 'function';
    return {
      emit: (e, ...a) => this.send(socket, JSON.stringify({ e, a })),
      get tag() { return (cf ? socket.deserializeAttachment() : socket.tag) || null; },
      set tag(v) { if (cf) socket.serializeAttachment(v); else socket.tag = v; },
    };
  }
  conns() { return this.live().map((s) => this.conn(s)); }
  open(socket) { for (const fn of this.openers) fn(this.conn(socket)); }
  close(socket) { for (const fn of this.closers) fn(this.conn(socket)); }

  message(socket, raw) {
    if (typeof raw !== 'string' || raw.length > 4096) return;
    if (raw === PING) return this.send(socket, PONG);
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    const fn = m && this.handlers.get(m.e);
    if (fn) fn(this.conn(socket), ...(Array.isArray(m.a) ? m.a : []));
  }

  broadcast(e, ...a) {
    const text = JSON.stringify({ e, a });
    for (const s of this.live()) this.send(s, text);
  }

  send(socket, text) {
    try { socket.send(text); } catch { /* closed */ }
  }
}

// Stamps: everyone has their own building's, the EXTRA ones, and those people
// made (src/made.js). A phone sends how many of each it tapped, own first, and
// then { id: how many } for the made ones. A few times a second all taps go out
// together as [p, kind, n], where p says who (src/crowd.js) and kind is the
// building's number, a name from EXTRA or the id of a made one. Phones can only draw so many, so a big
// crowd's taps are sampled and the messages stay small.
const EXTRA = ['laugh', 'cry', 'mochu', 'pine', 'goat', 'sign']; // same order as public/wrap/stamps.js
const STAMP_MAX = 10; // of one kind in one message
const STAMP_EVERY = 200; // ms
const STAMP_ROWS = 14; // in one message
const STAMP_KINDS = 5; // made ones in one message
// One person's share: this many at once, then this many a second. A little more
// than public/wrap/stamps.js lets through, so that a slow network loses nothing.
const SHARE = 8 + 3;
const SHARE_RATE = 3 * 1.15;

// counted(p, kind, n): told of every tap that got through (src/record.js).
function addStamps(room, every = STAMP_EVERY, made = null, counted = null) {
  let rows = null;
  const shares = new Map(); // p -> { left, at }
  function share(p, want, now = Date.now()) {
    if (shares.size > 1000) for (const [k, s] of shares) if (now - s.at > 10000) shares.delete(k);
    const s = shares.get(p) || { left: SHARE, at: now };
    s.left = Math.min(SHARE, s.left + ((now - s.at) / 1000) * SHARE_RATE);
    s.at = now;
    const got = Math.min(want, Math.floor(s.left));
    s.left -= got;
    shares.set(p, s);
    return got;
  }
  const okay = (n) => Number.isInteger(n) && n >= 0 && n <= STAMP_MAX;
  room.on('stamp', (conn, taps, more) => {
    const who = conn.tag;
    if (!who || !Array.isArray(taps) || taps.length !== 1 + EXTRA.length || !taps.every(okay)) return;
    const own = Object.entries(more && typeof more === 'object' ? more : {}).slice(0, STAMP_KINDS).filter(([id, n]) => n && okay(n) && made?.ok(id));
    const all = [...[who.b, ...EXTRA].map((k, i) => [k, taps[i]]), ...own];
    let left = share(who.p, all.reduce((sum, [, n]) => sum + n, 0));
    if (!left) return;
    if (!rows) {
      rows = new Map();
      setTimeout(() => {
        const all = [...rows.values()];
        rows = null;
        for (let i = 0; i < STAMP_ROWS && i < all.length; i++) {
          const j = i + Math.floor(Math.random() * (all.length - i));
          [all[i], all[j]] = [all[j], all[i]];
        }
        room.broadcast('stamps', all.slice(0, STAMP_ROWS));
      }, every);
    }
    for (const [kind, want] of all) {
      const n = Math.min(want, left);
      if (!n) continue;
      left -= n;
      counted?.(who.p, kind, n);
      const key = who.p + ' ' + kind;
      const row = rows.get(key);
      if (row) row[2] = Math.min(STAMP_MAX, row[2] + n);
      else rows.set(key, [who.p, kind, n]);
    }
  });
}

module.exports = { Room, addStamps, EXTRA, PING, PONG };
