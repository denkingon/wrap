// The box on the waiting screen for sending one phrase of the year.
// One element is reused across redraws, so half-typed text is never lost.
(function () {
  'use strict';
  const { el, t } = window.HV;
  const MAX = 14; // same limit as src/words.js
  const KEY = 'hvwrap26:phrase';
  const UI = {
    hint: { ja: '寮でよく聞いた言葉をひとつ送ってください。本番でみんなで投票します。', en: 'Send one phrase you kept hearing in the dorm. We vote on them during the show.' },
    ph: { ja: '14文字まで', en: 'Up to 14 letters' },
    send: { ja: '送る', en: 'Send' },
    sent: { ja: '送った言葉', en: 'You sent' },
    change: { ja: '変える', en: 'Change' },
    count: { ja: '{n}人が送りました', en: '{n} sent so far' },
    long: { ja: '14文字までにしてください。', en: 'Please keep it to 14 letters.' },
    closed: { ja: '受付は終わりました。', en: 'This has closed.' },
    fail: { ja: '送れませんでした。もう一度押してください。', en: 'Could not send. Please try again.' },
  };
  let title = '', lang = 'ja', id = '', n = 0, box = null, input, form, done, said, err, mine = '', busy = false, problem = '';
  try { mine = JSON.parse(localStorage.getItem(KEY)) || ''; } catch { /* nothing sent yet */ }

  function make() {
    input = el('input', { type: 'text', enterkeyhint: 'send', autocomplete: 'off', maxlength: 60 });
    form = el('form', { onsubmit: send }, input, el('button', { type: 'submit' }));
    said = el('strong');
    done = el('div', { class: 'sent' }, el('span', null, el('small'), said), el('button', { type: 'button', onclick: () => { input.value = mine; mine = ''; draw(); input.focus(); } }));
    err = el('p', { class: 'say', role: 'status' });
    box = el('div', { class: 'phrase' }, el('p', { class: 'ask' }), el('p', { class: 'hint' }), form, done, err);
  }
  function draw() {
    const L = (k) => t(UI[k], lang);
    box.querySelector('.ask').textContent = title;
    box.querySelector('.hint').textContent = L('hint');
    input.placeholder = L('ph');
    input.setAttribute('aria-label', title);
    form.lastChild.textContent = L('send');
    form.lastChild.disabled = busy;
    done.querySelector('small').textContent = L('sent');
    done.lastChild.textContent = L('change');
    said.textContent = mine;
    form.hidden = !!mine;
    done.hidden = !mine;
    err.textContent = problem ? L(problem) : n > 0 ? L('count').replace('{n}', n) : '';
    err.classList.toggle('bad', !!problem);
  }
  async function send(ev) {
    ev.preventDefault();
    const text = input.value.trim();
    if (!text || busy) return;
    if (Array.from(text).length > MAX) { problem = 'long'; draw(); return; }
    busy = true; problem = ''; draw();
    try {
      const r = await fetch('/api/wrap/word', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, text }) });
      const j = await r.json();
      if (r.ok) {
        mine = j.word;
        try { localStorage.setItem(KEY, JSON.stringify(mine)); } catch { /* private mode */ }
        input.blur();
      } else problem = j.error === 'closed' ? 'closed' : j.error === 'bad word' ? 'long' : 'fail';
    } catch { problem = 'fail'; }
    busy = false;
    draw();
  }

  window.WRAP_WORDS = {
    box(device, language, heading) { id = device; lang = language; title = heading; if (!box) make(); draw(); return box; },
    count(people) { n = people || 0; if (box) draw(); },
  };
})();
