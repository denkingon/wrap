'use strict';

// Transport-agnostic realtime hub. Runs the same way in Node (ws) and in a
// Cloudflare Durable Object. A "conn" is anything with send(obj) and close().
//
// Wire protocol (JSON text frames):
//   client -> server  {t:'hello', auth}            first frame
//                     {e:name, a:[args], k?:ackId}  event, optional ack
//                     {t:'ping'}
//   server -> client  {e:name, a:[args]}             event
//                     {k:ackId, a:[result]}          ack reply
//                     {t:'pong'}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

class Hub {
  // opts: { game, hostKey, reloadShow(): show, onPublicUrl(url), onChange(), setTimeout, clearTimeout }
  constructor(opts) {
    this.game = opts.game;
    this.hostKey = opts.hostKey || '';
    this.reloadShow = opts.reloadShow || null;
    this.onPublicUrl = opts.onPublicUrl || (() => {});
    this.onChange = opts.onChange || (() => {});
    this.conns = new Set();
    this.pending = null;
  }

  isHost(k) {
    return safeEqual(k, this.hostKey);
  }

  // Returns {message(raw), close()} for the transport to call.
  connect(transport) {
    const c = { transport, role: null, playerId: null, alive: true };
    const send = (obj) => {
      if (!c.alive) return;
      try { transport.send(JSON.stringify(obj)); } catch (e) { /* closed */ }
    };
    c.emit = (e, ...a) => send({ e, a });
    c.ack = (k, v) => send({ k, a: [v] });
    this.conns.add(c);

    return {
      message: (raw) => {
        let m;
        try { m = JSON.parse(typeof raw === 'string' ? raw : String(raw)); } catch (e) { return; }
        if (!m || typeof m !== 'object') return;
        if (m.t === 'ping') return send({ t: 'pong' });
        if (m.t === 'hello') return this.hello(c, m.auth || {});
        if (typeof m.e === 'string') this.event(c, m.e, Array.isArray(m.a) ? m.a : [], m.k);
      },
      close: () => this.disconnect(c),
    };
  }

  hello(c, auth) {
    if (c.role) return;
    if (auth.role === 'host') {
      if (!this.isHost(auth.key)) {
        c.emit('auth_error', this.hostKey ? 'bad_key' : 'no_host_key');
        c.alive = false;
        this.conns.delete(c);
        try { c.transport.close(4001, 'bad_key'); } catch (e) {}
        return;
      }
      c.role = 'host';
      c.emit('state', this.game.hostView());
      return;
    }
    c.role = 'player';
    if (typeof auth.playerId === 'string' && this.game.players.has(auth.playerId)) {
      c.playerId = auth.playerId;
      this.game.setConnected(auth.playerId, true);
      this.broadcast();
    }
    c.emit('state', this.game.playerView(c.playerId));
  }

  event(c, name, args, k) {
    const ack = (v) => { if (k != null) c.ack(k, v); };
    if (c.role === 'host') return this.hostEvent(c, name, args, ack);
    if (c.role !== 'player') return;
    const g = this.game;
    if (name === 'join') {
      if (k == null) return;
      const p = args[0] || {};
      const r = g.join({ name: p.name, building: p.building });
      if (!r.ok) return ack(r);
      c.playerId = r.player.id;
      ack({ ok: true, playerId: r.player.id });
      this.broadcast();
    } else if (name === 'answer') {
      const r = g.answer(c.playerId, args[0]);
      ack(r);
      if (r.ok) this.broadcast();
    }
  }

  hostEvent(c, name, args, ack) {
    const g = this.game;
    const arg = args[0];
    if (name === 'players') return ack([...g.players.values()]);
    if (name !== 'cmd') return;
    const cmd = String(arg);
    const a = args[1];
    const commands = {
      next: () => g.next(),
      prev: () => g.prev(),
      goto: () => g.goto(Number(a)),
      lock: () => g.lock(),
      reveal: () => g.reveal(),
      addTime: () => g.addTime(Number(a) || 10),
      replay: () => g.replayStep(),
      restartShow: () => g.restartShow(),
      resetAll: () => g.reset(),
      kick: () => g.kick(String(a)),
      reloadShow: () => { if (!this.reloadShow) throw new Error('not_supported'); g.loadShow(this.reloadShow()); },
      setPublicUrl: () => this.onPublicUrl(typeof a === 'string' && /^https?:\/\//.test(a) ? a : null),
    };
    const fn = commands[cmd];
    let result = { ok: false, reason: 'unknown_command' };
    if (fn) {
      try { result = { ok: true, value: fn() }; } catch (e) { result = { ok: false, reason: e.message }; }
    }
    if (cmd === 'resetAll') {
      for (const x of this.conns) if (x.role === 'player') { x.playerId = null; x.emit('reset'); }
    }
    if (cmd === 'kick') {
      for (const x of this.conns) if (x.playerId === String(a)) { x.emit('kicked'); x.playerId = null; }
    }
    this.broadcast();
    ack(result);
  }

  disconnect(c) {
    if (!this.conns.delete(c)) return;
    c.alive = false;
    const id = c.playerId;
    if (!id) return;
    for (const x of this.conns) if (x.playerId === id) return;
    this.game.setConnected(id, false);
    this.broadcast();
  }

  tick() {
    if (this.game.tick()) this.broadcast();
  }

  broadcast() {
    if (this.pending) return;
    this.pending = setTimeout(() => {
      this.pending = null;
      const g = this.game;
      let hostView = null;
      for (const c of this.conns) {
        if (c.role === 'host') c.emit('state', hostView || (hostView = g.hostView()));
        else if (c.role === 'player') c.emit('state', g.playerView(c.playerId));
      }
      this.onChange();
    }, 60);
  }

  stop() {
    if (this.pending) clearTimeout(this.pending);
    this.pending = null;
  }
}

module.exports = { Hub, safeEqual };
