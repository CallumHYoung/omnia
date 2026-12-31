// The house DJ's decks: plays our own tracks, and keeps the dance floor going whenever nobody is in line.
import { mix, cueSheet, TRACKS } from './music.js';

const made = new Map();
export function track(id) {
  if (!made.has(id)) {
    if (made.size >= 2) made.delete(made.keys().next().value); // each one is about 50 MB once mixed
    made.set(id, mix(id));
  }
  return made.get(id);
}

/** What the house DJ is playing right now. Worked out from the time of day, so everyone in the room hears the same thing. */
export const nudge = { ms: 0 }; // for trying things out: skips the house set along
export function houseSet(at = Date.now() + nudge.ms) {
  const ids = Object.keys(TRACKS), all = ids.map(id => cueSheet(id).length), total = all.reduce((a, b) => a + b);
  let t = (at / 1000) % total, i = 0;
  while (t >= all[i]) t -= all[i++];
  return { id: ids[i], position: t, next: ids[(i + 1) % ids.length] };
}

/** Same shape as the cinema's players, so the same time-keeping works on it. */
export function openHouse(id, ctx, to) {
  const sheet = cueSheet(id), out = ctx.createGain();
  out.connect(to);
  let buffer = null, src = null, offset = 0, began = 0, speed = 1, closed = false;
  track(id).then(b => { buffer = b; });
  const time = () => (src ? offset + (ctx.currentTime - began) * speed : offset);
  const stop = () => { if (!src) return; offset = time(); src.stop(); src.disconnect(); src = null; };
  const start = () => {
    if (!buffer || closed || offset >= buffer.duration) return;
    src = ctx.createBufferSource(); src.buffer = buffer; src.playbackRate.value = speed; src.connect(out); began = ctx.currentTime; src.start(0, Math.max(0, offset));
  };
  return {
    live: false, video: null, sheet,
    get time() { return time(); }, get length() { return sheet.length; }, get waiting() { return !buffer; }, get playing() { return Boolean(src); },
    play() { if (!src) start(); }, pause: stop,
    seek(t) { const was = Boolean(src); stop(); offset = t; if (was) start(); },
    rate(r) { if (r === speed) return; offset = time(); began = ctx.currentTime; speed = r; if (src) src.playbackRate.value = r; },
    volume() {}, close() { closed = true; stop(); out.disconnect(); },
  };
}
