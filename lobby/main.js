import * as THREE from './vendor/three.js';
import { join, COLORS } from '../kit/omnia.js';
import { mountDock } from '../kit/dock.js';
import { layout, buildIsland, buildDoor, DOOR_WIDTH } from './island.js';
import { smooth } from './shapes.js';
import { buildAvatar, MOVES } from './avatar.js';

const $ = id => document.getElementById(id);
const omnia = await join();
const dock = mountDock(omnia);
const canvas = $('view');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch {
  // No 3D here: the dock still lists every world.
  const note = document.createElement('div');
  note.className = 'nogl';
  note.innerHTML = '<h2>3D is turned off in this browser</h2><p>You can still travel. Pick a world from the list.</p>';
  document.body.insertBefore(note, document.querySelector('.top'));
  $('moves').hidden = true;
  dock.openTravel();
}
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (renderer) start();

function start() {
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 480);

  const plan = layout(omnia.worlds.length);
  const island = buildIsland(scene, plan, omnia.worlds);
  const doors = plan.doors.map((place, i) => buildDoor(scene, place, omnia.worlds[i] || null, { grand: true, index: i }));
  const live = doors.filter(d => d.world);
  /** What you'd stand on here: the ground, or the steps up to a door. */
  const floorAt = (x, z, y) => doors.reduce((top, d) => Math.max(top, d.height(x, z)), island.floor(x, z, y));
  const solids = [...island.solids, ...doors.flatMap(d => d.solids)];
  Promise.all(['900 40px Overpass', '700 40px Overpass'].map(f => document.fonts.load(f)))
    .then(() => doors.forEach(d => d.redraw()), () => {});

  // ---------- you ----------
  const me = { x: 0, y: 0, z: 7.6, turn: Math.PI, vx: 0, vz: 0, vy: 0, move: '', seat: 0, grounded: true, shown: 0 }; // shown: height as drawn, eased over steps
  const avatar = buildAvatar(scene, $('tags'));
  avatar.dress(omnia.me);
  const look = { yaw: 0, pitch: 0.22, distance: 8 };

  const cameFrom = doors.find(d => d.world && d.world.id === omnia.from?.id);
  if (cameFrom) {
    // Arrive in front of the door you came back through, facing the fire.
    const { x, z, facing } = cameFrom.place;
    me.x = x + Math.sin(facing) * 5;
    me.z = z + Math.cos(facing) * 5;
    me.turn = facing;
    look.yaw = facing + Math.PI;
    cameFrom.uniforms.burst.value = 1; // the light you came through, fading behind you
  } else {
    // Spread arrivals out so friends don't land inside each other.
    me.x = (Math.random() - 0.5) * 5;
  }
  me.y = floorAt(me.x, me.z, 0);

  // ---------- controls ----------
  const keys = new Set();
  const stick = { id: null, x: 0, y: 0, dx: 0, dy: 0 };
  const drag = { id: null, x: 0, y: 0 };
  let entered = false;

  addEventListener('keydown', e => {
    if (!entered || e.ctrlKey || e.metaKey || e.altKey) return;
    const onControl = e.target instanceof Element && e.target.closest('a, button, input');
    if (onControl && (e.code === 'Space' || e.code === 'Enter')) return;
    if (e.code === 'Enter') { keys.clear(); e.preventDefault(); dock.openChat(); return; }
    keys.add(e.code);
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.repeat) return;
    const move = { Space: 'jump', Digit1: 'wave', Digit2: 'dance', Digit3: 'sit' }[e.code];
    if (move) act(move);
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    document.activeElement?.blur();
    if (e.pointerType === 'touch' && e.clientX < innerWidth / 2 && stick.id === null) {
      Object.assign(stick, { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
    } else if (drag.id === null) {
      Object.assign(drag, { id: e.pointerId, x: e.clientX, y: e.clientY });
    }
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId === stick.id) {
      const dx = (e.clientX - stick.x) / 55, dy = (e.clientY - stick.y) / 55;
      const k = Math.max(1, Math.hypot(dx, dy));
      stick.dx = dx / k; stick.dy = dy / k;
    } else if (e.pointerId === drag.id) {
      look.yaw -= (e.clientX - drag.x) * 0.0055;
      look.pitch = Math.min(1.2, Math.max(0.05, look.pitch + (e.clientY - drag.y) * 0.004));
      drag.x = e.clientX; drag.y = e.clientY;
    }
  });
  const release = e => {
    if (e.pointerId === stick.id) Object.assign(stick, { id: null, dx: 0, dy: 0 });
    if (e.pointerId === drag.id) drag.id = null;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    look.distance = Math.min(16, Math.max(4, look.distance + e.deltaY * 0.008));
  }, { passive: false });

  function stand() { me.move = ''; me.seat = 0; }
  function act(move) {
    if (move === 'jump') {
      if (me.grounded) { stand(); me.vy = 8; me.y += 0.01; me.grounded = false; }
      return;
    }
    const again = me.move === move;
    stand();
    if (again || !me.grounded) return;
    me.move = move;
    if (move === 'sit') {
      const gap = s => Math.hypot(s.x - me.x, s.z - me.z);
      const taken = s => [...others.values()].some(o => Math.hypot(o.x - s.x, o.z - s.z) < 0.5);
      const seat = island.seats.filter(s => gap(s) < 2.2 && !taken(s)).sort((a, b) => gap(a) - gap(b))[0];
      if (seat) Object.assign(me, { x: seat.x, z: seat.z, y: seat.height, seat: seat.height, turn: seat.turn, vx: 0, vz: 0, vy: 0 });
    }
    if (move === 'wave') setTimeout(() => { if (me.move === 'wave') me.move = ''; }, 2600);
  }
  $('moves').onclick = e => {
    const move = e.target.dataset?.move;
    if (move && entered) act(move);
  };

  // ---------- everyone else ----------
  const others = new Map();
  const number = value => (Number.isFinite(value) ? Math.min(500, Math.max(-500, value)) : 0);
  function see(p) {
    const s = p.state || {};
    if (!Number.isFinite(s.x) || !Number.isFinite(s.z)) return; // still on the welcome screen
    let o = others.get(p.id);
    if (!o) {
      o = { avatar: buildAvatar(scene, $('tags')), x: number(s.x), y: number(s.y), z: number(s.z), turn: number(s.r), speed: 0 };
      others.set(p.id, o);
    }
    o.to = { x: number(s.x), y: number(s.y), z: number(s.z), turn: number(s.r), move: MOVES[s.m] || '' };
    if (o.dressed !== p.name + p.color) { o.avatar.dress(p); o.dressed = p.name + p.color; }
  }
  omnia.on('join', see);
  omnia.on('change', see);
  omnia.on('leave', p => { others.get(p?.id)?.avatar.remove(); others.delete(p?.id); });
  omnia.on('chat', m => (m.self ? avatar : others.get(m.id)?.avatar)?.speak(m.text));
  omnia.on('me', m => avatar.dress(m));
  const recount = () => {
    for (const d of live) {
      d.setPeople([...omnia.people.values()].filter(p => p.world === d.world.id).map(p => p.color));
      d.setCount(omnia.count(d.world.id));
    }
  };
  omnia.on('people', () => { recount(); cardFor = undefined; });

  // ---------- the card for the door you're near ----------
  const card = $('card');
  const [cardTitle, cardBy, cardWhat, cardWho] = ['h2', '.by', '.what', '.who'].map(s => card.querySelector(s));
  let cardFor = null;
  function showCard(door) {
    if (door === cardFor) return;
    cardFor = door;
    card.hidden = !door;
    if (!door) return;
    const w = door.world;
    cardTitle.textContent = w ? w.title : 'Free door';
    cardBy.textContent = w ? 'by ' + w.author : '';
    cardWhat.textContent = w ? w.description : 'Build anything that runs in a browser and it can live behind this door.';
    const inside = w ? [...omnia.people.values()].filter(p => p.world === w.id).map(p => p.name) : [];
    const extra = inside.length - 6;
    cardWho.textContent = inside.length ? 'Inside: ' + inside.slice(0, 6).join(', ') + (extra > 0 ? ` and ${extra} more` : '') : '';
    card.querySelector('.card-stripe').style.background = w?.color || '#ffc83d';
    card.querySelector('.button').hidden = Boolean(w);
  }

  for (const p of omnia.here.values()) see(p);
  recount();

  // ---------- each frame ----------
  let shared = '', gone = null;

  /** Through the door: the light takes you first, then the page changes. */
  function leave(door) {
    gone = door;
    me.move = '';
    $('tags').hidden = true;
    setTimeout(() => { if (!omnia.travel(door.world)) { gone = null; $('tags').hidden = false; } }, still ? 0 : 420);
  }

  // where a point is from a door's point of view
  function side({ place }, x, z) {
    const dx = x - place.x, dz = z - place.z, s = Math.sin(place.facing), c = Math.cos(place.facing);
    return { through: dx * s + dz * c, across: dx * c - dz * s };
  }

  function step(dt) {
    const held = (...codes) => codes.some(c => keys.has(c));
    let f = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown') - stick.dy;
    let r = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft') + stick.dx;
    if (!entered || gone) f = r = 0;
    const size = Math.hypot(f, r);
    if (size > 1) { f /= size; r /= size; }
    if (size > 0.2 && me.move) stand();
    const top = held('ShiftLeft', 'ShiftRight') ? 10.5 : 6.5;
    const sin = Math.sin(look.yaw), cos = Math.cos(look.yaw);
    const wantX = (-sin * f + cos * r) * top, wantZ = (-cos * f - sin * r) * top;
    const grip = 1 - Math.exp(-dt * (me.grounded ? 13 : 4));
    me.vx += (wantX - me.vx) * grip;
    me.vz += (wantZ - me.vz) * grip;

    const before = doors.map(d => side(d, me.x, me.z).through);
    me.x += me.vx * dt;
    me.z += me.vz * dt;
    if (!me.seat) {
      for (const s of solids) {
        const dx = me.x - s.x, dz = me.z - s.z, gap = Math.hypot(dx, dz), min = s.r + 0.42;
        if (gap < min && gap > 0.0001) { me.x = s.x + (dx / gap) * min; me.z = s.z + (dz / gap) * min; }
      }
    }
    if (size > 0.1) {
      const turn = Math.atan2(wantX, wantZ) - me.turn;
      me.turn += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 12));
    }

    // gravity, steps and slopes, and the sea if you walk off the edge
    const ground = me.seat || floorAt(me.x, me.z, me.y);
    if (me.grounded && me.y > ground && me.y - ground < 0.4) me.y = ground; // walk down steps rather than falling off them
    if (me.y > ground) me.vy -= 22 * dt;
    me.y += me.vy * dt;
    me.grounded = me.y <= ground;
    if (me.grounded) { me.y = ground; me.vy = 0; }
    if (me.y < -5) Object.assign(me, { x: 0, y: 6, z: 5, vx: 0, vz: 0, vy: 0 });
    me.shown += (me.y - me.shown) * (me.grounded ? 1 - Math.exp(-dt * 18) : 1);

    let nearest = null, nearestGap = 4.6;
    doors.forEach((d, i) => {
      const now = side(d, me.x, me.z);
      const crossed = before[i] * now.through <= 0 && Math.abs(now.through) < 1 && Math.abs(now.across) < DOOR_WIDTH / 2;
      if (d.world && entered && !gone && crossed && me.y < 2.7) leave(d);
      const gap = Math.hypot(now.across, now.through);
      if (gap < nearestGap) { nearest = d; nearestGap = gap; }
      const near = d.uniforms.near;
      near.value += ((entered ? smooth(8, 3, gap) : 0) - near.value) * (1 - Math.exp(-dt * 5));
      const burst = d.uniforms.burst;
      if (gone === d) burst.value = Math.min(1, burst.value + dt * 2.6);
      else if (entered) burst.value = Math.max(0, burst.value - dt * 0.8);
    });
    showCard(entered && !gone ? nearest : null);
  }

  // The nearest doors light up the ground and the people in front of them. A few lights, handed from door to door.
  const lights = live.slice(0, 3).map(d => {
    const lamp = new THREE.PointLight(d.world.color, 0, 11, 1.5);
    scene.add(lamp);
    return { lamp, door: null, level: 0 };
  });
  function shine(dt) {
    const wanted = [...live].sort((a, b) => Math.hypot(a.place.x - me.x, a.place.z - me.z) - Math.hypot(b.place.x - me.x, b.place.z - me.z)).slice(0, lights.length);
    for (const l of lights) {
      const keep = wanted.includes(l.door);
      if (!keep && l.level < 0.02) {
        l.door = wanted.find(d => !lights.some(o => o.door === d)) || null;
        if (l.door) {
          const { x, z, facing } = l.door.place;
          l.lamp.position.set(x + Math.sin(facing) * 1.5, 2.1, z + Math.cos(facing) * 1.5);
          l.lamp.color.copy(l.door.uniforms.color.value);
        }
      }
      l.level += ((keep ? 1 : 0) - l.level) * (1 - Math.exp(-dt * 5));
      const u = l.door?.uniforms;
      l.lamp.intensity = u ? l.level * (6 + u.near.value * 9 + Math.min(5, u.crowd.value) * 2 + u.burst.value * 50) : 0;
    }
  }

  const eye = new THREE.Vector3(), target = new THREE.Vector3(), aimed = new THREE.Vector3(0, 2, 0);
  const from = { eye: new THREE.Vector3(), target: new THREE.Vector3(), t: 1 }; // where the camera glides in from
  let following = false;
  function aim(dt, time) {
    if (!entered) {
      // Circling low over the water, looking across the fire at the doors beyond.
      const a = (still ? 0.6 : time * 0.045) + 0.4, r = plan.ring + 7.5;
      camera.position.set(Math.sin(a) * r, 8.2 + Math.sin(a * 2) * 1.2, Math.cos(a) * r);
      aimed.set(Math.sin(a) * -3, 1.6, Math.cos(a) * -3);
      camera.lookAt(aimed);
      return;
    }
    if (gone && !still) {
      // Drawn in through the opening, whichever side you came from.
      const { x, z } = gone.place, dx = camera.position.x - x, dz = camera.position.z - z, away = Math.hypot(dx, dz) || 1;
      eye.set(x + (dx / away) * 0.7, 2.1, z + (dz / away) * 0.7);
      camera.position.lerp(eye, 1 - Math.exp(-dt * 5.5));
      aimed.lerp(target.set(x - (dx / away) * 2, 2, z - (dz / away) * 2), 1 - Math.exp(-dt * 7));
      camera.lookAt(aimed);
      return;
    }
    target.set(me.x, Math.max(me.shown, -1) + 1.75, me.z);
    const dx = Math.sin(look.yaw) * Math.cos(look.pitch), dz = Math.cos(look.yaw) * Math.cos(look.pitch);
    // Come closer when a door would stand between the camera and you.
    let distance = look.distance;
    for (const d of doors) {
      const a = side(d, me.x, me.z), b = side(d, me.x + dx * distance, me.z + dz * distance);
      if (a.through * b.through >= 0) continue;
      const t = a.through / (a.through - b.through);
      if (Math.abs(a.across + (b.across - a.across) * t) < 2.9) distance = Math.max(2.4, distance * t - 0.6);
    }
    eye.set(target.x + dx * distance, target.y + Math.sin(look.pitch) * distance, target.z + dz * distance);
    eye.y = Math.max(eye.y, Math.max(-1.2, island.floor(eye.x, eye.z, 9)) + 0.5); // stay above the knolls and the sea
    if (!following) {
      from.eye.copy(camera.position); from.target.copy(aimed);
      from.t = still || omnia.known ? 1 : 0;
    }
    if (from.t < 1) {
      // The first few seconds: swoop down from the welcome view to just behind you.
      from.t = Math.min(1, from.t + dt / 2.2);
      const k = smooth(0, 1, from.t);
      camera.position.lerpVectors(from.eye, eye, k);
      aimed.lerpVectors(from.target, target, smooth(0, 0.8, from.t));
    } else {
      camera.position.lerp(eye, following ? 1 - Math.exp(-dt * 14) : 1);
      aimed.copy(target);
    }
    following = true;
    camera.lookAt(aimed);
  }

  let width = 0, height = 0, sharp = Math.min(devicePixelRatio, 2);
  function fit() {
    if (innerWidth === width && innerHeight === height) return;
    width = innerWidth; height = innerHeight;
    renderer.setPixelRatio(sharp);
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height);
    camera.fov = camera.aspect < 0.8 ? 68 : 55;
    camera.updateProjectionMatrix();
  }

  // Slower machines get a softer picture rather than a jerky one.
  let slow = 0;
  function pace(ms) {
    slow = Math.max(0, slow + (ms > 24 && ms < 200 ? 1 : -1.5));
    if (slow < 70 || sharp <= 0.8) return;
    slow = 0; sharp = Math.max(0.8, sharp * 0.8); width = 0;
  }

  let last = performance.now();
  renderer.setAnimationLoop(now => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)), time = now / 1000;
    pace(now - last);
    last = now;
    fit();
    step(dt);
    shine(dt);
    island.update(time);
    for (const d of doors) d.uniforms.time.value = time;

    avatar.group.visible = entered && !(gone && gone.uniforms.burst.value > 0.75);
    avatar.group.position.set(me.x, me.shown, me.z);
    avatar.group.rotation.y = me.turn;
    avatar.animate(dt, time, Math.hypot(me.vx, me.vz), !me.grounded, me.move);

    for (const o of others.values()) {
      const k = 1 - Math.exp(-dt * 11);
      const far = Math.hypot(o.to.x - o.x, o.to.z - o.z) > 8; // a fall or a respawn, not a walk
      const { x, z } = o;
      for (const axis of ['x', 'y', 'z']) o[axis] += (o.to[axis] - o[axis]) * (far ? 1 : k);
      const turn = o.to.turn - o.turn;
      o.turn += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
      if (dt > 0) o.speed += ((far ? 0 : Math.hypot(o.x - x, o.z - z) / dt) - o.speed) * 0.25;
      o.avatar.group.position.set(o.x, o.y, o.z);
      o.avatar.group.rotation.y = o.turn;
      o.avatar.animate(dt, time, o.speed, o.y > floorAt(o.x, o.z, o.y) + 0.12 && o.to.move !== 'sit', o.to.move);
    }

    aim(dt, time);
    camera.updateMatrixWorld();
    avatar.placeTag(camera, width, height);
    for (const o of others.values()) o.avatar.placeTag(camera, width, height);
    renderer.render(scene, camera);

    if (entered) {
      const round = n => Math.round(n * 100) / 100;
      const state = { x: round(me.x), y: round(me.y), z: round(me.z), r: round(me.turn), m: MOVES.indexOf(me.move) };
      const text = JSON.stringify(state);
      if (text !== shared) { shared = text; omnia.set(state); }
    }
  });

  // ---------- welcome ----------
  const enter = () => { entered = true; $('tags').hidden = false; };
  $('tags').hidden = true;
  if (omnia.known) { enter(); return; }

  const hello = $('hello'), name = $('name'), swatches = hello.querySelector('.swatches');
  let color = omnia.me.color;
  name.value = omnia.me.name;
  for (const c of COLORS) {
    const b = document.createElement('button');
    b.type = 'button'; b.style.background = c; b.ariaLabel = 'Colour ' + c; b.ariaPressed = String(c === color);
    b.onclick = () => { color = c; for (const s of swatches.children) s.ariaPressed = String(s === b); };
    swatches.append(b);
  }
  hello.addEventListener('close', () => { omnia.setMe({ name: name.value, color }); enter(); });
  hello.showModal();
  name.select();
}
