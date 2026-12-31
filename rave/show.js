// The show: owns the scene, swaps rooms, and decides what the lasers, lights and fire do from one beat to the next.
import * as THREE from '../lobby/vendor/three.js';
import { skin, bulbs, reflections, TAU, clamp, mix, smooth, seeded } from './parts.js';
import { Beams, Sheets, Jets, Sparks, Confetti } from './rig.js';
import { buildDome, RADIUS } from './dome.js';
import { buildCrowd } from './crowd.js';
import * as foundry from './venues/foundry.js';
import * as carnival from './venues/carnival.js';
import * as deep from './venues/deep.js';

export const ROOMS = {
  foundry: { ...foundry, name: 'The Foundry', blurb: 'Iron giants, hammers and a roof full of fire' },
  carnival: { ...carnival, name: 'Night Carnival', blurb: 'Clockwork animals under a folding big top' },
  deep: { ...deep, name: 'The Deep', blurb: 'Whales, a kraken and a drowned temple' },
};
/** Where a web video goes when the browser won't let the dome read its picture. */
export const SCREEN = { width: 34, height: 19.125, x: 0, y: 12.6, z: -31 };
const EMITTERS = 16, EACH = 7, EYES = 16, HUB = 12, RING = 28, TRUSS = 24;

export function buildShow(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#000000');
  const val = v => ({ value: v });
  const u = Object.fromEntries(['time', 'beat', 'bar', 'kick', 'low', 'mid', 'high', 'energy', 'build', 'drop', 'brk', 'black', 'flash', 'filmOn'].map(k => [k, val(0)]));
  Object.assign(u, { tall: val(900), filmAspect: val(16 / 9), film: val(null), colA: val(new THREE.Color()), colB: val(new THREE.Color()), colC: val(new THREE.Color()) });

  const hemi = new THREE.HemisphereLight('#ffffff', '#222222', 0.4);
  const wash = [0, 1, 2, 3].map(i => { const l = new THREE.PointLight('#ffffff', 60, 60, 1.05), a = (i + 0.5) / 4 * TAU; l.position.set(Math.sin(a) * 17, 3.2, -Math.cos(a) * 17); scene.add(l); return l; });
  const firelight = new THREE.PointLight('#ff8a3a', 0, 80, 1); firelight.position.set(0, 7, 0);
  scene.add(hemi, firelight);

  const lasers = new Beams(scene, u, EMITTERS * EACH + EYES + HUB, true), spots = new Beams(scene, u, RING + TRUSS, false), sheets = new Sheets(scene, u, 8);
  const flames = new Jets(scene, u, 32, false, ['#ffffff', '#ff8a1e', '#e02a04']), smoke = new Jets(scene, u, 24, true, ['#ffffff', '#ffffff', '#ffffff']);
  smoke.ramp.hot.value.setScalar(0.85); smoke.ramp.body.value.setScalar(0.3);
  const sparks = new Sparks(scene, u);
  const around = (n, r, y, off = 0) => Array.from({ length: n }, (_, i) => { const a = (i + off) / n * TAU; return new THREE.Vector3(Math.sin(a) * r, y, -Math.cos(a) * r); });
  const nozzles = around(16, 25.2, 0.2, 0.5), jetsAt = around(16, 23.6, 0.2), emitters = around(EMITTERS, 27.5, 5.2, 0.5), ring = around(RING, 26.5, 0.4), truss = around(TRUSS, 21, 24.5);
  nozzles.forEach((p, i) => flames.place(i, p.x, p.y, p.z)); around(8, 3.6, 0.2, 0.5).forEach((p, i) => { flames.place(16 + i, p.x, p.y, p.z); smoke.place(16 + i, p.x, p.y, p.z); }); jetsAt.forEach((p, i) => smoke.place(i, p.x, p.y, p.z));

  // The lights overhead hang from a ring, and the ones round the edge sit in dark tubs.
  const iron = new THREE.MeshStandardMaterial({ color: '#17171b', roughness: 0.5, metalness: 0.8 });
  for (const [r, y] of [[20.4, 25], [21.6, 25], [21, 26]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.09, 6, 96).rotateX(Math.PI / 2), iron); t.position.y = y; scene.add(t); }
  const can = new THREE.CylinderGeometry(0.34, 0.42, 0.8, 12), cans = new THREE.InstancedMesh(can, iron, RING + TRUSS + EMITTERS), m4 = new THREE.Matrix4();
  [...ring, ...truss, ...emitters].forEach((p, i) => cans.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z))); scene.add(cans);
  const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.14, 5, 8), iron, EMITTERS); emitters.forEach((p, i) => pole.setMatrixAt(i, m4.makeTranslation(p.x, 2.5, p.z))); scene.add(pole);

  const rooms = new Map();
  let room = null, crowd = null, litAt = -99;
  const place = (group, thing, deg, r, y = 0) => { const a = deg / 360 * TAU; thing.position.set(Math.sin(a) * r, y, -Math.cos(a) * r); thing.rotation.y = Math.atan2(-thing.position.x, -thing.position.z); group.add(thing); return thing.position; };

  function open(id) {
    if (rooms.has(id)) return rooms.get(id);
    const R = ROOMS[id], look = skin(R.skinOf), bulb = bulbs(u, { a: R.colors.bulbs[0], b: R.colors.bulbs[1] });
    const holder = new THREE.Group(); holder.visible = false; scene.add(holder);
    look.material.envMap = reflections(renderer, R.lamps);
    const made = R.build({ material: look.material, bulb, place, shared: u });
    holder.add(made.group);
    buildDome(holder, u, R.sky, R.ground);
    const confetti = new Confetti(holder, u, R.colors.confetti);
    const col = Object.fromEntries(['laser', 'spots', 'confetti'].map(k => [k, R.colors[k].map(c => new THREE.Color(c))]));
    crowd ??= buildCrowd(scene, u, made.clear);
    const r = { id, R, look, holder, made, confetti, col };
    rooms.set(id, r);
    return r;
  }
  function enter(id) {
    if (room?.id === id) return;
    const next = open(id);
    if (room) room.holder.visible = false;
    room = next; room.holder.visible = true;
    const c = room.R.colors;
    u.colA.value.set(c.a); u.colB.value.set(c.b); u.colC.value.set(c.c);
    hemi.color.set(c.sky); hemi.groundColor.set(c.ground);
    flames.paint(c.fire); firelight.color.set(c.fire[1]); sparks.u.spark.value.set(c.c).lerp(new THREE.Color('#ffd9a0'), 0.4);
    crowd.u.rim.value.set(c.a);
  }

  // ---------- fire and friends ----------
  const now = () => u.time.value, away = new THREE.Vector3();
  const light = (i, height = 10, seconds = 0.5, delay = 0) => { flames.light(i % 16, now() + delay, seconds, height, height * 0.24); litAt = Math.max(litAt, now() + delay); };
  const fx = {
    flames(height = 13) { for (let i = 0; i < 16; i++) light(i, height, 0.75); for (let i = 16; i < 24; i++) flames.light(i, now(), 0.5, 5, 1.1); },
    chase() { for (let i = 0; i < 16; i++) light(i, 10, 0.25, i * 0.055); },
    sparks(seconds = 3) { nozzles.forEach((p, i) => { if (i % 2 === 0) sparks.fountain(i / 2, p, now(), now() + seconds, 17); }); around(6, 3.7, 0.2).forEach((p, i) => sparks.fountain(8 + i, p, now(), now() + seconds, 11)); },
    smoke() { for (let i = 0; i < 16; i++) smoke.light(i, now(), 0.9, 11, 2.6); for (let i = 16; i < 24; i++) smoke.light(i, now(), 0.7, 6, 1.4); },
    fireworks(count = 7) { for (let i = 0; i < count; i++) { const a = (i / count + Math.random() * 0.1) * TAU, r = 14 + Math.random() * 12; sparks.burst({ x: Math.sin(a) * r, y: 21 + Math.random() * 13, z: -Math.cos(a) * r }, now() + i * 0.16, room.R.colors.confetti[i % room.R.colors.confetti.length]); } },
    confetti() { room.confetti.start.value = now(); },
  };
  const rig = { sparks, breathe(i, at, way, seconds, height, width) { const k = 24 + (i % 8); flames.place(k, at.x, at.y, at.z, way.x, way.y, way.z); flames.light(k, now(), seconds, height, width); litAt = now(); } };

  function beats(s) {
    if (s.changed && s.section === 'drop') { fx.flames(17); fx.fireworks(9); fx.smoke(); fx.sparks(4); fx.confetti(); return; }
    if (s.changed && s.section === 'break') { fx.smoke(); return; }
    if (!s.hit) return;
    const i = Math.floor(s.into);
    if (s.section === 'drop') {
      if (i % 32 === 0 && i) { fx.flames(16); fx.fireworks(8); fx.confetti(); } else if (i % 16 === 0) { fx.flames(12); fx.fireworks(4); } else if (i % 16 === 8) fx.chase(); else if (i % 16 === 12) fx.smoke();
      else if (i % 2 === 0) for (const k of [0, 8]) light(k + i / 2, 9, 0.22); else if (i % 16 > 12) for (let k = i % 2; k < 16; k += 2) light(k, 7, 0.16);
      if (i % 16 === 4) fx.sparks(2.5);
    } else if (s.section === 'groove' && i % 8 === 0) for (const k of [0, 4, 8, 12]) light(k + (i / 8) % 4, 7, 0.28);
    else if (s.section === 'build') { if (s.left <= 9 && s.left > 8) fx.sparks(3.6); if (s.build > 0.5 && i % 4 === 0) smoke.light((i * 3) % 16, now(), 0.4, 9, 2); }
  }

  // ---------- lasers and spotlights ----------
  const dir = new THREE.Vector3(), end = new THREE.Vector3(), a3 = new THREE.Vector3(), b3 = new THREE.Vector3(), white = new THREE.Color('#ffffff'), tint = new THREE.Color();
  const reach = (from, d) => { // where a beam meets the dome, or the floor
    const b = from.dot(d), c = from.lengthSq() - (RADIUS - 0.5) ** 2; let t = -b + Math.sqrt(b * b - c);
    if (d.y < -0.001) t = Math.min(t, -from.y / d.y);
    return end.copy(from).addScaledVector(d, t);
  };
  const face = (from, turn, up, out = dir) => { const a = Math.atan2(-from.x, -from.z) + turn; return out.set(Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up)); };
  const LASER = [
    (e, k, i, s) => face(e, k * 0.95, 0.10 + 0.32 * (0.5 + 0.5 * Math.sin(s.beat * Math.PI / 4 + i * Math.PI / 2))),                                    // fans that breathe up and down
    (e, k, i, s) => { const t = emitters[(i + 5 + Math.round(k * 3) + EMITTERS) % EMITTERS]; return dir.set(t.x, 9 + 7 * Math.sin(s.beat * Math.PI / 8 + i), t.z).sub(e).normalize(); }, // a web across the room
    (e, k, i, s) => face(e, Math.cos(k * Math.PI + s.beat * Math.PI / 4) * 0.34, 0.52 + Math.sin(k * Math.PI + s.beat * Math.PI / 4) * 0.34),             // turning cones
    (e, k, i, s) => { const w = s.beat * Math.PI / 8; return dir.set(Math.sin(w) * 5 + k * 3, 24 + k * 5, Math.cos(w) * 5).sub(e).normalize(); },           // everything to one point
    (e, k, i, s) => face(e, Math.sin(s.beat * Math.PI / 4 + i * 0.4) * 0.7 + k * 0.12, 0.2 + (k + 1) * 0.36),                                            // sweeping curtains
  ];
  function lights(s) {
    const c = room.col, bar = Math.floor(s.beat / 4), live = s.playing ? 1 : 0;
    const which = s.section === 'build' ? 3 : [0, 4, 1, 2][Math.floor(bar / 4) % 4], move = LASER[which];
    const power = live * (s.section === 'break' ? 0.0 : s.section === 'intro' ? 0.12 : s.section === 'build' ? 0.15 + s.build * 0.65 : s.section === 'drop' ? 0.72 : 0.5);
    const sixteenth = Math.floor(s.beat * 4);
    for (let i = 0; i < EMITTERS; i++) for (let j = 0; j < EACH; j++) {
      const n = i * EACH + j, k = (j / (EACH - 1)) * 2 - 1;
      let on = s.section === 'drop' ? (bar % 4 === 3 ? ((sixteenth + i) % 4 < 2 ? 1.2 : 0.08) : 0.55 + s.kick * 0.7) : s.section === 'build' ? ((sixteenth + i * 3) % 8 < 2 + s.build * 6 ? 1 : 0.1) : (bar + i) % 2 ? 0.75 : 0.18;
      if (s.section === 'groove' && j % 2) on *= 0.35;
      on *= power * (0.75 + 0.5 * s.high);
      if (on < 0.02) { lasers.off(n); continue; }
      move(emitters[i], k, i, s);
      lasers.set(n, emitters[i], reach(emitters[i], dir), c.laser[(i + (s.section === 'drop' ? Math.floor(s.beat / 8) : 0)) % c.laser.length], on, 0.035, 0.06);
    }
    // The statues watch you: a laser from each eye.
    const eyes = room.made.eyes;
    for (let i = 0; i < EYES; i++) {
      const n = EMITTERS * EACH + i, on = i < eyes.length ? (s.section === 'drop' ? 1.5 : s.section === 'build' ? s.build * 1.2 : s.section === 'break' ? 0.35 : 0) * live : 0;
      if (on < 0.02) { lasers.off(n); continue; }
      eyes[i].getWorldPosition(a3); if (a3.y < 0.5) { lasers.off(n); continue; }
      const pair = i >> 1, w = s.beat * Math.PI / 8 + pair * 1.7; dir.set(Math.sin(w) * 9, 4 + 7 * Math.sin(w * 0.7) ** 2, Math.cos(w * 1.3) * 9).sub(a3); dir.x += (i % 2 - 0.5) * 2; dir.normalize();
      lasers.set(n, a3.clone(), reach(a3, dir), c.laser[(pair + 1) % c.laser.length], on, 0.05, 0.09);
    }
    for (let i = 0; i < HUB; i++) { // a crown of beams straight up from the booth
      const n = EMITTERS * EACH + EYES + i, a = i / HUB * TAU + s.beat * Math.PI / 16, open1 = s.section === 'drop' ? 0.35 + 0.35 * Math.sin(s.beat * Math.PI / 8) : s.section === 'break' ? 0.75 : 0.12;
      a3.set(Math.sin(a) * 3.2, 1.2, Math.cos(a) * 3.2); dir.set(Math.sin(a) * open1, 1, Math.cos(a) * open1).normalize();
      const on = live * (s.section === 'drop' ? 0.35 + 0.8 * s.kick : s.section === 'break' ? 0.16 : s.section === 'build' ? s.build * 0.8 : 0.2);
      if (on < 0.02) lasers.off(n); else lasers.set(n, a3, reach(a3, dir), i % 3 ? c.laser[1] : tint.copy(c.laser[0]).lerp(white, 0.4), on, 0.03, 0.06);
    }
    lasers.send();

    const soft = 0.12 + s.energy * 0.6;
    for (let i = 0; i < RING; i++) {
      const w = s.beat * Math.PI / 8 + i / RING * TAU * 2, up = s.section === 'build' ? mix(0.5, 1.35, s.build) : 0.75 + 0.45 * Math.sin(w), turn = Math.sin(w * 0.5 + i) * 0.5;
      face(ring[i], turn, up); end.copy(ring[i]).addScaledVector(dir, 44);
      const hit = s.section === 'drop' ? ((s.n + i) % 2 ? 0.25 + s.kick * 0.7 : 0.35) : s.section === 'break' ? 0.22 : 0.3 * soft * 2;
      spots.set(i, ring[i], end, c.spots[i % c.spots.length], (hit * live + 0.05) * 0.3, 0.22, 3);
    }
    for (let i = 0; i < TRUSS; i++) {
      const w = s.beat * Math.PI / 4 + i / TRUSS * TAU, r = s.section === 'break' ? 3 : 9 + 6 * Math.sin(s.beat * Math.PI / 16);
      end.set(Math.sin(w * 0.5) * r + truss[i].x * 0.35, 0, Math.cos(w * 0.5) * r + truss[i].z * 0.35);
      const hit = s.section === 'break' ? 0.3 : s.section === 'drop' ? ((sixteenth + i) % 8 < 4 ? 0.62 : 0.2) : 0.3 * soft * 2;
      spots.set(RING + i, truss[i], end, c.spots[(i + bar) % c.spots.length], (hit * live + 0.04) * 0.34, 0.2, 2);
    }
    spots.send();

    for (let i = 0; i < sheets.count; i++) {
      const from = emitters[(i * 2 + 1) % EMITTERS], on = live * (s.section === 'break' ? 0.55 : s.section === 'drop' ? (bar % 8 > 3 ? 0.26 : 0) : s.section === 'groove' && bar % 8 > 5 ? 0.3 : 0);
      if (on < 0.02) { sheets.off(i); continue; }
      const w = s.beat * Math.PI / 16 + i * 0.8, up = 0.02 + 0.13 * (0.5 + 0.5 * Math.sin(w));
      face(from, -0.62, up + 0.05 * Math.sin(w * 1.7), a3); face(from, 0.62, up - 0.05 * Math.sin(w * 1.7), b3);
      sheets.set(i, from, a3, b3, c.laser[i % c.laser.length], on);
    }
    sheets.send();
  }

  const film = { on: false, texture: null, video: null };
  return {
    scene, u, enter, open, fx, rooms,
    get room() { return room?.id; }, get dj() { return room?.made.dj; }, get clear() { return room?.made.clear ?? []; },
    /** Put a video on the dome, or null to take it off. */
    screen(video) {
      if (video === film.video) return;
      film.texture?.dispose(); film.video = video; film.on = Boolean(video);
      if (video) { film.texture = new THREE.VideoTexture(video); film.texture.colorSpace = THREE.NoColorSpace; film.texture.generateMipmaps = false; u.film.value = film.texture; }
    },
    /** What shiny things reflect in this room. */
    get shine() { return room?.look.material.envMap; },
    get hasPicture() { return film.on; },
    /** s: from Ears. me: where you're standing. people: everyone the crowd makes way for, you first. lens: where you look from, if the crowd is in the way. cleared: true when the front needs to be empty for a video. cheer: 0 to 1. */
    update(s, me, { cleared = false, cheer = 0, soft = false, dim = 0, people = [], lens = null } = {}) {
      for (const k of ['time', 'beat', 'kick', 'low', 'mid', 'high', 'energy', 'build', 'drop', 'brk']) u[k].value = s[k];
      u.bar.value = s.beat / 4; u.black.value = Math.max(s.black, dim);
      const calm = soft ? 0.25 : 1; u.kick.value *= soft ? 0.45 : 1;
      u.flash.value = s.section === 'drop' && s.sinceDrop < 1.2 ? 0.8 * Math.exp(-s.sinceDrop * 6) * calm * (film.on ? 0.3 : 1) : 0;
      if (film.on) u.filmAspect.value = film.video.videoWidth / Math.max(1, film.video.videoHeight) || 16 / 9;
      u.filmOn.value += ((film.on ? 1 : 0) - u.filmOn.value) * Math.min(1, s.dt * 1.6);
      beats(s);
      room.made.update(s, rig, cleared);
      const lit = 1 - u.black.value, look = room.look.u, fire = Math.exp(-Math.max(0, s.time - litAt) * 3.2) * (s.time >= litAt ? 1 : 0);
      look.glowA.value = (0.35 + 1.5 * s.energy + 1.3 * u.kick.value * s.energy) * lit; look.glowB.value = (0.4 + 0.8 * s.energy + 2.6 * u.kick.value * s.energy + s.brk) * lit;
      look.rimPower.value = (0.28 + 0.65 * s.energy + 0.5 * u.kick.value * s.energy) * lit;
      room.look.material.envMapIntensity = (0.22 + 0.42 * s.energy + 0.35 * u.kick.value) * lit;
      hemi.intensity = (0.45 + 0.5 * s.energy) * lit; const c = room.col.spots;
      wash.forEach((l, i) => { l.color.copy(c[(i + Math.floor(s.beat / 4)) % c.length]); l.intensity = (24 + 34 * s.energy + 85 * u.kick.value * s.energy) * lit; });
      firelight.intensity = 190 * fire * lit;
      crowd.u.people.value.forEach((v, i) => { const p = people[i]; if (p) v.set(p.x, p.z, p.surf ? 0 : p.space, p.surf ? 1 : 0); else v.set(99, 99, 0, 0); }); crowd.u.lens.value.set(lens?.x ?? me.x, lens?.z ?? me.z);
      const hands = s.section === 'drop' ? 0.75 + 0.4 * s.kick : s.section === 'build' ? 0.15 + s.build * 0.8 : s.section === 'break' ? 0.12 : 0.2 * s.energy;
      crowd.u.hands.value += (clamp(hands + cheer * 0.5, 0, 1.2) - crowd.u.hands.value) * Math.min(1, s.dt * 5); crowd.u.lights.value = s.brk;
      lights(s);
    },
  };
}
