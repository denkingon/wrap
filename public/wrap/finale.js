// The closing video. Its pictures are always muted, because phones start only
// muted videos by themselves (an iPhone that saves power wants a touch even then;
// it is remembered per element: so there is one <video>, touched early and
// reused). Its sound is taken out of the same file and played by sound.js, in
// step with the show, wherever the music plays. A phone that cannot read the
// sound that way gets it from the <video> itself.
(function () {
  'use strict';
  const { el } = window.HV;
  const video = el('video', { playsinline: true, preload: 'auto', muted: true });
  video.muted = true;
  const music = () => window.WRAP_SOUND;
  let url = null, playing = false, onBlocked = () => {}, clock = null;
  const OWN_SONG = 45; // seconds: a longer one has a song of its own, and the show's rests meanwhile
  let bytes = 0; // the size of the file
  let voice = null; // null: a video without sound. { buffer }, and { failed } if it could not be read.

  // ---------- its sound ----------
  // The sound track (AAC) of an MP4 as a plain stream, for phones that do not decode whole videos.
  function aac(data) {
    const v = new DataView(data), u = new Uint8Array(data);
    const is = (i, w) => [...w].every((c, k) => u[i + k] === c.charCodeAt(0));
    const inside = (box, w) => { // the boxes called w in a box
      const found = [];
      for (let i = box[0]; i + 8 <= box[1];) {
        let n = v.getUint32(i), head = 8;
        if (n === 1) { n = v.getUint32(i + 8) * 2 ** 32 + v.getUint32(i + 12); head = 16; } else if (!n) n = box[1] - i;
        if (n < head) break;
        if (is(i + 4, w)) found.push([i + head, Math.min(box[1], i + n)]);
        i += n;
      }
      return found;
    };
    const path = (box, ...names) => names.reduce((b, w) => b && inside(b, w)[0], box);
    const trak = inside(path([0, u.length], 'moov'), 'trak').find((t) => is(path(t, 'mdia', 'hdlr')[0] + 8, 'soun'));
    const table = path(trak, 'mdia', 'minf', 'stbl');
    const [stsd, stsz, stsc, stco, co64] = ['stsd', 'stsz', 'stsc', 'stco', 'co64'].map((w) => path(table, w)?.[0]);
    let e = stsd;
    while (!is(e, 'esds')) if (++e > stsd + 600) throw new Error('no esds');
    e += 8;
    const size = () => { let n = 0, b; do { b = u[e++]; n = n * 128 + (b & 127); } while (b & 128); return n; };
    if (u[e++] !== 3) throw new Error('esds');
    size(); e += 3; // no flags expected
    if (u[e++] !== 4) throw new Error('esds');
    size(); e += 13;
    if (u[e++] !== 5) throw new Error('esds');
    size();
    const rate = ((u[e] & 7) << 1) | (u[e + 1] >> 7), channels = (u[e + 1] >> 3) & 15;
    const fixed = v.getUint32(stsz + 4), count = v.getUint32(stsz + 8), runs = v.getUint32(stsc + 4), chunks = v.getUint32((stco || co64) + 4);
    const parts = [];
    for (let c = 0, s = 0, r = 0; c < chunks && s < count; c++) {
      while (r + 1 < runs && v.getUint32(stsc + 8 + (r + 1) * 12) <= c + 1) r++;
      let at = stco ? v.getUint32(stco + 8 + c * 4) : v.getUint32(co64 + 8 + c * 8) * 2 ** 32 + v.getUint32(co64 + 12 + c * 8);
      for (let k = v.getUint32(stsc + 12 + r * 12); k > 0 && s < count; k--, s++) {
        const n = fixed || v.getUint32(stsz + 12 + s * 4), all = n + 7;
        parts.push(new Uint8Array([0xff, 0xf1, 0x40 | (rate << 2) | (channels >> 2), ((channels & 3) << 6) | (all >> 11), (all >> 3) & 255, ((all & 7) << 5) | 31, 0xfc]), u.subarray(at, at + n));
        at += n;
      }
    }
    return new Blob(parts).arrayBuffer();
  }
  const decode = (data) => new Promise((ok, no) => { const p = new OfflineAudioContext(2, 1, 44100).decodeAudioData(data, ok, no); p?.catch?.(no); });
  async function listen(u) {
    const mine = voice = {};
    try {
      const data = await (await fetch(u)).arrayBuffer();
      mine.buffer = await decode(data.slice(0)).catch(async () => decode(await aac(data)));
    } catch { mine.failed = true; }
    if (playing && mine === voice) sing();
  }
  function sing() {
    if (!voice?.buffer && !voice?.failed) return;
    const own = (voice.buffer?.duration || video.duration || 0) > OWN_SONG;
    music()?.film(voice.buffer || loud() ? clock : null, voice.buffer, own, bytes); // the music makes room only for something to hear
    if (voice.failed) play();
  }
  // Only when nothing else worked does the <video> make the sound. It would also
  // be heard on an iPhone that is on silent, so there only if its owner asked for that.
  const loud = () => !!voice?.failed && (!music() || music().loud);

  // ---------- its pictures ----------
  async function play() {
    video.muted = !loud();
    try { await video.play(); } catch {
      if (!playing) return;
      if (video.muted) { onBlocked(true); return; }
      video.muted = true; // no sound allowed yet: then at least the pictures
      try { await video.play(); } catch { if (playing) onBlocked(true); return; }
    }
    onBlocked(false);
  }
  let blessed = false;
  function touched() {
    if (playing) { if (!video.ended && (video.paused || (video.muted && loud()))) play(); } else if (!blessed) video.load();
    blessed = true;
  }
  for (const e of ['touchend', 'click', 'keydown']) addEventListener(e, touched, { capture: true, passive: true });
  // The sound comes from the show's clock. Pictures that started a little late
  // (or early) catch up in the first seconds.
  let tries = 0, timer = null;
  function align() {
    if (!playing || !voice?.buffer || video.paused || video.ended || --tries < 0) return;
    const behind = clock() - video.currentTime, far = Math.abs(behind);
    if (far < 0.05) return;
    if (far > 0.6) video.currentTime = clock() + 0.1; else video.playbackRate = behind > 0 ? 1.2 : 0.8;
    timer = setTimeout(() => { video.playbackRate = 1; timer = setTimeout(align, 400); }, far > 0.6 ? 100 : far * 5000);
  }
  video.addEventListener('playing', () => { if (!tries) { tries = 4; timer = setTimeout(align, 300); } });

  window.WRAP_FINALE = {
    video,
    // Give it the video as early as possible.
    src(u, silent, size) {
      if (u === url || playing) return;
      url = u;
      bytes = size;
      video.src = u;
      if (silent) voice = null; else listen(u);
    },
    // Start `at` seconds in, so that a phone that comes late joins the others.
    start(at, blocked) {
      onBlocked = blocked;
      clock = at;
      const go = () => {
        if (!playing) return;
        if (Math.abs(video.currentTime - at()) > 0.35) video.currentTime = Math.min(at(), Math.max(0, video.duration - 0.05));
        if (at() < video.duration) play();
      };
      playing = true;
      sing();
      if (video.readyState >= 1) go(); else video.addEventListener('loadedmetadata', go, { once: true });
    },
    stop() { if (!playing) return; playing = false; clearTimeout(timer); tries = 0; video.pause(); video.playbackRate = 1; music()?.film(null); },
    // The switch at the top was turned.
    turned() { if (playing && voice?.failed && !video.ended) sing(); },
  };
})();
