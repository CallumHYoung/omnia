// The building: stepped arches round the screen, a shell ceiling, timbered walls, the foyer behind the seats, and the
// seats themselves. Nothing here may cross the opening in front of the screen: |x| under 8.3 and height 1 to 10.05.
import * as THREE from '../lobby/vendor/three.js';
import { Batch, sheet, soften, bead, bakedMaterial } from './batch.js';
import { print } from './print.js';

export const ROWS = 6, DEPTH = 2, RISE = 0.45, FIRST = -4, SEAT_GAP = 1.15;
export const HALF_WIDTH = 10, BACK = 13, STAGE_EDGE = -10.5;
export const FOYER = ROWS * RISE; // floor height behind the seats
const CORNICE = 9.2, FRONT = -10.7;

/** Height of the floor at a depth in the room. */
export const floorAt = z => Math.min(ROWS, Math.max(0, Math.floor((z - FIRST) / DEPTH))) * RISE;

const TIMBER = '#5b3524', TIMBER_DARK = '#38201a', TIMBER_PALE = '#8a5836', BRASS = '#cba556', GILT = '#bb9550';
const TEAL = '#1b5a66', TEAL_DARK = '#103a44', PLASTER = '#7a5a42', CEILING = '#8f6c49', OXBLOOD = '#5a1f24', CREAM = '#e8d6b0';
const COVE = '#ffb365', LAMP = '#ffcd92', GLASS = '#ffdcae';

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** An arch as a line of points: straight legs up to `spring`, then a flattened curve up to `crown`. */
function arch(half, crown, spring, base, n, legs, curve) {
  const points = [];
  for (let i = 0; i < legs; i++) points.push([-half, base + (spring - base) * i / legs]);
  for (let i = 0; i <= curve; i++) {
    const a = Math.PI * (1 - i / curve), c = Math.cos(a), s = Math.sin(a);
    points.push([half * Math.sign(c) * Math.abs(c) ** (2 / n), spring + (crown - spring) * Math.abs(s) ** (2 / n)]);
  }
  for (let i = legs - 1; i >= 0; i--) points.push([half, base + (spring - base) * i / legs]);
  return points;
}
const pick = (points, u) => points[Math.round(u * (points.length - 1))];

/** Lamps whose light is worked out ahead. The sconces are shared with the wall builder. */
const SCONCES = [-5, 0, 5].flatMap(z => [-1, 1].map(side => ({ side, z, y: floorAt(z) + 3.5 + (z === 0 ? 0.2 : 0) })));
const inside = x => Math.abs(x) < HALF_WIDTH + 0.02;

export function buildRoom(scene, { carpet: carpetMap, prints: printMap, board: boardMap }) {
  const room = new Batch(), carpet = new Batch(), prints = new Batch();
  const middle = [0, 4, 0];

  // ---- floor ----
  const floorPiece = (x0, x1, z0, z1, y) => {
    const g = sheet((u, v) => [x0 + (x1 - x0) * u, y, z0 + (z1 - z0) * v], Math.ceil((x1 - x0) * 1.6), Math.ceil((z1 - z0) * 1.6), [0, 50, 0]);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 2.3, p.getZ(i) / 2.3);
    carpet.add(g, '#ffffff');
  };
  floorPiece(-HALF_WIDTH, HALF_WIDTH, STAGE_EDGE, FIRST + DEPTH, 0);
  for (let r = 1; r <= ROWS; r++) {
    const z0 = FIRST + r * DEPTH, z1 = r === ROWS ? BACK : z0 + DEPTH;
    floorPiece(-HALF_WIDTH, HALF_WIDTH, z0, z1, r * RISE);
    room.box(HALF_WIDTH * 2, RISE, 0.04, 0, r * RISE - RISE / 2 - 0.01, z0 + 0.02, TIMBER_DARK, { cut: [20, 1, 1] });
    // a half step in each aisle, with a small light along its edge
    for (const side of [-1, 1]) {
      room.box(2.5, RISE / 2, 0.5, side * 8.45, (r - 1) * RISE + RISE / 4, z0 - 0.25, OXBLOOD);
      room.box(2.5, 0.03, 0.05, side * 8.45, r * RISE + 0.012, z0 + 0.03, BRASS, { glow: { color: '#ffc04a', power: 0.75, stay: 0.85 } });
      room.box(2.5, 0.02, 0.04, side * 8.45, (r - 0.5) * RISE + 0.01, z0 - 0.48, BRASS, { glow: { color: '#ffc04a', power: 0.35, stay: 0.7 } });
    }
  }

  // ---- stage ----
  const boards = ['#6a4028', '#5c3622', '#734830', '#613a25'];
  for (let i = 0; i < 9; i++) room.box(HALF_WIDTH * 2, 0.05, 0.4, 0, 0.675, STAGE_EDGE - 0.2 - i * 0.4, boards[i % 4], { cut: [16, 1, 1] });
  room.add(sheet((u, v) => [-10 + 20 * u, 0.68 * v, STAGE_EDGE + 0.03 + Math.abs(Math.sin(u * Math.PI * 40)) * 0.05], 240, 1, [0, 1, 20]), TIMBER);
  room.box(HALF_WIDTH * 2, 0.07, 0.16, 0, 0.69, STAGE_EDGE + 0.05, BRASS, { cut: [30, 1, 1] });
  room.box(HALF_WIDTH * 2, 0.09, 0.1, 0, 0.05, STAGE_EDGE + 0.09, TIMBER_DARK);
  // footlights in their shells, kept below the bottom of the picture
  for (let i = -6; i <= 6; i++) {
    const shell = new THREE.SphereGeometry(0.2, 10, 5, 0, Math.PI, 0, Math.PI / 2);
    room.add(shell, BRASS, { at: [i * 1.25, 0.71, STAGE_EDGE - 0.12], size: [1, 0.95, 0.7] });
  }
  // behind the arch it is simply dark
  room.box(HALF_WIDTH * 2.4, 14, 0.1, 0, 7, -14.1, '#050406');
  for (const side of [-1, 1]) room.box(0.1, 14, 3.4, side * (HALF_WIDTH + 0.1), 7, -12.4, '#0a0708');

  // ---- the arch, in three steps with a hidden lamp behind each ----
  const LEGS = 24, CURVE = 72;
  const ring = i => arch([8.42, 8.86, 9.34, 9.8][i], [11.35, 11.85, 12.4, 12.95][i], 8.9, 0.68, 3, LEGS, CURVE);
  const rings = [0, 1, 2, 3].map(ring), across = rings[0].length - 1;
  for (let i = 0; i < 3; i++) {
    const inner = rings[i], outer = rings[i + 1], z = -11.45 + i * 0.32;
    // the face, brightest where it tucks under the next step
    room.add(sheet((u, v) => { const a = pick(inner, u), b = pick(outer, u); return [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v, z]; }, across, 5, [0, 5, 20]), PLASTER, {
      glow: { color: COVE, stay: 0.012, power: (x, y) => {
        const edge = Math.min(1, archDepth(x, y, i));
        return (0.05 + 0.95 * edge ** 2.6) * (0.62 + 0.38 * smooth(1, 9, y));
      } },
    });
    // the return, facing the middle
    room.add(sheet((u, v) => [...pick(inner, u), z - v * (i ? 0.32 : 0.5)], across, 1, [0, 5, z]), i ? '#4f3a20' : TIMBER_DARK);
    room.add(bead(inner.filter((_, k) => k % 2 === 0).map(([x, y]) => [x, y, z + 0.02]), 0.055, 5, 110), GILT);
  }
  function archDepth(x, y, i) {
    // how far across the step a point is: 0 at the inner edge, 1 at the outer
    const size = half => { const up = Math.max(0, y - 8.9); return half > 0 ? up : 0; };
    const value = k => { const h = [8.42, 8.86, 9.34, 9.8][k], c = [11.35, 11.85, 12.4, 12.95][k] - 8.9; return (Math.abs(x) / h) ** 3 + (size(h) / c) ** 3; };
    const a = value(i) - 1, b = 1 - value(i + 1);
    return a + b <= 0 ? 0 : Math.max(0, a / (a + b));
  }
  // the wall around the arch, up to the ceiling
  const outer = rings[3];
  room.add(sheet((u, v) => { const [x, y] = pick(outer, u); return [x + (Math.sign(x) * 10.4 - x) * v * Math.min(1, Math.abs(x) / 6), y + (Math.max(y, 14) - y) * v * smooth(8.6, 10, y), FRONT + 0.02]; }, across, 6, [0, 5, 20]), OXBLOOD);
  // a gilded sunrise over the middle
  for (let i = -5; i <= 5; i++) {
    const a = i * 0.25, long = i % 2 ? 0.72 : 1;
    room.add(new THREE.ConeGeometry(0.075, long, 4).translate(0, long / 2 + 0.3, 0), GILT, { at: [0, 11.5, FRONT + 0.1], turn: [0, 0, -a], glow: { color: '#ffb04f', power: 0.1 } });
  }
  room.add(new THREE.SphereGeometry(0.36, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), GILT, { at: [0, 11.5, FRONT + 0.08], size: [1, 1, 0.4], glow: { color: '#ffc06a', power: 0.22 } });

  // the pelmet, hanging just above the picture
  const hem = x => 10.16 + 0.34 * Math.abs(Math.sin((x / 16.9 + 0.5) * Math.PI * 7)) ** 0.7;
  const pelmet = (low, high, z, color, glow) => room.add(sheet((u, v) => {
    const x = -8.45 + 16.9 * u;
    return [x, hem(x) + low + (high - low) * v, z + Math.sin(u * Math.PI * 2 * 42) * 0.075];
  }, 420, 3, [0, 8, 20]), color, { glow });
  pelmet(0.13, 1.4, -11.66, (x, y) => (y > 11.3 ? '#4d1218' : '#74191f'), { color: '#ff5a2c', power: (x, y) => 0.16 * smooth(12, 10.2, y) });
  pelmet(0, 0.15, -11.64, BRASS, { color: '#ffa640', power: 0.16 });

  // ---- ceiling: a shell in five steps, each lit from behind the last ----
  const EDGES = [FRONT, -6.4, -1.9, 2.8, 7.7, BACK + 0.1], FLUTES = 22, ROUND = FLUTES * 6;
  const vault = i => arch(HALF_WIDTH, 13.2 + i * 0.6, CORNICE, CORNICE, 2.5, 0, ROUND);
  for (let i = 0; i < 5; i++) {
    const line = vault(i), z0 = EDGES[i], z1 = EDGES[i + 1];
    const flute = u => Math.abs(Math.sin(u * Math.PI * FLUTES)) ** 0.8;
    room.add(sheet((u, v) => { const [x, y] = pick(line, u); return [x, y + 0.13 * flute(u), z0 + (z1 - z0) * v]; }, ROUND, 9, [0, 4, (z0 + z1) / 2]), CEILING, {
      glow: { color: COVE, stay: 0.012, power: (x, y, z) => (i ? 0.62 : 0.4) * Math.exp(-(z - z0) / 1.15) * smooth(CORNICE - 0.4, CORNICE + 2.2, y) + 0.018 },
    });
    if (!i) continue;
    const last = vault(i - 1);
    room.add(sheet((u, v) => { const a = pick(last, u), b = pick(line, u); return [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] + 0.2 - a[1]) * v, z0]; }, ROUND, 3, [0, 5, 30]), CREAM, {
      glow: { color: COVE, stay: 0.012, power: (x, y) => 0.75 * smooth(CORNICE, CORNICE + 2.4, y) },
    });
    room.add(bead(last.filter((_, k) => k % 3 === 0).map(([x, y]) => [x, y, z0 + 0.02]), 0.06, 5, 88), GILT);
  }

  // ---- walls ----
  const ALCOVE = { z0: 8.6, z1: 12.6, top: 6.1, deep: 2.3 };
  const wall = (side, z0, z1, y0, y1, color, x = HALF_WIDTH) => room.add(sheet((u, v) => [side * x, y0 + (y1 - y0) * v, z0 + (z1 - z0) * u], Math.max(1, Math.ceil((z1 - z0) * 2.4)), Math.ceil((y1 - y0) * 2.4), [0, (y0 + y1) / 2, (z0 + z1) / 2]), color);
  const reed = (side, z, y0, y1, r = 0.13) => room.add(new THREE.CylinderGeometry(r, r, y1 - y0, 6, 14, true, side > 0 ? Math.PI : 0, Math.PI), TIMBER, { at: [side * (HALF_WIDTH - 0.02), (y0 + y1) / 2, z] });
  for (const side of [-1, 1]) {
    wall(side, FRONT, ALCOVE.z0, 0, CORNICE, TIMBER_DARK);
    wall(side, ALCOVE.z0, BACK, ALCOVE.top, CORNICE, TEAL_DARK);
    wall(side, ALCOVE.z1, BACK, FOYER, ALCOVE.top, TIMBER_DARK);
    // cornice
    room.box(0.34, 0.22, BACK - FRONT, side * 9.86, CORNICE, (BACK + FRONT) / 2, GILT, { cut: [1, 1, 48] });
    room.box(0.2, 0.12, BACK - FRONT, side * 9.92, CORNICE - 0.26, (BACK + FRONT) / 2, TIMBER, { cut: [1, 1, 48] });
    // reeded timber between the lamps
    for (const [from, to] of [[-10.5, -6.35], [-3.65, -1.35], [1.35, 3.65], [6.35, 8.5]]) {
      const count = Math.round((to - from) / 0.27);
      for (let i = 0; i <= count; i++) { const z = from + (to - from) * i / count; reed(side, z, floorAt(z), CORNICE - 0.3); }
    }
    // a low rail that climbs with the steps
    for (let r = 0; r < ROWS; r++) {
      const z0 = r ? FIRST + r * DEPTH : FRONT, z1 = r === ROWS - 1 ? ALCOVE.z0 : FIRST + (r + 1) * DEPTH, y = r * RISE;
      room.box(0.2, 1.1, z1 - z0, side * 9.8, y + 0.55, (z0 + z1) / 2, TIMBER, { cut: [1, 3, Math.ceil((z1 - z0) * 2)] });
      room.box(0.27, 0.06, z1 - z0, side * 9.79, y + 1.12, (z0 + z1) / 2, BRASS, { cut: [1, 1, Math.ceil((z1 - z0) * 2)] });
    }
  }
  for (const { side, z, y } of SCONCES) {
    const x = side * (HALF_WIDTH - 0.06), low = floorAt(z - 1.24) + 1.1, high = CORNICE - 0.35;
    room.add(sheet((u, v) => [x, low + (high - low) * v, z - 1.24 + 2.48 * u], 12, 24, [0, y, z]), TEAL);
    const frame = [[x, low, z - 1.24], [x, high, z - 1.24], [x, high, z + 1.24], [x, low, z + 1.24]];
    for (let i = 0; i < 3; i++) {
      const a = frame[i], b = frame[i + 1];
      room.box(0.1, i === 1 ? 0.07 : high - low, i === 1 ? 2.5 : 0.07, side * (HALF_WIDTH - 0.08), (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, GILT, { cut: [1, 16, 6] });
    }
    // gilt rays fanning up from the lamp
    for (let i = -3; i <= 3; i++) {
      const long = 2.3 - Math.abs(i) * 0.24;
      room.add(new THREE.BoxGeometry(0.035, long, 0.05, 1, 10, 1).translate(0, long / 2 + 0.75, 0), GILT, { at: [side * (HALF_WIDTH - 0.09), y, z], turn: [i * 0.2, 0, 0] });
    }
    // the lamp: stepped glass in a brass cradle
    [[0.34, 1.2, 0.1], [0.22, 1.55, 0.17], [0.1, 1.9, 0.23]].forEach(([w, h, out]) =>
      room.box(out, h, w, side * (HALF_WIDTH - 0.08 - out / 2), y, z, '#3a2a1c', { cut: [1, 8, 1], glow: { color: GLASS, stay: 0.02, power: (_, at) => 0.62 + 0.5 * Math.exp(-(((at - y) / 0.5) ** 2)) } }));
    for (const end of [-0.5, 0.5]) room.add(soften(0.3, 0.09, 0.44, 0.03, 1), BRASS, { at: [side * (HALF_WIDTH - 0.2), y + end, z], lit: 0.4 });
  }

  // ---- chandelier ----
  const hang = [0, 10.7, -3.2];
  [[2.1, 0.62, 0.34], [1.45, 0.3, 0.32], [0.85, 0, 0.3]].forEach(([r, up, tall]) => {
    room.add(new THREE.CylinderGeometry(r, r * 0.95, tall, 44, 1, true), '#4a3520', { lit: 0.12, at: [hang[0], hang[1] + up, hang[2]], glow: { color: GLASS, power: 0.92, stay: 0.02 } });
    for (const edge of [-1, 1]) room.add(new THREE.TorusGeometry(r * (edge > 0 ? 1.01 : 0.96), 0.045, 5, 44).rotateX(Math.PI / 2), BRASS, { lit: 0.12, at: [hang[0], hang[1] + up + edge * tall / 2, hang[2]], glow: { color: COVE, power: 0.12 } });
    room.add(new THREE.CircleGeometry(r * 0.95, 32).rotateX(Math.PI / 2), '#4a3520', { lit: 0.12, at: [hang[0], hang[1] + up - tall / 2 + 0.03, hang[2]], glow: { color: GLASS, power: 0.5, stay: 0.02 } });
  });
  room.box(0.07, 3, 0.07, hang[0], hang[1] + 2.2, hang[2], BRASS, { lit: 0.12 });
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; room.add(bead([[Math.cos(a) * 2, 11.5, hang[2] + Math.sin(a) * 2], [Math.cos(a), 12, hang[2] + Math.sin(a)], [0, 12.9, hang[2]]], 0.025, 4, 6), BRASS, { lit: 0.12 }); }

  // ---- row ends, with their letters ----
  for (let r = 0; r < ROWS; r++) {
    const count = r % 2 ? 11 : 12, y = r * RISE, z = FIRST + r * DEPTH + 1.2;
    for (const side of [-1, 1]) {
      const x = side * ((count - 1) / 2 * SEAT_GAP + 0.6);
      const side2 = new THREE.Shape();
      side2.moveTo(-0.46, 0); side2.lineTo(0.42, 0); side2.lineTo(0.5, 0.95); side2.absarc(0.27, 0.95, 0.23, 0, Math.PI * 0.6, false); side2.quadraticCurveTo(0, 0.72, -0.4, 0.68); side2.lineTo(-0.46, 0.6);
      room.add(new THREE.ExtrudeGeometry(side2, { depth: 0.06, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1, curveSegments: 6 }).translate(0, 0, -0.03).rotateY(-Math.PI / 2), TIMBER_PALE, { at: [x, y, z] });
      prints.add(print('rows', 0.17, [r, 6]), '#ffffff', { at: [x + side * 0.045, y + 0.56, z + 0.06], turn: [0, side * Math.PI / 2, 0] });
      room.box(0.03, 0.05, 0.16, x + side * 0.05, y + 0.3, z + 0.06, BRASS, { glow: { color: '#ffc04a', power: 0.9, stay: 0.8 } });
    }
  }

  // ---- foyer ----
  // a padded rail to lean on, on the last step where nobody can walk
  const railY = (ROWS - 1) * RISE;
  room.add(sheet((u, v) => [-6.9 + 13.8 * u, railY + 1.24 * v, 7.98 + 0.018 * Math.cos(u * Math.PI * 2 * 60)], 360, 3, [0, 3, 30]), TIMBER);
  room.box(13.8, 1.24, 0.1, 0, railY + 0.62, 7.9, TIMBER_DARK, { cut: [20, 2, 1] });
  room.add(soften(13.9, 0.13, 0.26, 0.055, 1), TEAL, { at: [0, railY + 1.29, 7.9] });
  room.box(13.8, 0.035, 0.03, 0, railY + 1.14, 8.012, BRASS, { cut: [20, 1, 1] });
  for (const side of [-1, 1]) {
    room.box(0.16, 1.4, 0.24, side * 6.88, railY + 0.7, 7.9, TIMBER_PALE);
    room.add(new THREE.SphereGeometry(0.1, 12, 8), BRASS, { at: [side * 6.88, railY + 1.48, 7.9] });
  }

  // back wall, with the ways out in the middle
  const backTo = [0, 5, 0];
  room.add(sheet((u, v) => [-10 + 20 * u, FOYER + 13 * v, BACK], 48, 26, backTo), (x, y) => (y > 9.05 ? PLASTER : TEAL));
  room.box(20, 1, 0.12, 0, FOYER + 0.5, BACK - 0.03, TIMBER, { cut: [48, 2, 1] });
  room.box(20, 0.06, 0.18, 0, FOYER + 1.02, BACK - 0.05, BRASS, { cut: [48, 1, 1] });
  room.box(20, 0.2, 0.26, 0, CORNICE, BACK - 0.08, GILT, { cut: [48, 1, 1] });
  // projection room windows
  for (const x of [-1.5, 0, 1.5]) {
    room.add(new THREE.TorusGeometry(0.34, 0.07, 8, 24), BRASS, { at: [x, 10.95, BACK - 0.04] });
    room.add(new THREE.CircleGeometry(0.32, 24), '#1c1a16', { at: [x, 10.95, BACK - 0.03], turn: [0, Math.PI, 0], glow: { color: x ? '#ffb866' : '#fff1d6', power: x ? 0.3 : 0.9, stay: x ? 0.25 : 1 } });
  }

  const picture = (name, width, at, turn) => {
    const height = width * 1.5, on = new THREE.Vector3(0, 0, 0.012).applyEuler(new THREE.Euler(...turn));
    room.add(soften(width + 0.2, height + 0.2, 0.09, 0.035, 1), BRASS, { at: [at[0] - on.x * 4, at[1], at[2] - on.z * 4], turn });
    prints.add(print(name, width), '#ffffff', { at: [at[0] + on.x, at[1], at[2] + on.z], turn });
    const out = new THREE.Vector3(0, 0, 0.1).applyEuler(new THREE.Euler(...turn));
    room.add(new THREE.CylinderGeometry(0.045, 0.045, width * 0.6, 8).rotateZ(Math.PI / 2), BRASS, { at: [at[0] + out.x, at[1] + height / 2 + 0.19, at[2] + out.z], turn });
  };
  const POSTER_Y = FOYER + 2.55, spots = [];
  const facingIn = [0, Math.PI, 0];
  for (const [name, x] of [['llama', -7.15], ['bunny', -8.95]]) { picture(name, 1.4, [x, POSTER_Y, BACK - 0.1], facingIn); spots.push([x, POSTER_Y + 1.5, BACK - 0.75]); }

  // the letter board
  const BOARD = { x: 8, y: POSTER_Y, w: 3.05, h: 3.05 * 640 / 1024 };
  room.add(soften(BOARD.w + 0.34, BOARD.h + 0.34, 0.14, 0.05, 1), TIMBER_DARK, { at: [BOARD.x, BOARD.y, BACK - 0.09] });
  const bulbs = [];
  for (let i = 0; i <= 14; i++) for (const e of [-1, 1]) bulbs.push([BOARD.x + (i / 14 - 0.5) * (BOARD.w + 0.2), BOARD.y + e * (BOARD.h / 2 + 0.1)]);
  for (let i = 1; i < 9; i++) for (const e of [-1, 1]) bulbs.push([BOARD.x + e * (BOARD.w / 2 + 0.1), BOARD.y + (i / 9 - 0.5) * (BOARD.h + 0.2)]);
  for (const [x, y] of bulbs) room.add(new THREE.SphereGeometry(0.042, 6, 4), '#6b4a22', { at: [x, y, BACK - 0.18], glow: { color: '#ffd08a', power: 1.1, stay: 0.12 } });
  const boardMesh = new Batch().add(new THREE.PlaneGeometry(BOARD.w, BOARD.h), '#8a7c62', { at: [BOARD.x, BOARD.y, BACK - 0.17], turn: facingIn, glow: { color: '#fff0d0', power: 2.7, stay: 0.13 } })
    .build(bakedMaterial({ map: boardMap }, { glowMap: true }));

  // two alcoves, one each side: sweets on one, somewhere to sink into on the other
  for (const side of [-1, 1]) {
    const { z0, z1, top, deep } = ALCOVE, far = side * (HALF_WIDTH + deep), mid = (z0 + z1) / 2, hue = side < 0 ? OXBLOOD : TEAL;
    const point = [side * 11, 4.4, mid];
    room.add(sheet((u, v) => [far, FOYER + (top - FOYER) * v, z0 + (z1 - z0) * u], 14, 12, point), hue);
    for (const z of [z0, z1]) room.add(sheet((u, v) => [side * (HALF_WIDTH + deep * u), FOYER + (top - FOYER) * v, z], 8, 12, point), hue);
    room.add(sheet((u, v) => [side * (HALF_WIDTH + deep * u), top, z0 + (z1 - z0) * v], 8, 14, point), CEILING);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 10; j++) room.box(deep / 6, 0.02, 0.4, side * (HALF_WIDTH + deep * (i + 0.5) / 6), FOYER + 0.01, z0 + (j + 0.5) * 0.4, (i + j) % 2 ? '#d9c8a4' : '#2a1b1c');
    // the timber surround
    for (const z of [z0 - 0.1, z1 + 0.1]) { room.box(0.3, top - FOYER, 0.22, side * 9.88, (top + FOYER) / 2, z, TIMBER_PALE, { cut: [1, 10, 1] }); room.box(0.34, 0.12, 0.28, side * 9.86, top - 0.1, z, BRASS); }
    room.box(0.3, 0.24, z1 - z0 + 0.44, side * 9.88, top + 0.1, mid, TIMBER_PALE, { cut: [1, 1, 16] });
    room.box(0.36, 0.06, z1 - z0 + 0.5, side * 9.86, top + 0.25, mid, BRASS, { cut: [1, 1, 16] });
    const sign = side < 0 ? print('snacks', 3.4) : print('lounge', 2.6);
    prints.add(sign, '#ffffff', { at: [side * 9.79, top + 0.62, mid], turn: [0, -side * Math.PI / 2, 0], glow: { color: '#ffffff', power: 0.75, stay: 0.1 } });
    room.box(0.12, side < 0 ? 0.62 : 0.62, side < 0 ? 3.5 : 2.7, side * 9.86, top + 0.62, mid, BRASS);
  }
  snackBar(room, prints, ALCOVE);
  lounge(room, prints, picture, ALCOVE);

  // ---- lamps ----
  const main = (x, y, z) => inside(x) && z < 8.7, foyerOnly = (x, y, z) => z > 7.6;
  const inAlcove = side => (x, y, z) => x * side > 9.5 && z > 8.4;
  const lamps = [
    ...SCONCES.flatMap(({ side, z, y }) => [
      { at: [side * 9.5, y + 1.0, z], color: LAMP, power: 2.1, aim: [0, 1, 0], focus: 1.4, reach: 6, room: inside },
      { at: [side * 9.5, y - 1.0, z], color: LAMP, power: 2.1, aim: [0, -1, 0], focus: 1.4, reach: 6, room: inside },
      { at: [side * 9.1, y, z], color: LAMP, power: 1.3, reach: 8, room: inside },
    ]),
    { at: [0, 11.6, -3.2], color: GLASS, power: 7, reach: 13, room: main },
    { at: [0, 10, -3.2], color: LAMP, power: 13, reach: 17, room: main },
    { at: [0, 9, 4], color: LAMP, power: 9, reach: 14, room: main },
    ...[-7, -3.5, 0, 3.5, 7].map(x => ({ at: [x, 0.95, -10.75], color: '#ff9a48', power: 0.8, reach: 5, room: (_, y, z) => z < -10.2 && y > 0.6 })),
    ...[-6, 0, 6].map(x => ({ at: [x, 7.6, 10.3], color: LAMP, power: 5.5, reach: 10, room: (px, y, z) => foyerOnly(px, y, z) && inside(px) })),
    ...spots.map(at => ({ at, color: '#ffd9a0', power: 1.3, reach: 3.4, room: foyerOnly })),
    { at: [8, 5.3, 11.9], color: '#ffd9a0', power: 1.2, reach: 4, room: (x, y, z) => z > 11 && inside(x) },
    { at: [-11, 5.7, 9.6], color: '#ffc27a', power: 1.9, reach: 5, room: inAlcove(-1) }, { at: [-11, 5.7, 11.6], color: '#ffc27a', power: 1.9, reach: 5, room: inAlcove(-1) },
    { at: [10.9, 4.1, 9.7], color: LAMP, power: 1.1, reach: 4.5, room: inAlcove(1) }, { at: [10.9, 4.1, 11.3], color: LAMP, power: 1.1, reach: 4.5, room: inAlcove(1) },
    { at: [11, 5.8, 10.6], color: LAMP, power: 1.2, reach: 5, room: inAlcove(1) },
  ];
  const stayAt = (x, y, z) => (z > 8.05 ? 0.11 : 0);
  const meshes = [
    room.build(bakedMaterial(), lamps, stayAt),
    carpet.build(bakedMaterial({ map: carpetMap }), lamps, stayAt),
    prints.build(bakedMaterial({ map: printMap }, { glowMap: true }), lamps, stayAt),
    boardMesh,
  ];
  for (const m of meshes) { m.matrixAutoUpdate = false; scene.add(m); }
}

function snackBar(room, prints, { z0, z1 }) {
  const long = z1 - z0 - 0.1, mid = (z0 + z1) / 2, y = FOYER;
  // counter: reeded front, pale top
  room.add(sheet((u, v) => [-9.92 + 0.045 * Math.abs(Math.sin(u * Math.PI * 28)), y + 1.0 * v, z0 + 0.05 + long * u], 168, 3, [0, 3, mid]), OXBLOOD);
  room.box(0.05, 0.12, long, -9.89, y + 0.06, mid, BRASS); room.box(0.05, 0.05, long, -9.86, y + 0.86, mid, BRASS);
  room.add(soften(0.78, 0.09, long, 0.035, 1), CREAM, { at: [-10.2, y + 1.04, mid] });
  // shelves, glowing from behind
  room.box(0.04, 1.5, 2.1, -12.24, y + 2.05, mid - 0.85, '#3a2413', { cut: [1, 4, 6], glow: { color: '#ff9d3f', power: 0.5, stay: 0.08 } });
  const jars = ['#c8452f', '#e2a12d', '#3f8f78', '#d9789a', '#7d5ba6', '#e7d9b0'];
  for (let s = 0; s < 3; s++) {
    room.box(0.36, 0.04, 2.2, -12.05, y + 1.35 + s * 0.5, mid - 0.85, BRASS);
    for (let i = 0; i < 8; i++) {
      const color = jars[(i * 5 + s * 2) % 6], z = mid - 1.8 + i * 0.27, base = y + 1.37 + s * 0.5;
      const glow = { color, power: 0.1, stay: 0.08 };
      if (s === 1) { // sweet jars
        room.add(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 10), color, { at: [-12.02, base + 0.11, z], glow });
        room.add(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 10), BRASS, { at: [-12.02, base + 0.25, z] });
      } else room.add(new THREE.LatheGeometry([[0, 0], [0.065, 0], [0.07, 0.2], [0.028, 0.29], [0.026, 0.38], [0, 0.38]].map(p => new THREE.Vector2(...p)), 9), color, { at: [-12.02, base, z], glow });
    }
  }
  room.add(soften(1.94, 1.38, 0.06, 0.03, 1), TIMBER_PALE, { at: [-12.24, y + 2.05, mid + 1.1], turn: [0, Math.PI / 2, 0], size: [0.85, 0.95, 1] });
  prints.add(print('menu', 1.5), '#ffffff', { at: [-12.2, y + 2.05, mid + 1.1], turn: [0, Math.PI / 2, 0], glow: { color: '#ffffff', power: 0.4, stay: 0.1 } });
  // the popcorn machine
  const m = [-10.25, y + 1.09, z0 + 0.85], red = '#a5282a';
  room.box(0.62, 0.3, 0.86, m[0], m[1] + 0.15, m[2], red); room.box(0.66, 0.05, 0.9, m[0], m[1] + 0.32, m[2], BRASS);
  room.box(0.03, 0.72, 0.76, m[0] - 0.28, m[1] + 0.7, m[2], '#4a2c12', { glow: { color: '#ffc774', power: 0.85, stay: 0.14 } });
  for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) room.box(0.04, 0.74, 0.04, m[0] + a * 0.28, m[1] + 0.7, m[2] + b * 0.4, BRASS);
  room.box(0.66, 0.16, 0.9, m[0], m[1] + 1.13, m[2], red);
  room.add(new THREE.CylinderGeometry(0.1, 0.42, 0.18, 4, 1).rotateY(Math.PI / 4), red, { at: [m[0], m[1] + 1.3, m[2]], size: [1, 1, 1.3] });
  room.add(new THREE.CylinderGeometry(0.13, 0.1, 0.16, 12), BRASS, { at: [m[0], m[1] + 0.92, m[2]] });
  const corn = (x, cy, z, r, i) => room.add(new THREE.IcosahedronGeometry(r, 0), i % 3 ? '#f4e3b4' : '#e9c774', { at: [x, cy, z], turn: [i, i * 2, 0], glow: { color: '#ffcf80', power: 0.16, stay: 0.14 } });
  for (let i = 0; i < 90; i++) {
    const a = i * 2.4, r = Math.sqrt(i / 90);
    corn(m[0] + Math.cos(a) * r * 0.25, m[1] + 0.37 + (1 - r * r) * 0.22 + (i % 5) * 0.012, m[2] + Math.sin(a) * r * 0.35, 0.045, i);
  }
  // striped tubs, ready to take
  [[-10.05, 1.9], [-10.32, 2.15], [-10.02, 2.4], [-10.28, 2.62]].forEach(([x, z], n) => {
    for (let i = 0; i < 12; i++) room.add(new THREE.CylinderGeometry(0.115, 0.085, 0.24, 1, 1, true, i * Math.PI / 6, Math.PI / 6), i % 2 ? '#f3e8d2' : '#b3292c', { at: [x, y + 1.21, z0 + z] });
    for (let i = 0; i < 12; i++) corn(x + Math.cos(i * 2.4) * 0.024 * Math.sqrt(i) , y + 1.34 + (i < 4 ? 0.035 : 0), z0 + z + Math.sin(i * 2.4) * 0.024 * Math.sqrt(i), 0.036, i + n);
  });
  // a brass till
  room.add(soften(0.4, 0.26, 0.46, 0.05, 1), BRASS, { at: [-10.25, y + 1.22, z1 - 0.55] });
  room.add(soften(0.12, 0.26, 0.4, 0.04, 1), BRASS, { at: [-10.12, y + 1.45, z1 - 0.55] });
}

function lounge(room, prints, picture, { z0, z1 }) {
  const y = FOYER, far = HALF_WIDTH + 2.3, mid = (z0 + z1) / 2, velvet = TEAL;
  // a long buttoned sofa along the back
  const from = z0 + 0.15, long = 3.0;
  room.box(0.7, 0.2, long, far - 0.45, y + 0.12, from + long / 2, TIMBER_DARK);
  room.add(soften(0.84, 0.26, long, 0.1, 2), velvet, { at: [far - 0.46, y + 0.36, from + long / 2] });
  room.add(sheet((u, v) => { const flute = Math.abs(Math.sin(u * Math.PI * 12)) ** 0.6; return [far - 0.1 - 0.16 * flute * Math.sin(Math.min(1, v * 1.02) * Math.PI) ** 0.35 - 0.08 * (1 - v), y + 0.45 + 0.85 * v, from + long * u]; }, 96, 8, [0, y + 1, mid]), velvet);
  room.add(soften(0.16, 0.08, long + 0.08, 0.03, 1), TIMBER_PALE, { at: [far - 0.1, y + 1.34, from + long / 2] });
  for (const e of [0, long]) room.add(soften(0.8, 0.62, 0.16, 0.07, 2), velvet, { at: [far - 0.44, y + 0.42, from + e] });
  [['#c8743a', 0.5], ['#d9a648', 2.45]].forEach(([color, z]) => room.add(soften(0.18, 0.42, 0.42, 0.085, 2), color, { at: [far - 0.4, y + 0.68, from + z], turn: [0, 0.2, 0.3] }));
  picture('sintel', 1.15, [far - 0.05, y + 2.32, from + long / 2], [0, -Math.PI / 2, 0]);
  // tables with lamps
  for (const z of [z0 + 0.95, z0 + 2.65]) {
    const x = 10.75;
    room.add(new THREE.CylinderGeometry(0.34, 0.34, 0.05, 24), TIMBER_PALE, { at: [x, y + 0.62, z] });
    room.add(new THREE.TorusGeometry(0.34, 0.022, 6, 24).rotateX(Math.PI / 2), BRASS, { at: [x, y + 0.62, z] });
    room.add(new THREE.CylinderGeometry(0.035, 0.05, 0.6, 8), BRASS, { at: [x, y + 0.3, z] });
    room.add(new THREE.CylinderGeometry(0.2, 0.24, 0.04, 18), BRASS, { at: [x, y + 0.03, z] });
    room.add(new THREE.CylinderGeometry(0.02, 0.06, 0.26, 8), BRASS, { at: [x, y + 0.77, z] });
    room.add(new THREE.CylinderGeometry(0.08, 0.17, 0.2, 16, 1, true), '#7a4a22', { at: [x, y + 0.98, z], glow: { color: '#ffb661', power: 0.95, stay: 0.2 } });
  }
  // a palm in the corner
  const palm = [far - 0.55, y, z1 - 0.45];
  room.add(new THREE.CylinderGeometry(0.24, 0.17, 0.42, 14), BRASS, { at: [palm[0], y + 0.21, palm[2]] });
  room.add(new THREE.CylinderGeometry(0.035, 0.05, 0.9, 6), '#5d4a2c', { at: [palm[0], y + 0.8, palm[2]] });
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4, reach = 0.55 + (i % 3) * 0.1, up = 0.75 - (i % 4) * 0.16;
    room.add(sheet((u, v) => {
      const out = reach * u, w = 0.1 * Math.sin(Math.PI * Math.min(1, u * 0.94 + 0.06)) * (v - 0.5) * 2;
      const bx = palm[0] + Math.cos(a) * out - Math.sin(a) * w, bz = palm[2] + Math.sin(a) * out + Math.cos(a) * w;
      return [Math.min(far - 0.03, bx), y + 1.22 + up * u - 0.95 * u * u - Math.abs(v - 0.5) * 0.06, Math.min(z1 - 0.03, bz)];
    }, 7, 2, [palm[0], 20, palm[2]]), i % 2 ? '#3f7a4c' : '#2f6644');
  }
}

// ---------- seats ----------

/** Shapes for one seat, facing the screen, its place on the floor at the origin. */
export function seatShapes() {
  const plush = new Batch(), frame = new Batch();
  // The back is a plump shell with channels running up it. Tops stay under 1.3 so the row behind sees over.
  const tall = s => 0.86 - 0.17 * Math.abs(s) ** 3.2;
  const tilt = (x, y, z) => { const a = 0.13, c = Math.cos(a), n = Math.sin(a), h = y - 0.42; return [x, 0.42 + h * c - z * n, 0.36 + h * n + z * c]; };
  const pillow = (sign, thick, width = 0.47) => sheet((u, v) => {
    const s = u * 2 - 1, edge = (1 - Math.abs(s) ** 7) ** 0.5 * (1 - (v * 2 - 1) ** 10) ** 0.5;
    return tilt(s * width, tall(s) * v + 0.42, sign * thick * edge * (sign < 0 ? 0.84 + 0.16 * Math.abs(Math.cos(s * Math.PI * 2.5)) ** 0.7 : 1));
  }, sign < 0 ? 20 : 10, 7, [0, 0.8, sign * 9]);
  const shade = (x, y) => new THREE.Color(1, 1, 1).multiplyScalar(0.5 + 0.5 * smooth(0.4, 0.95, y));
  plush.add(pillow(-1, 0.13), shade); plush.add(pillow(1, 0.05), shade);
  plush.add(soften(0.9, 0.2, 0.72, 0.075, 2), (x, y, z) => new THREE.Color(1, 1, 1).multiplyScalar(0.62 + 0.38 * smooth(0.3, -0.3, z)), { at: [0, 0.42, -0.02] });
  // timber back board with a brass number plate, which is what the row behind looks at
  frame.add(sheet((u, v) => { const s = u * 2 - 1; return tilt(s * 0.4, 0.46 + (tall(s * 0.86) - 0.16) * v, 0.06 + 0.02 * (1 - s * s)); }, 8, 2, [0, 0.8, 9]), TIMBER_PALE);
  frame.add(new THREE.BoxGeometry(0.1, 0.05, 0.012), BRASS, { at: [0, 1.0, 0.525], turn: [0.13, 0, 0] });
  for (const side of [-1, 1]) {
    frame.add(soften(0.11, 0.07, 0.6, 0.03, 1), TIMBER_PALE, { at: [side * 0.525, 0.68, -0.02] });
    frame.box(0.06, 0.6, 0.42, side * 0.525, 0.34, 0.06, '#241a1c');
    frame.add(new THREE.CylinderGeometry(0.036, 0.036, 0.02, 10).rotateX(Math.PI / 2), BRASS, { at: [side * 0.525, 0.68, -0.33] });
  }
  frame.box(0.9, 0.06, 0.5, 0, 0.29, 0.02, '#241a1c');
  return [plush, frame].map(b => {
    const mesh = b.build(null), g = mesh.geometry;
    for (const name of ['bake', 'self', 'stay', 'uv']) g.deleteAttribute(name);
    return g;
  });
}
