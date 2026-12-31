'use strict';
// The last thing of the show: everyone makes noise together (cards of type
// "cheer", public/wrap/cheer.js). The taps are counted here. Once it is over they
// only make people jump: passed on, not counted.
//
// Event:  cheer  phone -> server  how many taps since the last time, 0 to only ask
//                server -> phones { n: all taps so far, p: how many people tapped,
//                who: [[p, building, taps]] of a few who are at it }
const KEY = 'cheer';
const EVERY = 400; // ms between two messages to everyone
const MOST = 14; // taps of one person in one message
const PAUSE = 330; // ms between two messages of one person that count in full
const ROWS = 14; // people in one message
const LATE = 2500; // ms, for taps that are still on their way
const NONE = { n: 0, p: 0 };

class Cheer {
  // opts: { room, store, cards, clock(): src/show-clock.js }
  constructor(opts) {
    Object.assign(this, { every: EVERY }, opts);
    this.i = this.cards.findIndex((c) => c.type === 'cheer');
    this.kept = this.stored = null; // { at: which show, n, p }
    this.last = new Map(); // p -> when it was last heard
    this.in = new Set(); // who has tapped in this show
    this.news = new Map(); // p -> [p, building, taps]
    this.timer = null;
    this.room.on('cheer', (conn, n) => this.tap(conn, n));
  }
  load(kept) { this.kept = this.stored = kept || null; }
  get now() { return this.kept?.at === this.clock().startAt ? this.kept : NONE; }
  get told() { const { n, p } = this.now; return { n, p }; }

  // 'count', 'jump' or null: what a tap means now.
  means(time = Date.now()) {
    const { startAt } = this.clock();
    if (!startAt || this.i < 0) return null;
    const mine = this.clock().line().steps.filter((x) => x.i === this.i), part = (k) => mine.find((x) => x.phase === k);
    const ask = part('ask'), show = part('show'), t = time - startAt;
    if (ask && t >= ask.from - LATE && t <= ask.to + LATE) return 'count';
    return show && t > show.from && t <= show.to ? 'jump' : null;
  }
  tap(conn, n, time = Date.now()) {
    if (n === 0) return conn.emit('cheer', this.told);
    const who = conn.tag;
    const means = who && Number.isInteger(n) && n > 0 && n <= MOST && this.means(time);
    if (!means) return;
    if (time - (this.last.get(who.p) || 0) < PAUSE) n = Math.min(n, 2); // faster than a page sends
    this.last.set(who.p, time);
    if (means === 'count') {
      const was = this.now;
      if (was === NONE) this.in.clear();
      this.in.add(who.p);
      this.kept = { at: this.clock().startAt, n: was.n + n, p: Math.max(was.p, this.in.size) };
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
    this.room.broadcast('cheer', { ...this.told, who: all.slice(0, ROWS) });
    if (this.kept !== this.stored) this.store.put(KEY, this.stored = this.kept);
  }
  stop() { clearTimeout(this.timer); this.timer = null; }
  async clear() { this.kept = this.stored = null; this.last.clear(); this.in.clear(); this.news.clear(); await this.store.delete(KEY); }
}

module.exports = { Cheer, KEY, MOST };
