// Self-paced Wrap: one card at a time. Answers are kept on the phone and sent
// to /api/wrap, which returns everyone's totals.
(function () {
  'use strict';
  const { el, t } = window.HV;
  const COLORS = ['#e8322a', '#14783f', '#6a3df0', '#b87900', '#d01f6d'];
  const TAGS = ['#e8322a', '#14783f', '#6a3df0', '#a86e00'];
  const UI = {
    start: { ja: 'はじめる', en: 'Start' },
    resume: { ja: 'つづきから', en: 'Continue' },
    again: { ja: 'もう一度見る', en: 'Watch again' },
    toResults: { ja: 'みんなの結果を見る', en: 'See everyone’s results' },
    next: { ja: 'つぎへ', en: 'Next' },
    cover: { ja: '寮の1年を、2分で。\n答えると、みんなの結果が見えます。', en: 'Our year in two minutes.\nAnswer to see how everyone else did.' },
    joined: { ja: 'いま{n}人が参加', en: '{n} people so far' },
    answered: { ja: '{n}人が回答', en: '{n} answers so far' },
    right: { ja: '正解！', en: 'Correct!' },
    wrong: { ja: '残念！', en: 'Not quite!' },
    rate: { ja: 'みんなの正解率は{p}%', en: '{p}% got it right' },
    you: { ja: 'あなた', en: 'You' },
    correct: { ja: '正解', en: 'Answer' },
    offline: { ja: 'いま集計につながりません。答えはスマホに残っていて、つながったら送られます。', en: 'Can’t reach the tally right now. Your answers are saved and will be sent later.' },
    numAlone: { ja: 'いまのところ、\nだれともかぶっていない。', en: 'Nobody else has it.\nSo far.' },
    numDup: { ja: 'ほかに{n}人、\n同じ数字を選んでいる。', en: '{n} more picked\nthe same number.' },
    numWinYou: { ja: 'しかも、いま勝っています。', en: 'And you are winning right now.' },
    numWin: { ja: 'いま勝っている数字は「{w}」。', en: '{w} is winning right now.' },
    numNone: { ja: 'いまは、勝っている数字がありません。', en: 'No number is winning right now.' },
    numLater: { ja: 'あとから答える人で、まだ変わります。', en: 'It can still change as more people play.' },
    youAre: { ja: 'あなたは', en: 'You are' },
    typeShare: { ja: 'このタイプは、いま全体の{p}%', en: '{p}% of us are this type' },
    share: { ja: 'LINEで結果を送る', en: 'Share on LINE' },
    results: { ja: 'みんなの結果', en: 'Everyone’s results' },
    live: { ja: '{n}人が参加中。答える人が増えると変わります。', en: '{n} people so far. Updates as more people play.' },
    score: { ja: 'あなたの正解', en: 'Your score' },
    of: { ja: '問中', en: 'of' },
    bld: { ja: '棟ごとの正解率', en: 'Score by building' },
    none: { ja: 'まだ回答なし', en: 'No answers yet' },
    people: { ja: '{n}人', en: '{n}' },
    game: { ja: '数字の勝負：いま勝っているのは', en: 'Number game: winning now' },
    types: { ja: 'この寮にいるタイプ', en: 'Who lives here' },
    quizRate: { ja: 'クイズの正解率', en: 'How the quizzes went' },
    shareText: { ja: 'H Village Wrap 2026\n私は「{type}」{e}\nクイズは{total}問中{score}問正解でした。\n', en: 'H Village Wrap 2026\nI’m “{type}” {e}\nQuiz score: {score}/{total}\n' },
    loadFail: { ja: '読み込めませんでした。もう一度開いてください。', en: 'Could not load. Please open the page again.' },
  };

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem('hvwrap26:' + k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem('hvwrap26:' + k, JSON.stringify(v)); } catch { /* private mode */ } },
  };
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

  let content, cards, pos = 0, totals = null, online = true, poll = null, picks = [];
  let id = store.get('id');
  if (!id) store.set('id', id = newId());
  const answers = store.get('answers') || {};
  // Japanese unless the person picks English, whatever the phone is set to.
  let lang = store.get('lang') === 'en' ? 'en' : 'ja';

  const stage = document.getElementById('stage');
  const bar = document.getElementById('bar');
  const back = document.getElementById('back');
  const langBtn = document.getElementById('lang');

  const L = (x) => t(x, lang);
  const u = (k, v = {}) => L(UI[k]).replace(/\{(\w+)\}/g, (_, n) => v[n]);
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);
  const quizzes = () => cards.filter((c) => c.type === 'quiz');
  const score = () => quizzes().filter((c) => answers[c.id] === c.answer).length;
  const card = (cid) => cards.find((c) => c.id === cid);

  async function sync() {
    const has = Object.keys(answers).length > 0;
    try {
      const res = await fetch('/api/wrap', has
        ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, answers }) }
        : undefined);
      if (!res.ok) throw new Error(res.status);
      totals = await res.json();
      online = true;
      if (totals.mine) { Object.assign(answers, totals.mine); store.set('answers', answers); }
    } catch { online = false; }
  }

  // Totals for one question. Without a connection, there is nothing to show.
  const tally = (cid) => (online && totals ? totals.q[cid] : null);
  function winner() {
    const a = tally('num');
    const i = a ? a.indexOf(1) : -1;
    return i < 0 ? null : i + 1;
  }

  // ---------- pieces ----------
  const rise = (n, i) => { n.classList.add('rise'); n.style.setProperty('--i', i); return n; };
  const h2 = (x) => el('h2', null, L(x));
  const kicker = (x) => x && el('p', { class: 'kicker' }, L(x));
  const note = (x) => x && el('p', { class: 'note' }, L(x));
  const btn = (label, fn, cls = '') => el('button', { class: 'go ' + cls, onclick: fn }, label);
  const nextBtn = () => btn(u('next'), () => go(1));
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
  const offlineNote = () => !online && el('p', { class: 'err' }, u('offline'));

  function answer(cid, v) {
    if (answers[cid] !== undefined) return;
    answers[cid] = v;
    store.set('answers', answers);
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
    const open = mine === undefined;
    const counts = open ? null : tally(c.id);
    const total = counts ? sum(counts) : 0;
    const list = el('div', { class: 'opts' }, c.choices.map((ch, i) => {
      const cls = open ? '' : c.answer === undefined ? (i === mine ? 'yes' : '') : (i === c.answer ? 'yes' : 'no');
      const tag = open ? null : [i === c.answer && u('correct'), i === mine && u('you')].filter(Boolean).join(' / ');
      const b = el('button', { class: 'opt ' + cls, disabled: !open, onclick: () => {
        list.querySelectorAll('button').forEach((x) => { x.disabled = true; x.classList.toggle('no', x !== b); });
        answer(c.id, i);
      } },
      counts && el('i', { class: 'fill', style: `--p:${pct(counts[i], total)}%` }),
      el('b', { style: `background:${COLORS[i]}` }, 'ABCDE'[i]),
      el('span', null, L(ch), tag && el('small', { class: 'tag' }, tag)),
      counts && el('span', { class: 'pct', style: 'flex:none' }, pct(counts[i], total) + '%'));
      return b;
    }));
    return { list, open, mine, counts, total };
  }

  // ---------- cards ----------
  const draw = {
    cover() {
      const saved = store.get('pos') || 0;
      const finished = store.get('done');
      const n = totals ? totals.people : 0;
      return [
        el('div', { class: 'stripes', 'aria-hidden': 'true' }, [62, 100, 44, 82].map((h, i) => el('i', { style: `height:${h}%;background:${content.buildings[i].color};--i:${i}` }))),
        el('div', { class: 'body' },
          rise(el('h1', null, el('span', null, 'H Village'), el('span', null, 'Wrap 2026')), 0),
          rise(el('p', { class: 'note', style: 'font-size:17px;opacity:1' }, u('cover')), 2),
          rise(el('div', { class: 'langs', role: 'group', 'aria-label': '言語 / Language' }, [['ja', '日本語'], ['en', 'English']].map(([k, name]) =>
            el('button', { lang: k, 'aria-pressed': String(lang === k), onclick: () => setLang(k) }, name))), 3),
          n >= 3 && rise(el('p', { class: 'kicker' }, u('joined', { n })), 4)),
        el('div', { class: 'stack' },
          finished ? btn(u('toResults'), () => jump(cards.length - 1))
            : btn(saved > 0 ? u('resume') : u('start'), () => jump(Math.max(1, saved))),
          finished && btn(u('again'), () => jump(1), 'ghost solid')),
      ];
    },
    building(c) {
      const mine = answers[c.id];
      return [
        el('div', { class: 'body' }, h2(c.title), note(c.note),
          el('div', { class: 'opts' }, content.buildings.map((b, i) => el('button', {
            class: 'opt ' + (mine === i ? 'yes' : mine !== undefined ? 'no' : ''), disabled: mine !== undefined,
            onclick: () => { answers[c.id] = i; store.set('answers', answers); sync(); go(1); },
          }, el('b', { style: `background:${b.color}` }), el('span', null, L(b)))))),
        mine !== undefined && nextBtn(),
      ];
    },
    stat(c) {
      return [el('div', { class: 'body' }, kicker(c.kicker), bigNumber(c), rise(h2(c.title), 5), c.note && rise(note(c.note), 8)), nextBtn()];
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
          c.quote && el('div', { class: 'quote' }, L(c.quote)),
          c.words && el('div', { class: 'words' }, c.words.map((w, i) => rise(el('span', null, L(w)), i * 3))),
          !c.quote && c.icons && el('div', { class: 'icons' + (c.icons.length === 1 ? ' one big' : '') }, c.icons.map((k, i) => { const s = icon(k); return rise(s, i); })),
          h2(c.title), r.list].filter(Boolean));
        return [body];
      }
      const hit = r.mine === c.answer;
      const parts = [
        el('div', null, el('p', { class: 'verdict' }, u(hit ? 'right' : 'wrong')),
          r.counts && el('p', { class: 'count' }, u('rate', { p: pct(r.counts[c.answer], r.total) }) + (lang === 'ja' ? '・' : ' · ') + u('answered', { n: r.total }))),
        r.list,
        c.chart && chart(c.chart, 22),
        c.timeline && el('div', { class: 'tl' }, c.timeline.flatMap(([time, x]) => [el('b', null, time), el('span', null, L(x))])),
        note(c.explain), offlineNote()].filter(Boolean);
      body.classList.add('reveal');
      body.append(...parts);
      return [body, nextBtn()];
    },
    silence(c) {
      return [el('div', { class: 'body' }, kicker(c.kicker), el('div', { class: 'num' }, '0', el('small', null, L(c.unit))),
        rise(h2(c.title), 9), rise(note(c.note), 16)), nextBtn()];
    },
    number(c) {
      const mine = answers[c.id];
      if (mine === undefined) {
        const grid = el('div', { class: 'grid' }, Array.from({ length: c.max }, (_, i) => el('button', { class: 'cell', onclick: () => {
          grid.querySelectorAll('button').forEach((x, j) => { x.disabled = true; if (j !== i) x.style.opacity = '.4'; });
          answer(c.id, i + 1);
        } }, i + 1)));
        return [el('div', { class: 'body' }, kicker(c.kicker), h2(c.title), note(c.note), grid)];
      }
      const a = tally(c.id);
      const w = winner();
      const others = a ? Math.max(0, a[mine - 1] - 1) : 0;
      return [el('div', { class: 'body' }, kicker(c.kicker),
        el('div', { class: 'bigpick' }, el('div', { class: 'num' }, mine)),
        a && h2(others ? u('numDup', { n: others }) : u('numAlone')),
        a && el('p', { class: 'note', style: 'font-weight:700;font-size:17px;opacity:1' }, w === mine ? u('numWinYou') : w ? u('numWin', { w }) : u('numNone')),
        a && el('p', { class: 'note' }, u('numLater')), offlineNote()), nextBtn()];
    },
    vote(c) {
      const r = choiceList(c);
      return [el('div', { class: 'body' }, kicker(c.kicker), h2(c.title), r.list,
        !r.open && r.counts && el('p', { class: 'count' }, u('answered', { n: r.total })),
        !r.open && note(c.explain), !r.open && offlineNote()), !r.open && nextBtn()];
    },
    typetest(c) {
      const mine = answers[c.id];
      if (mine === undefined) {
        const [q, ...two] = c.questions[picks.length];
        return [el('div', { class: 'body' }, el('p', { class: 'kicker' }, `${L(c.kicker)}  ${picks.length + 1}/${c.questions.length}`), h2(q),
          el('div', { class: 'opts' }, two.map((x, i) => el('button', { class: 'opt', style: 'min-height:78px', onclick: () => {
            picks.push(i);
            if (picks.length < c.questions.length) return render('step');
            const v = picks[0] * 4 + picks[1] * 2 + picks[2];
            picks = [];
            answer(c.id, v);
          } }, el('b', { style: `background:${COLORS[i]}` }, 'AB'[i]), el('span', null, L(x))))))];
      }
      const ty = content.types[mine];
      const a = tally(c.id);
      return [el('div', { class: 'body' }, el('p', { class: 'kicker' }, u('youAre')),
        rise(el('div', { class: 'emoji' }, ty.e), 1), rise(el('h2', { style: 'font-size:clamp(32px,9.4vw,44px)' }, L(ty)), 3), rise(el('p', { class: 'note', style: 'font-size:18px;opacity:1' }, L(ty.d)), 5),
        a && rise(el('p', { class: 'count' }, u('typeShare', { p: pct(a[mine], sum(a)) })), 7), offlineNote()), nextBtn()];
    },
    farewell(c) {
      return [el('div', { class: 'body' }, kicker(c.kicker), el('div', { class: 'lines' }, c.lines.map((x, i) => rise(h2(x), i)))), nextBtn()];
    },
    bow(c) {
      return [el('div', { class: 'body' }, el('div', { class: 'emoji bowing' }, c.emoji), el('p', { class: 'kicker' }, `${L(c.kicker)}${lang === 'ja' ? '　' : ': '}${c.value}${lang === 'ja' ? '' : ' '}${L(c.unit)}`), rise(h2(c.title), 6)),
        btn(u('toResults'), () => go(1))];
    },
    results() {
      const ty = content.types[answers.type];
      const qs = quizzes();
      const shareText = u('shareText', { type: ty ? L(ty) : '', e: ty ? ty.e : '', total: qs.length, score: score() }) + location.origin + '/';
      const body = el('div', { class: 'body res' });
      body.append(el('section', null,
        el('h3', null, u('score')),
        el('div', { class: 'score' }, score(), el('small', null, ' / ' + qs.length)),
        ty && el('p', { style: 'font-weight:800;font-size:19px' }, `${ty.e} ${L(ty)}`),
        ty && el('a', { class: 'go line', style: 'display:grid;place-items:center;text-decoration:none', href: 'https://line.me/R/share?text=' + encodeURIComponent(shareText) }, u('share'))));
      if (!online || !totals) { body.append(offlineNote() || el('p', { class: 'note' }, '…')); return [body]; }
      body.append(el('section', null, h2(UI.results), el('p', { class: 'note' }, u('live', { n: totals.people }))));

      const word = card('word');
      const wc = tally('word');
      body.append(section(word.title, word.choices.map((x, i) => [L(x), wc[i], i === answers.word]).sort((a, b) => b[1] - a[1])
        .map(([n, v, me], i) => row(n, pct(v, sum(wc)), pct(v, sum(wc)) + '%', me, i ? '#3b2a72' : '#6a3df0'))));

      const w = winner();
      body.append(el('section', null, el('h3', null, u('game')), el('div', { class: 'score' }, w ?? '－'),
        answers.num && el('p', { class: 'note' }, `${u('you')}: ${answers.num}`)));

      const bl = totals.buildings.map((b, i) => ({ ...b, i, p: pct(b.correct, b.answered) })).sort((a, b) => (b.answered > 0) - (a.answered > 0) || b.p - a.p);
      body.append(section(UI.bld, bl.map((b) => {
        const def = content.buildings[b.i];
        return row(L(def), b.p, b.answered ? `${b.p}%` : u('none'), b.i === answers.bld, def.color + 'aa', u('people', { n: b.people }));
      })));

      body.append(section(UI.quizRate, qs.map((c) => {
        const a = tally(c.id);
        const p = pct(a[c.answer], sum(a));
        return el('div', { class: 'stack', style: 'gap:5px' }, el('p', { style: 'font-size:14px' }, L(c.title).replace(/\n/g, lang === 'ja' ? '' : ' ')), row(L(c.choices[c.answer]), p, p + '%', false, '#14783f'));
      })));

      const tc = tally('type');
      body.append(section(UI.types, content.types.map((x, i) => [x, tc[i], i === answers.type]).sort((a, b) => b[1] - a[1])
        .map(([x, v, me]) => row(`${x.e} ${L(x)}`, pct(v, sum(tc)), u('people', { n: v }), me, '#8b1f51'))));
      body.append(btn(u('again'), () => jump(0), 'ghost'));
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
  function render(mode) {
    const c = cards[pos];
    const old = stage.querySelector('.card');
    const node = el('section', { class: `card t-${c.type} ${c.theme}${c.tape ? ' tape' : ''}` });
    node.append(...draw[c.type](c).filter(Boolean));
    if (mode === 'fwd') node.classList.add('in');
    if (mode === 'back') node.classList.add('inback');
    if (mode === 'live') { node.querySelectorAll('.rise').forEach((n) => n.classList.remove('rise')); }
    stage.append(node);
    if (mode === 'live' && old) node.scrollTop = old.scrollTop;
    const drop = () => old && old.remove();
    if (mode === 'fwd') setTimeout(drop, 430); else drop();
    if (old) old.inert = true;
    bar.replaceChildren(...cards.map((_, i) => el('i', { class: i <= pos ? 'on' : '' })));
    back.hidden = pos === 0;
    document.documentElement.lang = lang;
    bar.parentNode.classList.toggle('dark', c.theme === 'yellow');
    langBtn.textContent = lang === 'ja' ? 'English' : '日本語';
    langBtn.hidden = pos === 0; // the cover has its own switch
    document.querySelector('meta[name=theme-color]').content = getComputedStyle(node).backgroundColor;
    clearInterval(poll);
    if (c.type === 'results') {
      store.set('done', true);
      poll = setInterval(async () => { if (document.hidden) return; await sync(); if (cards[pos].type === 'results') render('live'); }, 10000);
    }
  }
  function jump(to) {
    const dir = to >= pos ? 'fwd' : 'back';
    pos = Math.max(0, Math.min(cards.length - 1, to));
    picks = [];
    if (pos > 0) store.set('pos', pos);
    render(dir);
    if (cards[pos].type === 'results') sync().then(() => { if (cards[pos].type === 'results') render('live'); });
  }
  const go = (d) => jump(pos + d);

  back.addEventListener('click', () => { if (picks.length) { picks.pop(); render('back'); } else go(-1); });
  function setLang(k) { lang = k; store.set('lang', k); render('live'); }
  langBtn.addEventListener('click', () => setLang(lang === 'ja' ? 'en' : 'ja'));

  (async function boot() {
    try {
      content = await (await fetch('/wrap/content.json')).json();
      cards = content.cards;
    } catch {
      stage.textContent = u('loadFail');
      return;
    }
    render();
    await sync();
    if (pos === 0) render('live');
  })();
})();
