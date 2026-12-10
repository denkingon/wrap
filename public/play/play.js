(function () {
  'use strict';
  const { el, t, fmt, syncClock, now, CHOICE_COLORS, CHOICE_MARKS, buildingOf } = HV;

  const S = {
    ja: {
      join: '参加する', name: 'ニックネーム', namePh: 'スクリーンに出る名前', building: '住んでいる棟',
      welcome: 'H Village の1年を、みんなで振り返ろう', look: 'スクリーンを見てね！', waitNext: '次の問題を待ってね',
      answered: '回答しました！', waitReveal: '結果発表を待ってね', timeup: '時間切れ…', noAnswer: '今回は回答なし',
      correct: '正解！', wrong: '残念！', rank: (r, n) => `${n}人中 ${r}位`, pts: 'pt', thanks: 'みんなの回答ありがとう',
      pollDone: '投票しました！', offline: '接続が切れました。再接続中…', kicked: '司会者によって退出しました',
      errName: 'ニックネームを入れてね', errBld: '棟を選んでね', yourBld: (b, r) => `${b}は いま ${r}位`,
    },
    en: {
      join: 'Join', name: 'Nickname', namePh: 'Shown on the screen', building: 'Your building',
      welcome: "Let's look back on our year at H Village", look: 'Look at the screen!', waitNext: 'Wait for the next question',
      answered: 'Answer sent!', waitReveal: 'Wait for the reveal', timeup: "Time's up…", noAnswer: 'No answer this time',
      correct: 'Correct!', wrong: 'Not quite!', rank: (r, n) => `#${r} of ${n}`, pts: 'pt', thanks: 'Thanks for voting',
      pollDone: 'Vote sent!', offline: 'Connection lost. Reconnecting…', kicked: 'You were removed by the host',
      errName: 'Enter a nickname', errBld: 'Pick your building', yourBld: (b, r) => `${b} is #${r} right now`,
    },
  };

  let lang = localStorage.getItem('hv.lang') || ((navigator.language || '').startsWith('ja') ? 'ja' : 'en');
  let playerId = localStorage.getItem('hv.playerId') || null;
  let state = null;
  let renderedKey = null;
  let picked = null; // optimistic local pick
  const form = { name: localStorage.getItem('hv.name') || '', building: localStorage.getItem('hv.building') || '' };
  const app = document.getElementById('app');
  const L = () => S[lang];

  // ---------- language ----------
  function setLang(l) {
    lang = l;
    localStorage.setItem('hv.lang', l);
    document.documentElement.lang = l;
    document.querySelectorAll('.lang button').forEach((b) => b.classList.toggle('on', b.dataset.lang === l));
    renderedKey = null;
    render();
  }
  document.querySelectorAll('.lang button').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));

  // ---------- socket ----------
  const socket = io({ auth: { role: 'player', playerId }, reconnectionDelayMax: 3000 });
  socket.on('connect', () => (document.getElementById('offline').hidden = true));
  socket.on('disconnect', () => {
    const o = document.getElementById('offline');
    o.textContent = L().offline;
    o.hidden = false;
  });
  socket.on('state', (s) => {
    syncClock(s.serverNow);
    if (state && s.stepIndex !== state.stepIndex) picked = null;
    state = s;
    if (!s.me && playerId) {
      // Server doesn't know us (restarted or reset): show the join form again.
      playerId = null;
      localStorage.removeItem('hv.playerId');
    }
    render();
  });
  socket.on('reset', () => {
    playerId = null;
    localStorage.removeItem('hv.playerId');
    socket.auth.playerId = null;
  });
  socket.on('kicked', () => {
    playerId = null;
    localStorage.removeItem('hv.playerId');
    socket.auth.playerId = null;
    alertBox(L().kicked);
  });

  function alertBox(msg) {
    app.replaceChildren(el('div', { class: 'center' }, el('div', { class: 'big' }, msg)));
  }

  // ---------- render ----------
  function render() {
    if (!state) return;
    const me = state.me;
    const key = [lang, !!me, state.stepIndex, state.phase, state.myAnswer, picked, me && me.score, me && me.rank, me && me.of].join('|');
    if (key === renderedKey) return;
    renderedKey = key;
    if (!me) return app.replaceChildren(...joinView());
    app.replaceChildren(meBar(me), ...stepView());
  }

  function joinView() {
    const err = el('div', { class: 'error' });
    const input = el('input', { maxlength: '20', value: form.name, placeholder: L().namePh, autocomplete: 'nickname', enterkeyhint: 'done' });
    input.addEventListener('input', () => (form.name = input.value));
    const grid = el('div', { class: 'bld-grid' });
    (state.buildings || []).forEach((b) => {
      const btn = el('button', { type: 'button', class: (b.id === 'other' ? 'wide ' : '') + (form.building === b.id ? 'on' : ''), style: form.building === b.id ? { background: b.color, borderColor: b.color } : { borderColor: b.color } },
        lang === 'ja' ? b.ja : b.en, el('span', { class: 'en' }, lang === 'ja' ? b.en : b.ja));
      btn.addEventListener('click', () => {
        form.building = b.id;
        renderedKey = null;
        render();
      });
      grid.append(btn);
    });
    const go = el('button', { class: 'primary', type: 'button' }, L().join);
    go.addEventListener('click', () => {
      const name = form.name.trim();
      if (!name) return (err.textContent = L().errName);
      if (!form.building) return (err.textContent = L().errBld);
      go.disabled = true;
      socket.emit('join', { name, building: form.building }, (r) => {
        go.disabled = false;
        if (!r || !r.ok) return (err.textContent = (r && r.reason) || 'error');
        playerId = r.playerId;
        localStorage.setItem('hv.playerId', playerId);
        localStorage.setItem('hv.name', name);
        localStorage.setItem('hv.building', form.building);
        socket.auth.playerId = playerId;
      });
    });
    return [
      el('h1', {}, L().welcome),
      el('div', { class: 'field' }, el('label', {}, L().name), input),
      el('div', { class: 'field' }, el('label', {}, L().building), grid),
      err,
      go,
    ];
  }

  function meBar(me) {
    const b = buildingOf(state.buildings, me.building);
    return el('div', { class: 'me' },
      el('span', { class: 'badge', style: { background: b.color } }),
      el('span', { class: 'name' }, me.name),
      el('span', { class: 'rank' }, L().rank(me.rank, me.of)),
      el('span', { class: 'score' }, fmt(me.score) + ' ' + L().pts));
  }

  function stepView() {
    const s = state.step;
    if (s.type === 'quiz' || s.type === 'poll') return questionView(s);
    if (s.type === 'buildings' || s.type === 'end') {
      const board = state.buildingBoard || [];
      const i = board.findIndex((r) => r.id === state.me.building);
      const b = buildingOf(state.buildings, state.me.building);
      return [el('div', { class: 'center' },
        el('div', { class: 'emoji' }, s.type === 'end' ? '🎄' : '🏠'),
        i >= 0 ? el('div', { class: 'big' }, L().yourBld(lang === 'ja' ? b.ja : b.en, i + 1)) : null,
        el('div', { class: 'muted' }, L().look))];
    }
    return [el('div', { class: 'center' },
      el('div', { class: 'emoji' }, '👀'),
      el('div', { class: 'big' }, L().look),
    )];
  }

  function questionView(s) {
    const phase = state.phase;
    const mine = state.myAnswer != null ? state.myAnswer : picked;
    const isPoll = s.type === 'poll';
    const out = [el('div', { class: 'q' }, t(s.question, lang))];

    if (phase === 'revealed') {
      if (isPoll) {
        out.push(el('div', { class: 'result nil' }, el('div', { class: 'big' }, mine != null ? L().pollDone : L().noAnswer), el('div', { class: 'muted' }, L().look)));
      } else if (state.result) {
        out.push(el('div', { class: 'result ' + (state.result.correct ? 'ok' : 'ng') },
          el('div', { class: 'emoji' }, state.result.correct ? '🎉' : '😵'),
          el('div', { class: 'big' }, state.result.correct ? L().correct : L().wrong),
          state.result.correct ? el('div', { class: 'big' }, '+' + fmt(state.result.points) + ' ' + L().pts) : null));
      } else {
        out.push(el('div', { class: 'result nil' }, el('div', { class: 'big' }, L().noAnswer)));
      }
      if (!isPoll && state.correctAnswer != null) out.push(choicesView(s, state.correctAnswer, true));
      return out;
    }

    if (mine != null) {
      out.push(el('div', { class: 'center' }, el('div', { class: 'emoji' }, '✅'), el('div', { class: 'big' }, isPoll ? L().pollDone : L().answered), el('div', { class: 'muted' }, L().waitReveal)));
      out.push(choicesView(s, mine, true));
      return out;
    }
    if (phase === 'locked') {
      out.push(el('div', { class: 'center' }, el('div', { class: 'emoji' }, '⏰'), el('div', { class: 'big' }, L().timeup)));
      return out;
    }
    out.push(el('div', { class: 'timebar' }, el('div', { id: 'timefill', style: { width: '100%' } })));
    out.push(choicesView(s, null, false));
    return out;
  }

  function choicesView(s, highlight, disabled) {
    const box = el('div', { class: 'answers' + (s.choices.length > 4 || s.choices.some((c) => t(c, lang).length > 22) ? ' many' : '') });
    if (disabled) box.style.flex = '0';
    s.choices.forEach((c, i) => {
      const cls = highlight == null ? '' : i === highlight ? 'picked' : 'dim';
      const btn = el('button', { type: 'button', class: cls, style: { background: CHOICE_COLORS[i], minHeight: disabled ? '56px' : null }, disabled: disabled || null },
        el('span', { class: 'mark' }, CHOICE_MARKS[i]), t(c, lang));
      if (!disabled) btn.addEventListener('click', () => answer(i));
      box.append(btn);
    });
    return box;
  }

  function answer(i) {
    if (picked != null) return;
    picked = i;
    if (navigator.vibrate) navigator.vibrate(30);
    render();
    socket.emit('answer', i, (r) => {
      if (!r || !r.ok) {
        if (r && r.reason === 'already_answered') return;
        picked = null;
        renderedKey = null;
        render();
      }
    });
  }

  function loop() {
    const f = document.getElementById('timefill');
    if (f && state && state.deadline && state.phase === 'open') {
      const left = Math.max(0, state.deadline - now());
      f.style.width = Math.min(100, (left / (state.timeTotal || 20000)) * 100) + '%';
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  setLang(lang);
})();
