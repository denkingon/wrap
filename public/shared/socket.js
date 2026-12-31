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
    const maxDelay = opts.reconnectionDelayMax || 5000;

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

    function open() {
      ws = new WebSocket(url());
      ws.onopen = () => {
        retry = 0;
        lastSeen = Date.now();
        ws.send(JSON.stringify({ t: 'hello', auth: sock.auth }));
        sock.connected = true;
        fire('connect');
        clearInterval(pingTimer);
        pingTimer = setInterval(() => {
          if (!ws || ws.readyState !== 1) return;
          // No traffic for a while: the connection is probably dead (phone slept, Wi-Fi switch).
          if (Date.now() - lastSeen > 25000) { try { ws.close(); } catch (e) {} return; }
          ws.send('{"t":"ping"}');
        }, 10000);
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
      if (!ws || ws.readyState === 3) { clearTimeout(reconnectTimer); open(); }
    };
    window.addEventListener('online', kick);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });

    open();
    return sock;
  }

  window.io = io;
})();
