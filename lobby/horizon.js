// Everything past the shore: sky, sun, sea, clouds, far islands, boats and gulls.
import * as THREE from './vendor/three.js';
import { Bake, WOOD, seeded, solid } from './shapes.js';

const HAZE = '#f2d9b4';
const SUN = new THREE.Vector3(-0.74, 0.17, -0.65).normalize(); // where it hangs in the sky

/** `edge` describes the shoreline: { glsl } is the same formula the ground uses. */
export function buildHorizon(scene, { radius, edge, reach }) {
  const random = seeded(23);

  // ---- light ----
  scene.fog = new THREE.Fog(HAZE, 55, 210);
  scene.add(new THREE.HemisphereLight('#d3e6f2', '#a58a5c', 1.75));
  const sun = new THREE.DirectionalLight('#ffcf94', 3.1);
  sun.position.set(-46, 31, 5); // a little round from the sun in the sky, so the first doors catch it on their faces
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 56 + reach * 1.6 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  scene.add(sun);

  const time = { value: 0 }, sunward = { value: SUN };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(230, 40, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { time, sunward },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float time; uniform vec3 sunward; varying vec3 d;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec3 v = normalize(d);
        float h = clamp(v.y, 0., 1.), s = max(dot(v, sunward), 0.);
        vec3 c = mix(vec3(.96, .84, .68), vec3(.93, .80, .70), smoothstep(0., .1, h));
        c = mix(c, vec3(.62, .77, .80), smoothstep(.07, .3, h));
        c = mix(c, vec3(.24, .49, .67), smoothstep(.24, .95, h));
        c = mix(c, vec3(1., .74, .45), pow(s, 7.) * .55 * (1. - smoothstep(.1, .6, h)));
        // high thin cloud, combed by the wind
        vec2 p = v.xz / (h + .22);
        float w = noise(p * vec2(1.6, 5.) + time * .004) * .6 + noise(p * vec2(4., 13.) - time * .006) * .4;
        float veil = smoothstep(.52, .86, w) * smoothstep(.06, .25, h) * (1. - smoothstep(.55, .95, h));
        c = mix(c, vec3(1., .92, .82) + vec3(.0, -.06, -.14) * s, veil * .55);
        c += vec3(1., .82, .52) * (pow(s, 60.) * .28 + pow(s, 9.) * .08);
        c = mix(c, vec3(1., .97, .85), smoothstep(.9989, .9992, s));
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
  sky.renderOrder = -2;
  scene.add(sky);

  // ---- sea ----
  const sea = new THREE.Mesh(new THREE.CircleGeometry(226, 72).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { time, sunward },
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float time; uniform vec3 sunward; varying vec3 p;
      ${edge.glsl}
      float wavy(vec2 q){ return sin(q.x * .55 + time * .7 + sin(q.y * .31) * 2.) * sin(q.y * .48 - time * .5 + sin(q.x * .23) * 2.); }
      void main(){
        float r = length(p.xz), a = atan(p.x, -p.z), away = r - waterAt(a);
        vec3 look = p + vec3(0., -1.7, 0.) - cameraPosition;
        float range = length(look); look /= range;
        float wave = wavy(p.xz), fine = wavy(p.zx * 2.3 + 9.);
        vec3 c = mix(vec3(.17, .57, .60), vec3(.10, .39, .50), smoothstep(0., 45., away));
        c = mix(c, vec3(.45, .80, .74), (1. - smoothstep(-1., 10. + wave * 2., away)) * .8);
        float calm = 1. - smoothstep(50., 130., range);
        c += step(.72, wave) * .07 * calm - step(.8, -wave) * .03 * calm;
        // the sky lying on the water, more of it at a low angle
        c = mix(c, vec3(.93, .80, .66), pow(1. - clamp(-look.y, 0., 1.), 5.) * .55);
        // the sun's path
        float path = pow(max(dot(normalize(look.xz), normalize(sunward.xz)), 0.), 26.);
        float spark = smoothstep(.35, .8, wave * .5 + fine * .6 + path * .35);
        c += vec3(1., .80, .48) * path * (.16 + spark * .75) * smoothstep(8., 40., range);
        // foam: one line at the shore and a second washing in
        float jag = sin(a * 23. + time * .6) * .2 + sin(a * 9. - time * .8) * .3;
        float line = .75 + jag + sin(time * .9) * .25;
        c = mix(c, vec3(.97, .98, .93), (1. - smoothstep(line, line + .2, away)) * smoothstep(line - 1.1, line - .5, away) * .9);
        float roll = fract(time * .07 + sin(a * 3.) * .1), at = 6.5 * (1. - roll) + 1. + jag * 1.6;
        c = mix(c, vec3(.94, .98, .93), smoothstep(.34, .1, abs(away - at)) * smoothstep(0., .35, roll) * .5);
        c = mix(c, vec3(.96, .84, .68), smoothstep(50., 185., r));
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
  sea.position.y = -1.7;
  scene.add(sea);

  // ---- islands in the distance, and rocks closer in ----
  const land = new Bake(), lights = new Bake();
  const hill = (angle, away, wide, tall, green) => {
    const x = Math.sin(angle) * away, z = -Math.cos(angle) * away;
    for (let i = 0; i < 4; i++) {
      const w = wide * (1 - i * 0.18), h = tall * (0.3 + random() * 0.45);
      const slope = [[1, 0], [0.86, 0.24], [0.62, 0.6], [0.34, 0.86], [0, 1]].map(([px, py]) => new THREE.Vector2(px * w * 0.62, (py - 0.5) * h));
      land.add(new THREE.LatheGeometry(slope, 9), green, x + Math.cos(angle) * (i - 1.5) * wide * 0.36, h / 2 - 2, z + Math.sin(angle) * (i - 1.5) * wide * 0.36, {
        turn: random() * 3,
        paint: (c, px, y, pz, n) => { if (n.y < 0.72 && random() < 0.35) c.set('#a89478'); if (y < -0.6) c.set('#dcc79c'); c.multiplyScalar(0.92 + random() * 0.16); },
      });
    }
    return { x, z };
  };
  for (const [angle, away, wide, tall] of [[-0.42, 128, 34, 22], [0.28, 150, 46, 30], [0.95, 112, 22, 12], [1.75, 140, 40, 25], [2.6, 120, 26, 15], [-1.5, 146, 36, 20], [-2.3, 118, 24, 17]]) {
    hill(angle, away, wide, tall, random() < 0.5 ? '#6f9a5c' : '#5c8a62');
  }
  // a lighthouse on the nearest one
  const light = hill(0.62, 84, 12, 5, '#7fa45c');
  for (let i = 0; i < 6; i++) land.add(new THREE.CylinderGeometry(1.15 - i * 0.12, 1.25 - i * 0.12, 1.9, 9), i % 2 ? '#d8573c' : '#fbf3e2', light.x, 2.4 + i * 1.9, light.z);
  land.add(new THREE.ConeGeometry(1, 1.2, 9), '#22303f', light.x, 15.1, light.z).add(new THREE.CylinderGeometry(0.95, 0.95, 0.25, 9), '#22303f', light.x, 12.9, light.z);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff0b8', fog: false }));
  beacon.position.set(light.x, 13.75, light.z);
  scene.add(beacon);

  // sea stacks just off the shore, one pair joined by a natural arch
  const stack = (x, z, wide, tall) => {
    for (let i = 0; i < 4; i++) {
      const w = wide * (1 - i * 0.14) * (0.9 + random() * 0.2);
      land.add(new THREE.CylinderGeometry(w * 0.86, w, tall / 4 + 0.05, 7), i % 2 ? '#a99078' : '#99816d', x + random() * 0.3, -2.2 + (i + 0.5) * tall / 4, z + random() * 0.3, { turn: random() * 3 });
    }
    land.add(new THREE.CylinderGeometry(wide * 0.5, wide * 0.62, 0.35, 7), '#8bab58', x, tall - 2.1, z);
  };
  for (const [angle, away, wide, tall] of [[-0.62, 15, 1.7, 6.5], [-0.5, 19, 1.1, 3.6], [1.25, 14, 1.4, 4.6], [1.38, 18, 2.2, 8], [-1.95, 16, 1.8, 5.4], [2.35, 20, 1.5, 4.4]]) {
    const r = radius + away;
    stack(Math.sin(angle) * r, -Math.cos(angle) * r, wide, tall);
  }
  const span = [-0.18, -0.31].map(angle => [Math.sin(angle) * (radius + 30), -Math.cos(angle) * (radius + 30)]);
  for (const [x, z] of span) stack(x, z, 2.3, 7);
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    land.box(i % 2 ? '#a99078' : '#99816d', 1.9, 1.7, 2.3, span[0][0] + (span[1][0] - span[0][0]) * t, 4.7 + Math.sin(t * Math.PI) * 1.4, span[0][1] + (span[1][1] - span[0][1]) * t, { turn: random(), roll: random() * 0.2 });
  }
  scene.add(land.mesh(solid, false));

  // ---- boats ----
  const boats = [[64, 0.011, 0.2, '#fff4df', 1], [92, -0.007, 2.4, '#e98a5b', 1.5], [76, 0.009, -1.9, '#f6cf6a', 1.1]].map(([away, speed, start, sail, scale]) => {
    const b = new Bake(), hull = new THREE.Shape();
    hull.moveTo(-1.9, 0.5); hull.lineTo(2.3, 0.6); hull.lineTo(1.6, -0.3); hull.lineTo(-1.6, -0.3); hull.lineTo(-1.9, 0.5);
    b.add(new THREE.ExtrudeGeometry(hull, { depth: 1, bevelEnabled: false }), '#fbf3e2', 0, 0, -0.5).box(WOOD, 0.1, 4.6, 0.1, 0.1, 2.7, 0);
    const cloth = (points, color) => { const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))); b.add(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }), color); };
    cloth([[0, 0.9], [0, 4.9], [-1.9, 1]], sail); cloth([[0.25, 0.9], [2, 0.9], [0.25, 4.2]], '#fff8ea');
    const mesh = b.mesh(solid, false);
    mesh.scale.setScalar(scale);
    scene.add(mesh);
    return { mesh, away: away + radius * 0.4, speed, start };
  });

  // ---- clouds, lit from below by the low sun ----
  const puffs = new Bake();
  for (let i = 0; i < 13; i++) {
    const angle = random() * Math.PI * 2, r = 125 + random() * 60, y = 26 + random() * 34, size = 0.7 + random() * 0.8;
    puffs.from(Math.cos(angle) * r, y, Math.sin(angle) * r, -angle + Math.PI / 2, size);
    const parts = 4 + Math.floor(random() * 3);
    for (let j = 0; j < parts; j++) {
      const mid = 1 - Math.abs(j / (parts - 1) - 0.5) * 1.3;
      puffs.add(new THREE.IcosahedronGeometry(3 + mid * 3.2, 1), '#fff6e6', (j - parts / 2) * 4.4, mid * 1.4, random() * 3, {
        scale: [1.15, 0.5, 1], turn: random() * 3,
        paint: (c, x, py, z, n) => c.lerp(new THREE.Color(n.y < -0.1 ? '#e9b48f' : '#f7d9bb'), Math.min(1, Math.max(0, 0.45 - n.y * 0.7))),
      });
    }
  }
  const clouds = new THREE.Mesh(puffs.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  scene.add(clouds);

  // ---- gulls: a wing each side, flapped in the shader ----
  const GULLS = 9, wings = [], who = [];
  for (let i = 0; i < GULLS; i++) for (const side of [-1, 1]) {
    wings.push(0, 0, 0.22, side * 0.55, 0, 0.02, 0, 0, -0.22, side * 0.55, 0, 0.02, side * 1.15, 0, -0.2, side * 0.45, 0, -0.16);
    for (let k = 0; k < 6; k++) who.push(i);
  }
  const flock = new THREE.BufferGeometry();
  flock.setAttribute('position', new THREE.Float32BufferAttribute(wings, 3));
  flock.setAttribute('who', new THREE.Float32BufferAttribute(who, 1));
  const gulls = new THREE.Mesh(flock, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { time },
    vertexShader: `attribute float who; uniform float time; varying float tip;
      void main(){
        float a = time * (.09 + mod(who, 3.) * .02) + who * 2.1, r = ${(radius * 0.7).toFixed(1)} + who * 2.6;
        float beat = sin(time * 7. + who * 1.7) * smoothstep(-.2, .5, sin(time * .5 + who));
        vec3 q = position; tip = abs(q.x);
        q.y += tip * (.16 + beat * .42);
        float s = sin(a), c = cos(a);
        vec3 at = vec3(s * r, 13. + who * 1.1 + sin(time * .3 + who) * 1.5, c * r);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at + vec3(q.z * c + q.x * s, q.y - q.x * .25, -q.z * s + q.x * c), 1.);
      }`,
    fragmentShader: 'varying float tip; void main(){ gl_FragColor = vec4(mix(vec3(1., .97, .9), vec3(.36, .38, .42), smoothstep(.85, 1.05, tip)), 1.); }',
  }));
  gulls.frustumCulled = false;
  scene.add(gulls);

  return {
    update(now) {
      time.value = now;
      clouds.rotation.y = now * 0.003;
      beacon.scale.setScalar(1 + Math.pow(Math.max(0, Math.sin(now * 1.1)), 12) * 2.2);
      for (const b of boats) {
        const a = b.start + now * b.speed;
        b.mesh.position.set(Math.sin(a) * b.away, -1.6 + Math.sin(now + b.start) * 0.12, -Math.cos(a) * b.away);
        b.mesh.rotation.set(Math.sin(now * 0.8 + b.start) * 0.05, -a + (b.speed > 0 ? 0 : Math.PI), Math.sin(now * 0.6) * 0.04);
      }
    },
  };
}
