// Tiny Socket.IO-style client over a plain WebSocket.
// API used by the pages: io({auth, path, reconnectionDelayMax}) -> {on, off, emit(name, ...args, ack?), auth, connected, close}
(function () {
  'use strict';

  function io(opts) {
    opts = opts || {};
    const handlers = new Map();
    const acks = new Map();
    let ws = null;
    let ackSeq = 0;
    let retry = 0;
    let closedByUser = false;
    let pingTimer = null;
    let lastSeen = 0;
    let reconnectTimer = null;
    let openTimer = null;
    const maxDelay = opts.reconnectionDelayMax || 5000;
    const PING_EVERY = 5000;
    const DEAD_AFTER = 12000; // no traffic for this long: the phone slept or changed networks

    const sock = {
      auth: opts.auth || {},
      connected: false,
      on(ev, fn) { if (!handlers.has(ev)) handlers.set(ev, new Set()); handlers.get(ev).add(fn); return sock; },
      off(ev, fn) { const s = handlers.get(ev); if (s) s.delete(fn); return sock; },
      emit(ev, ...args) {
        const msg = { e: ev, a: args };
        if (typeof args[args.length - 1] === 'function') {
          const fn = args.pop();
          msg.k = ++ackSeq;
          acks.set(msg.k, fn);
        }
        if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
        return sock;
      },
      close() { closedByUser = true; clearTimeout(reconnectTimer); if (ws) ws.close(); },
    };

    function fire(ev, ...args) {
      const s = handlers.get(ev);
      if (s) for (const fn of [...s]) { try { fn(...args); } catch (e) { console.error(e); } }
    }

    function url() {
      const base = opts.url || location.origin;
      return base.replace(/^http/, 'ws').replace(/\/$/, '') + (opts.path || '/ws');
    }

    // Closing a dead connection politely can take a minute, so don't wait for it.
    function drop() {
      const old = ws;
      if (!old) return;
      const closed = old.onclose;
      old.onopen = old.onmessage = old.onclose = null;
      try { old.close(); } catch (e) { /* never opened */ }
      if (closed) closed();
    }

    function open() {
      clearTimeout(reconnectTimer);
      ws = new WebSocket(url());
      clearTimeout(openTimer);
      openTimer = setTimeout(drop, 8000);
      ws.onopen = () => {
        clearTimeout(openTimer);
        retry = 0;
        lastSeen = Date.now();
        ws.send(JSON.stringify({ t: 'hello', auth: sock.auth }));
        sock.connected = true;
        fire('connect');
        clearInterval(pingTimer);
        pingTimer = setInterval(() => {
          if (!ws || ws.readyState !== 1) return;
          if (Date.now() - lastSeen > DEAD_AFTER) return drop();
          ws.send('{"t":"ping"}');
        }, PING_EVERY);
      };
      ws.onmessage = (ev) => {
        lastSeen = Date.now();
        let m;
        try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (m.k != null) {
          const fn = acks.get(m.k);
          acks.delete(m.k);
          if (fn) fn(...(m.a || []));
        } else if (m.e) {
          fire(m.e, ...(m.a || []));
        }
      };
      ws.onclose = () => {
        clearInterval(pingTimer);
        clearTimeout(openTimer);
        const was = sock.connected;
        sock.connected = false;
        acks.clear();
        if (was) fire('disconnect');
        if (closedByUser) return;
        const delay = Math.min(maxDelay, 500 * Math.pow(2, retry++)) * (0.7 + Math.random() * 0.6);
        reconnectTimer = setTimeout(open, delay);
      };
      ws.onerror = () => {};
    }

    // Reconnect immediately when the phone wakes up / comes back online.
    const kick = () => {
      if (closedByUser) return;
      if (!ws || ws.readyState >= 2 || (ws.readyState === 1 && Date.now() - lastSeen > DEAD_AFTER)) {
        retry = 0;
        if (ws && ws.onclose) drop();
        clearTimeout(reconnectTimer);
        open();
      } else if (ws.readyState === 1) {
        // Looks open. Ask, and give up on it soon if nothing comes back.
        const asked = ws, at = Date.now();
        ws.send('{"t":"ping"}');
        setTimeout(() => { if (ws === asked && ws.readyState === 1 && lastSeen < at) { drop(); kick(); } }, 3000);
      }
    };
    window.addEventListener('online', kick);
    window.addEventListener('pageshow', (ev) => { if (ev.persisted) kick(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });

    open();
    return sock;
  }

  window.io = io;
})();
