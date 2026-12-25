// The room at work: house lights, the curtain, the big screen and the light it throws, the seats and the ways out.
// The building itself is in room.js, and everything drawn flat is in print.js.
import * as THREE from '../lobby/vendor/three.js';
import { buildDoor } from '../lobby/island.js';
import { lights } from './batch.js';
import { buildRoom, seatShapes, floorAt, ROWS, DEPTH, RISE, FIRST, SEAT_GAP, HALF_WIDTH, BACK, STAGE_EDGE, FOYER } from './room.js';
import { carpetTexture, printSheet, letterBoard, screenCard, lettering } from './print.js';

export { floorAt };
export const SCREEN = { width: 16, height: 9, x: 0, y: 5.5, z: -13 };
const SEAT_BLOCK = 6.95; // seats fill this far either side of the middle, then come the aisles
const DRAWN = HALF_WIDTH + 0.12, PARTED = 1.68; // how wide each curtain hangs, closed and open

const lit = (color, extra) => new THREE.MeshBasicMaterial({ color, ...extra });
const follow = (now, want, rate, dt) => now + (want - now) * (1 - Math.exp(-dt * rate));

export function buildTheatre(scene, doorWorlds) {
  scene.background = new THREE.Color('#050406');

  // ---- light ----
  // The lamps you see are worked out ahead in batch.js. These few are for the things that move, and for the seats.
  const house = new THREE.HemisphereLight('#ffe2bd', '#4a2c22', 1);
  const lamps = [-5, 5].map(x => {
    const l = new THREE.PointLight('#ffc182', 40, 24, 1.6);
    l.position.set(x, 8.6, 1);
    scene.add(l);
    return l;
  });
  // Shines from behind the arch, so the frame round the picture stays dark and the room catches the colour.
  const glow = new THREE.PointLight('#9fb6cc', 0, 46, 1.15);
  glow.position.set(0, 5.5, -12.45);
  scene.add(house, glow);

  // ---- building ----
  const board = letterBoard(), prints = printSheet(), card = screenCard();
  board.set();
  buildRoom(scene, { carpet: carpetTexture(), prints: prints.texture, board: board.texture });

  // ---- curtain ----
  const cloth = {
    wide: { value: DRAWN }, drag: { value: 0 }, time: { value: 0 }, foot: { value: 1 }, beam: { value: 1 },
    card: { value: card.texture }, house: lights.house,
  };
  for (const side of [-1, 1]) {
    const material = new THREE.MeshLambertMaterial({ color: '#8a1c22', side: THREE.DoubleSide, dithering: true });
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, cloth, { side: { value: side } });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          uniform float wide, drag, time, side; varying vec3 vPlace; varying vec2 vCloth; varying float vFold;`)
        .replace('#include <beginnormal_vertex>', `
          float u = uv.x, hang = 1. - uv.y;
          float w = max(1.6, wide + drag * hang * hang);                       // the hem trails behind the rail
          float phase = u * 81.7 + sin(u * 29.) * .8 + sin(u * 11. + time * .35) * .12 * hang;
          float deep = mix(.24, .13, smoothstep(2., 10., w)) * (.7 + .3 * hang);
          float sway = sin(time * .55 + u * 8.) * .03 * hang;
          float slope = deep * cos(phase) * (81.7 + cos(u * 29.) * 23.);
          vec3 objectNormal = normalize(vec3(slope / (side * w), 0., 1.));
          vFold = sin(phase); vCloth = uv;`)
        .replace('#include <begin_vertex>', `
          vec3 transformed = vec3(side * (${HALF_WIDTH.toFixed(1)} - u * w), .72 + uv.y * 10.9, -11.98 + deep * sin(phase) + sway);
          vPlace = transformed;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float foot, beam; uniform vec3 house; uniform sampler2D card; varying vec3 vPlace; varying vec2 vCloth; varying float vFold;`)
        .replace('#include <color_fragment>', `
          float crease = mix(.22, 1., smoothstep(-1., .9, vFold));
          float up = vPlace.y - .72;
          float braid = smoothstep(.5, .51, up) * (1. - smoothstep(.62, .63, up)) + (1. - smoothstep(.24, .25, up));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .34, .09), braid) * crease;`)
        .replace('#include <emissivemap_fragment>', `
          // footlights: a pool from each shell, fading as it climbs
          float pools = .82 + .18 * cos(vPlace.x * 5.0265);
          vec3 climb = vec3(1., .62, .32) * (1.7 * exp(-up * .62) * mix(pools, 1., smoothstep(0., 2.5, up)) + .34 * exp(-up * .16));
          totalEmissiveRadiance += diffuseColor.rgb * (climb * foot + house * vec3(1., .72, .46) * .2);
          // words shown before the curtain opens fall on the cloth, folds and all
          vec2 at = vec2(vPlace.x / ${SCREEN.width.toFixed(1)} + .5, (vPlace.y - ${(SCREEN.y - SCREEN.height / 2).toFixed(1)}) / ${SCREEN.height.toFixed(1)});
          vec2 on = step(vec2(0.), at) * step(at, vec2(1.));
          vec3 thrown = texture2D(card, at).rgb;
          totalEmissiveRadiance += thrown * mix(vec3(.62, .22, .16), vec3(.86, .74, .6), .72) * mix(.6, 1., crease) * on.x * on.y * beam;`);
    };
    material.customProgramCacheKey = () => 'curtain';
    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 230, 8).translate(0.5, 0.5, 0), material);
    curtain.frustumCulled = false; // its real shape is worked out while drawing
    scene.add(curtain);
  }
  const pull = { wide: DRAWN, speed: 0 };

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
  let videoTexture = null, lastCard = { house: true };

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
    if (view.card) card.draw(lastCard = view.card);
    const map = videoTexture || card.texture;
    if (picture.material.map !== map) { picture.material.map = map; picture.material.needsUpdate = true; }
    const aspect = video ? video.videoWidth / video.videoHeight : 16 / 9;
    const wide = aspect > 16 / 9;
    picture.scale.set(wide ? 1 : aspect / (16 / 9), wide ? (16 / 9) / aspect : 1, 1);
    cloth.beam.value = view.card ? 1 : 0;
  }

  // ---- the light from the screen ----
  const tiny = Object.assign(document.createElement('canvas'), { width: 8, height: 4 }).getContext('2d', { willReadFrequently: true });
  const light = { color: new THREE.Color('#9fb6cc'), power: 0, next: 0 };
  function readScreen(source) {
    tiny.drawImage(source, 0, 0, 8, 4);
    const d = tiny.getImageData(0, 0, 8, 4).data;
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
    light.color.setRGB(r / 8160, g / 8160, b / 8160, THREE.SRGBColorSpace);
    // A white scene shouldn't wash the room out, nor a dark one lose it entirely.
    const bright = Math.max(0.004, light.color.r * 0.3 + light.color.g * 0.6 + light.color.b * 0.1);
    light.color.multiplyScalar(bright ** 0.72 / bright);
  }

  // ---- the beam overhead, from the projection room window ----
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 1.5, 9, 28, 1, true).translate(0, -4.5, 0), new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color() }, time: cloth.time },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 p, n, e; void main(){ p = position; n = normalMatrix * normal; vec4 v = modelViewMatrix * vec4(position, 1.); e = v.xyz; gl_Position = projectionMatrix * v; }',
    fragmentShader: `uniform vec3 color; uniform float time; varying vec3 p, n, e;
      void main(){
        float along = -p.y / 9.;
        float soft = pow(abs(dot(normalize(n), normalize(e))), 1.6);
        float smoke = .8 + .2 * sin(p.y * 1.7 + time * .6 + sin(p.x * 3. + time * .4) * 2.);
        gl_FragColor = vec4(color * soft * smoke * (1. - smoothstep(.1, 1., along)) * smoothstep(0., .02, along), 1.);
        #include <colorspace_fragment>
      }`,
  }));
  beam.position.set(0, 10.95, BACK - 0.05);
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, SCREEN.y - 10.95, SCREEN.z - BACK).normalize());
  beam.visible = false;
  scene.add(beam);

  // ---- seats ----
  const seats = [];
  for (let r = 0; r < ROWS; r++) {
    const count = r % 2 ? 11 : 12;
    for (let i = 0; i < count; i++) seats.push({ id: seats.length, row: r, x: (i - (count - 1) / 2) * SEAT_GAP, y: r * RISE, z: FIRST + r * DEPTH + 1.2 });
  }
  const velvet = new THREE.MeshLambertMaterial({ vertexColors: true });
  velvet.onBeforeCompile = shader => {
    // Velvet catches light at its edges.
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float brow = 1. - abs(dot(normalize(vNormal), normalize(vViewPosition)));
      outgoingLight *= .82 + 1.5 * brow * brow * brow;
      #include <opaque_fragment>`);
  };
  const matrix = new THREE.Matrix4();
  const [plush, frames] = seatShapes().map((shape, i) => {
    const mesh = new THREE.InstancedMesh(shape, i ? new THREE.MeshLambertMaterial({ vertexColors: true }) : velvet, seats.length);
    seats.forEach((s, k) => mesh.setMatrixAt(k, matrix.makeTranslation(s.x, s.y, s.z)));
    mesh.computeBoundingSphere();
    scene.add(mesh);
    return mesh;
  });
  const teal = new THREE.Color('#1f7480'), hover = new THREE.Color(), picked = new THREE.Color('#ffc83d');
  seats.forEach((_, i) => plush.setColorAt(i, teal));
  let lifted = null, level = 1; // level: how far up the house lights are
  function lift(id) {
    if (id === lifted) return;
    if (lifted !== null) plush.setColorAt(lifted, teal);
    // In the dark it has to throw back more light to be noticed.
    if (id !== null) plush.setColorAt(id, hover.copy(picked).multiplyScalar(1 + (1 - level) * 9));
    plush.instanceColor.needsUpdate = true;
    lifted = id;
  }

  // ---- ways out, at the back ----
  const doors = doorWorlds.map((world, i) => {
    const x = (i - (doorWorlds.length - 1) / 2) * 6.5;
    const holder = new THREE.Group();
    holder.position.y = FOYER;
    scene.add(holder);
    const door = buildDoor(holder, { x, z: BACK - 0.45, facing: Math.PI }, world);
    return { ...door, x };
  });

  let titles = ['', ''];
  lettering().then(() => { prints.draw(); board.set(...titles, true); card.draw(lastCard, true); });

  return {
    seats, doors, seatMeshes: [plush], show, lift, picture, hole,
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
    /** mood: 'empty', 'paused' or 'playing'. now and next are the titles for the board in the foyer. */
    update(dt, time, mood, view, now = '', next = '') {
      // Lights go down slowly and come up a little quicker.
      const want = mood === 'playing' ? 0 : mood === 'paused' ? 0.4 : 1;
      level = follow(level, want, want < level ? 1.15 : 1.5, dt);
      lights.house.value.setRGB(level ** 1.1, level ** 1.35, level ** 1.6); // lamps redden as they dim
      house.intensity = 0.05 + level * 0.8;
      for (const lamp of lamps) lamp.intensity = level * 40;

      // The curtain is heavy: it gathers speed, then settles.
      const to = mood === 'empty' ? DRAWN : PARTED;
      pull.speed += ((to - pull.wide) * 7.8 - pull.speed * 5.1) * dt;
      pull.wide = Math.max(PARTED - 0.04, pull.wide + pull.speed * dt);
      cloth.wide.value = pull.wide;
      cloth.drag.value = -pull.speed * 0.16;
      cloth.time.value = time;
      cloth.foot.value = Math.min(1, Math.max(0, (pull.wide - PARTED) / (DRAWN - PARTED))) ** 1.5 * 1.1;

      if (time > light.next) {
        light.next = time + 0.1;
        const steady = () => { light.color.set('#9fb6cc'); light.power = 13 * (1 + Math.sin(time * 1.3) * 0.12 + Math.sin(time * 3.7) * 0.06); };
        if (mood === 'empty') light.power = 0;
        else if (view.hole) steady(); // nobody can read a web player's picture, so this is a guess
        else {
          try { readScreen(view.video || card.canvas); light.power = 31; } catch { steady(); }
        }
      }
      glow.color.lerp(light.color, 1 - Math.exp(-dt * 9));
      glow.intensity = follow(glow.intensity, light.power, 4, dt);
      beam.visible = mood === 'playing' && level < 0.9;
      beam.material.uniforms.color.value.copy(glow.color).multiplyScalar(0.16 * (1 - level));

      if (titles[0] !== now || titles[1] !== next) board.set(...(titles = [now, next]));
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
