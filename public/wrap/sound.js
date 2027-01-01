// The sound: a crowd that gets louder the more people stamp, the effects and the
// music. All of it was made for this page (scripts in sound/).
// Browsers stay silent until someone has touched the page. An iPhone on silent
// stays silent too, unless its owner asks for the sound: with the button on the
// waiting screen, or by switching the sound off and on.
(function () {
  'use strict';
  const AC = window.AudioContext || window.webkitAudioContext;
  const tools = document.querySelector('.tools');
  if (!AC || !window.OfflineAudioContext || !tools) return;
  const { el } = window.HV;
  const KEY = 'hvwrap26:sound', LOUD = 'hvwrap26:loud';
  const read = (k = KEY) => { try { return localStorage.getItem(k); } catch { return null; } };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const perf = () => performance.now();

  // Where each sound is in the file: [start, length] in seconds (sound/build.py).
  const FX = /*fx*/{ pop: [0.454, 0.11], stamp: [0.654, 0.16], ball: [0.904, 0.2], lock: [1.194, 0.7336], join: [2.0176, 0.7798], shutter: [2.8874, 0.1753], whoosh: [3.1527, 0.5439], taiko: [3.7866, 0.7061], hit: [4.5827, 1.7723], blast: [6.4449, 1.999], drop: [8.5339, 2.2729], count: [10.8968, 1.2739], heart: [12.2608, 0.41], clack: [12.7608, 0.3], reel: [13.1508, 0.018], roll: [13.2588, 1.2638], rise: [14.6125, 3.9997], win: [18.7022, 2.1326], lose: [20.9248, 2.3991], choose0: [23.4139, 0.983], choose1: [24.4869, 0.9893], choose2: [25.5663, 0.9443], choose3: [26.6006, 0.9732], choose4: [27.6637, 0.9454], enter: [28.6992, 1.4899], bell: [30.2791, 6.9], firework: [37.2691, 1.9362], calm: [39.2953, 2.3209], shout1: [41.7062, 0.8004], shout2: [42.5966, 0.866], shout3: [43.5526, 0.8802], shout4: [44.5228, 0.8524], shout5: [45.4651, 0.824], shout6: [46.3791, 0.8336], shout7: [47.3027, 0.8204], waa1: [48.2132, 1.9588], waa2: [50.262, 2.8274], waa3: [53.1794, 3.9471], roar: [57.4165, 8] }/*fx*/;
  let LOOPS = /*loops*/{ wait: [0.70397, 16], main: [17.304, 16], think: [33.904, 16], calm: [50.504, 16], final: [67.104, 16] }/*loops*/;
  const CLICK = 0.1; // both files begin with a click here: decoders add different delays

  let on = read() !== '0', asked = read(LOUD) === '1';
  const CHEERS = 0.5; // the crowd under everything else: at 1 it was too loud
  let ctx = null, out = null, buses = null;
  const files = { fx: null, music: null, cheer: null }; // { buffer, shift }
  // `ran`: it has been heard. `lost`: it stopped since, so the music is no longer
  // in step. `stalled`: the browser says "running" but its clock stands still.
  let ran = false, lost = false, stalled = false, clockAt = -1, movedAt = 0, triedAt = 0, brokenAt = 0, opening = false;
  // This tab was playing before the page loaded itself again for a new version.
  const PLAYED = 'hvwrap26:played';
  let again = false;
  try { again = sessionStorage.getItem(PLAYED) === '1'; } catch { /* private mode */ }

  async function load(name, url = `/wrap/${name}.mp3?2`) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(res.status);
    const data = await res.arrayBuffer();
    const buffer = await new Promise((ok, no) => { const p = new OfflineAudioContext(2, 1, 44100).decodeAudioData(data, ok, no); p?.catch?.(no); });
    const x = buffer.getChannelData(0), end = Math.min(x.length, buffer.sampleRate * 0.4);
    let i = 0;
    while (i < end && Math.abs(x[i]) < 0.4) i++;
    return { buffer, shift: i < end ? i / buffer.sampleRate - CLICK : 0 };
  }
  let loading = false;
  function prepare() {
    if (loading || !on) return;
    loading = true;
    load('fx').then((x) => { files.fx = x; }).catch(() => {}).then(() => load('music')).then((x) => { usual.music = x; files.music ||= x; tick(); }).catch(() => {});
  }

  // Another song for the whole Wrap, uploaded from /admin (never in this
  // repository). Until it is here, or if it cannot be read, the usual music plays.
  // A short file is two loops of 8 bars at 140 a minute, the quiet one and the one
  // that pushes. A long one is a whole song, which starts one second into the
  // file; SCORE and PARTS say which of its bars play when.
  const BAR = 1.681791, DROP = 1 + 27.08; // seconds: a bar, and where the first chorus (bar 0) begins in the file
  // The show: [bar of the show, bar of the song, bars, loudness, low-pass from, to].
  // Bar 0 of the show is the winner of the number game, 156 seconds after the start,
  // and there the first chorus comes. Every change is on a bar.
  const WINNER = 156;
  const SCORE = [
    [-96, -14, 8, 0.68], [-88, -14, 8, 0.72], [-80, -14, 8, 0.76], // the intro
    [-72, 16, 16, 0.69], [-56, 24, 8, 0.75], [-48, 16, 8, 0.74], // the quizzes
    [-40, 0, 8, 0.73, 500, 900], [-32, 8, 8, 0.76, 900, 2200], // the chorus, still far away
    [-24, 24, 8, 0.84], [-16, -16, 16, 1.02], // the number: holding back
    [0, 0, 12, 1.05], // the winner
    [12, 16, 8, 0.63], [20, -14, 8, 0.72], [28, -14, 8, 0.81], // those who left, and next year
    [36, 24, 8, 0.75], [44, 24, 8, 0.84], [52, -8, 8, 1.07], // the sheep
    [60, 32, 16, 1.12], [76, 48, 8, 1.18], // the last chorus, up to the video
  ];
  // Alone, and after the show: [bar of the song, bars, loudness], round and round.
  const PARTS = {
    calm: [[-14, 8, 0.76]], verse: [[16, 16, 0.73]], near: [[24, 8, 0.84]], rise: [[-14, 6, 0.89], [-8, 8, 1.01]], chorus: [[32, 16, 1.06], [48, 8, 1.05]],
    whole: [[-16, 16, 0.91], [0, 16, 1], [16, 16, 0.82], [32, 16, 1], [48, 14, 0.99]],
  };
  // The closing videos have the song in them. From `at` seconds on, a little before
  // its sound fades, the song here takes over: at the same place (the video's
  // seconds + `song`) and as loud (`level`). It then goes on through the end and the
  // results. By the size of the file; with another video the song begins anew.
  const CLOSING = {
    11513006: { at: 53.4, song: -19.8201, level: 1.25 }, // finale_v29
    11860970: { at: 61, song: 32.3516, level: 1.48 }, // finale_v31, in its last, black bar
  };
  let whole = false;
  let tuneUrl = null, tuneTries = 0, tuneAt = 0, swap = null, during = false;
  const usual = { music: null, loops: LOOPS };
  function tune(url) {
    if (url === tuneUrl) return;
    if (tuneUrl && LOOPS !== usual.loops) { files.music = usual.music; LOOPS = usual.loops; LOOP = 16; whole = false; fade(0.4); }
    swap = null;
    tuneUrl = url; tuneTries = 0; tuneAt = perf() + Math.random() * 3000; // not all phones at once
  }
  function fetchTune() {
    if (!tuneUrl || tuneTries > 3 || perf() < tuneAt) return;
    const url = tuneUrl;
    tuneTries++;
    tuneAt = perf() + 20000; // if it fails, again
    load('music', url).then((x) => {
      if (url !== tuneUrl) return;
      tuneTries = 9;
      const quiet = [1, 13.71429], push = [15.81429, 13.71429];
      swap = () => {
        swap = null;
        files.music = x;
        LOOPS = { wait: quiet, calm: quiet, think: quiet, main: push, final: push };
        LOOP = 13.71429;
        whole = x.buffer.duration > 60;
        fade(0.4);
      };
      if (!during) { swap(); tick(); } // in the show, only when the card changes (scene)
    }).catch(() => {});
  }

  // ---------- on and off ----------
  const WAVES = '<path d="M11 5 6.5 9H3v6h3.5L11 19z" fill="currentColor" stroke-linejoin="round"/>';
  const icon = () => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">${WAVES}${on && !asleep() ? '<path d="M15 9a4.2 4.2 0 0 1 0 6M18 6a8.4 8.4 0 0 1 0 12"/>' : '<path d="m15.5 9.5 5 5m0-5-5 5"/>'}</svg>`;
  const button = el('button', { id: 'sound', type: 'button', 'aria-label': '音 / Sound', onclick: () => { if (slept) { slept = false; wake(); } else turn(!on); } });
  // After the page reloads itself for a new version, phones stay silent until the
  // first touch. Then the switch is yellow and crossed out, and a tap on it wakes
  // the sound instead of turning it off.
  let slept = false;
  const asleep = () => on && (ctx?.state !== 'running' || stalled);
  button.addEventListener('pointerdown', () => { slept = asleep(); });
  function show() { button.innerHTML = icon(); button.classList.toggle('asleep', asleep()); button.setAttribute('aria-pressed', String(on && !asleep())); }
  document.getElementById('lang')?.before(button);
  show();
  function turn(x) {
    on = x;
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* private mode */ }
    show();
    if (on) wake(); else offer();
    if (out) out.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.04);
    window.WRAP_FINALE?.turned();
  }

  // Whether an iPhone is on silent cannot be seen from here, so every iPhone gets
  // the button (its words are in look.css). It goes away once it has been tapped.
  const louder = el('button', { id: 'louder', type: 'button', 'aria-label': 'マナーモードでも鳴らす / Play sound on silent', onclick: louden });
  // The music was on before the page loaded itself again, and the phone wants a touch first.
  const touch = el('button', { id: 'touch', type: 'button', 'aria-label': '画面にさわると、曲が続きます / Tap to go on with the music' });
  function offer() {
    if (again && asleep()) window.WRAP_CROWD?.box.append(touch); else touch.remove();
    if (touch.isConnected || asked || !on || !navigator.audioSession || !navigator.maxTouchPoints) louder.remove();
    else window.WRAP_CROWD?.box.append(louder);
  }
  // Somebody asked for the sound: from now on it also plays on silent.
  function wake() {
    asked = true;
    try { localStorage.setItem(LOUD, '1'); } catch { /* private mode */ }
    offer(); prepare(); unlock(); api.play('pop');
  }
  function louden() {
    wake();
    // Anew, so that the phone takes the sound as wanted. Then the music, to hear that it worked.
    ctx.suspend().then(() => ctx.resume()).then(() => { api.play('pop'); tick(); }).catch(() => {});
  }

  // Has to be called from a touch.
  function unlock() {
    if (!on) return;
    if (asked && navigator.audioSession) try { navigator.audioSession.type = 'playback'; } catch { /* old iPhone */ }
    // Touched before, and still not a sound: start over with a new one.
    if (ctx && brokenAt && perf() - brokenAt > 1500) {
      const old = ctx;
      old.onstatechange = null;
      ctx = song = roar = mob = null;
      if (film) film.n = null;
      voices = brokenAt = 0;
      opening = stalled = false;
      old.close().catch(() => {});
    }
    if (!ctx) build();
    if (document.hidden) return;
    if (ctx.state !== 'running' || stalled) brokenAt ||= perf();
    if (stalled) reopen(); else ctx.resume().then(tick).catch(() => {});
  }
  function build() {
    ctx = new AC({ latencyHint: 'interactive' });
    ctx.onstatechange = () => {
      if (ctx.state === 'running') { movedAt = perf(); mix(); tick(); } else if (ran) lost = true;
      show(); offer();
    };
    const wall = ctx.createDynamicsCompressor(); // so that nothing distorts when everything goes off at once
    wall.threshold.value = -9; wall.knee.value = 6; wall.ratio.value = 14; wall.attack.value = 0.003; wall.release.value = 0.18;
    out = ctx.createGain();
    out.connect(wall).connect(ctx.destination);
    const bus = (v) => { const g = ctx.createGain(); g.gain.value = v; g.connect(out); return g; };
    buses = { fx: bus(0.9), crowd: bus(CHEERS), music: bus(1), film: bus(1) };
    buses.tone = ctx.createBiquadFilter();
    buses.tone.type = 'lowpass';
    buses.tone.frequency.value = 20000;
    buses.tone.connect(buses.music);
  }

  // ---------- when the phone takes the sound away ----------
  // A call, an alarm, a locked screen or another app stops the sound. An iPhone
  // then says "interrupted", or says "running" while nothing moves; only
  // suspend() and then resume() opens it again (WebKit bug 276016). If the phone
  // refuses without a touch, the next touch anywhere does it.
  const within = (p, ms) => Promise.race([p, new Promise((ok) => setTimeout(ok, ms))]).catch(() => {});
  async function reopen() {
    if (opening) return;
    opening = true;
    const c = ctx;
    triedAt = perf();
    await within(c.suspend(), 500);
    if (c !== ctx) return;
    if (!document.hidden) await within(c.resume(), 1500);
    if (c !== ctx) return;
    opening = false;
    movedAt = perf();
  }
  // Is it really playing? If not, try again every three seconds.
  function alive() {
    const t = perf();
    if (ctx.state === 'running' && !opening) {
      if (ctx.currentTime !== clockAt) {
        clockAt = ctx.currentTime; movedAt = t;
        brokenAt = 0;
        if (!ran) { ran = true; try { sessionStorage.setItem(PLAYED, '1'); } catch { /* private mode */ } }
        if (stalled) { stalled = false; lost = true; show(); offer(); }
        return true;
      }
      if (!stalled && t - movedAt < 1000) return true;
      if (!stalled) { stalled = lost = true; show(); offer(); }
      if (t - triedAt > 3000) reopen();
    } else if (ran && !opening && t - triedAt > 3000) { triedAt = t; ctx.resume().then(tick).catch(() => {}); }
    return false;
  }
  for (const e of ['touchend', 'pointerup', 'click', 'keydown']) addEventListener(e, () => { if (asleep()) unlock(); }, { capture: true, passive: true });
  function back() {
    if (!ctx || document.hidden || !on) return;
    movedAt = perf();
    if (ctx.state !== 'running') ctx.resume().then(tick).catch(() => {});
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) ctx?.suspend().catch(() => {}); else back(); });
  addEventListener('pageshow', back);
  addEventListener('focus', back);
  const ready = () => on && ctx?.state === 'running' && !!files.fx;

  // ---------- one sound ----------
  let voices = 0;
  function hit(name, gain = 1, { at = 0, rate = 1, pan = 0, to = 'fx', keep = false } = {}) {
    if (!ready() || !FX[name] || (voices > 34 && !keep)) return null;
    const [start, length] = FX[name], { buffer, shift } = files.fx;
    const n = ctx.createBufferSource(), g = ctx.createGain();
    n.buffer = buffer;
    n.playbackRate.value = rate;
    g.gain.value = gain;
    let last = n.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; last = last.connect(p); }
    last.connect(buses[to]);
    voices++;
    const mine = ctx;
    n.onended = () => { if (mine === ctx) voices--; g.disconnect(); };
    n.start(ctx.currentTime + at, Math.max(0, start + shift), length);
    return n;
  }
  const step = (n) => Math.pow(2, n / 12);

  // ---------- the crowd ----------
  // `level` goes from nobody (0) to the whole dorm (1). fx.js works it out from the stamps.
  let roar = null, level = 0, lastShout = 0, said = 0;
  const arms = [['waa1', 0.4, 0.75], ['waa2', 0.62, 0.95], ['waa3', 0.84, 1.1]].map(([name, from, gain]) => ({ name, from, gain, armed: true, last: -1e9 }));
  function crowd(x) {
    const up = x > level;
    level = x;
    if (!ready()) return;
    const t = ctx.currentTime;
    if (!roar && x > 0.05 && FX.roar) {
      const [start, length] = FX.roar, { buffer, shift } = files.fx;
      const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      n.buffer = buffer; n.loop = true; n.loopStart = start + shift; n.loopEnd = start + shift + length;
      f.type = 'lowpass'; f.Q.value = 0.5; g.gain.value = 0;
      n.connect(f).connect(g).connect(buses.crowd);
      n.start(t, start + shift + rnd(0, length));
      roar = { n, f, g };
    }
    if (roar) {
      const k = Math.max(0, (x - 0.12) / 0.88);
      roar.g.gain.setTargetAtTime(1.15 * Math.pow(k, 1.25), t, up ? 0.1 : 0.55);
      roar.f.frequency.setTargetAtTime(1500 * Math.pow(2, k * 3.1), t, up ? 0.1 : 0.45);
      roar.n.playbackRate.setTargetAtTime(0.97 + k * 0.17, t, up ? 0.14 : 0.6); // louder is also higher
      if (x < 0.02) { const r = roar; roar = null; r.g.gain.setTargetAtTime(0, t, 0.3); r.n.stop(t + 1.6); }
    }
    for (const a of arms) {
      if (x < a.from - 0.14) a.armed = true;
      if (x >= a.from && (a.armed || perf() - a.last > 3300)) { a.armed = false; a.last = perf(); hit(a.name, a.gain, { rate: rnd(0.98, 1.08), to: 'crowd', keep: true }); }
    }
    level = x;
    mix(0.2);
  }
  // The last card (cheer.js): a few, many, the whole hall, one on top of the
  // other the wilder it gets (0 to 1), and then all in one shout (sound/sawage.py).
  const HALL = { few: [0.654, 6], many: [7.144, 6], full: [13.634, 8], peak: [21.924, 6.4] };
  let mob = null, sent = 0;
  // Fetched after everything else. Says whether there is nothing left to do.
  function hall() {
    if (files.cheer || sent > 3) return true;
    if (!files.fx || !files.music) return false;
    sent++;
    Promise.resolve(load('cheer')).then((x) => { if (x) files.cheer = x; }).catch(() => {});
    return false;
  }
  function uproar(h) {
    if (!files.cheer && !mob) { if (h || level) crowd(h); return; } // not loaded: the crowd of the stamps
    if (!ready() || (!mob && !h)) return;
    const t = ctx.currentTime, { buffer, shift } = files.cheer, part = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));
    mob ||= ['few', 'many', 'full'].map((name) => {
      const [start, length] = HALL[name], n = ctx.createBufferSource(), g = ctx.createGain();
      n.buffer = buffer; n.loop = true; n.loopStart = start + shift; n.loopEnd = n.loopStart + length; g.gain.value = 0;
      n.connect(g).connect(buses.crowd);
      n.start(t, n.loopStart + rnd(0, length));
      return { n, g, was: 0 };
    });
    const to = h ? [h < 0.04 ? 0.22 : 0.5, 0.8 * part(h, 0.25, 0.7), part(h, 0.6, 1)] : [0, 0, 0];
    mob.forEach((m, i) => { m.g.gain.setTargetAtTime(to[i], t, h ? (to[i] > m.was ? 0.15 : 0.6) : 0.1); m.was = to[i]; });
    if (!h) { for (const m of mob) m.n.stop(t + 0.7); mob = null; }
  }
  function uwaa() {
    uproar(0);
    hit('drop', 1, { keep: true });
    if (!ready()) return;
    if (!files.cheer) { hit('waa3', 1.1, { at: 0.05, to: 'crowd', keep: true }); hit('waa3', 0.8, { at: 1.4, rate: 1.06, to: 'crowd', keep: true }); return; }
    const [start, length] = HALL.peak, { buffer, shift } = files.cheer, n = ctx.createBufferSource();
    n.buffer = buffer; n.connect(buses.crowd); n.start(ctx.currentTime, start + shift, length);
  }
  function shout(mine) {
    if (perf() - lastShout < (mine ? 60 : 85)) return;
    lastShout = perf();
    // Five of the seven are girls' voices. Never the same one twice in a row.
    let i = said;
    while (i === said) i = Math.random() < 0.8 ? 1 + Math.floor(Math.random() * 5) : 6 + Math.floor(Math.random() * 2);
    said = i;
    hit('shout' + i, rnd(0.35, 0.6) * (mine ? 1.2 : 1) * (1 - level * 0.45), { rate: rnd(0.94, 1.16), pan: rnd(-0.7, 0.7), to: 'crowd' });
  }

  // ---------- the effects, by the names fx.js uses ----------
  const names = {
    drop: () => { hit('drop', 1, { keep: true }); hit('waa3', 0.7, { at: 0.12, to: 'crowd', keep: true }); },
    spin: (secs = 1.5) => { for (let t = 0, gap = 0.04; t < secs; t += gap, gap *= 1.045) hit('reel', 0.45, { at: t, rate: rnd(0.9, 1.15) }); },
    stop: (i = 0) => hit('clack', 0.6, { rate: step(i * 2) }),
    hit: () => hit('hit', 1, { keep: true }),
    slam: (i = 0, last) => { hit(last ? 'drop' : 'hit', last ? 1 : 0.85, { rate: last ? 1 : step(i * 1.5), keep: true }); hit('taiko', 0.9, { rate: 1 + i * 0.05, keep: true }); if (last) hit('waa2', 0.8, { at: 0.1, to: 'crowd', keep: true }); },
    cheer: () => hit('waa2', 0.85, { to: 'crowd', keep: true }),
    pops: (n = 4) => { for (let i = 0; i < Math.min(n, 14); i++) hit('pop', 0.32, { at: 0.12 + i * 0.085, rate: step(i * 1.7) }); },
    rise: (secs = 4) => hit('rise', 0.55, { rate: 4 / secs }),
    blast: () => hit('blast', 0.95, { keep: true }),
    roll: (secs = 1) => hit('roll', 0.8, { rate: 1 / secs }),
    win: () => { hit('win', 0.95, { keep: true }); hit('waa2', 0.8, { at: 0.1, to: 'crowd', keep: true }); },
    lose: () => hit('lose', 0.85, { keep: true }),
    silence: (ms) => rest(ms, 0.06), // and then on with the music
    hold: () => { rest(3000, 0.06); hit('whoosh', 0.9, { rate: 0.6, keep: true }); hit('reel', 0.9, { rate: 0.5 }); },
    whoosh: () => hit('whoosh', 0.35, { rate: rnd(0.9, 1.15) }),
    shutter: () => hit('shutter', 0.9),
    end: () => { hit('taiko', 1, { rate: 0.75, keep: true }); hit('hit', 0.8, { rate: 0.62, keep: true }); },
    calm: () => hit('calm', 0.6),
    tick: (k = 5) => hit('heart', 0.65 + (5 - k) * 0.09, { rate: 1 + (5 - k) * 0.055, keep: true }),
    lock: () => hit('lock', 0.95, { keep: true }),
    count: (n = 10) => { rest(1500, 0.15); hit('count', 0.95, { rate: step((10 - n) * 0.5), keep: true }); if (n === 4) hit('rise', 0.6, { keep: true }); if (n <= 3) hit('roll', 0.35 + (3 - n) * 0.15, { rate: 1.03 }); },
    newyear: () => { hit('bell', 1, { keep: true }); hit('drop', 1, { keep: true }); hit('waa3', 1.1, { at: 0.1, to: 'crowd', keep: true }); hit('waa3', 0.8, { at: 2.6, rate: 1.06, to: 'crowd', keep: true }); go(NEWYEAR); },
    after: () => go(AFTER), // the greeting is closed
    firework: () => hit('firework', rnd(0.3, 0.55), { rate: rnd(0.8, 1.3), pan: rnd(-0.6, 0.6) }),
    stamp: () => hit('stamp', 0.55, { rate: rnd(0.9, 1.35) }),
    shout: (mine) => shout(mine),
    uwaa: () => uwaa(),
    join: () => hit('join', 0.4),
    drop1: () => hit('ball', 0.4, { rate: rnd(0.8, 1.4) }),
    pop: () => hit('pop', 0.5, { rate: rnd(0.9, 1.2) }),
    choose: (i = 0) => { hit('choose' + i, 0.95, { keep: true }); hit('shout1', 0.5, { at: 0.06, rate: rnd(0.9, 1.1), to: 'crowd' }); },
    enter: () => { hit('enter', 0.9, { keep: true }); hit('waa1', 0.8, { at: 0.08, to: 'crowd', keep: true }); },
  };

  // ---------- the music ----------
  // Every loop is 8 bars at 120 a minute and runs by the show's clock, so all
  // phones in a room are at the same place and every card changes on a beat.
  let LOOP = 16;
  let song = null, zero = perf();
  function mix(slow = 0.1) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const under = film && !film.over && (film.n || !film.buffer); // the closing video is heard over the music and the crowd
    buses.music.gain.setTargetAtTime((1 - level * 0.4) * (!under ? 1 : film.alone ? 0 : 0.25), t, slow);
    buses.crowd.gain.setTargetAtTime(!under && !(film?.over && film.link) ? CHEERS : film.alone ? 0 : CHEERS / 2, t, slow); // and the crowd waits until its pictures are over
  }
  // The sound of the closing video (finale.js), at the place where the show is.
  let film = null; // { at(): seconds into it, buffer, n, g, alone: it brings its own song }. Without a buffer the video is heard by itself.
  function reel() {
    if (!film?.buffer || film.n || film.over) return;
    const f = film, t = ctx.currentTime, into = f.at() + 0.03 + (ctx.outputLatency || ctx.baseLatency || 0.02);
    if (into > f.buffer.duration - 0.3) return;
    f.n = ctx.createBufferSource(); f.g = ctx.createGain();
    f.n.buffer = f.buffer;
    f.n.connect(f.g).connect(buses.film);
    const n = f.n;
    n.onended = () => { if (f.n === n) { f.n = null; if (f.alone) encore(f); mix(0.4); } };
    n.start(t + 0.03, into);
    f.zero = t + 0.03 - into;
    mix(0.15);
  }
  function cut(secs) {
    if (!film?.n) return;
    const { n, g } = film, t = ctx.currentTime;
    film.n = null;
    g.gain.setTargetAtTime(0, t, secs / 3);
    n.stop(t + secs * 2);
  }
  function soundtrack(at, buffer, alone, size) {
    cut(0.2);
    if (!at && film?.alone) encore(film);
    film = at ? { at, buffer, n: null, alone, link: CLOSING[size] } : null;
    mix(0.3);
    tick();
  }

  // The song takes over from the video (CLOSING), in step to the sample.
  function takeOver() {
    const f = film, t = ctx.currentTime;
    if (!whole || !f?.n || f.over || !f.link || f.zero + f.link.at - t > 1) return;
    const from = Math.max(f.zero + f.link.at, t + 0.1), secs = 0.4;
    f.over = true;
    f.g.gain.setValueAtTime(1, from);
    f.g.gain.linearRampToValueAtTime(0, from + secs);
    if (song) { song.g.disconnect(); song.n.stop(t); song = null; } // it was not heard
    alone = true;
    part = 'whole';
    bed = { perf: perf() + (from - t) * 1000, pos: from - f.zero + f.link.song, level: f.link.level };
    list = [['main', bed.level]];
    resting = 0;
    mix(0.02);
    perform(bed.level, 20000, from, secs);
  }
  // A video with a song of its own is over: the song begins again, once.
  function encore(f) {
    if (!whole || f.over) return;
    f.over = true;
    alone = true;
    part = 'whole';
    bed = null;
    fade(0.05);
  }

  // What should be playing: a list of [loop, loudness, how open the sound is in
  // Hz, seconds]. The first piece once, then the others in turn, so that nobody
  // hears the same sixteen seconds for hours. The music never ends by itself: it
  // only rests where the show wants silence, and tick() brings it back.
  let list = null, since = 0, resting = 0, starts = 0;
  const NEAR = 180000; // the last minutes before the show belong to the first piece
  const WAITING = [['wait', 0.4, 20000, 64], ['calm', 0.45, 20000, 64], ['wait', 0.4, 20000, 64]];
  const NEWYEAR = [['final', 1, 20000, 64], ['calm', 0.5, 20000, 64], ['wait', 0.35, 20000, 64]];
  const AFTER = [['wait', 0.35, 20000, 32], ['calm', 0.4, 20000, 64], ['wait', 0.35, 20000, 64]];
  function due() {
    if (!list) return null;
    if (perf() < resting) return whole ? ['main', 0.12] : null; // a whole song never stops, it only steps back
    if (list.length === 1 || (starts && starts - Date.now() < NEAR)) return list[0];
    // Changes fall on the first beat of a loop.
    let t = (perf() - zero) / 1000 - Math.round((since - zero) / 1000 / LOOP) * LOOP;
    if (t < list[0][3]) return list[0];
    const others = list.slice(1);
    t = (t - list[0][3]) % others.reduce((a, x) => a + x[3], 0);
    return others.find((x) => (t -= x[3]) < 0) || others[0];
  }
  function go(pieces) { list = pieces; since = perf(); resting = 0; tick(); }
  let timer = null;
  function rest(ms, secs) {
    resting = perf() + ms;
    if (whole) tick(); else fade(secs);
    clearTimeout(timer);
    timer = setTimeout(tick, ms + 5);
  }
  function tick() {
    if (!ctx || !on || document.hidden || !alive()) return;
    if (lost) { lost = false; fade(0.05); cut(0.05); } // back in step with the show
    reel();
    fetchTune();
    if (film?.alone && !film.over) swap?.(); // nobody hears the change under a video with its own song
    takeOver();
    if (!files.music) return;
    if (tuneUrl && tuneTries < 2 && !during && !song && LOOPS === usual.loops) return; // the right song is on its way: not another one first
    const p = due();
    if (p) section(p); else fade(0.4);
  }
  setInterval(tick, 250);
  function fade(secs) {
    if (!song) return;
    const s = song, t = ctx.currentTime;
    song = null;
    s.g.gain.cancelScheduledValues(t);
    s.g.gain.setTargetAtTime(0, t, secs / 3);
    s.n.stop(t + secs * 2);
  }
  function section(p) {
    const [, gain, tone = 20000] = p, name = whole ? 'whole' : p[0], t = ctx.currentTime;
    if (whole && song?.name === 'whole') ahead();
    if (song?.name === name && song.gain === gain && song.tone === tone) return;
    buses.tone.frequency.cancelScheduledValues(t);
    buses.tone.frequency.setTargetAtTime(tone, t, 0.05);
    if (song?.name === name) { Object.assign(song, { gain, tone }); song.g.gain.cancelScheduledValues(t); song.g.gain.setTargetAtTime(gain, t, 0.12); return; }
    fade(0.25);
    if (whole) { perform(gain, tone); return; }
    const { buffer, shift } = files.music, start = LOOPS[name][0] + shift;
    const n = ctx.createBufferSource(), g = ctx.createGain();
    n.buffer = buffer; n.loop = true; n.loopStart = start; n.loopEnd = start + LOOP;
    g.gain.value = 0;
    g.gain.setTargetAtTime(gain, t, 0.03);
    n.connect(g).connect(buses.tone);
    const late = ctx.outputLatency || ctx.baseLatency || 0.02;
    const into = ((((perf() - zero) / 1000 + late + 0.01) % LOOP) + LOOP) % LOOP;
    n.start(t + 0.01, start + into);
    song = { name, gain, tone, n, g };
  }

  // ---------- a whole song ----------
  // Together with the others it follows SCORE by the show's clock, alone the part
  // that fits the card. Each piece is laid down before the last one ends, on the beat.
  let alone = true, part = 'whole', shared = null, laid = []; // laid: { bar, bars, at, end, n, g, gain, i }
  let bed = null; // after a closing video: the song was at `pos` seconds at the time `perf`
  function perform(gain, tone, from, secs) {
    const hub = ctx.createGain(), t = ctx.currentTime;
    hub.gain.value = from ? gain : 0;
    if (!from) hub.gain.setTargetAtTime(gain, t, 0.03);
    hub.connect(buses.tone);
    const mine = laid = [];
    song = { name: 'whole', gain, tone, g: hub, n: { stop(at) { for (const x of mine) try { x.n.stop(at); } catch { /* over */ } } } };
    const late = ctx.outputLatency || ctx.baseLatency || 0.02;
    if (alone && bed) {
      const at = from || t + 0.05, list = PARTS.whole, all = list.reduce((a, x) => a + x[1], 0);
      const pos = from ? bed.pos : bed.pos + (perf() - bed.perf) / 1000 + late + 0.05;
      const bar = ((((pos + 1 - DROP) / BAR - list[0][0]) % all) + all) % all + list[0][0]; // the parts follow each other as in the song
      const i = list.findIndex((x) => bar < x[0] + x[1]), into = (bar - list[i][0]) * BAR;
      lay(list[i], at - into, into, i, secs);
    } else if (alone) lay(PARTS[part][0], t + 0.05, 0, 0);
    else { const x = scored((perf() - shared) / 1000 + late + 0.05); lay(x.p, t + 0.05 - x.into, x.into, x.i); }
    ahead();
  }
  // The piece of the show at this second. Before the show the intro and the verse take turns.
  function scored(secs) {
    const bar = (secs - WINNER) / BAR, first = SCORE[0][0], last = SCORE.length - 1;
    if (bar < first) {
      const back = Math.floor((bar - first) / 8), p = [first + back * 8, ...[[-14, 8, 0.72], [24, 8, 0.75], [16, 8, 0.69], [-14, 8, 0.76]][(((-1 - back) % 4) + 4) % 4]];
      return { i: null, p: p.slice(1), into: (bar - p[0]) * BAR };
    }
    const i = SCORE.findIndex((x) => bar < x[0] + x[2]);
    if (i >= 0) return { i, p: SCORE[i].slice(1), into: (bar - SCORE[i][0]) * BAR };
    const over = bar - SCORE[last][0] - SCORE[last][2]; // the show became longer
    return { i: null, p: [32, 8, 1.12], into: (over % 8) * BAR };
  }
  function lay(p, at, into, i, secs = 0.02) {
    const [bar, bars, gain, low, high] = p, end = at + bars * BAR, from = Math.max(at + into, ctx.currentTime + 0.02);
    const { buffer, shift } = files.music, n = ctx.createBufferSource(), g = ctx.createGain();
    n.buffer = buffer;
    g.gain.setValueAtTime(0, 0);
    g.gain.setValueAtTime(0, from - 0.01);
    g.gain.linearRampToValueAtTime(gain, from - 0.01 + secs);
    g.gain.setValueAtTime(gain, end - 0.01);
    g.gain.linearRampToValueAtTime(0, end + 0.01);
    let last = n;
    if (low) {
      const f = ctx.createBiquadFilter(), k = (t) => low * Math.pow(high / low, Math.min(1, Math.max(0, (t - at) / (end - at))));
      f.type = 'lowpass';
      f.frequency.setValueAtTime(k(from), from - 0.01);
      f.frequency.exponentialRampToValueAtTime(high, end);
      last = n.connect(f);
    }
    last.connect(g).connect(song.g);
    n.start(from - 0.01, Math.max(0, shift + DROP + bar * BAR + (from - at) - 0.01));
    n.stop(end + 0.02);
    n.onended = () => g.disconnect();
    laid.push({ bar, bars, at, end, n, g, gain, i });
    while (laid.length > 4) laid.shift();
  }
  function ahead() {
    const x = laid[laid.length - 1];
    if (!x || x.end - ctx.currentTime > 1.5) return;
    if (alone) { const list = PARTS[part], i = x.i === null ? 0 : (x.i + 1) % list.length; lay(list[i], x.end, 0, i); return; }
    const late = ctx.outputLatency || ctx.baseLatency || 0.02, y = scored((perf() - shared) / 1000 + late + (x.end - ctx.currentTime) + 0.3);
    lay(y.p, x.end, 0, y.i);
  }
  // Another part: from the next pair of bars on.
  function turn(name) {
    if (part === name) return;
    part = name;
    bed = null;
    if (!alone || song?.name !== 'whole' || !laid.length) return;
    const t = ctx.currentTime, x = laid.find((y) => t < y.end) || laid[laid.length - 1];
    const cut = x.at + Math.ceil((t + 0.1 - x.at) / (2 * BAR)) * 2 * BAR;
    for (const y of laid.splice(laid.indexOf(x) + 1)) { y.g.gain.cancelScheduledValues(0); y.g.gain.value = 0; y.n.stop(); }
    if (cut < x.end - 0.05) {
      x.g.gain.cancelScheduledValues(t);
      x.g.gain.setValueAtTime(x.gain, Math.max(t, cut - 0.01));
      x.g.gain.linearRampToValueAtTime(0, cut + 0.01);
      x.n.stop(cut + 0.02);
      x.end = cut;
    }
    x.i = null;
    lay(PARTS[part][0], x.end, 0, 0);
  }
  function follow(start) { // null: no longer together
    if (start === null) { shared = null; alone = true; return; }
    if (shared === null || Math.abs(start - shared) > 250) {
      if (whole && (shared !== null || alone)) fade(0.3);
      alone = false;
      bed = null;
      shared = start;
    }
  }
  function fits({ type, phase }) {
    if (type === 'results' || type === 'finale') return 'whole';
    if (type === 'bow' || type === 'champ' || (type === 'number' && phase === 'show')) return 'chorus';
    if (type === 'number') return 'rise';
    if (type === 'draw' || type === 'chart' || (type === 'quiz' && phase === 'show')) return 'near';
    if (['quiz', 'write', 'unsent', 'poll'].includes(type)) return 'verse';
    return 'calm';
  }

  // What plays on which card.
  function pick({ type, phase, mode }) {
    if (whole && bed && type === 'results') return ['main', bed.level]; // the ending: as loud as before
    if (whole) return ['main', mode === 'wait' ? 0.45 : mode === 'live' ? 0.62 : type === 'results' ? 0.5 : 0.55]; // SCORE has the rest
    if (mode === 'wait') return ['wait', 0.4];
    if (type === 'cheer') return phase === 'title' ? ['main', 0.1, 350] : ['main', 0.85]; // everybody makes noise
    if (phase === 'title') return ['main', 0.3, 500]; // under the big words
    if (type === 'farewell') return ['calm', 0.7];
    if (type === 'results') return ['calm', 0.5]; // over: quiet until midnight
    if (type === 'bow' || type === 'finale') return ['final', 0.75];
    if (type === 'draw' && phase === 'ask') return ['wait', 0.55];
    if ((type === 'quiz' || type === 'number') && phase === 'ask') return ['think', 0.55];
    if (phase === 'ask' && mode === 'live') return ['main', 0.45, 750];
    if (type === 'photos') return ['main', 0.4];
    if (mode !== 'live') return ['wait', 0.4];
    return ['main', 0.55];
  }
  function scene(d) {
    during = d.mode === 'live';
    swap?.();
    zero = d.zero ?? zero;
    follow(during ? zero : d.mode === 'wait' ? perf() + d.left : null);
    if (alone) turn(fits(d)); else part = 'whole';
    starts = d.mode === 'wait' && d.left > 0 ? Date.now() + d.left : 0;
    clearTimeout(timer);
    const p = pick(d);
    if (whole || d.mode === 'live') list = [p];
    else if (starts) list = WAITING;
    else { // somebody may stay here for long
      const [name, gain, tone = 20000] = p, other = name === 'calm' ? 'wait' : 'calm';
      list = [[name, gain, tone, 48], [other, 0.4, 20000, 64], [name === 'calm' ? 'calm' : 'wait', 0.35, 20000, 64]];
    }
    since = perf();
    resting = 0;
    // A drumroll in silence, then the answer.
    if (d.type === 'quiz' && d.phase === 'show' && d.mode === 'live' && d.since < 900) rest(2000 - d.since, 0.12);
    else if (d.type === 'cheer' && d.phase === 'title' && d.since < 3900) rest(4000 - d.since, 0.2); // ready, in silence
    else if (d.held) rest(2650, 0.06);
    else if (d.since < -200 && !whole) rest(-d.since, 0.06); // the end stands there first (fx.js)
    else tick();
  }

  const api = window.WRAP_SOUND = {
    get on() { return on; },
    get loud() { return on && (asked || !(navigator.audioSession || /iP(hone|ad|od)/.test(navigator.userAgent))); }, // may a <video> be heard?
    unlock, scene, crowd, film: soundtrack,
    tune, // fetched once the sound is on
    play(name, ...a) { names[name]?.(...a); }, // also when silent: some of them change the music
    get playing() { return on && ctx?.state === 'running' && !stalled && !!song; },
    get debug() { return { state: ctx?.state, fx: !!files.fx, music: !!files.music, shift: [files.fx?.shift, files.music?.shift], song: song?.name, laid: laid.map((x) => [x.bar, x.bars, +x.at.toFixed(3), +x.end.toFixed(3)]), gain: song?.gain, due: due()?.[0], film: film && { heard: !!film.n, buffer: film.buffer?.duration }, under: buses?.music.gain.value, lost, stalled, voices, level, ctx }; },
  };
  Object.assign(api, { uproar, hall });
  offer();
  if (again && on) { build(); ctx.resume().then(tick).catch(() => {}); } // some browsers let it go on without a touch
  if (document.readyState === 'complete') prepare(); else addEventListener('load', () => setTimeout(prepare, 600));
})();
