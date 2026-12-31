// The house DJ. Three original tracks, written as code and mixed in the browser when you walk in, so there is nothing to
// download or license, and the show knows every beat, build and drop before it happens.

const SHAPE = [['intro', 4], ['groove', 8], ['break', 8], ['build', 8], ['drop', 16], ['break', 8], ['build', 4], ['drop', 16], ['outro', 4]];
export const TRACKS = {
  foundry: { title: 'Hammer Time Signature', style: 'Hard techno', bpm: 134 },
  carnival: { title: 'Rabbit Season', style: 'Bass house', bpm: 126 },
  deep: { title: 'Whale Song', style: 'Big melodic', bpm: 128 },
};

/** Where every section starts and ends, in beats. */
export function cueSheet(id) {
  let at = 0;
  const { bpm } = TRACKS[id];
  const sections = SHAPE.map(([name, bars]) => ({ name, from: at, to: (at += bars * 4) }));
  return { bpm, sections, beats: at, length: at * 60 / bpm };
}

const hz = note => 440 * 2 ** ((note - 69) / 12);
const seeded = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export async function mix(id, rate = 44100) {
  const { bpm, sections, length } = cueSheet(id);
  const B = 60 / bpm, S = B / 4;
  const ctx = new OfflineAudioContext(2, Math.ceil(length * rate), rate);
  const random = seeded(id.length * 977);
  const noise = () => random() * 2 - 1;

  // ---------- buses ----------
  const nodes = on => (kind, set = {}, to) => {
    const n = on['create' + kind]();
    for (const [k, v] of Object.entries(set)) if (n[k] instanceof AudioParam) n[k].value = v; else n[k] = v;
    if (to) n.connect(to);
    return n;
  };
  const node = nodes(ctx);
  const limit = node('DynamicsCompressor', { threshold: -7, knee: 5, ratio: 9, attack: 0.003, release: 0.12 }, ctx.destination);
  const curve = new Float32Array(2049).map((_, i) => Math.tanh((i / 1024 - 1) * 1.6) / Math.tanh(1.6));
  const master = node('Gain', { gain: 0.72 }, node('WaveShaper', { curve, oversample: '2x' }, limit));
  const drums = node('Gain', { gain: 0.86 }, master);
  const pump = node('Gain', { gain: 1 }, master);              // everything on here breathes with the kick
  const sweep = node('BiquadFilter', { type: 'lowpass', frequency: 18000, Q: 0.6 }, pump);
  const LOUD = { foundry: 1.5, carnival: 1.25, deep: 1.55 }[id];
  const music = node('Gain', { gain: LOUD }, sweep);
  const bass = node('Gain', { gain: 0.75 }, pump);
  const fx = node('Gain', { gain: 0.7 }, master);
  const hall = node('Convolver', {}, node('Gain', { gain: 0.5 }, pump));
  {
    const n = Math.floor(rate * 3), ir = ctx.createBuffer(2, n, rate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let low = 0;
      for (let i = 0; i < n; i++) { const t = i / rate; low += (noise() - low) * (0.65 * Math.exp(-t * 1.6) + 0.06); d[i] = low * Math.exp(-t * 2.3) * Math.min(1, t * 60); }
    }
    hall.buffer = ir;
  }
  const wet = node('Gain', { gain: 1 }, hall);
  const echo = node('Delay', { delayTime: B * 0.75 }), echoed = node('BiquadFilter', { type: 'highpass', frequency: 500 }, music);
  const again = node('Gain', { gain: 0.42 }, echo);
  echo.connect(again); echo.connect(echoed); echo.connect(wet);

  // ---------- tape ----------
  // Most of a dance track is the same few sounds again and again. Each one is made once, then stamped onto one of these
  // tapes wherever it's needed, which is hundreds of times quicker than playing every note through its own chain.
  const total = Math.ceil(length * rate);
  const tapes = { drums: 2, music: 2, bass: 1, wet: 1, echo: 1 };
  for (const [name, channels] of Object.entries(tapes)) tapes[name] = Array.from({ length: channels }, () => new Float32Array(total));
  const stamps = [];
  const stamp = ({ buffer, t, gain, to, speed, pan, send, repeat }) => {
    const from = Math.round(t * rate), n = Math.min(Math.floor(buffer.length / speed), total - from);
    const left = buffer.getChannelData(0), right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;
    const put = (tape, data, g) => {
      if (speed === 1) for (let i = 0; i < n; i++) tape[from + i] += data[i] * g;
      else for (let i = 0; i < n; i++) { const x = i * speed, k = x | 0; tape[from + i] += (data[k] + ((data[k + 1] ?? 0) - data[k]) * (x - k)) * g; }
    };
    const tape = tapes[to];
    if (tape.length === 1) put(tape[0], left, gain); else { put(tape[0], left, gain * Math.min(1, 1 - pan)); put(tape[1], right, gain * Math.min(1, 1 + pan)); }
    if (send) put(tapes.wet[0], left, gain * send);
    if (repeat) put(tapes.echo[0], left, gain * repeat);
  };
  const recordings = new Map();
  /** Renders a held sound once in its own small room. The same settings always give back the same recording. */
  const recorded = (key, seconds, channels, build) => {
    if (!recordings.has(key)) { const small = new OfflineAudioContext(channels, Math.ceil(seconds * rate), rate); build(nodes(small), small.destination); recordings.set(key, small.startRendering()); }
    return recordings.get(key);
  };

  // ---------- single sounds, drawn sample by sample ----------
  const shot = (seconds, fn) => {
    const n = Math.floor(seconds * rate), b = ctx.createBuffer(1, n, rate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = fn(i / rate) * Math.min(1, (n - i) / 200);
    return b;
  };
  const highpassed = () => { let a = 0, b = 0; return x => { const y = x - a; a = x; const z = y - b; b = y; return z * 0.4; }; };
  const banded = (f, q) => { let lo = 0, band = 0; const k = 2 * Math.sin(Math.PI * f / rate); return x => { lo += k * band; band += k * (x - lo - band / q); return band; }; };
  const hard = id === 'foundry';
  let turn = 0;
  const kick = shot(0.45, t => {
    turn += (47 + 150 * Math.exp(-t * 34) + 900 * Math.exp(-t * 260)) / rate;
    const drive = hard ? 3.2 : 1.7;
    return Math.tanh(Math.sin(turn * Math.PI * 2) * drive) * Math.exp(-t * (hard ? 5.5 : 7)) + noise() * 0.25 * Math.exp(-t * 500);
  });
  const clapBody = banded(1500, 1.4), snareBody = banded(2300, 0.8);
  const clap = shot(0.35, t => clapBody(noise()) * ([0, 0.011, 0.023].reduce((s, d) => s + (t >= d ? Math.exp(-(t - d) * 190) : 0), 0) + (t > 0.023 ? 0.75 * Math.exp(-(t - 0.023) * 17) : 0)) * 1.5);
  const snare = shot(0.2, t => snareBody(noise()) * Math.exp(-t * 22) * 1.3 + Math.sin(t * 1200 * Math.exp(-t * 4)) * Math.exp(-t * 34) * 0.6);
  let hp = highpassed(); const hat = shot(0.07, t => hp(noise()) * Math.exp(-t * 85));
  hp = highpassed(); const open = shot(0.3, t => hp(noise()) * Math.exp(-t * 14));
  hp = highpassed(); const ride = shot(0.4, t => (hp([3170, 4430, 5230, 6890, 8110].reduce((s, f) => s + Math.sign(Math.sin(t * f * 6.283)), 0)) * 0.35 + hp(noise()) * 0.2) * Math.exp(-t * 11));
  const anvil = shot(1.6, t => [[1, 1, 3], [2.76, 0.8, 4.5], [5.4, 0.55, 7], [8.93, 0.35, 11], [1.51, 0.4, 5]].reduce((s, [r, g, d]) => s + g * Math.sin(t * 6.283 * 523 * r) * Math.exp(-t * d), 0) * 0.35 + noise() * 0.5 * Math.exp(-t * 240));
  const boomLow = { v: 0 };
  const boom = shot(3.2, t => { boomLow.v += (noise() - boomLow.v) * (0.5 * Math.exp(-t * 3) + 0.02); return Math.sin(6.283 * (34 * t + 26 * (1 - Math.exp(-t * 5)) / 5)) * Math.exp(-t * 1.7) * 0.9 + boomLow.v * Math.exp(-t * 1.9) * 0.9; });
  const hiss = shot(4, () => noise() * 0.5);
  const plucked = new Map();
  const pluck = (note, bright) => {
    const key = note + '/' + bright;
    if (!plucked.has(key)) {
      const f = hz(note);
      // bright: a glassy synth pluck. Otherwise a wooden marimba bar.
      plucked.set(key, shot(bright ? 0.7 : 0.45, t => {
        if (!bright) return (Math.sin(6.283 * f * t) * Math.exp(-t * 9) + 0.45 * Math.sin(6.283 * f * 3.93 * t) * Math.exp(-t * 26) + 0.2 * Math.sin(6.283 * f * 9.2 * t) * Math.exp(-t * 60)) * 0.8 * Math.min(1, t * 900);
        let s = 0;
        for (let k = 1; k < 18 && k * f < 16000; k++) s += Math.sin(6.283 * f * k * t + k) / k * Math.exp(-t * (3.5 + k * 1.5));
        return s * 0.6 * Math.min(1, t * 500);
      }));
    }
    return plucked.get(key);
  };
  const hit = (buffer, t, gain, to = 'drums', { speed = 1, pan = 0, send = 0, repeat = 0 } = {}) => {
    if (t >= 0 && t < length) stamps.push({ buffer, t, gain, to, speed, pan, send, repeat });
  };

  // ---------- held sounds ----------
  /** A wide wall of detuned saws. `gate` is a list of [step, steps] it opens for, or null to hold. */
  const wall = (t, dur, notes, { gain = 0.1, cut = 6000, to = cut, gate = null, spread = 14, voices = 6, send = 0.35, attack = 0.02, release = 0.12, type = 'sawtooth' } = {}) => {
    const buffer = recorded(JSON.stringify([dur.toFixed(3), notes, cut, to, gate, spread, voices, attack, release, type]), dur + 0.03, 2, (add, end) => {
      const out = add('Gain', { gain: 0 }, end), tone = add('BiquadFilter', { type: 'lowpass', Q: 0.7 }, out);
      tone.frequency.setValueAtTime(cut, 0); tone.frequency.exponentialRampToValueAtTime(to, dur);
      const open1 = (a, d) => {
        out.gain.setValueAtTime(0, a); out.gain.linearRampToValueAtTime(1, a + Math.min(attack, d / 2));
        out.gain.setValueAtTime(1, a + Math.max(d - release, Math.min(attack, d / 2))); out.gain.linearRampToValueAtTime(0, a + d);
      };
      if (gate) for (const [s, n] of gate) open1(s * S, n * S * 0.96); else open1(0, dur);
      const sides = [-0.75, 0.75].map(pan => add('StereoPanner', { pan }, tone));
      for (const note of notes) for (let v = 0; v < voices; v++) {
        const o = add('Oscillator', { type, frequency: hz(note), detune: voices > 1 ? ((v / (voices - 1)) * 2 - 1) * spread + noise() * 2 : 0 }, sides[v % 2]);
        o.start(0); o.stop(dur + 0.02);
      }
    });
    stamps.push({ buffer, t, gain, to: 'music', speed: 1, pan: 0, send, repeat: 0 });
  };
  /** One bass note with a filter that snaps shut. */
  const low = (t, dur, note, { gain = 0.5, cut = 900, type = 'sawtooth', q = 3, sub = 0.6, growl = 0 } = {}) => {
    const buffer = recorded(JSON.stringify(['low', dur.toFixed(3), note, cut, type, q, sub, growl]), dur + 0.01, 1, (add, end) => {
      const out = add('Gain', { gain: 0 }, end), tone = add('BiquadFilter', { type: 'lowpass', Q: q }, out);
      tone.frequency.setValueAtTime(cut, 0); tone.frequency.exponentialRampToValueAtTime(Math.max(90, cut * 0.18), dur);
      out.gain.setValueAtTime(0, 0); out.gain.linearRampToValueAtTime(1, 0.004); out.gain.setValueAtTime(1, dur * 0.7); out.gain.linearRampToValueAtTime(0, dur);
      const o = add('Oscillator', { type, frequency: hz(note) }, tone), all = [o, add('Oscillator', { type: 'sine', frequency: hz(note) }, add('Gain', { gain: sub }, out))];
      if (growl) all.push(add('Oscillator', { type: 'sine', frequency: hz(note) * 2 }, add('Gain', { gain: hz(note) * growl }, o.frequency)));
      for (const x of all) { x.start(0); x.stop(dur + 0.01); }
    });
    stamps.push({ buffer, t, gain, to: 'bass', speed: 1, pan: 0, send: 0, repeat: 0 });
  };
  /** The squelchy line. One voice across a whole section. */
  const acid = (t, bars, steps, from, to, gain) => {
    const o = node('Oscillator', { type: 'sawtooth' }), f1 = node('BiquadFilter', { type: 'lowpass', Q: 13 }), f2 = node('BiquadFilter', { type: 'lowpass', Q: 2 });
    const amp = node('Gain', { gain: 0 }), dirt = node('WaveShaper', { curve });
    o.connect(f1).connect(f2).connect(amp).connect(dirt).connect(music);
    dirt.connect(node('Gain', { gain: 0.2 }, echo));
    for (let i = 0; i < bars * 16; i++) {
      const at = t + i * S, note = steps[i % steps.length], along = i / (bars * 16);
      if (note === null) continue;
      const cut = from * (to / from) ** along, accent = i % 16 === 2 || i % 7 === 3;
      o.frequency.setTargetAtTime(hz(note), at, i % 5 === 4 ? 0.03 : 0.002);
      for (const f of [f1, f2]) { f.frequency.setValueAtTime(Math.min(9000, cut * (accent ? 5 : 2.8)), at); f.frequency.exponentialRampToValueAtTime(cut * 0.6, at + S * 0.95); }
      amp.gain.setValueAtTime(gain * (accent ? 1.3 : 1), at); amp.gain.linearRampToValueAtTime(gain * 0.25, at + S * 0.9);
    }
    amp.gain.setValueAtTime(0, t + bars * 4 * B);
    o.start(t); o.stop(t + bars * 4 * B + 0.05);
  };
  const riser = (t, dur) => {
    const src = node('BufferSource', { buffer: hiss, loop: true }), f = node('BiquadFilter', { type: 'bandpass', Q: 1.6 }), g = node('Gain', { gain: 0.0001 }, fx);
    src.connect(f).connect(g);
    f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(9000, t + dur);
    g.gain.setValueAtTime(0.02, t); g.gain.exponentialRampToValueAtTime(0.55, t + dur - 0.02); g.gain.linearRampToValueAtTime(0, t + dur);
    src.start(t); src.stop(t + dur);
    const o = node('Oscillator', { type: 'sawtooth' }), og = node('Gain', { gain: 0 }, fx), of = node('BiquadFilter', { type: 'lowpass', frequency: 3000 }, og);
    o.connect(of);
    o.frequency.setValueAtTime(hz(45), t); o.frequency.exponentialRampToValueAtTime(hz(81), t + dur);
    og.gain.linearRampToValueAtTime(0.16, t + dur - 0.02); og.gain.linearRampToValueAtTime(0, t + dur);
    o.start(t); o.stop(t + dur);
  };
  const sung = (t, dur, a, b, gain) => { // a whale, more or less
    const o = node('Oscillator', { type: 'sine' }), h = node('Oscillator', { type: 'triangle' }), g = node('Gain', { gain: 0 });
    const wobble = node('Oscillator', { type: 'sine', frequency: 5.2 });
    for (const [x, m] of [[o, 1], [h, 2.01]]) {
      x.frequency.setValueAtTime(hz(a) * m, t); x.frequency.exponentialRampToValueAtTime(hz(b) * m, t + dur * 0.55); x.frequency.exponentialRampToValueAtTime(hz(a + 2) * m, t + dur);
      wobble.connect(node('Gain', { gain: hz(a) * 0.012 * m }, x.frequency));
      x.connect(node('Gain', { gain: m === 1 ? 1 : 0.18 }, g)); x.start(t); x.stop(t + dur);
    }
    wobble.start(t); wobble.stop(t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.25); g.gain.linearRampToValueAtTime(0, t + dur);
    g.connect(node('Gain', { gain: 0.35 }, fx)); g.connect(wet);
  };

  // ---------- the drums, much the same for each track ----------
  const beatAt = b => b * B;
  let loudNow = false;
  const thump = b => {
    const t = beatAt(b);
    hit(kick, t, (hard ? 0.82 : 0.86) * (loudNow ? 1 : 0.72));
    pump.gain.setValueAtTime(hard ? 0.18 : 0.12, t); pump.gain.linearRampToValueAtTime(0.55, t + B * 0.42); pump.gain.linearRampToValueAtTime(1, t + B * 0.8);
  };
  const swing = id === 'carnival' ? S * 0.22 : 0;
  for (const { name, from, to } of sections) {
    const bars = (to - from) / 4, t0 = beatAt(from), dur = (to - from) * B;
    const full = name === 'drop', walk = full || name === 'groove' || name === 'outro';
    loudNow = full;
    if (full) { hit(boom, t0, 0.8); hit(open, t0, 0.8, 'drums', { speed: 0.45, send: 0.8 }); }
    if (name === 'break') hit(boom, t0, 0.55, 'drums', { send: 0.4 });
    for (let b = from; b < to; b++) {
      const t = beatAt(b), i = b - from, left = to - b;
      if (walk || (name === 'build' && left > (to - from) / 2)) thump(b);
      if (walk && !(name === 'outro' && i >= 8)) {
        if (b % 2) hit(clap, t, full ? 0.75 : 0.55, 'drums', { send: 0.16 });
        hit(open, t + 2 * S, full ? 0.42 : 0.3);
        for (let s = 0; s < 4; s++) hit(hat, t + s * S + (s % 2 ? swing : 0), (s % 2 ? 0.2 : 0.3) * (0.8 + random() * 0.4), 'drums', { pan: 0.25, speed: 0.95 + random() * 0.1 });
        if (full) for (let s = 0; s < 4; s += id === 'carnival' ? 4 : 2) hit(ride, t + s * S, 0.13, 'drums', { pan: -0.3 });
        if ((b + 1) % 16 === 0) for (const s of [1, 2, 3]) hit(snare, t + s * S, 0.3 + s * 0.1);
      }
      if (name === 'build' && left > 1) {
        const part = i / (to - from), each = part < 0.5 ? 4 : part < 0.75 ? 2 : 1;
        for (let s = 0; s < 4; s += each) hit(snare, t + s * S, 0.12 + part * 0.5 + (s ? 0 : 0.06), 'drums', { speed: 1 + part * 0.55, send: 0.1 });
      }
      if (name === 'intro') hit(hat, t + 2 * S, 0.12 + 0.02 * i, 'drums', { send: 0.3 });
    }
    if (name === 'build') { riser(t0, dur - B); sweep.frequency.setValueAtTime(500, t0); sweep.frequency.exponentialRampToValueAtTime(14000, t0 + dur - B); music.gain.setValueAtTime(LOUD, t0 + dur - B * 1.02); music.gain.linearRampToValueAtTime(0, t0 + dur - B); }
    if (name === 'break') { sweep.frequency.setValueAtTime(1400, t0); sweep.frequency.exponentialRampToValueAtTime(5000, t0 + dur); }
    if (walk || name === 'intro') { sweep.frequency.setValueAtTime(full ? 18000 : 6000, t0); music.gain.setValueAtTime(full ? LOUD : LOUD * 0.7, t0); }

    // ---------- and what makes each one itself ----------
    if (id === 'foundry') {
      const line = [29, 29, 41, 29, 32, 29, 41, 44, 29, 29, 40, 29, 41, 29, 35, 36];
      for (let b = 0; b < to - from; b++) {
        const t = t0 + b * B;
        if (walk) for (const s of [1, 2, 3]) low(t + s * S, S * 0.9, 29, { gain: s === 2 ? 0.5 : 0.36, cut: 260, sub: 0.9, q: 1 });
        if ((full || name === 'groove') && b % 2 === 0) hit(anvil, t, full ? 0.34 : 0.22, 'drums', { send: 0.4, speed: b % 8 === 6 ? 1.19 : 1, pan: b % 4 ? 0.35 : -0.35 });
        if (name === 'break' && b % 4 === 0) hit(anvil, t, 0.3, 'drums', { send: 1, speed: 0.5 });
      }
      if (full) acid(t0, bars, line, 320, 1500, 0.34);
      if (name === 'groove') acid(t0, bars, line, 160, 420, 0.24);
      if (name === 'build') acid(t0, bars - 0.25, line, 200, 2200, 0.3);
      for (let b = 0; b < bars; b += 4) if (name !== 'build' && name !== 'groove') {
        wall(t0 + b * 4 * B, (name === 'break' ? 14 : 7) * B, [29, 36, 41, b % 8 ? 42 : 44], { gain: full ? 0.055 : 0.1, cut: 240, to: name === 'break' ? 2600 : 900, spread: 22, send: 0.6, attack: 0.25, release: 1 });
      }
      if (full) for (let b = 0; b < bars; b++) wall(t0 + b * 4 * B, 4 * B, b % 8 === 7 ? [53, 56, 59] : [53, 56, 60], { gain: 0.05, cut: 2600, to: 1500, gate: [[3, 1], [6, 1.5], [11, 1], [14, 1]], spread: 9, voices: 3, send: 0.5 });
    }
    if (id === 'carnival') {
      const hook = [[[0, 67], [3, 70], [6, 72], [8, 70], [11, 67], [14, 65]], [[0, 67], [3, 70], [6, 74], [8, 72], [10, 70], [12, 67]]];
      const under = [[[2, 31], [3, 31], [6, 43], [7, 31], [10, 34], [11, 31], [14, 41]], [[2, 31], [3, 31], [6, 43], [8, 29], [10, 29], [13, 30], [14, 30]]];
      const chords = [[55, 58, 62], [51, 55, 58], [58, 62, 65], [53, 57, 60]];
      for (let b = 0; b < bars; b++) {
        const t = t0 + b * 4 * B, off = s => t + s * S + (s % 2 ? swing : 0), chord = chords[Math.floor(b / 2) % 4];
        if (full || (name === 'groove')) for (const [s, n] of under[b % 2]) low(off(s), S * 1.25, n, { gain: full ? 0.6 : 0.42, cut: full ? 2200 : 700, type: full ? 'square' : 'sawtooth', growl: full ? 2.4 : 0, q: 5 });
        if (name !== 'outro' && !(name === 'intro' && b < 2)) for (const [s, n] of hook[b % 2]) hit(pluck(n, false), off(s), full ? 0.55 : 0.5, 'music', { pan: s % 4 ? 0.3 : -0.3, repeat: 0.25, send: 0.15 });
        if (full && b % 4 > 1) for (const [s, n] of hook[b % 2]) hit(pluck(n + 12, true), off(s), 0.2, 'music', { repeat: 0.3 });
        if (name === 'break' || name === 'build') { // the fairground organ: oom-pah, oom-pah
          for (let s = 0; s < 16; s += 4) {
            wall(off(s), S * 2, [chord[0] - 24], { gain: 0.2, cut: 900, voices: 2, spread: 5, type: 'square', send: 0.2 });
            wall(off(s + 2), S * 1.6, chord.map(n => n + 12), { gain: 0.06, cut: 3500, voices: 2, spread: 7, type: 'square', send: 0.4 });
          }
        }
        if (full) wall(t, 4 * B, chord.map(n => n + 12), { gain: 0.07, cut: 5200, to: 3000, gate: b % 2 ? [[4, 1], [7, 1], [12, 2]] : [[4, 1], [7, 1]], voices: 4, send: 0.3 });
      }
    }
    if (id === 'deep') {
      const chords = [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]];
      const tune = [[[0, 76, 6], [6, 74, 2], [8, 72, 4], [12, 71, 2], [14, 72, 2]], [[0, 72, 6], [6, 69, 2], [8, 72, 4], [12, 74, 4]], [[0, 76, 6], [6, 79, 2], [8, 76, 4], [12, 74, 2], [14, 72, 2]], [[0, 74, 6], [6, 71, 2], [8, 74, 4], [12, 76, 2], [14, 74, 2]]];
      for (let b = 0; b < bars; b++) {
        const t = t0 + b * 4 * B, chord = chords[b % 4], up = [...chord.slice(1), chord[1] + 12];
        if (full) {
          wall(t, 4 * B, [...chord.slice(1), chord[1] + 12, chord[2] + 12], { gain: 0.085, cut: 9000, gate: [[0, 2.8], [3, 2.8], [6, 1.8], [8, 2.8], [11, 2.8], [14, 1.9]], voices: 6, spread: 17, send: 0.35 });
          for (const [s, n, len] of tune[b % 4]) wall(t + s * S, len * S, [n, n + 12], { gain: 0.085, cut: 7500, voices: 4, spread: 11, send: 0.5, release: 0.04, attack: 0.008 });
        }
        if (full || name === 'groove') for (const s of [2, 3, 6, 7, 10, 11, 14, 15]) low(t + s * S, S * 0.95, chord[0] - 12, { gain: 0.42, cut: full ? 1100 : 500 });
        if (name !== 'intro' || b > 1) for (let s = 0; s < 16; s++) if (full ? s % 2 === 0 : (s * 5 + b) % 8 < 6) hit(pluck(up[(s * 3) % 4] + (s % 8 > 4 ? 24 : 12), true), t + s * S, full ? 0.13 : name === 'break' ? 0.26 : 0.22, 'music', { pan: (s % 4) / 2 - 0.75, repeat: 0.35, send: 0.3 });
        if (['break', 'build', 'intro', 'outro'].includes(name)) wall(t, 4 * B, chord, { gain: name === 'build' ? 0.075 : 0.09, cut: 900, to: 1700, voices: 4, spread: 12, send: 0.7, attack: 0.4, release: 0.5 });
        if (name === 'break' && b >= 4) for (const [s, n, len] of tune[b % 4]) hit(pluck(n, true), t + s * S, 0.5, 'music', { repeat: 0.4, send: 0.6 });
        if (name === 'break' && b % 4 === 0) sung(t + B, 6 * B, 57, 69, 0.28);
        if (name === 'intro' && b === 0) sung(t, 8 * B, 52, 64, 0.32);
      }
    }
  }

  await Promise.all(stamps.map(async s => { s.buffer = await s.buffer; }));
  let busy = performance.now();
  for (const s of stamps) { stamp(s); if (performance.now() - busy > 8) { await new Promise(done => setTimeout(done)); busy = performance.now(); } } // never hold up the picture
  for (const [name, channels] of Object.entries(tapes)) {
    const buffer = ctx.createBuffer(channels.length, total, rate);
    channels.forEach((d, i) => buffer.copyToChannel(d, i));
    tapes[name] = null;
    node('BufferSource', { buffer }, { drums, music, bass, wet, echo }[name]).start(0);
  }
  const made = await ctx.startRendering();
  // Bring every track up to the same level.
  let peak = 0;
  for (let c = 0; c < 2; c++) for (const v of made.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
  for (let c = 0; c < 2; c++) { const d = made.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= 0.93 / peak; }
  return made;
}
