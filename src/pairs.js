'use strict';
// Pairs: when the pair card comes up, everyone on it gets the person whose
// answers were most like theirs, from another building where possible, and a
// chat that only the two of them see, for the last seconds of the card. An odd
// one out makes a group of three. What was said can be read until it is deleted.
// Everything is deleted KEEP ms after the show started.
//
// Events:  pair  phone -> server  (asks); server -> phone  the state, see view()
//          say   phone -> server  text;   server -> the pair  said [p, text, time]
//          bye   phone -> server  leaves the chat for good
const { clean } = require('./text');

const KEY = 'pairs';
const CHAT = 'chat:';
const GATHER = 2000; // ms to wait so that everyone who is here is in the draw
const KEEP = 24 * 3600e3;
const MAX_CHARS = 100;
const MAX_MESSAGES = 200; // per pair
const SAY_EVERY = 300; // ms, per phone
const GRACE = 1500; // ms, for messages on their way when the time is up
const OTHER_BUILDING = 1.25; // worth a little more than one answer in common

// What two or more people have in common. each: [{ a: { question: value }, w: Map(key -> [question, text]) }]
function common(each) {
  const [first, ...rest] = each;
  return {
    q: Object.keys(first.a).filter((q) => rest.every((x) => x.a[q] === first.a[q])),
    w: [...first.w].filter(([k]) => rest.every((x) => x.w.has(k))).map(([, text]) => text),
  };
}
function score(x, y) {
  const c = common([x, y]);
  return c.q.length + Math.min(4, 1.5 * c.w.length) + (x.b !== y.b ? OTHER_BUILDING : 0);
}

// people: [{ b, a, w }]. Returns lists of indexes: best matches first, and three
// together at the end if the number is odd. A single person stays alone.
function match(people, random = Math.random) {
  const all = [];
  for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) all.push([score(people[i], people[j]) + random() * 0.01, i, j]);
  all.sort((x, y) => y[0] - x[0]);
  const free = new Set(people.keys());
  const out = [];
  for (const [, i, j] of all) if (free.has(i) && free.has(j)) { free.delete(i); free.delete(j); out.push([i, j]); }
  const [last] = free;
  if (last !== undefined && out.length) {
    const fit = (g) => Math.min(...g.map((i) => score(people[i], people[last])));
    out.reduce((best, g) => (fit(g) > fit(best) ? g : best)).push(last);
  }
  return out;
}

class Pairs {
  // opts: { room, crowd, store, answers() -> Map(p -> { question: value }), wrote(p), open() -> bool, startAt(), talk() -> [from, to], later(time) }
  // open(): the pair card has come up. later(): asks to be cleaned up at that time.
  constructor(opts) {
    Object.assign(this, { gather: GATHER, later() {} }, opts);
    this.reset();
    this.off = false;
    this.timer = null;
    this.last = new Map(); // p -> time of the last message
    this.room.on('pair', (conn) => this.ask(conn));
    this.room.on('say', (conn, text) => this.say(conn, text));
    this.room.on('bye', (conn) => this.bye(conn));
  }

  reset() { this.run = 0; this.groups = []; this.of = new Map(); this.chats = new Map(); this.waiting = new Set(); }
  load(saved, chats) {
    if (!saved) return;
    this.off = !!saved.off;
    this.run = saved.run;
    this.groups = saved.groups;
    this.groups.forEach((g, k) => g.ps.forEach((x) => this.of.set(x.p, k)));
    for (const [k, msgs] of chats) this.chats.set(Number(k), msgs);
  }
  save() { return this.store.put(KEY, { off: this.off, run: this.run, groups: this.groups }); }
  async clear() {
    clearTimeout(this.timer);
    this.timer = null;
    const old = [...this.chats.keys()];
    this.reset();
    await Promise.all([...old.map((k) => this.store.delete(CHAT + k)), this.save()]);
  }
  // Called now and then: nothing is kept longer than promised.
  async tidy(now = Date.now()) { if (this.run && now >= this.run + KEEP) await this.clear(); }

  async ask(conn) {
    const p = conn.tag?.p;
    if (!p) return;
    await this.tidy();
    const start = this.startAt();
    if (this.run && start > this.run + 60000 && this.open()) await this.clear(); // another show
    if (this.of.has(p)) return conn.emit('pair', this.view(p));
    if (this.off || !this.open() || Date.now() >= this.talk()[1]) return conn.emit('pair', null);
    if (!this.run) { this.run = start; this.later(start + KEEP); }
    this.waiting.add(p);
    conn.emit('pair', { wait: true });
    if (!this.timer) {
      this.timer = setTimeout(() => { this.timer = null; this.draw(); }, this.gather);
      this.timer.unref?.();
    }
  }

  draw() {
    const here = this.crowd.people();
    const answers = this.answers();
    for (const p of this.waiting) if (!here.has(p)) this.waiting.delete(p);
    const card = (t) => ({ p: t.p, b: t.b, name: t.name, a: answers.get(t.p) || {}, w: this.wrote(t.p) });
    const people = [...this.waiting].map((p) => card(here.get(p)));
    const add = (list) => {
      const k = this.groups.push({ ps: list.map(({ p, b, name }) => ({ p, b, name })), ...common(list), left: [] }) - 1;
      list.forEach((x) => { this.of.set(x.p, k); this.waiting.delete(x.p); });
      return k;
    };
    let fresh = match(people).map((g) => add(g.map((i) => people[i])));
    if (people.length === 1) {
      // Came in late and alone: join two people who have not begun to talk.
      const k = this.groups.findIndex((g, i) => g.ps.length === 2 && !g.left.length && !this.chats.get(i)?.length && g.ps.every((x) => here.has(x.p)));
      if (k >= 0) {
        const g = this.groups[k];
        const all = [...g.ps.map((x) => card(here.get(x.p))), people[0]];
        Object.assign(g, { ps: all.map(({ p, b, name }) => ({ p, b, name })), ...common(all) });
        this.of.set(people[0].p, k);
        this.waiting.clear();
        fresh = [k];
      }
    }
    if (!fresh.length) return;
    this.save();
    const set = new Set(fresh);
    for (const c of this.room.conns()) { const p = c.tag?.p; if (set.has(this.of.get(p))) c.emit('pair', this.view(p)); }
  }

  // What one person may see of their pair.
  view(p) {
    const k = this.of.get(p);
    const g = this.groups[k];
    const quiet = (x) => this.crowd.off || this.crowd.hidden.has(x.p);
    return {
      run: this.run, with: g.ps.filter((x) => x.p !== p).map((x) => ({ p: x.p, b: x.b, name: quiet(x) ? '' : x.name })),
      q: g.q, w: g.w, left: g.left, off: this.off, msgs: this.chats.get(k) || [],
    };
  }
  tell(k) { for (const c of this.room.conns()) { const p = c.tag?.p; if (p && this.of.get(p) === k) c.emit('pair', this.view(p)); } }

  say(conn, text) {
    const p = conn.tag?.p;
    const k = this.of.get(p);
    if (k === undefined || this.off) return;
    const g = this.groups[k];
    if (g.left.includes(p) || g.ps.length - g.left.length < 2) return;
    const s = clean(text, MAX_CHARS);
    const now = Date.now();
    const [from, to] = this.talk();
    if (now < from - GRACE || now > to + GRACE) return;
    if (!s || now - (this.last.get(p) || 0) < SAY_EVERY) return;
    this.last.set(p, now);
    const m = [p, s, now];
    const msgs = [...(this.chats.get(k) || []), m].slice(-MAX_MESSAGES);
    this.chats.set(k, msgs);
    this.store.put(CHAT + k, msgs);
    for (const c of this.room.conns()) { const q = c.tag?.p; if (q && this.of.get(q) === k && !g.left.includes(q)) c.emit('said', m); }
  }

  bye(conn) {
    const p = conn.tag?.p;
    const k = this.of.get(p);
    if (k === undefined || this.groups[k].left.includes(p)) return;
    this.groups[k].left.push(p);
    this.save();
    this.tell(k);
  }

  stop() { clearTimeout(this.timer); this.timer = null; }

  // From /admin, after the key was checked. Never shows what was written.
  async admin(b) {
    if (b?.action === 'off' || b?.action === 'on') {
      this.off = b.action === 'off';
      await this.save();
      this.groups.forEach((g, k) => this.tell(k));
    } else if (b?.action !== 'list') return [400, { error: 'bad request' }];
    return [200, { off: this.off, pairs: this.groups.length, waiting: this.waiting.size, talking: [...this.chats.values()].filter((m) => new Set(m.map((x) => x[0])).size > 1).length }];
  }
}

module.exports = { Pairs, match, common, KEY, CHAT, KEEP };
