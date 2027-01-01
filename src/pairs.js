'use strict';
// Matches: when the show is over, everyone looking at the results gets a random
// other person and can send them one text, and gets one back. An odd one out
// makes a group of three. Only they can read it, and all of it is deleted KEEP
// ms after the show started.
//
// Events:  pair  phone -> server  (asks); server -> phone  the state, see view()
//          say   phone -> server  text;   server -> the match  said [p, text, time]
//          Once a text is translated, the state comes again with { ja, en } after its time.
//                or, to the writer only, unsaid: it had an obscene word and was not sent
const { clean } = require('./text');
const { rude } = require('./rude');

const KEY = 'matches';
const CHAT = 'chat:';
const GATHER = 2000; // ms to wait so that everyone who is here is in the draw
const KEEP = 24 * 3600e3;
const MAX_CHARS = 100;

// Any two together, three at the end if the number is odd. A single person stays alone.
function match(people, random = Math.random) {
  const left = [...people];
  for (let i = left.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [left[i], left[j]] = [left[j], left[i]]; }
  const out = [];
  while (left.length > 1) out.push(left.splice(0, left.length === 3 ? 3 : 2));
  return out;
}

class Pairs {
  // opts: { room, crowd, store, open() -> bool, startAt(), later(time) }
  // open(): the show is over. later(): asks to be cleaned up at that time.
  constructor(opts) {
    Object.assign(this, { gather: GATHER, later() {} }, opts);
    this.reset();
    this.off = false;
    this.timer = null;
    this.room.on('pair', (conn) => this.ask(conn));
    this.room.on('say', (conn, text) => this.say(conn, text));
  }

  reset() { this.run = 0; this.groups = []; this.of = new Map(); this.chats = new Map(); this.waiting = new Set(); }
  load(saved, chats) {
    if (!saved) { for (const [k] of chats) this.store.delete(CHAT + k); return; } // texts of a match that is gone
    this.off = !!saved.off;
    this.run = saved.run;
    this.groups = saved.groups;
    this.groups.forEach((g, k) => g.forEach((x) => this.of.set(x.p, k)));
    for (const [k, msgs] of chats) this.chats.set(Number(k), msgs);
  }
  save() { return this.store.put(KEY, { off: this.off, run: this.run, groups: this.groups }); }
  async clear() {
    clearTimeout(this.timer);
    this.timer = null;
    const old = [...this.chats.keys()];
    this.reset();
    await Promise.all([...old.map((k) => this.store.delete(CHAT + k)), this.words?.clear('pair'), this.save()]);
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
    if (this.off || !this.open() || Date.now() >= start + KEEP) return conn.emit('pair', null);
    if (!this.run) { this.run = start; this.later(start + KEEP); }
    this.waiting.add(p);
    conn.emit('pair', { wait: true });
    if (!this.timer) {
      this.timer = setTimeout(() => { this.timer = null; this.draw(); }, this.gather);
      this.timer.unref?.();
    }
  }

  draw() {
    if (this.off) return;
    const here = this.crowd.online();
    for (const p of this.waiting) if (!here.has(p)) this.waiting.delete(p);
    const card = (p) => { const { b, name } = here.get(p); return { p, b, name }; };
    const put = (k, ps) => { this.groups[k] = ps.map(card); for (const p of ps) { this.of.set(p, k); this.waiting.delete(p); } return k; };
    const fresh = match(this.waiting).map((ps) => put(this.groups.length, ps));
    if (this.waiting.size) {
      // Came in late and alone: join two people who have not written yet.
      const k = this.groups.findIndex((g, i) => g.length === 2 && !this.chats.has(i) && g.every((x) => here.has(x.p)));
      if (k >= 0) fresh.push(put(k, [...this.groups[k].map((x) => x.p), ...this.waiting]));
    }
    if (!fresh.length) return;
    this.save();
    this.tell(new Set(fresh));
  }

  // What one person may see of their match.
  view(p) {
    const k = this.of.get(p);
    const quiet = (x) => this.crowd.off || this.crowd.hidden.has(x.p) || this.crowd.masked();
    return {
      run: this.run, with: this.groups[k].filter((x) => x.p !== p).map((x) => ({ p: x.p, b: x.b, name: quiet(x) ? '' : x.name })),
      off: this.off, msgs: this.off ? [] : (this.chats.get(k) || []).map((m) => { const x = this.words?.get('pair', m[1]); return x ? [...m, x] : m; }),
    };
  }
  tell(ks) { for (const c of this.room.conns()) { const p = c.tag?.p; if (p && ks.has(this.of.get(p))) c.emit('pair', this.view(p)); } }

  // These texts have a translation now (src/words.js).
  translated(texts) { this.tell(new Set([...this.chats].filter(([, msgs]) => msgs.some((m) => texts.includes(m[1]))).map(([k]) => k))); }

  say(conn, text) {
    const p = conn.tag?.p;
    const k = this.of.get(p);
    if (k === undefined || this.off || Date.now() >= this.run + KEEP) return;
    const msgs = this.chats.get(k) || [];
    const s = clean(text, MAX_CHARS);
    if (!s || msgs.some((m) => m[0] === p)) return; // one each
    if (rude(s)) return conn.emit('unsaid'); // still has the one to send
    const m = [p, s, Date.now()];
    this.chats.set(k, [...msgs, m]);
    this.store.put(CHAT + k, this.chats.get(k));
    for (const c of this.room.conns()) { const q = c.tag?.p; if (q && this.of.get(q) === k) c.emit('said', m); }
    this.words?.want('pair', s);
  }

  stop() { clearTimeout(this.timer); this.timer = null; }

  // From /admin, after the key was checked. Never shows what was written.
  async admin(b) {
    if (b?.action === 'off' || b?.action === 'on') {
      this.off = b.action === 'off';
      await this.save();
      this.tell(new Set(this.groups.keys()));
    } else if (b?.action !== 'list') return [400, { error: 'bad request' }];
    return [200, { off: this.off, pairs: this.groups.length, waiting: this.waiting.size, texts: [...this.chats.values()].flat().length }];
  }
}

module.exports = { Pairs, match, KEY, CHAT, KEEP };
