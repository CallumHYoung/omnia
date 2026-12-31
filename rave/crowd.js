// The crowd: hundreds of little Omnia people who jump with the kick, throw their hands up at the drop and hold lights up in the
// quiet bits. They step aside to let you through.
import * as THREE from '../lobby/vendor/three.js';
import { TAU, seeded } from './parts.js';

/** How many real people the crowd makes way for. You're the first. */
export const PEOPLE = 9;

export function buildCrowd(scene, shared, clear, count = 620) {
  const pos = [], nor = [], part = [];
  const add = (g, x, y, z, kind) => {
    g = g.toNonIndexed();
    for (let i = 0; i < g.attributes.position.count; i++) { const a = g.attributes.position, n = g.attributes.normal; pos.push(a.getX(i) + x, a.getY(i) + y, a.getZ(i) + z); nor.push(n.getX(i), n.getY(i), n.getZ(i)); part.push(kind); }
  };
  add(new THREE.CapsuleGeometry(0.34, 0.5, 6, 18), 0, 0.74, 0, 0);
  for (const s of [-1, 1]) { add(new THREE.SphereGeometry(0.12, 10, 7), s * 0.43, 0.66, 0.04, s); add(new THREE.SphereGeometry(0.06, 6, 5), s * 0.12, 0.97, 0.31, 2); add(new THREE.SphereGeometry(0.15, 7, 5).scale(1, 0.6, 1.3), s * 0.16, 0.09, 0.03, 3); }
  const g = new THREE.InstancedBufferGeometry(), random = seeded(11), place = [], tint = [], dance = [], c = new THREE.Color();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1));
  const coats = ['#e4572e', '#f3a712', '#7fb069', '#2a9d8f', '#3a86c8', '#7b5ea7', '#e07a9b', '#f2efe6'];
  for (let i = 0, tries = 0; i < count && tries < 9000; tries++) {
    const a = random() * TAU, r = 6.4 + Math.sqrt(random()) * 16.6, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (clear.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr)) continue;
    let near = false;
    for (let k = 0; k < place.length; k += 4) if (Math.hypot(place[k] - x, place[k + 1] - z) < 0.78) { near = true; break; }
    if (near) continue;
    place.push(x, z, Math.atan2(-x, -z) + (random() - 0.5) * 0.9, 0.74 + random() * 0.24);
    c.set(coats[Math.floor(random() * coats.length)]); tint.push(c.r, c.g, c.b);
    dance.push(random(), random(), random(), random()); i++;
  }
  g.setAttribute('place', new THREE.InstancedBufferAttribute(new Float32Array(place), 4)); g.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(tint), 3)); g.setAttribute('dance', new THREE.InstancedBufferAttribute(new Float32Array(dance), 4));
  g.instanceCount = place.length / 4;
  const u = { hands: { value: 0 }, lights: { value: 0 }, people: { value: Array.from({ length: PEOPLE }, () => new THREE.Vector4(99, 99, 0, 0)) }, lens: { value: new THREE.Vector2() }, rim: { value: new THREE.Color('#ffffff') } };
  const material = new THREE.MeshLambertMaterial();
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared, u);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 place, dance; attribute vec3 tint; attribute float part; uniform float beat, energy, hands, lights; uniform vec4 people[${PEOPLE}]; uniform vec2 lens; varying vec3 vTint; varying float vLit;`)
      .replace('#include <beginnormal_vertex>', 'float cy = cos(place.z + sin(beat * .39 + dance.x * 6.) * .3), sy = sin(place.z + sin(beat * .39 + dance.x * 6.) * .3); vec3 objectNormal = vec3(normal.x * cy + normal.z * sy, normal.y, normal.z * cy - normal.x * sy);')
      .replace('#include <begin_vertex>', `
        float carry = 0.; for (int i = 0; i < ${PEOPLE}; i++) carry = max(carry, people[i].w * (1. - smoothstep(.8, 1.9, length(place.xy - people[i].xy)))); // under someone who's crowd surfing
        float b = beat - (dance.x - .5) * .16, jump = pow(abs(sin(3.14159 * b)), .75) * energy * (.12 + .42 * dance.y);
        jump *= 1. - .8 * carry; float up = max(smoothstep(dance.z - .12, dance.z + .12, hands), carry), hold = step(.62, dance.w) * lights;
        vec3 transformed = position; vLit = 0.; vTint = tint;
        if (part < 1.5 && abs(part) > .5) {
          float right = step(0., part), lift = max(up, hold * right);
          transformed.y += lift * (.95 + .16 * sin(6.28318 * b + part)) ; transformed.x -= part * lift * .12; transformed.z += up * .12 * sin(6.28318 * b);
          vTint = mix(tint, vec3(1.), .4); vLit = hold * right;
        }
        if (part > 1.5 && part < 2.5) vTint = vec3(.01);
        if (part > 2.5) { transformed.y -= jump * .3; vTint = tint * .5; }
        transformed.x += transformed.y * .13 * sin(3.14159 * b + dance.y * 2.) * energy; transformed.y += jump;
        transformed *= place.w; transformed = vec3(transformed.x * cy + transformed.z * sy, transformed.y, transformed.z * cy - transformed.x * sy);
        vec2 stand = place.xy;
        for (int i = 0; i < ${PEOPLE}; i++) { vec2 away = stand - people[i].xy; float far = length(away); stand += away / max(far, .01) * max(0., people[i].z - far) * .95; }
        vec2 line = lens - people[0].xy; float along = clamp(dot(stand - people[0].xy, line) / max(dot(line, line), .001), 0., 1.); // and out of your way when you look from further back
        vec2 off = stand - people[0].xy - line * along; float gap = length(off); stand += off / max(gap, .01) * max(0., mix(1.5, .9, along) * step(.5, dot(line, line)) - gap);
        transformed.xz += stand;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint; varying float vLit; uniform vec3 rim; uniform float kick, black;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vTint * .34;')
      .replace('#include <opaque_fragment>', `float edge = 1. - abs(dot(normalize(vNormal), normalize(vViewPosition)));
        outgoingLight += rim * (vTint * .7 + .3) * edge * edge * edge * (.5 + 1.6 * kick) * (1. - black) + vec3(1.6, 1.35, .95) * vLit * 2.;
        #include <opaque_fragment>`);
  };
  const crowd = new THREE.Mesh(g, material);
  crowd.frustumCulled = false; scene.add(crowd);
  return { mesh: crowd, u };
}
