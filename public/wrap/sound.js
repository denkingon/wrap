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
  const LOOPS = /*loops*/{ wait: [0.70397, 16], main: [17.304, 16], think: [33.904, 16], calm: [50.504, 16], final: [67.104, 16] }/*loops*/;
  const CLICK = 0.1; // both files begin with a click here: decoders add different delays

  let on = read() !== '0', asked = read(LOUD) === '1', hushed = false;
  let ctx = null, out = null, buses = null;
  const files = { fx: null, music: null }; // { buffer, shift }

  async function load(name) {
    const data = await (await fetch(`/wrap/${name}.mp3?2`)).arrayBuffer();
    const buffer = await new Promise((ok, no) => { const p = new OfflineAudioContext(2, 1, 44100).decodeAudioData(data, ok, no); p?.catch?.(no); });
    const x = buffer.getChannelData(0), end = Math.min(x.length, buffer.sampleRate * 0.4);
    let i = 0;
    while (i < end && Math.abs(x[i]) < 0.4) i++;
    files[name] = { buffer, shift: i < end ? i / buffer.sampleRate - CLICK : 0 };
  }
  let loading = false;
  function prepare() {
    if (loading || !on) return;
    loading = true;
    load('fx').catch(() => {}).then(() => load('music')).then(resume).catch(() => {});
  }

  // ---------- on and off ----------
  const WAVES = '<path d="M11 5 6.5 9H3v6h3.5L11 19z" fill="currentColor" stroke-linejoin="round"/>';
  const icon = () => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">${WAVES}${on && !asleep() ? '<path d="M15 9a4.2 4.2 0 0 1 0 6M18 6a8.4 8.4 0 0 1 0 12"/>' : '<path d="m15.5 9.5 5 5m0-5-5 5"/>'}</svg>`;
  const button = el('button', { id: 'sound', type: 'button', 'aria-label': '音 / Sound', onclick: () => { if (slept) { slept = false; wake(); } else turn(!on); } });
  // After the page reloads itself for a new version, phones stay silent until the
  // first touch. Then the switch is yellow and crossed out, and a tap on it wakes
  // the sound instead of turning it off.
  let slept = false;
  const asleep = () => on && ctx?.state !== 'running';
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
    const video = window.WRAP_FINALE?.video;
    if (video && !video.paused) video.muted = !on;
  }

  // Whether an iPhone is on silent cannot be seen from here, so every iPhone gets
  // the button (its words are in look.css). It goes away once it has been tapped.
  const louder = el('button', { id: 'louder', type: 'button', 'aria-label': 'マナーモードでも鳴らす / Play sound on silent', onclick: louden });
  function offer() {
    if (asked || !on || !navigator.audioSession || !navigator.maxTouchPoints) louder.remove();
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
    ctx.suspend().then(() => ctx.resume()).then(() => { api.play('pop'); if (song) song.at = perf(); if (starts) waiting(); }).catch(() => {});
  }

  // Has to be called from a touch.
  function unlock() {
    if (!on) return;
    if (asked && navigator.audioSession) try { navigator.audioSession.type = 'playback'; } catch { /* old iPhone */ }
    if (!ctx) {
      ctx = new AC({ latencyHint: 'interactive' });
      ctx.onstatechange = show;
      const wall = ctx.createDynamicsCompressor(); // so that nothing distorts when everything goes off at once
      wall.threshold.value = -9; wall.knee.value = 6; wall.ratio.value = 14; wall.attack.value = 0.003; wall.release.value = 0.18;
      out = ctx.createGain();
      out.connect(wall).connect(ctx.destination);
      const bus = (v) => { const g = ctx.createGain(); g.gain.value = v; g.connect(out); return g; };
      buses = { fx: bus(0.9), crowd: bus(1), music: bus(1) };
      buses.tone = ctx.createBiquadFilter();
      buses.tone.type = 'lowpass';
      buses.tone.frequency.value = 20000;
      buses.tone.connect(buses.music);
    }
    if (!document.hidden) ctx.resume().then(resume).catch(() => {});
  }
  const resume = () => { if (want && !song) section(want.name, want); };
  for (const e of ['touchend', 'pointerup', 'click', 'keydown']) addEventListener(e, () => { if (on && ctx?.state !== 'running') unlock(); }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {});
    else if (on) { if (song) { const w = want; stopMusic(0.05); want = w; } if (starts) waiting(); ctx.resume().then(resume).catch(() => {}); } // back in step with the show
  });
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
    n.onended = () => { voices--; g.disconnect(); };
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
      if (x >= a.from && (a.armed || perf() - a.last > 3300)) { a.armed = false; a.last = perf(); hit(a.name, a.gain * (hushed ? 0.5 : 1), { rate: rnd(0.98, 1.08), to: 'crowd', keep: true }); }
    }
    level = x;
    mix(0.2);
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
    silence: (ms) => { stopMusic(0.06); clearTimeout(timer); timer = setTimeout(() => { if (piece) play(...piece); }, ms); }, // and then on with the music
    hold: () => { stopMusic(0.06); hit('whoosh', 0.9, { rate: 0.6, keep: true }); hit('reel', 0.9, { rate: 0.5 }); },
    whoosh: () => hit('whoosh', 0.35, { rate: rnd(0.9, 1.15) }),
    shutter: () => hit('shutter', 0.9),
    calm: () => hit('calm', 0.6),
    tick: (k = 5) => hit('heart', 0.65 + (5 - k) * 0.09, { rate: 1 + (5 - k) * 0.055, keep: true }),
    lock: () => hit('lock', 0.95, { keep: true }),
    count: (n = 10) => { stopMusic(0.15); hit('count', 0.95, { rate: step((10 - n) * 0.5), keep: true }); if (n === 4) hit('rise', 0.6, { keep: true }); if (n <= 3) hit('roll', 0.35 + (3 - n) * 0.15, { rate: 1.03 }); },
    newyear: () => { hit('bell', 1, { keep: true }); hit('drop', 1, { keep: true }); hit('waa3', 1.1, { at: 0.1, to: 'crowd', keep: true }); hit('waa3', 0.8, { at: 2.6, rate: 1.06, to: 'crowd', keep: true }); play('final', 1); later(64000, ['calm', 0.5], 64000); },
    after: () => { play('wait', 0.35, 20000, 0.4); later(32000); }, // the greeting is closed
    firework: () => hit('firework', rnd(0.3, 0.55), { rate: rnd(0.8, 1.3), pan: rnd(-0.6, 0.6) }),
    stamp: () => hit('stamp', 0.55, { rate: rnd(0.9, 1.35) }),
    shout: (mine) => shout(mine),
    join: () => hit('join', 0.4),
    drop1: () => hit('ball', 0.4, { rate: rnd(0.8, 1.4) }),
    pop: () => hit('pop', 0.5, { rate: rnd(0.9, 1.2) }),
    choose: (i = 0) => { hit('choose' + i, 0.95, { keep: true }); hit('shout1', 0.5, { at: 0.06, rate: rnd(0.9, 1.1), to: 'crowd' }); },
    enter: () => { hit('enter', 0.9, { keep: true }); hit('waa1', 0.8, { at: 0.08, to: 'crowd', keep: true }); },
  };

  // ---------- the music ----------
  // Every loop is 8 bars at 120 a minute and runs by the show's clock, so all
  // phones in a room are at the same place and every card changes on a beat.
  const LOOP = 16;
  let song = null, want = null, zero = perf();
  function mix(slow = 0.1) {
    if (!ctx) return;
    const t = ctx.currentTime;
    buses.music.gain.setTargetAtTime(hushed ? 0 : 1 - level * 0.4, t, slow);
    buses.fx.gain.setTargetAtTime(hushed ? 0.35 : 0.9, t, slow);
    buses.crowd.gain.setTargetAtTime(hushed ? 0.45 : 1, t, slow);
  }
  function stopMusic(secs = 0.25) {
    want = null;
    if (!song) return;
    const s = song, t = ctx.currentTime;
    song = null;
    s.g.gain.cancelScheduledValues(t);
    s.g.gain.setTargetAtTime(0, t, secs / 3);
    s.n.stop(t + secs * 2);
  }
  function play(name, gain = 1, tone = 20000, fade = 0.02) { section(name, { name, gain, tone, fade }); }
  function section(name, o) {
    if (!name) return stopMusic(0.5);
    want = o;
    if (!on || ctx?.state !== 'running' || !files.music || !LOOPS[name]) return;
    const t = ctx.currentTime;
    buses.tone.frequency.cancelScheduledValues(t);
    buses.tone.frequency.setTargetAtTime(o.tone || 20000, t, 0.05);
    if (song?.name === name) { song.g.gain.setTargetAtTime(o.gain, t, 0.12); return; }
    if (song) { const s = song; s.g.gain.cancelScheduledValues(t); s.g.gain.setTargetAtTime(0, t, 0.06); s.n.stop(t + 0.5); }
    const { buffer, shift } = files.music, start = LOOPS[name][0] + shift;
    const n = ctx.createBufferSource(), g = ctx.createGain();
    n.buffer = buffer; n.loop = true; n.loopStart = start; n.loopEnd = start + LOOP;
    g.gain.value = 0;
    g.gain.setTargetAtTime(o.gain, t, o.fade || 0.02);
    n.connect(g).connect(buses.tone);
    const late = ctx.outputLatency || ctx.baseLatency || 0.02;
    const into = ((((perf() - zero) / 1000 + late + 0.01) % LOOP) + LOOP) % LOOP;
    n.start(t + 0.01, start + into);
    song = { name, n, g, at: perf() };
  }
  // Nobody wants the same sixteen seconds for hours: after `ms` of it, on to the
  // next piece, or silence.
  function later(ms, next, nextMs) {
    clearTimeout(calmer);
    const been = song ? perf() - song.at : 0;
    if (been < ms) { calmer = setTimeout(() => later(ms, next, nextMs), song ? ms - been : 2000); return; }
    if (next) { play(next[0], next[1], 20000, 0.5); later(nextMs); return; }
    stopMusic(5);
    if (starts) calmer = setTimeout(waiting, Math.max(1000, starts - Date.now() - NEAR));
  }
  // Before the show: two rounds, and then all through the last three minutes.
  const NEAR = 180000;
  let starts = 0;
  function waiting() {
    play('wait', 0.4, 20000, 0.3);
    if (starts - Date.now() > NEAR + 40000) later(34000);
  }

  // What plays on which card: [loop, loudness, how open the sound is in Hz].
  function pick({ type, phase, mode }) {
    if (mode === 'wait') return ['wait', 0.4];
    if (type === 'finale' || phase === 'title') return null;
    if (type === 'farewell') return ['calm', 0.7];
    if (type === 'results') return ['final', 0.45];
    if (type === 'bow') return ['final', 0.75];
    if (type === 'draw' && phase === 'ask') return ['wait', 0.55];
    if ((type === 'quiz' || type === 'number') && phase === 'ask') return ['think', 0.55];
    if (phase === 'ask' && mode === 'live') return ['main', 0.45, 750];
    if (type === 'photos') return ['main', 0.4];
    if (mode !== 'live') return ['wait', 0.4];
    return ['main', 0.55];
  }
  let timer = null, calmer = null, piece = null;
  function scene(d) {
    zero = d.zero ?? zero;
    clearTimeout(timer);
    clearTimeout(calmer);
    const p = piece = pick(d);
    const go = () => (p ? play(...p) : stopMusic(0.4));
    starts = d.mode === 'wait' && d.left > 0 ? Date.now() + d.left : 0;
    if (starts) return waiting();
    // A drumroll in silence, then the answer.
    if (d.type === 'quiz' && d.phase === 'show' && d.mode === 'live' && d.since < 900) { stopMusic(0.12); timer = setTimeout(go, 2000 - d.since); } else if (d.held) { stopMusic(0.06); timer = setTimeout(go, 2650); } else go();
    if (d.type === 'results') later(32000, ['wait', 0.35], 64000); else if (d.mode !== 'live') later(48000);
  }

  const api = window.WRAP_SOUND = {
    get on() { return on; },
    unlock, scene, crowd,
    play(name, ...a) { if (ready()) names[name]?.(...a); },
    // The closing video has its own sound.
    hush(x) { hushed = x; mix(0.12); },
    get debug() { return { state: ctx?.state, fx: !!files.fx, music: !!files.music, shift: [files.fx?.shift, files.music?.shift], song: song?.name, want, voices, level }; },
  };
  offer();
  if (document.readyState === 'complete') prepare(); else addEventListener('load', () => setTimeout(prepare, 600));
})();
