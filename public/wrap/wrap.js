// The Wrap: one card at a time. Answers are kept on the phone and sent to
// /api/wrap, which returns everyone's totals. Before the start time people wait
// together, during the show every phone changes cards at the same moment
// (timeline.js), and otherwise each person goes at their own pace.
(function () {
  'use strict';
  const { el, t } = window.HV;
  const COLORS = ['#e8322a', '#14783f', '#6a3df0', '#b87900', '#d01f6d'];
  const TAGS = ['#e8322a', '#14783f', '#6a3df0', '#a86e00'];
  const UI = {
    start: { ja: 'はじめる', en: 'Start' },
    resume: { ja: 'つづきから', en: 'Continue' },
    newOne: { ja: 'まだの問題に答える', en: 'Answer the one you missed' },
    toResults: { ja: 'みんなの結果を見る', en: 'See everyone’s results' },
    next: { ja: 'つぎへ', en: 'Next' },
    cover: { ja: '答えると、みんなの結果が見えます。', en: 'Answer to see how everyone else did.' },
    joined: { ja: 'いま{n}人が参加', en: '{n} people so far' },
    answered: { ja: '{n}人が回答', en: '{n} answers so far' },
    right: { ja: '正解！', en: 'Correct!' },
    wrong: { ja: '残念！', en: 'Not quite!' },
    rate: { ja: 'みんなの正解率は{p}%', en: '{p}% got it right' },
    you: { ja: 'あなた', en: 'You' },
    youAnd: { ja: 'あなた＋{n}人', en: 'You +{n}' },
    youOnly: { ja: 'あなただけ', en: 'Only you' },
    came: { ja: '集まった{n}人', en: 'All {n} of us' },
    unnamed: { ja: 'ほか{n}人', en: '+{n} more' },
    correct: { ja: '正解', en: 'Answer' },
    offline: { ja: 'いま集計につながりません。答えはスマホに残っていて、つながったら送られます。', en: 'Can’t reach the tally right now. Your answers are saved and will be sent later.' },
    numAlone: { ja: 'だれともかぶっていない。', en: 'Nobody else has it.' },
    numDup: { ja: 'ほかに{n}人と被って、\n失格です。', en: '{n} more picked it.\nYou’re all out.' },
    numWinYou: { ja: '優勝です。', en: 'You won.' },
    numWin: { ja: '優勝は「{w}」。', en: 'The winner is {w}.' },
    numNone: { ja: '全員失格です。', en: 'Everyone is disqualified.' },
    share: { ja: 'LINEで結果を送る', en: 'Share on LINE' },
    results: { ja: 'みんなの結果', en: 'Everyone’s results' },
    live: { ja: '{n}人が参加中。答える人が増えると変わります。', en: '{n} people so far. Updates as more people play.' },
    of: { ja: '問中', en: 'of' },
    people: { ja: '{n}人', en: '{n}' },
    game: { ja: '数字の勝負：優勝は', en: 'Number game: the winner' },
    quizRate: { ja: 'クイズの正解率', en: 'How the quizzes went' },
    at: { ja: '{d} {t}に、みんなで同時に始めます。', en: 'We all start together at {t}, {d}.' },
    remain: { ja: 'のこり', en: 'Time' },
    togo: { ja: 'あと', en: 'Starts in' },
    units: { ja: ['時間', '分', '秒'], en: ['h', 'm', 's'] },
    home: { ja: '日本にもどる', en: 'Back to Japan' },
    japan: { ja: '日本 {n}人', en: 'Japan {n}' },
    farHome: { ja: '日本で、寮から\nいちばん離れている人', en: 'In Japan, farthest\nfrom the dorm' },
    farPair: { ja: 'いちばん離れている2人', en: 'The two farthest apart' },
    km: { ja: '約{d}km', en: '~{d} km' },
    farOwn: { ja: 'あなたは寮から約{d}km', en: 'You: ~{d} km from the dorm' },
    farYou: { ja: 'あなたです！', en: 'That’s you!' },
    late: { ja: '時間切れ！', en: 'Time’s up!' },
    locked: { ja: '答え合わせを待っています。', en: 'Waiting for the answer.' },
    lockedVote: { ja: 'みんなの回答を待っています。', en: 'Waiting for everyone.' },
    trialStart: { ja: '試し用：10秒後に始める', en: 'Trial: start in 10 seconds' },
    trialBack: { ja: '試し用：待つ画面に戻す', en: 'Trial: back to the waiting screen' },
    trialStop: { ja: '試し用：止めて待つ画面に戻す', en: 'Trial: stop and go back' },
    writeHint: { ja: 'いくつでも選べます。自分で書いてもOK。', en: 'Tap as many as you like, or write your own.' },
    done: { ja: 'できた', en: 'Done' },
    play: { ja: '動画を再生', en: 'Play the video' },
    loadFail: { ja: '読み込めませんでした。もう一度開いてください。', en: 'Could not load. Please open the page again.' },
  };

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem('hvwrap26:' + k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem('hvwrap26:' + k, JSON.stringify(v)); } catch { /* private mode */ } },
  };
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

  let content, cards, pos = 0, totals = null, online = true, poll = null;
  // /?again: this phone forgets that it ever came in, the server too, and it is
  // back at the entrance. Nobody else is touched.
  if (/[?&]again\b/.test(location.search)) {
    const was = store.get('id');
    try { for (const k of Object.keys(localStorage)) if (k.startsWith('hvwrap26:')) localStorage.removeItem(k); } catch { /* private mode */ }
    const home = () => location.replace('/');
    if (was) fetch('/api/wrap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: was, leave: true, v: 1 }) }).then(home, home);
    else home();
    return;
  }
  // Another tab did that: this one must not send the old answers again.
  addEventListener('storage', () => { const now = store.get('id'); if (now && now !== id) location.reload(); });
  // Answers from the version before the live show don't count in it: begin again, once.
  if (store.get('show') !== 1) { for (const k of ['id', 'answers', 'seen', 'done', 'card', 'run', 'at', 'pos']) store.set(k, null); store.set('show', 1); }
  let id = store.get('id');
  if (!id) store.set('id', id = newId());
  const answers = store.get('answers') || {};
  let run = store.get('run') || undefined; // which trial run the answers belong to
  // Japanese unless the person picks English, whatever the phone is set to.
  let lang = store.get('lang') === 'en' ? 'en' : 'ja';

  const stage = document.getElementById('stage');
  const bar = document.getElementById('bar');
  const back = document.getElementById('back');
  const langBtn = document.getElementById('lang');
  const app = document.getElementById('app');
  const clock = document.getElementById('clock');
  const final = document.getElementById('final');
  const crowd = window.WRAP_CROWD;
  const writing = window.WRAP_WRITE;
  const asks = (c) => (c.also ? [c, c.also] : [c]); // a write card can hold a second question
  const pair = window.WRAP_PAIR;
  const matching = () => content.live.match !== false; // switched off in content.json
  const drawing = window.WRAP_DRAW;
  const shouting = window.WRAP_SHOUT;
  const champ = window.WRAP_CHAMP;

  const L = (x) => t(x, lang);
  const u = (k, v = {}) => L(UI[k]).replace(/\{(\w+)\}/g, (_, n) => v[n]);
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);
  const quizzes = () => cards.filter((c) => c.type === 'quiz');
  // Shown the answer during the show without having answered: too late now.
  const seen = new Set(store.get('seen') || []);
  const score = () => quizzes().filter((c) => answers[c.id] === c.answer).length;
  const card = (cid) => cards.find((c) => c.id === cid);

  // Where this phone left off, kept by card name so that adding or removing
  // cards does not move anyone. The lists are the card orders of earlier
  // versions, which saved a number instead ('pos', then 'at').
  const keyOf = (c) => c.id || c.type;
  const V1 = ['cover', 'bld', 'stat', 'borrow', 'tags', 'hour', 'silence', 'silence', 'bug', 'num', 'dawn', 'word', 'farewell', 'farewell', 'bow', 'results'];
  const V2 = ['cover', 'bld', 'stat', 'borrow', 'tags', 'hour', 'silence', 'bug', 'num', 'dawn', 'word', 'farewell', 'bow', 'results'];
  function savedPos() {
    const saved = store.get('card') ?? V2[store.get('at')] ?? V1[store.get('pos')];
    const key = { word: 'farewell', silence: 'bug' }[saved] || saved; // cards that are gone
    return Math.max(0, cards.findIndex((c) => keyOf(c) === key));
  }
  // A question added after this phone had already gone past it.
  const missed = (before) => cards.findIndex((c, i) => i < before && c.id && !['write', 'draw', 'champ'].includes(c.type) && !(c.type === 'number' && winner() !== undefined) && answers[c.id] === undefined && !seen.has(c.id));

  // ---------- the shared show ----------
  const T = window.WRAP_TIMELINE;
  const sock = window.WRAP_LIVE;
  let mode = 'self'; // 'self', 'wait' or 'live'
  let now = { k: 'none' }; // where the show is
  let line = null, media = [], photos = [], finale = null, shot = 0, startAt = 0, trial = false, solo = false, offset = 0, bestTrip = Infinity, timer = null, here = 0;
  const asking = () => mode === 'live' && now.phase === 'ask';
  const showing = () => mode === 'live' && now.phase === 'show';

  // A newer version is out (live.v in content.json): load it, not all phones at
  // once and not while someone types or answers. A phone that loads again stays
  // silent until it is touched. So while music plays on the waiting screen, wait
  // until its owner has been away and comes back, or until ten minutes before.
  let renewing = null;
  const listening = () => mode === 'wait' && startAt - Date.now() - offset > 600000 && window.WRAP_SOUND?.playing;
  const reload = () => { store.set('renewed', Date.now()); location.reload(); };
  function renew() {
    if (renewing) return;
    renewing = setTimeout(() => {
      renewing = null;
      if (listening() || asking() || document.hidden || document.activeElement?.matches('input, textarea') || Date.now() - (store.get('renewed') || 0) < 60000) return renew();
      reload();
    }, 1000 + Math.random() * 7000);
  }

  let newest = 0; // server time of the latest word on the show
  // Until the server has said when the show is, there is only the title to see, so
  // that nobody starts on their own while the others wait. Without a word, after 5 s.
  const PATIENCE = 5000;
  let asked = 0; // when the page began to ask
  const unsure = () => mode === 'self' && !newest && performance.now() - asked < PATIENCE;
  function clockFrom(info, sent) {
    if (!info || info.now < newest) return; // a slow reply from before the start was changed
    newest = info.now;
    if (content && info.v > content.live.v) renew();
    if (typeof sent === 'number') {
      const trip = Date.now() - sent;
      if (trip <= bestTrip) { bestTrip = trip; offset = info.now - (sent + trip / 2); }
    } else if (bestTrip === Infinity) offset = info.now - Date.now();
    trial = info.trial;
    solo = !!info.solo;
    if (JSON.stringify(info.media) !== JSON.stringify(media)) {
      media = info.media || [];
      photos = media.filter((x) => !x.finale && !x.place);
      finale = media.find((x) => x.finale) || null;
      preload();
      const tune = media.find((x) => x.place === 'song');
      window.WRAP_SOUND?.tune(tune ? '/api/wrap/media/' + tune.id : null);
      line = null;
    }
    if (!line && cards) line = T.build(cards, media, content.live.secs);
    const sameStart = startAt === info.startAt;
    startAt = info.startAt;
    // Every trial run starts clean, so the questions can be answered again.
    if (trial && info.run && run !== info.run) {
      store.set('run', run = info.run);
      if (mode === 'self') pos = 0;
      for (const k of Object.keys(answers)) if (k !== 'bld') delete answers[k];
      seen.clear();
      writing.reset();
      drawing.reset();
      shouting.reset();
      champ.reset();
      pair.reset();
      for (const k of ['answers', 'seen', 'done', 'card']) store.set(k, k === 'answers' ? answers : null);
      if (answers.bld !== undefined) sync(); // the votes were cleared there too
    }
    tick();
    if (!sameStart && mode === 'wait') render('live'); // the time on the cover
  }

  // Photos are fetched ahead, a little apart from the other phones, and played
  // from memory so that every phone shows them on time.
  const files = new Map();
  // A cut-out that became a JPEG (src/media.js) is black where it was see-through.
  // From the edge of the picture up to the white line around it, that goes again.
  async function cutOut(src) {
    const img = el('img', { src });
    await img.decode();
    const w = img.naturalWidth, h = img.naturalHeight, canvas = el('canvas', { width: w, height: h }), g = canvas.getContext('2d');
    g.drawImage(img, 0, 0);
    const pixels = g.getImageData(0, 0, w, h), d = pixels.data, seen = new Uint8Array(w * h), todo = [];
    const look = (x, y) => { const i = y * w + x; if (x >= 0 && y >= 0 && x < w && y < h && !seen[i]) { seen[i] = 1; todo.push(i); } };
    for (let x = 0; x < w; x++) { look(x, 0); look(x, h - 1); }
    for (let y = 0; y < h; y++) { look(0, y); look(w - 1, y); }
    for (let i; (i = todo.pop()) !== undefined;) {
      const light = d[i * 4 + 1], x = i % w, y = (i - x) / w;
      if (light > 235) continue; // the line
      d.set([255, 255, 255, Math.max(0, light - 32) * 1.25], i * 4); // the edge of the line is white, and half there
      look(x - 1, y); look(x + 1, y); look(x, y - 1); look(x, y + 1);
    }
    g.putImageData(pixels, 0, 0);
    return URL.createObjectURL(await new Promise((r) => canvas.toBlob(r)));
  }
  const closing = window.WRAP_FINALE;
  let loading = false;
  async function preload() {
    if (loading) return;
    loading = true;
    await new Promise((r) => setTimeout(r, 1000 + Math.random() * 4000));
    for (let x; (x = media.find((y) => !files.has(y.id) && y.place !== 'song'));) {
      files.set(x.id, null);
      try {
        const res = await fetch('/api/wrap/media/' + x.id);
        if (res.ok) { const url = URL.createObjectURL(await res.blob()); files.set(x.id, x.flat ? await cutOut(url) : url); }
      } catch { /* shown straight from the server instead */ }
      if (x === finale) closing.src(files.get(x.id) || '/api/wrap/media/' + x.id, x.silent, x.size);
    }
    loading = false;
  }
  const hidden = (c) => (c.type === 'photos' && !photos.length) || (c.type === 'finale' && !finale) || (['start', 'slam', 'champ', 'cheer'].includes(c.type) && mode !== 'live');

  let awake = null;
  async function keepAwake(on) {
    try {
      if (on && !awake && !document.hidden) { awake = await navigator.wakeLock.request('screen'); awake.onrelease = () => { awake = null; }; }
      if (!on && awake) awake.release();
    } catch { /* not supported: the phone may dim */ }
  }

  function tick() {
    if (!line) return;
    clearTimeout(timer);
    const was = now, wasMode = mode;
    now = T.at(line, startAt, Date.now() + offset);
    if (now.k === 'live') {
      mode = 'live';
      const moved = pos !== now.i || shot !== (now.m || 0) || wasMode !== 'live';
      if (moved || was.phase !== now.phase) {
        if (wasMode === 'live' && moved && cards[pos].type === 'write') for (const c of asks(cards[pos])) writing.flush(c.id); // time ran out while typing
        pos = now.i;
        shot = now.m || 0;
        const c = cards[pos];
        if (now.phase === 'show' && c.type === 'quiz' && answers[c.id] === undefined) { seen.add(c.id); store.set('seen', [...seen]); }
        if (now.phase === 'show' && c.type === 'number') champ.soon();
        render(moved && c.type !== 'start' ? 'fwd' : 'stay');
        if (now.phase === 'show' && c.id && c.type !== 'write' && !sock?.connected) sync().then(() => { if (cards[pos] === c) render('live'); });
      }
    } else if (now.k === 'wait') {
      if (mode !== 'wait') { const how = pos ? 'back' : 'live'; mode = 'wait'; pos = 0; render(how); }
    } else if (mode !== 'self') {
      mode = 'self';
      if (now.k === 'end' && wasMode === 'live') { if (matching()) pair.hold(); jump(cards.length - 1); }
      else { pos = 0; render('live'); }
    }
    midnight();
    keepAwake(mode === 'live' || (mode === 'wait' && now.left < 600000) || window.WRAP_NEWYEAR.near());
    showClock();
    if (now.left) timer = setTimeout(tick, Math.min(now.left, (now.left % 1000) || 1000) + 5);
  }

  // Midnight (newyear.js). A trial has its own, soon after the show, to try it out.
  function midnight() {
    const s = {
      start: mode === 'wait' ? startAt : 0,
      at: !trial ? Date.parse(content.live.newYear) || 0 : now.k === 'none' ? 0 : startAt + line.total + 90000,
      now: () => Date.now() + offset, ready: mode !== 'live', bar: now.k === 'end', lang, colors: content.buildings.map((b) => b.color),
    };
    window.WRAP_NEWYEAR.set(s);
    window.WRAP_FENCE.set({ ...s, from: startAt + line.total });
  }

  // Time left to answer. Only shown while an answer is possible.
  function showClock() {
    const s = Math.ceil((now.left || 0) / 1000);
    const timed = asking();
    app.classList.toggle('asking', timed);
    clock.lastChild.textContent = s;
    clock.classList.toggle('soon', s <= 5);
    const last = timed && s <= 5 && s > 0 ? String(s) : '';
    if (final.textContent !== last) final.replaceChildren(last && el('b', null, last));
    const n = document.getElementById('left');
    if (!n) return;
    // あと 5時間16分12秒
    const parts = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60], from = parts.findIndex(Boolean);
    n.dataset.parts = 3 - Math.max(0, from);
    n.replaceChildren(el('small', null, u('togo')), ...parts.map((x, i) => i >= from && el('span', null, el('b', null, x), L(UI.units)[i])).filter(Boolean));
  }

  let retry = null, tries = 0;
  async function sync() {
    clearTimeout(retry);
    const sent = Date.now();
    const has = Object.keys(answers).length > 0;
    try {
      const res = await fetch('/api/wrap', has
        ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, answers, run, v: content.live.v }) }
        : undefined);
      if (!res.ok) throw new Error(res.status);
      totals = await res.json();
      online = true;
      const live = totals.live;
      if (totals.mine) { Object.assign(answers, totals.mine); store.set('answers', answers); }
      clockFrom(live, sent);
      tries = 0;
    } catch {
      online = false;
      // An answer that did not get through goes again, a little later each time.
      if (has && tries < 8) retry = setTimeout(sync, Math.min(20000, 1500 * 1.7 ** tries++) * (.7 + Math.random() * .6));
    }
  }

  // Totals for one question. Without a connection, there is nothing to show.
  const tally = (cid) => (online && totals ? totals.q[cid] : null);
  // The number game is settled once, a moment after the time to pick is up: the
  // winning number, 0 if nobody won, undefined until then.
  const winner = () => champ.won?.n ?? totals?.won;

  // ---------- pieces ----------
  const rise = (n, i) => { n.classList.add('rise'); n.style.setProperty('--i', i); return n; };
  const h2 = (x) => el('h2', null, L(x));
  const kicker = (x) => x && el('p', { class: 'kicker' }, L(x));
  const slam = (x) => el('h1', { class: 'slam' }, L(x).split('\n').map((line, i) => el('span', { style: `--i:${i}` }, line)));
  const how = (c) => c.how && el('p', { class: 'how' }, L(c.how)); // what to do, in a word
  const note = (x) => x && el('p', { class: 'note' }, L(x));
  const btn = (label, fn, cls = '') => el('button', { class: 'go ' + cls, onclick: fn }, label);
  const nextBtn = () => mode !== 'live' && btn(u('next'), () => go(1));
  function icon(k) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 200 200');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = window.WRAP_ICONS[k]; // our own static drawings
    return s;
  }
  function countUp(node, to) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { node.textContent = to.toLocaleString('en-US'); return; }
    const t0 = performance.now();
    (function f(now) {
      const k = Math.min(1, Math.max(0, (now - t0 - 300) / 1100));
      node.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))).toLocaleString('en-US');
      if (k < 1) requestAnimationFrame(f);
    })(t0);
  }
  function bigNumber(c) {
    const n = el('span', null, '0');
    countUp(n, c.value);
    return el('div', { class: 'num' }, n, el('small', null, L(c.unit)));
  }
  // Messages as LINE shows them; one can be a picture.
  const talk = (all, long = all.some((w) => w.photo)) => el('div', { class: 'talk' + (long ? ' long' : '') }, all.map((w, i) => rise(el('p', { class: w.photo ? 'pic' : null }, el('i', { 'aria-hidden': 'true' }), el('span', null, w.photo ? icon(w.photo) : L(w)), el('time', null, w.at)), i * 5)));
  const offlineNote = () => !online && el('p', { class: 'err' }, u('offline'));

  function answer(cid, v, node) {
    if (answers[cid] !== undefined) return;
    answers[cid] = v;
    document.dispatchEvent(new CustomEvent('wrap:answer', { detail: { id: cid, node } })); // before the card is drawn again
    store.set('answers', answers);
    if (mode === 'live') { // the result comes for everyone at once
      sync();
      if (asking()) render('live');
      return;
    }
    const at = pos;
    // Show the result once totals arrive, or after a moment without them.
    const wait = new Promise((r) => setTimeout(r, 2500, 'slow'));
    const done = sync();
    Promise.race([done, wait]).then((r) => {
      if (r === 'slow') { online = false; done.then(() => { if (pos === at) render(); }); }
      if (pos === at) render('stay');
    });
  }

  function choiceList(c) {
    const mine = answers[c.id];
    const open = mode === 'live' ? asking() : mine === undefined && !seen.has(c.id);
    const free = open && mine === undefined;
    const counts = open ? null : tally(c.id);
    const total = counts ? sum(counts) : 0;
    const list = el('div', { class: c.big ? 'opts big' : 'opts' }, c.choices.map((ch, i) => {
      const cls = open ? (free ? '' : i === mine ? 'yes' : 'no') : c.answer === undefined ? (i === mine ? 'yes' : '') : (i === c.answer ? 'yes' : 'no');
      const same = counts && i === mine ? counts[i] - 1 : -1; // others who took the same
      const tag = open ? (i === mine ? u('you') : null) : [i === c.answer && u('correct'), i === mine && (same > 0 ? u('youAnd', { n: same }) : u(same === 0 && total > 1 ? 'youOnly' : 'you'))].filter(Boolean).join(' / ');
      const b = el('button', { class: 'opt ' + cls, disabled: !free, onclick: () => {
        list.querySelectorAll('button').forEach((x) => { x.disabled = true; x.classList.toggle('no', x !== b); });
        answer(c.id, i, b);
        if (ch.write && asking()) writing.focus(c.id);
      } },
      counts && el('i', { class: 'fill', style: `--p:${pct(counts[i], total)}%` }),
      el('b', { style: `background:${COLORS[i]}` }, 'ABCDE'[i]),
      c.icons?.length === c.choices.length && icon(c.icons[i]),
      el('span', null, el('span', { class: 'word' }, L(ch)), tag && el('small', { class: 'tag' }, tag)),
      counts && el('span', { class: 'pct', style: 'flex:none' }, pct(counts[i], total) + '%'));
      return b;
    }));
    if (open && !free) { list.classList.add('locked'); [...list.children].forEach((b) => b.append(el('div', { class: 'peers', 'aria-hidden': 'true' }))); queueMicrotask(() => peers(true)); }
    return { list, open, mine, counts, total };
  }
  // Once you have chosen, the others pop up on what they chose: one small ball
  // each, in the colour of their building. Before that they would give it away.
  function peers(first) {
    const c = cards[pos], node = stage.lastElementChild;
    if (!asking() || answers[c.id] === undefined) return;
    if (c.type === 'map') return map.set({ by: online && totals?.by?.[c.id] });
    const by = online && totals?.by?.[c.id], boxes = [...node.querySelectorAll('.peers')];
    if (!by || !boxes.length) return;
    const all = boxes.map((_, i) => by[i].flatMap((n, b) => Array.from({ length: Math.max(0, n - (i === answers[c.id] && b === answers.bld ? 1 : 0)) }, () => b)));
    const w = boxes[0].clientWidth, h = Math.min(...boxes.map((x) => x.clientHeight)), most = Math.max(1, ...all.map((x) => x.length));
    let d = 22;
    while (d > 6 && Math.floor((w + 3) / (d + 3)) * Math.floor((h + 3) / (d + 3)) < most) d--;
    const fresh = [];
    boxes.forEach((x, i) => {
      x.style.setProperty('--d', d + 'px');
      x.classList.toggle('tiny', d < 13);
      const had = [0, 0, 0, 0, 0];
      for (const n of [...x.children]) { const b = Number(n.dataset.b); if (++had[b] > all[i].filter((y) => y === b).length) { n.remove(); had[b]--; } }
      content.buildings.forEach((b, k) => { for (let j = had[k]; j < all[i].filter((y) => y === k).length; j++) { const n = el('i', { 'data-b': k, style: `--c:${b.color}` }, window.WRAP_SPICE?.svg(k) || 'PBRTH'[k]); fresh.push([x, n]); } });
    });
    if (!fresh.length) return;
    fresh.sort(() => Math.random() - .5);
    fresh.forEach(([x, n], i) => { n.style.setProperty('--l', Math.round(first ? 120 + (i / fresh.length) * Math.min(1600, fresh.length * 90) : i * 60) + 'ms'); x.append(n); });
    document.dispatchEvent(new CustomEvent('wrap:peers', { detail: { n: fresh.length } }));
  }

  // Where someone tapped, sent once the finger rests.
  const M = window.WRAP_MAP;
  let placed = null, placing = null;
  const map = M.map((v, node) => {
    const c = cards[pos];
    const writes = (x) => !!c.places[x - M.PLACE]?.write;
    const before = placed ? placed[1] : answers[c.id];
    placed = [c.id, v];
    document.dispatchEvent(new CustomEvent('wrap:answer', { detail: { id: c.id, node } }));
    clearTimeout(placing);
    const send = () => { place(); if (mode !== 'live') sync().then(() => { if (cards[pos] === c && !app.classList.contains('typing')) render('live'); }); };
    if (writes(v) && mode !== 'live') send(); else placing = setTimeout(send, mode === 'live' ? 400 : 1200);
    if (writes(v) !== writes(before)) render('live');
    if (writes(v)) writing.focus(c.id); // in the same tap, or the keyboard stays away
  });
  function place() {
    if (!placed) return;
    clearTimeout(placing);
    answers[placed[0]] = placed[1];
    placed = null;
    store.set('answers', answers);
    if (mode === 'live') sync();
  }

  // How many of each building, with its picture; your own building has a ring.
  function teams(counts, cls = '') {
    const box = el('div', { class: 'teams ' + cls });
    fillTeams(box, counts);
    return box;
  }
  function fillTeams(box, counts) {
    content.buildings.forEach((b, i) => {
      const n = counts[i] || 0;
      let x = box.querySelector(`[data-b="${i}"]`);
      if (!x) box.append(x = el('span', { 'data-b': i, class: i === answers.bld ? 'own' : null, style: `--c:${b.color};--i:${i}` }, el('i', { role: 'img', 'aria-label': L(b) }, window.WRAP_SPICE?.svg(i) || 'PBRTH'[i]), el('b', null, '0')));
      x.hidden = i > 3 && !n; // the ones from elsewhere, if there are any
      if (Number(x.lastChild.textContent) === n) return;
      x.lastChild.textContent = n;
      if (box.isConnected && !still.matches) x.animate([{ transform: 'scale(1.32)' }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2, 1.6, .35, 1)' });
    });
    return box;
  }
  // Answers to a question so far, by building and never which way.
  const byTeam = (cid) => { const by = online && totals?.by?.[cid]; return content.buildings.map((_, b) => (by ? sum(Object.values(by).map((x) => x[b])) : 0)); };

  // Under a question during the show: how many have answered, never which way.
  function status(c) {
    if (!asking()) return null;
    if (c.type === 'quiz' || c.type === 'map') { const box = teams(byTeam(c.id)); box.id = 'teams'; box.dataset.id = c.id; return el('div', { class: 'sofar' }, box, counted(c)); }
    return counted(c);
  }
  function counted(c) {
    return el('p', { class: 'count' }, el('span', { id: 'tally', 'data-id': c.id }, answeredText(c.id)),
      answers[c.id] !== undefined && c.type !== 'map' && ' ' + u(c.type === 'quiz' ? 'locked' : 'lockedVote'));
  }
  const answeredText = (cid) => { const a = tally(cid); const n = a ? sum(a) : 0; return n ? u('answered', { n }) + (lang === 'ja' ? '。' : '.') : ''; };
  const show = (action) => fetch('/api/wrap/show', { method: 'POST', body: JSON.stringify({ action }) }).catch(() => {});
  // Alone in a room of one's own: one button starts it, and nothing covers the show.
  const idle = () => solo && mode === 'wait' && now.left > 864e5;
  const trialBtn = () => trial && sock && (solo ? mode !== 'live' && btn(u('start'), () => show('now')) : mode === 'live'
    ? btn(u('trialStop'), () => show('planned'), 'ghost small')
    : mode === 'wait' ? btn(u('trialStart'), () => show('now'), 'solid')
      : btn(u('trialBack'), () => show('planned'), 'ghost'));

  // ---------- cards ----------
  const draw = {
    cover() {
      const saved = savedPos();
      const open = missed(saved);
      const finished = store.get('done');
      const n = totals ? totals.people : 0;
      const wait = mode === 'wait', self = !wait && !unsure() && !solo;
      const d = new Date(startAt);
      return [
        el('div', { class: 'stripes', 'aria-hidden': 'true' }, [62, 100, 44, 82].map((h, i) => el('i', { style: `height:${h}%;background:${content.buildings[i].color};--i:${i}` }))),
        el('div', { class: 'body' },
          rise(el('h1', null, el('span', null, 'H Village'), el('span', null, 'Wrap 2026')), 0),
          wait && !idle() && rise(el('div', { class: 'left', id: 'left', role: 'timer', 'aria-live': 'off' }), 1),
          ((wait && !solo) || self) && rise(el('p', { class: 'note', style: 'font-size:17px;opacity:1' }, wait
            ? u('at', { d: `${d.getMonth() + 1}/${d.getDate()}`, t: `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}` }) : u('cover')), 2),
          self && rise(el('div', { class: 'langs', role: 'group', 'aria-label': '言語 / Language' }, [['ja', '日本語'], ['en', 'English']].map(([k, name]) =>
            el('button', { lang: k, 'aria-pressed': String(lang === k), onclick: () => setLang(k) }, name))), 3),
          self && n >= 3 && rise(el('p', { class: 'kicker' }, u('joined', { n })), 4),
          wait && crowd.box),
        el('div', { class: 'stack' },
          trialBtn(),
          !self ? null : finished ? btn(u('toResults'), () => jump(cards.length - 1))
            : btn(saved > 0 ? u('resume') : u('start'), () => jump(open > 0 ? open : Math.max(1, saved))),
          self && finished && open > 0 && btn(u('newOne'), () => jump(open), 'solid')),
      ];
    },
    start(c) {
      return [el('div', { class: 'stripes', 'aria-hidden': 'true' }, content.buildings.slice(0, 4).map((b, i) => el('i', { style: `height:100%;background:${b.color};--i:${i}` }))),
        el('h1', null, L(c.title)), crowd.everyone().length > 1 && teams(content.buildings.map((_, b) => crowd.everyone().filter((x) => x.b === b).length), 'lineup')];
    },
    stat(c) {
      return [el('div', { class: 'body' }, kicker(c.kicker), bigNumber(c), rise(h2(c.title), 5), c.note && rise(note(c.note), 8)), nextBtn()];
    },
    chart(c) {
      const top = c.hours.indexOf(Math.max(...c.hours));
      return [el('div', { class: 'body' }, rise(h2(c.title), 0), rise(el('div', { class: 'num' }, L(c.big)), 2), chart(c.hours, top), rise(el('p', { class: 'say' }, L(c.note)), 8)), nextBtn()];
    },
    people(c) {
      return [el('div', { class: 'body' }, kicker(c.kicker), bigNumber(c),
        rise(h2(c.title), 5),
        el('div', { class: 'dots', 'aria-hidden': 'true' }, Array.from({ length: c.value }, (_, i) => el('i', { style: `--i:${i}` })))), nextBtn()];
    },
    tags(c) {
      return [el('div', { class: 'body' }, kicker(c.kicker),
        el('div', { class: 'tags' }, c.tags.map((x, i) => rise(el('span', { style: `background:${TAGS[i % 4]}` }, L(x)), i))),
        rise(h2(c.title), 13)), nextBtn()];
    },
    quiz(c, stay) {
      const r = choiceList(c);
      const body = el('div', { class: 'body' });
      if (r.open) {
        body.append(...[
          kicker(c.kicker),
          c.talk && talk(c.talk),
          c.icons?.length === 1 && el('div', { class: 'icons' }, rise(icon(c.icons[0]), 0)),
          h2(c.title), r.list, status(c)].filter(Boolean));
        return [body];
      }
      const hit = r.mine === c.answer;
      const parts = [
        el('div', null, el('p', { class: 'verdict' }, u(r.mine === undefined ? 'late' : hit ? 'right' : 'wrong')),
          r.counts && el('p', { class: 'count' }, u('rate', { p: pct(r.counts[c.answer], r.total) }) + (lang === 'ja' ? '・' : ' · ') + u('answered', { n: r.total }))),
        r.list,
        c.reply && talk([c.talk.at(-1), c.reply], true), note(c.explain), offlineNote(), shouting.box(c.id)].filter(Boolean);
      body.classList.add('reveal');
      body.append(...parts);
      return [body, nextBtn()];
    },
    // Tap the map: until the time is up people can move, afterwards everyone lights
    // up. A place with "write" is for those who are not on it, in their own words.
    map(c) {
      const live = mode === 'live';
      if (live && !asking()) place(); // the time is up
      const mine = placed ? placed[1] : answers[c.id];
      const open = live ? asking() : answers[c.id] === undefined;
      const own = c.places.findIndex((x) => x.write);
      const says = own >= 0 && mine === M.PLACE + own;
      map.set({
        open, mine, b: answers.bld, by: (!open || mine !== undefined) && online && totals?.by?.[c.id],
        since: live ? Date.now() + offset - startAt - now.from : 0, locked: live && !open, home: u('home'), japan: (n) => u('japan', { n }),
        far: ({ world, d, own }) => { const n = (x) => x.toLocaleString('en-US'); return { what: u(world ? 'farPair' : 'farHome'), d: u('km', { d: n(d) }), own: own && (own.top ? u('farYou') : u('farOwn', { d: n(own.d) })) }; },
        places: c.places.map((p) => ({ name: L(p), at: p.at, world: p.world })), colors: content.buildings.map((b) => b.color), label: L(c.title),
      });
      const line = own >= 0 && (says || !open) && writing.box(c.id, says && (open || !live));
      return [el('div', { class: 'body' }, h2(c.title), open && how(c), open && line, map.box, open ? status(c) : line, !open && offlineNote()), !open && nextBtn()];
    },
    // A poll: afterwards everyone is a dot in the colour of their building. Who
    // picks a choice with "write" can say it in their own words.
    poll(c) {
      const r = choiceList(c);
      const own = c.choices.findIndex((x) => x.write);
      const mine = own >= 0 && r.mine === own;
      if (r.open) return [el('div', { class: 'body' + (mine ? ' own' : '') }, kicker(c.kicker), h2(c.title), r.list, mine && writing.box(c.id, true), status(c))];
      const by = online && totals?.by?.[c.id];
      let k = 0;
      const places = by && c.choices.map((ch, i) => {
        const n = sum(by[i]);
        let me = i === r.mine;
        const dots = by[i].flatMap((m, b) => Array.from({ length: m }, () => {
          const you = me && b === answers.bld;
          if (you) me = false;
          return el('i', { class: you ? 'me' : null, style: `--c:${content.buildings[b].color};--i:${k++}` });
        }));
        return el('div', { class: 'place' + (n ? '' : ' empty') }, el('p', null, el('span', null, L(ch)), el('b', null, u('people', { n }))), n > 0 && el('div', { class: 'spots' }, dots),
          i === own && writing.box(c.id, mine && mode !== 'live'));
      });
      return [el('div', { class: 'body' + (r.total > 90 ? ' many' : '') }, h2(c.title), places, offlineNote()), nextBtn()];
    },
    write(c) {
      const open = mode !== 'live' || asking();
      if (c.also) return [el('div', { class: 'body both' + (open ? ' open' : '') }, asks(c).map((x) => el('section', null, el('div', { class: 'ask' }, h2(x.title), open && how(x)), writing.box(x.id, open)))), nextBtn()];
      return [el('div', { class: 'body' + (open ? ' open' : '') }, open && kicker(c.kicker), h2(c.title), open && note(UI.writeHint), writing.box(c.id, open)), nextBtn()];
    },
    draw(c) {
      const open = mode === 'live' ? asking() : !drawing.has();
      return [el('div', { class: 'body' + (open ? ' open' : '') }, open && kicker(c.kicker), open && h2(c.title), drawing.box(open, mode === 'live' ? now.left : 0)),
        mode !== 'live' && (open ? btn(u('done'), () => { drawing.finish(); if (drawing.has()) render('stay'); else go(1); }) : nextBtn())];
    },
    number(c) {
      const mine = answers[c.id];
      if (mode === 'live' && now.phase === 'title') return [slam(c.slam || c.title)];
      if (asking() && mine !== undefined) {
        return [el('div', { class: 'body' }, kicker(c.kicker), h2(c.title),
          el('div', { class: 'bigpick' }, el('div', { class: 'num' }, mine)), status(c))];
      }
      const w = winner(), over = w !== undefined;
      if (mine === undefined && !showing() && !(over && mode !== 'live')) {
        const grid = el('div', { class: 'grid' }, Array.from({ length: c.max }, (_, i) => el('button', { class: 'cell', style: `--i:${i}`, onclick: (ev) => {
          grid.querySelectorAll('button').forEach((x, j) => { x.disabled = true; if (j !== i) x.style.opacity = '.4'; });
          answer(c.id, i + 1, ev.currentTarget);
        } }, i + 1)));
        return [el('div', { class: 'body' }, h2(c.title), note(c.note), how(c), grid, status(c))];
      }
      const a = tally(c.id);
      const iWon = w && mine && (champ.won ? champ.won.p === crowd.me.p : mine === w);
      // Its place is kept until the winner is known, so that nothing moves then.
      const who = el(mine && mode === 'live' ? 'p' : 'h2', { class: 'victor' + (over ? '' : ' yet') }, !over ? '　' : iWon ? u('numWinYou') : w ? u('numWin', { w }) : u('numNone'));
      if (over) who.style.setProperty('--ago', `${Math.min(0, champ.since - Date.now())}ms`);
      if (mine === undefined) return [el('div', { class: 'body' }, kicker(c.kicker), el('p', { class: 'verdict' }, u('late')), who, offlineNote()), nextBtn()];
      const others = a ? Math.max(0, a[mine - 1] - 1) : 0;
      return [el('div', { class: 'body' }, kicker(c.kicker),
        el('div', { class: 'bigpick' }, el('div', { class: 'num' }, mine)),
        a && !(over && mode !== 'live') && h2(others ? u('numDup', { n: others }) : u('numAlone')),
        who, offlineNote()), nextBtn()];
    },
    slam(c) { return [slam(c.title)]; },
    cheer(c) { return [window.WRAP_CHEER.box({ card: c, L, phase: now.phase, since: Math.max(0, Date.now() + offset - startAt - now.from), still: still.matches })]; },
    champ() { return [champ.box(() => startAt + now.to - Date.now() - offset)]; },
    photos(c) {
      const x = photos[Math.min(shot, photos.length - 1)];
      const src = files.get(x.id) || '/api/wrap/media/' + x.id;
      let pic;
      if (x.type === 'video/mp4') {
        pic = el('video', { playsinline: true, loop: true, 'aria-label': x.caption || '' });
        pic.muted = true; // phones only start videos by themselves without sound
        pic.src = src;
        pic.play().catch(() => {});
      } else pic = el('img', { src, alt: x.caption || '' });
      return [el('div', { class: 'shot' }, pic), x.caption && el('div', { class: 'cap' }, el('p', null, x.caption)),
        mode !== 'live' && btn(u('next'), () => { if (shot < photos.length - 1) { shot++; render('fwd'); } else go(1); })];
    },
    finale() {
      const from = mode === 'live' ? startAt + now.from - offset : Date.now();
      const loud = btn(u('play'), () => {}, 'solid small loud'); // any touch starts it (finale.js)
      loud.hidden = true;
      if (finale) closing.src(files.get(finale.id) || '/api/wrap/media/' + finale.id, finale.silent, finale.size);
      setTimeout(() => { if (cards[pos].type === 'finale') closing.start(() => Math.max(0, (Date.now() - from) / 1000), (no) => { loud.hidden = !no; }); });
      return [closing.video, loud, nextBtn()];
    },
    farewell(c) {
      const pic = c.photo && media.filter((x) => x.place === c.photo).pop(); // from /admin, the newest
      const src = pic && (files.get(pic.id) || '/api/wrap/media/' + pic.id), whole = pic && (!pic.flat || files.get(pic.id)), img = pic && el('img', { alt: '', ...(whole && { src }) });
      if (pic && !whole) cutOut(src).then((url) => { files.set(pic.id, url); return url; }, () => src).then((url) => { img.src = url; });
      return [el('div', { class: 'body' }, kicker(c.kicker), el('div', { class: 'lines' }, c.lines.map((x, i) => rise(el('h2', null, L(x), x.icon && !pic && icon(x.icon)), i))), pic && el('figure', { class: 'left-behind' + (pic.type === 'image/jpeg' && !pic.flat ? '' : ' shape') + (pic.type === 'image/webp' ? ' strip' : '') }, icon(c.photo), img)), nextBtn()];
    },
    unsent(c) {
      const since = mode === 'live' ? Math.max(0, Date.now() + offset - startAt - now.from) : 0;
      return [window.WRAP_UNSENT.box(c, L, since, still.matches), nextBtn()];
    },
    bow(c) {
      return [el('div', { class: 'body' }, el('div', { class: 'emoji' }, el('div', { class: 'bowing' }, c.emoji)), rise(h2(c.title), 6)),
        mode !== 'live' && btn(u('toResults'), () => go(1))];
    },
    results() {
      const qs = quizzes();
      const wish = writing.list('wish').filter((x) => x.mine).sort((a, b) => a.n - b.n)[0]; // yours; the one fewest others said
      const shareText = '2026イータまとめ\n' + (wish ? wish.text + '\n' : '') + location.origin + '/?2027'; // the address whose link card LINE has right
      const body = el('div', { class: 'body res' });
      if (now.k === 'end' && matching()) { pair.ask(); body.append(pair.box); }
      body.append(el('section', null,
        el('a', { class: 'go line', style: 'display:grid;place-items:center;text-decoration:none', href: 'https://line.me/R/share?text=' + encodeURIComponent(shareText) }, u('share'))));
      const all = crowd.everyone();
      if (all.length > 1) body.append(el('section', { class: 'everyone' }, el('h3', null, u('came', { n: all.length })), content.buildings.map((b, i) => {
        const some = all.filter((x) => x.b === i), names = some.filter((x) => x.name), rest = some.length - names.length;
        return some.length > 0 && el('div', { style: `--c:${b.color}` }, el('p', null, window.WRAP_SPICE?.svg(i), el('b', null, L(b)), el('span', null, u('people', { n: some.length }))),
          el('p', { class: 'names' }, names.map((x) => el('span', { class: x.me ? 'me' : null }, x.name)), names.length > 0 && rest > 0 && el('small', null, u('unnamed', { n: rest }))));
      }).filter(Boolean)));
      if (!online || !totals) { body.append(offlineNote() || el('p', { class: 'note' }, '…')); return [body]; }
      body.append(el('section', null, h2(UI.results), el('p', { class: 'note' }, u('live', { n: totals.people }))));

      for (const c of cards.filter((x) => x.type === 'write').flatMap(asks).reverse()) {
        const list = writing.list(c.id);
        const top = list[0]?.n;
        if (top) body.append(section(c.title, list.map((x) => row(x.text, pct(x.n, top), u('people', { n: x.n }), x.mine, '#14783f'))));
      }

      const w = winner();
      if (w !== undefined) body.append(el('section', null, el('h3', null, u('game')), w ? el('div', { class: 'score' }, w) : h2(u('numNone')),
        answers.num && el('p', { class: 'note' }, `${u('you')}: ${answers.num}`)));

      body.append(section(UI.quizRate, qs.map((c) => {
        const a = tally(c.id);
        const p = pct(a[c.answer], sum(a));
        return el('div', { class: 'stack', style: 'gap:5px' }, el('p', { style: 'font-size:14px' }, L(c.title).replace(/\n/g, lang === 'ja' ? '' : ' ')), row(L(c.choices[c.answer]), p, p + '%', false, '#14783f'));
      })));

      return [body];
    },
  };
  const section = (title, rows) => el('section', null, el('h3', null, L(title)), el('div', { class: 'stack', style: 'gap:7px' }, rows));
  const row = (name, p, right, me, color, extra) => el('div', { class: 'row' }, el('i', { class: 'fill', style: `--p:${p}%;--c:${color}` }),
    el('span', null, name, extra && el('span', { class: 'you' }, extra), me && el('span', { class: 'you' }, '← ' + u('you'))), el('span', null, right));
  function chart(data, hi) {
    const max = Math.max(...data);
    return el('div', null, el('div', { class: 'chart', role: 'img', 'aria-label': data.map((v, h) => `${h}:00 ${v}`).join(', ') },
      data.map((v, h) => el('i', { class: h === hi ? 'hi' : '', style: `height:${(v / max) * 100}%;--i:${h}` }))),
    el('div', { class: 'axis', 'aria-hidden': 'true' }, ['0', '6', '12', '18', '23'].map((x) => el('span', null, x + (lang === 'ja' ? '時' : ':00')))));
  }

  // ---------- navigation ----------
  function render(how) {
    const c = cards[pos];
    const olds = [...stage.querySelectorAll('.card')]; // two if the last change is still sliding
    const old = olds.at(-1);
    if (c.type !== 'finale') closing.stop();
    const node = el('section', { class: `card t-${c.type} ${c.theme}${c.tape ? ' tape' : ''}` });
    node.append(...draw[c.type](c).filter(Boolean));
    if (mode === 'live' && trial && !solo) node.append(trialBtn());
    const landing = how === 'fwd' && old && c.type === 'bow' && grows(cards[pos - 1]) && old.classList.contains('t-quiz') && !still.matches;
    if (how === 'fwd' && !landing) node.classList.add('in');
    if (how === 'back') node.classList.add('inback');
    if (how === 'live') { node.classList.add('calm'); node.querySelectorAll('.rise').forEach((n) => n.classList.remove('rise')); }
    stage.append(node);
    if (mode === 'live' && now.phase === 'show' && grows(c)) swell(c, node);
    if (landing) land(node.querySelector('.emoji'), node);
    tell(c, node, how);
    if (how === 'live' && old) node.scrollTop = old.scrollTop;
    const drop = () => olds.forEach((x) => x.remove());
    if (how === 'fwd' && !landing) setTimeout(drop, 430); else drop();
    olds.forEach((x) => { x.inert = true; });
    chrome();
  }
  // When a quiz's answer is the emoji of the next card, it grows over the last
  // seconds of the result until it is that card, and there it lands in its place.
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const GROW = 4000; // ms
  const grows = (c) => c?.type === 'quiz' && cards[cards.indexOf(c) + 1]?.emoji === c.choices[c.answer].ja;
  const middle = (n, node) => { const a = n.getBoundingClientRect(), b = node.getBoundingClientRect(); return { x: a.x - b.x + a.width / 2, y: a.y - b.y + a.height / 2, w: b.width, h: b.height, size: parseFloat(getComputedStyle(n).fontSize) }; };
  const huge = (m) => Math.min(m.w * .95, m.h * .6); // px, how large it gets
  function swell(c, node) {
    const from = node.querySelectorAll('.opt')[c.answer]?.querySelector('.word');
    if (!from || still.matches) return;
    const next = cards[cards.indexOf(c) + 1], m = middle(from, node), size = huge(m);
    const face = el('b', { style: `font-size:${size}px` }, next.emoji), disc = el('i', { class: next.theme });
    node.append(el('div', { class: 'swell', 'aria-hidden': 'true' }, disc, face));
    const time = { duration: GROW, delay: startAt + now.to - GROW - Date.now() - offset, fill: 'both' };
    const at = `translate(${m.x - m.w / 2}px, ${m.y - m.h / 2}px)`;
    face.animate([{ transform: `${at} scale(${m.size / size})`, opacity: 0, easing: 'step-start' }, { transform: `${at} scale(${m.size / size})`, opacity: 1, offset: .001, easing: 'cubic-bezier(.55, .1, .85, .6)' }, { transform: 'none', opacity: 1 }], time);
    from.animate([{ opacity: 0 }, { opacity: 0 }], { ...time, fill: 'forwards' }); // the mark itself is what grows
    disc.animate([{ clipPath: 'circle(0%)' }, { clipPath: 'circle(0%)', offset: .55, easing: 'cubic-bezier(.6, 0, .9, .5)' }, { clipPath: 'circle(75%)' }], time);
  }
  function land(face, node) {
    const m = middle(face.firstChild, node);
    face.animate([{ transform: `translate(${m.w / 2 - m.x}px, ${m.h / 2 - m.y}px) scale(${huge(m) / m.size})` }, { transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.5, 0, .2, 1.25)', fill: 'backwards' });
  }

  // For the effects (fx.js), every time a card is drawn. `how` is 'live' or
  // 'stay' when it is the same card again. Times are in ms, by the shared clock.
  function tell(c, node, how) {
    const live = mode === 'live';
    const phase = live ? now.phase : c.choices && answers[c.id] === undefined ? 'ask' : 'show';
    const t = live ? Date.now() + offset - startAt : null;
    document.dispatchEvent(new CustomEvent('wrap:card', { detail: {
      node, how, mode, phase, type: c.type, id: c.id, mine: answers[c.id], hit: score(),
      right: c.type === 'quiz' && phase === 'show' ? answers[c.id] === c.answer : undefined,
      t, since: live ? t - now.from : null, left: live ? now.to - t : mode === 'wait' ? Math.min(startAt - Date.now() - offset, 864e5) : null,
    } }));
  }
  // Everything around the card.
  function chrome() {
    const c = cards[pos];
    const node = stage.lastElementChild;
    // Where the running bars are, also when a card is drawn again half way.
    const gone = mode === 'live' ? `--d:${now.to - now.from}ms;--l:${startAt + now.from - Date.now() - offset}ms` : null;
    bar.replaceChildren(...cards.flatMap((x, i) => {
      if (hidden(x)) return [];
      const run = mode === 'live' && i === pos; // fills up as the card's time runs out
      return el('i', { class: run ? 'run' : i <= pos ? 'on' : '', style: run ? gone : null });
    }));
    app.dataset.mode = mode;
    clock.firstChild.textContent = u('remain');
    clock.children[1].replaceChildren(asking() ? el('i', { style: gone }) : '');
    showClock();
    back.hidden = pos === 0 || mode === 'live';
    document.documentElement.lang = lang;
    bar.parentNode.classList.toggle('dark', c.theme === 'yellow' || c.type === 'start');
    langBtn.textContent = lang === 'ja' ? 'English' : '日本語';
    langBtn.hidden = pos === 0 && mode !== 'wait'; // the cover has its own switch otherwise
    const tone = getComputedStyle(node).backgroundColor;
    document.querySelector('meta[name=theme-color]').content = tone;
    app.style.backgroundColor = tone; // behind the stamps
    clearInterval(poll);
    if (c.type === 'results') {
      store.set('done', true);
      poll = setInterval(async () => { if (!document.hidden) freshen(); }, 30000); // the live connection brings most of it anyway
    }
  }
  function onTotals(t) {
    here = t.here || 0;
    crowd.here(here);
    totals = t;
    online = true;
    peers();
    const c = document.getElementById('tally');
    if (c) c.firstChild ? c.firstChild.data = answeredText(c.dataset.id) : c.append(answeredText(c.dataset.id));
    const box = document.getElementById('teams');
    if (box) fillTeams(box, byTeam(box.dataset.id));
    // Not under the fingers of someone who is writing.
    if (showing() && cards[pos].id && !['write', 'draw', 'champ'].includes(cards[pos].type) && !shouting.busy(cards[pos].id)) render('live');
  }
  if (sock) {
    sock.on('connect', () => { for (let i = 0; i < 5; i++) setTimeout(() => sock.emit('sync', Date.now()), i * 250); });
    sock.on('sync', (info) => clockFrom(info, info.sent));
    sock.on('totals', (t) => { if (cards) onTotals(t); });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (renewing && mode === 'wait' && !document.activeElement?.matches('input, textarea') && Date.now() - (store.get('renewed') || 0) > 60000) reload(); else tick();
  });

  function jump(to) {
    const dir = to >= pos ? 'fwd' : 'back';
    pos = Math.max(0, Math.min(cards.length - 1, to));
    while (hidden(cards[pos])) pos += dir === 'fwd' ? 1 : -1; // several in a row; the first and last never are
    shot = 0;
    if (pos > 0) store.set('card', keyOf(cards[pos]));
    render(dir);
    if (cards[pos].type === 'results') freshen();
  }
  const go = (d) => jump(pos + d);
  // New totals on the last card, but not under the fingers of someone writing to their match.
  async function freshen() {
    await sync();
    if (cards[pos].type === 'results' && !app.classList.contains('typing')) render('live');
  }

  back.addEventListener('click', () => go(-1));
  function setLang(k) { lang = k; store.set('lang', k); writing.relang(); pair.relang(); drawing.relang(); shouting.relang(); champ.relang(); render('live'); crowd.relang(); if (line) midnight(); }
  langBtn.addEventListener('click', () => setLang(lang === 'ja' ? 'en' : 'ja'));

  // While someone types, the page is only as tall as what the keyboard leaves.
  const view = window.visualViewport;
  function typing() {
    const on = document.activeElement?.tagName === 'INPUT' && (stage.contains(document.activeElement) || !!document.activeElement.closest('#maker'));
    app.classList.toggle('typing', on);
    app.style.height = on && view ? view.height + 'px' : '';
    app.style.transform = on && view && view.offsetTop ? `translateY(${view.offsetTop}px)` : '';
    if (on && stage.contains(document.activeElement)) document.activeElement.scrollIntoView({ block: 'nearest' }); // the keyboard may have covered it
  }
  for (const e of ['focusin', 'focusout']) document.addEventListener(e, () => setTimeout(typing));
  view?.addEventListener('resize', typing);
  view?.addEventListener('scroll', typing);

  (async function boot() {
    try {
      content = await (await fetch('/wrap/content.json')).json();
      asked = performance.now();
      cards = content.cards.filter((c) => c.type !== 'building'); // asked on the way in
      // Before the first tick: that may already draw one of these cards.
      writing.start({ cards, lang: () => lang });
      drawing.start({ lang: () => lang, buildings: content.buildings });
      shouting.start({ cards, lang: () => lang, buildings: content.buildings });
      champ.start({ cards, lang: () => lang, buildings: content.buildings, changed: () => { if (showing() && cards[pos].type === 'number') render('live'); } });
      pair.start({ lang: () => lang, buildings: content.buildings });
      line = T.build(cards, media, content.live.secs);
      tick();
    } catch {
      stage.textContent = u('loadFail');
      return;
    }
    render();
    crowd.start({
      id, b: answers.bld, buildings: content.buildings, title: content.cards.find((c) => c.type === 'building').title,
      lang: () => lang, setLang, onEnter: (b) => { answers.bld = b; store.set('answers', answers); sync(); },
    });
    setTimeout(() => { if (pos === 0 && mode === 'self') render('live'); }, PATIENCE + 50);
    await sync();
    if (pos === 0) render('live');
    // Without the live connection, still notice a changed start time.
    setInterval(() => { if (!document.hidden && !sock?.connected && mode !== 'live') sync(); }, 20000);
  })();
})();
