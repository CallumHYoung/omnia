// The room itself: raked seats, curtains, house lights and the big screen.
import * as THREE from '../lobby/vendor/three.js';
import { buildDoor } from '../lobby/island.js';

const mat = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
const lit = (color, extra) => new THREE.MeshBasicMaterial({ color, ...extra });

export const SCREEN = { width: 16, height: 9, x: 0, y: 5.5, z: -13 };
const ROWS = 6, DEPTH = 2, RISE = 0.45, FIRST = -4, SEAT_GAP = 1.15;
const HALF_WIDTH = 10, BACK = 13, TOP = 12.5, STAGE_EDGE = -10.5;
const SEAT_BLOCK = 6.95; // seats fill this far either side of the middle, then come the aisles

/** Height of the floor at a depth in the room. */
export const floorAt = z => Math.min(ROWS, Math.max(0, Math.floor((z - FIRST) / DEPTH))) * RISE;

export function buildTheatre(scene, doorWorlds) {
  scene.background = new THREE.Color('#07090c');

  // ---- light ----
  const house = new THREE.HemisphereLight('#ffe6c4', '#3a2a24', 1);
  const lamps = [-6, 6].map(x => {
    const l = new THREE.PointLight('#ffc98a', 60, 26, 1.7);
    l.position.set(x, 9.5, 3);
    scene.add(l);
    return l;
  });
  const glow = new THREE.PointLight('#9fb6cc', 0, 46, 1.25);
  glow.position.set(0, 5.5, -9.5);
  scene.add(house, glow);

  const box = (w, h, d, x, y, z, material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  };

  // ---- shell ----
  const carpet = mat('#3b2730'), wall = mat('#33241f'), length = BACK + 14;
  box(HALF_WIDTH * 2, 0.2, length, 0, -0.1, BACK - length / 2, carpet);
  for (let r = 1; r <= ROWS; r++) {
    const z0 = FIRST + r * DEPTH, z1 = r === ROWS ? BACK : z0 + DEPTH;
    box(HALF_WIDTH * 2, RISE, z1 - z0, 0, r * RISE - RISE / 2, (z0 + z1) / 2, carpet);
    // a half step in each aisle, with a small light along its edge
    for (const side of [-1, 1]) {
      box(2.2, RISE / 2, 0.5, side * 8.6, (r - 1) * RISE + RISE / 4, z0 - 0.25, carpet);
      box(2.2, 0.03, 0.04, side * 8.6, r * RISE + 0.015, z0 + 0.03, lit('#ffc83d'));
    }
  }
  box(HALF_WIDTH * 2, 0.3, length, 0, TOP, BACK - length / 2, mat('#1b1719'));
  for (const side of [-1, 1]) box(0.3, TOP, length, side * (HALF_WIDTH + 0.15), TOP / 2, BACK - length / 2, wall);
  box(HALF_WIDTH * 2, TOP, 0.3, 0, TOP / 2, BACK + 0.15, wall);
  box(HALF_WIDTH * 2, TOP, 0.3, 0, TOP / 2, -14.1, mat('#0b0c0f'));

  // timber fins along the side walls, with lamps between them
  const matrix = new THREE.Matrix4();
  const fins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, TOP, 0.16), mat('#6b4631'), 2 * 44);
  let n = 0;
  for (const side of [-1, 1]) for (let i = 0; i < 44; i++) fins.setMatrixAt(n++, matrix.makeTranslation(side * (HALF_WIDTH - 0.1), TOP / 2, -9.6 + i * 0.52));
  scene.add(fins);
  const brass = mat('#c79a4b'), bulb = lit('#ffd9a0');
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const z = -5 + i * 5, y = floorAt(z) + 3.3;
      box(0.16, 0.9, 0.5, side * (HALF_WIDTH - 0.28), y, z, brass);
      box(0.14, 0.62, 0.3, side * (HALF_WIDTH - 0.38), y, z, bulb);
    }
  }

  // ---- stage ----
  box(HALF_WIDTH * 2, 0.7, 3.6, 0, 0.35, -12.3, mat('#4a3226'));
  box(HALF_WIDTH * 2, 0.06, 0.08, 0, 0.7, STAGE_EDGE, brass);
  box(HALF_WIDTH * 2, 1.9, 0.5, 0, TOP - 0.95, -11.6, mat('#5d1f24'));
  box(HALF_WIDTH * 2, 0.08, 0.54, 0, TOP - 1.92, -11.6, brass);

  const curtains = [-1, 1].map(side => {
    const cloth = new THREE.PlaneGeometry(1, TOP - 1.9 - 0.7, 90, 1);
    const p = cloth.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) + 0.5) * Math.PI * 2 * 11) * 0.16 + Math.sin(p.getX(i) * 31) * 0.05);
    cloth.translate(-side * 0.5, 0, 0); // hangs from its outer edge
    cloth.computeVertexNormals();
    const m = new THREE.Mesh(cloth, mat('#7a2529', { side: THREE.DoubleSide }));
    m.position.set(side * HALF_WIDTH, 0.7 + (TOP - 2.6) / 2, -11.9);
    m.scale.x = HALF_WIDTH + 0.1;
    scene.add(m);
    return m;
  });

  // ---- screen ----
  const screen = new THREE.Group();
  screen.position.set(SCREEN.x, SCREEN.y, SCREEN.z);
  scene.add(screen);
  const black = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.width + 0.5, SCREEN.height + 0.5), lit('#000000'));
  black.position.z = -0.06;
  const picture = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.width, SCREEN.height), lit('#ffffff', { toneMapped: false }));
  // Cuts a see-through hole in the 3D picture. The real web page player sits behind it.
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.width, SCREEN.height), new THREE.MeshBasicMaterial({ color: 0, opacity: 0, blending: THREE.NoBlending }));
  screen.add(black, picture, hole);

  const canvas = document.createElement('canvas');
  canvas.width = 1280; canvas.height = 720;
  const card = canvas.getContext('2d');
  const cardTexture = new THREE.CanvasTexture(canvas);
  cardTexture.colorSpace = THREE.SRGBColorSpace;
  let videoTexture = null, cardText = '';

  function drawCard({ title = '', lines = [], count = null }) {
    const key = JSON.stringify([title, lines, count]);
    if (key === cardText) return;
    cardText = key;
    card.fillStyle = '#10151b'; card.fillRect(0, 0, 1280, 720);
    card.textAlign = 'center'; card.textBaseline = 'middle';
    if (count !== null) {
      // the old film-leader countdown
      card.strokeStyle = '#39434d'; card.lineWidth = 6;
      card.beginPath(); card.moveTo(0, 330); card.lineTo(1280, 330); card.moveTo(640, 0); card.lineTo(640, 720); card.stroke();
      card.strokeStyle = '#f1ece0';
      for (const r of [205, 230]) { card.beginPath(); card.arc(640, 330, r, 0, 7); card.stroke(); }
      card.fillStyle = '#f1ece0'; card.font = '900 260px Overpass, sans-serif';
      card.fillText(count, 640, 352);
    }
    card.fillStyle = '#ffffff';
    let size = 62;
    do { card.font = `900 ${size}px Overpass, sans-serif`; size -= 3; } while (card.measureText(title).width > 1160 && size > 30);
    const top = count !== null ? 640 : 330 - lines.length * 24;
    card.fillText(title, 640, top, 1180);
    card.fillStyle = '#b9c4ce'; card.font = '500 34px Overpass, sans-serif';
    lines.forEach((line, i) => card.fillText(line, 640, top + 74 + i * 48, 1180));
    cardTexture.needsUpdate = true;
  }

  const tiny = Object.assign(document.createElement('canvas'), { width: 8, height: 4 }).getContext('2d', { willReadFrequently: true });
  const light = { color: new THREE.Color('#9fb6cc'), power: 0, next: 0 };

  /** view: { video } to show a readable film, { hole: true } for a web player behind, or { card } for words. */
  function show(view) {
    const { video } = view;
    if (videoTexture?.image !== video) {
      videoTexture?.dispose();
      videoTexture = null;
      if (video) { videoTexture = new THREE.VideoTexture(video); videoTexture.colorSpace = THREE.SRGBColorSpace; }
    }
    hole.visible = Boolean(view.hole);
    picture.visible = !view.hole;
    if (view.card) drawCard(view.card);
    const map = videoTexture || cardTexture;
    if (picture.material.map !== map) { picture.material.map = map; picture.material.needsUpdate = true; }
    const aspect = video ? video.videoWidth / video.videoHeight : 16 / 9;
    const wide = aspect > 16 / 9;
    picture.scale.set(wide ? 1 : aspect / (16 / 9), wide ? (16 / 9) / aspect : 1, 1);
  }

  // ---- seats ----
  const seats = [];
  for (let r = 0; r < ROWS; r++) {
    const count = r % 2 ? 11 : 12;
    for (let i = 0; i < count; i++) seats.push({ id: seats.length, row: r, x: (i - (count - 1) / 2) * SEAT_GAP, y: r * RISE, z: FIRST + r * DEPTH + 1.2 });
  }
  const velvet = mat('#ffffff'), dark = mat('#1c1a1d');
  const parts = [
    [new THREE.BoxGeometry(0.86, 0.2, 0.74), velvet, 0, 0.42, -0.02, 0],
    [new THREE.BoxGeometry(0.86, 0.86, 0.17), velvet, 0, 0.86, 0.4, 0.13],
    [new THREE.BoxGeometry(0.13, 0.5, 0.74), dark, -0.5, 0.42, 0, 0],
    [new THREE.BoxGeometry(0.13, 0.5, 0.74), dark, 0.5, 0.42, 0, 0],
  ].map(([geometry, material, x, y, z, tilt]) => {
    const mesh = new THREE.InstancedMesh(geometry.rotateX(tilt).translate(x, y, z), material, seats.length);
    seats.forEach((s, i) => mesh.setMatrixAt(i, matrix.makeTranslation(s.x, s.y, s.z)));
    scene.add(mesh);
    return mesh;
  });
  const cloth = new THREE.Color('#1f6a66'), hover = new THREE.Color('#ffc83d');
  const soft = parts.filter(p => p.material === velvet);
  for (const p of soft) { seats.forEach((_, i) => p.setColorAt(i, cloth)); p.computeBoundingSphere(); }
  let lifted = null;
  function lift(id) {
    if (id === lifted) return;
    for (const p of soft) {
      if (lifted !== null) p.setColorAt(lifted, cloth);
      if (id !== null) p.setColorAt(id, hover);
      p.instanceColor.needsUpdate = true;
    }
    lifted = id;
  }

  // ---- ways out, at the back ----
  const doors = doorWorlds.map((world, i) => {
    const x = (i - (doorWorlds.length - 1) / 2) * 6.5;
    const holder = new THREE.Group();
    holder.position.y = ROWS * RISE;
    scene.add(holder);
    const door = buildDoor(holder, { x, z: BACK - 0.45, facing: Math.PI }, world);
    return { ...door, x };
  });

  return {
    seats, doors, seatMeshes: soft, show, lift, picture, hole,
    /** Keeps a walker inside the room and out of the seats. */
    keepIn(from, to) {
      to.x = Math.min(HALF_WIDTH - 0.8, Math.max(0.8 - HALF_WIDTH, to.x));
      to.z = Math.min(BACK - 0.2, Math.max(STAGE_EDGE + 0.5, to.z));
      const inSeats = p => {
        const deep = (p.z - FIRST) / DEPTH;
        return deep >= 0 && deep < ROWS && Math.abs(p.x) < SEAT_BLOCK && deep % 1 > 0.36;
      };
      if (inSeats(to) && !inSeats(from)) {
        if (!inSeats({ x: from.x, z: to.z })) to.x = from.x;
        else to.z = from.z;
      }
      // Risers are too tall to climb between rows, so the steps are in the aisles.
      if (Math.abs(to.x) < SEAT_BLOCK && Math.abs(floorAt(to.z) - floorAt(from.z)) > 0.1) to.z = from.z;
    },
    /** mood: 'empty', 'paused' or 'playing' */
    update(dt, time, mood, video) {
      const ease = 1 - Math.exp(-dt * 1.6);
      const level = mood === 'playing' ? 0.1 : mood === 'paused' ? 0.55 : 1;
      const l = house.intensity / 0.95 + (level - house.intensity / 0.95) * ease;
      house.intensity = l * 0.95;
      for (const lamp of lamps) lamp.intensity = l * 60;
      bulb.color.set('#ffd9a0').multiplyScalar(0.3 + l * 0.7);
      const open = mood === 'empty' ? HALF_WIDTH + 0.1 : 1.75;
      for (const c of curtains) c.scale.x += (open - c.scale.x) * (1 - Math.exp(-dt * 2.2));

      if (time > light.next) {
        light.next = time + 0.15;
        light.power = mood === 'empty' ? 0 : mood === 'playing' ? 46 : 26;
        light.color.set('#9fb6cc');
        if (video && mood !== 'empty') {
          try {
            tiny.drawImage(video, 0, 0, 8, 4);
            const d = tiny.getImageData(0, 0, 8, 4).data;
            let r = 0, g = 0, b = 0;
            for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
            light.color.setRGB(r / 8160, g / 8160, b / 8160, THREE.SRGBColorSpace);
            light.power *= 2.4;
          } catch { /* not readable, keep the plain glow */ }
        }
      }
      glow.color.lerp(light.color, 1 - Math.exp(-dt * 9));
      glow.intensity += (light.power - glow.intensity) * (1 - Math.exp(-dt * 4));
      for (const d of doors) d.uniforms.time.value = time;
    },
  };
}

// ---------- the real web page player, lined up with the 3D screen ----------

const flip = (e, rows) => 'matrix3d(' + e.map((v, i) => (rows(i) ? -v : v)).map(v => (Math.abs(v) < 1e-10 ? 0 : v)).join(',') + ')';

/** Places `stage` (1280 by 720 pixels) exactly where the 3D screen appears through `camera`. */
export function alignStage(layer, stage, camera, width, height, shift = 0) {
  const reach = camera.projectionMatrix.elements[5] * (height / 2);
  const x = width / 2 - shift;
  layer.style.perspective = reach + 'px';
  layer.style.perspectiveOrigin = `${x}px 50%`;
  const view = flip([...camera.matrixWorldInverse.elements], i => i % 4 === 1);
  const s = SCREEN.width / 1280;
  stage.style.transform = `translate(${x}px, ${height / 2}px) translateZ(${reach}px) ${view} translate3d(${SCREEN.x}px, ${SCREEN.y}px, ${SCREEN.z}px) scale3d(${s}, ${-s}, ${s}) translate(-50%, -50%)`;
}
