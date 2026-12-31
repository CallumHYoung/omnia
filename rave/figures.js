// Machines that turn up in more than one room: the podium dancers, the giant stone faces and the DJ booth.
import * as THREE from '../lobby/vendor/three.js';
import { Joint, rbox, ball, drum, lathe, ring, limb, mix, smooth, clamp, TAU } from './parts.js';

const MOVES = [ // body turn, body lean, then shoulder swing, shoulder lift and elbow for each arm, head turn
  [0.3, 0.1, -2.7, 0.3, 0.3, -0.4, 0.5, 1.6, 0.4], [-0.3, -0.1, -0.4, 0.5, 1.6, -2.7, 0.3, 0.3, -0.4],
  [0, 0, -1.5, 0.9, 1.5, -1.5, 0.9, 1.5, 0], [0.5, 0, -1.5, 0.1, 0.1, -2.4, 0.9, 1.2, -0.6],
  [-0.5, 0, -2.4, 0.9, 1.2, -1.5, 0.1, 0.1, 0.6], [0, 0.16, -2.9, 0.5, 0, -2.9, 0.5, 0, 0], [0, -0.16, -0.2, 1.4, 0.2, -0.2, 1.4, 0.2, 0],
];
/** A robot about 3.4 metres tall that pops from pose to pose on the beat. `head(joint)` gives it a face. */
export function dancer(material, { body, trim, lamp, head, seed = 0, podium = true }) {
  const root = new Joint(material);
  if (podium) root.add(drum(1.05, 1.25, 1.5, 8), body, 0, 0.75, 0, { gloss: 0.7, flat: true }).add(ring(1.08, 0.05), lamp, 0, 1.5, 0, { rx: Math.PI / 2, glowB: 1 })
    .add(ring(1.24, 0.04), lamp, 0, 0.12, 0, { rx: Math.PI / 2, glow: 0.7 });
  const hips = root.joint(0, (podium ? 1.5 : 0) + 1.62, 0);
  hips.add(rbox(0.72, 0.36, 0.44, 0.14), body, 0, 0, 0).add(ball(0.2), trim, 0, 0.24, 0);
  const chest = hips.joint(0, 0.3, 0);
  chest.add(rbox(1.08, 0.82, 0.62, 0.22), body, 0, 0.55, 0).add(rbox(0.5, 0.2, 0.1, 0.05), trim, 0, 0.32, 0.28).add(ball(0.17, 0.17, 0.08), lamp, 0, 0.66, 0.31, { glow: 1 }).add(ring(0.21, 0.035), trim, 0, 0.66, 0.31)
    .add(rbox(0.3, 0.6, 0.2, 0.08), trim, 0, 0.55, -0.32).pair(ball(0.25), trim, 0.62, 0.8, 0);
  const neck = chest.joint(0, 1.04, 0);
  neck.add(drum(0.12, 0.14, 0.2), trim, 0, 0.02, 0);
  head(neck);
  const arms = [1, -1].map(s => {
    const shoulder = chest.joint(s * 0.7, 0.8, 0);
    shoulder.add(limb([[0, 0, 0], [0, -0.4, 0], [0, -0.74, 0]], [0.15, 0.12]), body).add(ball(0.16), trim, 0, -0.76, 0);
    const elbow = shoulder.joint(0, -0.76, 0);
    elbow.add(limb([[0, 0, 0], [0, -0.35, 0], [0, -0.68, 0]], [0.12, 0.15]), body).add(ring(0.155, 0.03), lamp, 0, -0.5, 0, { rx: Math.PI / 2, glow: 1 }).add(rbox(0.24, 0.26, 0.16, 0.07), trim, 0, -0.82, 0);
    return [shoulder, elbow];
  });
  const legs = [1, -1].map(s => {
    const hip = hips.joint(s * 0.24, -0.1, 0);
    hip.add(limb([[0, 0, 0], [0, -0.4, 0], [0, -0.72, 0]], [0.18, 0.13]), body).add(ball(0.16), trim, 0, -0.74, 0);
    const knee = hip.joint(0, -0.74, 0);
    knee.add(limb([[0, 0, 0], [0, -0.4, 0], [0, -0.66, 0]], [0.13, 0.16]), body).add(rbox(0.28, 0.16, 0.5, 0.07), trim, 0, -0.7, 0.08);
    return [hip, knee];
  });
  return {
    root,
    update(s) {
      const slow = s.brk > 0.5 ? 0.25 : 1, b = s.beat * slow + seed * 0.02, n = Math.floor(b), f = b - n;
      const pick = k => MOVES[(((k * 5 + seed * 3 + (k >> 3) * 2) % MOVES.length) + MOVES.length) % MOVES.length];
      const t = 1 + Math.exp(-f * 9) * -Math.cos(f * 14), was = pick(n - 1), now = pick(n), v = i => mix(was[i], now[i], t);
      const bob = Math.abs(Math.sin(Math.PI * b)) * (0.05 + 0.14 * s.energy);
      hips.position.y = (podium ? 1.5 : 0) + 1.6 - bob; hips.rotation.y = v(0) * 0.5;
      chest.rotation.set(0.05 + s.kick * 0.1, v(0) * 0.6, v(1)); neck.rotation.set(s.kick * 0.25, v(8), 0);
      arms.forEach(([a, e], i) => { a.rotation.set(v(2 + i * 3), 0, (i ? -1 : 1) * v(3 + i * 3)); e.rotation.x = -v(4 + i * 3); });
      const bend = Math.acos(clamp(1 - bob / 1.46, -1, 1));
      legs.forEach(([a, k], i) => { a.rotation.set(-bend, 0, (i ? -1 : 1) * 0.1); k.rotation.x = bend * 2; });
    },
  };
}

const g = (x, w) => Math.exp(-(x * x) / (w * w));
/** A colossal head, `size` metres from middle to crown, with a jaw that drops. */
export function stoneFace(material, { size = 6, stone, lamp, gloss = 0, crown, moss, faceted = false }) {
  const root = new Joint(material), CUT = -0.41;
  const carve = lower => {
    const s = new THREE.SphereGeometry(1, 128, 96), p = s.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (lower ? y > CUT : y < CUT) { const k = lower ? 0.96 : 0.99; y = CUT; x *= k; z *= k; }
      const front = smooth(0.05, 0.45, z), ax = Math.abs(x);
      let out = 0.13 * g(y - 0.36, 0.075) * g(ax - 0.22, 0.34) - 0.3 * g(ax - 0.35, 0.17) * g(y - 0.17, 0.12)
        + 0.36 * g(x, 0.105 + 0.05 * smooth(0.2, -0.1, y)) * smooth(0.42, -0.06, y) * smooth(-0.2, -0.1, y)
        + 0.1 * g(ax - 0.47, 0.17) * g(y + 0.08, 0.15) + 0.1 * g(x, 0.27) * (g(y + 0.35, 0.05) + g(y + 0.5, 0.055))
        + 0.17 * g(x, 0.24) * g(y + 0.76, 0.15) - 0.06 * g(ax - 0.42, 0.13) * g(y + 0.42, 0.2) + 0.05 * g(y - 0.62, 0.05) * g(x, 0.6);
      if (lower && y >= CUT) out = 0.08 * g(x, 0.27);
      const slim = 1 - 0.27 * smooth(-0.1, -1, y);
      p.setXYZ(i, x * 0.74 * slim * size, y * size, (z * 0.8 + out * front) * size);
    }
    s.computeVertexNormals();
    return s;
  };
  const grain = (c, v) => { const n = Math.sin(v.x * 2.3 + v.y * 1.1) * Math.sin(v.y * 3.7 - v.z) * 0.12; const y = v.y / size, x = Math.abs(v.x) / size; c.multiplyScalar((0.9 + n) * (1 - 0.75 * g(x - 0.26, 0.13) * g(y - 0.17, 0.11) * (v.z > 0 ? 1 : 0)) * (1 - 0.6 * g(y + 0.43, 0.022) * g(x, 0.3))); if (moss && v.y > size * (0.3 + n * 2)) c.lerp(moss, 0.55); };
  root.add(carve(false), stone, 0, 0, 0, { gloss, flat: faceted, paint: grain });
  root.pair(ball(size * 0.115, size * 0.05, size * 0.05), lamp, size * 0.258, size * 0.165, size * 0.55, { glow: 1.4 });
  root.add(ball(size * 0.42, size * 0.2, size * 0.45), lamp, 0, CUT * size, size * 0.12, { glowB: 0.8 });
  root.pair(rbox(size * 0.1, size * 0.36, size * 0.2), stone, size * 0.76, size * 0.02, 0, { gloss });
  crown?.(root, size);
  const jaw = root.joint(0, -0.28 * size, -0.12 * size);
  jaw.add(carve(true), stone, 0, 0.28 * size, 0.12 * size, { gloss, flat: faceted, paint: grain });
  const mouth = new THREE.Object3D(); mouth.position.set(0, CUT * size, size * 0.8); root.hold(mouth);
  const eyes = [1, -1].map(s => { const e = new THREE.Object3D(); e.position.set(s * size * 0.258, size * 0.165, size * 0.62); root.hold(e); return e; });
  return { root, jaw, mouth, eyes, open(k) { jaw.rotation.x = k * 0.42; } };
}

/** The DJ's round platform in the middle of the floor, with decks on every side. */
export function booth(material, { body, trim, lamp, lamp2 }) {
  const root = new Joint(material);
  root.add(lathe([[0, 1.3], [2.7, 1.3], [2.95, 1.2], [3.1, 0.9], [2.85, 0.4], [3.3, 0.1], [3.4, 0]], 48), body, 0, 0, 0, { gloss: 0.8 });
  for (const [r, y, w, set] of [[3.12, 0.92, 0.05, 'glow'], [2.9, 0.42, 0.04, 'glowB'], [3.36, 0.07, 0.05, 'glow']]) root.add(ring(r, w, TAU, 72), set === 'glow' ? lamp : lamp2, 0, y, 0, { rx: Math.PI / 2, [set]: 1.2 });
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; root.add(rbox(0.16, 0.42, 0.06, 0.03), i % 2 ? lamp : lamp2, Math.sin(a) * 2.97, 0.66, Math.cos(a) * 2.97, { ry: a, rx: 0.42, [i % 2 ? 'glow' : 'glowB']: 0.8 }); }
  const platters = [];
  // The desk is a horseshoe, open at the back of whoever is playing.
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.42 + Math.PI, x = Math.sin(a) * 1.75, z = Math.cos(a) * 1.75;
    root.add(rbox(0.86, 0.14, 0.72, 0.05), body, x, 2.3, z, { ry: a }).add(rbox(0.72, 0.9, 0.1, 0.04), body, x * 1.12, 1.8, z * 1.12, { ry: a, gloss: 0.6 }).add(rbox(0.5, 0.05, 0.04, 0.02), lamp, x * 1.155, 1.9, z * 1.155, { ry: a, glow: 1.4 });
    if (i % 2) { const p = root.joint(x, 2.39, z); p.add(drum(0.27, 0.28, 0.05, 32), trim).add(rbox(0.05, 0.02, 0.2, 0.01), lamp, 0, 0.035, 0.13, { glow: 1.5 }); platters.push(p); }
    else for (let k = 0; k < 6; k++) root.add(rbox(0.045, 0.03, 0.12, 0.012), k % 2 ? lamp2 : lamp, x + Math.cos(a) * (k - 2.5) * 0.11, 2.385, z - Math.sin(a) * (k - 2.5) * 0.11, { ry: a, glowB: 1.2 });
  }
  return { root, update(s, dt) { for (const p of platters) p.rotation.y -= dt * (s.playing ? 3.5 : 0); } };
}
export const PODIUMS = [-24, 24, -106, 106, -160, 160]; // where the dancers stand, in degrees round from the front
export const FLOOR = 1.3; // how high the booth stands
