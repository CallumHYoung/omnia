// The rig: spotlights, lasers, fire, sparks, fireworks, smoke and confetti. All of it is worked out on the graphics card.
import * as THREE from '../lobby/vendor/three.js';
import { TAU, clamp, seeded } from './parts.js';

/** Adds light without touching alpha, so a web video behind the page still shows through its hole. */
const ADD = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const COVER = { ...ADD, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
const NOISE = `
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.; a *= .5; } return s; }`;

const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3)); return g; };
const field = (g, name, count, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
const add = (scene, geometry, material, order = 5) => { const m = new THREE.Mesh(geometry, material); m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m; };

/** Shafts of light. Soft and spreading for spotlights, thin and hard for lasers. */
export class Beams {
  constructor(scene, shared, count, laser) {
    const g = quad();
    this.count = count; this.laser = laser;
    this.from = field(g, 'from', count, 3); this.to = field(g, 'to', count, 3); this.color = field(g, 'tint', count, 3); this.wide = field(g, 'wide', count, 2);
    g.instanceCount = count;
    const uniforms = { ...shared };
    this.mesh = add(scene, g, new THREE.ShaderMaterial({
      ...ADD, uniforms,
      vertexShader: `attribute vec3 from, to, tint; attribute vec2 wide; uniform float tall; varying vec2 at; varying vec3 c, w; varying float bright;
        void main(){
          vec3 way = to - from, axis = normalize(way), here = mix(from, to, position.y);
          vec3 look = here - cameraPosition; float far = length(look);
          vec3 side = cross(axis, look); float s = length(side); side /= max(s, 1e-4);
          float r = mix(wide.x, wide.y, position.y), least = ${laser ? '1.5' : '1.'} * far / (tall * projectionMatrix[1][1]) * 2.;
          bright = ${laser ? 'min(1., .35 + r / least)' : 'smoothstep(.02, .3, s / far)'};
          r = max(r, least);
          w = here + side * (position.x - .5) * r * 2.; at = vec2(position.x * 2. - 1., position.y); c = tint;
          if (dot(tint, tint) < 1e-6) { gl_Position = vec4(2., 2., 2., 1.); return; }
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
        }`,
      fragmentShader: `uniform float time, black; varying vec2 at; varying vec3 c, w; varying float bright; ${NOISE}
        void main(){
          float x = min(1., abs(at.x)), y = clamp(at.y, 0., 1.);
          ${laser ? `float dust = .62 + .75 * noise(w.xz * 1.1 + vec2(time * .7, w.y * 1.3 - time * .5));
          float l = (smoothstep(.45, .05, x) * 2.6 + pow(1. - x, 3.) * .5) * dust * (1. - y * .45);`
    : `float smoke = .55 + .8 * fbm(w.xz * .16 + vec2(time * .13, w.y * .2 - time * .21));
          float l = exp(-x * x * 5.) * (1. - x) * pow(1. - y, 1.5) * smoothstep(0., .015, y) * smoke;`}
          gl_FragColor = vec4(c * l * bright * (1. - black), 0.);
        }`,
    }));
    if (!laser) return;
    // Where each laser lands on the dome.
    const dots = new THREE.InstancedBufferGeometry();
    dots.setIndex([0, 1, 2, 2, 1, 3]); dots.setAttribute('position', g.attributes.position); dots.setAttribute('to', this.to); dots.setAttribute('tint', this.color); dots.instanceCount = count;
    add(scene, dots, new THREE.ShaderMaterial({ ...ADD, uniforms,
      vertexShader: `attribute vec3 to, tint; varying vec2 at; varying vec3 c; void main(){ at = position.xy * 2. - 1.; c = tint; vec4 p = viewMatrix * vec4(to * .985, 1.); p.xy += at * .55; gl_Position = dot(tint, tint) < 1e-6 ? vec4(2., 2., 2., 1.) : projectionMatrix * p; }`,
      fragmentShader: `uniform float black; varying vec2 at; varying vec3 c; void main(){ float d = 1. - length(at); if (d < 0.) discard; gl_FragColor = vec4(c * d * d * 2.2 * (1. - black), 0.); }` }));
  }
  set(i, from, to, color, power, w0, w1) {
    this.from.setXYZ(i, from.x, from.y, from.z); this.to.setXYZ(i, to.x, to.y, to.z);
    this.color.setXYZ(i, color.r * power, color.g * power, color.b * power); this.wide.setXY(i, w0, w1);
  }
  off(i) { this.color.setXYZ(i, 0, 0, 0); }
  send() { for (const a of [this.from, this.to, this.color, this.wide]) a.needsUpdate = true; }
}

/** Sheets of laser light with smoke rolling through them, like lying on the bottom of a pool. */
export class Sheets {
  constructor(scene, shared, count) {
    const g = new THREE.InstancedBufferGeometry(), pos = [], index = [], n = 24;
    for (let i = 0; i <= n; i++) pos.push(i / n, 0, 0, i / n, 1, 0);
    for (let i = 0; i < n; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    g.setIndex(index); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.from = field(g, 'from', count, 3); this.a = field(g, 'a', count, 3); this.b = field(g, 'b', count, 3); this.color = field(g, 'tint', count, 3);
    g.instanceCount = count; this.count = count;
    add(scene, g, new THREE.ShaderMaterial({ ...ADD, uniforms: { ...shared },
      vertexShader: `attribute vec3 from, a, b, tint; varying vec2 at; varying vec3 c, w; void main(){ at = position.xy; c = tint; w = from + normalize(mix(a, b, position.x)) * position.y * 62.;
        gl_Position = dot(tint, tint) < 1e-6 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      fragmentShader: `uniform float time, black; varying vec2 at; varying vec3 c, w; ${NOISE}
        void main(){ float r = max(0., at.y) * 62.; float swirl = fbm(w.xz * .19 + vec2(time * .33, -time * .21) + w.y * .3);
          float l = pow(swirl, 2.2) * 2.4 + .05; l *= smoothstep(0., .06, at.x) * smoothstep(1., .94, at.x) * exp(-r * .035) * smoothstep(.0, .02, at.y);
          l += .8 * (smoothstep(.012, 0., at.x) + smoothstep(.988, 1., at.x)) * exp(-r * .03);
          gl_FragColor = vec4(c * l * (1. - black), 0.); }` }), 6);
  }
  set(i, from, a, b, color, power) { this.from.setXYZ(i, from.x, from.y, from.z); this.a.setXYZ(i, a.x, a.y, a.z); this.b.setXYZ(i, b.x, b.y, b.z); this.color.setXYZ(i, color.r * power, color.g * power, color.b * power); }
  off(i) { this.color.setXYZ(i, 0, 0, 0); }
  send() { for (const a of [this.from, this.a, this.b, this.color]) a.needsUpdate = true; }
}

/** Columns of fire, and jets of cold white smoke. Each nozzle has a place, a direction and a moment it was lit. */
export class Jets {
  constructor(scene, shared, count, smoke, colors) {
    const g = quad();
    this.count = count; this.at = field(g, 'at', count, 3); this.way = field(g, 'way', count, 3); this.lit = field(g, 'lit', count, 4); // start, seconds, height, width
    for (let i = 0; i < count; i++) this.lit.setXYZW(i, -99, 1, 1, 1);
    g.instanceCount = count;
    const ramp = { hot: { value: new THREE.Color() }, body: { value: new THREE.Color() }, tip: { value: new THREE.Color() } };
    this.ramp = ramp; this.paint(colors);
    add(scene, g, new THREE.ShaderMaterial({ ...(smoke ? COVER : ADD), uniforms: { ...shared, ...ramp },
      vertexShader: `attribute vec3 at, way; attribute vec4 lit; uniform float time; varying vec2 p; varying float age, seed, last;
        void main(){ age = time - lit.x; last = lit.y; seed = at.x * 1.7 + at.z * 3.1 + lit.x; p = vec2(position.x * 2. - 1., position.y);
          vec3 axis = normalize(way), here = at + axis * position.y * lit.z, side = normalize(cross(axis, here - cameraPosition));
          gl_Position = age < 0. || age > last + ${smoke ? '1.8' : '.7'} ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(here + side * p.x * lit.w, 1.); }`,
      fragmentShader: `uniform vec3 hot, body, tip; uniform float time; varying vec2 p; varying float age, seed, last; ${NOISE}
        void main(){ float y = clamp(p.y, 0., 1.), off = max(0., age - last);
          ${smoke ? `float n = fbm(vec2(p.x * 1.6 + seed, y * 2.6 - age * 3.4)), front = 1. - exp(-age * 5.);
          float w = mix(.1, .85, sqrt(y)) + off * .2, d = abs(p.x + (n - .5) * .7 * y) / w;
          float a = smoothstep(1., .1, d) * smoothstep(front, front - .3, y + (n - .5) * .25) * smoothstep(off * .8 - .2, off * .8 + .1, y) * exp(-off * 2.1) * (.35 + n * .7);
          vec3 c = mix(body, hot, n * (1. - y * .5)); gl_FragColor = vec4(c * a * .8, a * .8);`
    : `float speed = age * 4.2, n = fbm(vec2(p.x * 1.7 + seed, y * 3.4 - age * 7.5)), fine = noise(vec2(p.x * 6. - seed, y * 11. - age * 17.));
          float lick = n * .75 + fine * .25, w = mix(.13, .74, pow(y, .62)) * mix(1., .35, smoothstep(.62, 1., y));
          float d = abs(p.x + (n - .5) * .95 * y) / w, head = min(1., speed), tail = off * 2.;
          float heat = (1. - d) * smoothstep(head, head - .3, y + (lick - .5) * .5) * smoothstep(tail - .25, tail + .08, y + (lick - .5) * .2);
          heat = heat * 1.5 - (1. - lick) * (.45 + y * .75) + .28 * (1. - y);
          float a = smoothstep(0., .3, heat);
          vec3 c = mix(tip, body, smoothstep(.02, .38, heat)); c = mix(c, hot, smoothstep(.36, .85, heat));
          gl_FragColor = vec4(c * a * (1. - off * .6), 0.);`} }` }), smoke ? 7 : 8);
  }
  paint([hot, body, tip]) { this.ramp.hot.value.set(hot).multiplyScalar(3.4); this.ramp.body.value.set(body).multiplyScalar(2.1); this.ramp.tip.value.set(tip).multiplyScalar(0.7); }
  place(i, x, y, z, dx = 0, dy = 1, dz = 0) { this.at.setXYZ(i, x, y, z); this.way.setXYZ(i, dx, dy, dz); this.at.needsUpdate = this.way.needsUpdate = true; }
  light(i, start, seconds, height, width) { this.lit.setXYZW(i, start, seconds, height, width); this.lit.needsUpdate = true; }
}

const NOZZLES = 24, SHELLS = 12;
/** Fountains of cold sparks and bursting shells. Every spark's whole flight is one sum, so none of them need remembering. */
export class Sparks {
  constructor(scene, shared, each = 260, burst = 420) {
    const random = seeded(7), g = new THREE.BufferGeometry(), total = NOZZLES * each + SHELLS * burst, a = new Float32Array(total * 4), b = new Float32Array(total * 2);
    for (let i = 0; i < total; i++) { a.set([random(), random(), random(), random()], i * 4); const f = i < NOZZLES * each; b.set([f ? 0 : 1, f ? Math.floor(i / each) : Math.floor((i - NOZZLES * each) / burst)], i * 2); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(total * 3), 3)); g.setAttribute('seed', new THREE.BufferAttribute(a, 4)); g.setAttribute('of', new THREE.BufferAttribute(b, 2));
    const list = (n, make) => Array.from({ length: n }, make);
    this.u = { nozzle: { value: list(NOZZLES, () => new THREE.Vector4(0, -99, 0, 10)) }, window: { value: list(NOZZLES, () => new THREE.Vector4(-99, -99, 0, 0)) },
      shell: { value: list(SHELLS, () => new THREE.Vector4(0, 0, 0, -99)) }, shellColor: { value: list(SHELLS, () => new THREE.Color()) }, spark: { value: new THREE.Color('#ffd9a0') } };
    this.next = 0;
    const p = new THREE.Points(g, new THREE.ShaderMaterial({ ...ADD, uniforms: { ...shared, ...this.u },
      vertexShader: `attribute vec4 seed; attribute vec2 of; uniform float time, tall; uniform vec4 nozzle[${NOZZLES}], window[${NOZZLES}], shell[${SHELLS}]; uniform vec3 shellColor[${SHELLS}], spark; varying vec3 c;
        void main(){ int i = int(of.y + .5); vec3 p; float size, bright; gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.;
          if (of.x < .5) { vec4 n = nozzle[i], w = window[i]; float life = .8 + seed.w * .9, age = fract(time / life + seed.x) * life, born = time - age;
            if (born < w.x || born > w.y) return;
            float a = seed.y * 6.283, out1 = pow(seed.z, .7) * .1 * n.w; vec3 v = vec3(cos(a) * out1 + w.z, n.w * (.72 + .28 * seed.w), sin(a) * out1 + w.w);
            p = n.xyz + v * age * (1. - age * .12) - vec3(0., 5.5, 0.) * age * age; bright = pow(1. - age / life, 1.2) * 3.; size = .065; c = mix(spark, vec3(1.), .4 * (1. - age / life)) * bright;
          } else { vec4 s = shell[i]; float age = time - s.w; if (age < 0. || age > 2.8) return;
            float z = seed.x * 2. - 1., a = seed.y * 6.283, r = sqrt(1. - z * z); vec3 d = vec3(r * cos(a), z, r * sin(a)) * mix(.75, 1., seed.z);
            p = s.xyz + d * 13. * (1. - exp(-age * 2.3)) - vec3(0., 1.7, 0.) * age * age;
            float fade = 1. - age / 2.8; bright = (3.6 * exp(-age * 1.7) + 1.5 * step(.55, fract(seed.w * 9. + time * 7.)) * smoothstep(.3, 1.1, age)) * fade; size = .2; c = mix(shellColor[i], vec3(1.), exp(-age * 5.)) * bright; }
          vec4 q = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; gl_PointSize = clamp(size * tall * projectionMatrix[1][1] / -q.z, 1.6, 26.); }`,
      fragmentShader: 'varying vec3 c; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c * smoothstep(1., .1, d), 0.); }' }));
    p.frustumCulled = false; p.renderOrder = 9; scene.add(p);
  }
  fountain(i, at, start, end, height = 10, leanX = 0, leanZ = 0) { this.u.nozzle.value[i % NOZZLES].set(at.x, at.y, at.z, height); this.u.window.value[i % NOZZLES].set(start, end, leanX, leanZ); }
  burst(at, start, color) { const i = this.next++ % SHELLS; this.u.shell.value[i].set(at.x, at.y, at.z, start); this.u.shellColor.value[i].set(color); }
}

export class Confetti {
  constructor(scene, shared, colors, count = 1600) {
    const g = quad(), random = seeded(3), a = field(g, 'seed', count, 4), c = field(g, 'tint', count, 3), k = new THREE.Color();
    for (let i = 0; i < count; i++) { a.setXYZW(i, random(), random(), random(), random()); k.set(colors[i % colors.length]); c.setXYZ(i, k.r, k.g, k.b); }
    g.instanceCount = count;
    this.start = { value: -99 };
    add(scene, g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...shared, start: this.start },
      vertexShader: `attribute vec4 seed; attribute vec3 tint; uniform float time, start; varying vec3 c;
        void main(){ float age = time - start - seed.w * 1.4; if (age < 0. || age > 13.) { gl_Position = vec4(2., 2., 2., 1.); return; }
          float a = seed.x * 6.283, r = sqrt(seed.y) * 25., up = 24. * (1. - exp(-age * 3.));
          vec3 p = vec3(cos(a) * r, up - age * (1.5 + seed.z) + 1., sin(a) * r); p.xz += vec2(sin(age * 1.3 + seed.w * 9.), cos(age * 1.1 + seed.x * 9.)) * .8; p.y = max(p.y, .04);
          float s = age * (3. + seed.z * 5.) * step(.05, p.y) + seed.x * 6.; vec2 q = (position.xy - .5) * vec2(.17, .28);
          vec3 o = vec3(q.x * cos(s * .7), q.y * cos(s), q.x * sin(s * .7) + q.y * sin(s));
          c = tint * (.35 + .9 * abs(cos(s)) + 1.6 * pow(abs(cos(s)), 16.)); gl_Position = projectionMatrix * viewMatrix * vec4(p + o, 1.); }`,
      fragmentShader: 'uniform float black; varying vec3 c; void main(){ gl_FragColor = vec4(c * (1. - black * .9), 1.); }' }), 4);
  }
}
export { ADD, NOISE, NOZZLES };
