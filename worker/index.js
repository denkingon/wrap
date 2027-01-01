// Cloudflare Worker entry: static files come from ./public (assets binding),
// realtime + API go to one Durable Object that holds the whole show.
import { DurableObject } from 'cloudflare:workers';
import QRCode from 'qrcode';
import gameMod from '../src/game.js';
import hubMod from '../src/hub.js';
import wrapMod from '../src/wrap.js';
import roomMod from '../src/room.js';
import crowdMod from '../src/crowd.js';
import madeMod from '../src/made.js';
import writesMod from '../src/writes.js';
import wordsMod from '../src/words.js';
import drawsMod from '../src/draws.js';
import shoutsMod from '../src/shouts.js';
import champMod from '../src/champ.js';
import cheerMod from '../src/cheer.js';
import pairsMod from '../src/pairs.js';
import recordMod from '../src/record.js';
import clockMod from '../src/show-clock.js';
import mediaMod from '../src/media.js';
import show from '../content/show.json';
import wrapContent from '../public/wrap/content.json';

const { Game } = gameMod;
const { Hub } = hubMod;
const { Wrap } = wrapMod;
const { Room, addStamps, PING, PONG } = roomMod;
const { Crowd, GUEST_PREFIX } = crowdMod;
const { Made, PREFIX: MADE_PREFIX, OFF: MADE_OFF } = madeMod;
const { Writes, PREFIX: WRITE_PREFIX, HIDDEN: WRITES_HIDDEN } = writesMod;
const { Words, PREFIX: WORDS_PREFIX, USED: WORDS_USED } = wordsMod;
const { Draws, PREFIX: DRAW_PREFIX, HIDDEN: DRAWS_HIDDEN } = drawsMod;
const { Shouts, PREFIX: SHOUTS_PREFIX } = shoutsMod;
const { Champ, KEY: CHAMP_KEY } = champMod;
const { Cheer, KEY: CHEER_KEY } = cheerMod;
const { Pairs, KEY: PAIRS_KEY, CHAT: CHAT_PREFIX } = pairsMod;
const { Record, PREFIX: RECORD_PREFIX } = recordMod;
const { ShowClock } = clockMod;
const { Media, ranged, MAX_BYTES } = mediaMod;

const SNAPSHOT_KEY = 'snapshot';
const PUBLIC_URL_KEY = 'publicUrl';
const PERSON_PREFIX = 'wrap:';
const START_KEY = 'startAt';
const CROWD_KEY = 'crowd';
const RUN_KEY = 'trialRun';
// The self-paced Wrap lives in its own object. Rename to start again from zero votes.
const WRAP_ROOM = 'wrap-2026-show';
// Previews to send to friends: every phone has a room of its own, named by a
// cookie that index.html sets, so nobody lands in the middle of another's show.
const isSolo = (env) => env.WRAP_TRIAL === '1' && env.WRAP_SOLO === '1';
function wrapRoom(request, env) {
  const own = isSolo(env) && /(?:^|;\s*)wraproom=([0-9a-f]{32})(?:;|$)/.exec(request.headers.get('Cookie') || '');
  return own ? 'solo-' + own[1] : WRAP_ROOM;
}
const WRAP_WS = '/api/wrap/ws';
const MEDIA_PATH = '/api/wrap/media/';

// Everyone fetches the same photos within a few minutes. Keeping them here for
// a while spares the one object that also runs the show.
const kept = new Map(); // id -> { type, bytes, until }
const coming = new Map(); // id -> the one read that everybody waits for
async function read(stub, request, id) {
  const res = await stub.fetch(new Request(request.url));
  if (!res.ok) { await res.body?.cancel(); return null; }
  const f = { type: res.headers.get('Content-Type'), bytes: new Uint8Array(await res.arrayBuffer()), until: Date.now() + 600000 };
  kept.delete(id);
  let size = f.bytes.length;
  for (const x of kept.values()) size += x.bytes.length;
  for (const [k, x] of kept) { if (size < 50e6) break; kept.delete(k); size -= x.bytes.length; }
  kept.set(id, f);
  return f;
}
async function media(stub, request, id) {
  let f = kept.get(id);
  if (!f || f.until < Date.now()) {
    // A read belongs to the request that began it. If that phone goes away, begin again.
    let p = coming.get(id);
    if (!p) {
      p = read(stub, request, id).finally(() => coming.delete(id));
      coming.set(id, p);
      f = await p;
    } else {
      f = await Promise.race([p.catch(() => null), new Promise((r) => setTimeout(r, 4000))]);
      if (!f) { coming.delete(id); f = await read(stub, request, id); }
    }
    if (!f) return new Response('not found', { status: 404 });
  }
  const r = ranged(f.bytes, f.type, request.headers.get('Range'));
  return new Response(r.body, { status: r.status, headers: r.headers });
}

// The models that translate what people write (src/words.js): the second one if
// the first fails. Neither may think it over first; there are only seconds.
const MODELS = ['@cf/google/gemma-4-26b-a4b-it', '@cf/zai-org/glm-4.7-flash'];
async function ask(ai, model, messages, ms = 8000) {
  let timer;
  const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error('too slow')), ms); });
  try {
    const r = await Promise.race([ai.run(model, { messages, temperature: 0.2, max_tokens: 900, chat_template_kwargs: { enable_thinking: false } }), late]);
    return r?.choices?.[0]?.message?.content ?? r?.response;
  } finally { clearTimeout(timer); }
}

export class ShowRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    this.game = new Game(structuredClone(show));
    this.publicUrl = env.PUBLIC_URL || null;
    this.saveTimer = null;
    this.hub = new Hub({
      game: this.game,
      hostKey: env.HOST_KEY || '',
      reloadShow: () => structuredClone(show),
      onPublicUrl: (u) => { this.publicUrl = u; this.ctx.storage.put(PUBLIC_URL_KEY, u); },
      onChange: () => this.scheduleSave(),
    });
    this.ticker = null;
    this.wrap = new Wrap(wrapContent);
    // The Wrap's realtime room. Its sockets can hibernate, so phones left open cost nothing.
    this.room = new Room(() => ctx.getWebSockets());
    this.made = new Made({ room: this.room, store: ctx.storage });
    this.record = new Record({
      store: ctx.storage, clock: () => this.clock, people: () => this.wrap.people, here: () => this.crowd.watching(),
      writes: () => [...this.writes.qs].flatMap(([id, q]) => [...q.people].map(([p, texts]) => [id, p, texts])), draws: () => this.draws.all,
    });
    addStamps(this.room, undefined, this.made, (p, kind, n) => this.record.stamp(p, kind, n));
    this.crowd = new Crowd({ room: this.room, buildings: wrapContent.buildings.length, save: (v) => ctx.storage.put(CROWD_KEY, v), store: ctx.storage, moved: () => this.clock.changed(), masked: () => !!wrapContent.live.maskNames && this.clock.over() });
    this.media = new Media(ctx.storage);
    this.words = new Words({
      store: ctx.storage, cards: wrapContent.cards,
      run: env.AI && ((messages, tries) => ask(env.AI, MODELS[(tries - 1) % MODELS.length], messages)),
      changed: (id, texts) => { if (id === 'pair') this.pairs.translated(texts); else { this.writes.translated(id); this.shouts.translated(id, texts); } },
    });
    this.writes = new Writes({ room: this.room, store: ctx.storage, words: this.words, cards: wrapContent.cards });
    this.draws = new Draws({ room: this.room, store: ctx.storage });
    this.champ = new Champ({ room: this.room, store: ctx.storage, cards: wrapContent.cards, people: () => this.wrap.people, clock: () => this.clock });
    this.shouts = new Shouts({ room: this.room, store: ctx.storage, words: this.words, cards: wrapContent.cards, first: (p) => this.champ.isWinner(p), said: (id, x) => this.record.shout(id, x) });
    this.cheer = new Cheer({ room: this.room, store: ctx.storage, cards: wrapContent.cards, clock: () => this.clock });
    this.pairs = new Pairs({
      room: this.room, crowd: this.crowd, store: ctx.storage, words: this.words, open: () => wrapContent.live.match !== false && this.clock.over(), startAt: () => this.clock.startAt,
      later: (time) => ctx.storage.setAlarm(time + 1000), // see alarm()
    });
    this.clock = new ShowClock({
      content: wrapContent, room: this.room, desks: { crowd: this.crowd, made: this.made, writes: this.writes, draws: this.draws, shouts: this.shouts, pairs: this.pairs, record: this.record }, media: this.media, results: () => ({ ...this.wrap.results(), won: this.champ.number() }),
      trial: env.WRAP_TRIAL === '1', solo: isSolo(env), keyHash: env.KEY_HASH,
      saved: null,
      saveRun: (r) => ctx.storage.put(RUN_KEY, r),
      save: (v) => (v ? ctx.storage.put(START_KEY, v) : ctx.storage.delete(START_KEY)),
      reset: async () => { // trial only
        await Promise.all([...this.wrap.people.keys()].map((id) => ctx.storage.delete(PERSON_PREFIX + id)));
        this.wrap.people.clear();
        await Promise.all([this.words.clear(), this.writes.clear(), this.draws.clear(), this.shouts.clear(), this.champ.clear(), this.cheer.clear(), this.pairs.clear(), this.crowd.clear()]);
      },
    });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
    // Restore after a redeploy / restart so scores and players are not lost.
    ctx.blockConcurrencyWhile(async () => {
      const [snap, pu] = await Promise.all([ctx.storage.get(SNAPSHOT_KEY), ctx.storage.get(PUBLIC_URL_KEY)]);
      if (snap) { try { this.game.restore(snap); } catch (e) { console.error('restore failed', e); } }
      if (pu && !env.PUBLIC_URL) this.publicUrl = pu;
      const people = await ctx.storage.list({ prefix: PERSON_PREFIX });
      this.clock.saved = (await ctx.storage.get(START_KEY)) || null;
      this.clock.run = await ctx.storage.get(RUN_KEY);
      await this.media.load();
      const rows = async (prefix) => [...await ctx.storage.list({ prefix })].map(([k, v]) => [k.slice(prefix.length), v]);
      const crowd = await ctx.storage.get(CROWD_KEY);
      try { this.crowd.load(crowd, await rows(GUEST_PREFIX), await rows(PERSON_PREFIX)); } catch (e) { console.error('guests not loaded', e); this.crowd.load(crowd); }
      this.made.load(await rows(MADE_PREFIX), await ctx.storage.get(MADE_OFF));
      this.writes.load(await rows(WRITE_PREFIX), await ctx.storage.get(WRITES_HIDDEN));
      this.words.load(await rows(WORDS_PREFIX), await ctx.storage.get(WORDS_USED));
      this.draws.load(await rows(DRAW_PREFIX), await ctx.storage.get(DRAWS_HIDDEN));
      this.shouts.load(await rows(SHOUTS_PREFIX));
      try { this.record.load(await rows(RECORD_PREFIX + 'end:').then((x) => x.map(([k, v]) => ['end:' + k, v]))); } catch (e) { console.error('record not loaded', e); }
      this.champ.load(await ctx.storage.get(CHAMP_KEY));
      this.cheer.load(await ctx.storage.get(CHEER_KEY));
      this.pairs.load(await ctx.storage.get(PAIRS_KEY), await rows(CHAT_PREFIX));
      this.wrap.load([...people].map(([k, v]) => [k.slice(PERSON_PREFIX.length), v]));
    });
  }

  // Set when people are matched: deletes the matches and their texts a day later.
  async alarm() { await this.pairs.tidy(); }

  // Only the Wrap's sockets arrive here; the live show's use their own listeners.
  webSocketMessage(ws, data) { this.record.look(); this.room.message(ws, data); }
  webSocketClose(ws) { try { ws.close(); } catch { /* already closed */ } this.room.close(ws); }
  webSocketError(ws) { this.room.close(ws); }

  scheduleSave() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.ctx.storage.put(SNAPSHOT_KEY, this.game.snapshot()).catch((e) => console.error('save failed', e));
    }, 1000);
  }

  startTicker() {
    if (this.ticker) return;
    this.ticker = setInterval(() => {
      this.hub.tick();
      if (this.hub.conns.size === 0) { clearInterval(this.ticker); this.ticker = null; }
    }, 250);
  }

  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === '/ws') {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      server.accept();
      const h = this.hub.connect(server);
      server.addEventListener('message', (ev) => {
        if (typeof ev.data === 'string' && ev.data.length <= 16 * 1024) h.message(ev.data);
      });
      const done = () => h.close();
      server.addEventListener('close', done);
      server.addEventListener('error', done);
      this.startTicker();
      return new Response(null, { status: 101, webSocket: client });
    }

    if (url.pathname === WRAP_WS) {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
      const [client, server] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(server);
      this.room.open(server);
      return new Response(null, { status: 101, webSocket: client });
    }

    if (url.pathname === '/api/wrap') {
      const headers = { 'Cache-Control': 'no-store' };
      if (request.method === 'GET') return Response.json({ ...this.clock.totals(), balls: this.crowd.count(), live: this.clock.info() }, { headers });
      if (request.method !== 'POST') return new Response('method not allowed', { status: 405 });
      const text = await request.text();
      let body = null;
      if (text.length <= 4096) { try { body = JSON.parse(text); } catch { /* handled below */ } }
      this.record.look();
      if (this.clock.stale(body)) return Response.json({ ...this.clock.totals(), live: this.clock.info() }, { headers });
      if (body.leave) {
        await this.crowd.forget(body.id);
        if (this.wrap.leave(body.id)) { await this.ctx.storage.delete(PERSON_PREFIX + body.id); this.clock.changed(); }
        return Response.json({ ...this.clock.totals(), live: this.clock.info() }, { headers });
      }
      const r = this.wrap.merge(body?.id, body?.answers);
      if (!r.ok) return Response.json({ error: r.error }, { status: 400, headers });
      if (r.changed) { await this.ctx.storage.put(PERSON_PREFIX + body.id, r.answers); this.clock.changed(); }
      return Response.json({ ...this.clock.totals(), live: this.clock.info(), mine: r.answers }, { headers });
    }

    if (url.pathname.startsWith('/api/wrap/')) {
      if (request.method === 'GET' && url.pathname.startsWith(MEDIA_PATH)) {
        const f = await this.media.read(url.pathname.slice(MEDIA_PATH.length));
        return f ? new Response(f.bytes, { headers: { 'Content-Type': f.type } }) : new Response('not found', { status: 404 });
      }
      if (Number(request.headers.get('Content-Length')) > MAX_BYTES) return Response.json({ error: 'too big' }, { status: 413 });
      const bytes = request.body ? new Uint8Array(await request.arrayBuffer()) : null;
      const [status, json] = await this.clock.admin(request.method, url.pathname, request.headers.get('x-key'), url.searchParams, bytes);
      return Response.json(json, { status, headers: { 'Cache-Control': 'no-store' } });
    }

    if (url.pathname === '/api/join-info') {
      const join = (this.publicUrl ? this.publicUrl.replace(/\/$/, '') : url.origin) + '/live';
      const svg = await QRCode.toString(join, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
      return Response.json({ url: join, svg });
    }

    if (url.pathname === '/api/results') {
      if (!this.hub.isHost(url.searchParams.get('key') || '')) return Response.json({ error: 'forbidden' }, { status: 403 });
      return Response.json(this.game.exportResults(), {
        headers: { 'Content-Disposition': 'attachment; filename="hvillage-results.json"' },
      });
    }

    return new Response('not found', { status: 404 });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/healthz') return new Response('ok');
    if (url.pathname === '/ws' || url.pathname.startsWith('/api/')) {
      const stub = env.SHOW.get(env.SHOW.idFromName(url.pathname === '/api/wrap' || url.pathname.startsWith('/api/wrap/') ? wrapRoom(request, env) : 'main'));
      if (request.method === 'GET' && url.pathname.startsWith(MEDIA_PATH)) return media(stub, request, url.pathname.slice(MEDIA_PATH.length));
      return stub.fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};
