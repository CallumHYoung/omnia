// The doors. A world gets a stone gateway with a view inside; a free place gets a building site.
import * as THREE from './vendor/three.js';
import { Bake, INK, STONE, STONE_DARK, TIMBER, WOOD, hash, seeded, shining, solid } from './shapes.js';

export const DOOR_WIDTH = 2.8;
const HALF = DOOR_WIDTH / 2, SPRING = 2.2; // the opening: straight sides up to SPRING, then half a circle
const WALL = 2.45, WALL_TOP = 4.15, FRONT = 0.34, REAR = -0.34;
/** How high the lobby's steps lift a live door, and the size of those steps. */
export const LIFT = 0.24;
const STEPS = [{ half: 3.05, front: 2.3, back: -1.7, top: LIFT / 2 }, { half: 2.75, front: 1.75, back: -1.2, top: LIFT }];

function archShape(half, spring, Type = THREE.Shape) {
  const s = new Type();
  s.moveTo(-half, 0); s.lineTo(half, 0); s.lineTo(half, spring);
  s.absarc(0, spring, half, 0, Math.PI, false);
  s.lineTo(-half, 0);
  return s;
}

// ---------- the view inside ----------
// The opening is flat, but each pixel follows its line of sight on into a short stone passage with the world at the far end.

const portalVertex = `varying vec2 p; varying vec3 eye;
  void main(){
    p = position.xy;
    eye = (inverse(modelViewMatrix) * vec4(0., 0., 0., 1.)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }`;

const portalFragment = `
  uniform float time, near, burst, hasImage, aspect, seed, crowd; uniform vec3 color; uniform vec3 folk[5]; uniform sampler2D image;
  varying vec2 p; varying vec3 eye;
  const float H = ${HALF.toFixed(2)}, S = ${SPRING.toFixed(2)};

  float line(float x, float k){ return sin(x * 1.1 + seed * k) * .22 + sin(x * 2.7 + seed * k * 1.7) * .1 + sin(x * 6.1 + k) * .03; }

  // What lies at the far end: the world's picture, or a landscape in its colour. Nearer hills slide more as you move.
  vec3 view(vec2 q, vec2 look){
    vec3 c;
    if (hasImage > .5) {
      vec2 size = aspect > .81 ? vec2(4.2 * aspect, 4.2) : vec2(3.4, 3.4 / aspect);
      c = texture2D(image, clamp((q - vec2(0., 1.8)) / size + .5, .004, .996)).rgb;
    } else {
    vec3 pale = mix(color, vec3(1., .86, .58), .6), deep = color * vec3(.2, .17, .3);
    c = mix(pale, mix(color, deep, .5), smoothstep(1.5, 3.9, q.y));
    float sun = length(q - vec2(sin(seed) * .55, 2.45));
    c = mix(c, vec3(1., .97, .86), smoothstep(.33, .315, sun)) + color * .3 * exp(-sun * 2.);
    for (int i = 0; i < 4; i++) {
      float k = float(i), x = q.x - look.x * k * .3 + k * 5., h = 1.75 - k * .34 + line(x, k + 1.);
      if (i > 1) { // a few pointed trees along the nearer ridges
        float n = floor(x * 2.4), u = fract(x * 2.4) - .5, tall = fract(sin(n * 12.99 + seed + k) * 437.5);
        h += tall > .45 ? max(0., tall * .5 - abs(u) * 1.5) : 0.;
      }
      vec3 hill = mix(mix(pale, color, .55), deep, k / 3.);
      c = mix(c, hill * (1. + .12 * smoothstep(.25, 0., h - q.y)), smoothstep(-.012, .012, h - q.y));
    }
    }
    return c;
  }

  void main(){
    float flip = eye.z < 0. ? -1. : 1.;
    vec2 o = vec2(p.x * flip, p.y);
    vec2 look = (o - vec2(eye.x * flip, eye.y)) / max(abs(eye.z), .08);

    // a slow ripple across the opening, stronger as you come close
    vec2 c = o - vec2(0., 1.8);
    float r = length(c * vec2(1.25, 1.)), a = atan(c.y, c.x);
    float ripple = sin(r * 8. - time * 2.2 + sin(a * 3. + time * .6) * .7 * smoothstep(.3, 1.4, r));
    o += normalize(c + .001) * ripple * (.008 + near * .008 + burst * .1);

    // the passage: how far until this line of sight meets a side, the floor, the vault or the end
    float deep = mix(1.5, .55, near) * (1. - burst * .8);
    float side = abs(look.x) < .0001 ? 99. : (sign(look.x) * H - o.x) / look.x;
    float ground = look.y < -.0001 ? o.y / -look.y : 99.;
    if (o.y + look.y * side > S) {
      vec2 m = o - vec2(0., S);
      float qa = dot(look, look), qb = dot(m, look), qc = dot(m, m) - H * H;
      side = (-qb + sqrt(max(0., qb * qb - qa * qc))) / max(qa, .0001);
    }
    float t = max(0., min(side, ground));
    vec2 q = o + look * deep;
    vec3 far = view(o + look * (deep + .7), look);
    vec3 col = far;

    // whoever is in there, wandering about
    for (int i = 0; i < 5; i++) {
      if (float(i) >= crowd) break;
      float k = float(i), z = deep * (.78 + .04 * k);
      if (t < z) continue;
      vec2 s = o + look * z - vec2(sin(time * (.21 + k * .05) + k * 2.4) * .85, .3 + abs(sin(time * 2.6 + k)) * .035);
      s.y -= clamp(s.y, 0., .42);
      float d = length(s) - .25;
      vec3 coat = folk[i] * (.72 + .4 * smoothstep(-.25, .3, s.y + s.x * .5));
      col = mix(col, coat, smoothstep(.012, -.012, d));
    }

    if (t < deep) {
      float glow = exp((t - deep) * 1.7);
      vec3 wall = color * (.2 + .75 * glow) + vec3(.10, .07, .05);
      vec2 hit = o + look * t;
      if (ground < side) {
        vec3 shine = view(vec2(q.x, abs(q.y)) + look * vec2(.7, -.7), look);
        wall = mix(wall * .8, shine, .5 * glow);
      }
      float rib = abs(fract((t + time * .16 * (1. + near)) / .5) - .5);
      wall += mix(color, vec3(1., .92, .75), .5) * smoothstep(.09, .02, rib) * (.35 + near * .55);
      col = wall;
    }

    // the skin of the opening
    vec3 light = mix(color, vec3(1., .96, .86), .62);
    col += light * smoothstep(.8, 1., ripple) * smoothstep(.3, 1.2, r) * (.05 + near * .09);
    float edge = min(min(H - abs(p.x), p.y + .1), p.y > S ? H - length(p - vec2(0., S)) : 9.);
    float rim = 1. - smoothstep(0., .22 + near * .3 + sin(time * 1.7 + a * 2.) * .04, edge);
    col = mix(col, mix(color * 1.15, light, rim * .75), rim * rim * (.75 + near * .25));
    col = mix(col, light, smoothstep(burst * 3.4, burst * 3.4 - 1.2, r) * smoothstep(0., .15, burst));
    gl_FragColor = vec4(col, 1.);
    #include <colorspace_fragment>
  }`;

const spillFragment = `uniform float time, near, burst, crowd; uniform vec3 color; varying vec2 p;
  void main(){
    float z = abs(p.y), wide = 1.3 + z * .42;
    float a = smoothstep(wide, wide * .35, abs(p.x)) * exp(-z * (.85 - near * .3)) * smoothstep(3.6, 2.2, z);
    float waves = .86 + .14 * sin(z * 5. - time * 2.4);
    gl_FragColor = vec4(mix(color, vec3(1., .9, .7), .25), a * waves * (.42 + near * .4 + min(crowd, 5.) * .05 + burst));
    #include <colorspace_fragment>
  }`;

const moteVertex = `attribute vec4 seed; uniform float time, near, burst, crowd; varying float fade;
  void main(){
    float life = fract(time * (.05 + seed.w * .06) + seed.z);
    float reach = 1.1 + near * 1.6 + min(crowd, 5.) * .15;
    vec3 at = vec3(seed.x * (1. + life * .35), seed.y + life * (.7 + seed.w), .12 + life * reach);
    at.x += sin(time * .8 + seed.z * 40.) * .16 * life;
    vec4 v = modelViewMatrix * vec4(at, 1.);
    fade = smoothstep(0., .12, life) * smoothstep(1., .5, life) * (.55 + near * .45 + burst);
    gl_Position = projectionMatrix * v;
    gl_PointSize = clamp((9. + 16. * seed.w) * projectionMatrix[1][1] * 1.9 / -v.z, 1., 26.);
  }`;
const moteFragment = `uniform vec3 color; varying float fade;
  void main(){
    float d = length(gl_PointCoord - .5);
    gl_FragColor = vec4(mix(color, vec3(1., .95, .8), .55), smoothstep(.5, .1, d) * fade);
    #include <colorspace_fragment>
  }`;

const loader = new THREE.TextureLoader();
loader.setCrossOrigin('anonymous');

function addView(group, world, uniforms) {
  const opening = new THREE.Mesh(new THREE.ShapeGeometry(archShape(HALF, SPRING), 24), new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide, vertexShader: portalVertex, fragmentShader: portalFragment,
  }));
  group.add(opening);
  if (world.image) {
    loader.load(world.image, t => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      uniforms.image.value = t;
      uniforms.aspect.value = t.image.width / t.image.height;
      uniforms.hasImage.value = 1;
    }, undefined, () => {}); // blocked or missing: keep the landscape
  }

  const soft = { uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const spill = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.6).translate(0, -1.8, 0), new THREE.ShaderMaterial({
    ...soft, fragmentShader: spillFragment,
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  }));
  spill.rotation.x = -Math.PI / 2;
  spill.position.set(0, 0.1, 0.05);
  group.add(spill);

  const COUNT = 46, random = seeded(hash(world.title)), seeds = [];
  for (let i = 0; i < COUNT; i++) seeds.push((random() - 0.5) * 2.4, 0.15 + random() * 2.6, random(), random());
  const dust = new THREE.BufferGeometry();
  dust.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(COUNT * 3), 3));
  dust.setAttribute('seed', new THREE.Float32BufferAttribute(seeds, 4));
  dust.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, 1), 4);
  group.add(new THREE.Points(dust, new THREE.ShaderMaterial({ ...soft, vertexShader: moteVertex, fragmentShader: moteFragment })));
}

// ---------- the gateway ----------

function gateway(world) {
  const random = seeded(hash(world.title + world.author)), style = hash(world.title) % 4;
  const stones = ['#ead9bb', '#dccdb8', '#e6d2c0', '#d9d3c0'], wall = stones[hash(world.author + world.title) % 4];
  const accent = new THREE.Color(world.color), deep = accent.clone().multiplyScalar(0.55);
  const vary = c => c.multiplyScalar(0.93 + random() * 0.12);
  const stone = new Bake(), glow = new Bake();

  // wall with the opening cut out
  const face = new THREE.Shape();
  face.moveTo(-WALL, 0); face.lineTo(WALL, 0); face.lineTo(WALL, WALL_TOP); face.lineTo(-WALL, WALL_TOP); face.lineTo(-WALL, 0);
  face.holes.push(archShape(HALF, SPRING, THREE.Path));
  stone.add(new THREE.ExtrudeGeometry(face, { depth: 0.5, bevelEnabled: false, curveSegments: 16 }).translate(0, 0, -0.25), wall, 0, 0, 0, { paint: c => c.multiplyScalar(0.84) });
  // a few blocks standing slightly proud, so the wall reads as laid by hand
  for (const side of [-1, 1]) for (const [x, y, w] of [[1.86, 3.72, 0.5], [1.5, 3.92, 0.34], [1.9, 3.3, 0.3]]) {
    stone.box(wall, w, 0.2, 0.56, side * x, y, 0, { paint: c => c.multiplyScalar(0.93) });
  }

  // arch stones, alternately deep and shallow, with a coloured keystone
  const N = 13;
  for (let i = 0; i < N; i++) {
    const angle = (i + 0.5) / N * Math.PI, key = i === (N - 1) / 2;
    const long = key ? 0.78 : i % 2 ? 0.46 : 0.56, wide = (HALF + long / 2) * Math.PI / N * 0.97;
    const r = HALF + long / 2 + 0.02;
    const tone = 0.95 + random() * 0.1;
    stone.box(key ? accent : i % 2 ? STONE : '#f4ead6', wide, long, key ? 0.86 : i % 2 ? 0.68 : 0.62,
      Math.cos(angle) * r, SPRING + Math.sin(angle) * r, 0, { roll: angle - Math.PI / 2, paint: c => c.multiplyScalar(tone) });
  }
  // jambs below them
  for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
    const tone = 0.95 + random() * 0.1, wide = i % 2 ? 0.46 : 0.36;
    stone.box(i % 2 ? STONE : '#f4ead6', wide, 0.43, i % 2 ? 0.68 : 0.62, side * (HALF + wide / 2 + 0.02), 0.22 + i * 0.44, 0, { paint: c => c.multiplyScalar(tone) });
  }

  // columns with a hanging banner in the world's colour
  for (const side of [-1, 1]) {
    const x = side * 2.27;
    stone.box(STONE_DARK, 0.76, 0.42, 0.84, x, 0.21, 0.02).box(wall, 0.66, 0.14, 0.76, x, 0.49, 0.02);
    stone.box(wall, 0.5, 3.3, 0.68, x, 2.1, 0, { paint: vary });
    stone.box(STONE, 0.64, 0.16, 0.78, x, 3.78, 0).box(STONE, 0.74, 0.14, 0.84, x, 3.93, 0);
    stone.box(TIMBER, 0.5, 0.06, 0.06, x, 3.5, 0.4);
    const flag = new THREE.Shape();
    flag.moveTo(-0.2, 0); flag.lineTo(0.2, 0); flag.lineTo(0.2, -1.75); flag.lineTo(0, -1.5); flag.lineTo(-0.2, -1.75); flag.lineTo(-0.2, 0);
    stone.add(new THREE.ExtrudeGeometry(flag, { depth: 0.03, bevelEnabled: false }), accent, x, 3.5, 0.385);
    stone.box('#fff3d6', 0.17, 0.17, 0.02, x, 2.95, 0.425, { roll: Math.PI / 4 });
  }
  // the beam the sign stands on
  stone.box(STONE, 5.2, 0.2, 0.78, 0, WALL_TOP + 0.1, 0).box(accent, 5.02, 0.09, 0.7, 0, WALL_TOP + 0.24, 0);

  // what tops it off depends on the world, so doors can be told apart from across the island
  const top = WALL_TOP + 0.28, crest = top + 1.36;
  stone.box(INK, 4.86, 1.38, 0.18, 0, top + 0.68, 0);
  if (style === 0) { // tiled gable
    for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
      stone.box(i % 2 ? accent : deep, 0.5, 0.13, 0.94, side * (2.42 - i * 0.44), crest + 0.06 + i * 0.17, 0, { roll: -side * 0.37 });
    }
    stone.box(STONE, 0.24, 0.5, 0.24, 0, crest + 1.2, 0).add(new THREE.OctahedronGeometry(0.24), accent, 0, crest + 1.62, 0);
  } else if (style === 1) { // rising sun
    const disc = new THREE.Shape(); disc.absarc(0, 0, 0.72, 0, Math.PI, false);
    stone.add(new THREE.ExtrudeGeometry(disc, { depth: 0.3, bevelEnabled: false, curveSegments: 10 }), accent, 0, crest, -0.15);
    for (let i = 0; i < 9; i++) {
      const angle = (i + 0.5) / 9 * Math.PI, long = i % 2 ? 0.4 : 0.62;
      stone.box(i % 2 ? '#f4ead6' : deep, 0.17, long, 0.2, Math.cos(angle) * (0.84 + long / 2), crest + Math.sin(angle) * (0.84 + long / 2), 0, { roll: angle - Math.PI / 2 });
    }
  } else if (style === 2) { // little towers
    for (const [x, h] of [[-2.2, 0.75], [2.2, 0.75], [0, 0.4]]) {
      stone.box(wall, 0.56, h, 0.56, x, crest + h / 2, 0).box(STONE, 0.7, 0.12, 0.7, x, crest + h, 0);
      stone.add(new THREE.ConeGeometry(0.52, 0.95, 4).rotateY(Math.PI / 4), accent, x, crest + h + 0.53, 0);
    }
  } else { // a crown of arches
    for (let i = -2; i <= 2; i++) {
      const h = 0.7 - Math.abs(i) * 0.13;
      stone.box(i % 2 ? deep : accent, 0.62, h, 0.42, i * 0.98, crest + h / 2, 0);
      stone.add(new THREE.CylinderGeometry(0.31, 0.31, 0.42, 10, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), i % 2 ? deep : accent, i * 0.98, crest + h, 0);
    }
  }

  // a line of light just inside the arch
  const ring = archShape(HALF + 0.05, SPRING);
  ring.holes.push(archShape(HALF - 0.035, SPRING, THREE.Path));
  const warm = accent.clone().lerp(new THREE.Color('#fff4d8'), 0.55);
  for (const z of [FRONT - 0.03, REAR]) glow.add(new THREE.ExtrudeGeometry(ring, { depth: 0.03, bevelEnabled: false, curveSegments: 18 }), warm, 0, 0, z);

  stone.box(STONE_DARK, 5.1, 0.08, 2, 0, 0.04, 0.6);
  return [stone.mesh(), glow.mesh(shining, false)];
}

// Extra pieces for the lobby only: steps, lanterns and flower beds.
function surroundings(world) {
  const random = seeded(hash(world.title) + 5), stone = new Bake(), glow = new Bake();
  const accent = new THREE.Color(world.color), warm = accent.clone().lerp(new THREE.Color('#ffe9b8'), 0.5);
  for (const s of STEPS) {
    stone.box(s.top === LIFT ? STONE : STONE_DARK, s.half * 2, LIFT / 2, s.front - s.back, 0, s.top - LIFT / 4 - LIFT, (s.front + s.back) / 2);
  }
  for (const z of [STEPS[1].front - 0.12, STEPS[1].back + 0.12]) stone.box(accent, 5.3, 0.02, 0.1, 0, 0.005, z);
  for (const side of [-1, 1]) {
    const x = side * 2.72, z = 2.0;
    stone.box(STONE_DARK, 0.52, 0.5, 0.52, x, 0.05, z).box(STONE, 0.34, 0.75, 0.34, x, 0.6, z).box(STONE, 0.5, 0.1, 0.5, x, 1.0, z);
    glow.add(new THREE.CylinderGeometry(0.15, 0.12, 0.36, 6), warm, x, 1.24, z);
    for (let i = 0; i < 4; i++) stone.box(INK, 0.035, 0.4, 0.035, x + (i % 2 ? 0.16 : -0.16), 1.25, z + (i < 2 ? 0.16 : -0.16));
    stone.add(new THREE.ConeGeometry(0.31, 0.24, 4).rotateY(Math.PI / 4), accent, x, 1.56, z);
    // flower bed at the foot of the column
    stone.box(WOOD, 0.62, 0.3, 1.3, side * 2.72, 0.05, 1.0).box('#5d4635', 0.5, 0.04, 1.18, side * 2.72, 0.2, 1.0);
    for (let i = 0; i < 9; i++) {
      const fx = side * 2.72 + (random() - 0.5) * 0.4, fz = 0.48 + i * 0.13, h = 0.3 + random() * 0.18;
      stone.add(new THREE.ConeGeometry(0.13, h, 4), '#5f9150', fx, 0.16 + h / 2, fz);
      stone.add(new THREE.IcosahedronGeometry(0.075 + random() * 0.04), i % 3 ? accent : '#fff3d6', fx, 0.2 + h, fz);
    }
  }
  return [stone.mesh(), glow.mesh(shining, false)];
}

// ---------- a place nobody has claimed yet ----------

function buildingSite(index) {
  const b = new Bake(), random = seeded(index * 31 + 11), built = 1 + index % 4; // some are further along than others
  const plank = () => ['#c39763', '#b98b5e', '#d0a874'][Math.floor(random() * 3)];
  for (let i = 0; i < 9; i++) b.box(plank(), 0.52, 0.08, 1.9, -2.16 + i * 0.54, 0.04, 0.45, { turn: (random() - 0.5) * 0.03 });

  // the timber frame that carries the sign
  for (const side of [-1, 1]) {
    const x = side * (HALF + 0.12);
    b.box(TIMBER, 0.24, 3.9, 0.26, x, 1.95, 0);
    b.bar(plank(), 0.13, [x, 2.75, 0], [x - side * 0.75, 3.62, 0]);
    // the first courses of stone, going up around it
    for (let i = 0; i < built + (side > 0 ? 1 : 0); i++) {
      b.box(i % 2 ? STONE : '#f4ead6', i % 2 ? 0.72 : 0.62, 0.4, 0.62, side * (HALF + 0.38), 0.28 + i * 0.42, 0, { turn: (random() - 0.5) * 0.05 });
    }
  }
  b.box(TIMBER, 4.1, 0.26, 0.3, 0, 3.75, 0);
  // where the arch will go: a chalk line, dashed
  for (let i = 0; i < 11; i++) {
    const angle = (i + 0.5) / 11 * Math.PI;
    b.box('#ffd45c', 0.2, 0.05, 0.05, Math.cos(angle) * HALF * 0.93, 0.95 + Math.sin(angle) * HALF * 0.93, 0, { roll: angle + Math.PI / 2 });
  }
  // ladder on one side, spare stone on the other
  const hand = index % 2 ? -1 : 1, lx = hand * 2.25;
  for (const dx of [-0.2, 0.2]) b.bar(plank(), 0.08, [lx + dx, 0.05, 0.95], [lx + dx, 3.5, 0.18]);
  for (let i = 1; i < 8; i++) b.box(TIMBER, 0.4, 0.06, 0.06, lx, 0.05 + i * 0.43, 0.95 - i * 0.096);
  for (const [x, y, z, turn] of [[2.2, 0.27, 0.9, 0.1], [2.15, 0.27, 0.42, -0.1], [2.2, 0.61, 0.66, 0.35]]) {
    b.box(STONE, 0.66, 0.34, 0.42, -hand * x, y, z, { turn });
  }
  b.add(new THREE.CylinderGeometry(0.17, 0.13, 0.26, 8), '#7f8a90', hand * 1.35, 0.21, 1.1);
  // pennants along the beam
  for (let i = 0; i < 9; i++) {
    const x = -1.76 + i * 0.44, tip = new THREE.Shape();
    tip.moveTo(-0.13, 0); tip.lineTo(0.13, 0); tip.lineTo(0, -0.3); tip.lineTo(-0.13, 0);
    b.add(new THREE.ExtrudeGeometry(tip, { depth: 0.02, bevelEnabled: false }), ['#ffc83d', '#e4572e', '#2a9d8f'][i % 3], x, 3.6 - Math.sin(i / 8 * Math.PI) * 0.16, 0.18);
  }
  return [b.mesh(solid)];
}

/**
 * A door to a world, or a free door when world is null. Its front faces +z before turning.
 * With { grand: true } it also gets the lobby's steps, lanterns and flowers, which need open ground around them.
 */
export function buildDoor(scene, place, world, { grand = false, index = 0 } = {}) {
  const raised = grand && Boolean(world), group = new THREE.Group();
  group.position.set(place.x, raised ? LIFT : 0, place.z);
  group.rotation.y = place.facing;
  scene.add(group);

  const uniforms = {
    time: { value: 0 }, near: { value: 0 }, burst: { value: 0 }, crowd: { value: 0 },
    hasImage: { value: 0 }, image: { value: null }, aspect: { value: 1 }, seed: { value: hash(world?.title || '') % 100 },
    color: { value: new THREE.Color(world?.color || '#ffffff') }, folk: { value: Array.from({ length: 5 }, () => new THREE.Color('#ffffff')) },
  };

  if (world) {
    group.add(...gateway(world));
    addView(group, world, uniforms);
    if (raised) group.add(...surroundings(world));
  } else {
    group.add(...buildingSite(index));
  }

  const sign = buildSign(world);
  sign.mesh.position.set(0, world ? WALL_TOP + 0.96 : 2.82, 0);
  group.add(sign.mesh);

  // things you bump into: the wall either side, and the lanterns
  const spot = (across, through, r) => ({
    x: place.x + Math.cos(place.facing) * across + Math.sin(place.facing) * through,
    z: place.z - Math.sin(place.facing) * across + Math.cos(place.facing) * through, r,
  });
  const solids = [-1, 1].flatMap(side => [spot(side * 1.75, 0, 0.42), spot(side * 2.3, 0, 0.42), ...(raised ? [spot(side * 2.72, 2, 0.22), spot(side * 2.72, 1, 0.3)] : [])]);

  /** The height of the steps at a point, or -Infinity beside them. */
  function height(x, z) {
    if (!raised) return -Infinity;
    const dx = x - place.x, dz = z - place.z, s = Math.sin(place.facing), c = Math.cos(place.facing);
    const through = dx * s + dz * c, across = Math.abs(dx * c - dz * s);
    let top = -Infinity;
    for (const step of STEPS) if (across < step.half && through < step.front && through > step.back) top = step.top;
    return top;
  }

  return {
    world, place, uniforms, solids, height, redraw: sign.redraw,
    setCount(n) { uniforms.crowd.value = n; sign.setCount(n); },
    /** Shows who is inside, in their own colours. */
    setPeople(colors) { colors.slice(0, 5).forEach((c, i) => uniforms.folk.value[i].set(c)); },
  };
}

function buildSign(world) {
  const W = 1024, H = world ? 288 : 300;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  let count = 0;

  // Shrinks the text until it fits, then writes it.
  const write = (text, weight, size, max, x, y) => {
    do { g.font = `${weight} ${size}px Overpass, "Segoe UI", sans-serif`; size -= 4; } while (g.measureText(text).width > max && size > 28);
    g.fillText(text, x, y, max);
  };
  // Splits a long title at the space nearest its middle, or returns null if one line will do.
  const twoLines = (text, max) => {
    g.font = '900 92px Overpass, "Segoe UI", sans-serif';
    if (g.measureText(text).width <= max) return null;
    const gaps = [...text.matchAll(/ /g)].map(m => m.index).sort((a, b) => Math.abs(a - text.length / 2) - Math.abs(b - text.length / 2));
    return gaps.length ? [text.slice(0, gaps[0]), text.slice(gaps[0] + 1)] : null;
  };
  function redraw() {
    g.fillStyle = INK; g.fillRect(0, 0, W, H);
    if (!world) {
      g.fillStyle = '#ffc83d'; g.fillRect(0, 0, W, 24);
      g.textAlign = 'center';
      g.fillStyle = '#fff'; write('Free door', 900, 130, W - 80, W / 2, 160);
      g.fillStyle = '#b9c4ce'; write('Put your world here', 700, 66, W - 80, W / 2, 248);
    } else {
      g.fillStyle = world.color; g.fillRect(0, 0, 36, H);
      g.textAlign = 'left';
      g.fillStyle = '#fff';
      const lines = twoLines(world.title, W - 130);
      if (lines) lines.forEach((line, i) => write(line, 900, 92, W - 130, 84, 92 + i * 86));
      else write(world.title, 900, 124, W - 130, 84, 138);
      const low = lines ? 256 : 236; // the second row of the sign
      g.font = '700 62px Overpass, "Segoe UI", sans-serif';
      const label = count ? `${count} inside` : '';
      const room = label ? g.measureText(label).width + 60 : 0;
      if (label) { g.fillStyle = '#ffc83d'; g.textAlign = 'right'; g.fillText(label, W - 48, low); }
      g.fillStyle = '#b9c4ce'; g.textAlign = 'left'; write('by ' + world.author, 700, 62, W - 140 - room, 84, low);
    }
    texture.needsUpdate = true;
  }
  redraw();

  // Readable from both sides.
  const width = world ? 4.7 : 2.7, deep = world ? 0.1 : 0.08;
  const front = new THREE.PlaneGeometry(width, (width * H) / W).translate(0, 0, deep), back = front.clone().rotateY(Math.PI);
  const both = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
    both.setAttribute(name, new THREE.Float32BufferAttribute([...front.attributes[name].array, ...back.attributes[name].array], size));
  }
  both.setIndex([...front.index.array, ...[...back.index.array].map(i => i + 4)]);
  const mesh = new THREE.Mesh(both, new THREE.MeshBasicMaterial({ map: texture }));
  if (!world) { const board = new Bake().box(INK, width + 0.06, (width * H) / W + 0.06, 0.14, 0, 0, 0).mesh(solid); mesh.add(board); }
  return { mesh, redraw, setCount(n) { if (n !== count) { count = n; redraw(); } } };
}
