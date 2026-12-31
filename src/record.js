'use strict';
// What would otherwise be gone after the show, kept beside everything else that
// is stored, and all of it read out again for /admin ("save the record").
//   rec:log:<ms>        every few seconds while something happens:
//                       { here, stamps: [[p, kind, n]], shouts: [[question, n, p, building, text]] }
//   rec:end:<startAt>   the answers and totals as the show ended, before anybody
//                       who came later added theirs. rec:draws:<startAt>:<i> and
//                       rec:writes:<startAt>:<i> likewise, a few people in each.
// Nothing here may ever disturb the show: every step catches its own errors.
const { publicId } = require('./crowd');

const PREFIX = 'rec:';
// Read out as they are. Not the texts of matched people (src/pairs.js): only they may read them.
const ROWS = ['guest:', 'write:', 'draw:', 'shouts:', 'made:', 'words:', PREFIX];
const ONES = ['champ', 'crowd', 'startAt', 'writesHidden', 'drawsHidden', 'madeOff', 'cheer', 'media'];
const PART = 25; // people in one stored value
const MANY = 300; // rows that are written without waiting
const VOTES = 'wrap:'; // wrap:<device id>. The id goes out as its public number only.

class Record {
  // opts: { store, clock(), people(): Map of id -> answers, writes(): [[question, p, texts]], draws(): Map, here(), every }
  // store: { get(key), put(key, value), list({ prefix }) -> Map }
  constructor(opts) {
    Object.assign(this, { every: 10000 }, opts);
    this.stamps = new Map(); // 'p kind' -> [p, kind, n]
    this.shouts = [];
    this.timer = null;
    this.frozen = null; // the startAt of the show whose end is kept
    this.looked = 0;
  }
  load(entries) { for (const [k] of entries) if (k.startsWith('end:')) this.frozen = Math.max(this.frozen || 0, Number(k.slice(4))); }

  stamp(p, kind, n) {
    const k = p + ' ' + kind, row = this.stamps.get(k);
    if (row) row[2] += n; else this.stamps.set(k, [p, kind, n]);
    this.soon();
  }
  shout(id, x) { this.shouts.push([id, x.n, x.p, x.b, x.text]); this.soon(); }
  soon() {
    if (this.stamps.size + this.shouts.length >= MANY) return this.flush();
    if (this.timer) return;
    this.timer = setTimeout(() => this.flush(), this.every);
    this.timer.unref?.();
  }
  flush() {
    clearTimeout(this.timer);
    this.timer = null;
    if (!this.stamps.size && !this.shouts.length) return;
    try {
      const v = { here: this.here(), stamps: [...this.stamps.values()], shouts: this.shouts };
      this.stamps = new Map();
      this.shouts = [];
      this.put(PREFIX + 'log:' + Date.now(), v);
    } catch (e) { console.error('record: log', e); }
  }
  // Unconfirmed: on Cloudflare no message to the phones waits for this to be written.
  put(k, v) { Promise.resolve(this.store.put(k, v, { allowUnconfirmed: true })).catch((e) => console.error('record: put', k, e)); }

  // Call before anything that a phone sends is dealt with. The first call after the end keeps it.
  look(now = Date.now()) {
    if (now - this.looked < 500) return;
    this.looked = now;
    try {
      const clock = this.clock(), at = clock.startAt;
      if (!at || now < at || (this.frozen || 0) >= at || clock.at(now).k !== 'end') return;
      this.frozen = at;
      this.put(PREFIX + 'end:' + at, { t: now, totals: clock.totals(), answers: this.votes(this.people()) });
      for (const [name, all] of [['draws', [...this.draws()]], ['writes', this.writes()]]) {
        for (let i = 0; i < all.length; i += PART) this.put(`${PREFIX}${name}:${at}:${i / PART}`, all.slice(i, i + PART));
      }
    } catch (e) { console.error('record: end', e); }
  }
  votes(entries) { return [...entries].map(([id, a]) => [publicId(id), a]); }

  // From /admin, after the key was checked. Returns [status, json].
  async admin(b) {
    if (b?.action !== 'all') return [400, { error: 'bad request' }];
    this.flush();
    const out = { t: Date.now(), startAt: this.clock().startAt, rows: {}, ones: {} };
    for (const p of ROWS) out.rows[p] = [...await this.store.list({ prefix: p })].map(([k, v]) => [k.slice(p.length), v]);
    out.rows[VOTES] = this.votes([...await this.store.list({ prefix: VOTES })].map(([k, v]) => [k.slice(VOTES.length), v]));
    for (const k of ONES) out.ones[k] = await this.store.get(k);
    return [200, out];
  }
  stop() { clearTimeout(this.timer); this.timer = null; }
}

module.exports = { Record, PREFIX };
