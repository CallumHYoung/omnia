import * as THREE from '../lobby/vendor/three.js';
import { join } from '../kit/omnia.js';
import { mountDock } from '../kit/dock.js';
import { buildAvatar, MOVES } from '../lobby/avatar.js';
import { Reel, youtubeId } from './reel.js';
import { openWeb, openFile, openTab, openStream, openYouTube, keepTime, inspect } from './players.js';
import { buildTheatre, alignStage, floorAt, SCREEN } from './theatre.js';
import { setupVR, buildLabel } from './vr.js';

const WIKI = 'https://upload.wikimedia.org/wikipedia/commons/transcoded/';
const SHELF = [
  { title: 'Caminandes 3: Llamigos', length: 150, src: WIKI + 'a/ab/Caminandes_3_-_Llamigos_-_Blender_Animated_Short.webm/Caminandes_3_-_Llamigos_-_Blender_Animated_Short.webm.1080p.vp9.webm' },
  { title: 'Big Buck Bunny', length: 635, src: WIKI + 'c/c0/Big_Buck_Bunny_4K.webm/Big_Buck_Bunny_4K.webm.720p.vp9.webm' },
  { title: 'Sintel', length: 888, src: WIKI + 'f/f1/Sintel_movie_4K.webm/Sintel_movie_4K.webm.720p.vp9.webm' },
];

const $ = id => document.getElementById(id);
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const clock = s => {
  s = Math.max(0, Math.floor(s));
  const m = Math.floor(s / 60), h = Math.floor(m / 60), two = n => String(n).padStart(2, '0');
  return h ? `${h}:${two(m % 60)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
};

const omnia = await join();
const me = { x: 0, y: 2.7, z: 11, yaw: 0, pitch: 0, seat: null };
const visit = Math.random().toString(36).slice(2, 14); // who owns which film, for this visit
let inside = false;

// ---------- the queue, shared with everyone here ----------
const reel = new Reel({ me: visit, name: () => omnia.me.name, send: (data, id) => omnia.send(data, id) });
omnia.on('message', ({ data }) => reel.receive(data));
omnia.on('join', p => { reel.greet(p.id); see(p); });
omnia.on('change', p => see(p));
omnia.on('leave', p => { if (!p) return; forget(p.id); reel.ownerLeft(p.state?.c); });

const files = new Map();   // films on this computer, by item id
const streams = new Map(); // films arriving from someone else's, by item id
omnia.on('stream', ({ stream, info }) => {
  if (!info?.item) return;
  streams.set(String(info.item), stream);
  if (reel.play.id === info.item && !player?.owned) { closePlayer(); load(); }
});

// ---------- the film that's on ----------
const stage = $('stage');
let player = null, playingId = null, problem = '', needsClick = false, timing = {};
let volume = clamp(Number(read('omnia:cinema:volume') ?? 0.8), 0, 1), muted = false;
function read(key) { try { return localStorage.getItem(key); } catch { return null; } }

function closePlayer() { player?.close(); player = null; playingId = null; problem = ''; needsClick = false; timing = {}; }

function load() {
  const item = reel.current;
  if ((item?.id ?? null) !== playingId) {
    closePlayer();
    for (const [id, thing] of files) if (reel.items.get(id)?.gone) { stopTracks(thing); files.delete(id); }
    for (const id of streams.keys()) if (reel.items.get(id)?.gone) streams.delete(id);
  }
  if (!item || player || problem || !inside) return;
  playingId = item.id;
  const now = () => playingId === item.id;
  const shared = {
    stage,
    blocked: () => { if (now()) needsClick = true; },
    ended: () => { if (now()) reel.ended(item.id); },
    failed: why => { if (now()) { problem = why; if (document.body.classList.contains('full')) toast(why, 9000); } },
    notice: words => { if (now()) toast(words, 9000); },
    broadcast: stream => omnia.stream(stream, { item: item.id }),
  };
  const own = files.get(item.id);
  if (item.kind === 'youtube') player = openYouTube(item, shared);
  else if (item.kind === 'web') player = openWeb(item, shared);
  else if (own) { player = item.kind === 'file' ? openFile(item, own, shared) : openTab(item, own, shared); player.owned = true; }
  else if (item.owner === visit) problem = 'That file is no longer open here.';
  else if (streams.has(item.id)) player = openStream(item, streams.get(item.id), shared);
  player?.volume(muted ? 0 : volume);
}

// Runs on a timer rather than with the picture, so sound stays in step while the tab is in the background.
setInterval(() => {
  load();
  if (!player) return;
  keepTime(player, reel, timing);
  if (player.owned && !player.live && player.length && !reel.current?.length) reel.setLength(playingId, player.length);
  const length = player.length;
  if (!player.live && length && reel.play.on && reel.position > length + 3) reel.ended(playingId); // a missed ending
}, 200);

function setVolume(value, mute = value === 0) {
  volume = value; muted = mute;
  try { localStorage.setItem('omnia:cinema:volume', String(volume)); } catch {}
  player?.volume(muted ? 0 : volume);
  $('volume').value = muted ? 0 : volume * 100;
  $('volume').style.setProperty('--fill', (muted ? 0 : volume * 100) + '%');
  $('mute').ariaPressed = String(muted);
}

const DID = {
  added: (w, t) => `${w} added ${t}`, started: (w, t) => `${w} started ${t}`, played: w => `${w} pressed play`, paused: w => `${w} paused`,
  jumped: w => `${w} jumped to ${clock(reel.position)}`, skipped: w => `${w} skipped`, left: () => 'That film left with the person sharing it',
};
let toastTimer;
function toast(words, ms = 3200) {
  $('toast').textContent = words;
  $('toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), ms);
}
reel.onChange(why => {
  const say = DID[why.act];
  if (say && inside && (!why.mine || why.act === 'added')) toast(say(why.mine ? 'You' : why.who || 'Someone', why.title || 'a video'));
  load();
  drawQueue();
  drawBar();
});

// ---------- adding things ----------
const note = words => { $('add-note').textContent = words; };
async function addLink(link) {
  link = link.trim();
  if (!link) return false;
  const id = youtubeId(link);
  if (id) {
    let title = 'YouTube video';
    try {
      const res = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id));
      if (res.ok) title = (await res.json()).title || title;
      else if ([400, 404].includes(res.status)) { note("YouTube can't find that video."); return false; }
      else if ([401, 403].includes(res.status)) { note('That video is private, or can only be watched on YouTube.'); return false; }
    } catch { /* the title is only a nicety */ }
    return Boolean(reel.add({ kind: 'youtube', src: id, title }));
  }
  let url;
  try { url = new URL(/^[a-z]+:\/\//i.test(link) ? link : 'https://' + link); } catch { note("That doesn't look like a link."); return false; }
  if (/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(url.hostname)) { note('Use the link to one video, not a channel or playlist.'); return false; }
  if (url.protocol !== 'https:') { note('The link has to start with https://'); return false; }
  note('Checking the link...');
  let found;
  try { found = await inspect(url.href); } catch {
    note("No video plays from that link. It needs to go straight to a video file, like one ending in .mp4. For other sites, share a tab instead.");
    return false;
  }
  let title = url.pathname.split('/').pop() || url.hostname;
  try { title = decodeURIComponent(title); } catch {}
  title = title.replace(/\.\w{2,4}$/, '').replace(/[_+]+/g, ' ');
  return Boolean(reel.add({ kind: 'web', src: url.href, title: title || url.hostname, ...found }));
}
$('add').onsubmit = async e => {
  e.preventDefault();
  const link = $('link'), button = $('add').querySelector('button'), value = link.value;
  note(''); button.disabled = true;
  const added = await addLink(value);
  button.disabled = false;
  if (added) { note(''); if (link.value === value) link.value = ''; }
};
function addFile(file) {
  if (!file) return;
  const id = reel.newId();
  files.set(id, file);
  reel.add({ id, kind: 'file', title: file.name.replace(/\.\w{2,4}$/, '') });
}
const stopTracks = thing => { if (thing instanceof MediaStream) for (const t of thing.getTracks()) t.stop(); };
async function shareTab() {
  let stream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30, width: { max: 1920 }, height: { max: 1080 } }, audio: true });
  } catch (err) { if (err.name !== 'NotAllowedError') note("Sharing didn't start. Try Chrome or Edge on a computer."); return; }
  const id = reel.newId(), [track] = stream.getVideoTracks();
  track.contentHint = 'motion';
  files.set(id, stream);
  track.onended = () => reel.remove(id);
  note(stream.getAudioTracks().length ? '' : "Shared without sound. To include it, pick a tab and switch on its audio.");
  reel.add({ id, kind: 'tab', title: `${omnia.me.name}'s screen` });
}
$('pick-file').onclick = () => $('file').click();
$('file').onchange = e => { addFile(e.target.files[0]); e.target.value = ''; };
$('share-tab').onclick = shareTab;
if (!navigator.mediaDevices?.getDisplayMedia) $('share-tab').hidden = true;
if (!('captureStream' in HTMLMediaElement.prototype || 'mozCaptureStream' in HTMLMediaElement.prototype)) $('pick-file').hidden = true;
$('yours').hidden = $('pick-file').hidden && $('share-tab').hidden;
addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); document.body.classList.add('dropping'); } });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('dropping'); });
addEventListener('drop', e => {
  e.preventDefault();
  document.body.classList.remove('dropping');
  for (const f of e.dataTransfer.files) if (f.type.startsWith('video/') || /\.(mkv|mp4|webm|mov)$/i.test(f.name)) addFile(f);
});
const addShelf = i => SHELF[i] && reel.add({ kind: 'web', ...SHELF[i] });
SHELF.forEach((film, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.append(Object.assign(document.createElement('b'), { textContent: film.title }), Object.assign(document.createElement('span'), { textContent: clock(film.length) }));
  b.onclick = () => addShelf(i);
  $('shelf').append(b);
});

// ---------- controls on the page ----------
function drawQueue() {
  const row = (item, playing) => {
    const li = document.createElement('li');
    li.className = playing ? 'playing' : '';
    const title = Object.assign(document.createElement('b'), { textContent: item.title });
    const facts = [playing ? 'On now' : item.length ? clock(item.length) : '', item.who && 'from ' + item.who,
      item.kind === 'youtube' ? 'YouTube' : '', item.flat ? 'not in VR' : ''].filter(Boolean);
    li.append(title, Object.assign(document.createElement('small'), { textContent: facts.join(', ') }));
    const buttons = document.createElement('div');
    const button = (label, act) => buttons.append(Object.assign(document.createElement('button'), { type: 'button', className: 'plain', textContent: label, ariaLabel: `${label}: ${item.title}`, onclick: act }));
    if (!playing) {
      button('Play now', () => reel.start(item.id));
      if (reel.queue[0]?.id !== item.id) button('Play next', () => reel.playNext(item.id));
      button('Remove', () => reel.remove(item.id));
      li.append(buttons);
    }
    return li;
  };
  const { current, queue } = reel;
  $('list').replaceChildren(...(current ? [row(current, true)] : []), ...queue.map(i => row(i, false)));
  $('queued').textContent = queue.length || '';
}
const lengthNow = () => player?.length || reel.current?.length || null;
const seekable = () => Boolean(reel.current) && reel.current.kind !== 'tab';
let seeking = false;
function drawBar() {
  const item = reel.current, length = lengthNow(), at = Math.max(0, reel.position);
  $('now').textContent = item ? item.title : 'Nothing playing';
  $('clock').textContent = !item || item.kind === 'tab' ? '' : clock(at) + (length ? ' / ' + clock(length) : '');
  $('toggle').disabled = $('skip').disabled = !item;
  $('back').disabled = $('forward').disabled = !seekable();
  $('seek').disabled = !seekable() || !length;
  $('toggle').ariaLabel = reel.play.on ? 'Pause' : 'Play';
  $('toggle-icon').setAttribute('d', reel.play.on ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4l13 8-13 8z');
  if (!seeking) {
    const part = item && length ? clamp(at / length, 0, 1) : 0;
    $('seek').value = part * 1000;
    $('seek').style.setProperty('--fill', part * 100 + '%');
  }
}
setInterval(drawBar, 250);
const jump = by => { if (seekable()) reel.seek(clamp(reel.position + by, 0, (lengthNow() || 1e6) - 1)); };
$('toggle').onclick = () => reel.toggle();
$('back').onclick = () => jump(-10);
$('forward').onclick = () => jump(10);
$('skip').onclick = () => reel.skip();
$('seek').oninput = e => {
  seeking = true;
  e.target.style.setProperty('--fill', e.target.value / 10 + '%');
  $('clock').textContent = clock((e.target.value / 1000) * (lengthNow() || 0)) + ' / ' + clock(lengthNow() || 0);
};
$('seek').onchange = e => { seeking = false; if (lengthNow()) reel.seek((e.target.value / 1000) * lengthNow()); };
$('volume').oninput = e => setVolume(e.target.value / 100);
$('mute').onclick = () => setVolume(volume || 0.5, !muted);
setVolume(volume);

function openQueue(open = $('queue').hidden) {
  $('queue').hidden = !open;
  $('open-queue').ariaExpanded = String(open);
  if (open) $('link').focus(); else $('open-queue').focus();
}
$('open-queue').onclick = () => openQueue();
$('close-queue').onclick = () => openQueue(false);
$('queue').addEventListener('keydown', e => { if (e.key === 'Escape') openQueue(false); });

// fill the whole screen
function fill(on = !document.body.classList.contains('full')) {
  document.body.classList.toggle('full', on);
  $('full').ariaLabel = on ? 'Back to the cinema' : 'Fill my screen';
  if (on) document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen();
}
$('full').onclick = () => fill();
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) fill(false); });

// hide the controls while a film plays and nobody is touching anything
const dock = mountDock(omnia, { corner: 'top-left' });
dock.element.style.transition = 'opacity .35s';
let stirred = performance.now();
for (const type of ['pointermove', 'pointerdown', 'keydown']) addEventListener(type, () => { stirred = performance.now(); }, { capture: true, passive: true });
$('edge').addEventListener('pointerenter', () => { stirred = performance.now(); });
function rest(now) {
  const busy = !$('queue').hidden || $('bar').contains(document.activeElement) && document.activeElement.matches(':focus-visible') || dock.element.shadowRoot.activeElement;
  const idle = inside && reel.play.on && reel.current && !needsClick && !busy && now - stirred > 3500;
  if (idle === document.body.classList.contains('idle')) return;
  document.body.classList.toggle('idle', idle);
  dock.element.style.opacity = idle ? 0 : '';
}

// ---------- the room ----------
const canvas = $('view');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch { /* no 3D */ }
const scene = new THREE.Scene();
const rig = new THREE.Group();
const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 80);
rig.add(camera);
scene.add(rig);
const exits = [omnia.lobby, omnia.from].filter((w, i, all) => w && w.id !== omnia.world.id && all.findIndex(o => o?.id === w.id) === i)
  .map(w => ({ color: '#ffc83d', ...w, author: w.author || (w.lobby ? 'everyone' : 'a friend') }));
const theatre = buildTheatre(scene, exits);
document.fonts.load('900 40px Overpass').then(() => theatre.doors.forEach(d => d.redraw()), () => {});

// ---------- everyone else ----------
const others = new Map();
function see(p) {
  const s = p.state || {};
  if (![s.x, s.y, s.z].every(Number.isFinite)) return; // still at the door
  let o = others.get(p.id);
  const at = { x: clamp(s.x, -12, 12), y: clamp(s.y, -1, 6), z: clamp(s.z, -14, 14), turn: Number.isFinite(s.r) ? s.r : 0, move: MOVES[s.m] || '' };
  if (!o) {
    o = { avatar: buildAvatar(scene, $('tags')), label: buildLabel(scene), ...at, speed: 0 };
    o.avatar.group.scale.setScalar(0.8);
    others.set(p.id, o);
  }
  o.to = at; o.person = p; o.seat = Number.isInteger(s.s) ? s.s : null;
  if (o.dressed !== p.name + p.color) { o.avatar.dress(p); o.dressed = p.name + p.color; }
  // Sat down before hearing who was already there: the newcomer moves along. Picked at random, in case both are new.
  if (me.seat && o.seat === me.seat.id && performance.now() - satAt < 15000) { me.seat = null; sit(freeSeats()[Math.floor(Math.random() * 3)]); }
}
function forget(id) { const o = others.get(id); o?.avatar.remove(); o?.label.remove(); others.delete(id); }
omnia.on('chat', m => { const o = others.get(m.id); o?.avatar.speak(m.text); o?.label.speak(m.text); });

// ---------- sitting and walking ----------
const taken = id => [...others.values()].some(o => o.seat === id);
let satAt = 0;
const eyeLevel = () => (me.seat ? 1.3 : 1.55);
function sit(seat) {
  if (!seat || taken(seat.id)) { if (seat) toast('Someone is sitting there'); return; }
  satAt = performance.now();
  Object.assign(me, { seat, x: seat.x, y: seat.y, z: seat.z - 0.1, yaw: 0 });
  me.yaw = Math.atan2(me.x - SCREEN.x, me.z - SCREEN.z) * 0.8;
  me.pitch = Math.atan2(SCREEN.y - 0.4 - me.y - 1.3, me.z - SCREEN.z);
  if (vr?.active) vr.place({ ...me, seated: true });
}
/** Best first: near friends, then the middle. */
function freeSeats() {
  const friends = [...others.values()].filter(o => o.seat !== null).map(o => theatre.seats[o.seat]).filter(Boolean);
  const cost = s => {
    const near = friends.length ? Math.min(...friends.map(f => Math.hypot(f.x - s.x, (f.z - s.z) * 1.6))) : 0;
    return near * 3 + Math.abs(s.x) + Math.abs(s.row - 2) * 1.2;
  };
  return theatre.seats.filter(s => !taken(s.id)).sort((a, b) => cost(a) - cost(b));
}

const keys = new Set();
addEventListener('keydown', e => {
  if (!inside || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
  const on = e.target instanceof Element ? e.target : document.body;
  if (on.closest('input') || (on.closest('button, a') && ['Space', 'Enter'].includes(e.code))) return;
  if (e.code === 'Enter') { e.preventDefault(); keys.clear(); if (document.body.classList.contains('full')) fill(false); dock.openChat(); return; }
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (!e.repeat) {
    if (e.code === 'Space') reel.toggle();
    if (e.code === 'KeyF') fill();
    if (e.code === 'KeyM') $('mute').click();
    if (e.code === 'KeyQ') { e.preventDefault(); openQueue(); return; }
    if (e.code === 'Escape' && document.body.classList.contains('full')) fill(false);
  }
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

const stick = { id: null, x: 0, y: 0, dx: 0, dy: 0 }, drag = { id: null, x: 0, y: 0, far: 0 };
const ray = new THREE.Raycaster(), spot = new THREE.Vector2();
function pointed(e) {
  spot.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
  ray.setFromCamera(spot, camera);
  const hit = ray.intersectObjects(theatre.seatMeshes)[0];
  return hit ? theatre.seats[hit.instanceId] : null;
}
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId);
  document.activeElement?.blur();
  if (needsClick) { needsClick = false; player?.play(); }
  Object.assign(drag, { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 });
  if (e.pointerType === 'touch' && e.clientX < innerWidth / 2 && stick.id === null) Object.assign(stick, { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
});
canvas.addEventListener('pointermove', e => {
  if (drag.id === null) { if (e.pointerType === 'mouse') { const s = pointed(e); theatre.lift(s && s !== me.seat ? s.id : null); canvas.style.cursor = s ? 'pointer' : ''; } return; }
  if (e.pointerId === drag.id) drag.far += Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
  if (e.pointerId === stick.id) {
    const dx = (e.clientX - stick.x) / 55, dy = (e.clientY - stick.y) / 55, k = Math.max(1, Math.hypot(dx, dy));
    if (Math.hypot(dx, dy) > 0.2) { stick.dx = dx / k; stick.dy = dy / k; }
  } else if (e.pointerId === drag.id) {
    const speed = 0.0042 * (camera.fov / 55);
    me.yaw += (e.clientX - drag.x) * speed;
    me.pitch = clamp(me.pitch + (e.clientY - drag.y) * speed, -1.2, 1.2);
  }
  if (e.pointerId === drag.id) { drag.x = e.clientX; drag.y = e.clientY; }
});
const release = e => {
  if (e.type === 'pointerup' && e.pointerId === drag.id && drag.far < 8) { const s = pointed(e); if (s && s !== me.seat) sit(s); }
  if (e.pointerId === stick.id) Object.assign(stick, { id: null, dx: 0, dy: 0 });
  if (e.pointerId === drag.id) drag.id = null;
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
let zoom = 55;
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom = clamp(zoom + e.deltaY * 0.02, 22, 75); }, { passive: false });

let leaving = false;
async function leaveTo(world) {
  if (leaving) return;
  leaving = true;
  if (vr?.active) await vr.leave();
  if (!omnia.travel(world)) leaving = false;
}
/** Moves you by a step, minding seats, stairs and doors. Returns where you end up. */
function walk(dx, dz) {
  const to = { x: me.x + dx, z: me.z + dz };
  theatre.keepIn(me, to);
  me.x = to.x; me.z = to.z;
  for (const d of theatre.doors) if (me.z > 12.1 && Math.abs(me.x - d.x) < 1.2) leaveTo(d.world);
}
function stand() {
  if (!me.seat) return;
  me.seat = null;
  me.z -= 0.75; // up, and into the legroom in front
}

// ---------- VR ----------
let vr = null;
if (renderer) {
  vr = setupVR({
    renderer, scene, camera, rig, theatre,
    status: () => {
      const item = reel.current, length = lengthNow(), at = Math.max(0, reel.position);
      return {
        title: item?.title ?? '', next: reel.queue[0]?.title ?? '', on: reel.play.on, length: seekable() && length ? length : null,
        fraction: length ? Math.round(clamp(at / length, 0, 1) * 200) / 200 : 0, clock: !item || item.kind === 'tab' ? '' : clock(at) + (length ? ' / ' + clock(length) : ''),
        volume: muted ? 0 : Math.round(volume * 10), shelf: SHELF.map(f => f.title),
      };
    },
    actions: {
      toggle: () => reel.toggle(), back: () => jump(-10), forward: () => jump(10), skip: () => reel.skip(),
      seek: part => { if (lengthNow()) reel.seek(part * lengthNow()); },
      quieter: () => setVolume(Math.max(0, Math.round(volume * 10 - 1) / 10)), louder: () => setVolume(Math.min(1, Math.round(volume * 10 + 1) / 10)),
      shelf: addShelf, sit, leave: leaveTo,
    },
    onStart() { if (document.body.classList.contains('full')) fill(false); vr.place({ ...me, yaw: me.seat ? me.yaw : 0, seated: Boolean(me.seat) }); $('vr').textContent = 'Leave VR'; },
    onEnd() { $('vr').textContent = 'VR'; rig.rotation.set(0, 0, 0); camera.quaternion.identity(); fitted = sized = ''; },
  });
  vr.supported().then(yes => { $('vr').hidden = !yes; });
  $('vr').onclick = () => (vr.active ? vr.leave() : vr.enter().catch(err => toast("VR didn't start. " + err.message)));
}

// ---------- each frame ----------
function whatToShow() {
  const item = reel.current;
  if (!item) return { card: { house: true, lines: ['Add a video to raise the curtain'] } };
  if (problem) return { card: { title: item.title, lines: [problem] } };
  if (needsClick) return { card: { title: item.title, lines: ['Click anywhere to start the sound and picture'] } };
  if (reel.position < 0) return { card: { title: item.title, count: Math.max(1, Math.ceil(-reel.position)), sweep: 1 - (-reel.position % 1 || 1) } };
  if (player?.video) return { video: player.video };
  if (player && (item.kind === 'youtube' || item.flat)) {
    if (!vr?.active) return { hole: true };
    return { card: { title: item.title, lines: ["VR can't show this one, though you may hear it.", 'Someone on a computer can press', '"Share a tab or window" to show it here.'] } };
  }
  return { card: { title: item.title, lines: [item.owner && !player ? `Waiting for ${item.who || 'its owner'} to start sharing` : 'Loading'] } };
}

let fitted = '', sized = '', aside = 0;
function fit(dt) {
  // With the queue open, slide the view over so the screen sits in the space that's left.
  const want = $('queue').hidden || innerWidth < 820 ? 0 : 372;
  aside += (want - aside) * (1 - Math.exp(-dt * 8));
  if (Math.abs(want - aside) < 0.5) aside = want;
  const key = [innerWidth, innerHeight, zoom, aside].join();
  if (key === fitted) return;
  fitted = key;
  const size = [innerWidth, innerHeight, devicePixelRatio].join();
  if (size !== sized) {
    sized = size;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight, false);
  }
  camera.aspect = innerWidth / Math.max(1, innerHeight);
  // Where there's little width, widen the view until the screen still fits across it.
  const room = (innerWidth - aside) / Math.max(1, innerHeight);
  camera.fov = room < 1.3 ? Math.min(95, zoom * (1.3 / room) ** 0.85) : zoom;
  camera.setViewOffset(innerWidth, innerHeight, aside / 2, 0, innerWidth, innerHeight);
  camera.updateProjectionMatrix();
}

let last = performance.now(), told = '';
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05), time = now / 1000;
  last = now;
  const inVR = vr.active;
  rest(now);
  if (!inVR) fit(dt);

  const held = (...codes) => codes.some(c => keys.has(c));
  if (inside && !leaving) {
    if (inVR) {
      const step = vr.sticks(dt);
      if (step.x || step.z) {
        if (me.seat) { me.seat = null; vr.place({ x: me.x, y: floorAt(me.z - 0.75), z: me.z - 0.75, yaw: Math.atan2(-vr.facing.x, -vr.facing.z) }); }
        const from = { x: me.x, z: me.z };
        walk(step.x, step.z);
        rig.position.x += me.x - from.x; rig.position.z += me.z - from.z;
      }
    } else {
      let f = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown') - stick.dy, r = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft') + stick.dx;
      const size = Math.hypot(f, r);
      if (size > 0.1) {
        stand();
        const speed = (held('ShiftLeft', 'ShiftRight') ? 6 : 3.4) * dt / Math.max(1, size), s = Math.sin(me.yaw), c = Math.cos(me.yaw);
        walk((-s * f + c * r) * speed, (-c * f - s * r) * speed);
      }
    }
  }
  const floor = me.seat ? me.seat.y : floorAt(me.z);
  const rise = (floor - me.y) * (1 - Math.exp(-dt * 10));
  me.y += rise;

  if (inVR) {
    if (!me.seat) rig.position.y += rise;
    vr.update(dt);
    if (!me.seat) { me.x = clamp(vr.head.x, -9.2, 9.2); me.z = clamp(vr.head.z, -10, 12.8); }
    me.yaw = Math.atan2(-vr.facing.x, -vr.facing.z);
  } else {
    rig.position.set(me.x, me.y, me.z);
    camera.position.set(0, eyeLevel(), 0);
    camera.rotation.set(me.pitch, me.yaw, 0, 'YXZ');
    if (!inside) { rig.position.set(0, 2.7, 10); camera.rotation.set(0.05, Math.sin(time * 0.15) * 0.25, 0, 'YXZ'); }
  }
  scene.updateMatrixWorld();

  const view = whatToShow();
  theatre.show(view);
  const mood = !reel.current ? 'empty' : reel.play.on ? 'playing' : 'paused';
  theatre.update(dt, time, mood, view, reel.current?.title, reel.queue[0]?.title);

  stage.classList.toggle('shown', Boolean(view.hole));
  if (view.hole && !inVR) {
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    alignStage($('flat'), stage, camera, innerWidth, innerHeight, aside / 2);
  }

  $('tags').classList.toggle('quiet', mood === 'playing' && Boolean(me.seat));
  $('tags').hidden = inVR || !inside;
  for (const o of others.values()) {
    const k = 1 - Math.exp(-dt * 10), far = Math.hypot(o.to.x - o.x, o.to.z - o.z) > 4, { x, z } = o;
    for (const axis of ['x', 'y', 'z']) o[axis] += (o.to[axis] - o[axis]) * (far ? 1 : k);
    const turn = o.to.turn - o.turn;
    o.turn += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
    if (dt > 0) o.speed += ((far ? 0 : Math.hypot(o.x - x, o.z - z) / dt) - o.speed) * 0.25;
    o.avatar.group.position.set(o.x, o.y + (o.to.move === 'sit' ? 0.42 : 0), o.z);
    o.avatar.group.rotation.y = o.turn;
    o.avatar.animate(dt, time, o.speed, false, o.to.move);
    if (inVR) {
      o.label.draw(o.person.name);
      o.label.sprite.position.set(o.x, o.y + 1.95, o.z);
    } else o.avatar.placeTag(camera, innerWidth, innerHeight);
    o.label.sprite.visible = inVR && (mood !== 'playing' || o.label.talking);
  }

  renderer.render(scene, camera);

  if (inside) {
    const round = n => Math.round(n * 100) / 100;
    const state = { x: round(me.x), y: round(me.y), z: round(me.z), r: round(me.yaw + Math.PI), m: me.seat ? 3 : 0, s: me.seat ? me.seat.id : null, c: visit };
    const text = JSON.stringify(state);
    if (text !== told) { told = text; omnia.set(state); }
  }
}
for (const p of omnia.here.values()) see(p);
drawQueue();
drawBar();

if (renderer) renderer.setAnimationLoop(frame);
else { // No 3D in this browser: the film fills the page instead.
  document.body.classList.add('full');
  $('full').hidden = true;
}

// ---------- the door ----------
const hello = $('hello');
$('who').hidden = omnia.known;
$('name').value = omnia.me.name;
const programme = () => {
  if (reel.current && !inside) $('programme').textContent = `On now: ${reel.current.title}. You'll join at the same moment as everyone else.`;
};
reel.onChange(programme);
// The browser only allows sound after a click, so everyone comes in through this button.
function enter(how) {
  if (inside) return;
  if (!omnia.known) omnia.setMe({ name: $('name').value });
  inside = true;
  if (how === 'stand') Object.assign(me, { x: 0, z: 9.5, yaw: 0, pitch: 0.05 }); else sit(freeSeats()[0]);
  load();
  if (!reel.current) openQueue(true);
}
hello.addEventListener('submit', e => enter(e.submitter?.value));
hello.addEventListener('close', () => enter('sit')); // Escape
hello.showModal();
