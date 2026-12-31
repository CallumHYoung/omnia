import test from 'node:test';
import assert from 'node:assert/strict';
import { Listener } from '../rave/ears.js';
import { pack, unpack, follow, SmoothClock } from '../rave/hear.js';

/** A made-up dance track: kicks on the beat, hats between them, chords throughout. parts: [name, bars] */
function play(bpm, parts, each = () => {}, volume = () => 1) {
  const l = new Listener(), B = 60 / bpm;
  let from = 0;
  for (const [name, bars] of parts) {
    const to = from + bars * 4 * B;
    for (let t = from; t < to; t += 1 / 60) {
      const beat = t / B, f = beat % 1, h = (beat + 0.5) % 1, full = name === 'full';
      l.feed(t + 3, (full ? Math.max(Math.exp(-f * 6), 0.5 * Math.min(1, f * 2)) : 0.02) * volume(t), (full ? 0.6 : 0.3) * (0.8 + 0.2 * Math.sin(t * 9)) * volume(t), (full ? 0.7 * Math.exp(-h * 8) + 0.2 : 0.05) * volume(t));
      each(l, t, beat, name);
    }
    from = to;
  }
  return l;
}

for (const bpm of [100, 126, 128, 140, 150]) test(`finds the beat at ${bpm}, and lands on it`, () => {
  let worst = 0;
  const l = play(bpm, [['full', 24]], (l, t, beat) => { if (t > 15) { const e = l.beat - beat; worst = Math.max(worst, Math.abs(e - Math.round(e))); } });
  assert.ok(Math.abs(l.bpm - bpm) < 0.6, `heard ${l.bpm}`);
  assert.ok(worst < 0.15, `was off by ${worst.toFixed(2)} of a beat`);
});

test('hears a break, then exactly one drop, soon after it lands', () => {
  const heard = [];
  let was = 'groove';
  const back = 24 * 4 * 60 / 128;
  play(128, [['full', 16], ['thin', 8], ['full', 16]], (l, t) => { if (l.section !== was) { was = l.section; heard.push([was, t]); } });
  assert.deepEqual(heard.map(h => h[0]).filter(s => s !== 'build'), ['break', 'drop']);
  const late = heard.at(-1)[1] - back;
  assert.ok(late >= 0 && late < 0.6, `drop was ${late.toFixed(2)}s late`);
});

test('keeps going when somebody turns it right down', () => {
  const l = play(128, [['full', 40]], () => {}, t => (t > 25 ? 0.02 : 1));
  assert.ok(Math.abs(l.bpm - 128) < 0.6);
  assert.ok(['groove', 'drop'].includes(l.section), l.section);
});

test('what one page hears, another can follow at its own place in the video', () => {
  const s = { beat: 200.25, bpm: 128, section: 'drop', into: 8.25, low: 0.5, mid: 0.2, high: 0.9, quiet: false };
  const h = unpack(JSON.parse(JSON.stringify(pack('abc', 60, s)))), sheet = follow(h, 60 + 60 / 128);
  assert.ok(Math.abs(sheet.position * sheet.bpm / 60 - 201.25) < 0.01);
  assert.equal(sheet.sections[0].name, 'drop');
  assert.ok(Math.abs(sheet.sections[0].from - 192) < 0.01);
});

test('nonsense from another page is ignored', () => {
  for (const bad of [null, {}, { at: 1, b: 1, r: 9999, i: 0, s: 0, l: [0, 0, 0] }, { at: 1, b: 1, r: 120, i: 0, s: 9, l: [0, 0, 0] }, { at: 'x', b: 1, r: 120, i: 0, s: 0, l: [0, 0, 0] }]) assert.equal(unpack(bad), null);
});

test('the clock runs smoothly between a player\'s steps', () => {
  const c = new SmoothClock();
  let was = null;
  for (let i = 0; i < 600; i++) { const real = i / 60, t = c.read(Math.floor(real * 4) / 4, 1 / 60, true); if (was !== null && i > 1) assert.ok(t - was > 0 && t - was < 0.06, `step of ${t - was}`); was = t; }
});
