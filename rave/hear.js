// YouTube, and sites like it, play inside a sealed box: no page may read their sound or picture. The way round it is to ask.
// One person lets the browser share this very tab with itself. That gives us the tab's sound for the lights, and the player's
// picture for the dome. Everyone else follows what that person's page hears, so only one person is ever asked.

const media = globalThis.navigator?.mediaDevices;
/** Chrome and Edge on a computer. Elsewhere the DJ taps the beat instead. */
export const canHear = Boolean(media?.getDisplayMedia && media.getSupportedConstraints?.().suppressLocalAudioPlayback) && !matchMedia('(pointer: coarse) and (hover: none)').matches;

/** Call this straight from a click. stage: the element the web player sits in. Returns null if they say no. */
export async function listenIn(stage, ended) {
  let stream;
  try {
    stream = await media.getDisplayMedia({
      video: { frameRate: 30, width: { max: 1920 }, height: { max: 1080 } },
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      preferCurrentTab: true, selfBrowserSurface: 'include', surfaceSwitching: 'exclude',
    });
  } catch { return null; }
  const [sound] = stream.getAudioTracks(), [picture] = stream.getVideoTracks();
  const stop = () => { for (const t of stream.getTracks()) t.stop(); stage.classList.remove('taken'); };
  if (!sound) { stop(); return { silent: true }; }
  let video = null;
  try {
    // Only the player, never the rest of the page. Without this we'd film the dome filming itself, so go without a picture.
    if (!picture || !('RestrictionTarget' in window)) throw 0;
    stage.classList.add('taken');
    await picture.restrictTo(await RestrictionTarget.fromElement(stage));
    picture.contentHint = 'detail'; // 'motion' lets the browser shrink it to a smudge;
    video = watch(new MediaStream([picture]));
  } catch { stage.classList.remove('taken'); picture?.stop(); }
  sound.onended = () => { stop(); ended(); };
  return { sound: new MediaStream([sound]), picture: video && picture, video, stop };
}

/** A picture with no sound, ready for the dome. */
export function watch(stream) {
  const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, srcObject: stream });
  video.play().catch(() => {});
  return video;
}

/** Players report their time in steps. This runs smoothly between them. */
export class SmoothClock {
  constructor() { this.t = null; this.raw = null; }
  read(raw, dt, playing) {
    if (this.t === null || !playing || Math.abs(raw - this.t) > 0.7) this.t = raw;
    else { this.t += dt; if (raw !== this.raw) this.t += (raw - this.t) * 0.12; }
    this.raw = raw;
    return this.t;
  }
}

const NAMES = ['groove', 'break', 'build', 'drop'];
const num = (v, low, high) => (Number.isFinite(v) && v >= low && v <= high ? v : null);
/** What one page heard, small enough to send ten times a second. at: seconds into the video. */
export const pack = (id, at, s) => ({ t: 'heard', id, at: +at.toFixed(3), b: +s.beat.toFixed(3), r: +s.bpm.toFixed(2), s: NAMES.indexOf(s.section), i: +s.into.toFixed(2), l: [s.low, s.mid, s.high].map(v => +v.toFixed(2)), q: s.quiet ? 1 : 0 });
export function unpack(m) {
  const at = num(m?.at, 0, 1e6), beat = num(m?.b, -1e7, 1e7), bpm = num(m?.r, 50, 220), into = num(m?.i, 0, 1e7);
  if ([at, beat, bpm, into].includes(null) || !NAMES[m.s] || !Array.isArray(m.l) || m.l.length !== 3) return null;
  return { id: String(m.id).slice(0, 40), at, beat, bpm, into, section: NAMES[m.s], levels: m.l.map(v => num(v, 0, 1) ?? 0), quiet: Boolean(m.q) };
}
/** The same thing as a cue sheet, for a page whose own video is at `position`. */
export function follow(heard, position) {
  const beat = heard.beat + (position - heard.at) * heard.bpm / 60;
  return { bpm: heard.bpm, position: beat * 60 / heard.bpm, sections: [{ name: heard.section, from: heard.beat - heard.into, to: Infinity }], levels: heard.levels, quiet: heard.quiet };
}
