// The closing video, with sound. Phones only let a video play with sound after
// the person has touched the page, and iPhones remember that per element: so
// there is one <video>, touched early and reused.
(function () {
  'use strict';
  const { el } = window.HV;
  const video = el('video', { playsinline: true, preload: 'auto' });
  let url = null, playing = false, silent = false, onBlocked = () => {};

  // The page's own music (sound.js) makes room, and its switch counts here too.
  const music = () => window.WRAP_SOUND;
  function play() {
    video.muted = silent || (!!music() && !music().on);
    return video.play().catch(() => {
      if (!playing || silent) return; // a phone that saves power waits for a touch
      video.muted = true; // no sound allowed yet: show the pictures, offer the sound
      onBlocked(true);
      return video.play().catch(() => {});
    });
  }
  function touched() {
    if (!playing) video.load();
    else if (silent) play();
    else if (video.muted) { onBlocked(false); play(); }
  }
  let blessed = false;
  for (const e of ['touchend', 'click', 'keydown']) {
    addEventListener(e, () => { if (blessed && !(playing && (silent ? video.paused && !video.ended : video.muted && !(music() && !music().on)))) return; blessed = true; touched(); }, { capture: true, passive: true });
  }

  window.WRAP_FINALE = {
    video,
    // Give it the video as early as possible.
    // quiet: it has no sound track, so it plays muted and nobody is offered the sound.
    src(u, quiet) { if (u === url || playing) return; url = u; silent = !!quiet; video.src = u; },
    // Start `at` seconds in, so that a phone that comes late joins the others.
    start(at, blocked) {
      onBlocked = blocked;
      const go = () => {
        if (!playing) return;
        if (Math.abs(video.currentTime - at()) > 0.35) video.currentTime = Math.min(at(), Math.max(0, video.duration - 0.05));
        if (at() < video.duration) play();
      };
      playing = true;
      music()?.hush(true);
      if (video.readyState >= 1) go(); else video.addEventListener('loadedmetadata', go, { once: true });
    },
    stop() { if (!playing) return; playing = false; video.pause(); music()?.hush(false); },
  };
})();
