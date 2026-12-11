'use strict';
// Minimal Node client for the /ws protocol, shaped like socket.io-client for tests.
function io(url, opts = {}) {
  const handlers = new Map();
  const acks = new Map();
  let seq = 0;
  const queue = [];
  const ws = new WebSocket(url.replace(/^http/, 'ws').replace(/\/$/, '') + '/ws');
  const fire = (ev, ...a) => { for (const fn of [...(handlers.get(ev) || [])]) fn(...a); };
  ws.onopen = () => {
    ws.send(JSON.stringify({ t: 'hello', auth: opts.auth || {} }));
    for (const m of queue.splice(0)) ws.send(m);
    fire('connect');
  };
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.k != null) { const fn = acks.get(m.k); acks.delete(m.k); if (fn) fn(...m.a); }
    else if (m.e) fire(m.e, ...(m.a || []));
  };
  ws.onclose = () => fire('disconnect');
  ws.onerror = () => {};
  return {
    on(ev, fn) { if (!handlers.has(ev)) handlers.set(ev, new Set()); handlers.get(ev).add(fn); return this; },
    off(ev, fn) { handlers.get(ev)?.delete(fn); return this; },
    emit(ev, ...args) {
      const m = { e: ev, a: args };
      if (typeof args[args.length - 1] === 'function') { m.k = ++seq; acks.set(m.k, args.pop()); }
      const s = JSON.stringify(m);
      if (ws.readyState === 1) ws.send(s); else queue.push(s);
      return this;
    },
    close() { ws.close(); },
  };
}
module.exports = { io };
