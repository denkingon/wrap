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

  // fn(conn) when a phone connects, fn() after one leaves.
  onOpen(fn) { this.openers.push(fn); return this; }
  onClose(fn) { this.closers.push(fn); return this; }

  // How many phones are connected right now.
  get size() { return this.live().length; }
  live() { return [...this.sockets()].filter((s) => s.readyState === 1); }

  conn(socket) { return { emit: (e, ...a) => this.send(socket, JSON.stringify({ e, a })) }; }
  open(socket) { for (const fn of this.openers) fn(this.conn(socket)); }
  close() { for (const fn of this.closers) fn(); }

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

// Stamps: phones send how many of each they tapped, e.g. [2, 0, 0, 1]. Taps from
// everyone are added up and sent out together a few times a second, so a crowd
// tapping at once costs one message per phone, not one per tap.
const STAMP_KINDS = 4;
const STAMP_MAX = 10; // of one kind in one message
const STAMP_EVERY = 200; // ms

function addStamps(room, every = STAMP_EVERY) {
  let sum = null;
  room.on('stamp', (conn, taps) => {
    if (!Array.isArray(taps) || taps.length !== STAMP_KINDS) return;
    if (!taps.every((n) => Number.isInteger(n) && n >= 0 && n <= STAMP_MAX) || !taps.some(Boolean)) return;
    if (!sum) {
      sum = new Array(STAMP_KINDS).fill(0);
      setTimeout(() => { const s = sum; sum = null; room.broadcast('stamps', s); }, every);
    }
    taps.forEach((n, i) => { sum[i] += n; });
  });
}

module.exports = { Room, addStamps, PING, PONG };
