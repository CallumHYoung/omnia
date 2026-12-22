// Omnia kit. Connects any web page to the Omnia portal network.
//
//   import { join } from 'https://callumhyoung.github.io/omnia/kit/omnia.js';
//   const omnia = await join();
//
//   omnia.me                    { name, color }   who is playing, carried between worlds
//   omnia.from                  the world they came from, or null
//   omnia.worlds                every other world you can send them to
//   omnia.travel(world)         go there (a world, its id, or a URL)
//   omnia.set({ x, y })         share your state with people in this world
//   omnia.here                  Map of people in this world: id -> { name, color, state }
//   omnia.say('hi')             chat with people in this world
//   omnia.send(anything)        send your own game messages
//   omnia.stream(mediaStream)   show everyone in this world a video or sound, live
//   omnia.on('chat', fn)        events: join, leave, change, chat, message, stream, people, me, status
//
// Full guide: BUILD.md in the Omnia repo.

// The kit lives at <home>/kit/omnia.js, so home is one folder up. If you copy the kit
// into your own project, pass join({ home: 'https://callumhyoung.github.io/omnia/' }).
const DEFAULT_HOME = new URL('../', import.meta.url).href;

const STATE_HZ = 12;
const MAX_SAY = 200;

// ---------- small helpers, exported for tests ----------

export function cleanName(value) {
  const s = String(value ?? '').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim();
  return [...s].slice(0, 24).join('');
}

export function cleanColor(value) {
  const s = String(value ?? '').trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{6}$/.test(s)) return '#' + s;
  if (/^[0-9a-f]{3}$/.test(s)) return '#' + [...s].map(c => c + c).join('');
  return null;
}

// Only ever send people to real web pages. `ref` comes from the address bar, so a
// "javascript:" link there must never reach location.href.
export function safeUrl(value) {
  try {
    const u = new URL(String(value));
    return u.protocol === 'https:' || u.protocol === 'http:' ? u : null;
  } catch { return null; }
}

// host + path, without "index.html", query or hash
export function placeOf(href) {
  const u = safeUrl(href);
  if (!u) return '';
  let path = u.pathname.replace(/\/index\.html?$/i, '/');
  if (!path.endsWith('/') && !/\.[^/]+$/.test(path)) path += '/';
  return u.host + path;
}

// Which listed world is this address in? The longest match wins, so a world can live
// in a folder under another one.
export function findWorld(worlds, href) {
  const here = placeOf(href);
  if (!here) return null;
  let best = null, bestLength = 0;
  for (const w of worlds) {
    const place = placeOf(w.url);
    if (!place) continue;
    const hit = here === place || (!w.lobby && place.endsWith('/') && here.startsWith(place));
    if (hit && place.length > bestLength) { best = w; bestLength = place.length; }
  }
  return best;
}

export function portalUrl(target, { name, color, speed, ref }) {
  const u = safeUrl(target);
  if (!u) return null;
  u.searchParams.set('portal', 'true');
  u.searchParams.set('username', name);
  u.searchParams.set('color', color.replace('#', ''));
  if (speed != null) u.searchParams.set('speed', String(speed));
  if (ref) u.searchParams.set('ref', ref);
  return u.href;
}

export function randomName() {
  const pick = list => list[Math.floor(Math.random() * list.length)];
  return pick(['Mossy', 'Lucky', 'Salty', 'Dizzy', 'Sleepy', 'Brave', 'Quiet', 'Rusty', 'Sunny', 'Odd']) + ' ' +
    pick(['Heron', 'Otter', 'Pebble', 'Comet', 'Badger', 'Lantern', 'Turnip', 'Moth', 'Kettle', 'Newt']);
}

export const COLORS = ['#e4572e', '#f3a712', '#7fb069', '#2a9d8f', '#3a86c8', '#7b5ea7', '#e07a9b', '#f2efe6'];

const store = {
  get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} },
};

// ---------- the connection ----------

let current = null;

/** Join the network. Calling it twice gives you the same connection. */
export function join(options = {}) {
  return (current ??= connect(options));
}

async function connect({ home = DEFAULT_HOME, multiplayer = true } = {}) {
  home = new URL('./', home).href;

  // 1. Who is this? The portal link wins, then whatever this browser remembers.
  const params = new URLSearchParams(location.search);
  const saved = store.get('omnia:me') || {};
  const arrived = params.get('portal') === 'true';
  const known = Boolean((arrived && cleanName(params.get('username'))) || saved.name);
  const me = {
    name: (arrived && cleanName(params.get('username'))) || cleanName(saved.name) || randomName(),
    color: (arrived && cleanColor(params.get('color'))) || cleanColor(saved.color) ||
      COLORS[Math.floor(Math.random() * COLORS.length)],
  };
  const speed = Number.parseFloat(params.get('speed'));
  const ref = arrived ? safeUrl(params.get('ref')) : null;
  if (known) store.set('omnia:me', me);

  // Take the name back out of the address bar, so sharing the link doesn't share who you are.
  if (arrived) {
    const clean = new URL(location.href);
    for (const key of ['username', 'color', 'speed']) clean.searchParams.delete(key);
    try { history.replaceState(history.state, '', clean); } catch {}
  }

  // 2. Where can they go?
  const registry = await loadWorlds(home);
  const listed = findWorld(registry, location.href);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const world = listed || {
    id: placeOf(location.href) + (local ? ' ' + document.title : ''),
    title: document.title || location.host,
    url: location.origin + location.pathname,
    unlisted: true,
  };
  const lobby = registry.find(w => w.lobby);
  let from = null;
  if (ref) {
    from = findWorld(registry, ref.href) || { id: placeOf(ref.href), title: ref.host, url: ref.href, unlisted: true };
    if (from.id === world.id) from = null;
  }

  // 3. The object your world talks to.
  const listeners = new Map();
  const emit = (type, data) => {
    for (const fn of [...(listeners.get(type) || [])]) {
      try { fn(data); } catch (err) { console.error('[omnia]', err); }
    }
  };
  const people = new Map(); // everyone on the network, by connection id
  const here = new Map();   // just this world
  let state = {};
  let net = null;
  let casting = null;
  let leaving = false;

  const omnia = {
    home, me, known, arrived, from, world, lobby, speed: Number.isFinite(speed) ? speed : null,
    all: registry,
    worlds: registry.filter(w => w.id !== world.id),
    people, here,
    status: multiplayer ? 'connecting' : 'off',

    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
      return () => listeners.get(type).delete(fn);
    },

    /** Change your name or colour. It is remembered and follows you through portals. */
    setMe({ name, color } = {}) {
      me.name = cleanName(name) || me.name;
      me.color = cleanColor(color) || me.color;
      omnia.known = true;
      store.set('omnia:me', me);
      net?.hello();
      emit('me', me);
    },

    /** Share state (position, pose, anything small) with people in this world. */
    set(patch) { Object.assign(state, patch); net?.stateChanged(); },

    /** Chat to people in this world. */
    say(text) {
      text = String(text ?? '').replace(/\p{Cc}/gu, ' ').trim().slice(0, MAX_SAY);
      if (!text) return;
      net?.say(text);
      emit('chat', { id: 'me', self: true, name: me.name, color: me.color, text });
    },

    /** Send any JSON to people in this world, or to one of them by id. They get it as a 'message' event. */
    send(data, id) { net?.message(data, id); },

    /**
     * Send a live MediaStream (a video, a shared screen, a microphone) to everyone in this world, including
     * people who arrive later. They get a 'stream' event with { from, stream, info }. One at a time: a new
     * stream replaces the last, and null stops.
     */
    stream(mediaStream, info = null) {
      const old = casting;
      casting = mediaStream ? { stream: mediaStream, info } : null;
      net?.cast(casting, old);
    },

    /** How many people are in a world right now, counting you. */
    count(id) {
      let n = id === world.id ? 1 : 0;
      for (const p of people.values()) if (p.world === id) n++;
      return n;
    },

    /** Go to another world: pass a world, its id, or a full URL. */
    travel(target) {
      if (leaving) return false;
      const w = typeof target === 'string' ? registry.find(x => x.id === target) || { url: target } : target;
      const href = w && portalUrl(w.url, { ...me, speed: omnia.speed, ref: location.origin + location.pathname });
      if (!href) { console.warn('[omnia] cannot travel to', target); return false; }
      leaving = true;
      store.set('omnia:me', me);
      curtain(w.color || me.color, w.title).then(() => { location.href = href; });
      return true;
    },
  };

  // Coming back with the Back button can revive a page whose connection is closed.
  addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  addEventListener('pagehide', () => net?.leave());

  if (multiplayer) {
    startNetwork(home, omnia, { emit, people, here, getState: () => state, getCast: () => casting }).then(
      n => { net = n; n.hello(); if (casting) n.cast(casting); },
      err => {
        console.warn('[omnia] multiplayer is offline, everything else still works.', err);
        omnia.status = 'offline';
        emit('status', 'offline');
      });
  }
  return omnia;
}

async function loadWorlds(home) {
  const key = 'omnia:worlds:' + home;
  const usable = list => (Array.isArray(list) ? list : []).filter(w => w && w.id && safeUrl(w.url));
  try {
    const res = await fetch(home + 'worlds.json', { cache: 'no-cache', signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const worlds = usable((await res.json()).worlds);
    store.set(key, worlds);
    return worlds;
  } catch (err) {
    console.warn('[omnia] could not load the world list, using the last one seen.', err);
    const worlds = usable(store.get(key));
    return worlds.length ? worlds : [{ id: 'lobby', title: 'Omnia lobby', url: home, lobby: true }];
  }
}

// Everyone on the network shares one peer-to-peer room, so any world can show who is
// where. Positions, chat and messages go only to people in the same world.
async function startNetwork(home, omnia, { emit, people, here, getState, getCast }) {
  const { joinRoom } = await import('./vendor/trystero.js');
  const room = joinRoom({ appId: 'omnia:' + home, identity: 'none', relayConfig: { warnOnRelayFailure: false } }, 'network');
  const hello = room.makeAction('hello');
  const move = room.makeAction('state');
  const chat = room.makeAction('chat');
  const message = room.makeAction('message');
  const quiet = promise => Promise.resolve(promise).catch(() => {}); // someone left mid-send

  const card = () => ({
    name: omnia.me.name, color: omnia.me.color, world: omnia.world.id, title: omnia.world.title, state: getState(),
  });
  const toHere = (action, data) => {
    if (here.size) quiet(action.send(data, { target: [...here.keys()] }));
  };

  room.onPeerJoin(({ peerId }) => quiet(hello.send(card(), { target: peerId })), { replay: true });

  room.onPeerLeave(({ peerId }) => {
    const p = people.get(peerId);
    people.delete(peerId);
    if (here.delete(peerId)) emit('leave', p);
    if (p) emit('people');
  });

  hello.onMessage((data, { peerId }) => {
    if (!data || typeof data !== 'object') return;
    const old = people.get(peerId);
    const p = old || { id: peerId };
    p.name = cleanName(data.name) || 'Someone';
    p.color = cleanColor(data.color) || '#8899aa';
    p.world = String(data.world ?? '').slice(0, 300);
    p.worldTitle = String(data.title ?? '').slice(0, 60);
    p.state = data.state && typeof data.state === 'object' ? data.state : {};
    people.set(peerId, p);
    if (p.world === omnia.world.id) {
      const isNew = !here.has(peerId);
      here.set(peerId, p);
      emit(isNew ? 'join' : 'change', p);
      if (isNew && getCast()) sendStream(getCast(), [peerId]);
    }
    emit('people');
  });

  move.onMessage((data, { peerId }) => {
    const p = here.get(peerId);
    if (!p || !data || typeof data !== 'object') return;
    p.state = data;
    emit('change', p);
  });

  chat.onMessage((text, { peerId }) => {
    const p = here.get(peerId);
    if (!p || typeof text !== 'string') return;
    const now = performance.now();
    if (now - (p.lastSaid || -1e9) < 250) return;
    p.lastSaid = now;
    emit('chat', { id: peerId, self: false, name: p.name, color: p.color, text: text.slice(0, MAX_SAY) });
  });

  message.onMessage((data, { peerId }) => {
    const p = here.get(peerId);
    if (p) emit('message', { from: p, data });
  });

  room.onPeerStream((stream, { peerId, metadata }) => {
    const p = here.get(peerId);
    if (p) emit('stream', { from: p, stream, info: metadata ?? null });
  });

  function sendStream({ stream, info }, target) {
    if (!target.length) return;
    quiet(room.addStream(stream, { target, metadata: info }).then(() => {
      // Browsers start video calls at a modest quality. Let films go higher where the connection allows.
      for (const id of target) {
        for (const sender of room.getPeers()[id]?.connection?.getSenders() || []) {
          if (sender.track?.kind !== 'video') continue;
          const settings = sender.getParameters();
          if (!settings.encodings?.length) continue;
          settings.encodings[0].maxBitrate = 5_000_000;
          quiet(sender.setParameters(settings));
        }
      }
    }));
  }

  let timer = null;
  await room.ready;
  omnia.status = 'online';
  emit('status', 'online');

  return {
    hello: () => quiet(hello.send(card())),
    stateChanged() {
      timer ??= setTimeout(() => { timer = null; toHere(move, getState()); }, 1000 / STATE_HZ);
    },
    say: text => toHere(chat, text),
    message(data, id) {
      if (id === undefined) toHere(message, data);
      else if (here.has(id)) quiet(message.send(data, { target: id }));
    },
    cast(next, old) {
      if (old) { try { room.removeStream(old.stream); } catch {} }
      if (next) sendStream(next, [...here.keys()]);
    },
    leave: () => quiet(room.leave()),
  };
}

// The same send-off from every world: the destination's colour closes over the screen.
function curtain(color, title) {
  const el = document.createElement('div');
  el.style.cssText = `position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;
    background:${cleanColor(color) || '#16202b'};color:#16202b;font:700 22px system-ui,sans-serif;text-align:center;padding:24px`;
  const label = document.createElement('span');
  label.style.cssText = 'background:#fff;padding:10px 18px;border-radius:6px';
  label.textContent = title || 'Travelling';
  el.append(label);
  document.documentElement.append(el);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.animate(still
    ? [{ opacity: 0 }, { opacity: 1 }]
    : [{ clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(75% at 50% 50%)' }],
  { duration: still ? 150 : 420, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'both' });
  // A timer rather than animation.finished, which never settles in a hidden tab.
  return new Promise(done => setTimeout(done, still ? 200 : 480));
}
