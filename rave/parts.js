// How the machines are made: rounded parts baked into one mesh per moving joint, all sharing one material that knows about
// metal, glowing seams and the coloured light behind them.
import * as THREE from '../lobby/vendor/three.js';

export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const seeded = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---------- material ----------
/** One per room. `a` and `b` are two sets of lamps that can pulse separately. */
export function skin({ rim = '#ffffff', rough = 0.5, metal = 0.9, gloss = 0.2 } = {}) {
  const u = { glowA: { value: 1 }, glowB: { value: 1 }, rim: { value: new THREE.Color(rim) }, rimPower: { value: 1 }, warm: { value: 0 } };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 surf; varying vec3 vSurf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSurf; uniform float glowA, glowB, rimPower, warm; uniform vec3 rim;')
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(${rough.toFixed(2)}, ${gloss.toFixed(2)}, vSurf.z);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vSurf.z * ${metal.toFixed(2)};`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * (vSurf.x * glowA + vSurf.y * glowB);')
      .replace('#include <opaque_fragment>', `
        float edge = 1. - abs(dot(normalize(vNormal), normalize(vViewPosition)));
        outgoingLight += rim * rimPower * mix(.16, 1., vSurf.z) * edge * edge * edge * (.35 + .65 * smoothstep(-.4, .8, normalize(vNormal).y));
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `skin ${rough} ${metal} ${gloss}`;
  return { material, u };
}

// ---------- shapes ----------
export function rbox(w, h, d, r = Math.min(w, h, d) * 0.18) {
  const g = new THREE.BoxGeometry(w, h, d, 4, 4, 4), p = g.attributes.position, n = g.attributes.normal;
  const v = new THREE.Vector3(), core = new THREE.Vector3();
  const half = [w / 2, h / 2, d / 2];
  // Slide the inner lines out to where the rounding starts, so the flats stay flat.
  const place = (value, i) => { const t = value / half[i], s = Math.sign(t); return Math.abs(t) < 0.01 ? 0 : Math.abs(t) > 0.9 ? s * half[i] : s * (half[i] - r * 0.35); };
  for (let i = 0; i < p.count; i++) {
    v.set(place(p.getX(i), 0), place(p.getY(i), 1), place(p.getZ(i), 2));
    core.set(clamp(v.x, r - half[0], half[0] - r), clamp(v.y, r - half[1], half[1] - r), clamp(v.z, r - half[2], half[2] - r));
    v.sub(core).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    core.addScaledVector(v, r);
    p.setXYZ(i, core.x, core.y, core.z);
  }
  return g;
}
export const ball = (x, y = x, z = x, detail = 24) => new THREE.SphereGeometry(1, detail, Math.round(detail * 0.7)).scale(x, y, z);
export const drum = (top, bottom, height, sides = 24, open = false) => new THREE.CylinderGeometry(top, bottom, height, sides, 1, open);
export const lathe = (points, sides = 32) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), sides);
export const ring = (r, thick, arc = TAU, sides = 48) => new THREE.TorusGeometry(r, thick, 10, sides, arc);
/** A tube through points whose thickness changes along the way. */
export function limb(points, radius, { sides = 12, rings = 24, flat = 1 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, rings, 1, sides), p = g.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
  const thick = typeof radius === 'function' ? radius : t => mix(radius[0], radius[1], t);
  for (let i = 0; i < p.count; i++) {
    const t = Math.floor(i / (sides + 1)) / rings;
    curve.getPointAt(t, c);
    v.fromBufferAttribute(p, i).sub(c).multiplyScalar(thick(t));
    v.z *= flat;
    p.setXYZ(i, c.x + v.x, c.y + v.y, c.z + v.z);
  }
  return g;
}
/** A flat outline given some thickness, with softened edges. */
export function plate(outline, depth = 0.2, bevel = 0.06) {
  const s = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 12 }).translate(0, 0, -depth / 2);
}

// ---------- joints ----------
const euler = new THREE.Euler(), quat = new THREE.Quaternion(), size = new THREE.Vector3(), at = new THREE.Vector3(), m = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3(), tint = new THREE.Color();
/** Collects parts, then `done()` turns them into one mesh. Joints can hold other joints. */
export class Joint extends THREE.Group {
  constructor(material, x = 0, y = 0, z = 0) {
    super();
    this.position.set(x, y, z);
    this.material = material;
    this.data = { position: [], normal: [], color: [], surf: [] };
    this.bulbs = [];
  }
  /** glow: 0 to 1 lights it with lamp set A, `glowB` with set B. gloss: 1 is polished metal, 0 is matte. */
  add(geometry, color, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, scale = 1, glow = 0, glowB = 0, gloss = 1, flat = false, paint } = {}) {
    let g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat) { g = g.clone(); g.deleteAttribute('normal'); g.computeVertexNormals(); }
    if (scale.length) size.fromArray(scale); else size.setScalar(scale);
    m.compose(at.set(x, y, z), quat.setFromEuler(euler.set(rx, ry, rz, 'YXZ')), size);
    nm.getNormalMatrix(m);
    const p = g.attributes.position, n = g.attributes.normal, d = this.data, swap = m.determinant() < 0;
    for (let i = 0; i < p.count; i++) {
      const k = swap ? [0, 2, 1][i % 3] + i - (i % 3) : i;
      v.fromBufferAttribute(p, k);
      tint.set(color);
      const s = [glow, glowB, gloss];
      paint?.(tint, v, s);
      v.applyMatrix4(m); d.position.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, k).applyMatrix3(nm).normalize(); d.normal.push(v.x, v.y, v.z);
      d.color.push(tint.r, tint.g, tint.b); d.surf.push(...s);
    }
    return this;
  }
  /** The same part on both sides. */
  pair(geometry, color, x, y, z, o = {}) {
    this.add(geometry, color, x, y, z, o);
    const s = o.scale?.length ? o.scale : [o.scale ?? 1, o.scale ?? 1, o.scale ?? 1];
    return this.add(geometry, color, -x, y, z, { ...o, ry: -(o.ry || 0), rz: -(o.rz || 0), scale: [-s[0], s[1], s[2]] });
  }
  /** A row of fairground bulbs along some points. */
  string(points, count, closed = false) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed);
    for (let i = 0; i < count; i++) this.bulbs.push([curve.getPointAt(closed ? i / count : i / Math.max(1, count - 1)), i]);
    return this;
  }
  joint(x, y, z) { const j = new Joint(this.material, x, y, z); super.add(j); return j; }
  hold(object) { super.add(object); return object; }
  done(bulbMaterial) {
    for (const c of [...this.children]) if (c instanceof Joint) c.done(bulbMaterial);
    if (this.data.position.length) {
      const g = new THREE.BufferGeometry();
      for (const [name, list] of Object.entries(this.data)) g.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
      super.add(new THREE.Mesh(g, this.material));
    }
    if (this.bulbs.length && bulbMaterial) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.bulbs.flatMap(([p]) => [p.x, p.y, p.z]), 3));
      g.setAttribute('at', new THREE.Float32BufferAttribute(this.bulbs.map(([, i]) => i), 1));
      super.add(new THREE.Points(g, bulbMaterial));
    }
    this.data = null; this.bulbs = [];
    return this;
  }
}

/** Fairground bulbs that chase round to the beat. */
export function bulbs(shared, { size: s = 0.32, a = '#ffd27a', b = '#ff4fa0' } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, a: { value: new THREE.Color(a) }, b: { value: new THREE.Color(b) }, size: { value: s }, tall: shared.tall },
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `attribute float at; uniform float beat, energy, size, tall; varying float on; varying float k;
      void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p;
        k = mod(at, 3.) < 1. ? 1. : 0.;
        on = .16 + 1.1 * step(mod(at - floor(beat * 4.), 4.), .5) * (.35 + energy) + .3 * energy * (1. - fract(beat));
        gl_PointSize = max(2., size * tall * projectionMatrix[1][1] / -p.z); }`,
    fragmentShader: `uniform vec3 a, b; varying float on, k; void main(){ float d = length(gl_PointCoord - .5) * 2.; float l = smoothstep(1., .0, d); gl_FragColor = vec4(mix(a, b, k) * on * (l * l * 1.6 + smoothstep(.5, .3, d) * 2.2), 0.); }`,
  });
}

// ---------- things that curl ----------
/** A tapering tube whose spine is worked out fresh each frame: trunks, tentacles, a whale. */
export class Tendril extends THREE.Mesh {
  constructor(material, radius, { rings = 36, sides = 12, color = () => '#888888', surf = () => [0, 0, 1], squash = 1 } = {}) {
    const g = new THREE.BufferGeometry(), count = (rings + 1) * (sides + 1), index = [], c = new THREE.Color(), colors = [], surfs = [];
    for (let i = 0; i <= rings; i++) for (let j = 0; j <= sides; j++) {
      c.set(color(i / rings, j / sides)); colors.push(c.r, c.g, c.b); surfs.push(...surf(i / rings, j / sides));
      if (i < rings && j < sides) { const a = i * (sides + 1) + j, b = a + sides + 1; index.push(a, b, a + 1, b, b + 1, a + 1); }
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setAttribute('surf', new THREE.Float32BufferAttribute(surfs, 3));
    g.setIndex(index);
    super(g, material);
    this.frustumCulled = false;
    Object.assign(this, { rings, sides, radius, squash });
    this.spine = Array.from({ length: rings + 1 }, () => new THREE.Vector3());
    this.t = new THREE.Vector3(); this.up = new THREE.Vector3(); this.side = new THREE.Vector3(); this.over = new THREE.Vector3();
  }
  /** spine(t, out) fills in where the middle is at t, 0 to 1. `up` keeps the cross-section from twisting. */
  bend(spine, upX = 0, upY = 1, upZ = 0) {
    const { rings, sides, t, up, side, over } = this, p = this.geometry.attributes.position, n = this.geometry.attributes.normal;
    for (let i = 0; i <= rings; i++) spine(i / rings, this.spine[i]);
    up.set(upX, upY, upZ);
    for (let i = 0, k = 0; i <= rings; i++) {
      t.subVectors(this.spine[Math.min(rings, i + 1)], this.spine[Math.max(0, i - 1)]).normalize();
      side.crossVectors(up, t).normalize(); over.crossVectors(t, side); up.copy(over);
      const r = this.radius(i / rings);
      for (let j = 0; j <= sides; j++, k++) {
        const a = j / sides * TAU, x = Math.cos(a), y = Math.sin(a);
        const nx = side.x * x + over.x * y, ny = side.y * x + over.y * y, nz = side.z * x + over.z * y;
        n.setXYZ(k, nx, ny, nz);
        const ry = r * (typeof this.squash === 'function' ? this.squash(i / rings, y) : this.squash);
        p.setXYZ(k, this.spine[i].x + side.x * x * r + over.x * y * ry, this.spine[i].y + side.y * x * r + over.y * y * ry, this.spine[i].z + side.z * x * r + over.z * y * ry);
      }
    }
    p.needsUpdate = n.needsUpdate = true;
  }
}

/** Something for metal to reflect: a dark room with a few big coloured lamps. */
export function reflections(renderer, lamps) {
  const scene = new THREE.Scene(), kit = new THREE.PMREMGenerator(renderer);
  scene.background = new THREE.Color('#050507');
  for (const [color, power, x, y, z, w, h] of lamps) {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    q.position.set(x, y, z); q.lookAt(0, 0, 0); scene.add(q);
  }
  const { texture } = kit.fromScene(scene, 0.03);
  kit.dispose();
  return texture;
}
