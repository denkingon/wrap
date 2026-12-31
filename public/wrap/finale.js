// The closing video, without its sound: the page's own music goes on under it.
// Muted videos start by themselves, except on an iPhone that saves power. There
// a touch is needed, and it is remembered per element: so there is one <video>,
// touched early and reused.
(function () {
  'use strict';
  const { el } = window.HV;
  const video = el('video', { playsinline: true, preload: 'auto', muted: true });
  video.muted = true;
  let url = null, playing = false, onBlocked = () => {};

  function play() { return video.play().then(() => onBlocked(false), () => { if (playing) onBlocked(true); }); }
  let blessed = false;
  function touched() {
    if (playing) { if (video.paused && !video.ended) play(); } else if (!blessed) video.load();
    blessed = true;
  }
  for (const e of ['touchend', 'click', 'keydown']) addEventListener(e, touched, { capture: true, passive: true });

  window.WRAP_FINALE = {
    video,
    // Give it the video as early as possible.
    src(u) { if (u === url || playing) return; url = u; video.src = u; },
    // Start `at` seconds in, so that a phone that comes late joins the others.
    start(at, blocked) {
      onBlocked = blocked;
      const go = () => {
        if (!playing) return;
        if (Math.abs(video.currentTime - at()) > 0.35) video.currentTime = Math.min(at(), Math.max(0, video.duration - 0.05));
        if (at() < video.duration) play();
      };
      playing = true;
      if (video.readyState >= 1) go(); else video.addEventListener('loadedmetadata', go, { once: true });
    },
    stop() { if (!playing) return; playing = false; video.pause(); },
  };
})();
