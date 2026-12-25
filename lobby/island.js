// The island: ground, paths, the fire circle, the jetty and everything that grows. All built from code, no model files.
import * as THREE from './vendor/three.js';
import { Bake, INK, STONE_DARK, TIMBER, WOOD, ROCK, seeded, shining, smooth, solid, swaying, wind } from './shapes.js';
import { buildHorizon } from './horizon.js';

export { buildDoor, DOOR_WIDTH } from './door.js';

const HUB = 6.6, HUB_TOP = 0.12, JETTY_TOP = 0.1, JETTY_HALF = 1.15;
const BAY = 4, BAY_WIDTH = 0.34; // how far the beach runs out, and how wide it is as an angle

/** Where each door stands. The island grows so there are always a few free doors. */
export function layout(worldCount) {
  const slots = Math.max(9, worldCount + 2);
  const ring = Math.max(15, (slots * 6.6) / (Math.PI * 2));
  const doors = [];
  for (let i = 0; i < slots; i++) {
    // First door straight ahead, the next ones to its right and left, and so on round.
    const step = Math.ceil(i / 2) * (i % 2 ? 1 : -1);
    const angle = (step / slots) * Math.PI * 2;
    doors.push({ x: Math.sin(angle) * ring, z: -Math.cos(angle) * ring, facing: -angle });
  }
  return { doors, ring, radius: ring + 6.5 };
}

/** Angles run clockwise from straight ahead: x = sin, z = -cos. `worlds[i]` stands at `doors[i]`, or is missing for a free door. */
export function buildIsland(scene, { doors, ring, radius }, worlds = []) {
  const random = seeded(7), slots = doors.length;
  const solids = []; // circles you can't walk through: { x, z, r }
  const seats = [];
  const time = { value: 0 };
  const jetty = Math.PI + (slots % 2 ? 0 : Math.PI / slots); // the gap between the doors furthest from the first

  // ---------- the shape of the land ----------
  const bay = a => Math.exp(-((Math.atan2(Math.sin(a - jetty), Math.cos(a - jetty)) / BAY_WIDTH) ** 2));
  const edgeAt = a => radius + 1.4 * Math.sin(2 * a + 0.7) + 0.8 * Math.sin(3 * a + 2.1) + 0.45 * Math.sin(7 * a) + BAY * bay(a);
  const f = v => v.toFixed(4);
  const glsl = `float edgeAt(float a){
    float d = atan(sin(a - ${f(jetty)}), cos(a - ${f(jetty)})) / ${f(BAY_WIDTH)};
    return ${f(radius)} + 1.4 * sin(2. * a + .7) + .8 * sin(3. * a + 2.1) + .45 * sin(7. * a) + ${f(BAY)} * exp(-d * d);
  }
  float waterAt(float a){ // the beach dips under before the land ends
    float d = atan(sin(a - ${f(jetty)}), cos(a - ${f(jetty)})) / ${f(BAY_WIDTH)};
    return edgeAt(a) - 1.7 * exp(-d * d);
  }`;
  /** Flat in the middle and at every door. Low knolls rise between the doors, and the beach slopes into the sea. */
  function land(x, z) {
    const r = Math.hypot(x, z);
    if (r < ring) return 0;
    const a = Math.atan2(x, -z), b = bay(a);
    const between = 0.5 - 0.5 * Math.cos(a * slots);
    const knoll = smooth(0.35, 1, between) * smooth(ring + 0.4, ring + 3.4, r) * (0.75 + 0.45 * Math.sin(a * 5 + 1)) * (1 - b);
    return knoll - 1.95 * b * smooth(ring + 2.5, edgeAt(a) - 0.4, r);
  }

  const jettyFrom = ring + 4.4, jettyTo = edgeAt(jetty) + 9;
  const along = (x, z) => ({ out: x * Math.sin(jetty) - z * Math.cos(jetty), across: x * Math.cos(jetty) + z * Math.sin(jetty) });
  const onJetty = (x, z, y) => { const { out, across } = along(x, z); return y > JETTY_TOP - 0.6 && Math.abs(across) < JETTY_HALF && out > jettyFrom && out < jettyTo; };

  /** What's under your feet at a point: a height, or -Infinity over the sea. */
  function floor(x, z, y = 0) {
    if (onJetty(x, z, y)) return JETTY_TOP;
    const r = Math.hypot(x, z);
    if (r < HUB) return HUB_TOP;
    const h = land(x, z);
    return r < edgeAt(Math.atan2(x, -z)) && y > h - 0.6 && h > -1.75 ? h : -Infinity;
  }

  const horizon = buildHorizon(scene, { radius, edge: { glsl }, reach: radius + 8 });

  // ---------- ground ----------
  const SPOKES = 150, RINGS = 38, points = [];
  for (let j = 0; j <= RINGS + 4; j++) for (let i = 0; i < SPOKES; i++) {
    const inner = Math.min(1, j / RINGS), loose = j > 0 && j < RINGS;
    const a = ((i + (loose ? (random() - 0.5) * 0.7 : 0)) / SPOKES) * Math.PI * 2, edge = edgeAt(a);
    let r = edge * inner + (loose ? (random() - 0.5) * 0.3 : 0), y;
    if (j <= RINGS) y = land(Math.sin(a) * r, -Math.cos(a) * r);
    else {
      // the cliff below the grass
      const down = j - RINGS, top = land(Math.sin(a) * edge, -Math.cos(a) * edge);
      y = top - [0, 0.28, 1, 1.9, 3.4][down];
      r = edge + [0, 0.12, -0.25, 0.1, 0.5][down] + (random() - 0.5) * (down === 1 ? 0.15 : 0.55);
    }
    points.push([Math.sin(a) * r, y, -Math.cos(a) * r]);
  }
  const corners = [];
  for (let j = 0; j < RINGS + 4; j++) for (let i = 0; i < SPOKES; i++) {
    const A = points[j * SPOKES + i], B = points[j * SPOKES + (i + 1) % SPOKES], C = points[(j + 1) * SPOKES + i], D = points[(j + 1) * SPOKES + (i + 1) % SPOKES];
    if (j > 0) corners.push(...A, ...B, ...D);
    corners.push(...A, ...D, ...C);
  }
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  const green = ['#94b55c', '#88ad55', '#9dbd63', '#a9bf62'].map(c => new THREE.Color(c));
  const [dry, sand, wet, soil] = ['#c3c06c', '#ecd6a4', '#cdb083', '#c2a878'].map(c => new THREE.Color(c));
  const strata = ['#8d9f58', '#b89c80', '#a58b74', '#8f7a69'].map(c => new THREE.Color(c));
  const ground = new Bake().add(mesh, '#ffffff', 0, 0, 0, {
    paint(c, x, y, z, n) {
      const r = Math.hypot(x, z), a = Math.atan2(x, -z), below = land(x, z) - y;
      if (r > edgeAt(a) - 0.6 && below > 0.1 && bay(a) < 0.5) {
        c.copy(strata[below < 0.3 ? 0 : 1 + Math.floor(below * 1.7 + Math.sin(a * 11)) % 3]);
      } else {
        const patch = Math.sin(x * 0.42 + Math.sin(z * 0.3) * 1.6) + Math.sin(z * 0.5 - x * 0.2);
        c.copy(green[Math.floor((patch + 2) * 0.99) % 4]).lerp(green[Math.floor(random() * 4)], 0.35);
        if (y > 0.35) c.lerp(dry, 0.4 * smooth(0.35, 1.1, y));
        const beach = smooth(0.35, 0.75, bay(a) * smooth(ring + 0.8, ring + 3, r) + (random() - 0.5) * 0.14);
        c.lerp(y < -1.2 ? wet : sand, beach);
        // worn earth round the fire circle
        if (r < HUB + 1.3 && random() < 0.75) c.lerp(soil, 0.75 * (1 - smooth(HUB, HUB + 1.4, r)));
      }
      c.multiplyScalar(0.96 + random() * 0.08);
    },
  }).mesh(solid);
  ground.castShadow = false;
  scene.add(ground);

  // ---------- the fire circle: paving, benches, hearth ----------
  const stone = new Bake(), glow = new Bake(), inlay = new Bake();
  stone.add(new THREE.CylinderGeometry(HUB, HUB + 0.14, 0.3, 48), '#b7a88b', 0, HUB_TOP - 0.17, 0);
  const paving = ['#ece1ca', '#ddcfb2', '#e6d8bb', '#d3c5a9', '#f1e7d3'];
  for (let k = 0, r = 1.25; r < HUB - 0.4; k++, r += 0.76) {
    const count = Math.round((r + 0.36) * 2 * Math.PI / 1.02);
    for (let i = 0; i < count; i++) {
      const a = ((i + k * 0.5) / count) * Math.PI * 2;
      const half = Math.PI / count, gap = 0.028;
      const wedge = new THREE.Shape([[r, -half + gap / r], [r + 0.72, -half + gap / r], [r + 0.72, half - gap / r], [r, half - gap / r]]
        .map(([far, turn]) => new THREE.Vector2(Math.sin(turn) * far, Math.cos(turn) * far)));
      stone.add(new THREE.ExtrudeGeometry(wedge, { depth: 0.05, bevelEnabled: false }).rotateX(-Math.PI / 2), paving[Math.floor(random() * 5)],
        0, HUB_TOP - 0.055 + random() * 0.012, 0, { turn: -a });
    }
  }

  // hearth
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    stone.add(new THREE.DodecahedronGeometry(0.26 + random() * 0.05), ['#8f8a80', '#a19a8d', '#7d7a74'][i % 3], Math.sin(a) * 1.05, HUB_TOP + 0.13, Math.cos(a) * 1.05, { turn: i, tilt: i * 2, scale: [1, 0.85, 1] });
  }
  stone.add(new THREE.CylinderGeometry(0.95, 0.95, 0.1, 14), '#3d322d', 0, HUB_TOP + 0.05, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    stone.bar(i % 2 ? '#5b4030' : '#74503a', 0.19, [Math.sin(a) * 0.72, HUB_TOP + 0.12, Math.cos(a) * 0.72], [Math.sin(a) * -0.05, HUB_TOP + 0.78, Math.cos(a) * -0.05]);
  }
  solids.push({ x: 0, z: 0, r: 1.25 });

  // curved benches, two cushions each
  const cushions = ['#d9583b', '#e9a23b', '#2f8f88', '#b9537a', '#4b7fb0', '#7c9c4c'], SEAT_RING = 3.5;
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * Math.PI * 2;
    for (let j = -2; j <= 2; j++) {
      const at = a + j * 0.145;
      stone.box(j % 2 ? TIMBER : '#b98b5e', 0.53, 0.11, 0.66, Math.sin(at) * SEAT_RING, HUB_TOP + 0.4, Math.cos(at) * SEAT_RING, { turn: at });
      if (Math.abs(j) === 2) stone.add(new THREE.CylinderGeometry(0.2, 0.24, 0.36, 7), WOOD, Math.sin(at) * SEAT_RING, HUB_TOP + 0.18, Math.cos(at) * SEAT_RING);
    }
    for (const side of [-0.15, 0.15]) {
      const at = a + side, x = Math.sin(at) * SEAT_RING, z = Math.cos(at) * SEAT_RING;
      stone.add(new THREE.CylinderGeometry(0.25, 0.27, 0.09, 9), cushions[i], x, HUB_TOP + 0.49, z);
      seats.push({ x, z, turn: at + Math.PI, height: HUB_TOP + 0.42 });
      solids.push({ x, z, r: 0.4 });
    }
  }
  // supper, for anyone staying a while
  const [tx, tz] = [Math.sin(0) * 2.45, Math.cos(0) * 2.45];
  stone.add(new THREE.CylinderGeometry(0.42, 0.36, 0.3, 9), WOOD, tx, HUB_TOP + 0.15, tz).add(new THREE.SphereGeometry(0.15, 8, 6), '#2f8f88', tx - 0.1, HUB_TOP + 0.42, tz);
  stone.add(new THREE.CylinderGeometry(0.06, 0.05, 0.1, 7), '#fff3d6', tx + 0.18, HUB_TOP + 0.35, tz + 0.06).add(new THREE.CylinderGeometry(0.06, 0.05, 0.1, 7), '#e9a23b', tx + 0.1, HUB_TOP + 0.35, tz - 0.2);
  solids.push({ x: tx, z: tz, r: 0.35 });

  // ---------- paths ----------
  doors.forEach((d, i) => {
    const world = worlds[i], turn = d.facing, [ux, uz] = [d.x / ring, d.z / ring];
    const at = (out, across) => [ux * out + Math.cos(turn) * across, uz * out - Math.sin(turn) * across];
    if (world) {
      const [mx, mz] = at((HUB + ring - 2.3) / 2, 0);
      stone.box('#b9a27c', 2.5, 0.1, ring - 2.3 - HUB, mx, -0.02, mz, { turn });
      // laid stone with a run of coloured tiles that lights up towards the door
      const accent = new THREE.Color(world.color), end = ring - 2.4;
      const room = t => t * Math.PI / slots; // half the gap to the next path, which narrows towards the middle
      for (let t = HUB + 0.38, row = 0; t < end; t += 0.7, row++) {
        const split = row % 2 ? [-0.72, 0.72] : [-0.95, 0.95];
        for (const across of split) {
          if (Math.abs(across) + 0.3 > room(t)) continue;
          const wide = row % 2 ? 1.12 : 0.66, [x, z] = at(t, across);
          stone.box(paving[Math.floor(random() * 5)], wide, 0.14, 0.62, x, -0.005 + random() * 0.015, z, { turn: turn + (random() - 0.5) * 0.05 });
        }
        if (!(row % 2)) for (const across of [-0.36, 0.36]) { const [x, z] = at(t, across); stone.box(STONE_DARK, 0.4, 0.13, 0.6, x, 0, z, { turn }); }
        const [x, z] = at(t, 0);
        inlay.box(accent, 0.24, 0.15, 0.4, x, 0.008, z, { turn });
      }
      // its colour also marks the edge of the fire circle
      for (let k = -2; k <= 2; k++) {
        const a = -turn + k * 0.075, r = HUB - 0.28;
        inlay.box(accent, 0.4, 0.05, 0.22, Math.sin(a) * r, HUB_TOP + 0.002, -Math.cos(a) * r, { turn: -a });
      }
      // low lamps either side
      const warm = accent.clone().lerp(new THREE.Color('#ffe9b8'), 0.55);
      for (let t = HUB + 1.6; t < end; t += 2.5) for (const side of [-1.62, 1.62]) {
        if (room(t) < 1.9) continue;
        const [x, z] = at(t, side);
        stone.box(INK, 0.13, 0.5, 0.13, x, 0.25, z, { turn }).box(INK, 0.24, 0.05, 0.24, x, 0.7, z, { turn });
        glow.box(warm, 0.16, 0.17, 0.16, x, 0.59, z, { turn });
      }
    } else {
      // stepping stones, for now
      for (let t = HUB + 0.9; t < ring - 1.2; t += 1.2) {
        const [x, z] = at(t, (random() - 0.5) * 0.6), w = 0.9 + random() * 0.5;
        stone.add(new THREE.CylinderGeometry(0.5, 0.54, 0.12, 6), paving[Math.floor(random() * 5)], x, 0, z, { turn: random() * 3, scale: [w, 1, 0.8] });
      }
    }
  });

  // ---------- a string of lights round the circle ----------
  // The poles stand between the doors and close to them, so they don't cross the signs as you look around from the middle.
  const every = Math.max(1, Math.round(slots / 9)), poles = [], TALL = 7.2;
  for (let i = 0; i < slots; i += every) {
    const a = ((i + 0.5) / slots) * Math.PI * 2, r = ring - 3;
    if (bay(a) < 0.5) poles.push([Math.sin(a) * r, TALL, -Math.cos(a) * r]);
  }
  const bulbs = [];
  poles.forEach((p, i) => {
    stone.add(new THREE.CylinderGeometry(0.055, 0.09, TALL + 0.1, 6), WOOD, p[0], TALL / 2, p[2]).add(new THREE.SphereGeometry(0.11, 7, 5), '#ffc83d', p[0], TALL + 0.1, p[2]);
    solids.push({ x: p[0], z: p[2], r: 0.12 });
    const q = poles[(i + 1) % poles.length], N = 13;
    let last = p;
    for (let k = 1; k <= N; k++) {
      const t = k / N, here = [p[0] + (q[0] - p[0]) * t, TALL - Math.sin(t * Math.PI) * 0.8, p[2] + (q[2] - p[2]) * t];
      stone.bar(INK, 0.025, last, here);
      if (k < N) bulbs.push([here[0], here[1] - 0.13, here[2]]);
      last = here;
    }
  });
  const lamps = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.095, 1), new THREE.ShaderMaterial({
    uniforms: { time },
    vertexShader: 'uniform float time; varying float lit; void main(){ vec4 c = modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.); lit = .86 + .14 * sin(time * 1.6 + c.x * 3. + c.z * 5.); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying float lit; void main(){ gl_FragColor = vec4(vec3(1., .94, .72) * lit, 1.); }',
  }), bulbs.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s3 = new THREE.Vector3();
  bulbs.forEach((b, i) => lamps.setMatrixAt(i, m4.makeTranslation(...b)));
  scene.add(lamps);

  // ---------- jetty and boat ----------
  const out = (o, c) => [Math.sin(jetty) * o + Math.cos(jetty) * c, -Math.cos(jetty) * o + Math.sin(jetty) * c];
  for (let o = jettyFrom; o < jettyTo; o += 0.42) {
    const [x, z] = out(o + 0.2, 0);
    stone.box(['#c39763', '#b98b5e', '#cfa873'][Math.floor(random() * 3)], JETTY_HALF * 2 + random() * 0.14, 0.1, 0.37, x, JETTY_TOP - 0.05, z, { turn: -jetty + (random() - 0.5) * 0.03 });
  }
  for (let o = jettyFrom + 1; o <= jettyTo; o += (jettyTo - jettyFrom - 1.2) / 4) for (const side of [-1, 1]) {
    const [x, z] = out(o, side * (JETTY_HALF + 0.02));
    stone.add(new THREE.CylinderGeometry(0.1, 0.12, 3.6, 7), WOOD, x, -1.1, z).add(new THREE.CylinderGeometry(0.125, 0.125, 0.08, 7), '#fbf3e2', x, 0.68, z);
  }
  for (const side of [-1, 1]) {
    const [x, z] = out(jettyTo - 0.2, side * (JETTY_HALF + 0.02));
    stone.box(INK, 0.06, 1.1, 0.06, x, 1.2, z).box(INK, 0.3, 0.05, 0.3, x, 1.95, z);
    glow.box('#ffdf9a', 0.2, 0.26, 0.2, x, 1.78, z);
  }
  for (const side of [-0.55, 0.55]) { const [x, z] = out(jettyTo - 0.18, side); seats.push({ x, z, turn: Math.PI - jetty, height: JETTY_TOP + 0.02 }); }

  const boat = new Bake(), rib = new THREE.Shape([[-0.62, 0.42], [0.62, 0.42], [0.36, -0.2], [-0.36, -0.2]].map(([x, y]) => new THREE.Vector2(x, y)));
  boat.add(new THREE.ExtrudeGeometry(rib, { depth: 2.3, bevelEnabled: false }), '#2f8f88', 0, 0, -1.15);
  boat.add(new THREE.ConeGeometry(0.66, 1, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2), '#2f8f88', 0, 0.16, 1.6, { scale: [0.94, 0.62, 1] });
  boat.box('#5d4635', 1, 0.03, 2.1, 0, 0.43, 0).box('#fbf3e2', 0.09, 0.09, 2.4, 0.62, 0.45, 0).box('#fbf3e2', 0.09, 0.09, 2.4, -0.62, 0.45, 0);
  for (const z of [-0.6, 0.4]) boat.box(TIMBER, 1.2, 0.07, 0.32, 0, 0.5, z);
  boat.bar(TIMBER, 0.06, [-0.5, 0.56, -1], [0.45, 0.62, 1.3]);
  const rowing = boat.mesh(solid);
  const [bx, bz] = out(jettyTo - 3.4, JETTY_HALF + 1.05);
  rowing.position.set(bx, -1.62, bz); rowing.rotation.y = Math.PI - jetty + 0.12;
  scene.add(rowing);

  // driftwood to sit on, by the water
  for (const side of [-1, 1]) {
    const a = jetty + side * 0.17, r = ring + 5, x = Math.sin(a) * r, z = -Math.cos(a) * r, y = land(x, z), turn = Math.PI - a;
    stone.add(new THREE.CylinderGeometry(0.24, 0.3, 2, 8).rotateZ(Math.PI / 2), '#cbb59a', x, y + 0.2, z, { turn });
    for (const s of [-0.5, 0.5]) {
      const seat = { x: x + Math.cos(turn) * s, z: z - Math.sin(turn) * s };
      seats.push({ ...seat, turn, height: y + 0.38 }); solids.push({ ...seat, r: 0.36 });
    }
  }

  // ---------- what grows ----------
  const trunks = new Bake(), leaves = new Bake();
  const shade = c => { c.multiplyScalar(0.9 + random() * 0.2); };
  const tree = (x, z, size, kind) => {
    const y = land(x, z), lean = (random() - 0.5) * 0.12;
    trunks.from(x, y, z, random() * 6, size); leaves.base.copy(trunks.base);
    if (kind === 'pine') {
      trunks.add(new THREE.CylinderGeometry(0.1, 0.17, 1.3, 6), '#7a563c', 0, 0.6, 0);
      const color = random() < 0.5 ? '#3f7a5c' : '#4a8560';
      for (let i = 0; i < 4; i++) leaves.add(new THREE.ConeGeometry(1.02 - i * 0.2, 1.25, 8), color, lean * i, 1.35 + i * 0.68, 0, { turn: i, paint: shade });
      return;
    }
    trunks.add(new THREE.CylinderGeometry(0.13, 0.24, 1.8, 6), WOOD, 0, 0.85, 0, { roll: lean });
    trunks.bar(WOOD, 0.1, [0, 1.2, 0], [0.55, 1.9, 0.1]).bar(WOOD, 0.09, [0, 1.35, 0], [-0.45, 2, -0.2]);
    const color = { oak: ['#5d9152', '#6fa04e', '#4c8558'], gold: ['#e0a23f', '#d98b36', '#e8b551'], pink: ['#eeb0b4', '#e79aa8', '#f5c9c2'] }[kind];
    for (const [bx, by, bz, r] of [[0, 2.5, 0, 0.98], [0.68, 2.1, 0.2, 0.68], [-0.62, 2.2, -0.2, 0.7], [0.1, 2.15, 0.66, 0.6], [0.12, 3.15, -0.12, 0.66]]) {
      leaves.add(new THREE.IcosahedronGeometry(r * (0.9 + random() * 0.2), 1), color[Math.floor(random() * 3)], bx, by, bz, { turn: random() * 3, scale: [1, 0.86, 1], paint: shade });
    }
  };
  const kinds = ['oak', 'pink', 'pine', 'gold', 'oak', 'pine'];
  const onLand = (a, r) => r < edgeAt(a) - 0.9;
  doors.forEach((_, i) => {
    const mid = ((i + 0.5) / slots) * Math.PI * 2, b = bay(mid);
    const put = (a, r, size, kind) => {
      const x = Math.sin(a) * r, z = -Math.cos(a) * r;
      if (!onLand(a, r) || bay(a) > 0.4) return;
      tree(x, z, size, kind); solids.push({ x, z, r: 0.32 * size });
    };
    if (b > 0.4) return;
    const jitter = () => (random() - 0.5) * 0.06, kind = kinds[i % kinds.length];
    put(mid + jitter(), ring + 2.4 + random(), 1.15 + random() * 0.4, kind);
    put(mid + 0.12 + jitter(), ring + 3.9 + random() * 0.6, 0.9 + random() * 0.4, kinds[(i + 2) % kinds.length]);
    if (i % 2) put(mid - 0.13 + jitter(), ring + 3.7 + random() * 0.6, 0.8 + random() * 0.4, 'pine');
  });
  trunks.from();
  // rounded bushes and boulders at the foot of the knolls
  for (let i = 0; i < slots * 5; i++) {
    const a = ((Math.floor(i / 5) + 0.5 + (random() - 0.5) * 0.42) / slots) * Math.PI * 2, r = ring + 0.2 + random() * 5;
    const x = Math.sin(a) * r, z = -Math.cos(a) * r, y = land(x, z), size = 0.32 + random() * 0.36;
    if (!onLand(a, r) || Math.abs(along(x, z).across) < 2.6 && bay(a) > 0.01 || solids.some(s => Math.hypot(s.x - x, s.z - z) < s.r + size + 0.2)) continue;
    leaves.from();
    if (i % 5 === 0 || bay(a) > 0.3) trunks.add(new THREE.DodecahedronGeometry(size), i % 2 ? ROCK : '#b5a491', x, y + size * 0.25, z, { turn: random() * 3, tilt: random(), scale: [1.2, 0.8, 1] });
    else for (let k = 0; k < 3; k++) leaves.add(new THREE.IcosahedronGeometry(size * (1 - k * 0.18), 1), ['#6b9c4f', '#5a8f55', '#7fa953'][k], x + (random() - 0.5) * size * 1.5, y + size * 0.4, z + (random() - 0.5) * size * 1.5, { scale: [1, 0.8, 1], paint: shade });
    if (size > 0.45) solids.push({ x, z, r: size * 0.7 });
  }
  scene.add(trunks.mesh(solid), leaves.mesh(swaying(1, 0.022, { vertexColors: true })));

  // grass and flowers, kept off the paths and steps
  const clear = (x, z) => {
    const r = Math.hypot(x, z), a = Math.atan2(x, -z);
    if (r < HUB + 0.7 || r > edgeAt(a) - 0.4 || bay(a) * smooth(ring - 1, ring + 1.5, r) > 0.25) return false;
    return doors.every((d, i) => {
      const s = Math.sin(d.facing), c = Math.cos(d.facing), through = (x - d.x) * s + (z - d.z) * c, across = Math.abs((x - d.x) * c - (z - d.z) * s);
      return through < -2 || through > ring || across > (through < 2.6 ? 3.3 : worlds[i] ? 1.85 : 0.9);
    });
  };
  const scatter = (geometry, material, count, colors, clump, low, high) => {
    const spots = [];
    for (let tries = 0; spots.length < count && tries < count * 6; tries++) {
      const a = random() * Math.PI * 2, r = Math.sqrt(random()) * (radius + 2), cx = Math.sin(a) * r, cz = -Math.cos(a) * r;
      for (let k = 0; k < clump && spots.length < count; k++) {
        const x = cx + (random() - 0.5) * clump * 0.24, z = cz + (random() - 0.5) * clump * 0.24;
        if (clear(x, z)) spots.push([x, land(x, z), z]);
      }
    }
    const m = new THREE.InstancedMesh(geometry, material, spots.length), tone = new THREE.Color();
    let color = colors[0];
    spots.forEach(([x, y, z], i) => {
      if (i % clump === 0) color = colors[Math.floor(random() * colors.length)];
      m.setMatrixAt(i, m4.compose(v.set(x, y, z), q.setFromAxisAngle(up, random() * 6), s3.setScalar(low + random() * (high - low))));
      m.setColorAt(i, tone.set(color).multiplyScalar(0.9 + random() * 0.2));
    });
    m.receiveShadow = true;
    scene.add(m);
  };
  // a tuft is five blades, a flower is a stalk and a head
  const tuft = new Bake();
  for (let i = 0; i < 5; i++) tuft.add(new THREE.ConeGeometry(0.045, 0.42 - (i % 3) * 0.09, 3), '#ffffff', Math.sin(i * 1.26) * 0.09, 0.18, Math.cos(i * 1.26) * 0.09, { tilt: Math.cos(i * 1.26) * 0.3, roll: -Math.sin(i * 1.26) * 0.3 });
  scatter(tuft.geometry(), swaying(0, 0.13), Math.round(radius * 110), ['#86ad50', '#98ba5c', '#7ba34c', '#b9bd62'], 8, 0.45, 1.05);
  const stalk = new Bake().add(new THREE.ConeGeometry(0.022, 0.34, 3), '#5f8f45', 0, 0.16, 0).add(new THREE.IcosahedronGeometry(0.075, 0), '#ffffff', 0, 0.35, 0, { scale: [1, 0.7, 1] });
  scatter(stalk.geometry(), swaying(0, 0.13, { vertexColors: true }), Math.round(radius * 26), ['#ffd45c', '#fff3e0', '#f08a6b', '#b48ad0', '#ef9db4', '#86a9e0'], 9, 0.7, 1.3);

  // ---------- fire ----------
  const flame = new THREE.LatheGeometry([[0, 0], [0.42, 0.12], [0.5, 0.36], [0.4, 0.72], [0.22, 1.12], [0.08, 1.42], [0, 1.6]].map(([x, y]) => new THREE.Vector2(x, y)), 12);
  const fire = new THREE.Group();
  [['#e8502a', 1, 0.85], ['#fb9b2c', 0.74, 0.9], ['#ffe27a', 0.45, 1]].forEach(([color, size, opacity], i) => {
    const m = new THREE.Mesh(flame, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { time, color: { value: new THREE.Color(color) } },
      vertexShader: `uniform float time; varying float h; varying float rim;
        void main(){
          vec3 q = position; h = q.y / 1.6;
          float a = atan(q.z, q.x);
          q.xz *= 1. + sin(a * 3. + time * ${(4 + i * 1.3).toFixed(1)} - q.y * 5.) * .22 * (.3 + h);
          q.x += sin(time * 5.3 + q.y * 3.4 + ${i}.) * .17 * h; q.z += cos(time * 4.1 + q.y * 3. + ${i}.) * .15 * h;
          q.y *= 1. + sin(time * 8.7 + ${i}.7) * .09 + sin(time * 5.1) * .08;
          vec4 v4 = modelViewMatrix * vec4(q, 1.);
          rim = abs(dot(normalize(normalMatrix * normal), normalize(-v4.xyz)));
          gl_Position = projectionMatrix * v4;
        }`,
      fragmentShader: `uniform vec3 color; varying float h; varying float rim;
        void main(){ gl_FragColor = vec4(mix(color, color * vec3(1., .7, .45), h), smoothstep(.05, .5, rim) * (1. - h * .55) * ${opacity.toFixed(2)});
          #include <colorspace_fragment>
        }`,
    }));
    m.scale.setScalar(size); m.renderOrder = i + 1;
    fire.add(m);
  });
  fire.position.y = HUB_TOP + 0.18;
  scene.add(fire);
  const warmth = new THREE.PointLight('#ff9a4a', 26, 13, 1.7);
  warmth.position.y = 1.5;
  scene.add(warmth);

  // sparks over the fire, and seeds drifting across the grass
  const drift = (count, vertex, color) => {
    const seed = [];
    for (let i = 0; i < count; i++) seed.push(random(), random(), random(), random());
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 4));
    const p = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time },
      vertexShader: `attribute vec4 seed; uniform float time; varying float a; void main(){ vec3 q; float s; ${vertex}
        vec4 e = modelViewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * e; gl_PointSize = clamp(s * projectionMatrix[1][1] / -e.z, 1., 14.); }`,
      fragmentShader: `varying float a; void main(){ gl_FragColor = vec4(${color}, smoothstep(.5, .12, length(gl_PointCoord - .5)) * a); }`,
    }));
    p.frustumCulled = false;
    scene.add(p);
  };
  drift(34, `float t = fract(time * (.16 + seed.w * .16) + seed.x);
    q = vec3(sin(seed.y * 6.3 + time * .9 + t * 4.) * (.18 + t * .7), .7 + t * 4.2, cos(seed.z * 6.3 + time * .7 + t * 3.) * (.18 + t * .7));
    a = smoothstep(0., .1, t) * (1. - t); s = 26. + seed.w * 26.;`, '1., .68, .3');
  drift(120, `float r = sqrt(seed.x) * ${radius.toFixed(1)}, w = seed.y * 6.283 + time * .012 * (1. + seed.z);
    q = vec3(sin(w) * r + sin(time * .3 + seed.z * 9.) * 1.2, .5 + seed.w * 3.4 + sin(time * .5 + seed.x * 40.) * .4, cos(w) * r + cos(time * .24 + seed.w * 9.) * 1.2);
    a = .28 + .3 * sin(time * .8 + seed.z * 30.); s = 22. + seed.z * 20.;`, '1., .9, .62');

  // ---------- one mesh each for stone, lamps and the lit tiles ----------
  scene.add(stone.mesh(), glow.mesh(shining, false));
  if (inlay.position.length) {
    scene.add(new THREE.Mesh(inlay.geometry(), new THREE.ShaderMaterial({
      vertexColors: true, uniforms: { time },
      vertexShader: 'varying vec3 c, w; void main(){ c = color; w = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float time; varying vec3 c, w;
        void main(){
          float t = fract(length(w.xz) * .085 - time * .3), pulse = smoothstep(.0, .12, t) * smoothstep(.55, .12, t);
          gl_FragColor = vec4(mix(c * .8, mix(c, vec3(1., .95, .8), .6), pulse), 1.);
          #include <colorspace_fragment>
        }`,
    })));
  }

  return {
    solids, seats, floor,
    update(now) {
      time.value = wind.value = now;
      horizon.update(now);
      warmth.intensity = 26 + Math.sin(now * 13) * 2.4 + Math.sin(now * 7.3) * 2.6;
      rowing.position.y = -1.62 + Math.sin(now * 1.1) * 0.07;
      rowing.rotation.z = Math.sin(now * 0.9) * 0.05;
      rowing.rotation.x = Math.sin(now * 0.7 + 1) * 0.025;
    },
  };
}
