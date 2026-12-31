// The DJ line. You step up with one video and the room you want for it. When it ends, the booth passes to whoever is next.
// To go again, line up again. The syncing underneath is the cinema's reel, so everyone agrees on whose turn it is.
import { Reel } from '../cinema/reel.js';

export const ROOMS = ['foundry', 'carnival', 'deep'];
const plain = (value, max) => String(value ?? '').replace(/\p{C}/gu, '').slice(0, max);

function extras(raw, item) {
  const dj = plain(raw.dj, 40);
  if (!dj) return null;
  if (raw.kind === 'house') {
    if (!ROOMS.includes(raw.src)) return null;
    item.src = raw.src;
  } else if (!['web', 'youtube', 'file', 'tab'].includes(raw.kind)) return null;
  return { dj, room: ROOMS.includes(raw.room) ? raw.room : ROOMS[0] };
}

export class Line {
  constructor({ me, name, send, now }) {
    this.me = me;
    this.reel = new Reel({ me, name, send, now, extras });
  }
  /** What's playing: { dj, who, title, room, ... } or null when the house DJ has the booth. */
  get set() { return this.reel.current; }
  get myTurn() { return this.set?.dj === this.me; }
  /** Who's waiting, in order. One place each, so a second one from the same person is ignored. */
  get waiting() {
    const seen = new Set();
    return this.reel.queue.filter(i => !seen.has(i.dj) && seen.add(i.dj));
  }
  get mine() { return this.waiting.find(i => i.dj === this.me) ?? null; }
  get place() { return this.waiting.findIndex(i => i.dj === this.me) + 1; }

  /** Step up, or change your pick if you're already waiting. Changing it keeps your place. */
  stepUp({ room, ...pick }) {
    const already = this.mine;
    if (already && pick.kind !== 'file' && pick.kind !== 'tab' && !already.owner) {
      this.reel.change(already.id, { src: '', length: null, flat: false, ...pick, room });
      return this.reel.items.get(already.id);
    }
    const order = already?.order;
    if (already) this.reel.remove(already.id);
    const item = this.reel.add({ ...pick, room, dj: this.me });
    if (item && order !== undefined) this.reel.change(item.id, { order });
    return item;
  }
  changeRoom(room) { const i = this.myTurn ? this.set : this.mine; if (i && i.room !== room) this.reel.change(i.id, { room }); }
  stepDown() { if (this.mine) this.reel.remove(this.mine.id); }
  /** End the set early. Yours to press, or anyone's once the DJ has gone or the floor has voted. */
  passOn() { this.reel.skip(); }
  /** Someone went home. Their place goes too. A set that can play without them finishes first. */
  left(dj) {
    if (!dj) return;
    for (const i of this.reel.queue) if (i.dj === dj) this.reel.remove(i.id);
    this.reel.ownerLeft(dj);
  }
}
