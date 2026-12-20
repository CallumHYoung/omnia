// A whole Omnia world in one file. Walk around, meet people, leave through a door.
// Keep the parts marked OMNIA and change everything else, in any engine you like.

import { join } from 'https://callumhyoung.github.io/omnia/kit/omnia.js';
import { mountDock } from 'https://callumhyoung.github.io/omnia/kit/dock.js';

// OMNIA: connect. `omnia.me` is the visitor's name and colour, brought from the last world.
const omnia = await join();
mountDock(omnia); // the Travel and Chat buttons

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 960, H = 600; // the size of the meadow; it is scaled to fit any screen

const me = { x: W / 2, y: H / 2 + 80 };
const bubbles = new Map(); // id -> { text, until }

// OMNIA: a door for the world they came from, then the lobby, then everyone else's.
const worlds = [omnia.from, omnia.lobby, ...omnia.worlds]
  .filter((w, i, all) => w && w.id !== omnia.world.id && all.findIndex(x => x?.id === w.id) === i)
  .slice(0, 5);
const doors = worlds.map((world, i) => ({
  world,
  x: W * (i + 1) / (worlds.length + 1),
  y: 170,
}));

// Arrived through a portal? Start in front of the door that leads back.
if (omnia.from) { me.x = doors[0].x; me.y = doors[0].y + 110; }

// ---------- input: keys, or hold a finger or the mouse where you want to go ----------
const keys = new Set();
let pointer = null;
addEventListener('keydown', e => { if (!e.ctrlKey && !e.metaKey) keys.add(e.code); });
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); pointer = null; });
canvas.addEventListener('pointerdown', e => { pointer = toMeadow(e); canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => { if (pointer) pointer = toMeadow(e); });
canvas.addEventListener('pointerup', () => { pointer = null; });
canvas.addEventListener('pointercancel', () => { pointer = null; });

// ---------- OMNIA: other people ----------
omnia.on('chat', m => bubbles.set(m.id, { text: m.text, until: performance.now() + 5000 }));
const positions = new Map(); // where each person is drawn, gliding towards where they really are

function update(dt) {
  let dx = keys.has('KeyD') + keys.has('ArrowRight') - keys.has('KeyA') - keys.has('ArrowLeft');
  let dy = keys.has('KeyS') + keys.has('ArrowDown') - keys.has('KeyW') - keys.has('ArrowUp');
  if (pointer && Math.hypot(pointer.x - me.x, pointer.y - me.y) > 8) { dx = pointer.x - me.x; dy = pointer.y - me.y; }
  const length = Math.hypot(dx, dy);
  if (length) {
    me.x = Math.min(W - 24, Math.max(24, me.x + dx / length * 240 * dt));
    me.y = Math.min(H - 24, Math.max(140, me.y + dy / length * 240 * dt));
    omnia.set({ x: Math.round(me.x), y: Math.round(me.y) }); // OMNIA: tell the others
  }
  for (const door of doors) {
    if (Math.hypot(me.x - door.x, me.y - door.y) < 34) omnia.travel(door.world); // OMNIA: leave
  }
  for (const p of omnia.here.values()) {
    // This comes from someone else's browser, so check it before using it.
    if (!Number.isFinite(p.state.x) || !Number.isFinite(p.state.y)) continue;
    const at = positions.get(p.id) || { x: p.state.x, y: p.state.y };
    at.x += (p.state.x - at.x) * Math.min(1, dt * 10);
    at.y += (p.state.y - at.y) * Math.min(1, dt * 10);
    positions.set(p.id, at);
  }
}
omnia.set({ x: Math.round(me.x), y: Math.round(me.y) });

// ---------- drawing ----------
const flowers = Array.from({ length: 90 }, (_, i) => ({
  x: (i * 197.3) % W, y: 220 + (i * 89.7) % (H - 240), color: ['#fff', '#ffd75e', '#f2a1b8'][i % 3],
}));
let view = { scale: 1, x: 0, y: 0 };
function toMeadow(e) { return { x: (e.clientX - view.x) / view.scale, y: (e.clientY - view.y) / view.scale }; }

function label(text, x, y, color = '#fff', back = '#16202b') {
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const w = Math.min(200, ctx.measureText(text).width) + 14;
  ctx.fillStyle = back;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - 16, w, 23, 5); ctx.fill();
  ctx.fillStyle = color;
  ctx.fillText(text, x, y, 200);
}

function drawPerson(id, x, y, person) {
  ctx.fillStyle = '#0003';
  ctx.beginPath(); ctx.ellipse(x, y + 15, 16, 6, 0, 0, 7); ctx.fill();
  ctx.fillStyle = person.color;
  ctx.beginPath(); ctx.roundRect(x - 14, y - 22, 28, 38, 14); ctx.fill();
  ctx.fillStyle = '#16202b';
  ctx.fillRect(x - 6, y - 11, 3, 6); ctx.fillRect(x + 3, y - 11, 3, 6);
  label(person.name, x, y - 34);
  const bubble = bubbles.get(id);
  if (bubble && bubble.until > performance.now()) label(bubble.text, x, y - 62, '#16202b', '#fff');
}

function drawDoor({ x, y, world }, t) {
  const color = world.color || '#ffc83d';
  const arch = r => { ctx.beginPath(); ctx.arc(x, y - 40, r, Math.PI, 0); ctx.lineTo(x + r, y + 14); ctx.lineTo(x - r, y + 14); ctx.fill(); };
  ctx.fillStyle = '#eadfc8'; arch(38);
  ctx.fillStyle = color; arch(28);
  ctx.strokeStyle = '#fff8'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y - 26, 8 + (t * 8) % 16, 0, 7); ctx.stroke();
  const inside = omnia.count(world.id);
  label(world.title + (inside ? ` (${inside})` : ''), x, y - 92);
}

function draw(t) {
  const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio, 2);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  }
  const scale = Math.min(w / W, h / H);
  view = { scale, x: (w - W * scale) / 2, y: (h - H * scale) / 2 };
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#86ad5c'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#a9d7d8'; ctx.fillRect(0, 0, w, view.y + 130 * scale);
  ctx.translate(view.x, view.y); ctx.scale(scale, scale);

  for (const f of flowers) { ctx.fillStyle = f.color; ctx.beginPath(); ctx.arc(f.x, f.y, 3, 0, 7); ctx.fill(); }
  for (const door of doors) drawDoor(door, t);
  const people = [...omnia.here.values()].filter(p => positions.has(p.id))
    .map(p => ({ id: p.id, ...positions.get(p.id), person: p }));
  people.push({ id: 'me', ...me, person: omnia.me });
  people.sort((a, b) => a.y - b.y);
  for (const p of people) drawPerson(p.id, p.x, p.y, p.person);
}

let last = performance.now();
requestAnimationFrame(function frame(now) {
  update(Math.min(0.05, Math.max(0, (now - last) / 1000)));
  last = now;
  draw(now / 1000);
  requestAnimationFrame(frame);
});
