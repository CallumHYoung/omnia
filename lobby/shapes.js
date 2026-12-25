// Shared building blocks: colours, a repeatable random, and a way to bake many small parts into one mesh.
import * as THREE from './vendor/three.js';

export const INK = '#16202b', STONE = '#e8ddc6', STONE_DARK = '#c9bb9d', WOOD = '#8a6142', TIMBER = '#c39763', ROCK = '#a58f78';

// Same "random" layout for everyone, so "meet me by the big tree" works.
export function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number from a word, so each world always gets the same-looking door. */
export function hash(text) {
  let h = 2166136261;
  for (const c of String(text)) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return h >>> 0;
}

export const smooth = (from, to, v) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export const solid = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
/** For things that light themselves, like lamps. */
export const shining = new THREE.MeshBasicMaterial({ vertexColors: true });

export const wind = { value: 0 }; // seconds, shared by everything that sways
/** Leaves and grass. `anchor` is the height that stays still, `bend` is how far each metre above it moves. */
export function swaying(anchor, bend, extra) {
  const m = new THREE.MeshLambertMaterial({ flatShading: true, ...extra });
  m.onBeforeCompile = shader => {
    shader.uniforms.wind = wind;
    shader.vertexShader = 'uniform float wind;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 rooted = instanceMatrix[3].xyz;
      #else
        vec3 rooted = position;
      #endif
      float sway = max(0., position.y - ${anchor.toFixed(2)}) * ${bend.toFixed(3)};
      float gust = sin(wind * 1.1 + rooted.x * .22 + rooted.z * .17);
      transformed.x += (gust + sin(wind * 2.7 + rooted.z * .9) * .35) * sway;
      transformed.z += (sin(wind * 1.4 + rooted.x * .4) * .6) * sway;`);
  };
  m.customProgramCacheKey = () => `sway ${anchor} ${bend}`;
  return m;
}

const Y = new THREE.Vector3(0, 1, 0);
const tint = new THREE.Color(), local = new THREE.Matrix4(), euler = new THREE.Euler();
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
const turned = new THREE.Quaternion(), place = new THREE.Vector3(), size = new THREE.Vector3();

/** Collects coloured parts and turns them into a single mesh, so detail costs one draw call. */
export class Bake {
  constructor() { this.base = new THREE.Matrix4(); this.position = []; this.normal = []; this.color = []; }

  /** Everything added next is placed relative to this spot. */
  from(x = 0, y = 0, z = 0, turn = 0, scale = 1) {
    this.base.compose(place.set(x, y, z), turned.setFromAxisAngle(Y, turn), size.setScalar(scale));
    return this;
  }

  /** `paint` may recolour each face: (color, x, y, z, normal) => void */
  add(geometry, color, x = 0, y = 0, z = 0, { tilt = 0, turn = 0, roll = 0, scale = 1, paint } = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (scale.length) size.fromArray(scale); else size.setScalar(scale);
    local.compose(place.set(x, y, z), turned.setFromEuler(euler.set(tilt, turn, roll, 'YXZ')), size).premultiply(this.base);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i).applyMatrix4(local);
      b.fromBufferAttribute(p, i + 1).applyMatrix4(local);
      c.fromBufferAttribute(p, i + 2).applyMatrix4(local);
      n.subVectors(c, b).cross(place.subVectors(a, b));
      if (n.lengthSq() < 1e-12) continue;
      n.normalize();
      tint.set(color);
      paint?.(tint, (a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3, n);
      for (const v of [a, b, c]) {
        this.position.push(v.x, v.y, v.z); this.normal.push(n.x, n.y, n.z); this.color.push(tint.r, tint.g, tint.b);
      }
    }
    return this;
  }

  box(color, w, h, d, x, y, z, options) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, options); }

  /** A straight bar between two points. */
  bar(color, thick, from, to) {
    const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], length = Math.hypot(...d);
    return this.box(color, thick, thick, length, (from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2,
      { turn: Math.atan2(d[0], d[2]), tilt: -Math.asin(d[1] / length) });
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'color']) g.setAttribute(name, new THREE.Float32BufferAttribute(this[name], 3));
    return g;
  }

  mesh(material = solid, shadow = true) {
    const m = new THREE.Mesh(this.geometry(), material);
    m.castShadow = m.receiveShadow = shadow;
    return m;
  }
}
