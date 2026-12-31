// The Foundry. Iron giants beat time with real hammers under a stone ceiling that cracks, then opens, on the drop.
import * as THREE from '../../lobby/vendor/three.js';
import { Joint, rbox, ball, drum, lathe, ring, limb, plate, smooth, clamp, mix, TAU } from '../parts.js';
import { PODIUMS, dancer, stoneFace, booth } from '../figures.js';

export const colors = { a: '#ff4a12', b: '#ffae35', c: '#ffe9c4', laser: ['#ff2408', '#ff7a1a'], spots: ['#ff8a3a', '#ffd9a0', '#6fa8d8'], fire: ['#fff3c4', '#ff8a1e', '#e02a04'], confetti: ['#ffb43a', '#ff5a1f', '#fff0d8', '#8a2a10'], bulbs: ['#ffb45a', '#ff5a1f'], sky: '#5c4438', ground: '#2a1510' };
export const skinOf = { rim: '#ff7a3a', rough: 0.62, metal: 0.92, gloss: 0.34 };
export const lamps = [['#ff7a2a', 9, 0, -6, 0, 12, 12], ['#ffd2a0', 5, 0, 9, -4, 5, 2], ['#7fb0e0', 3, -9, 4, 3, 2, 7], ['#ff5a1f', 6, 9, 2, -2, 2, 6]];

export const sky = `
  vec3 cells(vec3 p){ vec3 i = floor(p), f = fract(p); float a = 9., b = 9., id = 0.;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 g = vec3(x, y, z), q = i + g;
      vec3 o = vec3(hash3(q), hash3(q + 31.7), hash3(q + 71.3)); float d = length(g + o - f); if (d < a) { b = a; a = d; id = o.x; } else if (d < b) b = d; }
    return vec3(a, b - a, id); }
  vec3 molten(float h){ return mix(mix(vec3(.25, .012, .0), vec3(1.5, .24, .02), smoothstep(0., .5, h)), vec3(2.6, 1.5, .6), smoothstep(.5, 1.1, h)); }
  float gear(float az, float r, float at, float wide, float teeth, float turn){
    float t = az / TAU * teeth + turn; float tooth = smoothstep(.2, .28, abs(fract(t) - .5)); float inner = at - wide, outer = at + wide * (.55 + .45 * tooth);
    float body = smoothstep(inner - .004, inner, r) * smoothstep(outer + .004, outer, r);
    float hole = smoothstep(.36, .32, length(vec2((fract(t * .25) - .5) * 4. / teeth * TAU * r, r - at + wide * .25) / wide)); return body * (1. - hole); }
  vec3 sky(vec3 d){
    float el = asin(clamp(d.y, -1., 1.)) / 1.5708, az = atan(d.x, -d.z), r = 1. - el;
    vec3 v = cells(d * vec3(5., 6.5, 5.) + vec3(0., 0., 0.)), fine = cells(d * 17.);
    float open = .16 + .05 * low + .3 * build * build + .56 * drop;                 // how far the roof has slid back
    float crack = smoothstep(.1, .0, v.y) + .35 * smoothstep(.06, 0., fine.y) * energy;
    float wave = bump(el - fract(beat) * 1.25 + .1, .11) * (1. - fract(beat)) * energy;
    float heat = crack * (.1 + .3 * energy + .75 * build + 2.6 * wave) * (.6 + .4 * noise(vec2(az * 6., el * 9. - time * .4)));
    vec3 stone = vec3(.030, .024, .024) * (.5 + v.z) * (.55 + .7 * fbm(d.xz * 9. + d.y * 14.)) * (1. - .5 * crack);
    stone += vec3(.09, .03, .01) * (1. - smoothstep(0., .5, el)) * (.6 + kick * energy);
    vec3 c = stone + molten(heat) * smoothstep(.02, .3, heat);
    // through the roof: a furnace, with the works turning in front of it
    vec2 p = vec2(sin(az), -cos(az)) * r; float ragged = open + (v.z - .5) * .09;
    float in1 = smoothstep(ragged, ragged - .012, r);
    if (in1 > 0.) {
      float rise = log(r + .04) * 1.6; vec2 q = vec2(az * 3. / TAU * 2., rise + time * (.25 + .75 * drop));
      float turnA = az + time * .15; vec2 w = vec2(sin(turnA), cos(turnA)) * 2.2;
      float f = fbm(w * 1.3 + vec2(rise * 2.6 + time * (.5 + 1.3 * drop), -time * .2)), f2 = fbm(w * 3.1 + vec2(rise * 5. + time * (1. + 2. * drop), f * 3.));
      float fire = pow(f * .62 + f2 * .5, 2.) * (1.1 + 1.5 * drop + .7 * kick * energy) + .4 * bump(r, .12);
      vec3 inside = molten(fire * .95 - .16) * (.14 + .16 * energy + .16 * brk + .12 * kick * energy);
      float tick = floor(beat) + smoothstep(0., .22, fract(beat)), g1 = gear(az, r, .15, .035, 16., tick), g2 = gear(az, r, .29, .055, 24., -tick), g3 = gear(az, r, .5, .075, 32., tick * .5), g4 = gear(az, r, .72, .06, 48., -tick * .5);
      float g = max(max(g1, g2), max(g3, g4)); inside = mix(inside, vec3(.02, .012, .01) + molten(.32 + .5 * fire) * .07, g);
      c = mix(c, inside, in1);
    }
    c += molten(.7) * bump(r - ragged, .012) * (.5 + energy);
    return c * (1. - .55 * brk) + vec3(.02, .035, .06) * brk * (1. - el);
  }`;
export const ground = `vec3 ground(vec2 p, float r){ float ringA = bump(r - 4. - fract(beat) * 22., .5) * (1. - fract(beat)) * energy; vec2 q = abs(fract(p / 2.6) - .5); float gap = smoothstep(.47, .5, max(q.x, q.y));
  float vein = gap * (.12 + .5 * energy * noise(p * .4 + time * .2) + 2.2 * ringA); return vec3(1.5, .3, .03) * vein * smoothstep(40., 20., r) + vec3(.01, .008, .008); }`;

const IRON = '#4a4442', DARK = '#262322', BRASS = '#b27a3c', HOT = '#ff6a1c', WHITE = '#ffc070';

function giant(material) {
  const root = new Joint(material);
  root.add(lathe([[4.4, 0], [4.2, 1.2], [3.2, 2.2], [2.9, 3.4]], 20), DARK, 0, 0, -1, { flat: true });
  for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; root.add(rbox(0.9, 1.3, 0.35), IRON, Math.sin(a) * 4.15, 0.8, Math.cos(a) * 4.15 - 1, { ry: a, rx: -0.15 }); }
  const waist = root.joint(0, 3.2, -1);
  for (let i = 0; i < 4; i++) waist.add(rbox(5 + i * 0.5, 0.62, 3.8 + i * 0.12, 0.25), i % 2 ? DARK : IRON, 0, 0.4 + i * 0.8, 0).add(rbox(4.3 + i * 0.5, 0.2, 3.5 + i * 0.12, 0.08), HOT, 0, 0.8 + i * 0.8, 0.05, { glow: 1 });
  const chest = waist.joint(0, 3.4, 0);
  chest.add(rbox(8, 4.6, 4.4, 1.1), DARK, 0, 2.4, 0);
  chest.pair(rbox(3.6, 3, 1.3, 0.6), IRON, 1.95, 2.9, 1.75, { rz: 0.09, ry: 0.16 });
  chest.add(drum(1.05, 1.05, 0.7, 28), BRASS, 0, 1.6, 2.25, { rx: Math.PI / 2 }).add(ball(0.8, 0.8, 0.35), HOT, 0, 1.6, 2.6, { glowB: 1.3 }).add(ring(0.95, 0.14), BRASS, 0, 1.6, 2.62);
  for (let i = 0; i < 6; i++) chest.add(rbox(0.09, 1.7, 0.12, 0.03), DARK, -0.55 + i * 0.22, 1.6, 2.95);
  chest.pair(limb([[2.2, 4.8, -1.6], [2.5, 6.6, -2.3], [2.4, 8.2, -2.5]], [0.65, 0.5]), DARK, 0, 0, 0).pair(ring(0.52, 0.1), HOT, 2.4, 8.2, -2.5, { rx: Math.PI / 2, glow: 1.2 }); // chimneys
  for (let i = 0; i < 5; i++) chest.pair(ball(0.17), BRASS, 0.75 + i * 0.62, 4.32 - i * 0.05, 2.0);
  const head = chest.joint(0, 5, 0.5);
  head.add(drum(1.1, 1.5, 1, 16), DARK, 0, 0.1, -0.2);
  head.add(lathe([[0, 3.7], [0.9, 3.55], [1.55, 2.9], [1.75, 1.9], [1.7, 0.9], [1.45, 0.3], [0, 0.2]], 20), IRON, 0, 0.2, 0, { scale: [1, 1, 1.12], flat: true });
  head.add(plate([[-1.65, 0.42], [-0.35, 0.1], [0, -0.75], [0.35, 0.1], [1.65, 0.42], [1.5, 1], [0, 0.7], [-1.5, 1]], 0.5, 0.1), BRASS, 0, 1.75, 1.75); // brow
  head.pair(rbox(1.05, 0.26, 0.3, 0.1), WHITE, 0.72, 1.72, 1.66, { rz: 0.16, glow: 1.6 });
  for (let i = -3; i <= 3; i++) head.add(rbox(0.2, 1.05 - Math.abs(i) * 0.1, 0.4, 0.08), DARK, i * 0.32, 0.72, 1.62 - Math.abs(i) * 0.07);
  head.add(rbox(2, 0.75, 0.3, 0.1), HOT, 0, 0.72, 1.35, { glow: 0.8 });
  head.add(plate([[-0.4, 0], [2.4, 0.2], [2.1, 1.7], [0.6, 2.6], [-1.2, 1.9]], 0.28, 0.08), BRASS, 0, 3, 0.5, { ry: Math.PI / 2 });
  const arm = s => {
    const shoulder = chest.joint(s * 5, 3.7, 0);
    shoulder.add(ball(2, 1.9, 2), IRON).add(ring(1.75, 0.2), BRASS, s * 0.35, 0, 0, { ry: Math.PI / 2 });
    for (let i = 0; i < 3; i++) shoulder.add(plate([[-1.6 + i * 0.25, 0], [1.6 - i * 0.25, 0], [1.2 - i * 0.2, 0.9], [-1.2 + i * 0.2, 0.9]], 0.3), DARK, s * (0.9 + i * 0.42), 1.2 - i * 0.55, 0, { ry: Math.PI / 2, rz: -s * 0.4 });
    shoulder.add(limb([[0, -1, 0], [0, -3, 0], [0, -4.6, 0]], [1.05, 0.85]), DARK).add(rbox(1.9, 2, 1.9, 0.4), IRON, 0, -2.8, 0).add(ball(1.05), BRASS, 0, -4.8, 0);
    const elbow = shoulder.joint(0, -4.8, 0);
    elbow.add(limb([[0, 0, 0], [0, -2, 0], [0, -4, 0]], t => 0.85 + Math.sin(t * 3) * 0.4), IRON).add(rbox(0.3, 2.4, 0.3, 0.1), HOT, 0, -2, 1.16, { glow: 1 }).add(ring(1.02, 0.2), BRASS, 0, -3.7, 0, { rx: Math.PI / 2 }).add(rbox(1.7, 1.5, 1.5, 0.45), DARK, 0, -4.8, 0);
    for (let i = 0; i < 4; i++) elbow.add(rbox(0.36, 0.95, 0.7, 0.15), IRON, -0.62 + i * 0.41, -5.1, 0.65);
    return [shoulder, elbow];
  };
  const [right, left] = [arm(-1), arm(1)];
  const hammer = right[1].joint(0, -4.9, 0.3);
  hammer.add(drum(0.24, 0.3, 7.6, 12), DARK, 0, 0, 2.6, { rx: Math.PI / 2 }).add(rbox(2.2, 4, 2.3, 0.35), IRON, 0, 0, 6.6).pair(ring(0.2, 0.05), BRASS, 0, 0, 0)
    .add(rbox(2.35, 0.5, 2.45, 0.12), HOT, 0, -1.35, 6.6, { glow: 1.1 }).add(rbox(2.35, 0.5, 2.45, 0.12), HOT, 0, 1.35, 6.6, { glow: 1.1 });
  const pose = down => { // 0 raised, 1 struck
    right[0].rotation.set(mix(-2.75, -0.95, down), 0, 0.12); right[1].rotation.x = mix(-1.0, -0.5, down); hammer.rotation.x = mix(0.5, 1.42, down);
    waist.rotation.set(mix(-0.08, 0.17, down), mix(-0.16, 0.08, down), 0);
  };
  left[0].rotation.set(-0.55, 0, 0.22); left[1].rotation.x = -0.75;
  pose(1); root.updateMatrixWorld(true);
  const strike = new THREE.Vector3(0, -2, 6.6).applyMatrix4(hammer.matrixWorld);
  const top = strike.y;
  root.add(lathe([[2.4, 0], [2.2, top * 0.25], [1.3, top * 0.45], [1.35, top * 0.6], [2, top * 0.72]], 8), DARK, strike.x, 0, strike.z, { flat: true }).add(rbox(4.6, top * 0.28, 2.8, 0.3), IRON, strike.x, top * 0.86, strike.z).add(rbox(1.7, 0.12, 1.2, 0.05), WHITE, strike.x, top + 0.02, strike.z, { glowB: 1.6 });
  const eyes = [1, -1].map(s => { const e = new THREE.Object3D(); e.position.set(s * 0.72, 1.9, 2.1); head.hold(e); return e; });
  const anvil = new THREE.Object3D(); anvil.position.set(strike.x, top + 0.2, strike.z); root.hold(anvil);
  return { root, eyes, anvil, head, chest, pose, left };
}

export function build({ material, bulb, place }) {
  const group = new THREE.Group(), giants = [], faces = [], dancers = [], eyes = [];
  for (const [i, deg] of [-62, 62, -120, 120].entries()) { const t = giant(material); t.root.done(bulb); place(group, t.root, deg, 33); t.lag = i % 2; giants.push(t); eyes.push(...t.eyes); }
  const crown = (root, s) => { for (let i = 0; i < 11; i++) { const a = (i / 10 - 0.5) * 2.7; root.add(plate([[-0.11, 0], [0.11, 0], [0, 0.55 - Math.abs(a) * 0.1]], 0.1, 0.02), BRASS, Math.sin(a) * s * 0.7, s * 0.5, Math.cos(a) * s * 0.66, { ry: a, rx: -0.2, scale: s * 1.25 }); } root.add(ring(s * 0.74, s * 0.05, TAU, 60), BRASS, 0, s * 0.52, 0, { rx: Math.PI / 2 }); };
  for (const [deg, size, y, front] of [[0, 9, 8.2, true], [-91, 6.4, 5.8], [91, 6.4, 5.8], [-152, 5, 4.6], [152, 5, 4.6]]) {
    const f = stoneFace(material, { size, stone: front ? '#6a5140' : '#54504e', lamp: front ? WHITE : HOT, gloss: front ? 0.3 : 0, crown }); f.root.done(bulb);
    place(group, f.root, deg, front ? 38 : 34, y); f.front = front; f.home = y; f.size = size; faces.push(f); eyes.push(...f.eyes);
  }
  const skull = j => j.add(rbox(0.66, 0.6, 0.66, 0.2), IRON, 0, 0.42, 0).add(rbox(0.5, 0.12, 0.1, 0.04), WHITE, 0, 0.46, 0.33, { glow: 1.6 }).add(rbox(0.44, 0.2, 0.5, 0.06), DARK, 0, 0.12, 0.08).add(plate([[-0.3, 0], [0.3, 0], [0.1, 0.4], [-0.2, 0.3]], 0.08, 0.02), BRASS, 0, 0.7, 0, { ry: Math.PI / 2 });
  const spots = [];
  for (let i = 0; i < 6; i++) { const deg = PODIUMS[i], d = dancer(material, { body: IRON, trim: BRASS, lamp: HOT, head: skull, seed: i }); d.root.done(bulb); const p = place(group, d.root, deg, 14.5); spots.push([p.x, p.z, 1.9]); dancers.push(d); }
  const dj = dancer(material, { body: '#6a5a50', trim: BRASS, lamp: WHITE, head: skull, seed: 2, podium: false }); dj.root.done(); dj.root.scale.setScalar(0.62); dj.root.rotation.y = 0;
  const stand = booth(material, { body: DARK, trim: IRON, lamp: HOT, lamp2: WHITE }); stand.root.done(bulb); group.add(stand.root);
  const at = new THREE.Vector3(), way = new THREE.Vector3();
  let struck = -1;
  return {
    group, eyes, dj: dj.root, clear: spots,
    update(s, rig, film) {
      const pace = s.section === 'break' ? 4 : 2, live = s.playing && s.section !== 'intro';
      for (const [i, g] of giants.entries()) {
        const p = ((s.beat - g.lag * (pace / 2)) % pace + pace) % pace / pace; // 0 is the strike
        const down = !live ? 0.75 : p < 0.13 ? 1 - Math.sin(p / 0.13 * Math.PI) * 0.05 : p < 0.62 ? 1 - smooth(0.13, 0.62, p) : p < 0.86 ? -0.06 * smooth(0.62, 0.86, p) : ((p - 0.86) / 0.14) ** 2.4;
        g.pose(down);
        g.head.rotation.set(0.12 + down * 0.16, Math.sin(s.beat * Math.PI / 8 + i) * 0.35, 0);
        g.left[0].rotation.x = -0.5 - s.drop * (0.9 + 0.5 * Math.sin(s.beat * Math.PI / 2 + i)); g.left[1].rotation.x = -0.75 - s.drop * 0.5;
      }
      if (s.hit && live && struck !== s.n) {
        struck = s.n;
        giants.forEach((g, i) => { if (((s.n - g.lag * (pace / 2)) % pace + pace) % pace === 0) { g.anvil.getWorldPosition(at); rig.sparks.fountain(18 + i, at, s.time, s.time + 0.16, 8 + 5 * s.energy); } });
      }
      for (const [i, f] of faces.entries()) {
        const sing = s.section === 'drop' ? 0.25 + 0.75 * s.kick : s.section === 'break' ? 0.5 + 0.5 * Math.sin(s.beat * Math.PI / 4) : s.build * 0.9 + s.mid * 0.25;
        f.open(clamp(sing));
        f.root.position.y += ((film && f.front ? -14 : f.home) - f.root.position.y) * Math.min(1, s.dt * 0.9);
        if (s.hit && s.section === 'drop' && s.n % 8 === (i % 2) * 4 && !(film && f.front)) { f.mouth.getWorldPosition(at); way.set(-at.x, 3, -at.z).normalize(); rig.breathe(i, at, way, 0.85, f.size * 1.7, f.size * 0.42); }
      }
      for (const d of dancers) d.update(s);
      dj.update(s); stand.update(s, s.dt);
    },
  };
}
