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
const LEAD = 10000; // "start now" gives phones this long to hear about it

async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}

class ShowClock {
  // opts: { content, room, crowd, media, words, votes(), results(), trial, keyHash, saved, save(v), reset() }
  // saved: a start time set from /admin; it wins over the one in content.json.
  constructor(opts) {
    Object.assign(this, opts);
    this.planned = Date.parse(this.content.live?.startAt) || 0;
    this.timer = null;
    this.room.on('sync', (conn, asked) => conn.emit('sync', { ...this.info(), asked: typeof asked === 'number' ? asked : undefined }));
    this.room.onOpen(() => this.changed());
    this.room.onClose(() => this.changed());
  }

  get startAt() { return this.saved || this.planned; }
  info() {
    // From the start on, the phrases to vote for are fixed.
    if (this.startAt && Date.now() >= this.startAt) this.words.close();
    return {
      now: Date.now(), startAt: this.startAt, trial: !!this.trial, media: this.media.items,
      phrases: this.words.choices(), sent: this.words.sent.size, ideas: this.words.finalists ? [] : this.words.ideas(), run: this.run,
    };
  }
  running() {
    const line = T.build(this.content.cards, this.media.items, this.content.live?.secs);
    return T.at(line, this.startAt, Date.now()).k === 'live';
  }
  tell() { this.room.broadcast('sync', this.info()); }
  totals() { return { ...this.results(), here: this.room.size, sent: this.words.sent.size, ideas: this.words.finalists ? [] : this.words.ideas() }; }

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

  // One phone's phrase of the year. Returns [status, json].
  async phrase(body) {
    this.info(); // closes the list if the show has begun
    const r = await this.words.send(body?.id, body?.text);
    if (!r.error) this.changed();
    return [r.error ? 400 : 200, r];
  }

  // The /api/wrap/show and /api/wrap/media calls that change something.
  // Returns [status, json].
  async admin(method, path, key, query, bytes) {
    if (!(await this.allowed(key))) return [403, { error: 'forbidden' }];
    if (path === '/api/wrap/show' && method === 'POST') {
      let b = null;
      try { b = JSON.parse(new TextDecoder().decode(bytes)); } catch { /* handled below */ }
      let v;
      const word = b?.action === 'hide' || b?.action === 'unhide';
      if (b?.action === 'now') {
        v = Date.now() + LEAD;
        if (this.trial) { // every trial run starts from zero votes, with the phrases sent so far
          await this.reset();
          await this.words.reopen();
          this.run = v;
        }
      } else if (b?.action === 'planned') v = null;
      else if (b?.action === 'at' && Number.isFinite(b.at) && Math.abs(b.at - Date.now()) < 30 * 864e5) v = b.at;
      else if (word) await this.words.hide(b.key, b.action === 'hide');
      else if (b?.action !== 'check') return [400, { error: 'bad request' }];
      if (v !== undefined) {
        this.saved = v;
        await this.save(v);
        // Put off before anyone voted: phrases can be sent again.
        if (this.startAt > Date.now() && !this.votes()) await this.words.reopen();
        this.tell();
        this.changed();
      }
      if (word) this.tell();
      return [200, { ...this.info(), planned: this.planned, here: this.room.size, words: this.words.ranked() }];
    }
    if (path === '/api/wrap/crowd' && method === 'POST') {
      let b = null;
      try { b = JSON.parse(new TextDecoder().decode(bytes)); } catch { /* handled there */ }
      return this.crowd.admin(b);
    }
    // Adding or removing a photo moves everything after it, so not mid-show.
    if (this.running()) return [409, { error: 'running' }];
    if (path === '/api/wrap/media' && method === 'POST') {
      const r = await this.media.add(bytes, { secs: query.get('secs'), caption: query.get('caption') });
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
