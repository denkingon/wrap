'use strict';
// The shared show: tells every phone the start time, the server's clock and the
// photos, and passes on new totals. The phones then change cards by themselves
// (public/wrap/timeline.js).
//
// Events on the room:  sync   phone asks with its own time, server answers;
//                             also sent to everyone when something changes
//                      totals server to everyone
const T = require('../public/wrap/timeline.js');

const TOTALS_EVERY = 700;
const SOLO_WAITS = Date.parse('2099-01-01T00:00:00Z');
const LEAD = 10000; // "start now" gives phones this long to hear about it

async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}

class ShowClock {
  // opts: { content, room, media, results(), desks, trial, solo, keyHash, saved, save(v), reset(), saveRun(r) }
  // desks: what /admin can look after at /api/wrap/<name>, each with admin(body).
  // saved: a start time set from /admin; it wins over the one in content.json.
  constructor(opts) {
    Object.assign(this, opts);
    // solo: one person's own room (previews only). It waits until they press start.
    this.planned = this.solo ? SOLO_WAITS : Date.parse(this.content.live?.startAt) || 0;
    this.timer = null;
    this.room.on('sync', (conn, sent) => conn.emit('sync', { ...this.info(), sent: typeof sent === 'number' ? sent : undefined }));
    this.room.onOpen(() => this.changed());
    this.room.onClose(() => this.changed());
  }

  get startAt() { return this.saved || this.planned; }
  info() {
    return { now: Date.now(), v: this.content.live?.v, startAt: this.startAt, trial: !!this.trial, solo: this.solo ? true : undefined, media: this.media.items, run: this.run };
  }
  line() { return T.build(this.content.cards, this.media.items, this.content.live?.secs); }
  at(time = Date.now()) { return T.at(this.line(), this.startAt, time); }
  running() { return this.at().k === 'live'; }
  // Is the show over? Phones can be a moment ahead.
  over() { return this.at(Date.now() + 2000).k === 'end'; }
  // A phone that was closed while a trial went back to zero still sends its old
  // answers. It clears them once it sees the new run in the reply.
  // Pages from before the live show (no v) sit open in some tabs and would send
  // last night's answers again; they get the numbers and nothing is counted.
  stale(body) { return !body?.v || (!!this.trial && !!this.run && body.run !== this.run); }
  tell() { this.room.broadcast('sync', this.info()); }
  totals() { return { ...this.results(), here: this.desks?.crowd?.watching?.() ?? this.room.size }; }

  // Call after an answer is stored. Many answers become one message.
  changed() {
    if (this.timer) return;
    this.timer = setTimeout(() => { this.timer = null; this.room.broadcast('totals', this.totals()); }, TOTALS_EVERY);
    this.timer.unref?.();
  }
  stop() { clearTimeout(this.timer); this.timer = null; }

  // On a trial deployment anyone may use /admin. Elsewhere it takes the key
  // whose SHA-256 is KEY_HASH; without one configured, nobody can.
  async allowed(key) {
    if (this.trial) return true;
    return !!this.keyHash && typeof key === 'string' && key.length >= 16 && (await sha256(key)) === this.keyHash;
  }

  // The /api/wrap/show and /api/wrap/media calls that change something.
  // Returns [status, json].
  async admin(method, path, key, query, bytes) {
    if (!(await this.allowed(key))) return [403, { error: 'forbidden' }];
    if (path === '/api/wrap/show' && method === 'POST') {
      let b = null;
      try { b = JSON.parse(new TextDecoder().decode(bytes)); } catch { /* handled below */ }
      let v;
      if (b?.action === 'now') v = Date.now() + LEAD;
      else if (b?.action === 'planned') v = null;
      else if (b?.action === 'at' && Number.isFinite(b.at) && Math.abs(b.at - Date.now()) < 30 * 864e5) v = b.at;
      else if (b?.action !== 'check') return [400, { error: 'bad request' }];
      if (this.trial && (b.action === 'now' || b.action === 'planned')) {
        // A trial begins again from zero votes. The phones clear their answers
        // when they see a run they don't know.
        await this.reset();
        this.run = Date.now();
        await this.saveRun?.(this.run);
      }
      if (v !== undefined) { this.saved = v; await this.save(v); this.tell(); this.changed(); }
      return [200, { ...this.info(), planned: this.planned, total: this.results().people, here: this.desks?.crowd?.watching?.() ?? this.room.size }];
    }
    const desk = path.slice('/api/wrap/'.length);
    if (method === 'POST' && this.desks && Object.hasOwn(this.desks, desk)) {
      let b = null;
      try { b = JSON.parse(new TextDecoder().decode(bytes)); } catch { /* handled there */ }
      return this.desks[desk].admin(b);
    }
    // Adding or removing a photo moves everything after it, so not mid-show.
    if (this.running()) return [409, { error: 'running' }];
    if (path === '/api/wrap/media' && method === 'POST') {
      const r = await this.media.add(bytes, { secs: query.get('secs'), caption: query.get('caption'), finale: query.get('finale') === '1', silent: query.get('silent') === '1', place: query.get('place') || undefined });
      if (r.error) return [400, r];
      this.tell();
      return [200, r];
    }
    if (path.startsWith('/api/wrap/media/') && method === 'DELETE') {
      const ok = await this.media.remove(path.slice(16));
      if (ok) this.tell();
      return [ok ? 200 : 404, { ok }];
    }
    return [404, { error: 'not found' }];
  }
}

module.exports = { ShowClock };
