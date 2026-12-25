// Everything in the room that never moves is joined into a few big meshes, with the light of every lamp worked out once
// and stored in them. A headset then draws the whole building in a handful of steps, however many lamps it has.
import * as THREE from '../lobby/vendor/three.js';

/** Shared by every material here. `house` is how far up the house lights are, as a colour. */
export const lights = { house: { value: new THREE.Color(1, 1, 1) } };

/** A surface from a function of two numbers from 0 to 1, with its face turned towards a point. */
export function sheet(at, across, up, toward = [0, 5, 0]) {
  const position = [], uv = [], index = [];
  for (let j = 0; j <= up; j++) for (let i = 0; i <= across; i++) { position.push(...at(i / across, j / up)); uv.push(i / across, j / up); }
  for (let j = 0; j < up; j++) for (let i = 0; i < across; i++) {
    const a = j * (across + 1) + i, b = a + 1, c = a + across + 1, d = c + 1;
    index.push(a, b, d, a, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  // Decide by the whole surface, as single triangles can be squashed flat.
  const n = g.attributes.normal;
  let facing = 0;
  for (let i = 0; i < n.count; i++) for (let k = 0; k < 3; k++) facing += n.array[i * 3 + k] * (toward[k] - position[i * 3 + k]);
  if (facing < 0) {
    for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
    g.setIndex(index);
    g.computeVertexNormals();
  }
  return g;
}

/** A box with rounded edges. */
export function soften(w, h, d, r, steps = 2) {
  const cuts = steps * 2 + 1, half = [w / 2, h / 2, d / 2];
  const g = new THREE.BoxGeometry(2, 2, 2, cuts, cuts, cuts);
  const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), core = new THREE.Vector3();
  // All the grid lines go to the corners, where the curve is.
  const place = (t, size) => { const i = Math.round((t + 1) / 2 * cuts); return i <= steps ? r * i / steps - size : size - r * (cuts - i) / steps; };
  const keep = (t, size) => Math.min(size - r, Math.max(r - size, t));
  for (let i = 0; i < p.count; i++) {
    v.set(place(p.getX(i), half[0]), place(p.getY(i), half[1]), place(p.getZ(i), half[2]));
    core.set(keep(v.x, half[0]), keep(v.y, half[1]), keep(v.z, half[2]));
    v.sub(core).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    v.multiplyScalar(r).add(core);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

/** A round bar along a line of points. */
export const bead = (points, r, sides = 5, steps = points.length * 2) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), steps, r, sides, false);

/** Lambert, plus the stored lamp light and anything that glows by itself. */
export function bakedMaterial(options = {}, { glowMap = false } = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, dithering: true, ...options });
  m.onBeforeCompile = shader => {
    shader.uniforms.house = lights.house;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 bake, self; attribute vec2 stay; varying vec3 vBake, vSelf; varying vec2 vStay;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBake = bake; vSelf = self; vStay = stay;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 house; varying vec3 vBake, vSelf; varying vec2 vStay;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vBake * mix(house, vec3(1.), vStay.x);
        totalEmissiveRadiance += ${glowMap ? 'diffuseColor.rgb * ' : ''}vSelf * mix(house, vec3(1.), vStay.y);`);
  };
  m.customProgramCacheKey = () => 'baked' + glowMap;
  return m;
}

const tint = new THREE.Color();

export class Batch {
  #parts = [];
  /**
   * color: a colour, or a function of x, y, z giving one
   * glow: light it gives off by itself: { color, power (number or function of x, y, z), stay }
   *   (stay: 0 to 1, how much of it survives the house lights going down)
   * lit: how much lamp light it takes, for things right beside a lamp
   */
  add(geometry, color, { at = [0, 0, 0], turn = [0, 0, 0], size = 1, glow = null, lit = 1 } = {}) {
    const scale = Array.isArray(size) ? size : [size, size, size];
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn, 'YXZ')), new THREE.Vector3(...scale));
    this.#parts.push({ g: geometry, color, matrix, glow, lit });
    return this;
  }
  box(w, h, d, x, y, z, color, more = {}) { return this.add(new THREE.BoxGeometry(w, h, d, ...(more.cut || [1, 1, 1])), color, { at: [x, y, z], ...more }); }

  /** lamps: [{ at, color, power, aim, focus, reach, room }]. stayAt(x, y, z) says how much of their light stays on during a film. */
  build(material, lamps = [], stayAt = () => 0) {
    const total = this.#parts.reduce((n, p) => n + p.g.attributes.position.count, 0);
    const position = new Float32Array(total * 3), normal = new Float32Array(total * 3), color = new Float32Array(total * 3);
    const bake = new Float32Array(total * 3), self = new Float32Array(total * 3), stay = new Float32Array(total * 2), uv = new Float32Array(total * 2);
    const index = [], v = new THREE.Vector3(), n = new THREE.Vector3(), turned = new THREE.Matrix3();
    const bulbs = lamps.map(l => ({ ...l, tint: new THREE.Color(l.color) }));
    const ball = new THREE.Sphere();
    let k = 0;
    for (const { g, color: paint, matrix, glow, lit } of this.#parts) {
      const p = g.attributes.position, q = g.attributes.normal, t = g.attributes.uv, start = k;
      const shine = glow && new THREE.Color(glow.color);
      turned.getNormalMatrix(matrix);
      g.computeBoundingSphere();
      ball.copy(g.boundingSphere).applyMatrix4(matrix);
      const near = bulbs.filter(l => Math.hypot(l.at[0] - ball.center.x, l.at[1] - ball.center.y, l.at[2] - ball.center.z) < (l.reach ?? 9) + ball.radius);
      if (typeof paint !== 'function') tint.set(paint);
      for (let i = 0; i < p.count; i++, k++) {
        v.fromBufferAttribute(p, i).applyMatrix4(matrix);
        n.fromBufferAttribute(q, i).applyMatrix3(turned).normalize();
        v.toArray(position, k * 3); n.toArray(normal, k * 3);
        if (typeof paint === 'function') tint.set(paint(v.x, v.y, v.z, i));
        tint.toArray(color, k * 3);
        if (t) { uv[k * 2] = t.getX(i); uv[k * 2 + 1] = t.getY(i); }
        if (glow) {
          const power = typeof glow.power === 'function' ? glow.power(v.x, v.y, v.z) : glow.power ?? 1;
          self[k * 3] = shine.r * power; self[k * 3 + 1] = shine.g * power; self[k * 3 + 2] = shine.b * power;
          stay[k * 2 + 1] = glow.stay ?? 0;
        }
        stay[k * 2] = stayAt(v.x, v.y, v.z);
        for (const l of near) {
          if (l.room && !l.room(v.x, v.y, v.z)) continue;
          const dx = l.at[0] - v.x, dy = l.at[1] - v.y, dz = l.at[2] - v.z, far2 = dx * dx + dy * dy + dz * dz, far = Math.sqrt(far2) || 1e-4;
          const reach = l.reach ?? 9;
          if (far > reach) continue;
          let light = lit * (0.12 + 0.88 * Math.max(0, (n.x * dx + n.y * dy + n.z * dz) / far)) * l.power / (far2 + 0.35) * (1 - (far / reach) ** 2) ** 2;
          if (l.aim) light *= Math.max(0, -(dx * l.aim[0] + dy * l.aim[1] + dz * l.aim[2]) / far) ** (l.focus ?? 2);
          if (n.x * dx + n.y * dy + n.z * dz < -0.05 * far) light *= 0.25;
          bake[k * 3] += l.tint.r * light; bake[k * 3 + 1] += l.tint.g * light; bake[k * 3 + 2] += l.tint.b * light;
        }
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) index.push(start + g.index.getX(i));
      else for (let i = 0; i < p.count; i++) index.push(start + i);
      g.dispose();
    }
    const all = new THREE.BufferGeometry();
    for (const [name, array, size] of [['position', position, 3], ['normal', normal, 3], ['color', color, 3], ['bake', bake, 3], ['self', self, 3], ['stay', stay, 2], ['uv', uv, 2]]) {
      all.setAttribute(name, new THREE.BufferAttribute(array, size));
    }
    all.setIndex(index);
    this.#parts = [];
    return new THREE.Mesh(all, material);
  }
}
