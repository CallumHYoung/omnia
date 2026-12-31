// The Deep. A drowned temple at the bottom of the sea: clockwork whales overhead, a kraken, jellyfish that pulse with the kick.
import * as THREE from '../../lobby/vendor/three.js';
import { Joint, Tendril, rbox, ball, drum, lathe, ring, limb, plate, smooth, clamp, mix, TAU, seeded } from '../parts.js';
import { ADD } from '../rig.js';
import { PODIUMS, dancer, stoneFace, booth } from '../figures.js';

export const colors = { a: '#10c8ff', b: '#2f5cff', c: '#b8ffe6', laser: ['#08ffb0', '#1490ff', '#b45cff'], spots: ['#35d8ff', '#4a78ff', '#8affd8', '#ff7ac8'], fire: ['#f0fff8', '#2affc0', '#0a4cff'], confetti: ['#8affe0', '#35b8ff', '#ffffff', '#ff8ad0'], bulbs: ['#a8fff0', '#ff8ad8'], sky: '#2f6078', ground: '#06242c' };
export const skinOf = { rim: '#3fd8ff', rough: 0.6, metal: 0.95, gloss: 0.26 };
export const lamps = [['#35d8ff', 8, 0, 9, 0, 9, 9], ['#2a5cff', 6, -9, 0, 0, 3, 9], ['#ff7ac8', 4, 9, -1, 3, 2, 6], ['#8affd8', 5, 0, -7, 5, 9, 3]];

export const sky = `
  float web(vec2 p, float t){ p = mod(p, TAU) - 250.; vec2 i = p; float c = 1.; for (int n = 0; n < 4; n++) { float k = t * (1. - 3.5 / float(n + 1)); i = p + vec2(cos(k - i.x) + sin(k + i.y), sin(k - i.y) + cos(k + i.x)); c += 1. / length(vec2(p.x / (sin(i.x + k) / .006), p.y / (cos(i.y + k) / .006))); }
    c = 1.17 - pow(c / 4., 1.4); return min(1.6, pow(abs(c), 8.)); }
  float shoal(vec2 p, float t, float dir){ p.x += t * dir; p.y += sin(p.x * .9 + t) * .35; vec2 i = floor(p), f = fract(p) - .5; float h = hash(i); f += (vec2(h, fract(h * 7.3)) - .5) * .4;
    float near = noise(i * .23 + vec2(t * .25, 0.)); if (near < .52) return 0.; f.x *= dir; float x = f.x * 2.6, y = f.y * 7.5; float body = 1. - (x * x + y * y) * 1.3; float tail = (1. - smoothstep(.0, .24, abs(x - .78) * 1.4)) * (1. - smoothstep(.0, .7, abs(y) - (x - .5) * 1.1)); return max(smoothstep(0., .12, body), smoothstep(.4, .6, tail)) * smoothstep(.52, .62, near); }
  vec3 sky(vec3 d){
    float el = asin(clamp(d.y, -1., 1.)) / 1.5708, az = atan(d.x, -d.z), r = 1. - el;
    vec3 c = mix(vec3(.002, .012, .03), vec3(.004, .10, .16), smoothstep(.0, 1., el)); c = mix(c, vec3(.03, .012, .10), .45 * (1. - el) * (.5 + .5 * sin(az * 2. + time * .1)));
    float lift = .3 + .7 * energy;
    // the surface, far above
    vec2 top = d.xz / (d.y + .22); float w = web(top * 5. + 3., time * .55 + beat * .12); c += vec3(.05, .42, .55) * w * smoothstep(.2, .95, el) * (.10 + .22 * lift + .55 * kick * energy);
    float rays = pow(noise(vec2(az * 7. + time * .12, 1.)) * noise(vec2(az * 15. - time * .2, 5.)), 1.4) * 2.6; c += vec3(.02, .26, .38) * rays * smoothstep(.02, .75, el) * (.18 + .3 * lift);
    // shoals that turn on the bar
    float turn = beat * .22; float f1 = shoal(vec2(az * 9.5, el * 21.), turn, 1.), f2 = shoal(vec2(az * 16. + 9., el * 36. + 4.), turn * .8, -1.);
    c += (vec3(.12, .75, .85) * f1 * .42 + vec3(.05, .3, .6) * f2 * .3) * smoothstep(.95, .5, el) * (.35 + .8 * lift * (.4 + .6 * kick));
    // glowing plankton: rings that burst outwards from overhead on every kick
    vec3 q = d * 46.; float s = hash3(floor(q)), dotp = smoothstep(.36, .1, length(fract(q) - .5)); float front = fract(beat), band = bump(r - front * 1.15, .1) * (1. - front) + .5 * bump(r - fract(front + .5) * 1.15, .07) * drop;
    vec3 tint = mix(vec3(.08, 1.5, 1.2), vec3(1.6, .25, 1.1), step(.72, fract(s * 13.))); c += tint * dotp * step(.55, s) * (band * 3.2 * energy + .07 + .5 * brk * pow(.5 + .5 * sin(time * 1.3 + s * 40.), 6.));
    // the build pulls everything into a whirlpool, and the drop is what comes back out
    float pull1 = max(build * build, drop * .8), arm = az * 5. / TAU, sp = fract(arm + log(r + .05) * 1.6 * (1. + pull1) - beat * (.12 + .25 * drop)), sp2 = fract(-arm * .6 + log(r + .05) * 2.3 + beat * .17);
    float foam = fbm(vec2(az * 6., log(r + .05) * 7. + beat * .6)); float swirl = pow(smoothstep(.0, .55, sp) * smoothstep(1., .55, sp), 2.) * (.35 + foam), swirl2 = pow(smoothstep(0., .5, sp2) * smoothstep(1., .5, sp2), 3.) * foam;
    c = mix(c, c * .5 + vec3(.0, .6, .95) * swirl * 1.0 + vec3(.8, .06, .8) * swirl2 * 1.5 + vec3(.7, 1.5, 1.4) * bump(r, .09 + .05 * kick) * 1.3, pull1 * (.55 + .45 * smoothstep(1., .2, r)));
    return c * (.5 + .3 * lift);
  }`;
export const ground = `vec3 ground(vec2 p, float r){ float w = web(p * .55, time * .5 + beat * .1); float ringA = bump(r - 4. - fract(beat) * 22., 1.) * (1. - fract(beat)); return vec3(.03, .30, .34) * w * (.25 + energy * .5) + vec3(.05, .9, .85) * ringA * energy * .35 + vec3(.0, .006, .011); }`;

const HULL = '#3d6f80', DARK = '#17303a', COPPER = '#c98a58', GLOW = '#35f0ff', PINK = '#ff7ac8', BONE = '#d8f5ea', VERDI = '#4fa890';

function whale(material) {
  const group = new THREE.Group(), rings = 64;
  const shape = t => (t < 0.32 ? mix(0.5, 2.7, Math.sin(clamp(t / 0.32) * Math.PI / 2)) : mix(2.7, 0.34, smooth(0.32, 1, t))) * (t < 0.03 ? t / 0.03 * 0.6 + 0.35 : 1);
  const body = new Tendril(material, shape, { rings, sides: 30, squash: (t, y) => (y < 0 && t < 0.4 ? 0.95 : 0.84),
    color: (t, a) => { const under = a > 0.55 && a < 0.95; return Math.floor(t * 64) % 8 === 0 ? COPPER : under && t < 0.52 ? (Math.floor(a * 60) % 2 ? BONE : DARK) : HULL; },
    surf: (t, a) => { const seam = Math.floor(t * 64) % 8 === 4, under = a > 0.55 && a < 0.95; return seam ? [0.0, 0, 1] : under && t < 0.52 && Math.floor(a * 60) % 2 ? [0.12, 0.35, 0.5] : [0, 0, 0.9]; } });
  group.add(body);
  const add = (...args) => { const j = new Joint(material); args[0](j); j.done(); group.add(j); return j; };
  const fin = s => add(j => { const o = [[0, 0.6], [2.6, 0.2], [5.4, -1.5], [6.4, -3.1], [4.6, -2.7], [2.2, -1.6], [0, -0.9]].map(([x, y]) => [x * s, y]); if (s < 0) o.reverse(); j.add(plate(o, 0.22, 0.1), HULL, 0, 0, 0, { rx: -Math.PI / 2 }).add(limb([[s * 0.4, 0.2, 0], [s * 3, 0.24, 0.5], [s * 5.7, 0.2, 2.1]], [0.09, 0.05], { sides: 6 }), GLOW, 0, 0, 0, { glow: 1.2 }); });
  const fins = [fin(1), fin(-1)];
  const flukes = add(j => { for (const s of [1, -1]) { const o = [[0, 0.5], [1.5, 0.1], [3.9, -1.6], [2.6, -1.7], [0.9, -1.5], [0, -0.9]].map(([x, y]) => [x * s, y]); if (s < 0) o.reverse(); j.add(plate(o, 0.18, 0.08), HULL, 0, 0, 0, { rx: -Math.PI / 2 }).add(limb([[s * 0.2, 0.16, -0.2], [s * 1.7, 0.18, 0.2], [s * 3.4, 0.16, 1.4]], [0.07, 0.04], { sides: 6 }), GLOW, 0, 0, 0, { glow: 1.2 }); } });
  const eyes = add(j => { j.pair(ball(0.24), BONE, 2.02, -0.15, 0, { glowB: 1.4 }).pair(ring(0.36, 0.09), COPPER, 2.04, -0.15, 0, { ry: Math.PI / 2 }); });
  const lamps = add(j => { for (let i = 0; i < 9; i++) j.pair(ball(0.13), i % 3 ? GLOW : PINK, 0, 0, 0, { glow: 1 }); });
  lamps.visible = false;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3(), m = new THREE.Matrix4(), back = new THREE.Vector3();
  const seat = (thing, i, x, y, roll = 0) => { a.copy(body.spine[i]); b.subVectors(body.spine[Math.max(0, i - 1)], body.spine[Math.min(rings, i + 1)]).normalize(); side.crossVectors(up, b).normalize(); back.crossVectors(b, side); m.makeBasis(side, back, b); thing.quaternion.setFromRotationMatrix(m); thing.rotateX(roll); thing.position.copy(a).addScaledVector(side, x).addScaledVector(back, y); };
  return { group, swim(angle, radius, high, s, phase) {
    const len = 19 / radius, tail = s.beat * Math.PI / 2 + phase, big = 0.7 + 0.7 * s.energy;
    body.bend((t, o) => { const an = angle - t * len; o.set(Math.sin(an) * radius, high + Math.sin(angle * 2 + phase - t * 0.8) * 1.6 + Math.sin(tail - t * 3.4) * big * t * t * 2.1, Math.cos(an) * radius); }, 0, 1, 0);
    // The spine runs nose to tail, so "forward" is towards its start.
    seat(fins[0], 17, 1.9, -1.1); seat(fins[1], 17, -1.9, -1.1); fins[0].rotateZ(-0.35 + Math.sin(tail) * 0.28); fins[1].rotateZ(0.35 - Math.sin(tail) * 0.28);
    seat(flukes, rings, 0, 0); flukes.rotateX(Math.cos(tail - 3.4) * 0.55); seat(eyes, 9, 0, 0);
  } };
}

function angler(material) {
  const root = new Joint(material);
  for (let i = 0; i < 5; i++) root.add(ball(1.6 + (i % 3) * 0.7, 0.9, 1.7, 9), '#24464a', -4 + i * 2.1, 0.2, 1.6 + (i % 2), { gloss: 0.05, flat: true });
  const head = root.joint(0, 5.2, 0);
  const skull = new THREE.SphereGeometry(1, 40, 28), p = skull.attributes.position;
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (y < -0.12 && z > -0.5) y = -0.12 - (z < 0 ? (z + 0.0) * -0.2 : 0); p.setXYZ(i, x * 4.3 * (1 - 0.12 * smooth(0, 1, y)), y * 4.4, z * 4.9); }
  skull.computeVertexNormals();
  head.add(skull, HULL, 0, 0, -1, { flat: true, paint: (c, v) => c.multiplyScalar(0.8 + 0.25 * Math.sin(v.x * 2) * Math.sin(v.z * 2 + v.y)) });
  for (const [rx, y] of [[4.45, 0.9], [4.1, 2]]) head.add(ring(1, 0.028, TAU, 60), COPPER, 0, y, -1, { rx: Math.PI / 2, scale: [rx * (y > 1 ? 0.93 : 1), rx * 1.08 * (y > 1 ? 0.93 : 1), 6] });
  head.pair(ball(0.95, 0.95, 0.75), DARK, 2.35, 1.35, 2.4).pair(ball(0.72, 0.72, 0.6), BONE, 2.5, 1.38, 2.75, { glow: 1 }).pair(ball(0.3, 0.3, 0.3), DARK, 2.65, 1.36, 3.2).pair(ring(0.95, 0.14), COPPER, 2.48, 1.37, 2.72, { ry: 0.5 });
  for (let i = 0; i < 15; i++) { const a = (i / 14 - 0.5) * 2.35, long = 1.1 + ((i * 7) % 5) * 0.28; head.add(new THREE.ConeGeometry(0.2, long, 7), BONE, Math.sin(a) * 4, -0.55 - long / 2, Math.cos(a) * 4.5 - 1, { rx: Math.PI, glow: 0.18 }); }
  head.add(ball(3.3, 0.35, 3.6), PINK, 0, -0.5, -0.9, { glowB: 0.55 });
  const jaw = head.joint(0, -0.9, -2.6);
  const low = new THREE.SphereGeometry(1, 40, 20, 0, TAU, Math.PI / 2, Math.PI / 2);
  jaw.add(low, HULL, 0, -0.1, 1.9, { scale: [4.5, 3, 5.1], flat: true }).add(ball(3.6, 0.3, 4), PINK, 0, -0.3, 1.9, { glowB: 0.4 });
  for (let i = 0; i < 17; i++) { const a = (i / 16 - 0.5) * 2.5, long = 1.4 + ((i * 5) % 7) * 0.26; jaw.add(new THREE.ConeGeometry(0.22, long, 7), BONE, Math.sin(a) * 4.25, long / 2 - 0.2, Math.cos(a) * 4.75 + 1.9, { glow: 0.18 }); }
  head.pair(plate([[0, 1.2], [2.6, 2.2], [3, 0.6], [2.5, -0.9], [0, -0.8]], 0.14, 0.05), COPPER, 4, 0.2, -1.8, { ry: 0.6 });
  for (let i = 0; i < 5; i++) head.add(plate([[-0.5, 0], [0.7, 0], [-0.7, 1.9 - i * 0.2]], 0.12, 0.04), COPPER, 0, 4 - i * 0.55, -1.5 - i * 0.95, { ry: Math.PI / 2 });
  const rod = head.hold(new Tendril(material, t => mix(0.22, 0.08, t), { rings: 26, sides: 8, color: () => COPPER, surf: () => [0, 0, 1] }));
  const lure = head.joint(0, 0, 0); lure.add(ball(0.75), '#c8fff0', 0, 0, 0, { glowB: 2.6 }).add(ring(0.85, 0.06), COPPER, 0, 0, 0, { rx: Math.PI / 2 });
  return { root, head, jaw, rod, lure };
}

function kraken(material) {
  const root = new Joint(material), head = root.joint(0, 6.4, -1), arms = [];
  head.add(ball(4.2, 5.6, 4.4, 40), HULL, 0, 4.4, -1.2, { paint: (c, v, s) => { const spots = Math.sin(v.x * 1.7) * Math.sin(v.y * 1.4 + v.x * 0.4) * Math.sin(v.z * 1.6 + 1); if (spots > 0.42) { c.set(PINK); s[0] = 0.75; } } }).add(ball(3.6, 2.6, 3.4, 32), HULL, 0, -0.2, 0.3);
  head.pair(ball(1.15, 1.15, 0.9), DARK, 2.35, 0.7, 2.3).pair(ball(0.98, 0.98, 0.8), '#ffd27a', 2.5, 0.75, 2.65, { glow: 1.1 }).pair(rbox(1.3, 0.3, 0.4, 0.12), DARK, 2.62, 0.75, 3.35, { ry: 0.35, rz: 0.12 }).pair(ring(1.12, 0.17), COPPER, 2.45, 0.74, 2.6, { ry: 0.4 });
  for (let i = 0; i < 3; i++) head.add(ring(1, 0.05, TAU, 60), COPPER, 0, 2.6 + i * 2.1, -1.2, { rx: Math.PI / 2, scale: [[4.02, 4.32, 3.15][i], [4.22, 4.5, 3.3][i], 4] });
  for (let i = 0; i < 9; i++) { const a = i / 8 * Math.PI * 1.7 - Math.PI * 0.85; const t = new Tendril(material, k => mix(1.15, 0.1, k ** 0.75), { rings: 48, sides: 14, color: (k, j) => (j > 0.56 && j < 0.94 ? (Math.floor(k * 48) % 2 ? PINK : BONE) : Math.floor(k * 48) % 9 === 0 ? COPPER : HULL), surf: (k, j) => (j > 0.56 && j < 0.94 ? [0.1, Math.floor(k * 48) % 2 ? 0.9 : 0.15, 0.4] : [0, 0, 0.95]) }); root.hold(t); arms.push([t, a, i]); }
  const eyes = [1, -1].map(s => { const e = new THREE.Object3D(); e.position.set(s * 2.6, 0.75, 3.7); head.hold(e); return e; });
  return { root, head, arms, eyes };
}

function jellies(group, shared, count = 15) {
  const random = seeded(23), at = [], look = [], bell = lathe([[0, 1], [0.35, 0.95], [0.72, 0.68], [0.95, 0.28], [1, 0], [0.9, -0.08], [0.8, 0.05], [0.5, 0.45], [0, 0.6]], 28), g = new THREE.InstancedBufferGeometry(); g.index = bell.index; for (const k of ['position', 'normal']) g.setAttribute(k, bell.attributes[k]);
  const legs = new THREE.InstancedBufferGeometry(), pos = [], idx = []; const strands = 11, bits = 18;
  for (let k = 0; k < strands; k++) for (let i = 0; i <= bits; i++) { pos.push(k, i / bits, -1, k, i / bits, 1); if (i < bits) { const a = (k * (bits + 1) + i) * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }
  legs.setIndex(idx); legs.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const tint = new THREE.Color();
  for (let i = 0; i < count; i++) { const a = i * 2.4, r = 9 + random() * 14; at.push(Math.sin(a) * r, 8.5 + random() * 9, Math.cos(a) * r, 0.9 + random() * 1.5); tint.set(['#35e8ff', '#ff6ac0', '#7a7cff', '#7affd0'][i % 4]); look.push(tint.r, tint.g, tint.b); }
  for (const x of [g, legs]) { x.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); x.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(look), 3)); x.instanceCount = count; }
  const u = { ...shared, up: { value: 0 } };
  const drift = `attribute vec4 at; attribute vec3 tint; uniform float time, beat, energy, up; varying vec3 c; varying float k;
    float push(){ float f = fract(beat * .5 + fract(at.x * .5) * .1); return exp(-f * 3.5) * (.35 + .65 * energy); }
    vec3 home(){ return at.xyz + vec3(sin(time * .2 + at.z) * 1.2, sin(time * .37 + at.x) * .9 + push() * .8 + up, cos(time * .17 + at.x) * 1.2); }`;
  const bells = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, uniforms: u,
    vertexShader: `${drift} varying vec3 n, e, p; void main(){ float s = push(); vec3 q = position * vec3(1. - .26 * s, 1. + .3 * s, 1. - .26 * s); q.xz *= 1. + .05 * sin(atan(position.x, position.z) * 10.) * (1. - position.y); p = position; vec4 v = viewMatrix * vec4(home() + q * at.w, 1.); n = normalMatrix * normal; e = v.xyz; c = tint; k = s; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float black; varying vec3 c, n, e, p; varying float k; void main(){ float f = 1. - abs(dot(normalize(n), normalize(e))); float ribs = pow(abs(sin(atan(p.x, p.z) * 8.)), 18.); float l = .05 + pow(f, 2.2) * .9 + ribs * .28 + .5 * exp(-dot(p.xz, p.xz) * 7.) + smoothstep(.12, .0, abs(p.y)) * .5; gl_FragColor = vec4(c * l * (.45 + 1.5 * k) * (1. - black), 0.); }` }));
  const strings = new THREE.Mesh(legs, new THREE.ShaderMaterial({ ...ADD, uniforms: u,
    vertexShader: `${drift} varying float t; void main(){ float s = push(), a = position.x / ${strands}. * 6.283, r = (mod(position.x, 2.) < .5 ? .82 : .35) * (1. - .26 * s); t = position.y; float len = (2.4 + mod(position.x * 1.7, 1.6)) * at.w;
      vec3 q = home() + vec3(sin(a) * r * at.w, -t * len, cos(a) * r * at.w); float w = t * t * .5 * at.w; q.x += sin(t * 6. - time * 1.8 - beat * .8 + position.x) * w; q.z += cos(t * 5. - time * 1.5 + position.x * 2.) * w;
      vec4 v = viewMatrix * vec4(q, 1.); v.x += position.z * .045 * at.w * (1. - t * .7); c = tint; k = s; gl_Position = projectionMatrix * v; }`,
    fragmentShader: 'uniform float black, beat; varying vec3 c; varying float k, t; void main(){ float run = exp(-pow((t - fract(beat * .5) * 1.3) * 7., 2.)); gl_FragColor = vec4(c * (.22 + 1.6 * run) * (1. - t) * (.5 + k) * (1. - black), 0.); }' }));
  for (const m of [bells, strings]) { m.frustumCulled = false; m.renderOrder = 4; group.add(m); }
  return u.up;
}

export function build({ material, bulb, place, shared }) {
  const group = new THREE.Group(), anglers = [], faces = [], dancers = [], eyes = [], spots = [], whales = [whale(material), whale(material)];
  for (const w of whales) group.add(w.group);
  for (const deg of [-60, 60, -140, 140]) { const a = angler(material); a.root.done(bulb); place(group, a.root, deg, 32); anglers.push(a); }
  const moss = new THREE.Color('#2f8a70');
  for (const [deg, tilt] of [[-100, 0.22], [100, -0.22]]) { const f = stoneFace(material, { size: 7.5, stone: '#3f5a5c', lamp: GLOW, gloss: 0, moss, crown: (r, s) => { for (let i = 0; i < 9; i++) { const a = i * 1.9, y = 0.55 + (i % 4) * 0.12; r.add(limb([[0, 0, 0], [Math.sin(i) * 0.5, 1, 0.2], [Math.sin(i * 2) * 0.9, 2.1, 0.1]], [0.26, 0.05], { sides: 7 }), i % 2 ? PINK : VERDI, Math.sin(a) * s * 0.5, s * y, Math.cos(a) * s * 0.5, { glow: 0.35, gloss: 0.1, scale: 0.8 + (i % 3) * 0.3 }); } } }); f.root.done(bulb); place(group, f.root, deg, 34, 6); f.root.rotation.z = tilt; f.root.rotation.x = -0.1; faces.push(f); eyes.push(...f.eyes); }
  const beast = kraken(material); beast.root.done(bulb); place(group, beast.root, 0, 34); eyes.push(...beast.eyes);
  const columns = new Joint(material);
  for (const [i, deg] of [-80, -40, 40, 80, -120, 120, -160, 160].entries()) { const a = deg / 360 * TAU, x = Math.sin(a) * 39, z = -Math.cos(a) * 39, h = [20, 26, 23, 13, 24, 17, 21, 25][i]; columns.add(drum(1.6, 1.85, h, 20), '#34494c', x, h / 2, z, { gloss: 0, paint: (c, v) => { c.multiplyScalar(0.62 + 0.38 * Math.abs(Math.sin(Math.atan2(v.x, v.z) * 10))); if (v.y < -h * 0.2) c.lerp(moss, 0.4); } }).add(drum(2.6, 1.7, 1.2, 20), '#34494c', x, h, z, { gloss: 0.1 }).add(ring(1.75, 0.1), GLOW, x, h - 1.1, z, { rx: Math.PI / 2, glow: 0.9 }).add(ring(1.95, 0.1), GLOW, x, 0.7, z, { rx: Math.PI / 2, glowB: 0.9 }); }
  columns.done(); group.add(columns);
  const helmet = j => j.add(ball(0.56, 0.58, 0.56, 28), COPPER, 0, 0.5, 0).add(ring(0.34, 0.06), DARK, 0, 0.52, 0.45).add(ball(0.32, 0.32, 0.16), GLOW, 0, 0.52, 0.45, { glow: 1.1 }).pair(ring(0.2, 0.05), DARK, 0.52, 0.52, 0.1, { ry: 1.4 }).pair(ball(0.17, 0.17, 0.08), GLOW, 0.52, 0.52, 0.1, { ry: 1.4, glow: 0.7 }).add(drum(0.52, 0.62, 0.16, 28), DARK, 0, 0.03, 0).add(ball(0.12), BONE, 0, 1.13, 0, { glowB: 1.8 });
  for (let i = 0; i < 6; i++) { const d = dancer(material, { body: '#3f5f66', trim: COPPER, lamp: GLOW, head: helmet, seed: i + 4 }); d.root.done(bulb); const p = place(group, d.root, PODIUMS[i], 14.5); spots.push([p.x, p.z, 1.9]); dancers.push(d); }
  const dj = dancer(material, { body: '#3f5f66', trim: COPPER, lamp: GLOW, head: helmet, seed: 3, podium: false }); dj.root.done(); dj.root.scale.setScalar(0.62);
  const stand = booth(material, { body: DARK, trim: COPPER, lamp: GLOW, lamp2: PINK }); stand.root.done(bulb); group.add(stand.root);
  const up = jellies(group, shared), at = new THREE.Vector3(), way = new THREE.Vector3();
  let swim = 0, high = 17, rage = 0;
  return {
    group, eyes, dj: dj.root, clear: spots,
    update(s, rig, film) {
      swim += s.dt * (0.07 + 0.15 * s.energy); high += ((film ? 29 : 17) - high) * Math.min(1, s.dt * 0.7); up.value += ((film ? 13 : 0) - up.value) * Math.min(1, s.dt * 0.7);
      whales[0].swim(swim, 25, high, s, 0); whales[1].swim(swim + Math.PI * 1.05, 20, high + 6, s, 2);
      for (const [i, a] of anglers.entries()) {
        const bite = s.section === 'drop' ? (s.n % 2 === i % 2 ? 0.12 : 1) * 0.6 + 0.4 * (1 - s.kick) : 0.35 + 0.25 * Math.sin(s.beat * Math.PI / 4 + i) + s.build * 0.5;
        a.jaw.rotation.x += (clamp(bite, 0, 1) * 0.62 - a.jaw.rotation.x) * Math.min(1, s.dt * 16);
        a.head.rotation.set(-0.12 - a.jaw.rotation.x * 0.25, Math.sin(s.beat * Math.PI / 8 + i * 2) * 0.22, Math.sin(s.beat * Math.PI / 4 + i) * 0.05); a.head.position.y = 5.2 + Math.sin(s.beat * Math.PI / 4 + i) * 0.35;
        const sx = Math.sin(s.beat * Math.PI / 4 + i) * 1.2; a.rod.bend((t, o) => o.set(sx * t * t, 3.4 + Math.sin(t * 2.3) * 4 - s.kick * t * 0.5, 0.6 + t * 6.6), 1, 0, 0); a.lure.position.copy(a.rod.spine[26]); a.lure.position.y -= 0.6; a.lure.scale.setScalar(1 + s.kick * 0.35);
        if (s.hit && s.section === 'drop' && s.n % 8 === 2 + (i % 2) * 4) { at.set(0, -1, 4).applyMatrix4(a.head.matrixWorld); way.set(-at.x, 4, -at.z).normalize(); rig.breathe(i, at, way, 0.7, 11, 2.4); }
      }
      for (const [i, f] of faces.entries()) f.open(clamp(s.section === 'drop' ? 0.2 + 0.7 * s.kick : 0.4 + 0.4 * Math.sin(s.beat * Math.PI / 8 + i)));
      rage += (Math.max(s.drop, s.build * 0.8) - rage) * Math.min(1, s.dt * 3);
      for (const [t, a, i] of beast.arms) { const w = s.beat * Math.PI / 4 + i * 1.3; t.bend((k, o) => { const reach = 3 + k * mix(12, 7.5, rage), an = a + Math.sin(w * 0.5 + k * 3) * 0.16 * k + Math.sin(k * 5 - w * 2) * 0.09; const lift = mix(Math.sin(k * 3.1) * 1.9 + 1.1 * Math.max(0, k - 0.75) * 9 * (0.6 + 0.4 * Math.sin(w)), k * 12.5 + Math.sin(k * 4 - w * 2) * 1.6 + s.kick * k * 1.6, rage); o.set(Math.sin(an) * reach + Math.sin(k * 6 - w * 2) * k * mix(0.4, 1.7, rage), 3.6 * (1 - smooth(0, 0.35, k)) * (1 - rage * 0.4) + 1.1 + lift, Math.cos(an) * reach * 0.8 - 1 - rage * k * 3); }, 0, 1, 0.01); }
      beast.head.position.y = 6.4 + s.kick * 0.35 + Math.sin(s.beat * Math.PI / 8) * 0.4; beast.head.scale.set(1 + s.kick * 0.035, 1 - s.kick * 0.03, 1 + s.kick * 0.035); beast.head.rotation.y = Math.sin(s.beat * Math.PI / 16) * 0.3;
      beast.root.position.y += ((film ? -27 : 0) - beast.root.position.y) * Math.min(1, s.dt * 0.9);
      for (const d of dancers) d.update(s);
      dj.update(s); stand.update(s, s.dt);
    },
  };
}
