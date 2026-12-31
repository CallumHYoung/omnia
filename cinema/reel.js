// The reel: the queue and the play state, kept the same for everyone in the room.
//
// There is no server. Everyone holds a copy, and every change carries a version number, so all copies end up the
// same whatever order messages arrive in. Positions travel as "where the film is right now", never as clock times,
// because people's clocks disagree.

const LEAD_IN = 3;      // seconds of countdown before a film, so everyone has time to load it
const MAX_ITEMS = 100;

const text = (value, max) => String(value ?? '').replace(/\p{C}/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const number = (value, low, high) => (Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : null);
const version = value => (Number.isSafeInteger(value) && value >= 0 && value < 2 ** 40 ? value : null);

/** Understands every common shape of YouTube link. Returns the video id or null. */
export function youtubeId(link) {
  let u;
  try { u = new URL(/^[a-z]+:\/\//i.test(link) ? link : 'https://' + link); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.split('/')[1];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = u.searchParams.get('v') || u.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/]+)/)?.[1];
  }
  return /^[\w-]{11}$/.test(id || '') ? id : null;
}

// Items come from other people's browsers, so only keep what we understand.
// `extras` lets another room (the rave) carry more facts on each item, or refuse it by returning null.
function cleanItem(raw, extras) {
  if (!raw || typeof raw !== 'object') return null;
  const id = text(raw.id, 40), v = version(raw.v), by = text(raw.by, 40);
  if (!id || v === null || !by) return null;
  if (raw.gone) return { id, v, by, gone: true };
  const item = {
    id, v, by, order: number(raw.order, -1e12, 1e12) ?? 0, kind: raw.kind, src: '', title: text(raw.title, 120) || 'Untitled',
    who: text(raw.who, 24), length: number(raw.length, 0, 1e6), flat: Boolean(raw.flat), owner: null,
  };
  if (raw.kind === 'youtube') {
    if (!/^[\w-]{11}$/.test(raw.src)) return null;
    item.src = raw.src;
    item.flat = true;
  } else if (raw.kind === 'web') {
    try { if (new URL(raw.src).protocol !== 'https:') return null; } catch { return null; }
    item.src = String(raw.src).slice(0, 2000);
  } else if (raw.kind === 'file' || raw.kind === 'tab') {
    item.owner = text(raw.owner, 40);
    if (!item.owner) return null;
  } else if (!extras) return null;
  if (!extras) return item;
  const more = extras(raw, item);
  return more && Object.assign(item, more);
}

export class Reel {
  /** send(message, toId?) delivers to the room. `me` is a random id for this visit, `name()` is who to credit. */
  constructor({ me, name = () => '', send = () => {}, now = () => performance.now(), extras = null }) {
    Object.assign(this, { me, name, send, now, extras });
    this.items = new Map();
    this.play = { v: 0, by: '', id: null, on: false, pos: 0, at: now(), who: '', act: '' };
    this.listeners = new Set();
  }

  onChange(fn) { this.listeners.add(fn); }
  #changed(why) { for (const fn of this.listeners) fn(why); }

  // ---------- reading ----------
  get current() {
    const item = this.items.get(this.play.id);
    return item && !item.gone ? item : null;
  }
  /** Seconds into the film right now. Negative during the countdown. */
  get position() {
    const { on, pos, at } = this.play;
    return on ? pos + (this.now() - at) / 1000 : pos;
  }
  get queue() {
    return [...this.items.values()].filter(i => !i.gone && i.id !== this.play.id)
      .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
  }

  // ---------- changing ----------
  add({ kind, src = '', title, length = null, flat = false, id = this.newId(), ...rest }) {
    const last = this.queue.at(-1);
    const item = cleanItem({
      ...rest, id, kind, src, title, length, flat, v: 1, by: this.me, who: this.name(),
      owner: kind === 'file' || kind === 'tab' ? this.me : null,
      order: Math.max(last ? last.order + 1 : 0, 0),
    }, this.extras);
    if (!item || [...this.items.values()].filter(i => !i.gone).length >= MAX_ITEMS) return null;
    this.items.set(id, item);
    this.send({ t: 'item', item });
    if (this.current) this.#changed({ act: 'added', who: this.name(), title: item.title, mine: true });
    else this.#go(id, 'started');
    return item;
  }
  newId() { return this.me.slice(0, 8) + '-' + Math.random().toString(36).slice(2, 10); }

  #edit(id, patch) {
    const old = this.items.get(id);
    if (!old || old.gone) return false;
    const item = cleanItem({ ...old, ...patch, v: old.v + 1, by: this.me }, this.extras);
    if (!item) return false;
    this.items.set(id, item);
    this.send({ t: 'item', item });
    return true;
  }
  /** Swap what an item is without losing its place. */
  change(id, patch) { if (this.#edit(id, patch)) this.#changed({}); }
  setLength(id, length) { if (this.#edit(id, { length })) this.#changed({}); }
  playNext(id) {
    const first = this.queue[0];
    if (first && first.id !== id && this.#edit(id, { order: first.order - 1 })) this.#changed({});
  }
  remove(id) {
    if (id === this.play.id) return this.skip();
    if (this.#edit(id, { gone: true })) this.#changed({});
  }

  #setPlay(patch) {
    this.play = { ...this.play, pos: this.position, who: this.name(), act: '', ...patch, v: this.play.v + 1, by: this.me, at: this.now() };
    this.send({ t: 'play', play: this.#wirePlay() });
    this.#changed({ act: this.play.act, who: this.play.who, title: this.current?.title, mine: true });
  }
  #go(id, act) { this.#setPlay({ id, on: Boolean(id), pos: id ? -LEAD_IN : 0, act }); }
  #advance(act) {
    const done = this.play.id, next = this.queue[0]?.id ?? null;
    this.#go(next, act);
    if (done && this.#edit(done, { gone: true })) this.#changed({});
  }

  toggle(on = !this.play.on) { if (this.current && on !== this.play.on) this.#setPlay({ on, act: on ? 'played' : 'paused' }); }
  seek(pos) { if (this.current) this.#setPlay({ pos: Math.max(0, pos), act: 'jumped' }); }
  skip() { if (this.current) this.#advance('skipped'); }
  start(id) {
    if (!this.items.has(id) || id === this.play.id) return;
    const old = this.play.id;
    this.#go(id, 'started');
    if (old && this.#edit(old, { gone: true })) this.#changed({});
  }
  /** Everyone reports the end of a film. Only the first report still matches what's playing. */
  ended(id) { if (id && id === this.play.id) this.#advance('ended'); }

  /** Films streamed from someone's computer leave with them. */
  ownerLeft(owner) {
    if (!owner) return;
    for (const item of [...this.items.values()]) {
      if (item.gone || item.owner !== owner) continue;
      if (item.id === this.play.id) this.#advance('left'); else this.#edit(item.id, { gone: true });
    }
    this.#changed({});
  }

  // ---------- the room ----------
  #wirePlay() { const { at, ...play } = this.play; return { ...play, pos: this.position }; }

  /** Everything we know, for someone who just arrived. */
  greet(id) {
    if (this.play.v || this.items.size) this.send({ t: 'all', items: [...this.items.values()], play: this.#wirePlay() }, id);
  }

  receive(message) {
    if (!message || typeof message !== 'object') return;
    if (message.t === 'item') this.#takeItem(message.item, true);
    else if (message.t === 'play') this.#takePlay(message.play, true);
    else if (message.t === 'all' && Array.isArray(message.items)) {
      for (const item of message.items.slice(0, 1000)) this.#takeItem(item, false);
      this.#takePlay(message.play, false);
      this.#changed({});
    }
  }
  #newer(a, b) { return a.v > b.v || (a.v === b.v && a.by > b.by); }
  #takeItem(raw, tell) {
    const item = cleanItem(raw, this.extras);
    if (!item) return;
    const old = this.items.get(item.id);
    if (old && !this.#newer(item, old)) return;
    if (!old && this.items.size >= 1000) return;
    this.items.set(item.id, item);
    if (tell) this.#changed(old || item.gone ? {} : { act: 'added', who: item.who, title: item.title });
  }
  #takePlay(raw, tell) {
    if (!raw || typeof raw !== 'object') return;
    const v = version(raw.v), by = text(raw.by, 40), pos = number(raw.pos, -LEAD_IN, 1e6);
    if (v === null || pos === null || !this.#newer({ v, by }, this.play)) return;
    this.play = {
      v, by, pos, on: Boolean(raw.on), id: raw.id === null ? null : text(raw.id, 40), at: this.now(),
      who: text(raw.who, 24), act: text(raw.act, 12),
    };
    if (tell) this.#changed({ act: this.play.act, who: this.play.who, title: this.current?.title });
  }
}
