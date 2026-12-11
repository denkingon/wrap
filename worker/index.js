// Cloudflare Worker entry: static files come from ./public (assets binding),
// realtime + API go to one Durable Object that holds the whole show.
import { DurableObject } from 'cloudflare:workers';
import QRCode from 'qrcode';
import gameMod from '../src/game.js';
import hubMod from '../src/hub.js';
import show from '../content/show.json';

const { Game } = gameMod;
const { Hub } = hubMod;

const SNAPSHOT_KEY = 'snapshot';
const PUBLIC_URL_KEY = 'publicUrl';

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
    // Restore after a redeploy / restart so scores and players are not lost.
    ctx.blockConcurrencyWhile(async () => {
      const [snap, pu] = await Promise.all([ctx.storage.get(SNAPSHOT_KEY), ctx.storage.get(PUBLIC_URL_KEY)]);
      if (snap) { try { this.game.restore(snap); } catch (e) { console.error('restore failed', e); } }
      if (pu && !env.PUBLIC_URL) this.publicUrl = pu;
    });
  }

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

    if (url.pathname === '/api/join-info') {
      const join = (this.publicUrl ? this.publicUrl.replace(/\/$/, '') : url.origin) + '/';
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
      const stub = env.SHOW.get(env.SHOW.idFromName('main'));
      return stub.fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};
