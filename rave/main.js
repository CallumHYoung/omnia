// The Dome: puts the DJ line, the music, the show and everyone's avatars together.
import * as THREE from '../lobby/vendor/three.js';
import { join } from '../kit/omnia.js';
import { mountDock } from '../kit/dock.js';
import { MOVES } from '../lobby/avatar.js';
import { buildDoor } from '../lobby/island.js';
import { youtubeId } from '../cinema/reel.js';
import { openWeb, openFile, openTab, openStream, openYouTube, keepTime, inspect } from '../cinema/players.js';
import { Line } from './line.js';
import { Ears } from './ears.js';
import { TRACKS, cueSheet } from './music.js';
import { openHouse, houseSet, track, nudge } from './house.js';
import { buildShow, ROOMS, SCREEN } from './show.js';
import { buildGlow } from './glow.js';
import { FLOOR } from './figures.js';
import { buildRaver, tick } from './raver.js';
import { DANCES, STEPS } from './dances.js';
import { ACT } from './moves.js';
import { whenUpdated } from './fresh.js';
import { SLOTS, READY, outfit, wear, fold, unfold, surprise } from './wardrobe.js';
import { buildMirror } from './mirror.js';
import { canHear, listenIn, watch, SmoothClock, pack, unpack, follow } from './hear.js';

const $ = id => document.getElementById(id);
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const clock = s => { s = Math.max(0, Math.floor(s)); const m = Math.floor(s / 60), h = Math.floor(m / 60), two = n => String(n).padStart(2, '0'); return h ? `${h}:${two(m % 60)}:${two(s % 60)}` : `${m}:${two(s % 60)}`; };
const make = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const memory = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };

const omnia = await join();
const visit = Math.random().toString(36).slice(2, 14);
const me = { x: 0, y: 0, z: 13.5, yaw: 0, pitch: 0.2, face: 0, vy: 0, act: null }; // yaw: where you look. face: where your body points.
let inside = false, cheeringUntil = 0;
let toastTimer;
function toast(words, ms = 3600) { $('toast').textContent = words; $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), ms); }

// ---------- the line ----------
const line = new Line({ me: visit, name: () => omnia.me.name, send: (data, id) => omnia.send(data, id) });
const { reel } = line;
const visitOf = p => (typeof p?.state?.c === 'string' ? p.state.c : null);
const djHere = () => line.myTurn || [...omnia.here.values()].some(p => visitOf(p) === line.set?.dj);

// What the DJ's own buttons do. Only the DJ's messages count.
let cue = null; // { id, section, pos, bpm, phase }
const cleanCue = c => (c && typeof c === 'object' && ['break', 'build', 'drop', null].includes(c.section) && [c.pos, c.bpm, c.phase].every(Number.isFinite) && c.bpm >= 60 && c.bpm <= 200
  ? { id: String(c.id).slice(0, 40), section: c.section, pos: c.pos, bpm: c.bpm, phase: c.phase } : null);
omnia.on('message', ({ from, data }) => {
  if (data?.t === 'fx' || data?.t === 'cue') {
    if (!line.set || visitOf(from) !== line.set.dj) return;
    if (data.t === 'fx') fire(data.k); else takeCue(cleanCue(data.cue));
  } else if (data?.t === 'heard') {
    const h = unpack(data), now = performance.now();
    if (!h || h.id !== line.set?.id || (heard && heard.from !== from.id && now - heard.got < 3000 && visitOf(from) !== line.set.dj)) return;
    heard = Object.assign(h, { from: from.id, got: now });
  } else reel.receive(data);
});
omnia.on('join', p => { reel.greet(p.id); see(p); if (line.myTurn && cue) setTimeout(() => omnia.send({ t: 'cue', cue }, p.id), 800); });
omnia.on('change', p => see(p));
omnia.on('leave', p => {
  if (!p) return;
  forget(p.id);
  const gone = visitOf(p);
  // Connections blip. Only give up someone's place if they're still away after a while.
  if (gone) setTimeout(() => { if (![...omnia.here.values()].some(o => visitOf(o) === gone)) line.left(gone); }, 12000);
});

const files = new Map(), streams = new Map(), pictures = new Map(); // pictures: a YouTube player's picture, from whoever is listening
omnia.on('stream', ({ stream, info }) => {
  if (!info?.item) return;
  if (info.picture) { pictures.set(String(info.item), watch(stream)); return; }
  streams.set(String(info.item), stream);
  if (line.set?.id === info.item && !player?.owned) { closePlayer(); load(); }
});

// ---------- sound ----------
let audio = null, ears = null, out = null, tapped = null;
let volume = clamp(Number(memory.get('omnia:rave:volume') ?? 0.8), 0, 1), muted = false;
const loud = () => (muted ? 0 : volume);
function setVolume(value, mute = value === 0) {
  volume = value; muted = mute; memory.set('omnia:rave:volume', String(volume));
  if (out) out.gain.setTargetAtTime(loud(), audio.currentTime, 0.02);
  setPlayerVolume();
  $('volume').value = loud() * 100; $('volume').style.setProperty('--fill', loud() * 100 + '%'); $('mute').ariaPressed = String(muted);
}
/** While we listen in on this tab, silence would leave the lights deaf too. So mute only goes down to barely there. */
function setPlayerVolume() {
  if (!player || player.routed) return;
  const v = hearing() ? Math.max(0.01, loud()) : loud();
  player.volume(v);
  if (!tap) return;
  // Undo the volume for the lights. The sound reaches them a moment after the change, so never turn them up early.
  const g = tap.gain.gain, want = 1 / Math.max(0.01, v), now = audio.currentTime;
  if (want === tap.want) return;
  g.cancelScheduledValues(now);
  if (want < (tap.want ?? 1)) g.setValueAtTime(want, now); else g.setValueAtTime(want, now + 0.4);
  tap.want = want;
}
/** Let the lights hear a live stream, without playing it a second time. */
function listenTo(stream) {
  tapped?.disconnect(); tapped = null;
  if (!stream?.getAudioTracks().length) return;
  tapped = audio.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
  tapped.connect(ears.sharp);
}

// ---------- what's playing ----------
const stage = $('stage');
let player = null, playingId = null, problem = '', timing = {}, needsClick = false;
/** The house DJ looks like a reel that never stops, so the same time-keeping works. */
const house = { play: { on: true }, current: { kind: 'house' }, get position() { return houseSet().position; } };
const setNow = () => line.set ?? { id: 'house-' + houseSet().id, kind: 'house', src: houseSet().id, title: TRACKS[houseSet().id].title, room: houseSet().id, house: true };
const clockNow = () => (line.set ? reel : house);

// ---------- listening in on YouTube ----------
let tap = null, heard = null, asking = false; // tap: this page is listening. heard: what someone else's page hears.
const sealed = item => Boolean(item && (item.kind === 'youtube' || item.flat));
const hearing = () => Boolean(tap && sealed(line.set));
const following = () => !hearing() && sealed(line.set) && heard?.id === line.set.id && performance.now() - heard.got < 4000;
/** Has to come straight from a click, because the browser asks first. */
async function letLightsHear() {
  if (tap || asking || !canHear || !audio) return Boolean(tap);
  asking = true;
  const got = await listenIn(stage, () => { tap?.gain.disconnect(); tap = null; if (casting) { casting = null; omnia.stream(null); } setPlayerVolume(); toast("The lights stopped listening. Press 'Let the lights hear it' to start again.", 6000); });
  asking = false;
  if (!got) return false;
  if (got.silent) { toast("That came without sound. Try again and leave 'Also share tab audio' on.", 8000); return false; }
  const gain = audio.createGain(); audio.createMediaStreamSource(got.sound).connect(gain).connect(ears.sharp);
  tap = { ...got, gain };
  if (hearing()) { ears.forget(); cue = null; setPlayerVolume(); }
  castPicture();
  return true;
}
let casting = null;
/** Everyone else has the video too, but only the page that's listening can lift its picture out. Pass it on for their domes. */
function castPicture() {
  const id = hearing() && tap.picture ? line.set.id : null;
  if (id === casting) return;
  casting = id;
  omnia.stream(id ? new MediaStream([tap.picture]) : null, id ? { item: id, picture: true } : null);
}
/** Stop listening once nothing in the line needs it. */
function doneListening() {
  if (!tap || asking || sealed(line.set) || line.waiting.some(sealed)) return;
  tap.gain.disconnect(); tap.stop(); tap = null; castPicture();
}

function closePlayer() { player?.close(); tapped?.disconnect(); tapped = null; player = null; playingId = null; problem = ''; timing = {}; needsClick = false; }
function load() {
  if (!inside) return;
  const item = setNow();
  if (item.id !== playingId) {
    closePlayer();
    for (const [id, thing] of files) if (reel.items.get(id)?.gone) { stopTracks(thing); files.delete(id); }
    for (const m of [streams, pictures]) for (const id of m.keys()) if (reel.items.get(id)?.gone) m.delete(id);
    ears.forget(); heard = heard?.id === item.id ? heard : null; media = new SmoothClock();
    if (cue?.id !== item.id) cue = null;
  }
  if (player || problem) return;
  playingId = item.id;
  const now = () => playingId === item.id;
  const shared = {
    stage,
    blocked: () => { if (now()) needsClick = true; },
    ended: () => { if (now()) reel.ended(item.id); },
    failed: why => { if (now()) { problem = why; toast(why, 9000); if (line.myTurn) setTimeout(() => { if (problem && line.set?.id === item.id) line.passOn(); }, 6000); } },
    notice: words => { if (now()) toast(words, 9000); },
    broadcast: stream => { omnia.stream(stream, { item: item.id }); if (stream && now()) listenTo(stream); },
  };
  const own = files.get(item.id);
  if (item.kind === 'house') { player = openHouse(item.src, audio, ears.input); player.routed = true; if (item.house) track(houseSet().next); }
  else if (item.kind === 'youtube') player = openYouTube(item, shared);
  else if (item.kind === 'web') {
    player = openWeb(item, shared);
    if (!item.flat) { audio.createMediaElementSource(player.element).connect(ears.input); player.volume(1); player.routed = true; }
  } else if (own) { player = item.kind === 'file' ? openFile(item, own, shared) : openTab(item, own, shared); player.owned = true; }
  else if (item.owner === visit) problem = 'That file is no longer open here.';
  else if (streams.has(item.id)) { const s = streams.get(item.id); player = openStream(item, s, shared); listenTo(s); }
  castPicture(); setPlayerVolume();
}
setInterval(() => {
  load();
  if (!player) return;
  keepTime(player, clockNow(), timing);
  if (!line.set) return;
  if (player.owned && !player.live && player.length && !line.set.length) reel.setLength(playingId, player.length);
  if (!player.live && player.length && reel.play.on && reel.position > player.length + 1) reel.ended(playingId);
}, 200);

/** Nothing here can hear YouTube or a locked-down site, so the show runs on a steady beat and the DJ's buttons. */
function byHand(position) {
  const bpm = cue?.bpm ?? 126, B = 60 / bpm, beat = (position - (cue?.phase ?? 0)) / B;
  let parts = [['groove', 32], ['break', 16], ['build', 16], ['drop', 32]], from = 0;
  if (cue?.section && position >= cue.pos - 0.5) {
    from = Math.round((cue.pos - (cue.phase ?? 0)) / B);
    parts = { build: [['build', 64], ['groove', 1e6]], drop: [['drop', 64], ['groove', 1e6]], break: [['break', 1e6]] }[cue.section];
  } else from = Math.floor(beat / 96) * 96;
  const sections = [];
  for (const [name, n] of parts) { sections.push({ name, from, to: from + n }); from += n; }
  return { bpm, position: beat * B, sections };
}
const deaf = () => sealed(line.set) && !hearing() && !following();
let media = new SmoothClock(), mediaNow = 0;
function sheetNow() {
  const item = setNow(), position = clockNow().position;
  if (item.kind === 'house') return player?.sheet && !player.waiting ? { ...player.sheet, position: Math.max(0, player.time - (audio.outputLatency || 0)) } : null;
  if (following()) return follow(heard, mediaNow);
  return deaf() ? byHand(position) : null;
}
function takeCue(next) {
  if (!next || next.id !== line.set?.id) return;
  const pressed = next.section && (next.pos !== cue?.pos || next.section !== cue?.section);
  cue = next;
  if (!pressed || !show || !ears) return;
  if (line.set.kind === 'house') { if (next.section === 'drop') { show.fx.flames(16); show.fx.fireworks(8); show.fx.smoke(); } }
  else if (!deaf()) ears.listener.force(next.section);
}
const FX = [['flames', 'Flames'], ['sparks', 'Sparks'], ['smoke', 'Smoke'], ['fireworks', 'Fireworks'], ['confetti', 'Confetti']];
const lastFx = new Map();
function fire(kind) {
  const now = performance.now();
  if (!show || !FX.some(([k]) => k === kind) || now - (lastFx.get(kind) ?? -1e9) < 350) return;
  lastFx.set(kind, now); show.fx[kind]();
}

// ---------- stepping up ----------
const note = words => { $('note').textContent = words; };
let pick = null, chosen = memory.get('omnia:rave:room');
if (!ROOMS[chosen]) chosen = 'foundry';
const setPick = (p, words) => { pick = p; note(words ?? (p ? `Ready: ${p.title}` : '')); $('join-line').disabled = !p; for (const b of $('tracks').children) b.ariaPressed = String(p?.kind === 'house' && p.src === b.dataset.id); };
async function useLink(link) {
  link = link.trim();
  if (!link) return;
  const id = youtubeId(link);
  if (id) {
    let title = 'YouTube video';
    try {
      const res = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id));
      if (res.ok) title = (await res.json()).title || title;
      else if ([400, 404].includes(res.status)) return note("YouTube can't find that video.");
      else if ([401, 403].includes(res.status)) return note('That video is private, or can only be watched on YouTube.');
    } catch { /* the title is only a nicety */ }
    return setPick({ kind: 'youtube', src: id, title }, canHear ? `Ready: ${title}. When you join, your browser asks to share this tab. Allow it, and the lights and the dome follow the video.` : `Ready: ${title}. The lights can only listen in Chrome or Edge on a computer. Someone here using one can switch it on, or you can tap the beat yourself.`);
  }
  let url;
  try { url = new URL(/^[a-z]+:\/\//i.test(link) ? link : 'https://' + link); } catch { return note("That doesn't look like a link."); }
  if (url.protocol !== 'https:') return note('The link has to start with https://');
  if (/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(url.hostname)) return note('Use the link to one video, not a channel or playlist.');
  note('Checking the link...');
  let found;
  try { found = await inspect(url.href); } catch { return note('No video plays from that link. It needs to go straight to a video file, like one ending in .mp4. For other sites, share a tab.'); }
  let title = url.pathname.split('/').pop() || url.hostname;
  try { title = decodeURIComponent(title); } catch {}
  setPick({ kind: 'web', src: url.href, title: title.replace(/(\.(webm|mp4|m4v|mov|ogv|ogg|mp3|wav|m4a|vp9|vp8|av1|h264|\d{3,4}p))+$/i, '').replace(/[_+]+/g, ' ') || url.hostname, ...found });
}
$('use-link').onclick = () => useLink($('link').value);
$('link').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); useLink(e.target.value); } };
const useFile = file => { if (file) setPick({ kind: 'file', title: file.name.replace(/\.\w{2,4}$/, ''), thing: file }); };
$('pick-file').onclick = () => $('file').click();
$('file').onchange = e => { useFile(e.target.files[0]); e.target.value = ''; };
const stopTracks = thing => { if (thing instanceof MediaStream) for (const t of thing.getTracks()) t.stop(); };
$('share-tab').onclick = async () => {
  let stream;
  try { stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30, width: { max: 1920 }, height: { max: 1080 } }, audio: true }); } catch (err) { if (err.name !== 'NotAllowedError') note("Sharing didn't start. Try Chrome or Edge on a computer."); return; }
  stream.getVideoTracks()[0].contentHint = 'motion';
  setPick({ kind: 'tab', title: `${omnia.me.name}'s tab`, thing: stream }, stream.getAudioTracks().length ? 'Ready: your tab. Press play in it when your turn starts.' : "Shared without sound, so nobody will hear it. Pick a tab and switch on its audio.");
};
if (!navigator.mediaDevices?.getDisplayMedia) $('share-tab').hidden = true;
if (!('captureStream' in HTMLMediaElement.prototype || 'mozCaptureStream' in HTMLMediaElement.prototype)) $('pick-file').hidden = true;
for (const [id, t] of Object.entries(TRACKS)) $('tracks').append(make('button', { type: 'button', textContent: t.title, title: `House track, ${t.style}`, ariaPressed: 'false', onclick: () => setPick({ kind: 'house', src: id, title: t.title }) }));
[...$('tracks').children].forEach((b, i) => { b.dataset.id = Object.keys(TRACKS)[i]; });
for (const [id, r] of Object.entries(ROOMS)) {
  const input = make('input', { type: 'radio', name: 'room', value: id, checked: id === chosen, onchange: () => { chosen = id; memory.set('omnia:rave:room', id); if (line.mine) line.changeRoom(id); } });
  const picture = make('i', {}); picture.style.backgroundImage = `url(rooms/${id}.jpg)`;
  $('rooms').append(make('label', {}, input, picture, make('span', {}, make('b', { textContent: r.name }), make('small', { textContent: r.blurb }))));
  $('live-room').append(make('option', { value: id, textContent: r.name }));
}
$('step').onsubmit = async e => {
  e.preventDefault();
  if (!pick || asking) return;
  if (sealed(pick)) await letLightsHear();
  if (!pick) return;
  const { thing, ...rest } = pick, item = line.stepUp({ ...rest, room: chosen });
  if (!item) return note("That didn't join the line. Try another one.");
  if (thing) { files.set(item.id, thing); if (thing instanceof MediaStream) thing.getVideoTracks()[0].onended = () => (line.set?.id === item.id ? line.passOn() : reel.remove(item.id)); if (playingId === item.id) closePlayer(); load(); }
  $('link').value = ''; setPick(null, '');
  if (line.myTurn) openPanel(false); else toast(line.place === 1 ? "You're up next" : `You're number ${line.place} in line`);
};
$('leave-line').onclick = () => line.stepDown();
addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); document.body.classList.add('dropping'); } });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('dropping'); });
addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('dropping'); if (!inside) return; openPanel(true); useFile([...e.dataTransfer.files].find(f => /^(video|audio)\//.test(f.type) || /\.(mkv|mp4|webm|mov|mp3)$/i.test(f.name))); });

// ---------- the page ----------
function drawLine() {
  const row = (item, label, playing) => { const li = make('li', { className: playing ? 'playing' : '' }, make('b', { textContent: label }), make('strong', { textContent: item.dj === visit ? 'You' : item.who || 'Someone' }), make('small', { textContent: `${item.title}, in ${ROOMS[item.room].name}` })); return li; };
  $('line').replaceChildren(...(line.set ? [row(line.set, '▶', true)] : []), ...line.waiting.map((w, i) => row(w, String(i + 1))));
  $('nobody').hidden = Boolean(line.set || line.waiting.length);
  $('count').textContent = line.waiting.length || '';
  $('step').classList.toggle('waiting', Boolean(line.mine)); $('leave-line').hidden = !line.mine;
  $('step-title').textContent = line.mine ? `You're number ${line.place}` : line.myTurn ? 'Line up again' : 'Take a turn';
  $('join-line').textContent = line.mine ? 'Change my pick' : line.set ? 'Join the line' : 'Step up now';
}
const votes = () => [...omnia.here.values()].filter(p => visitOf(p) !== line.set?.dj && p.state?.k === line.set?.id).length + (voted === line.set?.id ? 1 : 0);
let voted = null;
function drawBar() {
  const item = setNow(), length = player?.length || item.length || null, at = Math.max(0, clockNow().position), mine = line.myTurn;
  $('who-now').textContent = item.house ? 'House DJ' : mine ? 'You have the booth' : item.who || 'Someone';
  $('now').textContent = problem || (line.set && reel.position < 0 ? `${item.title}, starting` : item.title);
  $('clock').textContent = item.kind === 'tab' ? '' : clock(at) + (length ? ' / ' + clock(length) : '');
  $('along').style.transform = `scaleX(${length ? clamp(at / length, 0, 1) : 0})`;
  $('decks').hidden = !inside || !mine;
  $('pause').textContent = reel.play.on ? 'Pause' : 'Play';
  if (mine) {
    $('decks-note').textContent = item.kind === 'house' ? 'The lights already know this one. Add your own fire on top.' : deaf() ? (canHear ? "The lights can't hear this yet. Let them listen, or tap the beat and call the drops yourself." : "The lights can't hear this one. Tap along to set the beat, then call the drops.") : 'The lights are listening. Press Build or Drop to overrule them.';
    if (document.activeElement !== $('live-room')) $('live-room').value = item.room;
  }
  $('tap').hidden = !deaf();
  $('hear').hidden = !(inside && canHear && deaf());
  const crowd = omnia.here.size - (djHere() && !mine ? 1 : 0) + (mine ? 0 : 1), canSkip = line.set && !mine;
  $('vote').hidden = !canSkip;
  if (canSkip) {
    $('vote').textContent = djHere() ? `Skip ${votes()}/${Math.floor(crowd / 2) + 1}` : 'Skip'; $('vote').ariaPressed = String(voted === line.set.id);
    if (djHere() && votes() > crowd / 2) line.passOn();
  }
}
setInterval(drawBar, 250);
$('vote').onclick = () => { if (!line.set) return; if (!djHere()) line.passOn(); else voted = voted === line.set.id ? null : line.set.id; drawBar(); };

let hadTurn = false;
reel.onChange(why => {
  if (inside) {
    if (why.act === 'added' && !why.mine) toast(`${why.who || 'Someone'} joined the line`);
    if (['skipped', 'ended', 'left', 'started'].includes(why.act)) voted = null;
    if (line.myTurn && !hadTurn) { hadTurn = true; Object.assign(me, { x: 0, z: 0.25, yaw: 0, pitch: 0.12, face: 0, vy: 0, act: null }); toast('The booth is yours', 5000); openPanel(false); }
    else if (!line.myTurn && hadTurn) { hadTurn = false; Object.assign(me, { x: 0, z: 7.5, yaw: 0, face: 0, act: null }); toast(line.set ? `${line.set.who || 'Someone'} is up` : 'Nice set. The house DJ has it from here', 4500); }
    else if (line.set && ['started', 'ended', 'skipped', 'left'].includes(why.act) && !line.myTurn) toast(`${line.set.who || 'Someone'} is up, in ${ROOMS[line.set.room].name}`, 4500);
  }
  load(); doneListening(); drawLine(); drawBar();
});

const sendCue = patch => {
  const position = Math.max(0, reel.position), next = { id: line.set.id, section: cue?.section ?? null, pos: cue?.pos ?? 0, bpm: cue?.bpm ?? 126, phase: cue?.phase ?? 0, ...patch(position) };
  omnia.send({ t: 'cue', cue: next }); takeCue(next);
};
FX.forEach(([k, label], i) => $('fx').append(make('button', { type: 'button', onclick: () => press(k) }, label, make('kbd', { textContent: i + 1 }))));
function press(k) { if (!line.myTurn) return; fire(k); omnia.send({ t: 'fx', k }); }
for (const b of document.querySelectorAll('[data-cue]')) b.onclick = () => sendCue(pos => ({ section: b.dataset.cue, pos }));
let taps = [];
$('tap').onclick = () => {
  const pos = reel.position;
  if (taps.length && (pos - taps.at(-1) > 2 || pos < taps.at(-1))) taps = [];
  taps.push(pos); if (taps.length > 12) taps.shift();
  if (taps.length < 4) { $('tap').textContent = `Keep going, ${4 - taps.length}`; return; }
  const gap = (taps.at(-1) - taps[0]) / (taps.length - 1), bpm = clamp(60 / gap, 60, 200), B = 60 / bpm;
  const phase = taps.reduce((s, t, i) => s + t - i * B, 0) / taps.length % B;
  sendCue(() => ({ bpm, phase })); $('tap').textContent = `${Math.round(bpm)} beats a minute`;
};
$('live-room').onchange = e => line.changeRoom(e.target.value);
$('pause').onclick = () => reel.toggle();
$('hear').onclick = letLightsHear;
$('pass').onclick = () => line.passOn();
$('volume').oninput = e => setVolume(e.target.value / 100);
$('mute').onclick = () => setVolume(volume || 0.5, !muted);
$('cheer').onclick = () => act('cheer');
setVolume(volume);
function openPanel(open = $('panel').hidden) { if (open) { openWardrobe(false); openMoves(false); } const had = $('panel').contains(document.activeElement); $('panel').hidden = !open; $('open-panel').ariaExpanded = String(open); if (open) $('link').focus({ preventScroll: true }); else if (had) $('open-panel').focus(); }
$('open-panel').onclick = () => openPanel();
$('close-panel').onclick = () => openPanel(false);
$('panel').addEventListener('keydown', e => { if (e.key === 'Escape') openPanel(false); });

// ---------- outfits and dancing ----------
const LOOK = 'omnia:rave:look';
let look = memory.get(LOOK) ? unfold(memory.get(LOOK), omnia.me.color) : outfit({}, omnia.me.color), packed = fold(look), dance = null, lastDance = 'shuffle';
/** Where you see from. pull: how far you've scrolled out. Below zero your own eyes zoom in, past a half you follow yourself. out, round: how far along the
    camera is towards that, and towards your front. lent: only while you dance. */
const view = { pull: 0, usual: 3, lent: false, out: 0, round: 0, spin: 0, away: 0, y: 0, get behind() { return this.pull >= 0.5; } };
const third = on => { if (on !== view.behind) { if (!on) view.usual = Math.max(3, view.pull); view.pull = on ? view.usual : 0; } };
function putOn(next) {
  look = next; packed = fold(look); memory.set(LOOK, packed); mine?.dress(look);
  for (const k of ['a', 'b', 'c']) $('dye-' + k).value = look[k];
  markRack();
}
omnia.on('me', () => { if (!memory.get(LOOK)) { look = outfit({}, omnia.me.color); packed = fold(look); mine?.dress(look); } });
const RACKS = { ready: ['Outfits', [0, 0, 0.45]], suit: ['Costumes', [0, 0, 0.45]], pattern: ['Patterns', [0.95, 2, 0.4]], hat: ['Hats', [1.65, 1.9, 0.4]], face: ['Faces', [1.2, 1.15, 0.25]], back: ['Backs', [1.3, 3.2, Math.PI + 0.4]], hands: ['Hands', [1.05, 2.3, 0.3]], feet: ['Feet', [0.42, 1.4, 0.45]] };
let rack = 'ready', mirror = null;
for (const [id, [name]] of Object.entries(RACKS)) $('racks').append(make('button', { type: 'button', onclick: () => fillRack(id) }, name));
function fillRack(id = rack) {
  rack = id; [...$('racks').children].forEach((b, i) => { b.ariaPressed = String(Object.keys(RACKS)[i] === id); });
  const tile = (name, key, shown, wearIt, data = {}) => { const img = make('img', { alt: '' }), b = make('button', { type: 'button', onclick: wearIt }, img, name); Object.assign(b.dataset, data); tiles.append(b); jobs.push([img, key, shown]); };
  const tiles = make('div', { className: 'rack' }), jobs = [], mineToo = omnia.me.color;
  if (id === 'ready') READY.forEach((r, i) => tile(r.name, `ready ${i} ${mineToo}`, outfit(r, mineToo), () => putOn(outfit(r, mineToo))));
  else for (const [k, { name }] of Object.entries(SLOTS[id])) tile(name, `${id} ${k} ${k === 'none' ? mineToo : ''}`, id === 'suit' ? wear({}, k, mineToo) : outfit({ [id]: k, a: id === 'pattern' ? '#4a2fb8' : '#77708a', b: '#ff4fa0', c: '#29f0ff' }), () => putOn(id === 'suit' ? wear(look, k, mineToo) : outfit({ ...look, [id]: k })), { slot: id, id: k });
  $('rack').replaceChildren(tiles); $('rack').scrollTop = 0; markRack();
  for (const [img, key, shown] of jobs) mirror?.picture(img, key, shown, RACKS[id][1]);
}
const markRack = () => { for (const b of $('rack').querySelectorAll('[data-id]')) b.ariaPressed = String(look[b.dataset.slot] === b.dataset.id); };
function openWardrobe(open = $('wardrobe').hidden) {
  if (open === !$('wardrobe').hidden) return;
  const had = $('wardrobe').contains(document.activeElement);
  if (open) { openPanel(false); openMoves(false); view.spin = -0.35; keys.clear(); $('toast').classList.remove('on'); }
  $('wardrobe').hidden = !open; $('open-wardrobe').ariaExpanded = String(open);
  if (open) { if (renderer) mirror ??= buildMirror(renderer); for (const k of ['a', 'b', 'c']) $('dye-' + k).value = look[k]; fillRack(); $('racks').children[0].focus({ preventScroll: true }); } else if (had) $('open-wardrobe').focus();
}
$('open-wardrobe').onclick = () => openWardrobe(); $('close-wardrobe').onclick = () => openWardrobe(false);
$('wardrobe').addEventListener('keydown', e => { if (e.key === 'Escape') openWardrobe(false); });
for (const k of ['a', 'b', 'c']) $('dye-' + k).oninput = e => putOn(outfit({ ...look, [k]: e.target.value }));
$('surprise').onclick = () => putOn(surprise());

/** Start a dance, or null to stop. Dancing steps the camera back so you can see it, and stopping gives your own eyes back. */
function dancing(id) {
  dance = id; if (id) lastDance = id;
  if (id && !view.behind) { third(true); view.lent = true; } else if (!id && view.lent) { third(false); view.lent = false; }
  if (id && ['sit', 'crouch'].includes(me.act)) me.act = null;
  drawMoves();
}
function seeMe(on = !view.behind) { third(on); view.lent = false; drawMoves(); }

// Jumping and the rest. me.act is what your whole body is doing. until: when a short one is over.
const CAN = { jump: ['Jump', 'Space'], crouch: ['Crouch', 'C'], sit: ['Sit', 'X'], surf: ['Crowd surf', 'R'], wave: ['Wave', 'E'], cheer: ['Cheer', 'G'] };
let until = 0, spins = 0;
const floorHere = () => (line.myTurn ? FLOOR : 0), grounded = () => me.act !== 'surf' && me.y <= floorHere() + 0.01;
function act(id) {
  if (!inside) return;
  const now = performance.now();
  if (id === 'cheer') cheeringUntil = now + 2600;
  else if (id === 'wave') { if (!me.act || me.act === 'wave') { me.act = 'wave'; until = now + 2200; } }
  else if (id === 'jump') {
    if (grounded()) { me.vy = 7.4; me.y += 0.02; me.act = 'jump'; spins = 0; }
    else if (me.act === 'surf') { me.vy = 6; me.act = 'jump'; spins = 0; }
    else if (spins < 1) { spins++; me.vy = 6.6; me.act = held('KeyS', 'ArrowDown') || stick.dy > 0.4 ? 'backflip' : 'flip'; } // again in the air
  } else if (id === 'surf') {
    if (me.act === 'surf') { me.act = 'jump'; me.vy = 3; spins = 0; }
    else if (line.myTurn) toast("The crowd can't reach you up here");
    else { me.act = 'surf'; me.vy = 0; if (dance) dancing(null); toast(coarse ? 'Tap Jump to get down' : 'Space to get down'); }
  } else if (id === 'crouch' && grounded()) {
    if (me.act === 'crouch') me.act = null;
    else if (running && moving) { me.act = 'slide'; until = now + 850; } else { if (dance) dancing(null); me.act = 'crouch'; }
  } else if (id === 'sit' && grounded()) { if (dance) dancing(null); me.act = me.act === 'sit' ? null : 'sit'; }
  drawMoves();
}
const coarse = matchMedia('(pointer: coarse)').matches;
for (const [id, [name, key]] of Object.entries(CAN)) $('acts').append(make('button', { type: 'button', onclick: () => act(id) }, name, make('kbd', { textContent: key })));
$('jump').onclick = () => act('jump'); $('look').onclick = () => { if (view.behind && view.pull < 6) { view.pull = 7.5; view.lent = false; drawMoves(); } else { if (view.behind) view.usual = 3; seeMe(!view.behind); view.usual = 3; } };
STEPS.forEach((id, i) => $('steps').append(make('button', { type: 'button', onclick: () => dancing(dance === id ? null : id) }, DANCES[id].name, ...(i < 10 ? [make('kbd', { textContent: (i + 1) % 10 })] : []))));
function drawMoves() { [...$('steps').children].forEach((b, i) => { b.ariaPressed = String(STEPS[i] === dance); }); [...$('acts').children].forEach((b, i) => { b.ariaPressed = String(Object.keys(CAN)[i] === me.act); }); $('see-me').ariaPressed = String(view.behind); $('look').textContent = !view.behind ? 'Zoom out' : view.pull < 6 ? 'Further' : 'My eyes'; $('stop-dance').disabled = !dance; }
const upFront = () => !$('wardrobe').hidden || !$('moves').hidden; // choosing something, so the camera is on you
$('moves').addEventListener('keydown', e => { if (e.key === 'Escape') openMoves(false); });
function openMoves(open = $('moves').hidden) { if (open === !$('moves').hidden) return; if (open) { openPanel(false); openWardrobe(false); view.spin = 0.25; } else if ($('moves').contains(document.activeElement)) $('open-moves').focus(); $('moves').hidden = !open; $('open-moves').ariaExpanded = String(open); }
$('open-moves').onclick = () => openMoves(); $('close-moves').onclick = () => openMoves(false); $('see-me').onclick = () => seeMe(); $('stop-dance').onclick = () => dancing(null);
drawMoves();

const dock = mountDock(omnia, { corner: 'top-left' });
dock.element.style.transition = 'opacity .35s';
let stirred = performance.now();
for (const type of ['pointermove', 'pointerdown', 'keydown']) addEventListener(type, () => { stirred = performance.now(); }, { capture: true, passive: true });
function rest(now) {
  const busy = !$('panel').hidden || !$('wardrobe').hidden || !$('moves').hidden || line.myTurn || dock.element.shadowRoot.activeElement || $('bar').contains(document.activeElement) && document.activeElement.matches(':focus-visible');
  const idle = inside && !busy && now - stirred > 4000;
  if (idle === document.body.classList.contains('idle')) return;
  document.body.classList.toggle('idle', idle); dock.element.style.opacity = idle ? 0 : '';
}

// ---------- the place ----------
const canvas = $('view');
let renderer = null, show = null, glow = null;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' }); } catch { /* no 3D */ }
const rig = new THREE.Group(), camera = new THREE.PerspectiveCamera(72, 1, 0.08, 200);
rig.add(camera);
const lamp = new THREE.PointLight('#fff4ea', 0, 9, 1.2); // on you, whenever you can see yourself
let doors = [], hole = null, mine = null;
if (renderer) {
  renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.setClearColor(0, 1);
  show = buildShow(renderer); glow = buildGlow(renderer); show.scene.add(rig, lamp);
  hole = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.width, SCREEN.height), new THREE.MeshBasicMaterial({ color: 0, opacity: 0, blending: THREE.NoBlending }));
  hole.position.set(SCREEN.x, SCREEN.y, SCREEN.z); hole.visible = false; show.scene.add(hole);
  const ways = [omnia.lobby, omnia.from].filter((w, i, all) => w && w.id !== omnia.world.id && all.findIndex(o => o?.id === w.id) === i).map(w => ({ color: '#ffc83d', ...w, author: w.author || (w.lobby ? 'everyone' : 'a friend') }));
  const holder = new THREE.Group(); show.scene.add(holder);
  doors = ways.map((w, i) => { const x = (i - (ways.length - 1) / 2) * 6.5; return { ...buildDoor(holder, { x, z: 25, facing: Math.PI }, w), x, world: w }; });
  mine = buildRaver(show.scene, $('tags')); mine.dress(look); mine.group.scale.setScalar(0.9); mine.show(false);
  document.fonts.load('900 40px Overpass').then(() => doors.forEach(d => d.redraw()), () => {});
}

const others = new Map();
function see(p) {
  const s = p.state || {};
  if (!show || ![s.x, s.y, s.z].every(Number.isFinite)) return;
  let o = others.get(p.id);
  const at = { x: clamp(s.x, -26, 26), y: clamp(s.y, 0, 6), z: clamp(s.z, -26, 26), turn: Number.isFinite(s.r) ? s.r : 0, move: MOVES[s.m] || '', dance: STEPS[s.d - 1] || null, act: ACT[s.a - 1] || null };
  if (!o) { o = { avatar: buildRaver(show.scene, $('tags')), ...at, speed: 0 }; o.avatar.group.scale.setScalar(0.9); others.set(p.id, o); }
  o.to = at;
  const wearing = [p.name, p.color, s.l].join();
  if (o.dressed !== wearing) { o.avatar.call(p.name); o.avatar.dress(typeof s.l === 'string' ? unfold(s.l, p.color) : outfit({}, p.color)); o.dressed = wearing; }
}
function forget(id) { others.get(id)?.avatar.remove(); others.delete(id); }
omnia.on('chat', m => (m.self ? mine : others.get(m.id)?.avatar)?.speak(m.text));
for (const p of omnia.here.values()) see(p);

// ---------- moving about ----------
const keys = new Set();
addEventListener('keydown', e => {
  if (!inside || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
  const on = e.target instanceof Element ? e.target : document.body;
  if (on.closest('input[type=text], select') || (on.closest('button, a, input') && ['Space', 'Enter'].includes(e.code))) return;
  if (e.code === 'Enter') { e.preventDefault(); keys.clear(); dock.openChat(); return; }
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (!e.repeat) {
    if (e.code === 'Space') act('jump');
    const able = { KeyC: 'crouch', KeyX: 'sit', KeyR: 'surf', KeyE: 'wave', KeyG: 'cheer' }[e.code]; if (able) act(able);
    if (e.code === 'KeyM') $('mute').click();
    if (e.code === 'KeyQ') { e.preventDefault(); openPanel(); return; }
    if (e.code === 'KeyO') { e.preventDefault(); openWardrobe(); return; }
    if (e.code === 'KeyF') dancing(dance ? null : lastDance);
    if (e.code === 'KeyV') seeMe();
    const n = /^Digit(\d)$/.exec(e.code)?.[1]; // the DJ's number keys are the fire, everyone else's are dances
    if (n && line.myTurn) { if (FX[n - 1]) press(FX[n - 1][0]); } else if (n) { const id = STEPS[(+n + 9) % 10]; dancing(dance === id ? null : id); }
  }
  keys.add(e.code);
});
addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'KeyC' && me.act === 'crouch') act('crouch'); });
addEventListener('blur', () => keys.clear());
const held = (...codes) => codes.some(c => keys.has(c));
const stick = { id: null, x: 0, y: 0, dx: 0, dy: 0 }, drag = { id: null, x: 0, y: 0 };
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId); document.activeElement?.blur();
  if (needsClick) { needsClick = false; player?.play(); }
  if (e.pointerType === 'touch' && e.clientX < innerWidth / 2 && stick.id === null) Object.assign(stick, { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
  else Object.assign(drag, { id: e.pointerId, x: e.clientX, y: e.clientY });
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerId === stick.id) { const dx = (e.clientX - stick.x) / 55, dy = (e.clientY - stick.y) / 55, k = Math.max(1, Math.hypot(dx, dy)); stick.dx = dx / k; stick.dy = dy / k; }
  else if (e.pointerId === drag.id) { const speed = 0.0042 * (camera.fov / 65), dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!upFront()) { me.yaw -= dx * speed; me.pitch = clamp(me.pitch - dy * speed, -1.2, 1.5); } else view.spin -= dx * 0.012; drag.x = e.clientX; drag.y = e.clientY; }
});
const release = e => { if (e.pointerId === stick.id) Object.assign(stick, { id: null, dx: 0, dy: 0 }); if (e.pointerId === drag.id) drag.id = null; };
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
canvas.addEventListener('wheel', e => { // out to follow yourself, in to your own eyes, further in to look closer
  e.preventDefault(); if (upFront()) return;
  const was = view.behind; view.pull = clamp(view.pull + clamp(e.deltaY * (e.deltaMode ? 33 : 1) * (e.ctrlKey ? 4 : 1), -120, 120) / 100, -6, 10); view.lent = false;
  if (was !== view.behind) drawMoves();
}, { passive: false });
let leaving = false;
const leaveTo = world => { if (!leaving) { leaving = true; if (!omnia.travel(world)) leaving = false; } };
function walk(dx, dz) {
  let x = me.x + dx, z = me.z + dz, r = Math.hypot(x, z);
  if (line.myTurn) { if (r > 1.05) { x *= 1.05 / r; z *= 1.05 / r; } }
  else {
    const stop = (cx, cz, cr) => { const d = Math.hypot(x - cx, z - cz); if (d < cr) { x = cx + (x - cx) / (d || 1) * cr; z = cz + (z - cz) / (d || 1) * cr; } };
    stop(0, 0, 4); for (const [cx, cz, cr] of show.clear) stop(cx, cz, cr - 0.35);
    const edge = z > 0 && doors.some(d => Math.abs(x - d.x) < 1.6) ? 25.4 : 23.2; r = Math.hypot(x, z);
    if (r > edge) { x *= edge / r; z *= edge / r; }
  }
  me.x = x; me.z = z;
  for (const d of doors) if (me.z > 24.4 && Math.abs(me.x - d.x) < 1.2) leaveTo(d.world);
}

// ---------- each frame ----------
let moving = false, running = false, sized = '', ratio = Math.min(devicePixelRatio, 1.5), slow = 0, quick = 0;
function fit() {
  const key = [innerWidth, innerHeight, ratio].join();
  if (key !== sized) { sized = key; renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); glow.resize(canvas.width, canvas.height); show.u.tall.value = canvas.height; }
  camera.aspect = innerWidth / Math.max(1, innerHeight); camera.fov = lens; camera.updateProjectionMatrix();
}
/** Your own eyes, or following yourself from as far back as you've scrolled, or round the front while you choose an outfit. */
let lens = 72;
const near = a => Math.atan2(Math.sin(a), Math.cos(a));
const inTheWay = (x, y, z) => Math.hypot(x, z) > 26.4 || (!line.myTurn && (y < 4.5 && Math.hypot(x, z) < 3.8 || show.clear.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr * 0.75)));
function look3(dt, bob) {
  const front = upFront(), tall = mine.tall * 0.9, narrow = innerWidth <= 760, booth = line.myTurn ? 1 : 0, k = 1 - Math.exp(-dt * 7);
  view.out += ((front || view.behind ? 1 : 0) - view.out) * k; view.round += ((front ? 1 : 0) - view.round) * k;
  const { out, round } = view, mix = (a, b, t) => a + (b - a) * t;
  view.y += (me.y - view.y) * mix(1, 1 - Math.exp(-dt * 6), out); // lags a little, so a jump looks like a jump
  const turn = me.yaw + round * (near(me.face - me.yaw) + Math.PI + view.spin), tilt = clamp(me.pitch - out * (0.42 + booth * 0.2 + clamp(view.away - 4, 0, 9) * 0.028), -1.45, 1.4) * (1 - round), flat = Math.cos(tilt), rise = -Math.sin(tilt);
  const eyes = me.act === 'surf' ? 0.95 : ['sit', 'crouch', 'slide'].includes(me.act) ? 1.25 : 1.78, high = mix(mix(eyes + bob, me.act === 'surf' ? 0.9 : tall * 0.92, out), tall * 0.62 + booth * 1.9, round);
  const want = out * (mix(2.2 * 1.2 ** (Math.max(view.pull, 0.5) - 0.5), 3.5 + (narrow ? 4.4 : 1.2), round) + (tall - 1.5) * 1.3);
  let away = want; // step in closer rather than back into a wall or a statue
  for (; away > 0.3; away -= 0.15) if (!inTheWay(me.x + Math.sin(turn) * flat * away, view.y + high + rise * away, me.z + Math.cos(turn) * flat * away)) break;
  away = view.away = away < view.away ? away : view.away + (away - view.away) * k;
  const sharp = clamp(72 + Math.min(0, view.pull) * 7, 30, 72);
  lens = (innerWidth < innerHeight ? Math.min(100, sharp * 1.2) : sharp) * (1 - round) + 45 * round;
  const px = Math.tan(lens * Math.PI / 360) / (innerHeight / 2);
  const side = round * Math.atan((narrow ? 0 : 196) * px), down = round * (Math.atan((narrow ? innerHeight * 0.27 : 20) * px) + booth * Math.atan(1.9 / Math.max(1, away))); // the panel covers part of the view, so aim beside it, and look down over the decks
  rig.position.set(me.x + Math.sin(turn) * flat * away, Math.max(0.35, view.y + high + rise * away), me.z + Math.cos(turn) * flat * away); camera.position.set(0, 0, 0);
  camera.rotation.set(tilt - down, turn - side, 0, 'YXZ');
  const near1 = Math.min(away, 2.6); lamp.intensity = out * mix(9, 8 + 18 * show.u.black.value, round); lamp.position.set(me.x + Math.sin(turn - 0.35) * near1, view.y + tall + 0.7, me.z + Math.cos(turn - 0.35) * near1);
}
/** Drops the resolution a little when the graphics card can't keep up, and brings it back when it can. */
function pace(dt) {
  slow = dt > 0.0215 ? slow + dt : Math.max(0, slow - dt * 2); quick = dt < 0.0125 ? quick + dt : 0;
  if (slow > 1.5 && ratio > 0.6) { ratio = Math.max(0.6, ratio * 0.85); slow = 0; } else if (quick > 20 && ratio < Math.min(devicePixelRatio, 1.5)) { ratio = Math.min(devicePixelRatio, 1.5, ratio * 1.1); quick = 0; }
}
const flip = (e, rows) => 'matrix3d(' + e.map((v, i) => (rows(i) ? -v : v)).map(v => (Math.abs(v) < 1e-10 ? 0 : v)).join(',') + ')';
function alignStage() {
  if (stage.classList.contains('taken')) return; // the real web player sits behind the picture, lined up with the hole in it
  const reachPx = camera.projectionMatrix.elements[5] * (innerHeight / 2), x = innerWidth / 2, s = SCREEN.width / 1280;
  $('flat').style.perspective = reachPx + 'px'; $('flat').style.perspectiveOrigin = '50% 50%';
  stage.style.transform = `translate(${x}px, ${innerHeight / 2}px) translateZ(${reachPx}px) ${flip([...camera.matrixWorldInverse.elements], i => i % 4 === 1)} translate3d(${SCREEN.x}px, ${SCREEN.y}px, ${SCREEN.z}px) scale3d(${s}, ${-s}, ${s}) translate(-50%, -50%)`;
}
let last = performance.now(), toldHeard = 0, told = '', dim = 1, soft = false, pacing = 0;
const quiet = { time: 0, dt: 0, beat: 0, frac: 0, n: 0, hit: false, kick: 0, low: 0, mid: 0, high: 0, energy: 0.35, build: 0, drop: 0, brk: 0.6, section: 'break', into: 0, left: 99, sinceDrop: 99, black: 0, playing: true, changed: false, bpm: 90 };
function frame(now) {
  const real = (now - last) / 1000, dt = clamp(real, 0, 0.05), time = now / 1000;
  last = now;
  if (inside && document.visibilityState === 'visible' && real < 0.2) pace(real);
  fit(); rest(now);

  // The room fades to black while it changes hands.
  const want = setNow().room;
  if (show.room !== want) { dim = Math.min(1, dim + dt * 2.6); if (dim >= 1 || !show.room) { show.enter(want); document.body.style.setProperty('--room', ROOMS[want].colors.a); } } else dim = Math.max(0, dim - dt * 1.4);

  moving = false;
  if (!$('moves').hidden && (stick.id !== null || held('KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'))) openMoves(false); // off you go
  if (inside && !leaving && !upFront()) {
    const f = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown') - stick.dy, r = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft') + stick.dx, size = Math.hypot(f, r);
    running = held('ShiftLeft', 'ShiftRight');
    if (size > 0.1 && me.act !== 'slide') {
      moving = true; if (me.act === 'sit') { me.act = null; drawMoves(); }
      pacing = { surf: 2.6, crouch: 2.2 }[me.act] ?? (running ? 8 : 4.6);
      const speed = pacing / Math.max(1, size), s = Math.sin(me.yaw), c = Math.cos(me.yaw), vx = (-s * f + c * r) * speed, vz = (-c * f - s * r) * speed;
      walk(vx * dt, vz * dt); if (view.behind) me.face += near(Math.atan2(-vx, -vz) - me.face) * (1 - Math.exp(-dt * 12));
    }
    if (!view.behind) me.face += near(me.yaw - me.face) * (1 - Math.exp(-dt * 25));
  }
  if (me.act === 'slide') { const v = 9.5 * Math.max(0, (until - now) / 850) ** 0.6 * dt; walk(-Math.sin(me.face) * v, -Math.cos(me.face) * v); }
  if ((me.act === 'slide' || me.act === 'wave') && now > until) { me.act = null; drawMoves(); }
  const floor = floorHere();
  if (me.act === 'surf') me.y += (1.5 + Math.abs(Math.sin(Math.PI * view.beat)) * 0.22 - me.y) * (1 - Math.exp(-dt * 7));
  else if (me.y < floor - 0.02) { me.y += (floor - me.y) * (1 - Math.exp(-dt * 8)); me.vy = 0; } // up onto the booth
  else {
    me.vy -= 19 * dt; me.y += me.vy * dt;
    if (me.y <= floor) { me.y = floor; me.vy = 0; if (['jump', 'flip', 'backflip'].includes(me.act)) { me.act = null; if (inside && held('Space')) act('jump'); else drawMoves(); } }
  }

  if (player && sealed(line.set)) mediaNow = media.read(player.time, dt, reel.play.on && !player.waiting);
  let s;
  if (ears) ears.late = hearing() ? 0.09 : 0; // the browser takes about this long to hand us its own sound
  if (ears) s = ears.update(time, dt, inside && Boolean(player) && clockNow().play.on && clockNow().position >= 0 && !player.waiting, sheetNow());
  else { const was = quiet.n; Object.assign(quiet, { time, dt, beat: time * 1.5 }); quiet.n = Math.floor(quiet.beat); quiet.frac = quiet.beat - quiet.n; quiet.hit = was !== quiet.n; quiet.kick = Math.exp(-quiet.frac * 4) * 0.4; s = quiet; }

  view.beat = s.beat;
  const bob = inside && !moving && !me.act && s.playing ? Math.abs(Math.sin(Math.PI * s.beat)) * 0.045 * s.energy * (line.myTurn ? 0.4 : 1) : 0;
  if (inside) look3(dt, bob);
  else { const a = time * 0.06; rig.position.set(Math.sin(a) * 15, 4.2, Math.cos(a) * 15); camera.position.set(0, 0, 0); camera.rotation.set(0.22, a, 0, 'YXZ'); }

  if (hearing() && now - toldHeard > 95) { toldHeard = now; omnia.send(pack(line.set.id, mediaNow, s)); }
  const lifted = hearing() ? tap.video : following() ? pictures.get(line.set.id) : null;
  const picture = player?.video ?? (lifted?.videoWidth ? lifted : null), web = inside && sealed(line.set) && !picture && reel.position >= 0 && !problem;
  show.screen(line.set && reel.position >= 0 ? picture : null);
  hole.visible = web; stage.classList.toggle('shown', web);
  const cheering = [...omnia.here.values()].filter(p => p.state?.m === 1).length + (now < cheeringUntil ? 1 : 0);
  mirror?.work(); tick(s, { rim: show.u.colA.value, env: show.shine, soft });
  if (show.dj) show.dj.position.set(0, line.set && djHere() ? -4 : FLOOR, 0.1);
  show.update(s, me, { cleared: web || show.hasPicture, cheer: clamp(cheering / Math.max(1, (omnia.here.size + 1) * 0.5), 0, 1), soft, dim, lens: inside && view.out > 0.3 && me.act !== 'surf' ? rig.position : null,
    people: [{ x: me.x, z: me.z, surf: inside && me.act === 'surf', space: inside ? 1.7 + (1 - view.round) * clamp(view.away - 4, 0, 6) * 0.15 + view.round * Math.max(0, view.away - 0.3) : 0 }, ...[...others.values()].map(o => ({ x: o.x, z: o.z, surf: o.to.act === 'surf', space: 1.3, far: Math.hypot(o.x - me.x, o.z - me.z) })).sort((a, b) => a.far - b.far)] }); // the crowd makes a circle round everyone real, and a gap to see you through
  for (const d of doors) d.uniforms.time.value = time;

  show.scene.updateMatrixWorld();
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  if (web) alignStage();
  $('tags').hidden = !inside;
  const eye = { position: new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld) };
  for (const o of others.values()) {
    const k = 1 - Math.exp(-dt * 10), far = Math.hypot(o.to.x - o.x, o.to.z - o.z) > 5, { x, z } = o;
    for (const axis of ['x', 'y', 'z']) o[axis] += (o.to[axis] - o[axis]) * (far ? 1 : k);
    const turn = o.to.turn - o.turn; o.turn += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
    if (dt > 0) o.speed += ((far ? 0 : Math.hypot(o.x - x, o.z - z) / dt) - o.speed) * 0.25;
    o.avatar.group.position.set(o.x, o.y, o.z); o.avatar.group.rotation.y = o.turn;
    o.avatar.animate(dt, s, { speed: o.speed, act: o.to.act, dance: o.to.dance || (o.to.move === 'dance' ? 'groove' : null), wave: o.to.move === 'wave' });
    o.avatar.placeTag(camera, innerWidth, innerHeight);
  }
  const seen = inside && view.out > 0.3, grooving = s.playing && s.energy > 0.3; mine.show(seen);
  if (seen) { if (!moving) pacing *= 0.75; mine.group.position.set(me.x, me.y, me.z); mine.group.rotation.y = me.face + Math.PI; mine.animate(dt, s, { speed: pacing, act: me.act, dance: dance || (grooving ? 'groove' : null), wave: now < cheeringUntil }); mine.placeTag(camera, innerWidth, innerHeight); }
  glow.u.exposure.value = 1; glow.render(show.scene, camera, time);

  if (inside) {
    const round = n => Math.round(n * 100) / 100, state = { x: round(me.x), y: round(me.y), z: round(me.z), r: round(near(me.face + Math.PI)), m: now < cheeringUntil ? 1 : grooving ? 2 : 0, c: visit, k: voted, l: packed, d: STEPS.indexOf(dance) + 1, a: ACT.indexOf(me.act) + 1 };
    const text = JSON.stringify(state);
    if (text !== told) { told = text; omnia.set(state); }
  }
}

// ---------- the door ----------
const hello = $('hello');
$('who').hidden = omnia.known; $('name').value = omnia.me.name;
$('soft').checked = memory.get('omnia:rave:soft') ? memory.get('omnia:rave:soft') === 'yes' : matchMedia('(prefers-reduced-motion: reduce)').matches;
const programme = () => { if (line.set && !inside) $('programme').textContent = `${line.set.who || 'Someone'} has the booth, playing ${line.set.title}.`; };
reel.onChange(programme);
function enter() { // the browser only allows sound after a click
  if (inside) return;
  if (!omnia.known) omnia.setMe({ name: $('name').value });
  soft = $('soft').checked; memory.set('omnia:rave:soft', soft ? 'yes' : 'no');
  audio = new AudioContext(); audio.resume();
  ears = new Ears(audio); out = audio.createGain(); out.gain.value = loud(); ears.input.connect(out).connect(audio.destination);
  inside = true; load(); drawLine(); drawBar();
  if (!memory.get(LOOK)) toast(matchMedia('(pointer: coarse)').matches ? 'Tap Outfit to dress up, Dance for moves' : 'Space to jump, F to dance, O to dress up, scroll out to see yourself', 7000);
}
hello.addEventListener('close', enter);
drawLine();
if (renderer) renderer.setAnimationLoop(frame); else $('programme').textContent = "This browser can't show 3D, so you'll only hear the music.";
hello.showModal();
track(setNow().kind === 'house' ? setNow().src : 'foundry'); // start mixing while they read the door

// Refreshing gives up the booth, so leave a DJ alone until their set is over.
whenUpdated(() => { const ask = () => { $('fresh').hidden = line.myTurn || Boolean(line.mine); }; ask(); setInterval(ask, 1000); });
$('refresh').onclick = () => location.reload();

// Handy while working on it: http://localhost:4940/rave/ then `dome` in the console.
if (['localhost', '127.0.0.1'].includes(location.hostname)) window.dome = { act, others, view, putOn, dancing, get look() { return look; }, omnia, streams, get problem() { return problem; }, get tap() { return tap; }, get heard() { return heard; }, get mediaNow() { return mediaNow; }, pictures, jump(id, part, beats = 0) { let t = 0; for (const k of Object.keys(TRACKS)) { if (k === id) break; t += cueSheet(k).length; } const c = cueSheet(id), total = Object.keys(TRACKS).reduce((n, k) => n + cueSheet(k).length, 0); nudge.ms = 0; nudge.ms = (t + (c.sections[part].from + beats) * 60 / c.bpm) * 1000 - Date.now() % (total * 1000); }, show, line, me, get ears() { return ears; }, get player() { return player; }, get cue() { return cue; }, houseSet, get ratio() { return ratio; }, get audio() { return audio; } };
