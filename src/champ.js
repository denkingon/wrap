'use strict';
// Who won the number game: the one who picked the smallest number that nobody
// else picked. Settled once per show, a moment after the time to pick is up, so
// that every phone shows the same person. What the winner has to say comes
// through src/shouts.js like everyone else's remarks on that card.
//
// Event:  champ  phone -> server  who won?
//                server -> phones { n: number, p, b: building }, or { n: 0 } if nobody did.
//                No answer while the time to pick is not up.
// Phones look the name up under p (src/crowd.js), so it is not kept.
const { publicId } = require('./crowd');

const KEY = 'champ';
const SETTLE = 2500; // ms, for picks that are still on their way

class Champ {
  // opts: { room, store, cards, people(): Map of id -> answers, clock(): src/show-clock.js }
  constructor(opts) {
    Object.assign(this, { settle: SETTLE }, opts);
    this.i = this.cards.findIndex((c) => c.type === 'number');
    this.building = this.cards.find((c) => c.type === 'building')?.id;
    this.kept = null; // { at: which show, won }
    this.told = null; // the one everybody was told
    this.room.on('champ', (conn) => {
      const had = this.told, won = this.settled();
      if (!won) return;
      if (had === this.kept) return conn.emit('champ', won);
      this.told = this.kept;
      this.room.broadcast('champ', won);
    });
  }
  load(kept) { this.kept = this.told = kept || null; }
  isWinner(p) { return !!p && this.kept?.won.p === p; }

  // As won(), and stored the first time.
  settled() {
    const had = this.kept, won = this.won();
    if (this.kept !== had) this.store.put(KEY, this.kept);
    return won;
  }
  // The winning number for the totals: 0 if nobody won, undefined until it is settled.
  // Picks that come later, at people's own pace, don't change it.
  number() { return this.settled()?.n; }

  won(time = Date.now()) {
    const { startAt } = this.clock();
    if (this.kept?.at === startAt) return this.kept.won;
    const asked = this.clock().line().steps.find((s) => s.i === this.i && s.phase === 'ask');
    if (!startAt || !asked || time < startAt + asked.to + this.settle) return null;
    this.kept = { at: startAt, won: this.find() };
    return this.kept.won;
  }
  find() {
    const id = this.cards[this.i].id, by = new Map(); // number -> who picked it, null if several
    for (const [who, a] of this.people()) if (a[id]) by.set(a[id], by.has(a[id]) ? null : [who, a]);
    const n = Math.min(...[...by].filter(([, x]) => x).map(([k]) => k));
    if (!Number.isFinite(n)) return { n: 0 };
    const [who, a] = by.get(n);
    return { n, p: publicId(who), b: a[this.building] ?? 0 };
  }
  async clear() { this.kept = null; await this.store.delete(KEY); }
}

module.exports = { Champ, KEY, SETTLE };
