// Everyone inside the Dome: the little Omnia person, plus whatever they pulled out of the wardrobe. The ids match wardrobe.js.
import * as THREE from '../lobby/vendor/three.js';
import { Joint, skin, TAU, rbox, ball as round, drum, lathe, ring, limb, plate } from './parts.js';
import { outfit, fold, PATTERNS } from './wardrobe.js';
import { DANCES, stand } from './dances.js';
import { ACTS } from './moves.js';

const { sin, cos, abs, max, PI } = Math;
const ball = (x, y = x, z = x, detail = 14) => round(x, y, z, detail);
const cone = (r, h, sides = 14) => drum(0.004, r, h, sides);
const heart = s => [[0, -1], [0.55, -0.4], [0.95, 0.15], [0.9, 0.6], [0.55, 0.85], [0.2, 0.75], [0, 0.45], [-0.2, 0.75], [-0.55, 0.85], [-0.9, 0.6], [-0.95, 0.15], [-0.55, -0.4]].map(([x, y]) => [x * s, y * s]);
const star = (s, n = 5, inner = 0.45) => Array.from({ length: n * 2 }, (_, i) => { const a = i / (n * 2) * TAU, r = s * (i % 2 ? inner : 1); return [sin(a) * r, cos(a) * r]; });
const hue = (h, l = 0.55) => new THREE.Color().setHSL(h - Math.floor(h), 1, l);
const LIT = { glow: 1.1, gloss: 0 }, PULSE = { glowB: 0.9, gloss: 0 }, CLOTH = { gloss: 0 }, CHROME = { gloss: 1 };
const INK = '#0d0c12';

// ---------- what they're made of ----------
/** Shared by every hat, ear and tail in the room. `tick` keeps the lamps on the beat. */
export const fabric = skin({ rough: 0.62, metal: 0.95, gloss: 0.14 });
fabric.material.color.setScalar(0.5); // it gets very bright in here, so darker cloth keeps its colour
const show = { beat: { value: 0 }, power: { value: 0 }, bass: { value: 0 }, mids: { value: 0 }, highs: { value: 0 } };
export function tick(s, { rim, env, soft = false } = {}) {
  const kick = s.kick * (soft ? 0.45 : 1), on = 1 - s.black;
  show.beat.value = s.beat; show.power.value = (0.45 + s.energy * 0.75) * on;
  for (const [k, v] of [['bass', s.low], ['mids', s.mid], ['highs', s.high]]) show[k].value += (v - show[k].value) * 0.4;
  fabric.u.glowA.value = (0.7 + 0.9 * s.energy) * on; fabric.u.glowB.value = (0.35 + 0.5 * s.energy + 1.9 * kick * s.energy) * on;
  fabric.u.rimPower.value = (0.3 + 0.5 * s.energy) * on;
  if (rim) fabric.u.rim.value.copy(rim);
  if (env && fabric.material.envMap !== env) { fabric.material.envMap = env; fabric.material.envMapIntensity = 0.8; fabric.material.needsUpdate = true; }
}

const NAMES = Object.keys(PATTERNS);
const DRAW = {
  tiger: 'float w = sin(q.y * 21. + sin(a * 3.) * 1.5 + noise(q * 5.) * 2.); c = mix(A, B, smoothstep(.45, .6, w) * smoothstep(.05, .35, abs(a) / 3.14));',
  bands: 'c = mix(A, B, smoothstep(-.12, .12, sin(q.y * 17.)));',
  pinstripe: 'c = mix(A, B, smoothstep(.86, .93, cos(a * 14.)));',
  checks: 'vec2 g = vec2(a * 2.546, q.y * 7.); c = mix(A, B, mod(floor(g.x) + floor(g.y), 2.));',
  leopard: 'vec4 v = cells(vec3(cos(a), sin(a), q.y * 2.4) * 3.2); c = mix(A, B, smoothstep(.2, .25, v.x) * smoothstep(.43, .37, v.x) * step(.25, noise(q * 11.))); c = mix(c, A * .55, smoothstep(.24, .18, v.x));',
  giraffe: 'vec4 v = cells(vec3(cos(a), sin(a), q.y * 2.4) * 2.); c = mix(A, B, smoothstep(.07, .13, v.y - v.x));',
  cow: 'c = mix(A, B, smoothstep(.55, .58, noise(q * 3.6 + 4.)));',
  scales: 'vec2 g = vec2(a * 3.183, q.y * 11.); g.x += .5 * mod(floor(g.y), 2.); vec2 f = fract(g) - vec2(.5, 1.); float d = length(f * vec2(1., .9)); c = mix(A, A * .35 + B * .12, smoothstep(.42, .62, d) * .85); gloss = .35;',
  sequins: 'vec2 g = vec2(a * 5.73, q.y * 16.); g.x += .5 * mod(floor(g.y), 2.); vec2 id = floor(g); float r = hash(vec3(id, 3.)); c = mix(A, B, .25 + .75 * r) * smoothstep(.52, .4, length(fract(g) - .5)); gloss = .9; lit = mix(B, C, r) * pow(max(0., sin(beat * 1.57 + r * 40.)), 14.) * 1.6;',
  tiedye: 'vec2 g = vec2(q.x, q.y - .95); float t = atan(g.y, g.x) + length(g) * 9. + sign(q.z) * .8 + noise(q * 6.) * .7; float w = .5 + .5 * sin(t * 3.); c = w < .5 ? mix(A, B, w * 2.) : mix(B, C, w * 2. - 1.);',
  rainbow: 'vec3 h = rainbow(q.y * .85 + a * .159 - beat * .125); c = h * .4; lit = h * .85;',
  wave: 'float w = fract(q.y * 2.6 - beat * .5 + .06 * sin(a * 4.)); c = A; lit = mix(C, B, fract(floor(q.y * 2.6 - beat * .5) * .5) * 2.) * smoothstep(.2, 0., abs(w - .5)) * 1.7;',
  equaliser: 'float col = floor(a * 2.546 + 8.), row = floor(q.y * 15.); float lane = abs(col - 8.); float v = lane < 2. ? bass : lane < 5. ? mids : highs; v *= .55 + .75 * hash(vec3(col, floor(beat * 2.), 1.)); vec2 f = fract(vec2(a * 2.546, q.y * 15.)); float dot1 = step(.12, f.x) * step(f.x, .88) * step(.2, f.y); float h = (row - 4.) / 18.; c = A; lit = mix(C, B, smoothstep(.15, .75, h)) * dot1 * (h > 0. && h < .12 + v * .85 ? 1.5 : .05);',
  circuit: 'vec3 g = q * 6.; vec3 id = floor(g); vec3 f = abs(fract(g) - .5); float on = hash(id); vec2 g2 = vec2(a * 2.546, q.y * 6.5); vec2 i2 = floor(g2), f2 = abs(fract(g2) - .5); float r = hash(vec3(i2, 7.)); float line = r < .5 ? smoothstep(.07, .02, f2.x) : smoothstep(.07, .02, f2.y); line = max(line, smoothstep(.17, .12, length(f2)) * step(.6, hash(vec3(i2, 2.)))); c = A; lit = mix(C, B, step(.75, r)) * line * (.35 + 1.5 * pow(max(0., sin(beat * 1.57 - q.y * 5. + r * 2.)), 4.));',
  galaxy: 'float n = noise(q * 3. + beat * .04) * .65 + noise(q * 7. - beat * .03) * .35; c = mix(A * .5, B, smoothstep(.42, .8, n)); lit = mix(A, B, n) * smoothstep(.45, .9, n) * .7; vec4 v = cells(q * 11.); lit += mix(C, vec3(1.), .5) * smoothstep(.16, .04, v.x) * step(.55, v.z) * (.5 + 1.6 * pow(.5 + .5 * sin(beat * 1.57 + v.z * 60.), 3.));',
  bones: 'float x = abs(q.x), k = 0.; if (q.y < 1.02) { float r = (q.y - .52 + x * .25) * 9.5; k = step(.42, q.y - x * .1) * step(q.y, .98) * smoothstep(.26, .18, abs(fract(r) - .5)) * smoothstep(.36, .33, x); k = max(k, smoothstep(.055, .04, x) * step(.3, q.y)); k = max(k, smoothstep(.055, .035, abs(length(vec2(x - .13, (q.y - .34) * 1.3)) - .1))); } else { k = smoothstep(.31, .28, length(vec2(x, (q.y - 1.28) * .85))) * smoothstep(.095, .115, length(vec2(x - .15, (q.y - 1.2) * .8))); k *= 1. - smoothstep(.045, .03, length(vec2(x, (q.y - 1.1) * .8))); float t = step(abs(q.y - 1.035), .03); k *= 1. - t * smoothstep(.3, .2, abs(fract(q.x * 12.) - .5)); } if (q.z < 0.) k = max(smoothstep(.055, .04, x), smoothstep(.36, .33, x) * smoothstep(.26, .18, abs(fract(q.y * 9.5) - .5)) * step(q.y, 1.) * step(.5, q.y)); c = mix(A, C, k * .6); lit = C * k * 1.1;',
};
/** The body suit. The pattern is drawn by the graphics card, so it can move with the music. */
function suitMaterial() {
  const u = { A: { value: new THREE.Color() }, B: { value: new THREE.Color() }, C: { value: new THREE.Color() }, pattern: { value: 0 }, patch: { value: 0 }, rim: fabric.u.rim, rimPower: fabric.u.rimPower, ...show };
  const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vAt; uniform vec3 A, B, C, rim; uniform float beat, power, bass, mids, highs, rimPower, patch1; uniform int pattern;
      float hash(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
      vec4 cells(vec3 x){ vec3 i = floor(x), f = fract(x); vec4 r = vec4(9., 9., 0., 0.); for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int d = -1; d <= 1; d++) { vec3 o = vec3(a, b, d); float h = hash(i + o); float l = length(o + .15 + .7 * vec3(h, fract(h * 17.), fract(h * 41.)) - f); if (l < r.x) { r.y = r.x; r.x = l; r.z = h; } else r.y = min(r.y, l); } return r; }
      vec3 rainbow(float h){ vec3 v = clamp(abs(mod(h * 6. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.); return v * v; }
      float gloss = 0.; vec3 lit = vec3(0.);
      vec3 cloth(vec3 q){ float a = atan(q.x, q.z); vec3 c = A;
        ${NAMES.map((k, i) => (DRAW[k] ? `if (pattern == ${i}) { ${DRAW[k]} }` : '')).join('\n        ')}
        if (patch1 > .5 && q.z > 0.) { float d = length(vec2(q.x / .3, (q.y - .7) / .36)); if (patch1 > 1.5) d = min(d, length(vec2((abs(q.x) - .13) / .2, (q.y - 1.18) / .22))); float k = smoothstep(1.02, .97, d); c = mix(c, B, k); lit *= 1. - k; gloss *= 1. - k; }
        return c; }`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb = cloth(vAt) * mix(.5, 1., gloss);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.68, .2, gloss);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gloss * .9;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += lit * power;')
      .replace('#include <opaque_fragment>', `float edge = 1. - abs(dot(normalize(vNormal), normalize(vViewPosition)));
        outgoingLight += rim * rimPower * mix(.16, 1., gloss) * edge * edge * edge * (.35 + .65 * smoothstep(-.4, .8, normalize(vNormal).y));
        #include <opaque_fragment>`);
    shader.uniforms.patch1 = u.patch;
  };
  material.customProgramCacheKey = () => 'raver suit';
  return { material, u };
}

// ---------- making things ----------
// k.j: add still parts here. k.cloth: the same, but wearing the pattern. k.moving(x, y, z, fn): a part that moves; fn gets it, the
// show, and how the person is moving. Up is y, they face +z. The body is a pill: 0.42 round, 0.19 to 1.65 tall, middle at 0.92.
const tail = (k, points, thick, color, wag = 0.4, o = {}) => { const j = k.moving(...points[0], (t, s) => { t.rotation.y = sin(PI * s.beat) * wag; t.rotation.x = -abs(sin(PI * s.beat)) * 0.12; }); const [x, y, z] = points[0]; j.add(limb(points.map(p => [p[0] - x, p[1] - y, p[2] - z]), thick, { sides: 10, rings: 18 }), color, 0, 0, 0, { ...CLOTH, ...o }); return j; };
const ears = (k, x, y, z, tilt, fill) => [-1, 1].forEach(s => { const e = k.moving(s * x, y, z, (t, w) => { t.rotation.z = -s * tilt + sin(PI * w.beat + s) * 0.09; t.rotation.x = -abs(sin(PI * w.beat)) * 0.16; }); fill(e, s); });
/** A mouth that follows the curve of the face. */
const smile = (k, y = 1.03, w = 0.11, color = INK, thick = 0.014, z = 0) => k.j.add(limb([-1, -0.6, 0, 0.6, 1].map(t => [t * w, y + w * (t * t * 0.95 - 0.6), Math.sqrt(0.18 - t * t * w * w) + z]), [thick, thick], { sides: 6 }), color, 0, 0, 0, CLOTH);
/** A shorter body, for heads that would otherwise have it poking through. */
const short = (k, top) => { k.noBody = true; k.cloth.add(new THREE.CapsuleGeometry(0.42, top - 1.03, 12, 36), k.a, 0, (top + 0.19) / 2, 0); };
const dome = (points, sides = 40) => lathe(new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0))).getPoints(points.length * 5).map(p => [max(0.002, p.x), p.y]), sides);
const nose = (k, color, y, z, r = 0.045) => k.j.add(ball(r * 1.25, r, r), color, 0, y, z, { gloss: 0.4 });
const wing = (k, outline, color, { x = 0.1, y = 1.02, z = -0.42, flap = 0.5, rate = 0.5, depth = 0.02, rest = 0.5, glow = PULSE, soft = false, trim } = {}) => [-1, 1].forEach(s => {
  if (soft && s < 0) outline = new THREE.CatmullRomCurve3(outline.map(([x, y]) => new THREE.Vector3(x, y, 0)), true).getPoints(outline.length * 5).slice(0, -1).map(p => [p.x, p.y]);
  const w = k.moving(s * x, y, z, (t, a) => { t.rotation.y = s * (rest + sin(TAU * a.beat * rate) * flap); });
  w.add(plate(outline.map(([px, py]) => [px * s, py]).slice()[s < 0 ? 'reverse' : 'slice'](), depth, 0.012), color, 0, 0, 0, glow); trim?.(w, s);
});

const MAKE = {
  suit: {
    none(k) { if (k.back === 'none') k.j.add(rbox(0.52, 0.52, 0.26), k.b, 0, 0.9, -0.44, CLOTH); k.paws = k.b; },
    bunny(k) {
      ears(k, 0.15, 1.56, 0, 0.16, e => { e.add(ball(0.1, 0.36, 0.055), k.a, 0, 0.3, 0, CLOTH); e.add(ball(0.055, 0.27, 0.03), k.b, 0, 0.3, 0.04, { glowB: 0.35, gloss: 0 }); });
      k.j.pair(ball(0.09, 0.075, 0.07), k.a, 0.075, 1.04, 0.41, CLOTH).pair(ball(0.06, 0.035, 0.03), k.b, 0.24, 1.07, 0.34, CLOTH); nose(k, k.b, 1.1, 0.46);
      k.j.add(rbox(0.09, 0.09, 0.03, 0.01), '#ffffff', 0, 0.95, 0.44, CLOTH); k.j.add(ball(0.16), k.a, 0, 0.56, -0.46, CLOTH); k.patch = 1; k.paws = k.a;
    },
    fox(k) {
      ears(k, 0.23, 1.52, 0, 0.3, e => { e.add(cone(0.15, 0.36, 4), k.a, 0, 0.14, 0, { ...CLOTH, scale: [1, 1, 0.5], paint: (c, v) => v.y > 0.08 && c.set('#2a1712') }); e.add(cone(0.09, 0.22, 4), k.b, 0, 0.11, 0.035, { ...CLOTH, scale: [1, 1, 0.5] }); });
      k.j.add(cone(0.17, 0.34), k.b, 0, 1.04, 0.5, { rx: PI / 2, ...CLOTH }); nose(k, INK, 1.05, 0.67); k.patch = 2;
      tail(k, [[0, 0.45, -0.38], [0, 0.42, -0.75], [0, 0.8, -1], [0, 1.25, -0.88]], t => 0.05 + 0.2 * sin(PI * Math.min(1, t * 0.92 + 0.04)) ** 0.8, k.a, 0.5, { paint: (c, v) => v.y > 0.52 && c.set(k.b) }); k.paws = '#2a1712';
    },
    tiger(k) {
      ears(k, 0.27, 1.53, 0, 0.4, e => { e.add(ball(0.14, 0.14, 0.06), k.a, 0, 0.06, 0, CLOTH); e.add(ball(0.08, 0.08, 0.03), '#ffe6d6', 0, 0.06, 0.05, CLOTH); });
      k.j.pair(ball(0.1, 0.08, 0.08), '#fff3e4', 0.08, 1.03, 0.41, CLOTH).pair(cone(0.02, 0.09, 6), '#ffffff', 0.06, 0.95, 0.44, { rx: PI, ...CLOTH }); nose(k, '#ff7a9a', 1.1, 0.48);
      tail(k, [[0, 0.45, -0.38], [0, 0.35, -0.8], [0.1, 0.8, -1.05], [0, 1.3, -0.95]], [0.08, 0.075], k.a, 0.5, { paint: (c, v) => (sin(v.y * 34 + v.z * 20) > 0.35 || v.y > 0.8) && c.set(k.b) }); k.paws = k.a;
    },
    cat(k) {
      ears(k, 0.24, 1.52, 0, 0.3, e => { e.add(cone(0.15, 0.32, 4), k.a, 0, 0.13, 0, { ...CLOTH, scale: [1, 1, 0.45] }); e.add(cone(0.09, 0.2, 4), k.b, 0, 0.11, 0.035, { ...LIT, scale: [1, 1, 0.45] }); });
      for (const s of [-1, 1]) for (const r of [-0.2, 0, 0.2]) k.j.add(drum(0.008, 0.008, 0.34, 5), k.c, s * 0.32, 1.06 + r * 0.2, 0.4, { rz: PI / 2 + s * r, ry: s * 0.5, ...LIT });
      nose(k, k.b, 1.1, 0.42); tail(k, [[0, 0.45, -0.38], [0, 0.35, -0.8], [0, 0.85, -1.05], [0, 1.35, -0.8]], [0.06, 0.05], k.c, 0.7, LIT); k.eye = k.c; k.paws = k.b;
    },
    panda(k) {
      ears(k, 0.28, 1.54, 0, 0.4, e => e.add(ball(0.15, 0.15, 0.08), k.b, 0, 0.05, 0, CLOTH)); k.j.pair(ball(0.115, 0.15, 0.05), k.b, 0.16, 1.19, 0.365, { rz: 0.4, ry: 0.35, ...CLOTH });
      k.j.add(ball(0.13, 0.095, 0.08), k.a, 0, 1.02, 0.4, CLOTH); nose(k, INK, 1.06, 0.48); k.j.add(ring(0.425, 0.09), k.b, 0, 0.86, 0, { rx: PI / 2, scale: [1, 1, 1.7], ...CLOTH }); k.eye = '#ffffff'; k.eyes = [0.15, 1.2, 0.41]; k.paws = k.b;
    },
    frog(k) {
      k.j.pair(ball(0.17), k.a, 0.21, 1.58, 0.12, CLOTH).pair(ball(0.12, 0.13, 0.06), '#fbfff0', 0.21, 1.6, 0.25, CLOTH); k.eyes = [0.21, 1.6, 0.29]; smile(k, 1.2, 0.27, INK, 0.018);
      k.j.pair(ball(0.06, 0.04, 0.03), k.c, 0.3, 1.12, 0.31, CLOTH); k.patch = 1; k.paws = k.b; k.tall = 1.7;
      const tongue = k.moving(0, 1.0, 0.4, (t, s) => { t.scale.z = 0.02 + max(0, sin(PI * s.beat / 2)) ** 12 * 1.2; }); tongue.add(limb([[0, 0, 0], [0, 0.02, 0.4], [0, 0.1, 0.8]], [0.035, 0.06]), k.c, 0, 0, 0, { glow: 0.4, gloss: 0 });
    },
    shark(k) {
      const jaw = (n, y, w, h, dir) => { for (let i = 0; i < n; i++) { const a = (i / (n - 1) - 0.5) * 2.5, x = sin(a) * w; k.j.add(cone(0.05, 0.13, 4), '#ffffff', x, y - (1 - cos(a)) * h * dir, Math.sqrt(max(0, 0.2 - x * x)) + 0.02, { rx: dir > 0 ? PI : 0, ...CLOTH }); } };
      jaw(9, 1.44, 0.36, 0.22, 1); jaw(8, 0.94, 0.34, -0.12, -1); k.j.add(plate([[0, 0], [0.46, 0], [0.4, 0.12], [0.5, 0.52], [0.18, 0.4]], 0.06, 0.03), k.a, 0, 0.98, -0.26, { ry: PI / 2, ...CLOTH });
      k.j.add(ball(0.33, 0.2, 0.3), k.a, 0, 1.58, 0.12, CLOTH).pair(ball(0.05), INK, 0.27, 1.63, 0.2, { gloss: 0.5 }); k.patch = 2;
      const f = k.moving(0, 0.42, -0.36, (t, s) => { t.rotation.y = sin(PI * s.beat) * 0.6; }); f.add(plate([[0, 0], [0.4, 0.1], [0.72, 0.52], [0.56, 0.06], [0.68, -0.26], [0.36, -0.1]], 0.05, 0.03), k.a, 0, 0, 0, { ry: PI / 2, ...CLOTH }); k.fins = true; k.paws = k.a; k.tall = 1.78;
    },
    dino(k) {
      for (let i = 0; i < 6; i++) { const a = -0.25 + i * 0.36; k.j.add(cone(0.1, 0.24, 4), k.b, 0, i < 4 ? 1.23 + cos(a) * 0.45 : 1.18 - (i - 3) * 0.24, i < 4 ? -sin(a) * 0.45 : -0.46, { rx: -Math.min(a, PI / 2), glow: 0.15, gloss: 0, scale: [0.45, 1, 1] }); }
      k.j.add(ball(0.4, 0.21, 0.52, 20), k.a, 0, 1.5, 0.3, CLOTH).pair(ball(0.1), k.a, 0.2, 1.66, 0.3, CLOTH).pair(ball(0.06, 0.07, 0.04), '#ffffff', 0.21, 1.68, 0.37, LIT).pair(ball(0.028, 0.045, 0.02), INK, 0.2, 1.68, 0.41, CLOTH).pair(ball(0.03), INK, 0.09, 1.55, 0.78, CLOTH); for (let i = 0; i < 11; i++) k.j.add(cone(0.035, 0.1, 5), '#ffffff', sin((i - 5) * 0.27) * 0.35, 1.36, 0.3 + cos((i - 5) * 0.27) * 0.44, { rx: PI, ...CLOTH });
      tail(k, [[0, 0.5, -0.25], [0, 0.32, -0.7], [0, 0.22, -1.15], [0, 0.45, -1.5]], [0.3, 0.03], k.a, 0.35); k.patch = 1; k.paws = k.a; k.tall = 1.72;
    },
    dragon(k) {
      k.j.pair(limb([[0, 0, 0], [0.1, 0.18, -0.08], [0.06, 0.4, -0.2]], [0.075, 0.012]), k.b, 0.18, 1.52, -0.02, { gloss: 0.6 }); for (let i = 0; i < 5; i++) k.j.add(cone(0.08, 0.2, 4), k.c, 0, 1.6 - i * 0.26, -0.2 - sin((i + 1) / 6 * PI) * 0.26, { rx: -0.7 - i * 0.2, scale: [0.4, 1, 1], ...PULSE });
      k.j.add(ball(0.2, 0.14, 0.18), k.a, 0, 1.04, 0.42, CLOTH).pair(ball(0.03), k.c, 0.07, 1.1, 0.57, LIT); k.patch = 1; k.eye = k.c; k.paws = k.b; k.tall = 1.66;
      wing(k, [[0, 0], [0.5, 0.5], [1.2, 0.72], [1.02, 0.3], [1.0, -0.14], [0.72, 0.02], [0.56, -0.3], [0.36, -0.08], [0.08, -0.34]], k.a, { flap: 0.45, glow: { glow: 0.12, gloss: 0 }, trim: (w, s) => w.add(limb([[0, 0, 0], [s * 0.5, 0.52, 0], [s * 1.2, 0.74, 0]], [0.045, 0.015]), k.b, 0, 0, 0.02, CLOTH) });
      tail(k, [[0, 0.45, -0.3], [0, 0.2, -0.75], [0.1, 0.25, -1.15], [0, 0.6, -1.4]], [0.17, 0.03], k.a, 0.5).add(plate(star(0.17, 2, 0.6), 0.04, 0.02), k.c, 0, 0.24, -1.12, LIT);
    },
    unicorn(k) {
      k.j.add(cone(0.085, 0.5, 20), k.c, 0, 1.79, 0.17, { rx: 0.3, glow: 0.75, gloss: 0, paint: (c, v) => sin(v.y * 60 + Math.atan2(v.x, v.z)) > 0.3 && c.multiplyScalar(0.45) });
      ears(k, 0.23, 1.52, 0, 0.3, e => { e.add(cone(0.08, 0.26, 10), k.a, 0, 0.12, 0, CLOTH); e.add(cone(0.045, 0.18, 8), k.b, 0, 0.1, 0.035, CLOTH); }); k.j.add(ball(0.2, 0.135, 0.14), k.b, 0, 1.0, 0.38, CLOTH).pair(ball(0.022), '#a8447c', 0.07, 1.02, 0.51, CLOTH);
      for (let i = 0; i < 9; i++) { const a = -0.3 + i * 0.27; k.j.add(ball(0.13, 0.13, 0.13, 10), hue(i / 9), sin(i * 2.2) * 0.07, a < PI / 2 ? 1.23 + cos(a) * 0.44 : 1.23 - (a - PI / 2) * 0.5, -sin(Math.min(a, PI / 2)) * 0.44, { glow: 0.35, gloss: 0 }); }
      for (let i = 0; i < 5; i++) tail(k, [[0, 0.6, -0.4], [(i - 2) * 0.06, 0.62, -0.72], [(i - 2) * 0.1, 0.3, -0.9], [(i - 2) * 0.13, 0.08, -0.95]], t => 0.03 + 0.05 * sin(PI * t), hue(i / 5), 0.4, { glow: 0.35, gloss: 0 }); k.paws = k.b; k.tall = 1.72;
    },
    axolotl(k) {
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const g = k.moving(s * 0.36, 1.18 + i * 0.13, -0.04, (t, w) => { t.rotation.z = s * sin(PI * w.beat + i) * 0.2; }), up = 0.12 + i * 0.16; g.add(limb([[0, 0, 0], [s * 0.2, up * 0.6, 0], [s * 0.44, up * 1.5, -0.04]], [0.05, 0.02]), k.b, 0, 0, 0, CLOTH); for (let n = 1; n < 7; n++) g.add(ball(0.05, 0.085, 0.03, 8), k.b, s * n * 0.068, up * 1.5 * (n / 6.5) ** 1.1 + 0.05, -0.02, PULSE); }
      smile(k, 1.06, 0.13); k.j.pair(ball(0.06, 0.035, 0.03), k.b, 0.25, 1.09, 0.33, CLOTH); k.eyes = [0.22, 1.2, 0.345]; k.patch = 1; k.paws = k.a;
      const f = k.moving(0, 0.5, -0.34, (t, s) => { t.rotation.y = sin(PI * s.beat) * 0.6; }); f.add(ball(0.1, 0.1, 0.42), k.a, 0, 0, -0.34, CLOTH).add(ball(0.02, 0.24, 0.42), k.b, 0, 0.04, -0.42, { glow: 0.2, gloss: 0 });
    },
    bee(k) {
      ears(k, 0.13, 1.6, 0.1, 0.35, e => { e.add(limb([[0, 0, 0], [0, 0.2, 0.02], [0, 0.34, 0.12]], [0.022, 0.018]), k.b, 0, 0, 0, CLOTH); e.add(ball(0.07), k.c, 0, 0.36, 0.13, PULSE); }); smile(k); k.j.pair(ball(0.06, 0.035, 0.03), '#ff8a5c', 0.25, 1.09, 0.33, CLOTH);
      k.j.add(cone(0.1, 0.3), k.b, 0, 0.42, -0.5, { rx: -PI / 2 - 0.3, gloss: 0.6 }); wing(k, Array.from({ length: 16 }, (_, i) => { const a = i / 16 * TAU; return [0.36 + cos(a) * 0.36, 0.22 + sin(a) * 0.24 + cos(a) * 0.12]; }), k.c, { rate: 8, flap: 0.3, glow: { glow: 0.45, gloss: 0 } });
      wing(k, Array.from({ length: 14 }, (_, i) => { const a = i / 14 * TAU; return [0.26 + cos(a) * 0.26, -0.12 + sin(a) * 0.16]; }), k.c, { rate: 8, flap: 0.3, rest: 0.6, glow: { glow: 0.35, gloss: 0 } }); k.paws = k.b; k.tall = 1.66;
    },
    octopus(k) {
      k.cloth.add(ball(0.56, 0.52, 0.55, 26), k.a, 0, 1.42, -0.06); k.eyes = [0.19, 1.27, 0.46]; smile(k, 1.06, 0.08); for (const [x, y, z, r] of [[0.3, 1.75, 0.22, 0.07], [-0.12, 1.88, 0.2, 0.05], [-0.36, 1.68, 0.2, 0.06], [0.08, 1.92, -0.1, 0.08]]) k.j.add(ball(r, r * 0.6, r), k.b, x, y, z, PULSE);
      for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU, t = k.moving(sin(a) * 0.3, 0.5, cos(a) * 0.3, (m, s) => { m.rotation.x = 0.1 + sin(PI * s.beat + i * 1.6) * 0.32; m.rotation.y = a; }); t.add(limb([[0, 0, 0], [0, -0.1, 0.3], [0, -0.34, 0.5], [0, -0.22, 0.78]], [0.12, 0.03]), k.a, 0, 0, 0, CLOTH); for (let n = 0; n < 4; n++) t.add(ball(0.04, 0.02, 0.04, 8), k.c, 0, [-0.02, -0.13, -0.26, -0.24][n] + 0.09, 0.14 + n * 0.15, LIT); }
      k.paws = k.a; k.tall = 1.94; k.wide = 0.12; k.face = 0.14;
    },
    jelly(k) {
      k.j.add(dome([[0.004, 0.62], [0.28, 0.56], [0.52, 0.38], [0.66, 0.12], [0.68, -0.04], [0.6, -0.06], [0.004, 0.02]], 32), k.b, 0, 1.38, 0, { glow: 0.42, gloss: 0, paint: (c, v, s) => { if (sin(Math.atan2(v.x, v.z) * 8) > 0.75) { c.set(k.c); s[1] = 0.8; } } });
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, long = i % 2 ? 1.05 : 0.75, t = k.moving(sin(a) * 0.6, 1.34, cos(a) * 0.6, (m, s) => { m.rotation.x = cos(a) * sin(PI * s.beat + i) * 0.16; m.rotation.z = -sin(a) * sin(PI * s.beat + i) * 0.16; }); if (cos(a) > 0.75) { t.add(ball(0.03), k.c, 0, -0.04, 0, LIT); continue; } t.add(limb([[0, 0, 0], [0.05, -long * 0.3, 0], [-0.05, -long * 0.65, 0], [0.03, -long, 0]], [0.028, 0.012], { sides: 6 }), i % 2 ? k.c : k.b, 0, 0, 0, { glow: 0.8, gloss: 0 }); }
      k.eye = k.c; k.paws = k.b; k.tall = 1.98; k.wide = 0.2;
    },
    lobster(k) {
      k.j.pair(limb([[0, 0, 0], [0.12, 0.35, 0.1], [0.5, 0.75, -0.1], [0.75, 0.72, -0.45]], [0.028, 0.01]), k.a, 0.1, 1.58, 0.15, CLOTH).pair(drum(0.03, 0.04, 0.2, 8), k.a, 0.19, 1.6, 0.3, CLOTH).pair(ball(0.1), '#ffffff', 0.19, 1.72, 0.34, CLOTH); k.eyes = [0.19, 1.73, 0.42]; k.hatZ = -0.08;
      for (let i = 0; i < 4; i++) k.j.add(ring(0.42 - (i === 3 ? 0.03 : 0), 0.05), i % 2 ? k.a : k.b, 0, 0.42 + i * 0.17, 0, { rx: PI / 2, scale: [1, 1, 1.1], ...CLOTH }); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.j.add(limb([[0, 0, 0], [s * 0.2, 0.04, 0], [s * 0.3, -0.18, 0.02]], [0.04, 0.015]), k.b, s * 0.38, 0.36 + i * 0.14, -0.05, CLOTH);
      const t = k.moving(0, 0.42, -0.36, (m, s) => { m.rotation.x = -abs(sin(PI * s.beat)) * 0.4; }); for (let i = 0; i < 3; i++) t.add(ball(0.26 - i * 0.05, 0.13, 0.15), i % 2 ? k.b : k.a, 0, -0.05 * i, -0.14 - i * 0.18, CLOTH); for (const a of [-0.7, 0, 0.7]) t.add(ball(0.11, 0.03, 0.2), k.a, sin(a) * 0.2, -0.13, -0.68 - cos(a) * 0.08, { ry: a, ...CLOTH });
      smile(k, 1.08, 0.1); k.claws = true; k.paws = k.a; k.tall = 1.68;
    },
    penguin(k) {
      k.patch = 2; k.j.add(cone(0.1, 0.26), k.c, 0, 1.08, 0.5, { rx: PI / 2, scale: [1, 1, 0.7], ...CLOTH }).pair(ball(0.06, 0.035, 0.03), '#ff9ab0', 0.27, 1.07, 0.32, CLOTH).add(cone(0.14, 0.28, 4), k.a, 0, 0.4, -0.44, { rx: -2.2, ...CLOTH }); k.fins = true; k.paws = k.a; k.toes = k.c;
      k.j.add(ring(0.44, 0.055), '#e4322e', 0, 0.96, 0, { rx: PI / 2, ...CLOTH }).add(rbox(0.13, 0.36, 0.05), '#e4322e', 0.2, 0.8, 0.43, { rx: -0.1, rz: 0.1, ...CLOTH });
    },
    flamingo(k) {
      const n = k.moving(0, 1.5, 0, (t, s) => { t.rotation.x = abs(sin(PI * s.beat)) * 0.14; t.rotation.z = sin(PI * s.beat / 2) * 0.12; });
      n.add(limb([[0, 0, 0], [0, 0.22, -0.2], [0, 0.52, -0.12], [0, 0.72, 0.1], [0, 0.98, 0.06], [0, 1.02, 0.2]], [0.15, 0.1]), k.a, 0, 0, 0, CLOTH).add(ball(0.17, 0.16, 0.2), k.a, 0, 1.05, 0.2, CLOTH).add(limb([[0, 0, 0], [0, 0, 0.16], [0, -0.12, 0.25]], [0.085, 0.02]), '#fff0e2', 0, 1.02, 0.33, { ...CLOTH, paint: (c, v) => v.z > 0.17 && c.set(INK) }).pair(ball(0.035), INK, 0.14, 1.1, 0.27, { gloss: 0.6 });
      k.crown = n; k.hatZ = 0.2; k.hatSize = 0.5; wing(k, [[0, 0.2], [0.5, 0.3], [0.8, 0.08], [0.62, 0.02], [0.7, -0.16], [0.46, -0.16], [0.4, -0.34], [0.05, -0.3]], k.b, { rest: 1, flap: 0.35, y: 0.9, glow: { glow: 0.12, gloss: 0 } }); for (let i = 0; i < 5; i++) k.j.add(ball(0.06, 0.05, 0.24), k.c, (i - 2) * 0.08, 0.56, -0.5, { rx: 0.5, ry: (i - 2) * -0.25, ...CLOTH }); k.toes = '#ff9a5c'; k.paws = k.b; k.tall = 2.72;
    },
    giraffe(k) {
      const n = k.moving(0, 1.45, 0, (t, s) => { t.rotation.x = abs(sin(PI * s.beat)) * 0.08; t.rotation.z = sin(PI * s.beat / 2) * 0.1; }, true);
      n.add(limb([[0, 0, 0], [0, 0.4, 0], [0, 0.85, 0.02], [0, 1.1, 0.06]], [0.25, 0.14], { sides: 18 }), k.a); const h = new Joint(fabric.material, 0, 1.1, 0.06); n.hold(h);
      h.add(ball(0.2, 0.18, 0.2), k.a, 0, 0.06, 0.04, CLOTH).add(ball(0.13, 0.11, 0.17), '#f7deb0', 0, 0, 0.24, CLOTH).pair(ball(0.02), k.b, 0.05, 0.05, 0.4, CLOTH).pair(ball(0.045), INK, 0.17, 0.12, 0.13, { gloss: 0.6 }).pair(drum(0.02, 0.025, 0.2, 8), k.a, 0.08, 0.3, 0, CLOTH).pair(ball(0.05), k.c, 0.08, 0.41, 0, PULSE).pair(ball(0.13, 0.06, 0.03), k.a, 0.27, 0.14, -0.02, { rz: 0.3, ...CLOTH });
      k.crown = n; k.hatZ = 0.1; k.hatSize = 0.5; tail(k, [[0, 0.55, -0.4], [0, 0.45, -0.6], [0, 0.2, -0.65]], [0.03, 0.02], k.a, 0.8).add(ball(0.06, 0.1, 0.06), k.b, 0, -0.38, -0.25, CLOTH); k.paws = k.b; k.tall = 2.8;
    },
    elephant(k) {
      [-1, 1].forEach(s => { const e = k.moving(s * 0.36, 1.28, -0.02, (t, w) => { t.rotation.y = s * (0.15 + abs(sin(PI * w.beat)) * 0.65); }); e.add(ball(0.36, 0.42, 0.05, 20), k.a, s * 0.3, 0, 0, CLOTH).add(ball(0.26, 0.31, 0.03, 18), k.b, s * 0.3, -0.02, 0.035, CLOTH); });
      const t = k.moving(0, 1.05, 0.38, (m, s) => { m.rotation.x = -0.15 - abs(sin(PI * s.beat / 2)) * 0.7; m.rotation.z = sin(PI * s.beat) * 0.2; }); t.add(limb([[0, 0, -0.04], [0, -0.06, 0.2], [0, -0.34, 0.32], [0, -0.44, 0.52], [0, -0.3, 0.66]], [0.14, 0.055]), k.a, 0, 0, 0, { ...CLOTH, paint: (c, v) => sin((v.y - v.z) * 60) > 0.7 && c.multiplyScalar(0.75) });
      k.j.pair(limb([[0, 0, 0], [0.02, -0.12, 0.12], [0.02, -0.06, 0.28]], [0.045, 0.01]), '#fffbe8', 0.18, 1.0, 0.36, { gloss: 0.3 }); tail(k, [[0, 0.5, -0.4], [0, 0.35, -0.55], [0, 0.2, -0.52]], [0.03, 0.02], k.a, 0.8); k.paws = k.a; k.toes = k.a;
    },
    cow(k) {
      ears(k, 0.36, 1.42, 0, 1.2, e => e.add(ball(0.07, 0.17, 0.04), k.a, 0, 0.12, 0, CLOTH)); k.j.pair(limb([[0, 0, 0], [0.14, 0.06, 0], [0.18, 0.22, 0.02]], [0.06, 0.012]), '#f0dcae', 0.2, 1.54, 0, { gloss: 0.3 }).add(ball(0.23, 0.14, 0.14), '#ffb0b8', 0, 1.0, 0.37, CLOTH).pair(ball(0.03, 0.035, 0.02), '#b8606e', 0.08, 1.02, 0.5, CLOTH);
      k.j.add(ring(0.43, 0.03), '#a8322a', 0, 0.84, 0, { rx: PI / 2, ...CLOTH }).add(lathe([[0.004, 0.09], [0.05, 0.08], [0.07, 0], [0.095, -0.08], [0.08, -0.085]], 16), k.c, 0, 0.74, 0.46, CHROME); tail(k, [[0, 0.55, -0.4], [0, 0.45, -0.6], [0, 0.15, -0.65]], [0.03, 0.02], k.a, 0.8).add(ball(0.06, 0.1, 0.06), k.b, 0, -0.42, -0.25, CLOTH); k.paws = k.b;
    },
    snail(k) {
      const shell = k.moving(0, 1.02, -0.56, (t, s) => { t.rotation.z = sin(PI * s.beat) * 0.12; }); for (let i = 0; i < 26; i++) { const a = i * 0.52, r = 0.56 * (1 - i / 30); shell.add(ball(0.24 * (1 - i / 34), 0.24 * (1 - i / 34), 0.24 + i * 0.004, 10), hue(0.02 + i * 0.012, 0.6).lerp(new THREE.Color(k.b), 0.65), sin(a) * r * 0.75, cos(a) * r * 0.75, -0.02 - i * 0.004, { glow: i % 4 === 0 ? 0.3 : 0, gloss: 0.3 }); }
      ears(k, 0.15, 1.56, 0.12, 0.2, e => { e.add(limb([[0, 0, 0], [0, 0.18, 0.02], [0, 0.36, 0.04]], [0.045, 0.03]), k.a, 0, 0, 0, CLOTH); e.add(ball(0.09), '#ffffff', 0, 0.4, 0.05, CLOTH); e.add(ball(0.045, 0.055, 0.03), INK, 0, 0.4, 0.13, { gloss: 0.5 }); }); k.noEyes = true; smile(k, 1.15, 0.13); k.j.pair(ball(0.06, 0.035, 0.03), k.b, 0.25, 1.15, 0.33, CLOTH); k.patch = 1; k.paws = k.a; k.tall = 1.66;
    },
    disco(k) {
      const m = k.moving(0, 1.5, 0, (t, s) => { t.rotation.y = s.beat * 0.4; }), R = 0.52, rows = 11; for (let r = 0; r < rows; r++) { const e = ((r + 0.5) / rows - 0.5) * PI, n = Math.max(4, Math.round(cos(e) * 22)); for (let i = 0; i < n; i++) { const a = i / n * TAU, g = new THREE.BoxGeometry(R * cos(e) * TAU / n * 0.9, R * PI / rows * 0.88, 0.03), h = (i * 7 + r * 13) % 11; m.add(g, h === 0 ? k.c : h === 5 ? '#ffffff' : k.b, sin(a) * cos(e) * R, sin(e) * R, cos(a) * cos(e) * R, { ry: a, rx: -e, glowB: h === 0 || h === 5 ? 0.9 : 0, gloss: 1 }); } }
      m.add(ball(R - 0.02, R - 0.02, R - 0.02, 20), '#0b0b10', 0, 0, 0, CLOTH); k.noEyes = true; k.paws = k.b; k.shiny = 1; k.tall = 1.98; k.wide = 0.12; k.face = 0.14; k.faceY = 1.42;
    },
    tv(k) {
      short(k, 1.32); k.j.add(rbox(1.02, 0.78, 0.6, 0.1), k.b, 0, 1.42, 0.05, CLOTH).add(rbox(0.7, 0.56, 0.05, 0.06), '#07090c', -0.1, 1.42, 0.36, { gloss: 0.5 }).add(drum(0.05, 0.05, 0.05, 12), INK, 0.38, 1.56, 0.36, { rx: PI / 2 }).add(drum(0.05, 0.05, 0.05, 12), INK, 0.38, 1.42, 0.36, { rx: PI / 2 }).pair(drum(0.012, 0.012, 0.5, 6), '#c8ccd6', 0.15, 2.02, 0, { rz: -0.5 }).pair(ball(0.035), k.c, 0.27, 2.23, 0, LIT);
      for (let i = 0; i < 9; i++) { const bar = k.moving(-0.1 - 0.28 + i * 0.07, 1.2, 0.395, (t, s) => { t.scale.y = 0.12 + (i < 3 ? s.low : i < 6 ? s.mid : s.high) * (0.65 + 0.55 * sin(s.beat * 5 + i * 2.1) ** 2); }); bar.add(rbox(0.05, 0.44, 0.01, 0.004), hue(0.42 - i * 0.045).lerp(new THREE.Color(k.c), 0.35), 0, 0.22, 0, LIT); } k.noEyes = true; k.paws = k.b; k.tall = 1.8; k.wide = 0.2; k.face = 0.05; k.faceY = 1.42;
    },
    speaker(k) {
      k.noBody = true; k.j.add(rbox(0.92, 0.78, 0.66, 0.06), k.a, 0, 0.62, 0, CLOTH).add(rbox(0.78, 0.78, 0.58, 0.06), k.a, 0, 1.4, 0, CLOTH); for (const [y, r, w] of [[0.62, 0.32, 0.34], [1.3, 0.2, 0.3]]) { k.j.add(ring(r, 0.03), k.c, 0, y, w, LIT); const c = k.moving(0, y, w - 0.02, (t, s) => { t.scale.setScalar(1 + s.kick * 0.12); t.position.z = w - 0.02 + s.kick * 0.07; }); c.add(lathe([[r * 0.94, 0.05], [r * 0.4, -0.05], [r * 0.34, 0.01], [0.004, 0.05]], 28), k.b, 0, 0, 0, { rx: PI / 2, gloss: 0.5 }); }
      k.eyes = [0.17, 1.65, 0.31]; k.eye = k.c; k.paws = k.b; k.tall = 1.79; k.wide = 0.1; k.face = 0.02; k.faceY = 1.65;
    },
    robot(k) {
      short(k, 1.3); k.j.add(rbox(0.8, 0.62, 0.7, 0.1), k.a, 0, 1.36, 0, CHROME).add(rbox(0.62, 0.26, 0.05, 0.04), '#05070a', 0, 1.36, 0.345, { gloss: 0.5 }).pair(drum(0.11, 0.11, 0.1, 18), k.b, 0.41, 1.36, 0, { rz: PI / 2, gloss: 0.6 }).add(drum(0.015, 0.015, 0.26, 6), k.a, 0, 1.78, 0).add(ball(0.07), k.c, 0, 1.93, 0, PULSE).add(rbox(0.46, 0.34, 0.08, 0.03), k.b, 0, 0.74, 0.4, { gloss: 0.6 });
      for (let i = 0; i < 6; i++) k.j.add(ball(0.035), i % 2 ? k.c : '#ff3b3b', -0.12 + (i % 3) * 0.12, i < 3 ? 0.8 : 0.68, 0.45, i % 2 ? LIT : PULSE); k.eyes = [0.15, 1.37, 0.36]; k.eye = k.c; k.eyeBig = 1.35; k.shiny = 1; k.paws = k.a; k.tall = 1.66; k.wide = 0.04;
    },
    astronaut(k) {
      k.j.add(ring(0.43, 0.075), k.b, 0, 0.94, 0, { rx: PI / 2, gloss: 0.5 }).add(ball(0.56, 0.54, 0.56, 26), k.a, 0, 1.38, -0.04, { gloss: 0.1 }).add(ball(0.44, 0.36, 0.2, 26), '#0a1626', 0, 1.36, 0.37, { gloss: 1 }).add(ring(0.42, 0.035, TAU, 40), k.b, 0, 1.36, 0.36, { scale: [1.04, 0.86, 1], gloss: 0.5 }).add(rbox(0.7, 0.72, 0.3, 0.08), k.a, 0, 0.9, -0.52, { gloss: 0.1 }).pair(ball(0.05), k.c, 0.24, 1.16, -0.69, LIT).add(rbox(0.34, 0.22, 0.07, 0.03), k.b, 0, 0.68, 0.42, { gloss: 0.4 });
      for (let i = 0; i < 3; i++) k.j.add(ball(0.03), [k.c, '#ff4f4f', '#ffd23e'][i], -0.09 + i * 0.09, 0.68, 0.47, PULSE); k.eyes = [0.15, 1.34, 0.555]; k.eye = k.c; k.paws = k.b; k.tall = 1.92; k.wide = 0.14; k.face = 0.19;
    },
    alien(k) {
      k.j.add(ball(0.55, 0.48, 0.47, 26), k.a, 0, 1.45, 0, { gloss: 0.15 }).pair(ball(0.19, 0.12, 0.07, 18), INK, 0.22, 1.36, 0.4, { rz: 0.45, ry: 0.42, gloss: 1 }).pair(ball(0.03), '#ffffff', 0.17, 1.41, 0.475, LIT); smile(k, 1.1, 0.06, k.b); k.noEyes = true; ears(k, 0.2, 1.82, 0, 0.35, e => { e.add(drum(0.018, 0.025, 0.32, 8), k.a, 0, 0.14, 0, CLOTH); e.add(ball(0.075), k.c, 0, 0.32, 0, PULSE); }); k.patch = 1; k.paws = k.a; k.tall = 1.92; k.wide = 0.12; k.face = 0.1; k.faceY = 1.36;
    },
    skeleton(k) { k.noEyes = true; k.paws = k.c; k.toes = k.c; k.pawGlow = 0.5; },
    ghost(k) {
      k.noBody = true; k.noFeet = true; const g = k.moving(0, 0, 0, (t, s) => { t.position.y = 0.1 + sin(PI * s.beat / 2) * 0.07; t.rotation.y = sin(PI * s.beat / 4) * 0.12; });
      g.add(lathe([[0.004, 1.74], [0.22, 1.69], [0.4, 1.5], [0.46, 1.2], [0.48, 0.8], [0.54, 0.45], [0.62, 0.16], [0.56, 0.14], [0.4, 0.6]], 48), k.a, 0, 0, 0, { glow: 0.3, gloss: 0, paint: (c, v) => { if (v.y < 0.6) { const a = Math.atan2(v.x, v.z); v.y += sin(a * 7) * 0.09 * (0.6 - v.y) * 2; c.lerp(new THREE.Color(k.b), (0.6 - v.y)); } } }).add(ball(0.09, 0.13, 0.04), '#1a1c30', 0, 0.98, 0.45, CLOTH); k.crown = g; k.eyes = [0.16, 1.32, 0.44]; k.eyeBig = 1.6; k.paws = k.a; k.tall = 1.73; k.wide = 0.05; k.face = 0.03;
    },
    banana(k) {
      k.noBody = true; k.j.add(limb([[0, 0.12, 0.12], [0, 0.5, -0.02], [0, 1.0, -0.06], [0, 1.6, 0.02], [0, 2.1, 0.24], [0, 2.28, 0.36]], t => t < 0.06 ? 0.12 + t * 4 : t > 0.72 ? 0.42 - (t - 0.72) * 1.28 : 0.42 - abs(t - 0.4) * 0.08, { sides: 6, rings: 40 }), k.a, 0, 0, 0, { flat: true, gloss: 0.06, paint: (c, v) => v.y > 2.16 && c.set(k.b) }); k.eyes = [0.15, 1.2, 0.33]; smile(k, 1.02, 0.12); k.paws = '#ffffff'; k.tall = 2.24; k.hatZ = 0.32; k.hatSize = 0.55; k.face = -0.05;
    },
    pineapple(k) {
      if (k.hat === 'none') for (let r = 0; r < 4; r++) for (let i = 0; i < 9 - r; i++) { const a = i / (9 - r) * TAU + r * 0.4, up = 0.35 + r * 0.32; k.j.add(cone(0.085, 0.5 + r * 0.05, 4), k.c, sin(a) * (0.24 - r * 0.05) * 1.3, 1.62 + r * 0.12, cos(a) * (0.24 - r * 0.05) * 1.3, { ry: a, rx: PI / 2 - Math.min(1.45, up + 0.25), scale: [1, 1, 0.3], gloss: 0, glow: 0.1, paint: (c, v) => c.multiplyScalar(0.65 + v.y) }); } smile(k); k.paws = k.b;
    },
    mushroom(k) {
      k.j.add(dome([[0.004, 0.66], [0.3, 0.6], [0.6, 0.38], [0.78, 0.08], [0.76, -0.04], [0.6, -0.06], [0.36, 0.02], [0.004, 0.04]], 36), k.b, 0, 1.44, 0, { ...CLOTH, paint: (c, v) => v.y < 0.03 && Math.hypot(v.x, v.z) < 0.74 && c.set(k.a) }); for (const [a, e, r] of [[0, 0.75, 0.14], [1.1, 0.5, 0.12], [2, 0.9, 0.11], [3, 0.45, 0.14], [4.1, 0.8, 0.13], [5.2, 0.5, 0.13], [0.4, 1.35, 0.1]]) k.j.add(ball(r, r, 0.04), k.c, sin(a) * cos(e) * 0.8, 1.44 + sin(e) * 0.61, cos(a) * cos(e) * 0.8, { ry: a, rx: -e * 1.05, glow: 0.35, gloss: 0 });
      smile(k); k.j.pair(ball(0.06, 0.035, 0.03), '#ff9a8a', 0.25, 1.09, 0.33, CLOTH); k.paws = k.a; k.tall = 2.08; k.wide = 0.25;
    },
    cactus(k) { const s = (x, y, z, ry) => k.j.add(cone(0.012, 0.09, 4), k.b, x, y, z, { ry, rx: PI / 2, ...CLOTH }); for (let i = 0; i < 40; i++) { const a = i * 2.4, y = 0.4 + i * 0.022; if (cos(a) > 0.55 && y > 0.95) continue; s(sin(a) * 0.45, y, cos(a) * 0.45, a); } for (let i = 0; i < 6; i++) k.j.add(ball(0.07, 0.05, 0.13), k.c, sin(i / 6 * TAU) * 0.13, 1.68, cos(i / 6 * TAU) * 0.13, { ry: i / 6 * TAU, rx: -0.4, glowB: 0.5, gloss: 0 }); k.j.add(ball(0.07), '#ffe066', 0, 1.71, 0, LIT); smile(k); k.paws = k.a; },
  },

  // The top of the head is at 0 here, whatever costume is underneath. w is how much wider than usual the head is.
  hat: {
    bucket(j, k) { for (let r = 0; r < 4; r++) for (let i = 0; i < 16; i++) { const a = (i + r * 0.5) / 16 * TAU, R = [0.56, 0.45, 0.41, 0.3][r]; j.add(ball(0.12, 0.11, 0.12, 8), (i + r) % 2 ? k.b : k.c, sin(a) * R, [-0.22, -0.13, 0.03, 0.14][r], cos(a) * R, { glow: 0.12, gloss: 0 }); } j.add(ball(0.32, 0.12, 0.32), k.b, 0, 0.12, 0, CLOTH); },
    headphones(j, k) { j.add(ring(0.49, 0.045, PI, 30), k.b, 0, -0.42, 0, { gloss: 0.6 }).pair(drum(0.19, 0.19, 0.16, 22), k.a, 0.5, -0.44, 0, { rz: PI / 2, gloss: 0.4 }).pair(ring(0.15, 0.028), k.c, 0.59, -0.44, 0, { ry: PI / 2, ...PULSE }).pair(cone(0.13, 0.28, 4), k.b, 0.26, 0.1, 0, { rz: -0.4, scale: [1, 1, 0.5], gloss: 0.4 }).pair(cone(0.08, 0.17, 4), k.c, 0.26, 0.09, 0.035, { rz: -0.4, scale: [1, 1, 0.5], ...LIT }); },
    mohawk(j, k) { for (let i = 0; i < 9; i++) { const a = -0.75 + i * 0.28; j.add(cone(0.085, 0.42 + 0.12 * sin(i / 8 * PI), 6), i % 2 ? k.b : k.c, 0, -0.42 + cos(a) * 0.58, -sin(a) * 0.58, { rx: -a, glow: i % 2 ? 0.4 : 0, glowB: i % 2 ? 0 : 0.9, gloss: 0, scale: [0.6, 1, 1] }); } },
    halo(j, k, moving) { const h = moving(0, 0.34, 0, (t, s) => { t.position.y = 0.34 + sin(PI * s.beat / 2) * 0.05; t.rotation.z = 0.12 + sin(PI * s.beat / 4) * 0.08; }); h.add(ring(0.33, 0.035), k.c, 0, 0, 0, { rx: PI / 2, glow: 1.4, gloss: 0 }); },
    flowers(j, k) { for (let i = 0; i < 11; i++) { const a = i / 11 * TAU, big = i % 2 ? 0.085 : 0.115, c = [k.b, k.c, '#ffffff', '#ffd23e'][i % 4]; for (let p = 0; p < 5; p++) j.add(ball(big * 0.62, big * 0.62, 0.03, 8), c, sin(a) * 0.42 + cos(a) * cos(p / 5 * TAU) * big * 0.7, -0.24 + sin(p / 5 * TAU) * big * 0.7 + 0.03 * sin(i * 2), cos(a) * 0.42 - sin(a) * cos(p / 5 * TAU) * big * 0.7, { ry: a, glow: 0.12, gloss: 0 }); j.add(ball(big * 0.4), '#ffb01a', sin(a) * 0.45, -0.24 + 0.03 * sin(i * 2), cos(a) * 0.45, CLOTH); } j.add(ring(0.4, 0.035), '#2f8f4a', 0, -0.25, 0, { rx: PI / 2, ...CLOTH }); },
    crown(j, k) { j.add(drum(0.34, 0.31, 0.16, 28, true), '#ffc83a', 0, -0.02, 0, { gloss: 0.45 }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; j.add(cone(0.1, 0.24, 4), '#ffc83a', sin(a) * 0.345, 0.16, cos(a) * 0.345, { ry: a, scale: [1, 1, 0.35], gloss: 0.45 }).add(ball(0.045), i % 2 ? k.c : k.b, sin(a) * 0.35, 0.3, cos(a) * 0.35, PULSE).add(ball(0.035), i % 2 ? '#ff3b6b' : '#3bd0ff', sin(a) * 0.335, -0.01, cos(a) * 0.335, LIT); } },
    wizard(j, k) { j.add(lathe([[0.72, -0.17], [0.7, -0.14], [0.4, -0.1], [0.36, -0.06], [0.24, 0.32], [0.004, 0.62]], 32), k.b, 0, 0, 0, CLOTH).add(limb([[0, 0.5, 0], [0.04, 0.75, -0.02], [0.2, 0.92, -0.05]], [0.09, 0.01]), k.b, 0, 0, 0, CLOTH).add(ring(0.37, 0.035), k.c, 0, -0.06, 0, { rx: PI / 2, ...LIT }).add(ball(0.06), k.c, 0.21, 0.9, -0.05, PULSE); for (let i = 0; i < 7; i++) { const a = i * 2.4, y = 0.05 + i * 0.055, r = 0.35 - y * 0.46; j.add(plate(star(0.06), 0.015, 0), k.c, sin(a) * r, y, cos(a) * r, { ry: a, rx: -0.3, ...LIT }); } },
    party(j, k) { j.add(lathe(Array.from({ length: 25 }, (_, i) => [0.25 * (1 - i / 24) + 0.003, i / 24 * 0.62 - 0.31]), 24), k.b, 0.05, 0.22, 0, { rz: -0.14, ...CLOTH, paint: (c, v) => sin(v.y * 36 + Math.atan2(v.x, v.z)) > 0 && c.set(k.c) }); for (let i = 0; i < 10; i++) j.add(cone(0.03, 0.2, 4), hue(i / 10), 0.095 + sin(i * 2.4) * 0.05, 0.56, cos(i * 2.4) * 0.05, { rx: cos(i * 2.4) * 0.9, rz: -sin(i * 2.4) * 0.9, glow: 0.5, gloss: 0 }); },
    propeller(j, k, moving) { j.add(new THREE.SphereGeometry(0.4, 24, 10, 0, TAU, 0, PI / 2), k.b, 0, -0.26, 0, { ...CLOTH, scale: [1.02, 0.85, 1.02], paint: (c, v) => c.set(['#ff4a4a', '#ffd23e', '#3bb8ff', '#5ad46a'][Math.floor((Math.atan2(v.x, v.z) / TAU + 1) * 8) % 4]) }).add(ball(0.24, 0.025, 0.2), '#ff4a4a', 0, -0.24, 0.44, CLOTH).add(drum(0.02, 0.02, 0.16, 8), '#c8ccd6', 0, 0.14, 0); const p = moving(0, 0.22, 0, (t, s) => { t.rotation.y = s.time * (4 + s.energy * 22); }); p.pair(ball(0.24, 0.018, 0.065), k.c, 0.22, 0, 0, { rx: 0.3, ...LIT }).add(ball(0.045), '#ffd23e', 0, 0, 0, CLOTH); },
    buns(j, k) { j.pair(ball(0.2, 0.19, 0.2, 18), k.b, 0.3, 0.02, -0.04, { ...CLOTH, paint: (c, v) => sin(v.y * 40 + v.x * 20) > 0.6 && c.multiplyScalar(0.75) }).pair(ring(0.15, 0.03), k.c, 0.24, -0.1, -0.02, { rx: PI / 2, ry: 0, ...LIT }).pair(limb([[0, 0, 0], [0.1, -0.2, 0.05], [0.12, -0.55, 0.12]], [0.05, 0.015]), k.b, 0.4, -0.04, 0.08, CLOTH); },
    antlers(j, k) { for (const s of [-1, 1]) { j.add(limb([[0, 0, 0], [s * 0.2, 0.2, -0.04], [s * 0.26, 0.5, 0], [s * 0.16, 0.76, 0.06]], [0.045, 0.012]), k.c, s * 0.14, -0.08, 0, PULSE); for (const [x, y, l, a] of [[0.15, 0.16, 0.24, 1.1], [0.25, 0.4, 0.26, 1], [0.24, 0.56, 0.18, 0.8]]) j.add(cone(0.028, l, 6), k.c, s * (0.14 + x + sin(a) * l * 0.4), -0.08 + y + cos(a) * l * 0.4, 0.02, { rz: -s * a, ...LIT }); } },
    cowboy(j, k) { j.add(lathe([[0.004, 0.27], [0.2, 0.3], [0.29, 0.24], [0.33, -0.08], [0.45, -0.12], [0.7, -0.08], [0.71, -0.1], [0.45, -0.16], [0.3, -0.12]], 36), k.b, 0, 0, 0, { ...CLOTH, paint: (c, v) => { if (Math.hypot(v.x, v.z) > 0.36) v.y += (v.x / 0.7) ** 2 * 0.24; else if (v.y > 0.2) v.y -= Math.exp(-((v.x / 0.09) ** 2)) * 0.12; } }).add(ring(0.33, 0.03), k.c, 0, -0.06, 0, { rx: PI / 2, ...PULSE }).add(plate(star(0.075), 0.02, 0.005), '#ffd23e', 0, 0.04, 0.33, CHROME); },
    cone(j, k) { j.add(rbox(0.72, 0.07, 0.72, 0.02), '#f0530f', 0, -0.06, 0, CLOTH).add(drum(0.06, 0.29, 0.74, 26), '#ff5a12', 0, 0.33, 0, { ...CLOTH, paint: (c, v, s) => { c.set('#ff5a12'); } }).add(drum(0.147, 0.2, 0.16, 26), '#ffffff', 0, 0.38, 0, { glow: 0.45, gloss: 0, scale: [1.06, 1, 1.06] }); },
    duck(j, k, moving) { const d = moving(0, 0, 0, (t, s) => { t.rotation.z = sin(PI * s.beat) * 0.16; t.position.y = abs(sin(PI * s.beat)) * 0.05; }); d.add(ball(0.27, 0.2, 0.32, 20), '#ffd21a', 0, 0.12, -0.03, { gloss: 0.1 }).add(ball(0.18, 0.18, 0.18, 18), '#ffd21a', 0, 0.4, 0.14, { gloss: 0.1 }).add(cone(0.09, 0.24, 6), '#ffd21a', 0, 0.24, -0.34, { rx: -0.9, gloss: 0.1 }).add(ball(0.09, 0.035, 0.1), '#ff7a12', 0, 0.38, 0.33, CLOTH).pair(ball(0.03), INK, 0.085, 0.46, 0.28, CLOTH).pair(ball(0.07, 0.12, 0.19), '#f5bd00', 0.25, 0.15, -0.05, CLOTH); },
    cake(j, k, moving) { j.add(drum(0.42, 0.42, 0.24, 30), '#ffe3ef', 0, 0.04, 0, CLOTH).add(drum(0.29, 0.29, 0.2, 26), k.b, 0, 0.26, 0, CLOTH); for (let i = 0; i < 14; i++) j.add(ball(0.055), i % 2 ? k.b : '#ffffff', sin(i / 14 * TAU) * 0.4, 0.16, cos(i / 14 * TAU) * 0.4, CLOTH); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, x = sin(a) * 0.18, z = cos(a) * 0.18; j.add(drum(0.022, 0.022, 0.2, 8), hue(i / 5), x, 0.45, z, CLOTH); const f = moving(x, 0.55, z, (t, s) => { t.scale.set(1, 0.8 + 0.4 * sin(s.time * 17 + i * 3), 1); }); f.add(ball(0.03, 0.065, 0.03, 8), '#ffb040', 0, 0.06, 0, { glow: 2, gloss: 0 }); } },
  },

  // Eye level is at 0, on the front of the face.
  face: {
    hearts(j, k) { j.pair(plate(heart(0.19), 0.03, 0.02), k.b, 0.2, 0.02, 0.03, { ry: 0.32, gloss: 0.4 }).pair(plate(heart(0.145), 0.02, 0), k.c, 0.206, 0.02, 0.06, { ry: 0.32, ...LIT }).add(rbox(0.1, 0.03, 0.03), k.b, 0, 0.06, 0.06, CLOTH); },
    stars(j, k) { j.pair(plate(star(0.24), 0.03, 0.02), k.b, 0.21, 0.01, 0.03, { ry: 0.32, gloss: 0.5 }).pair(plate(star(0.175), 0.02, 0), k.c, 0.216, 0.01, 0.06, { ry: 0.32, ...LIT }).add(rbox(0.1, 0.03, 0.03), k.b, 0, 0.03, 0.06, CLOTH); },
    visor(j, k) { j.add(new THREE.CylinderGeometry(0.47, 0.47, 0.2, 30, 1, true, -1.25, 2.5), '#0a0a10', 0, 0, -0.42, { gloss: 1 }).add(new THREE.CylinderGeometry(0.485, 0.485, 0.075, 30, 1, true, -1.15, 2.3), k.c, 0, 0, -0.42, { glow: 0.5, glowB: 0.9, gloss: 0 }); },
    goggles(j, k) { j.pair(drum(0.14, 0.15, 0.12, 22), '#8a5a30', 0.165, 0, 0.03, { rx: PI / 2, ry: 0.28, gloss: 0.4 }).pair(ring(0.14, 0.025), '#ffc96a', 0.18, 0, 0.09, { ry: 0.28, gloss: 1 }).pair(drum(0.118, 0.118, 0.02, 22), k.c, 0.182, 0, 0.095, { rx: PI / 2, ry: 0.28, glow: 0.7, gloss: 0 }).add(new THREE.CylinderGeometry(0.435, 0.435, 0.09, 30, 1, true), '#3a2415', 0, 0, -0.42, CLOTH); },
    shades(j, k) { const P = 0.052; ['###############', ' ##w###.##w### ', '  ##w##  ##w## ', '   ###    ###  '].forEach((row, y) => [...row].forEach((c, x) => { if (c === ' ') return; const at = (x - 7) * P; j.add(new THREE.BoxGeometry(P, P, 0.05), c === 'w' ? '#ffffff' : '#08080b', at, 0.07 - y * P, 0.06 - at * at * 0.5, CLOTH); })); },
    threed(j, k) { j.pair(rbox(0.24, 0.17, 0.03, 0.02), '#fbfbf6', 0.15, 0, 0.05, { ry: 0.2, ...CLOTH }).add(rbox(0.18, 0.11, 0.02, 0.01), '#ff2030', -0.15, 0, 0.07, { ry: -0.2, ...LIT }).add(rbox(0.18, 0.11, 0.02, 0.01), '#18c8ff', 0.15, 0, 0.07, { ry: 0.2, ...LIT }).pair(rbox(0.02, 0.05, 0.36, 0.005), '#fbfbf6', 0.355, 0.03, -0.12, { ry: -0.42, ...CLOTH }); },
    gasmask(j, k) { j.add(ball(0.3, 0.28, 0.16, 20), '#17171c', 0, -0.08, 0.0, { gloss: 0.2 }).pair(drum(0.12, 0.12, 0.07, 20), '#26262e', 0.15, 0.02, 0.1, { rx: PI / 2, ry: 0.25, gloss: 0.7 }).pair(drum(0.095, 0.095, 0.02, 20), k.c, 0.158, 0.02, 0.14, { rx: PI / 2, ry: 0.25, glow: 0.8, gloss: 0 }).pair(drum(0.095, 0.105, 0.16, 18), '#2a2a32', 0.19, -0.23, 0.16, { rx: PI / 2 - 0.2, ry: 0.6, gloss: 0.6 }).pair(ring(0.085, 0.018), k.b, 0.235, -0.245, 0.235, { ry: 0.6, ...PULSE }).add(drum(0.07, 0.08, 0.1, 16), '#26262e', 0, -0.2, 0.18, { rx: PI / 2, gloss: 0.6 }); },
    bandana(j, k) { j.add(new THREE.CylinderGeometry(0.445, 0.47, 0.24, 32, 1, true, -1.7, 3.4), k.b, 0, -0.19, -0.42, { ...CLOTH, paint: (c, v) => { const a = Math.atan2(v.x, v.z); if (v.y < 0) v.y -= Math.exp(-a * a * 2.2) * 0.22; } }); for (let i = 0; i < 13; i++) { const a = (i - 6) * 0.2, y = -0.12 - (i % 2) * 0.11; j.add(ball(0.022, 0.022, 0.012, 8), k.c, sin(a) * 0.465, y, cos(a) * 0.465 - 0.42, { ry: a, ...LIT }); } },
    moustache(j, k) { j.pair(limb([[0, 0, 0], [0.12, -0.05, 0.01], [0.26, 0.0, -0.05], [0.33, 0.11, -0.1]], t => 0.055 * (1 - t) ** 0.6 + 0.006), '#3a2014', 0.01, -0.15, 0.06, CLOTH); },
    clown(j, k) { j.add(ball(0.1), '#ff2020', 0, -0.09, 0.07, { glowB: 0.8, gloss: 0 }).pair(ball(0.05, 0.05, 0.02), '#ff6a8a', 0.27, -0.1, -0.09, { ry: 0.7, ...CLOTH }); },
    glitter(j, k) { for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const x = 0.13 + (i % 5) * 0.045, y = -0.11 - Math.floor(i / 5) * 0.055 + (i % 5) * 0.022, r = i % 3 ? 0.016 : 0.026; j.add(new THREE.OctahedronGeometry(r), [k.b, k.c, '#ffffff'][i % 3], s * x, y, Math.sqrt(0.185 - x * x) - 0.42 + 0.01, { glow: 0.9, gloss: 0 }); } },
  },

  back: {
    butterfly(j, k) { const o = [[0, 0.02], [0.2, 0.5], [0.62, 0.86], [1.02, 0.84], [1.08, 0.52], [0.86, 0.16], [0.5, 0.02], [0.78, -0.18], [0.76, -0.52], [0.5, -0.66], [0.26, -0.46], [0.04, -0.12]]; wing(k, o, '#120d1a', { soft: true, flap: 0.42, rate: 0.5, glow: CLOTH, trim: (w, s) => { for (const [x, y, rx, ry, a, c] of [[0.7, 0.6, 0.27, 0.17, 0.5, k.c], [0.38, 0.28, 0.2, 0.13, 0.9, k.b], [0.54, -0.34, 0.17, 0.2, 0.3, k.b], [0.3, -0.1, 0.12, 0.07, -0.4, k.c]]) w.add(ball(rx, ry, 0.03), c, s * x, y, 0, { rz: s * a, glow: 0.35, glowB: 0.5, gloss: 0 }); } }); },
    angel(j, k) { [-1, 1].forEach(s => { const w = k.moving(s * 0.12, 1.02, -0.42, (t, a) => { t.rotation.y = s * (0.4 + sin(PI * a.beat) * 0.3); t.rotation.z = s * sin(PI * a.beat) * 0.1; }); for (let r = 0; r < 3; r++) for (let i = 0; i < 8 - r; i++) { const u = i / 7, l = 0.62 - r * 0.15; w.add(ball(0.075, l / 2, 0.02, 10), r === 2 ? k.c : '#ffffff', s * (0.12 + u * 0.78), 0.36 * sin(u * 2.2) - l * 0.38 + r * 0.03, r * 0.022, { rz: s * (0.15 + u * 0.75), glow: r === 2 ? 0.7 : 0.22, gloss: 0 }); } }); },
    bat(j, k) { wing(k, [[0, 0.1], [0.3, 0.56], [0.72, 0.7], [1.22, 0.5], [1.06, 0.2], [1.08, -0.12], [0.8, 0.02], [0.66, -0.26], [0.44, -0.04], [0.24, -0.3], [0.02, -0.12]], '#1c1424', { flap: 0.5, rate: 1, glow: CLOTH, trim: (w, s) => { for (const [x, y] of [[1.22, 0.5], [1.06, -0.1], [0.66, -0.24]]) w.add(limb([[0, 0.1, 0], [s * 0.3, 0.52, 0], [s * x, y, 0]], [0.028, 0.012]), k.c, 0, 0, 0.02, PULSE); } }); },
    peacock(j, k) { const f = k.moving(0, 0.72, -0.44, (t, s) => { t.rotation.z = sin(PI * s.beat / 2) * 0.1; t.scale.setScalar(1 + s.kick * 0.05); }); for (let r = 0; r < 2; r++) for (let i = 0; i < 13 - r * 2; i++) { const a = (i / (12 - r * 2) - 0.5) * 3.3, l = 1.35 - r * 0.38; f.add(drum(0.012, 0.02, l, 5), k.b, -sin(a) * l * 0.5, cos(a) * l * 0.5, -r * 0.03, { rz: a, ...LIT }).add(ball(0.13, 0.19, 0.02), '#0fae8a', -sin(a) * l, cos(a) * l, -r * 0.03, { rz: a, glow: 0.35, gloss: 0 }).add(ball(0.085, 0.115, 0.03), '#1a3fd0', -sin(a) * l, cos(a) * l - 0.01, -r * 0.03, { rz: a, glow: 0.8, gloss: 0 }).add(ball(0.045, 0.055, 0.045), k.c, -sin(a) * l, cos(a) * l - 0.01, -r * 0.03, { rz: a, ...PULSE }); } },
    jetpack(j, k) { j.add(rbox(0.3, 0.5, 0.2, 0.05), '#2a2a34', 0, 0.92, -0.5, { gloss: 0.5 }).pair(drum(0.14, 0.14, 0.56, 22), '#d8dce8', 0.23, 0.92, -0.58, CHROME).pair(ball(0.14, 0.13, 0.14, 18), k.b, 0.23, 1.2, -0.58, { gloss: 0.6 }).pair(drum(0.07, 0.13, 0.14, 18, true), '#4a4a56', 0.23, 0.58, -0.58, { gloss: 0.8 }).add(ball(0.06), k.c, 0, 1.02, -0.62, PULSE); for (const s of [-1, 1]) { const f = k.moving(s * 0.23, 0.52, -0.58, (t, w) => { t.scale.set(1, 0.4 + w.energy * 0.8 + w.kick * 0.9 + sin(w.time * 40 + s) * 0.1, 1); }); f.add(cone(0.1, 0.5, 14), '#ff7a1a', 0, -0.25, 0, { rx: PI, glow: 1, gloss: 0 }).add(cone(0.055, 0.3, 12), '#fff0b0', 0, -0.15, 0, { rx: PI, glow: 2, gloss: 0 }); } },
    cape(j, k) { const c = k.moving(0, 1.12, -0.3, (t, s, m) => { t.rotation.x = 0.16 + Math.min(1, m.speed * 0.12) + abs(sin(PI * s.beat)) * 0.14; }); const g = new THREE.CylinderGeometry(0.4, 0.78, 1, 30, 8, true, PI - 1.15, 2.3); c.add(g, k.b, 0, -0.5, 0.24, { ...CLOTH, paint: (col, v, s) => { const a = Math.atan2(v.x, v.z), low = 0.5 - v.y; v.x *= 1 + sin(a * 16) * 0.05 * low; v.z *= 1 + sin(a * 16) * 0.05 * low; if (low > 0.86) { col.set(k.c); s[1] = 0.7; } } }); j.add(ring(0.4, 0.06), k.b, 0, 1.12, 0, { rx: PI / 2, ...CLOTH }).add(ball(0.065), k.c, 0, 1.08, 0.44, PULSE); },
    boombox(j, k) { j.add(rbox(1.0, 0.52, 0.26, 0.06), k.b, 0, 0.98, -0.56, { gloss: 0.4 }).pair(ring(0.16, 0.02), k.c, 0.29, 0.94, -0.7, PULSE).pair(ring(0.4, 0.03, 1.2, 16), '#c8ccd6', 0.14, 0.9, -0.56, { rz: 0.35 }).add(rbox(0.26, 0.13, 0.03, 0.01), k.c, 0, 1.1, -0.69, LIT).add(drum(0.012, 0.012, 0.6, 6), '#c8ccd6', 0.46, 1.5, -0.56, { rz: -0.25 }); for (const s of [-1, 1]) { const c = k.moving(s * 0.29, 0.94, -0.69, (t, w) => { t.scale.set(1 + w.kick * 0.14, 1 + w.kick * 0.14, 1 + w.kick); }); c.add(ball(0.13, 0.13, 0.04), '#17171c', 0, 0, 0, CLOTH).add(ball(0.05), '#c8ccd6', 0, 0, -0.03); } },
    shell(j, k) { j.add(ball(0.52, 0.6, 0.34, 26), '#5a7a2a', 0, 0.86, -0.36, { gloss: 0.15 }).add(ring(0.52, 0.06, TAU, 40), '#e8d79a', 0, 0.86, -0.3, { scale: [1, 1.15, 1], ...CLOTH }); for (const [x, y, r] of [[0, 0.88, 0.2], [0.27, 1.08, 0.15], [-0.27, 1.08, 0.15], [0.29, 0.72, 0.15], [-0.29, 0.72, 0.15], [0, 1.22, 0.14], [0, 0.52, 0.14]]) { const d = Math.sqrt(max(0, 1 - (x / 0.52) ** 2 - ((y - 0.86) / 0.6) ** 2)) * 0.34; j.add(drum(r * 0.8, r, 0.06, 6), k.c, x, y, -0.36 - d, { rx: PI / 2 - (y - 0.86) * 0.9, ry: -x * 1.3, glow: 0.1, glowB: 0.4, gloss: 0 }); } },
    balloons(j, k) { [[0, 1.5, 0], [0.42, 1.25, -0.1], [-0.42, 1.28, 0.05], [0.22, 1.72, -0.25], [-0.24, 1.76, -0.1]].forEach(([x, y, z], i) => { const b = k.moving(0, 1.05, -0.42, (t, s, m) => { t.rotation.z = sin(PI * s.beat / 2 + i) * 0.09; t.rotation.x = -0.2 - Math.min(0.5, m.speed * 0.07); }), c = i % 3 === 0 ? k.c : i % 3 === 1 ? k.b : hue(i * 0.23); b.add(ball(0.24, 0.29, 0.24, 18), c, x, y, z, { glow: 0.35, gloss: 0.2 }).add(cone(0.05, 0.07, 8), c, x, y - 0.31, z, CLOTH).add(limb([[0, 0, 0], [x * 0.7, y * 0.5, z], [x, y - 0.32, z]], [0.007, 0.007], { sides: 4 }), '#ffffff', 0, 0, 0, CLOTH); }); },
    totem(j, k) { j.add(drum(0.03, 0.03, 2.5, 8), '#e8e2d2', -0.3, 1.75, -0.42, CLOTH).add(rbox(0.36, 0.4, 0.14, 0.05), '#22222a', 0, 0.9, -0.46, CLOTH); const f = k.moving(-0.3, 2.55, -0.42, (t, s, m) => { t.rotation.y = sin(PI * s.beat / 2) * 0.35 - 0.2; }); f.add(plate([[0, 0.42], [1.05, 0.34], [0.82, 0], [1.05, -0.34], [0, -0.42]], 0.02, 0.01), k.b, 0, 0, 0, CLOTH).add(plate(heart(0.22), 0.06, 0.01), k.c, 0.42, 0, 0, PULSE).add(ball(0.09), k.c, 0, 0.5, 0, LIT); },
  },

  // Each hand has its own joint, with the middle of the hand at 0. s is -1 for the left hand and 1 for the right.
  hands: {
    sticks(h, k, s) { h.add(drum(0.035, 0.035, 0.62, 10), s < 0 ? k.c : k.b, 0, 0.24, 0.05, { rz: -s * 0.35, glow: 1.3, gloss: 0 }); },
    gloves(h, k, s) { h.add(ball(0.17), '#ffffff', 0, 0, 0, CLOTH); for (let i = 0; i < 4; i++) h.add(ball(0.045, 0.11, 0.045, 8), '#ffffff', -0.11 + i * 0.073, 0.18, 0.02, { rz: (1.5 - i) * 0.18, ...CLOTH }).add(ball(0.05), hue(i / 4 + (s > 0 ? 0.12 : 0)), -0.14 + i * 0.093, 0.29, 0.02, { glow: 1.3, gloss: 0 }); },
    swords(h, k, s) { h.add(drum(0.045, 0.045, 0.26, 12), '#c8ccd6', 0, 0.02, 0.06, { rz: -s * 0.25, gloss: 1 }).add(drum(0.03, 0.036, 1.2, 12), s < 0 ? k.c : k.b, s * 0.185, 0.73, 0.06, { rz: -s * 0.25, glow: 1.5, gloss: 0 }); },
    poi(h, k, s, moving) { const p = moving(0, 0, 0, (t, w) => { t.rotation.z = s * w.beat * PI; }); p.add(drum(0.008, 0.008, 0.62, 4), '#ffffff', 0, -0.31, 0, CLOTH).add(ball(0.12), s < 0 ? k.c : k.b, 0, -0.66, 0, { glow: 1.2, gloss: 0 }); for (let i = 1; i < 6; i++) p.add(ball(0.1 - i * 0.015), s < 0 ? k.c : k.b, s * sin(i * 0.2) * 0.66, -cos(i * 0.2) * 0.66, 0, { glow: 0.8 / i, gloss: 0 }); },
    fans(h, k, s, moving) { const f = moving(0, 0.02, 0.06, (t, w) => { t.rotation.y = sin(TAU * w.beat) * 0.5; t.rotation.z = -s * 0.4; }); for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.25; f.add(plate([[-0.035, 0], [0.035, 0], [0.085, 0.52], [0, 0.58], [-0.085, 0.52]], 0.012, 0), i % 2 ? k.b : k.c, 0, 0, i * 0.004, { rz: a, glow: i % 2 ? 0.12 : 0.6, gloss: 0 }); } },
    pompoms(h, k, s) { for (let i = 0; i < 46; i++) { const y = 1 - (i + 0.5) / 23, r = Math.sqrt(1 - y * y), a = i * 2.4; h.add(cone(0.035, 0.26, 4), i % 3 === 0 ? k.c : i % 3 === 1 ? k.b : '#ffffff', sin(a) * r * 0.16, 0.05 + y * 0.16, cos(a) * r * 0.16, { ry: a, rx: PI / 2 - Math.asin(y), glow: i % 3 === 0 ? 0.6 : 0.05, gloss: 0 }); } },
    foam(h, k, s) { h.add(rbox(0.36, 0.38, 0.16, 0.07), k.b, 0, 0.12, 0, CLOTH).add(rbox(0.13, 0.5, 0.15, 0.06), k.b, -s * 0.09, 0.5, 0, CLOTH).add(rbox(0.12, 0.26, 0.14, 0.05), k.b, -s * 0.24, 0.2, 0, { rz: s * 0.7, ...CLOTH }).add(rbox(0.05, 0.2, 0.18, 0.01), k.c, 0, 0.16, 0, LIT).add(rbox(0.12, 0.05, 0.18, 0.01), k.c, 0, 0.06, 0, LIT); },
    hammer(h, k, s) { h.add(drum(0.03, 0.03, 0.66, 10), '#ffd23e', 0, 0.24, 0.05, CLOTH).add(drum(0.17, 0.17, 0.46, 20), k.b, 0, 0.6, 0.05, { rz: PI / 2, gloss: 0.1 }).add(ring(0.17, 0.03), k.c, 0.2, 0.6, 0.05, { ry: PI / 2, ...PULSE }).add(ring(0.17, 0.03), k.c, -0.2, 0.6, 0.05, { ry: PI / 2, ...PULSE }); },
    maracas(h, k, s, moving) { const m = moving(0, 0, 0.05, (t, w) => { t.rotation.x = 0.3 + sin(TAU * w.beat * 2 + s) * 0.35; }); m.add(drum(0.025, 0.03, 0.34, 8), '#e6c08a', 0, 0.12, 0, CLOTH).add(ball(0.15, 0.19, 0.15, 16), k.b, 0, 0.42, 0, { gloss: 0.1, paint: (c, v, g) => { if (abs(sin(v.y * 9)) < 0.3) { c.set(k.c); g[0] = 0.8; } } }); },
  },

  // Each foot has its own joint too. The floor is at -0.13.
  feet: {
    fluffies(f, k, s) { for (let i = 0; i < 34; i++) { const y = i / 34, a = i * 2.4; f.add(ball(0.085, 0.08, 0.085, 7), i % 2 ? k.b : k.c, sin(a) * (0.17 + (1 - y) * 0.04), -0.07 + y * 0.32, 0.03 + cos(a) * (0.18 + (1 - y) * 0.09), { glow: 0.1, gloss: 0 }); } },
    platforms(f, k, s) { f.add(rbox(0.32, 0.12, 0.52, 0.03), '#0e0e14', 0, -0.065, 0.04, CHROME).add(rbox(0.335, 0.035, 0.535, 0.01), k.c, 0, -0.035, 0.04, { glow: 0.4, glowB: 1, gloss: 0 }).add(rbox(0.335, 0.025, 0.535, 0.01), k.b, 0, -0.095, 0.04, LIT).add(ball(0.17, 0.14, 0.24, 16), k.b, 0, 0.05, 0.04, { gloss: 0.7 }).add(drum(0.14, 0.16, 0.2, 16), k.b, 0, 0.12, -0.04, { gloss: 0.7 }); },
    skates(f, k, s) { f.add(rbox(0.26, 0.16, 0.44, 0.06), '#ffffff', 0, 0.02, 0.03, CLOTH).add(drum(0.13, 0.14, 0.2, 16), '#ffffff', 0, 0.12, -0.07, CLOTH).add(rbox(0.27, 0.03, 0.45, 0.01), k.b, 0, 0.0, 0.03, LIT).pair(drum(0.06, 0.06, 0.07, 14), k.c, 0.1, -0.075, 0.17, { rz: PI / 2, ...PULSE }).pair(drum(0.06, 0.06, 0.07, 14), k.c, 0.1, -0.075, -0.1, { rz: PI / 2, ...PULSE }).add(ball(0.05), '#ff4a4a', 0, -0.04, 0.29, CLOTH); },
    moon(f, k, s) { f.add(rbox(0.36, 0.1, 0.52, 0.04), '#5a6072', 0, -0.075, 0.04, CLOTH).add(ball(0.2, 0.15, 0.27, 16), '#eef1f8', 0, 0.02, 0.05, CLOTH); for (let i = 0; i < 3; i++) f.add(ring(0.13, 0.055), i === 1 ? k.c : '#eef1f8', 0, 0.1 + i * 0.085, -0.02, { rx: PI / 2, glow: i === 1 ? 0.8 : 0, gloss: 0 }); },
    clown(f, k, s) { f.add(ball(0.2, 0.13, 0.42, 18), k.b, s * 0.06, 0.0, 0.2, { ry: s * 0.25, gloss: 0.4 }).add(ball(0.17, 0.13, 0.17, 16), k.c, s * 0.13, 0.03, 0.48, { gloss: 0.4 }).add(rbox(0.36, 0.05, 0.86, 0.02), INK, s * 0.06, -0.105, 0.22, { ry: s * 0.25, ...CLOTH }).pair(ball(0.07, 0.05, 0.03), '#ffffff', 0.06, 0.15, 0.12, CLOTH); },
    chicken(f, k, s) { f.add(drum(0.035, 0.035, 0.24, 8), '#ff9a1f', 0, 0.06, -0.02, CLOTH); for (const a of [-0.55, 0, 0.55, PI]) f.add(cone(0.045, a === PI ? 0.16 : 0.32, 6), '#ff9a1f', sin(a) * 0.15, -0.1, cos(a) * (a === PI ? 0.08 : 0.16), { ry: a, rx: PI / 2, ...CLOTH }); },
  },
};
export const MADE = Object.fromEntries(Object.entries(MAKE).map(([k, v]) => [k, Object.keys(v)]));

// ---------- the person ----------
const clean = o => o.traverse(c => c.geometry?.dispose());
const near = a => Math.atan2(sin(a), cos(a));
export function buildRaver(scene, tagLayer = null) {
  const group = new THREE.Group(), spin = new THREE.Group(), lean = new THREE.Group(), suit = suitMaterial();
  spin.rotation.order = 'YXZ'; group.add(spin); spin.add(lean); scene.add(group);
  let body = null, moves = [], hands = [], feet = [], eyes = [], eyeSize = 1, worn = '', tall = 1.65, stride = 0, quietAt = 0, middle = 0, doing = null, since = 0;
  const blink = Math.random() * 4, now = stand(), head = new THREE.Vector3(), motion = { speed: 0 };

  function wear(look) {
    if (body) { lean.remove(body); clean(body); }
    body = new THREE.Group(); lean.add(body); moves = [];
    const material = fabric.material, all = [], start = (x = 0, y = 0, z = 0, cloth = false) => { const j = new Joint(cloth ? suit.material : material, x, y, z); all.push(j); return j; };
    const mover = parent => (x, y, z, fn, cloth) => { const j = start(x, y, z, cloth); parent instanceof Joint ? parent.hold(j) : parent.add(j); moves.push(s => fn(j, s, motion)); return j; };
    const k = { hat: look.hat, back: look.back, a: look.a, b: look.b, c: look.c, j: start(), cloth: start(0, 0, 0, true), paws: look.b, patch: 0, tall: 1.65, wide: 0, face: 0, moving: mover(body) };
    body.add(k.j, k.cloth);
    MAKE.suit[look.suit](k);
    if (!k.noBody) k.cloth.add(new THREE.CapsuleGeometry(0.42, 0.62, 12, 36), k.a, 0, 0.92, 0);
    const lit = k.pawGlow ? { glow: k.pawGlow, gloss: 0 } : { gloss: k.shiny || 0 };
    hands = [-1, 1].map(s => {
      const h = start(); body.add(h);
      if (k.claws) { h.add(ball(0.17, 0.2, 0.13), k.a, 0, 0.02, 0, CLOTH); for (const t of [-1, 1]) h.add(limb([[0, 0.1, 0], [t * 0.2, 0.3, 0], [t * 0.05, 0.56, 0]], [t * s > 0 ? 0.12 : 0.08, 0.015]), k.a, 0, 0, 0, CLOTH); }
      else if (k.fins) h.add(ball(0.09, 0.27, 0.17), k.paws, 0, 0, 0, { rz: s * 0.5, ...CLOTH }); else if (look.hands !== 'gloves') h.add(ball(0.14), k.paws, 0, 0, 0, lit);
      MAKE.hands[look.hands]?.(h, k, s, mover(h)); return h;
    });
    feet = [-1, 1].map(s => { const f = start(); body.add(f); if (look.feet !== 'none') MAKE.feet[look.feet](f, k, s, mover(f)); else if (!k.noFeet) f.add(ball(0.19, 0.125, 0.25), k.toes || k.paws, 0, 0, 0, lit); return f; });
    const crown = k.crown || body, top = start(0, k.tall - (k.crown?.position.y || 0), k.hatZ || 0); crown instanceof Joint ? crown.hold(top) : crown.add(top);
    top.scale.setScalar(k.hatSize || 1 + k.wide * 0.8); MAKE.hat[look.hat]?.(top, k, mover(top));
    const at = k.eyes || [0.15, 1.2, 0.385], front = start(0, k.faceY || (at[1] < 1.5 ? at[1] : 1.2), 0.42 + k.face); body.add(front);
    front.scale.setScalar(1 + k.wide); MAKE.face[look.face]?.(front, k);
    MAKE.back[look.back]?.(k.j, k);
    eyeSize = k.eyeBig || 1; const covered = ['hearts', 'stars', 'visor', 'goggles', 'shades', 'threed', 'gasmask'].includes(look.face) && (at[1] < 1.45 || k.faceY === at[1]);
    eyes = k.noEyes || covered ? [] : [-1, 1].map(s => { const e = start(s * at[0], at[1], at[2]); body.add(e); e.add(ball(0.075, 0.1, 0.045), k.eye || INK, 0, 0, 0, k.eye ? { glow: k.eye === '#ffffff' ? 0.2 : 1, gloss: 0 } : { gloss: 0.4 }); if (!k.eye) e.add(ball(0.022), '#ffffff', 0.025, 0.04, 0.038, { glow: 0.4, gloss: 0 }); else if (k.eye === '#ffffff') e.add(ball(0.045, 0.06, 0.03), INK, 0, 0, 0.03, CLOTH); return e; });
    for (const j of all) if (j.data) j.done();
    suit.u.A.value.set(look.a); suit.u.B.value.set(look.b); suit.u.C.value.set(look.c); suit.u.pattern.value = NAMES.indexOf(look.pattern); suit.u.patch.value = k.patch; tall = k.tall;
  }

  let tag, bubble, name;
  if (tagLayer) {
    const div = (className, ...kids) => { const e = document.createElement('div'); e.className = className; e.append(...kids); return e; };
    tag = div('tag', bubble = div('bubble'), name = div('name')); bubble.hidden = true; tagLayer.append(tag);
  }
  return {
    group,
    get tall() { return tall; },
    call(text) { if (name) name.textContent = text; },
    dress(look) { const full = outfit(look), key = fold(full); if (key === worn) return; worn = key; wear(full); },
    speak(text) { if (!bubble) return; bubble.textContent = text; bubble.hidden = false; quietAt = performance.now() + 4000 + text.length * 50; },
    /** s: from Ears. dance: an id from dances.js, or null. act: one from moves.js, or null. */
    animate(dt, s, { speed = 0, dance = null, act = null, wave = false } = {}) {
      const pose = stand(), walking = speed > 0.4; motion.speed += (speed - motion.speed) * Math.min(1, dt * 6);
      stride += dt * Math.min(speed, 12) * 1.75;
      since = act === doing ? since + dt : 0; doing = act;
      if (act && act !== 'wave') ACTS[act](pose, since, Math.max(0, s.beat));
      else if (dance && !(walking && dance === 'groove')) DANCES[dance].pose(pose, Math.max(0, s.beat));
      else if (walking) { const w = sin(stride); pose.y = abs(cos(stride)) * 0.09; pose.rx = Math.min(speed, 10) * 0.016; pose.feet = [-1, 1].map(k => [k * 0.2, 0.13 + max(0, -k * cos(stride)) * 0.14, 0.04 - k * w * 0.3]); pose.hands = [-1, 1].map(k => [k * 0.53, 0.8, 0.05 + k * w * 0.22]); }
      else pose.y = sin(s.time * 2) * 0.012;
      if (act === 'wave') ACTS.wave(pose, since);
      if (wave && act !== 'surf') pose.hands = [-1, 1].map(k => [k * 0.55, 1.55 + sin(TAU * s.beat + k) * 0.16, 0.1]);
      const e = 1 - Math.exp(-dt * pose.quick), lift = pose.flat ? tall - 1.65 : 0;
      now.y += (pose.y + lift - now.y) * e; middle += ((pose.middle ? 0.92 : 0) - middle) * e;
      for (const r of ['rx', 'ry', 'rz']) now[r] = near(now[r] + near(pose[r] - now[r]) * e);
      spin.position.y = now.y + middle; lean.position.y = -middle; spin.rotation.set(now.rx, now.ry, now.rz);
      for (const [list, parts] of [['hands', hands], ['feet', feet]]) parts.forEach((p, i) => { for (let a = 0; a < 3; a++) now[list][i][a] += (pose[list][i][a] - now[list][i][a]) * e; p.position.fromArray(now[list][i]); });
      for (const h of hands) h.rotation.x = Math.min(0.9, max(0, h.position.z - 0.1) * 1.3);
      const shut = (s.time + blink) % 4.3 < 0.13 ? 0.12 : 1; for (const x of eyes) x.scale.set(eyeSize, eyeSize * shut, 1);
      for (const m of moves) m(s);
    },
    placeTag(camera, width, height) {
      if (!tag) return;
      if (!bubble.hidden && performance.now() > quietAt) bubble.hidden = true;
      head.copy(group.position); head.y += (tall + 0.32) * group.scale.y;
      const distance = head.distanceTo(camera.position); head.project(camera);
      const visible = head.z < 1 && distance < 45; tag.style.visibility = visible ? '' : 'hidden';
      if (!visible) return;
      tag.style.transform = `translate(${((head.x * 0.5 + 0.5) * width).toFixed(1)}px, ${((-head.y * 0.5 + 0.5) * height).toFixed(1)}px) translate(-50%, -100%)`; tag.style.zIndex = String(Math.round(1000 - distance * 10));
    },
    show(on) { group.visible = on; if (tag && !on) tag.style.visibility = 'hidden'; },
    remove() { scene.remove(group); clean(group); suit.material.dispose(); tag?.remove(); },
  };
}
