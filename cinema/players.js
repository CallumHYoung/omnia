// Players: one small wrapper per kind of film, so the rest of the cinema can treat them all the same.
//
// Each has: time, length, waiting, play(), pause(), seek(), volume(), close(), and
//   video  a <video> the 3D screen may read, or null when the browser won't allow it (YouTube, locked-down sites)
//   live   true when the pictures arrive as a stream, so there is nothing to seek here

const make = (stage, live) => {
  const video = document.createElement('video');
  Object.assign(video, { playsInline: true, preload: 'auto', disableRemotePlayback: true });
  if (!live) video.crossOrigin = 'anonymous';
  stage.append(video);
  return video;
};
const start = (video, blocked) => video.play().catch(err => { if (err.name === 'NotAllowedError') blocked(); });

function fromVideo(video, { live = false, readable = true, blocked }) {
  return {
    live, element: video,
    get video() { return readable && video.videoWidth ? video : null; },
    get time() { return video.currentTime; },
    get length() { return Number.isFinite(video.duration) ? video.duration : null; },
    get waiting() { return video.seeking || video.readyState < 3; },
    get playing() { return !video.paused; },
    play() { start(video, blocked); },
    pause() { video.pause(); },
    seek(t) { video.currentTime = t; },
    rate(r) { if (video.playbackRate !== r) video.playbackRate = r; },
    volume(v) { video.volume = v; video.muted = v === 0; },
    close() { video.pause(); video.removeAttribute('src'); video.srcObject = null; video.load(); video.remove(); },
  };
}

/** A film at a web address. Sites that forbid use in 3D still play, but only on a flat screen. */
export function openWeb(item, { stage, blocked, ended, failed }) {
  const video = make(stage, item.flat);
  const player = fromVideo(video, { readable: !item.flat, blocked });
  video.onended = ended;
  video.onerror = () => { if (video.getAttribute('src')) failed("This video wouldn't load. The site may block it, or the link may have expired."); };
  video.src = item.src;
  return player;
}

/** A film on this computer. We play it here and stream the picture and sound to everyone else. */
export function openFile(item, file, { stage, blocked, ended, failed, broadcast }) {
  const video = make(stage, true);
  const url = URL.createObjectURL(file);
  const player = fromVideo(video, { blocked });
  video.onended = ended;
  video.onerror = () => { if (video.getAttribute('src')) failed("This browser can't play that kind of file. MP4 and WebM work best."); };
  video.onloadeddata = () => {
    video.onloadeddata = null;
    const capture = video.captureStream || video.mozCaptureStream;
    if (!capture) return failed("This browser can't share files. Chrome, Edge and Firefox can.");
    const stream = capture.call(video);
    for (const track of stream.getVideoTracks()) track.contentHint = 'motion';
    broadcast(stream);
  };
  video.src = url;
  const { close } = player;
  player.close = () => { broadcast(null); close(); URL.revokeObjectURL(url); };
  return player;
}

/** A tab or window being shared from this computer. Muted here, because the tab itself is already making the sound. */
export function openTab(item, stream, { stage, blocked, broadcast }) {
  const video = make(stage, true);
  const player = fromVideo(video, { live: true, blocked });
  video.muted = true;
  video.srcObject = stream;
  broadcast(stream);
  player.volume = () => {};
  const { close } = player;
  player.close = () => { broadcast(null); close(); for (const track of stream.getTracks()) track.stop(); };
  return player;
}

/** The receiving end of a file or tab someone else is sharing. */
export function openStream(item, stream, { stage, blocked }) {
  const video = make(stage, true);
  video.srcObject = stream;
  return fromVideo(video, { live: true, blocked });
}

// ---------- YouTube ----------
let api;
const youtube = () => (api ??= new Promise((ready, fail) => {
  window.onYouTubeIframeAPIReady = () => ready(window.YT);
  const script = Object.assign(document.createElement('script'), { src: 'https://www.youtube.com/iframe_api' });
  script.onerror = () => { api = null; script.remove(); fail(new Error('YouTube did not load')); };
  document.head.append(script);
}));

export function openYouTube(item, { stage, ended, failed, notice }) {
  const holder = document.createElement('div');
  stage.append(holder);
  let yt = null, closed = false, refused = false, wanted = 1, jumped = 0;
  const call = (name, ...args) => { try { return yt?.[name]?.(...args); } catch { return undefined; } };
  const state = () => call('getPlayerState');

  youtube().then(YT => {
    if (closed) return;
    const made = new YT.Player(holder, {
      width: 1280, height: 720, videoId: item.src, host: 'https://www.youtube-nocookie.com',
      playerVars: { controls: 0, disablekb: 1, fs: 0, rel: 0, playsinline: 1, iv_load_policy: 3, origin: location.origin },
      events: {
        onReady() { yt = made; player.volume(wanted); },
        onStateChange(e) { if (e.data === 1) refused = false; if (e.data === 0) ended(); },
        // Often this is only one person's problem (a sign-in check, say), so leave the film on for the others.
        // YouTube puts its reason on the screen, and filling your screen makes it clickable.
        onError() { refused = true; notice("YouTube won't play this one for you. Fill your screen to read why, or skip it."); },
      },
    });
  }, () => failed('YouTube could not be reached.'));

  const player = {
    live: false, video: null,
    get element() { return stage.querySelector('iframe'); },
    get time() { return call('getCurrentTime') ?? 0; },
    get length() { return call('getDuration') || null; },
    // 3 is buffering. Give a jump a moment to land before judging how far out it is.
    get waiting() { return !yt || refused || state() === 3 || performance.now() - jumped < 1200; },
    get playing() { return [1, 3].includes(state()); },
    play() { if (!refused) call('playVideo'); },
    pause() { call('pauseVideo'); },
    seek(t) { if (refused) return; jumped = performance.now(); call('seekTo', t, true); },
    rate() {},
    volume(v) { wanted = v; call('setVolume', Math.round(v * 100)); call(v === 0 ? 'mute' : 'unMute'); },
    close() { closed = true; call('destroy'); holder.remove(); },
  };
  return player;
}

// ---------- keeping time ----------

/** Nudges a player towards where the reel says the film should be. Call it a few times a second. */
export function keepTime(player, reel, last = {}) {
  const at = reel.position;
  if (player.live) {
    // A shared tab can be frozen by pausing. Shared files are paused at the source.
    if (reel.play.on || reel.current?.kind === 'file') { if (!player.playing) player.play(); } else if (player.playing) player.pause();
    return;
  }
  if (at < 0) { if (player.playing) player.pause(); return; } // countdown
  const off = player.time - at;
  if (!reel.play.on) {
    if (player.playing) player.pause();
    if (Math.abs(off) > 0.3 && !player.waiting) player.seek(at);
    return;
  }
  if (!player.playing) {
    if (Math.abs(off) > 0.5) player.seek(at);
    player.play();
    return;
  }
  if (player.waiting) return;
  const now = performance.now();
  if (Math.abs(off) > 1.5) {
    if (now - (last.jump ?? -1e9) < 4000) return; // still catching up from the last jump
    last.jump = now;
    player.seek(at + 0.3);
  } else {
    // Small differences are closed by playing very slightly faster or slower, which nobody notices.
    player.rate(off > 0.08 ? 0.96 : off < -0.08 ? 1.04 : 1);
  }
}

/** Looks at a link before it joins the queue. Returns { flat, length } or throws with a reason to show. */
export function inspect(src) {
  const attempt = readable => new Promise((done, fail) => {
    const video = document.createElement('video');
    if (readable) video.crossOrigin = 'anonymous';
    video.preload = 'metadata';
    video.muted = true;
    const finish = (fn, value) => { clearTimeout(timer); video.onerror = null; video.removeAttribute('src'); video.load(); fn(value); };
    const timer = setTimeout(() => finish(fail, new Error('slow')), 12000);
    video.onloadedmetadata = () => finish(done, { flat: !readable, length: Number.isFinite(video.duration) ? video.duration : null });
    video.onerror = () => finish(fail, new Error('unplayable'));
    video.src = src;
  });
  return attempt(true).catch(() => attempt(false));
}
