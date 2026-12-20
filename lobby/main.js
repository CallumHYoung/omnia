import * as THREE from './vendor/three.js';
import { join, COLORS } from '../kit/omnia.js';
import { mountDock } from '../kit/dock.js';
import { layout, buildIsland, buildDoor, DOOR_WIDTH } from './island.js';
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
if (renderer) start();

function start() {
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400);

  const plan = layout(omnia.worlds.length);
  const island = buildIsland(scene, plan);
  const doors = plan.doors.map((place, i) => buildDoor(scene, place, omnia.worlds[i] || null));
  const solids = [...island.solids, ...doors.flatMap(d => d.solids)];
  Promise.all(['900 40px Overpass', '700 40px Overpass'].map(f => document.fonts.load(f)))
    .then(() => doors.forEach(d => d.redraw()), () => {});

  // ---------- you ----------
  const me = { x: 0, y: 0, z: 7.5, turn: Math.PI, vx: 0, vz: 0, vy: 0, move: '', seat: 0 };
  const avatar = buildAvatar(scene, $('tags'));
  avatar.dress(omnia.me);
  const look = { yaw: 0, pitch: 0.26, distance: 8 };

  const cameFrom = doors.find(d => d.world && d.world.id === omnia.from?.id);
  if (cameFrom) {
    // Arrive in front of the door you came back through, facing the fire.
    const { x, z, facing } = cameFrom.place;
    me.x = x + Math.sin(facing) * 5;
    me.z = z + Math.cos(facing) * 5;
    me.turn = facing;
    look.yaw = facing + Math.PI;
  } else {
    // Spread arrivals out so friends don't land inside each other.
    me.x = (Math.random() - 0.5) * 5;
  }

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
      if (me.y <= me.seat + 0.001) { stand(); me.vy = 8; me.y += 0.01; }
      return;
    }
    const again = me.move === move;
    stand();
    if (again) return;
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
  const recount = () => doors.forEach(d => d.world && d.setCount(omnia.count(d.world.id)));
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
  let shared = '', gone = false;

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
    const grip = 1 - Math.exp(-dt * (me.y > 0.01 ? 4 : 13));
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

    // gravity, and the sea if you walk off the edge
    const overLand = Math.hypot(me.x, me.z) < plan.radius && me.y > -0.6;
    const floor = overLand ? me.seat : -Infinity;
    if (me.y > floor) me.vy -= 22 * dt;
    me.y += me.vy * dt;
    if (me.y <= floor) { me.y = floor; me.vy = 0; }
    if (me.y < -5) Object.assign(me, { x: 0, y: 6, z: 5, vx: 0, vz: 0, vy: 0 });

    let nearest = null, nearestGap = 4.6;
    doors.forEach((d, i) => {
      const now = side(d, me.x, me.z);
      const crossed = before[i] * now.through <= 0 && Math.abs(now.through) < 1 && Math.abs(now.across) < DOOR_WIDTH / 2;
      if (d.world && entered && !gone && crossed && me.y < 2.5) gone = omnia.travel(d.world);
      const gap = Math.hypot(now.across, now.through);
      if (gap < nearestGap) { nearest = d; nearestGap = gap; }
      const near = d.uniforms.near;
      near.value += ((gap < 4.6 ? 1 : 0) - near.value) * (1 - Math.exp(-dt * 6));
    });
    showCard(entered ? nearest : null);
  }

  const eye = new THREE.Vector3(), target = new THREE.Vector3();
  let following = false;
  function aim(dt, time) {
    if (!entered) {
      const a = time * 0.06;
      camera.position.set(Math.sin(a) * (plan.ring + 9), 10, Math.cos(a) * (plan.ring + 9));
      camera.lookAt(0, 1.5, 0);
      return;
    }
    target.set(me.x, Math.max(me.y, -1) + 1.7, me.z);
    const dx = Math.sin(look.yaw) * Math.cos(look.pitch), dz = Math.cos(look.yaw) * Math.cos(look.pitch);
    // Come closer when a door would stand between the camera and you.
    let distance = look.distance;
    for (const d of doors) {
      const a = side(d, me.x, me.z), b = side(d, me.x + dx * distance, me.z + dz * distance);
      if (a.through * b.through >= 0) continue;
      const t = a.through / (a.through - b.through);
      if (Math.abs(a.across + (b.across - a.across) * t) < 2.6) distance = Math.max(2.4, distance * t - 0.6);
    }
    eye.set(target.x + dx * distance, Math.max(0.6, target.y + Math.sin(look.pitch) * distance), target.z + dz * distance);
    camera.position.lerp(eye, following ? 1 - Math.exp(-dt * 14) : 1);
    following = true;
    camera.lookAt(target);
  }

  let width = 0, height = 0;
  function fit() {
    if (innerWidth === width && innerHeight === height) return;
    width = innerWidth; height = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height);
    camera.fov = camera.aspect < 0.8 ? 68 : 55;
    camera.updateProjectionMatrix();
  }

  let last = performance.now();
  renderer.setAnimationLoop(now => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)), time = now / 1000;
    last = now;
    fit();
    step(dt);
    island.update(time);
    for (const d of doors) d.uniforms.time.value = time;

    avatar.group.visible = entered;
    avatar.group.position.set(me.x, me.y, me.z);
    avatar.group.rotation.y = me.turn;
    avatar.animate(dt, time, Math.hypot(me.vx, me.vz), me.y > me.seat + 0.02, me.move);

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
      o.avatar.animate(dt, time, o.speed, o.y > 0.06 && o.to.move !== 'sit', o.to.move);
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
