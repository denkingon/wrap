'use strict';
// What people write, translated for those who read the other language.
const test = require('node:test');
const assert = require('node:assert');
const { createServer } = require('../src/server');
const { Words, needs, parse, PREFIX } = require('../src/words');
const { WebSocket } = require('ws');
const content = require('../public/wrap/content.json');

const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn) => { for (let i = 0; i < 300; i++) { if (fn()) return; await nap(10); } assert.fail('timed out: ' + fn); };
const jobsOf = (messages) => JSON.parse(messages[1].content.split('Items: ')[1]);
// A stand-in for the model: "en:<text>" or "ja:<text>".
const model = async (messages) => '```json\n' + JSON.stringify(jobsOf(messages).map((x) => `${x.to === 'English' ? 'en' : 'ja'}:${x.text}`)) + '\n```';
const box = () => { const kept = new Map(); return { kept, put: async (k, v) => { kept.set(k, v); }, delete: async (k) => { kept.delete(k); } }; };
const words = (o) => new Words({ every: 5, store: box(), cards: content.cards, run: model, ...o });

test('which languages a text needs, and reading the reply', () => {
  assert.deepEqual(['鍋', '鍋パ', 'BBQする', 'Go skiing', '한강', '!!', '🐐'].map(needs), [['en'], ['en'], ['en'], ['ja'], ['ja', 'en'], [], []]);
  assert.deepEqual(parse('Sure: ["a","b"]', 2), ['a', 'b']);
  assert.deepEqual(parse(['a'], 1), ['a']);
  for (const x of ['["a"]', '[1,2]', 'no', '', undefined, null, '{"a":1}']) assert.equal(parse(x, 2), null);
});

test('texts go together, each once, and a failure is tried once more', async () => {
  const calls = [];
  const w = words({ run: async (m, n) => { calls.push(n); if (calls.length === 1) throw new Error('down'); return model(m); } });
  for (const t of ['鍋パ', 'なべぱ', 'Go skiing', '한강', '!!']) w.want('wish', t);
  w.want('nothing', '鍋');
  await until(() => w.get('wish', '한강'));
  assert.deepEqual(calls, [1, 2]);
  assert.deepEqual([w.get('wish', '鍋パ'), w.get('wish', 'go skiing'), w.get('wish', '한강'), w.get('wish', '!!')], [{ en: 'en:鍋パ' }, { ja: 'ja:Go skiing' }, { ja: 'ja:한강', en: 'en:한강' }, undefined]);
  w.want('wish', '鍋パ');
  await nap(30);
  assert.equal(calls.length, 2);
});

test('a dead or nonsensical model, or a used up day, leaves the text as it is', async () => {
  let n = 0;
  const bad = words({ run: async () => { n++; return 'I cannot do that'; } });
  bad.want('wish', '鍋パ');
  await until(() => !bad.queue.size);
  assert.equal(n, 2);
  assert.equal(bad.get('wish', '鍋パ'), undefined);
  n = 0;
  const few = words({ perDay: 1, run: async (m) => { n++; return model(m); } });
  for (let i = 0; i < 40; i++) few.want('wish', '本' + i);
  await nap(80);
  assert.equal(n, 1);
  assert.equal(few.queue.size, 0);
  assert.equal(few.known.size, 12);
  const none = words({ run: undefined });
  none.want('wish', '鍋パ');
  assert.equal(none.queue.size, 0);
});

test('an obscene translation is dropped, and so is a repeated lead', async () => {
  const lead = content.cards.find((c) => c.id === 'wish').lead.en;
  const w = words({ run: async (m) => JSON.stringify(jobsOf(m).map((x) => (x.text === '悪い' ? 'fuck' : `${lead} ${x.text}!`))) });
  w.want('wish', '悪い');
  w.want('wish', '鍋パ');
  await until(() => w.get('wish', '鍋パ'));
  assert.deepEqual(w.get('wish', '鍋パ'), { en: '鍋パ!' });
  assert.equal(w.get('wish', '悪い'), undefined);
});

test('translations reach the wish, the chat and the match, and are deleted with them', async () => {
  const srv = createServer({ port: 0, hostKey: 'k', trial: true, translate: model, wrapContent: { ...content, live: { ...content.live, match: true } } });
  srv.pairs.gather = 60;
  srv.words.every = 20;
  const base = `http://localhost:${await srv.listen()}`;
  const show = (b) => fetch(`${base}/api/wrap/show`, { method: 'POST', body: JSON.stringify(b) });
  const phone = async (i) => {
    const ws = new WebSocket(base.replace('http', 'ws') + '/api/wrap/ws'), all = [];
    ws.on('message', (d) => { const m = JSON.parse(d); if (m.e) all.push(m); });
    await new Promise((r) => ws.on('open', r));
    const send = (e, ...a) => ws.send(JSON.stringify({ e, a }));
    send('join', { id: 'device-0000-0000-000' + i, b: i, name: '' });
    await until(() => all.some((m) => m.e === 'me'));
    return { send, last: (e) => all.filter((m) => m.e === e).at(-1)?.a };
  };
  try {
    const [a, b] = [await phone(1), await phone(2)];
    a.send('write', 'wish', ['富士山行く', '流しそうめん']);
    await until(() => b.last('writes')?.[0].wish?.some((x) => x[2]));
    const list = new Map(b.last('writes')[0].wish.map(([t, n, o]) => [t, o]));
    assert.deepEqual(list.get('流しそうめん'), { en: 'en:流しそうめん' });
    assert.equal(list.get('富士山行く'), undefined); // has its English in content.json
    const quiz = content.cards.find((c) => c.shouts);
    a.send('shout', quiz.id, 'こわい');
    await until(() => b.last('shouts')?.[1].some((r) => r[3] === 'こわい' && r[4]?.en === 'en:こわい'));
    await show({ action: 'at', at: Date.now() - 3600e3 });
    a.send('pair'); b.send('pair');
    await until(() => a.last('pair')?.[0]?.with);
    a.send('say', 'よろしく');
    await until(() => b.last('pair')[0].msgs[0]?.[3]);
    assert.deepEqual(b.last('pair')[0].msgs[0][3], { en: 'en:よろしく' });
    assert.ok([...srv.words.known.keys()].some((k) => k.startsWith('pair:')));
    await srv.pairs.clear();
    assert.ok(![...srv.words.known.keys()].some((k) => k.startsWith('pair:')));
    await show({ action: 'planned' });
    assert.equal(srv.words.known.size, 0);
  } finally { await srv.close(); }
});

test('what was translated is still there after a restart', async () => {
  const store = box(), w = words({ store });
  w.want('wish', '鍋パ');
  await until(() => w.get('wish', '鍋パ'));
  const again = words({ store });
  again.load([...store.kept].filter(([k]) => k.startsWith(PREFIX)).map(([k, v]) => [k.slice(PREFIX.length), v]), store.kept.get('wordsUsed'));
  assert.deepEqual(again.get('wish', '鍋パ'), { en: 'en:鍋パ' });
  assert.equal(again.used.n, 1);
});
