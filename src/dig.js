'use strict';
// Everyone digs one hole together (cards of type "dig", public/wrap/dig.js).
// How deep it is follows the show's clock; here the taps are counted. Once the
// hot spring is out they only splash: passed on, not counted.
//
// Event:  dig  phone -> server  how many taps since the last time, 0 to only ask
//              server -> phones { n: all taps so far, by: those of each building, p: how
//              many people dug, who: [[p, building, taps]] of a few who are at it, so
//              that the others see them dig, or jump }
const KEY = 'dig';
const EVERY = 400; // ms between two messages to everyone
const MOST = 14; // taps of one person in one message
const PAUSE = 330; // ms between two messages of one person that count in full
const ROWS = 10; // people in one message
const NONE = { n: 0, p: 0, by: [0, 0, 0, 0, 0] };
const LATE = 2500; // ms, for taps that are still on their way

class Dig {
  // opts: { room, store, cards, clock(): src/show-clock.js }
  constructor(opts) {
    Object.assign(this, { every: EVERY }, opts);
    this.i = this.cards.findIndex((c) => c.type === 'dig');
    this.kept = this.stored = null; // { at: which show, n, p, by }
    this.last = new Map(); // p -> when it was last heard
    this.dug = new Set(); // who has dug in this show
    this.news = new Map(); // p -> [p, building, taps]
    this.timer = null;
    this.room.on('dig', (conn, n) => this.tap(conn, n));
  }
  load(kept) { this.kept = this.stored = kept || null; }
  get now() { return this.kept?.at === this.clock().startAt && this.kept.by ? this.kept : NONE; }
  get count() { return this.now.n; }
  get told() { const { n, p, by } = this.now; return { n, p, by }; }

  // 'dig', 'splash' or null: what a tap means now.
  means(time = Date.now()) {
    const { startAt } = this.clock();
    if (!startAt) return null;
    const mine = this.clock().line().steps.filter((x) => x.i === this.i), part = (k) => mine.find((x) => x.phase === k);
    const ask = part('ask'), show = part('show'), t = time - startAt;
    if (ask && t >= ask.from - LATE && t <= ask.to + LATE) return 'dig';
    return show && t > show.from && t <= show.to ? 'splash' : null;
  }
  tap(conn, n, time = Date.now()) {
    if (n === 0) return conn.emit('dig', this.told);
    const who = conn.tag;
    const means = who && Number.isInteger(n) && n > 0 && n <= MOST && this.means(time);
    if (!means) return;
    if (time - (this.last.get(who.p) || 0) < PAUSE) n = Math.min(n, 2); // faster than a page sends
    this.last.set(who.p, time);
    if (means === 'dig') {
      const was = this.now;
      if (was === NONE) this.dug.clear();
      this.dug.add(who.p);
      this.kept = { at: this.clock().startAt, n: was.n + n, p: Math.max(was.p, this.dug.size), by: was.by.map((x, i) => x + (i === who.b ? n : 0)) };
    }
    const row = this.news.get(who.p);
    if (row) row[2] += n; else this.news.set(who.p, [who.p, who.b, n]);
    if (this.timer) return;
    this.timer = setTimeout(() => this.tell(), this.every);
    this.timer.unref?.();
  }
  tell() {
    this.timer = null;
    const all = [...this.news.values()];
    this.news.clear();
    for (let i = 0; i < ROWS && i < all.length; i++) { const j = i + Math.floor(Math.random() * (all.length - i)); [all[i], all[j]] = [all[j], all[i]]; }
    this.room.broadcast('dig', { ...this.told, who: all.slice(0, ROWS) });
    if (this.kept !== this.stored) this.store.put(KEY, this.stored = this.kept);
  }
  stop() { clearTimeout(this.timer); this.timer = null; }
  async clear() { this.kept = this.stored = null; this.last.clear(); this.dug.clear(); this.news.clear(); await this.store.delete(KEY); }
}

module.exports = { Dig, KEY, MOST };
