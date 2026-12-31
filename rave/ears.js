// Ears: turns whatever is playing into something the show can follow.
//
// Our own tracks come with a cue sheet, so the show knows what's next. For anything else, Listener works out the beat, the
// quiet parts, the build-ups and the drops by listening alone.

const ease = (now, want, rate, dt) => now + (want - now) * (1 - Math.exp(-dt * rate));
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

const SLOWEST = 84, FASTEST = 180, STEP = 0.5, TURN = Math.PI * 2;
const HALF = 0.7, BARS = 0.4;
const wrap = beats => beats - Math.round(beats);

/**
 * Listens to loudness in three bands. No audio code in here, so it can be tested on its own.
 *
 * The beat: one little wheel for every tempo it could be, each turning at its own speed. Every time the music jumps, all the
 * wheels get a push from wherever they've turned to. At the right tempo the pushes line up and that wheel gathers strength.
 * The shape: how full the sound is compared with the fullest it has been. Thin is a break, thin and climbing is a build, and
 * thin to full in one go is a drop.
 */
export class Listener {
  constructor() {
    this.t = null; this.start = 0; this.bpm = 0; this.beat = 64; this.sure = 0; this.judged = 0; this.rival = 0; this.rivalFor = 0;
    this.wheels = []; for (let bpm = SLOWEST; bpm <= FASTEST; bpm += STEP) this.wheels.push({ bpm, x: 0, y: 0, x2: 0, y2: 0, x0: 0, y0: 0, liking: 0.75 + 0.25 * Math.exp(-((Math.log2(bpm / 128) / 0.3) ** 2)) });
    this.pushes = 0; this.pushes2 = 0;
    this.peak = { low: 1e-6, mid: 1e-6, high: 1e-6 }; this.was = { low: 0, mid: 0, high: 0 }; this.faintFor = 0; this.lastHit = -9; this.bigJump = 0.2;
    this.fast = { low: 0, mid: 0, high: 0 }; this.slow = { low: 0, mid: 0, high: 0 }; this.most = { low: 0.05, mid: 0.05, high: 0.05 };
    this.section = 'groove'; this.since = 0; this.beatAtSection = 64; this.thinFor = 0; this.fullFor = 0; this.floor = 1; this.lastThin = 0;
  }
  #go(name) {
    this.section = name; this.since = this.t ?? 0;
    this.beatAtSection = name === 'drop' ? Math.round(this.beat) : this.beat;
    if (name === 'break') this.floor = 1;
  }
  /** The DJ says so. */
  force(section) { this.#go(section); this.held = this.t; }

  #findBeat(t, dt, jumps) {
    const fade = Math.exp(-dt / 11), a = jumps.low + jumps.mid * 0.25, b = jumps.low * 0.6 + jumps.mid * 0.5 + jumps.high * 0.5;
    this.pushes = this.pushes * fade + a; this.pushes2 = this.pushes2 * fade + b;
    const push = a + b > 1e-4;
    for (const w of this.wheels) {
      w.x *= fade; w.y *= fade; w.x2 *= fade; w.y2 *= fade; w.x0 *= fade; w.y0 *= fade;
      if (!push) continue;
      const at = (t * w.bpm / 120) % 1 * TURN * 2;
      w.x += Math.cos(at) * a; w.y += Math.sin(at) * a; w.x2 += Math.cos(at * 2) * b; w.y2 += Math.sin(at * 2) * b; w.x0 += Math.cos(at / 2) * a; w.y0 += Math.sin(at / 2) * a;
    }
    this.beat += dt * (this.bpm || 126) / 60;
    if (t - this.judged > 0.25 && this.pushes > 0.6) {
      // A true beat is backed up by the bars above it and the half beats below it. A lucky pattern usually isn't.
      const score = w => (Math.hypot(w.x, w.y) / this.pushes + HALF * Math.hypot(w.x2, w.y2) / this.pushes2 + BARS * Math.hypot(w.x0, w.y0) / this.pushes) * w.liking;
      let best = this.wheels[0], top = 0, mine = 0;
      for (const w of this.wheels) { w.score = score(w); if (w.score > top) { top = w.score; best = w; } if (Math.abs(w.bpm - this.bpm) <= 1) mine = Math.max(mine, w.score); }
      // The top of the hill is between two wheels.
      const i = this.wheels.indexOf(best), l = this.wheels[i - 1]?.score ?? 0, r = this.wheels[i + 1]?.score ?? 0, lean = clamp((l - r) / (2 * (l - 2 * top + r) || 1), -0.5, 0.5), exact = best.bpm + lean * STEP;
      const gap = t - this.judged; this.judged = t;
      if (!this.bpm) { if (top > 0.4) this.bpm = exact; }
      else if (Math.abs(exact - this.bpm) < 1.6) { this.bpm += (exact - this.bpm) * 0.12; this.rivalFor = 0; }
      else if (top > mine * 1.12) { // something else fits better: wait to be sure before jumping to it
        this.rivalFor = Math.abs(exact - this.rival) < 2 ? this.rivalFor + gap * (top / Math.max(0.05, mine)) : 0; this.rival = exact;
        if (this.rivalFor > 3) { this.bpm = exact; this.rivalFor = 0; }
      } else this.rivalFor = 0;
      this.sure = mine;
    }
    // Lean the count towards where the pushes have been landing.
    if (!this.bpm || this.pushes < 0.25) return;
    const w = this.wheels[clamp(Math.round((this.bpm - SLOWEST) / STEP), 0, this.wheels.length - 1)], lands = Math.atan2(w.y, w.x) / TURN, off = wrap(t * w.bpm / 60 - lands - this.beat), clear = Math.hypot(w.x, w.y) / this.pushes;
    if (clear > 0.2) this.beat += clamp(off, -0.2, 0.2) * Math.min(1, dt * 2.5);
  }

  #findShape(t, dt, now) {
    for (const k in now) {
      this.fast[k] = ease(this.fast[k], now[k], now[k] > this.fast[k] ? 5.5 : 2.2, dt); this.slow[k] = ease(this.slow[k], now[k], 0.25, dt);
      this.most[k] = Math.max(this.most[k] * Math.exp(-dt / 150), this.fast[k], 0.05);
    }
    const part = k => this.fast[k] / this.most[k], low = part('low'), top = part('mid') * 0.5 + part('high') * 0.5, full = low * 0.6 + top * 0.4;
    this.full = full;
    const thin = low < 0.4 || full < 0.42, whole = low > 0.55 && full > 0.6;
    this.thinFor = thin ? this.thinFor + dt : 0; this.fullFor = whole ? Math.min(0.5, this.fullFor + dt) : Math.max(0, this.fullFor - dt);
    if (this.section === 'break') this.floor = Math.min(this.floor, ease(this.floor, top, 1, dt));
    const held = t - this.since, told = this.held !== undefined && t - this.held < 20;
    if (this.section === 'groove' || this.section === 'drop') {
      if (this.thinFor > 1.8 && !told) this.#go('break');
      else if (this.section === 'drop' && held > 45) this.#go('groove');
    } else {
      if (this.fullFor > 0.12 && (held > 1.5 || this.section === 'build')) this.#go(held > 5 || this.section === 'build' ? 'drop' : 'groove');
      else if (!told && this.section === 'break' && held > 5 && top > 0.45 && top > this.floor * 1.5) this.#go('build');
      else if (!told && this.section === 'build' && held > 24) this.#go('break');
      else if (!told && this.section === 'break' && !thin && held > 4) { this.easing = (this.easing ?? 0) + dt; if (this.easing > 3) { this.easing = 0; this.#go('groove'); } } else this.easing = 0;
    }
  }

  feed(t, low, mid, high) {
    if (this.t === null) this.start = t;
    const dt = this.t === null ? 0.016 : clamp(t - this.t, 0.001, 0.1);
    this.t = t;
    const now = { low, mid, high }, silent = low + mid + high < 1e-4, jumps = {};
    let loudest = 0;
    for (const k in now) { this.peak[k] = Math.max(now[k], this.peak[k] * Math.exp(-dt / (this.refit ? 1.5 : 90)), 1e-6); now[k] /= this.peak[k]; loudest = Math.max(loudest, now[k]); }
    // Everything faint for a while means someone turned it down, so measure afresh. That isn't a break, and coming back isn't a drop.
    this.faintFor = !silent && loudest < 0.12 ? this.faintFor + dt : 0;
    if (this.faintFor > 5) this.refit = true;
    if (this.refit && loudest > 0.75) { this.refit = false; this.#go('groove'); }
    for (const k in now) { const j = silent ? 0 : now[k] - this.was[k]; this.was[k] = now[k]; jumps[k] = j > 0.05 ? j * j : 0; }
    this.bigJump = Math.max(jumps.low, this.bigJump * Math.exp(-dt / 12), 0.02);
    const hit = jumps.low > this.bigJump * 0.3 && t - this.lastHit > 0.24;
    if (hit) this.lastHit = t;
    this.#findBeat(t, dt, jumps);
    if (!silent && !this.refit) this.#findShape(t, dt, now);
    return { ...now, hit, silent };
  }
}

/** What the lights, the dome and the machines all read from. Updated once a frame. */
export class Ears {
  constructor(ctx) {
    this.input = ctx.createGain();
    this.sharp = Object.assign(ctx.createAnalyser(), { fftSize: 1024, smoothingTimeConstant: 0 });
    this.input.connect(this.sharp);
    this.bins = new Float32Array(this.sharp.frequencyBinCount);
    this.hz = ctx.sampleRate / this.sharp.fftSize;
    this.show = { time: 0, dt: 0, beat: 0, frac: 0, n: 0, hit: false, kick: 0, low: 0, mid: 0, high: 0, energy: 0.2, build: 0, drop: 0, brk: 0, section: 'intro', into: 0, left: 99, sinceDrop: 99, black: 0, playing: false, changed: false, bpm: 120 };
    this.listener = new Listener();
  }
  /** Sound that arrives this many seconds late. The beat is steady, so the lights can make up the difference. */
  late = 0;
  forget() { this.listener = new Listener(); }
  #band(from, to) {
    let sum = 0;
    const a = Math.max(1, Math.round(from / this.hz)), b = Math.round(to / this.hz);
    for (let i = a; i <= b; i++) sum += 10 ** (this.bins[i] / 10);
    return Number.isFinite(sum) ? Math.sqrt(sum) : 0;
  }
  /** sheet: { bpm, sections, position } when we know the track, null to listen. With levels too when someone else is listening for us. */
  update(time, dt, playing, sheet) {
    const s = this.show;
    this.sharp.getFloatFrequencyData(this.bins);
    const heard = this.listener.feed(time, this.#band(35, 130), this.#band(300, 2600), this.#band(5000, 14000));
    const was = { n: s.n, section: s.section };
    s.time = time; s.dt = dt; s.playing = playing;
    let kicks;
    if (sheet) {
      s.bpm = sheet.bpm;
      s.beat = sheet.position * sheet.bpm / 60;
      const part = sheet.sections.find(p => s.beat < p.to) || sheet.sections.at(-1);
      s.section = part.name; s.into = Math.max(0, s.beat - part.from); s.left = part.to - s.beat;
      const span = part.to - part.from;
      s.build = part.name === 'build' ? (span < 1e6 ? s.into / span : 1 - Math.exp(-s.into / 14)) : 0;
      kicks = ['groove', 'drop', 'outro'].includes(part.name) || (part.name === 'build' && s.into < span / 2);
      if (sheet.levels) { [heard.low, heard.mid, heard.high] = sheet.levels; if (sheet.quiet) kicks = false; }
      s.black = part.name === 'build' && s.left < 1 ? 1 : 0; // the held breath
    } else {
      const l = this.listener;
      s.bpm = l.bpm || 120; s.beat = l.beat + this.late * s.bpm / 60; s.section = l.section; s.into = Math.max(0, l.beat - l.beatAtSection); s.left = 99;
      s.build = l.section === 'build' ? 1 - Math.exp(-s.into / 14) : 0;
      kicks = ['groove', 'drop'].includes(l.section) && !heard.silent;
      s.black = 0;
    }
    s.quiet = !kicks;
    if (!playing) kicks = false;
    s.beat = Math.max(0, s.beat); // everything counts in bars from here, so never before the first one
    s.n = Math.floor(s.beat); s.frac = s.beat - s.n;
    s.hit = playing && s.n !== was.n;
    s.changed = s.section !== was.section;
    s.kick = kicks ? Math.exp(-s.frac * 4.2) : ease(s.kick, 0, 6, dt);
    s.low = ease(s.low, heard.low, 22, dt); s.mid = ease(s.mid, heard.mid, 16, dt); s.high = ease(s.high, heard.high, 20, dt);
    const lively = { intro: 0.25, groove: 0.6, break: 0.25, build: 0.35 + s.build * 0.5, drop: 1, outro: 0.45 }[s.section];
    s.energy = ease(s.energy, playing ? lively : 0.12, s.section === 'drop' ? 12 : 1.6, dt);
    s.drop = ease(s.drop, playing && s.section === 'drop' ? 1 : 0, s.section === 'drop' ? 14 : 1.4, dt);
    s.brk = ease(s.brk, playing && s.section === 'break' ? 1 : 0, 1.4, dt);
    s.sinceDrop = s.section === 'drop' ? s.into * 60 / s.bpm : 99;
    return s;
  }
}
