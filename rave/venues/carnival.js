// Night Carnival. Lacquered clockwork animals under a big top that never stops folding: drumming hares, owls that open on the
// drop, an elephant that sprays sparks, and a carousel flying overhead.
import * as THREE from '../../lobby/vendor/three.js';
import { Joint, Tendril, rbox, ball, drum, lathe, ring, limb, plate, smooth, clamp, mix, TAU } from '../parts.js';
import { PODIUMS, dancer, booth } from '../figures.js';

export const colors = { a: '#ff2f8a', b: '#18e0c0', c: '#ffd23f', laser: ['#ff1f86', '#14f0b8', '#ffc21a'], spots: ['#ff4fa0', '#25e6c8', '#ffd55a', '#8a5cff'], fire: ['#fff6d8', '#ff5aa8', '#7a1fd0'], confetti: ['#ff2f8a', '#18e0c0', '#ffd23f', '#fff4e0', '#7c3cff'], bulbs: ['#ffe2a0', '#ff5aa8'], sky: '#6a4a78', ground: '#2a1230' };
export const skinOf = { rim: '#ff8ac0', rough: 0.55, metal: 0.25, gloss: 0.12 };
export const lamps = [['#ff4fa0', 7, -9, 1, 0, 2, 8], ['#25e6c8', 7, 9, 1, 0, 2, 8], ['#fff0d0', 8, 0, 9, 1, 6, 2], ['#ffd23f', 4, 0, -5, 6, 8, 2]];

export const sky = `
  vec3 pick(float i){ i = mod(i, 5.); return i < 1. ? vec3(.95, .05, .28) : i < 2. ? vec3(.02, .55, .46) : i < 3. ? vec3(1., .52, .03) : i < 4. ? vec3(.22, .04, .55) : vec3(1., .82, .58); }
  vec3 sky(vec3 d){
    float el = asin(clamp(d.y, -1., 1.)) / 1.5708, az = atan(d.x, -d.z), r = 1. - el, n = 16.;
    float wedge = az / TAU * n, side = floor(wedge + .5), a = abs(fract(wedge + .5) - .5) * 2.;
    float flow = beat * .125 * (.35 + .65 * step(.5, energy)) + smoothstep(0., .3, fract(beat)) * .0;
    float rows = log(r + .06) * 2.6 + flow + build * build * 3., row = floor(rows), y = fract(rows);
    float step1 = floor(beat * (drop > .5 ? 1. : .25)), kind = mod(row, 4.);
    vec3 base = pick(row + step1), c = base, ink = pick(row + step1 + 2.), pop = pick(row + step1 + 4.);
    float px = 3. / n * r, f = .02;
    vec2 q = vec2(a, (y - .5) * 2.);
    if (kind < 1.) {                                                    // eyes that look about and blink
      vec2 e = vec2(q.x * 1.15, q.y); float lid = .78 * (1. - pow(abs(sin(beat * .3927 + side * 1.7)), 40.) * .95); float o = abs(e.y) - lid * (1. - e.x * e.x);
      c = mix(vec3(1., .86, .7), ink, smoothstep(-f, f, o)); vec2 look = vec2(0., sin(beat * .785) * .18); float g = length(e * vec2(1., 1.) - look);
      c = mix(c, pop, smoothstep(f, -f, max(g - .52, o))); c = mix(c, vec3(.02, .0, .04), smoothstep(f, -f, max(g - .26 - .12 * kick, o))); c = mix(c, vec3(1.4), smoothstep(f, -f, max(length(e - look - vec2(.12, .2)) - .08, o)));
    } else if (kind < 2.) {                                             // diamonds
      float o = abs(q.x) + abs(q.y); c = mix(ink, base, smoothstep(.92, .96, o)); c = mix(pop, c, smoothstep(.56, .6, o)); c = mix(ink, c, smoothstep(.26 + .1 * kick, .3 + .1 * kick, o));
    } else if (kind < 3.) {                                             // petals
      float o = length(vec2(q.x - 1., q.y * .9 + .35)) ; c = mix(pop, base, smoothstep(.98, 1.02, o)); c = mix(ink, c, smoothstep(.72, .76, o)); c = mix(pop, c, smoothstep(.42, .46, o)); c = mix(base, c, smoothstep(.2, .24, o));
      float b2 = length(vec2(q.x, q.y - .5) * vec2(1., 1.)); c = mix(vec3(1., .82, .58), c, smoothstep(.16, .2, b2));
    } else {                                                            // candy stripes, leaning
      float s = fract(wedge * 2. + y * .9 + .25 * floor(beat)); c = mix(ink, pop, smoothstep(.48, .52, s) * smoothstep(1., .97, s));
    }
    float bandLine = smoothstep(.07, .05, min(y, 1. - y)); c = mix(c, vec3(.05, .01, .05), bandLine);
    float bulbs = smoothstep(.36, .1, length(vec2(fract(az / TAU * n * 5.) - .5, (min(y, 1. - y)) * 9. * 1.))); float chase = step(mod(floor(az / TAU * n * 5.) - floor(beat * 4.), 4.), .5);
    c = c * c * (.06 + .22 * energy + .42 * kick * energy + .06 * drop) + vec3(2.2, 1.5, .7) * bulbs * bandLine * (.25 + 1.3 * chase * energy);
    c *= .55 + .45 * smoothstep(1., .72, a);
    float ribs = smoothstep(.985, 1., a); c = mix(c, vec3(1., .62, .2) * (.2 + energy * .6), ribs);
    float crown = smoothstep(.055, .045, r); c = mix(c, vec3(2.4, 1.7, .9) * (.3 + kick), crown);
    // in the quiet bits the tent goes dark and lanterns drift up it
    vec2 lp = vec2(az / TAU * 22., el * 7. - time * .12), li = floor(lp), lf = fract(lp) - .5; lf += (vec2(hash(li), hash(li + 9.)) - .5) * .5;
    float glow = exp(-dot(lf * vec2(1.3, 1.), lf * vec2(1.3, 1.)) * 38.) * step(.45, hash(li + 3.)); vec3 night = mix(vec3(.05, .012, .09), vec3(.012, .01, .05), el) + vec3(2.4, 1., .3) * glow * (.7 + .3 * sin(time * 2. + li.x * 5.)) + c * .12;
    return mix(c, night, brk);
  }`;
export const ground = `vec3 ground(vec2 p, float r){ float az = atan(p.x, -p.y), k = floor(az / TAU * 32. + floor(beat) * .5), ringI = floor(r / 3.2 - fract(beat) * energy); float on = mod(k + ringI, 2.);
  float pulse = bump(r - 4. - fract(beat) * 20., 1.6) * (1. - fract(beat)); return mix(vec3(.05, .004, .045), vec3(.004, .05, .05), on) * (.25 + energy * .9) + mix(colA, colC, on) * pulse * energy * .22; }`;

const CREAM = '#ffe9cf', PINK = '#ff2f7e', TEAL = '#0fae98', GOLD = '#ffb520', PLUM = '#4a1f8a', INK = '#1a0b22', WARM = '#ffd08a';
const eye = (j, x, y, z, r, turn = 0, iris = TEAL) => j.add(ball(r, r, r * 0.7), CREAM, x, y, z, { ry: turn, glow: 0.25 }).add(ball(r * 0.62, r * 0.62, r * 0.42), iris, x + Math.sin(turn) * r * 0.42, y, z + Math.cos(turn) * r * 0.42, { ry: turn, glow: 0.8 }).add(ball(r * 0.34, r * 0.34, r * 0.3), INK, x + Math.sin(turn) * r * 0.66, y, z + Math.cos(turn) * r * 0.66, { ry: turn }).add(ball(r * 0.11), '#ffffff', x + Math.sin(turn) * r * 0.95 + r * 0.16, y + r * 0.2, z + Math.cos(turn) * r * 0.92, { glow: 1 });
const circle = (r, y = 0, n = 24) => Array.from({ length: n }, (_, i) => [Math.sin(i / n * TAU) * r, y, Math.cos(i / n * TAU) * r]);

function hare(material, coat, accent) {
  const root = new Joint(material);
  root.add(drum(4.2, 4.6, 1.4, 40), accent, 0, 0.7, 0).add(drum(4.25, 4.25, 0.25, 40), GOLD, 0, 1.45, 0).string(circle(4.45, 0.75, 32), 40, true);
  const body = root.joint(0, 1.6, -0.9);
  body.add(ball(2.5, 3.3, 2.3, 36), coat, 0, 3, 0, { paint: (c, v) => { if (v.z > 0.35 && Math.hypot(v.x, (v.y) * 0.8) < 1.7) c.set(CREAM); } });
  body.pair(ball(1.25, 1.1, 2.1), coat, 1.9, 0.9, 1.1).pair(ball(0.75, 0.5, 1.3), CREAM, 2, 0.4, 2.7);
  body.add(lathe([[1.5, 0], [2, 0.25], [1.75, 0.7], [1.25, 0.75]], 28), accent, 0, 5.3, 0).string(circle(1.98, 5.6, 20), 18, true);
  for (let i = 0; i < 3; i++) body.add(ball(0.22, 0.22, 0.12), GOLD, 0, 4.4 - i * 1, 2.16 + (i === 1 ? 0.2 : 0));
  const head = body.joint(0, 6.6, 0.2);
  head.add(ball(1.75, 1.65, 1.65, 32), coat, 0, 0.9, 0).pair(ball(0.75, 0.62, 0.62), CREAM, 0.48, 0.35, 1.35).add(ball(0.26, 0.2, 0.2), PINK, 0, 0.75, 1.85, { glow: 0.4 }).pair(rbox(0.3, 0.6, 0.14, 0.06), '#ffffff', 0.17, -0.25, 1.62);
  eye(head, 0.82, 1.35, 1.12, 0.46, 0.42, accent); eye(head, -0.82, 1.35, 1.12, 0.46, -0.42, accent);
  const ears = [1, -1].map(s => { const e = head.joint(s * 0.65, 2.2, -0.1); e.add(limb([[0, 0, 0], [s * 0.25, 1.8, 0], [s * 0.5, 4, -0.2]], t => 0.32 + Math.sin(t * 2.7) * 0.5 * (1 - t * 0.35), { flat: 0.42 }), coat).add(limb([[0, 0.4, 0.17], [s * 0.25, 1.9, 0.22], [s * 0.46, 3.5, 0]], t => 0.12 + Math.sin(t * 2.9) * 0.3, { flat: 0.3 }), PINK, 0, 0, 0, { glow: 0.55 }); return e; });
  const skin = root.joint(0, 4.35, 2.9);
  skin.add(drum(2.15, 1.9, 2.4, 40), accent, 0, -1.3, 0).add(drum(2.02, 2.02, 0.12, 40), CREAM, 0, 0, 0, { glowB: 1 }).add(ring(2.14, 0.13, TAU, 60), GOLD, 0, -0.02, 0, { rx: Math.PI / 2 }).add(ring(1.95, 0.13, TAU, 60), GOLD, 0, -2.45, 0, { rx: Math.PI / 2 });
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; skin.add(limb([[Math.sin(a) * 2.18, -0.1, Math.cos(a) * 2.18], [Math.sin(a + 0.26) * 1.98, -2.4, Math.cos(a + 0.26) * 1.98]], [0.05, 0.05], { sides: 5, rings: 2 }), CREAM).add(limb([[Math.sin(a) * 2.18, -0.1, Math.cos(a) * 2.18], [Math.sin(a - 0.26) * 1.98, -2.4, Math.cos(a - 0.26) * 1.98]], [0.05, 0.05], { sides: 5, rings: 2 }), CREAM); }
  const arms = [1, -1].map(s => { const a = body.joint(s * 2, 4.7, 0.5); a.add(limb([[0, 0, 0], [s * 0.55, -0.5, 1], [s * 0.05, -0.7, 2.1]], [0.62, 0.5]), coat).add(ball(0.62), CREAM, 0, -0.7, 2.3).add(limb([[0, -0.7, 2.2], [-s * 0.55, -0.55, 4.1]], [0.12, 0.09], { sides: 8, rings: 4 }), GOLD).add(ball(0.34), PINK, -s * 0.57, -0.55, 4.2, { glow: 0.9 }); return a; });
  return { root, body, head, ears, arms, skin };
}

function owl(material) {
  const root = new Joint(material);
  root.add(limb([[-7, 0, 0], [-6, 2.2, -0.4], [0, 3, 0], [6, 2.2, -0.4], [7, 0, 0]], [0.75, 0.75]), PLUM).string([[-6, 3, 0.2], [0, 3.8, 0.5], [6, 3, 0.2]], 26);
  const body = root.joint(0, 3.4, 0);
  body.add(lathe([[0, 0], [1.5, 0.2], [2.9, 2], [3.3, 4.4], [2.8, 6.6], [2, 7.6]], 36), PLUM, 0, 0, 0, { scale: [1, 1, 0.86] });
  for (let row = 0; row < 7; row++) { const n = 5 + (row < 4 ? row : 7 - row), y = 0.9 + row * 0.82, R = [2.05, 2.7, 3.05, 3.25, 3.25, 3.1, 2.85][row]; for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n - 0.5) * 2; body.add(ball(0.58, 0.72, 0.2), [PINK, GOLD, TEAL, CREAM][(row + (i % 2)) % 4], Math.sin(a) * R * 1.0, y, Math.cos(a) * R * 0.9, { ry: a, rx: -0.12, glow: 0.22 }); } }
  body.pair(limb([[0, 0.4, 0], [0, 0, 0.7], [0, -0.35, 1.1]], [0.35, 0.16]), GOLD, 1, 0, 0.9).pair(limb([[0, 0.4, 0], [0.4, 0, 0.6], [0.5, -0.35, 0.9]], [0.3, 0.14]), GOLD, 1.1, 0, 0.9);
  const head = body.joint(0, 7.6, 0);
  head.add(ball(2.7, 2.1, 2.2, 36), PLUM, 0, 1.3, 0).pair(limb([[1.1, 2.4, 0.4], [2, 3.6, 0.2], [2.5, 4.9, -0.2]], [0.8, 0.05]), PINK, 0, 0, 0);
  const eyes = [], wheels = [];
  for (const s of [1, -1]) {
    head.add(drum(1.5, 1.3, 0.4, 40), GOLD, s * 1.27, 1.45, 1.75, { rx: Math.PI / 2, rz: 0 }).add(drum(1.32, 1.32, 0.42, 40), INK, s * 1.27, 1.45, 1.82, { rx: Math.PI / 2 });
    const w = head.joint(s * 1.27, 1.45, 2.06);
    for (let k = 0; k < 3; k++) w.add(limb(Array.from({ length: 9 }, (_, i) => { const a = k / 3 * TAU + i * 0.42, r = 0.32 + i * 0.115; return [Math.cos(a) * r, Math.sin(a) * r, 0]; }), [0.06, 0.13], { sides: 6 }), [CREAM, PINK, TEAL][k], 0, 0, 0, { glow: 1.5 });
    w.add(ball(0.34, 0.34, 0.2), WARM, 0, 0, 0.05, { glowB: 1.6 });
    wheels.push([w, s]);
    const e = new THREE.Object3D(); e.position.set(0, 0, 0.3); w.hold(e); eyes.push(e);
  }
  head.add(limb([[0, 1.3, 2], [0, 0.95, 2.9], [0, 0.25, 2.95]], [0.42, 0.06]), GOLD);
  const wings = [1, -1].map(s => {
    const w = body.joint(s * 2.6, 6, -0.3);
    for (let i = 0; i < 9; i++) { const a = -0.15 + i * 0.17, len = 6.6 - Math.abs(i - 3) * 0.55; w.add(plate([[-0.42, 0], [0.42, 0], [0.55, -len * 0.7], [0, -len], [-0.55, -len * 0.7]], 0.12, 0.05), [PLUM, PINK, GOLD, TEAL][i % 4], s * Math.sin(a) * 0.6, 0, -i * 0.07, { rz: s * a, glow: 0.12 }).add(ball(0.2, 0.32, 0.1), WARM, s * Math.sin(a) * (len * 0.82 + 0.6), -Math.cos(a) * len * 0.82, -i * 0.07 + 0.12, { rz: s * a, glowB: 1.4 }); }
    w.add(ball(0.95, 0.95, 0.6), GOLD);
    return w;
  });
  return { root, body, head, wings, wheels, eyes };
}

function elephant(material) {
  const root = new Joint(material);
  root.add(drum(6.6, 7.2, 1.8, 48), PINK, 0, 0.9, 0, { paint: (c, v) => { if (Math.floor((Math.atan2(v.x, v.z) / TAU + 1) * 24) % 2) c.set(CREAM); } }).add(ring(6.65, 0.22, TAU, 80), GOLD, 0, 1.8, 0, { rx: Math.PI / 2 }).string(circle(7.05, 1.0, 40), 60, true);
  const body = root.joint(0, 1.8, -1.2);
  body.add(ball(4.6, 4.4, 4.6, 40), TEAL, 0, 5.4, -1).pair(limb([[2.4, 4.4, 1.4], [2.7, 2, 2], [2.7, 0.1, 2.2]], [1.5, 1.35]), TEAL, 0, 0, 0).pair(drum(1.42, 1.5, 0.4, 28), GOLD, 2.7, 0.3, 2.2).pair(ball(1.9, 1.4, 2), TEAL, 3, 1, -2.6);
  for (let i = -1; i <= 1; i++) body.pair(ball(0.3, 0.34, 0.2), CREAM, 2.7 + i * 0.62, 0.35, 3.62 - Math.abs(i) * 0.2);
  body.add(ball(4.75, 4.55, 4.75, 48), PINK, 0, 5.45, -1, { paint: (c, v, s) => { const f = v.y + Math.abs(Math.sin(Math.atan2(v.x, v.z) * 8)) * 0.35; if (f < 2.3) c.set(TEAL); else if (f < 2.8) { c.set(GOLD); s[0] = 0.5; } else if (Math.floor(v.y * 2.4) % 2) c.set(PLUM); }, scale: [1, 1, 1] });
  body.string(circle(4.55, 8.0, 32).map(([x, y, z]) => [x * 0.9, y + 0.3, z * 0.9 - 1]), 44, true);
  body.add(lathe([[2.4, 0], [2.6, 0.5], [2.2, 0.8], [0.4, 3.2], [0, 3.4]], 24), GOLD, 0, 9.7, -1).add(ball(0.5), WARM, 0, 13.3, -1, { glowB: 1.6 }).string(circle(2.6, 10.3, 20).map(([x, y, z]) => [x, y, z - 1]), 24, true);
  const head = body.joint(0, 7.2, 3.4);
  head.add(ball(3, 3.1, 2.7, 36), TEAL, 0, 0.5, 0).add(ball(1.5, 1.2, 1), TEAL, 0, 2.7, 0.8).add(plate([[-1.3, 0.8], [1.3, 0.8], [0, -1.7]], 0.2, 0.1), GOLD, 0, 1.8, 2.45, { rx: -0.25 }).add(ball(0.42, 0.42, 0.24), PINK, 0, 1.75, 2.75, { glowB: 1.5 });
  eye(head, 1.75, 0.85, 1.85, 0.52, 0.65, GOLD); eye(head, -1.75, 0.85, 1.85, 0.52, -0.65, GOLD);
  head.pair(limb([[1.3, -1.1, 2], [2, -2.3, 3.6], [2.1, -1.7, 5.4]], [0.42, 0.06]), CREAM, 0, 0, 0).pair(ring(0.42, 0.12), GOLD, 1.42, -1.3, 2.25, { rx: 1 });
  const ears = [1, -1].map(s => { const e = head.joint(s * 2.5, 1.3, -0.3); const o = [[0, 1.7], [1.8, 2.9], [4, 2.3], [4.9, 0], [4.1, -2.6], [2.2, -3.9], [0.5, -2.4]].map(([x, y]) => [x * s, y]); if (s < 0) o.reverse(); const c = new THREE.CatmullRomCurve3(o.map(([x, y]) => new THREE.Vector3(x, y, 0)), true).getPoints(40).map(p => [p.x, p.y]); e.add(plate(c, 0.3, 0.12), TEAL).add(plate(c.map(([x, y]) => [x * 0.78 + s * 0.45, y * 0.78]), 0.1, 0.05), PINK, 0, 0, 0.24, { glow: 0.3 }); for (const [x, y, z] of c.filter((_, i) => i % 2 === 0).map(([x, y]) => [x * 0.93 + s * 0.12, y * 0.93, 0.36])) e.bulbs.push([new THREE.Vector3(x, y, z), e.bulbs.length]); return e; });
  const trunk = head.hold(new Tendril(material, t => mix(1.15, 0.42, t ** 0.8) + (t > 0.97 ? 0.12 : 0), { rings: 44, sides: 16, color: t => (Math.floor(t * 22) % 4 === 0 ? GOLD : TEAL), surf: t => (Math.floor(t * 22) % 4 === 0 ? [0.5, 0, 1] : [0, 0, 1]) }));
  const tip = new THREE.Object3D(); head.hold(tip);
  return { root, body, head, ears, trunk, tip };
}

function horse(material, coat, accent) {
  const j = new Joint(material);
  j.add(limb([[0, 0, -1.35], [0, 0.06, -0.5], [0, 0.05, 0.6], [0, 0.35, 1.25]], t => 0.42 + Math.sin(t * Math.PI) * 0.2, { sides: 16 }), coat).add(limb([[0, 0.25, 1.05], [0, 1, 1.6], [0, 1.75, 1.8]], [0.46, 0.27], { sides: 14 }), coat)
    .add(limb([[0, 1.72, 1.62], [0, 1.62, 2.15], [0, 1.32, 2.62]], t => mix(0.34, 0.17, t)), coat).pair(limb([[0.16, 1.95, 1.65], [0.2, 2.3, 1.6]], [0.09, 0.01]), coat, 0, 0, 0).pair(ball(0.07), INK, 0.26, 1.72, 2.02);
  for (let i = 0; i < 6; i++) j.add(ball(0.12, 0.3, 0.3), accent, 0, 2 - i * 0.28, 1.42 - i * 0.12, { glow: 0.5 });
  j.add(limb([[0, 0.15, -1.5], [0, 0.35, -2.1], [0, -0.5, -2.5], [0, -0.9, -2.9]], t => 0.12 + Math.sin(t * 3) * 0.17), accent, 0, 0, 0, { glow: 0.5 });
  for (const [x, z, f] of [[0.3, 1, 1], [-0.3, 1, 1.25], [0.3, -1.05, -1], [-0.3, -1.05, -0.8]]) j.add(limb([[x, -0.15, z], [x, -0.75, z + 0.55 * f], [x, -1.3, z + 0.15 * f + 0.2]], [0.2, 0.1]), coat).add(ball(0.13, 0.12, 0.17), GOLD, x, -1.38, z + 0.15 * f + 0.22);
  j.add(ball(0.66, 0.28, 0.6), accent, 0, 0.5, -0.1).add(drum(0.055, 0.055, 26, 8), GOLD, 0, 12.6, 0, { glow: 0.35 }).string([[0.5, 0.35, 0.5], [0.62, 0.1, 0], [0.5, 0.35, -0.6]], 7).string([[-0.5, 0.35, 0.5], [-0.62, 0.1, 0], [-0.5, 0.35, -0.6]], 7);
  return j;
}

export function build({ material, bulb, place }) {
  const group = new THREE.Group(), hares = [], owls = [], dancers = [], eyes = [], horses = [], spots = [];
  for (const [deg, coat, accent] of [[-60, '#ff7a1e', TEAL], [60, '#f2e6ff', PINK], [-142, '#3f7bff', GOLD], [142, '#ff4f8e', PLUM]]) { const h = hare(material, coat, accent); h.root.done(bulb); place(group, h.root, deg, 31); hares.push(h); }
  for (const deg of [-100, 100]) { const o = owl(material); o.root.done(bulb); place(group, o.root, deg, 33); owls.push(o); eyes.push(...o.eyes); }
  const big = elephant(material); big.root.done(bulb); place(group, big.root, 0, 34);
  const ride = new THREE.Group(); group.add(ride);
  for (let i = 0; i < 10; i++) { const h = horse(material, [CREAM, PINK, TEAL, GOLD, '#8a5cff'][i % 5], [PLUM, GOLD, PINK, TEAL, CREAM][i % 5]); h.done(bulb); const a = i / 10 * TAU; h.position.set(Math.sin(a) * 19, 11, Math.cos(a) * 19); h.rotation.y = a + Math.PI / 2; h.scale.setScalar(1.15); ride.add(h); horses.push(h); }
  const jester = k => j => { j.add(ball(0.46, 0.5, 0.46), CREAM, 0, 0.5, 0); eye(j, 0.18, 0.58, 0.38, 0.12, 0.2, PINK); eye(j, -0.18, 0.58, 0.38, 0.12, -0.2, PINK); j.add(ball(0.1), PINK, 0, 0.45, 0.48, { glow: 1 }).add(limb([[-0.17, 0.3, 0.4], [0, 0.23, 0.44], [0.17, 0.3, 0.4]], [0.03, 0.03], { sides: 6 }), PINK, 0, 0, 0, { glow: 0.8 }); for (const s of [-1, 0, 1]) j.add(limb([[s * 0.15, 0.85, 0], [s * 0.45, 1.25 + (s ? 0 : 0.2), 0], [s * 0.8, s ? 1.05 : 1.7, 0]], [0.25, 0.05]), [PINK, GOLD, TEAL][(s + 1 + k) % 3]).add(ball(0.1), WARM, s * 0.82, s ? 1.02 : 1.75, 0, { glowB: 1.6 }); };
  for (let i = 0; i < 6; i++) { const d = dancer(material, { body: [PINK, TEAL, PLUM][i % 3], trim: GOLD, lamp: WARM, head: jester(i), seed: i + 2 }); d.root.done(bulb); const p = place(group, d.root, PODIUMS[i], 14.5); spots.push([p.x, p.z, 1.9]); dancers.push(d); }
  const dj = dancer(material, { body: PLUM, trim: GOLD, lamp: WARM, head: jester(1), seed: 1, podium: false }); dj.root.done(); dj.root.scale.setScalar(0.62);
  const stand = booth(material, { body: PLUM, trim: GOLD, lamp: PINK, lamp2: WARM }); stand.root.done(bulb); group.add(stand.root);
  const at = new THREE.Vector3(), way = new THREE.Vector3();
  let wing = 0.15, lift = 0, high = 11;
  return {
    group, eyes, dj: dj.root, clear: spots,
    update(s, rig, film) {
      const live = s.playing, walk = live && ['groove', 'drop', 'outro', 'build'].includes(s.section);
      for (const [i, h] of hares.entries()) {
        const fast = s.section === 'build' && s.build > 0.5 ? 4 : s.section === 'drop' ? 2 : 1, b = s.beat * fast;
        h.arms.forEach((a, k) => { const p = ((b + k) % 2 + 2) % 2 / 2; a.rotation.x = walk ? (p < 0.5 ? -0.72 * smooth(0, 0.42, p) : -0.72 * (1 - ((p - 0.5) * 2) ** 3)) + 0.12 : -0.35 + Math.sin(s.beat * 0.4 + k) * 0.1; });
        h.body.rotation.z = Math.sin(s.beat * Math.PI / 2 + i) * 0.06 * (0.3 + s.energy); h.body.position.y = 1.6 + Math.abs(Math.sin(s.beat * Math.PI)) * 0.3 * s.energy;
        h.head.rotation.set(s.kick * 0.18, Math.sin(s.beat * Math.PI / 8 + i * 2) * 0.4, Math.sin(s.beat * Math.PI / 2) * 0.12 * s.energy);
        h.ears.forEach((e, k) => { e.rotation.set(-0.15 - s.kick * 0.35, 0, (k ? 1 : -1) * (0.05 + s.kick * 0.18) + Math.sin(s.beat * Math.PI + k) * 0.07); });
        h.skin.scale.y = 1 - s.kick * 0.03;
      }
      wing += ((s.section === 'drop' ? 1.15 + s.kick * 0.3 : s.section === 'build' ? 0.15 + s.build * 0.35 + Math.sin(s.beat * Math.PI * 4) * 0.05 * s.build : 0.12) - wing) * Math.min(1, s.dt * 7);
      for (const [i, o] of owls.entries()) {
        o.wings.forEach((w, k) => { w.rotation.set(0, (k ? 1 : -1) * wing * 0.25, (k ? -1 : 1) * wing); });
        const q = Math.floor(s.beat / 4), t = smooth(0, 0.18, s.beat / 4 - q), turn = k => Math.sin(k * 2.4 + i) * 1.1; o.head.rotation.set(s.kick * 0.1, mix(turn(q - 1), turn(q), t), Math.sin(s.beat * Math.PI / 2) * 0.12 * s.energy);
        for (const [w, d] of o.wheels) w.rotation.z -= d * s.dt * (0.6 + 7 * s.energy * s.energy);
        o.body.position.y = 3.4 + s.kick * 0.22;
      }
      lift += ((s.section === 'drop' || s.build > 0.3 ? 1 : s.brk * 0.5) - lift) * Math.min(1, s.dt * 2.2);
      const sway = Math.sin(s.beat * Math.PI / 4) * 0.8;
      big.trunk.bend((t, o) => { const curl = t * t; o.set(Math.sin(t * 2.4) * sway * t * 1.6, mix(-1 - t * 5.4 + curl * 1.5, -1 - Math.sin(t * 2.2) * 1.8 + curl * 8.2, lift) + Math.sin(t * 5 - s.beat * Math.PI) * 0.22 * t, 2.2 + mix(Math.sin(t * 2.6) * 2.2, t * 5 - curl * 1.4, lift)); }, 1, 0, 0);
      big.tip.position.copy(big.trunk.spine[44]);
      big.head.rotation.set(-lift * 0.14 + s.kick * 0.06, Math.sin(s.beat * Math.PI / 8) * 0.16, 0);
      big.ears.forEach((e, k) => { e.rotation.y = (k ? 1 : -1) * (-0.25 + Math.sin(s.beat * Math.PI) * 0.28 * s.energy - s.kick * 0.2); });
      big.body.rotation.z = Math.sin(s.beat * Math.PI / 2) * 0.035 * s.energy;
      big.root.position.y += ((film ? -19 : 0) - big.root.position.y) * Math.min(1, s.dt * 0.9);
      if (s.hit && s.section === 'drop' && s.n % 8 === 0 && !film) { big.tip.getWorldPosition(at); for (let k = 0; k < 3; k++) rig.sparks.fountain(18 + k, at, s.time, s.time + 1.7, 13, (k - 1) * 3, 4); }
      ride.rotation.y += s.dt * (0.05 + 0.17 * s.energy) * (live ? 1 : 0.3); high += ((film ? 27 : 11) - high) * Math.min(1, s.dt * 0.8);
      horses.forEach((h, i) => { h.position.y = high + Math.sin(s.beat * Math.PI / 2 + i * Math.PI) * (0.5 + 1.3 * s.energy); h.rotation.x = Math.cos(s.beat * Math.PI / 2 + i * Math.PI) * -0.16; });
      for (const d of dancers) d.update(s);
      dj.update(s); stand.update(s, s.dt);
    },
  };
}
