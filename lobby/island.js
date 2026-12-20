// The island: sky, sea, ground, doors, fire and trees. Everything is built from code, no model files.
import * as THREE from './vendor/three.js';

const INK = '#16202b', STONE = '#e8ddc6', STONE_DARK = '#c9bb9d', WOOD = '#8a6142', GRASS = '#86ad5c', ROCK = '#a58f78';

const mat = (color, extra) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });

// Same "random" layout for everyone, so "meet me by the big tree" works.
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Where each door stands. The island grows so there are always a few free doors. */
export function layout(worldCount) {
  const slots = Math.max(9, worldCount + 2);
  const ring = Math.max(15, (slots * 6.6) / (Math.PI * 2));
  const doors = [];
  for (let i = 0; i < slots; i++) {
    // First door straight ahead, the next ones to its right and left, and so on round.
    const step = Math.ceil(i / 2) * (i % 2 ? 1 : -1);
    const angle = (step / slots) * Math.PI * 2;
    doors.push({ x: Math.sin(angle) * ring, z: -Math.cos(angle) * ring, facing: -angle });
  }
  return { doors, ring, radius: ring + 6.5 };
}

export function buildIsland(scene, { doors, ring, radius }) {
  const random = seeded(7);
  const solids = []; // circles you can't walk through: { x, z, r }

  // ---- light and sky ----
  scene.fog = new THREE.Fog('#cfe3d8', 60, 190);
  scene.add(new THREE.HemisphereLight('#dff1f5', '#8f9a63', 1.9));
  const sun = new THREE.DirectionalLight('#ffe2b0', 2.6);
  sun.position.set(-26, 34, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const reach = radius + 6;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 110 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);

  scene.add(new THREE.Mesh(
    new THREE.SphereGeometry(220, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 d;
        void main(){
          float h = clamp(d.y, 0., 1.);
          vec3 c = mix(vec3(.985,.88,.66), vec3(.62,.83,.84), smoothstep(0., .22, h));
          c = mix(c, vec3(.28,.58,.72), smoothstep(.18, .9, h));
          float s = max(dot(normalize(d), normalize(vec3(-26., 20., -40.))), 0.);
          c += vec3(1.,.85,.55) * (pow(s, 300.) * .9 + pow(s, 12.) * .16);
          gl_FragColor = vec4(c, 1.);
        }`,
    })));

  // ---- sea ----
  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(215, 64).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, shore: { value: radius } },
      vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float time, shore; varying vec3 p;
        void main(){
          float r = length(p.xz), a = atan(p.z, p.x);
          float wave = sin(p.x * .55 + time * .7 + sin(p.z * .31) * 2.) * sin(p.z * .48 - time * .5 + sin(p.x * .23) * 2.);
          vec3 c = mix(vec3(.20,.60,.62), vec3(.13,.45,.55), smoothstep(shore, shore + 45., r));
          c = mix(c, vec3(.42,.77,.74), (1. - smoothstep(shore - 1., shore + 9. + wave * 2., r)) * .75);
          c += step(.72, wave) * .07 * (1. - smoothstep(60., 120., r));
          float edge = shore + .9 + sin(a * 23. + time * .6) * .22 + sin(a * 9. - time * .8) * .35 + sin(time * .9) * .25;
          c = mix(c, vec3(.96,.98,.93), (1. - smoothstep(edge, edge + .18, r)) * .9);
          c = mix(c, vec3(.93,.87,.70), smoothstep(90., 200., r));
          gl_FragColor = vec4(c, 1.);
        }`,
    }));
  sea.position.y = -1.7;
  scene.add(sea);

  // ---- ground ----
  const cliff = new THREE.CylinderGeometry(radius, radius + 0.4, 4, 72, 3);
  const pos = cliff.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (y > 1.9 || Math.hypot(x, z) < radius - 1) continue;
    const a = Math.atan2(z, x);
    const k = 1 + Math.sin(a * 17 + y * 2) * 0.012 + Math.sin(a * 41 + y) * 0.012;
    pos.setX(i, x * k); pos.setZ(i, z * k);
  }
  cliff.computeVertexNormals();
  const ground = new THREE.Mesh(cliff, [mat(ROCK), mat(GRASS), mat(ROCK)]);
  ground.position.y = -2;
  ground.receiveShadow = true;
  scene.add(ground);

  const disc = (r, y, color) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.12, 48), mat(color));
    m.position.y = y; m.receiveShadow = true;
    scene.add(m);
  };
  disc(6.6, -0.02, STONE_DARK);
  disc(6.2, 0, STONE);

  // stepping stones from the middle to each door
  const slabs = [];
  for (const d of doors) {
    for (let t = 7.6; t < ring - 1.2; t += 1.25) {
      const side = (random() - 0.5) * 0.5;
      slabs.push([
        (d.x / ring) * t + Math.cos(d.facing) * side,
        (d.z / ring) * t - Math.sin(d.facing) * side,
        d.facing + (random() - 0.5) * 0.35, 0.85 + random() * 0.3,
      ]);
    }
  }
  const stones = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, 0.14, 0.9), mat(STONE), slabs.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s3 = new THREE.Vector3();
  slabs.forEach(([x, z, turn, size], i) =>
    stones.setMatrixAt(i, m4.compose(v.set(x, 0, z), q.setFromAxisAngle(up, turn), s3.set(size, 1, size))));
  stones.receiveShadow = true;
  scene.add(stones);

  // ---- trees, between and behind the doors ----
  const greens = ['#4f8a5b', '#6a9c4e', '#3f7a62', '#d99a3d'];
  const tree = (x, z, size) => {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.4, 6), mat(WOOD));
    trunk.position.y = 0.7;
    g.add(trunk);
    const leaf = mat(greens[Math.floor(random() * greens.length)]);
    const blobs = 2 + Math.floor(random() * 2);
    for (let i = 0; i < blobs; i++) {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95 - i * 0.2, 1), leaf);
      b.position.set((random() - 0.5) * 0.5, 1.7 + i * 0.75, (random() - 0.5) * 0.5);
      g.add(b);
    }
    g.traverse(o => { o.castShadow = true; });
    g.position.set(x, 0, z); g.scale.setScalar(size); g.rotation.y = random() * 6;
    scene.add(g);
    solids.push({ x, z, r: 0.35 * size });
  };
  doors.forEach((d, i) => {
    const a = Math.atan2(d.x, -d.z) + Math.PI / doors.length;
    const r = ring + 0.5 + random() * 3;
    tree(Math.sin(a) * r, -Math.cos(a) * r, 1 + random() * 0.7);
    if (i % 3 === 0) tree(Math.sin(a + 0.09) * (r + 2), -Math.cos(a + 0.09) * (r + 2), 0.8 + random() * 0.4);
  });

  const tufts = new THREE.InstancedMesh(new THREE.ConeGeometry(0.1, 0.36, 4), mat('#6d9749'), 260);
  for (let i = 0; i < tufts.count; i++) {
    const a = random() * Math.PI * 2, r = 7.2 + random() * (radius - 8);
    tufts.setMatrixAt(i, m4.compose(v.set(Math.cos(a) * r, 0.16, Math.sin(a) * r), q.setFromAxisAngle(up, random() * 3), s3.setScalar(0.6 + random() * 0.9)));
  }
  scene.add(tufts);

  // ---- fire and log seats ----
  const fire = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22), mat('#8f8a80'));
    rock.position.set(Math.cos(a) * 0.85, 0.15, Math.sin(a) * 0.85);
    rock.rotation.set(i, i * 2, 0); rock.castShadow = true;
    fire.add(rock);
  }
  const flames = ['#f0692f', '#f9a02c', '#ffdb6b'].map((color, i) => {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.5 - i * 0.12, 1.1 + i * 0.12 - i * i * 0.2, 7), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75 }));
    f.position.y = 0.66 - i * 0.1;
    f.renderOrder = 3 - i;
    fire.add(f);
    return f;
  });
  const glow = new THREE.PointLight('#ff9a3d', 14, 11, 1.8);
  glow.position.y = 1.3;
  fire.add(glow);
  scene.add(fire);
  solids.push({ x: 0, z: 0, r: 1.05 });

  const seats = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 5;
    const x = Math.sin(a) * 3.3, z = Math.cos(a) * 3.3;
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 2, 9).rotateZ(Math.PI / 2), mat(WOOD));
    log.position.set(x, 0.3, z); log.rotation.y = a;
    log.castShadow = log.receiveShadow = true;
    scene.add(log);
    for (const side of [-0.5, 0.5]) {
      const seat = { x: x + Math.cos(a) * side, z: z - Math.sin(a) * side };
      seats.push({ ...seat, turn: a + Math.PI, height: 0.5 });
      solids.push({ ...seat, r: 0.4 });
    }
  }

  // ---- clouds ----
  const clouds = new THREE.Group();
  const puff = new THREE.MeshBasicMaterial({ color: '#fdf6e6', fog: false });
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Group();
    for (let j = 0; j < 4; j++) {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(3 + random() * 3, 1), puff);
      b.position.set(j * 4.5 - 7, random() * 1.5, random() * 3); b.scale.y = 0.45;
      c.add(b);
    }
    const a = random() * Math.PI * 2, r = 110 + random() * 60;
    c.position.set(Math.cos(a) * r, 30 + random() * 28, Math.sin(a) * r);
    c.lookAt(0, c.position.y, 0);
    clouds.add(c);
  }
  scene.add(clouds);

  return {
    solids, seats,
    update(time) {
      sea.material.uniforms.time.value = time;
      clouds.rotation.y = time * 0.004;
      flames.forEach((f, i) => {
        f.scale.set(1 + Math.sin(time * 9 + i * 2) * 0.08, 1 + Math.sin(time * 11 + i * 1.7) * 0.16, 1);
        f.rotation.y = time * (1 + i);
      });
      glow.intensity = 14 + Math.sin(time * 13) * 1.6 + Math.sin(time * 7.3) * 1.6;
    },
  };
}

// ---------- doors ----------

export const DOOR_WIDTH = 2.8;
const HALF = DOOR_WIDTH / 2, SPRING = 2.2, FRAME = 0.55;

function archShape(half, spring, Type = THREE.Shape) {
  const s = new Type();
  s.moveTo(-half, 0); s.lineTo(half, 0); s.lineTo(half, spring);
  s.absarc(0, spring, half, 0, Math.PI, false);
  s.lineTo(-half, 0);
  return s;
}

function frameGeometry() {
  const outer = archShape(HALF + FRAME, SPRING);
  outer.holes.push(archShape(HALF, SPRING, THREE.Path));
  return new THREE.ExtrudeGeometry(outer, {
    depth: 0.8, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1, curveSegments: 14,
  }).translate(0, 0, -0.4);
}

const loader = new THREE.TextureLoader();
loader.setCrossOrigin('anonymous');

/** A door to a world, or a free door when world is null. Its front faces +z before turning. */
export function buildDoor(scene, place, world) {
  const group = new THREE.Group();
  group.position.set(place.x, 0, place.z);
  group.rotation.y = place.facing;
  scene.add(group);

  const step = new THREE.Mesh(new THREE.BoxGeometry(5, 0.16, 2.6), mat(STONE_DARK));
  step.receiveShadow = true;
  group.add(step);

  const uniforms = {
    time: { value: 0 }, near: { value: 0 }, hasImage: { value: 0 }, image: { value: null }, aspect: { value: 1 },
    color: { value: new THREE.Color(world?.color || '#ffffff') },
  };

  if (world) {
    const frame = new THREE.Mesh(frameGeometry(), mat(STONE));
    frame.castShadow = frame.receiveShadow = true;
    group.add(frame);

    const inside = new THREE.Mesh(new THREE.ShapeGeometry(archShape(HALF, SPRING), 20), new THREE.ShaderMaterial({
      uniforms, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float time, near, hasImage, aspect; uniform vec3 color; uniform sampler2D image; varying vec2 p;
        void main(){
          vec2 c = p - vec2(0., 1.8);
          float r = length(c * vec2(1.25, 1.)), a = atan(c.y, c.x);
          float ripple = sin(r * 9. - time * 2.4 + sin(a * 3. + time * .6) * .8);
          float rings = smoothstep(-.1, .1, ripple);
          vec3 plain = mix(color * .62, color * 1.02, rings * .55 + .45 * (1. - r / 2.4));
          vec2 size = aspect > .78 ? vec2(3.6 * aspect, 3.6) : vec2(2.8, 2.8 / aspect);
          vec2 uv = c / size + .5 + normalize(c + .001) * ripple * .006 * (1. + near * 2.);
          vec3 pic = texture2D(image, clamp(uv, 0., 1.)).rgb;
          vec3 col = mix(plain, mix(pic, color, .10 + .12 * rings), hasImage);
          float side = min(1.4 - abs(p.x), p.y);
          float top = p.y > 2.2 ? 1.4 - length(p - vec2(0., 2.2)) : 9.;
          float rim = 1. - smoothstep(0., .38 + near * .25, min(side, top));
          col = mix(col, mix(color, vec3(1.), .55), rim * (.65 + near * .35));
          gl_FragColor = vec4(col, 1.);
          #include <colorspace_fragment>
        }`,
    }));
    group.add(inside);
    if (world.image) {
      loader.load(world.image, t => {
        t.colorSpace = THREE.SRGBColorSpace;
        uniforms.image.value = t;
        uniforms.aspect.value = t.image.width / t.image.height;
        uniforms.hasImage.value = 1;
      }, undefined, () => {}); // blocked or missing: keep the plain colour
    }
  } else {
    // A free door is just a timber frame, waiting for someone.
    const wood = mat('#b98b5e');
    const beam = (w, h, x, y, turn = 0) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.3), wood);
      b.position.set(x, y, 0); b.rotation.z = turn; b.castShadow = true;
      group.add(b);
    };
    beam(0.3, 3.5, -HALF - 0.1, 1.75); beam(0.3, 3.5, HALF + 0.1, 1.75); beam(3.7, 0.3, 0, 3.4);
  }

  const sign = buildSign(world);
  sign.mesh.position.set(0, world ? 4.85 : 2.75, world ? 0.15 : 0);
  group.add(sign.mesh);

  // two posts you bump into
  const solids = [-1, 1].map(side => ({
    x: place.x + Math.cos(place.facing) * side * (HALF + 0.28),
    z: place.z - Math.sin(place.facing) * side * (HALF + 0.28),
    r: 0.42,
  }));

  return { world, place, uniforms, solids, setCount: sign.setCount, redraw: sign.redraw };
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

  const width = world ? 4.8 : 3;
  const face = new THREE.MeshBasicMaterial({ map: texture });
  const edge = mat(INK);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, (width * H) / W, 0.14), [edge, edge, edge, edge, face, edge]);
  mesh.castShadow = true;
  return { mesh, redraw, setCount(n) { if (n !== count) { count = n; redraw(); } } };
}
