import test from 'node:test';
import assert from 'node:assert/strict';
import { Reel, youtubeId } from '../cinema/reel.js';

// A pretend room: every reel has its own clock, and messages wait until deliver() is called.
function room(...names) {
  const post = [];
  let time = 0;
  const reels = names.map((name, i) => new Reel({
    me: name, name: () => name, now: () => time + i * 987654, // clocks that disagree wildly
    send: (m, to) => post.push({ from: name, to, m: JSON.parse(JSON.stringify(m)) }),
  }));
  const deliver = (shuffle = false) => {
    while (post.length) {
      const { from, to, m } = post.splice(shuffle ? Math.floor(Math.random() * post.length) : 0, 1)[0];
      for (const r of reels) if (r.me !== from && (!to || to === r.me)) r.receive(m);
    }
  };
  return { reels, deliver, wait: s => { time += s * 1000; } };
}
const film = n => ({ kind: 'web', src: `https://films.example/${n}.mp4`, title: 'Film ' + n });
const view = r => JSON.stringify([r.play.id, r.play.on, Math.round(r.position * 100), r.queue.map(i => i.id)]);

test('reads YouTube links', () => {
  for (const link of [
    'https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=30s', 'https://youtu.be/aqz-KE-bpKQ?si=x', 'youtube.com/shorts/aqz-KE-bpKQ',
    'https://m.youtube.com/watch?app=desktop&v=aqz-KE-bpKQ', 'https://www.youtube.com/live/aqz-KE-bpKQ',
  ]) assert.equal(youtubeId(link), 'aqz-KE-bpKQ', link);
  for (const link of ['https://evil.com/watch?v=aqz-KE-bpKQ', 'https://youtube.com/watch?v=short', 'hello', '']) assert.equal(youtubeId(link), null, link);
});

test('the first film starts itself after a countdown, the rest wait in order', () => {
  const { reels: [a, b], deliver, wait } = room('a', 'b');
  a.add(film(1)); a.add(film(2)); deliver(); b.add(film(3)); deliver();
  assert.equal(b.current.title, 'Film 1');
  assert.equal(Math.round(b.position), -3);
  wait(10);
  assert.equal(Math.round(a.position), 7);
  assert.equal(Math.round(b.position), 7);
  assert.deepEqual(a.queue.map(i => i.title), ['Film 2', 'Film 3']);
  assert.equal(view(a), view(b));
});

test('pause, seek and play reach everyone', () => {
  const { reels: [a, b], deliver, wait } = room('a', 'b');
  a.add(film(1)); deliver(); wait(20);
  b.toggle(); deliver(); wait(100);
  assert.equal(Math.round(a.position), 17);
  assert.equal(a.play.on, false);
  a.seek(60); deliver(); b.toggle(); deliver(); wait(5);
  assert.equal(Math.round(a.position), 65);
  assert.equal(view(a), view(b));
});

test('someone arriving late gets the film at the right moment', () => {
  const { reels: [a, b, late], deliver, wait } = room('a', 'b', 'late');
  a.add(film(1)); a.add(film(2)); deliver(); wait(30);
  late.items.clear(); // as if they had only just opened the page
  late.play = { v: 0, by: '', id: null, on: false, pos: 0, at: 0 };
  a.greet('late'); b.greet('late'); deliver(); wait(5);
  assert.equal(Math.round(late.position), 32);
  assert.equal(late.queue.length, 1);
});

test('everyone reporting the end only moves on by one film', () => {
  const { reels, deliver } = room('a', 'b', 'c');
  for (const n of [1, 2, 3]) { reels[0].add(film(n)); }
  deliver();
  const id = reels[0].play.id;
  reels.forEach(r => r.ended(id));
  deliver();
  for (const r of reels) { assert.equal(r.current.title, 'Film 2'); assert.equal(r.queue.length, 1); }
  reels[2].ended(id); // a slow computer reports late
  assert.equal(reels[2].current.title, 'Film 2');
});

test('copies agree after everyone presses everything at once, in any order', () => {
  for (let round = 0; round < 60; round++) {
    const { reels, deliver, wait } = room('a', 'b', 'c', 'd');
    for (let i = 0; i < 40; i++) {
      const r = reels[Math.floor(Math.random() * 4)], pick = r.queue[Math.floor(Math.random() * r.queue.length)];
      [() => r.add(film(i)), () => r.add(film(i)), () => r.toggle(), () => r.seek(Math.random() * 90), () => r.skip(), () => pick && r.remove(pick.id),
        () => pick && r.playNext(pick.id), () => pick && r.start(pick.id)][Math.floor(Math.random() * 8)]();
      if (Math.random() < 0.3) { deliver(true); wait(Math.random()); }
    }
    deliver(true);
    const same = new Set(reels.map(r => JSON.stringify([r.play.id, r.play.on, r.play.v, r.queue.map(i => i.id)])));
    assert.equal(same.size, 1);
  }
});

test('films from a computer go when their owner does', () => {
  const { reels: [a, b], deliver } = room('a', 'b');
  a.add({ kind: 'file', title: 'Holiday.mp4' }); a.add(film(2)); deliver();
  assert.equal(b.current.owner, 'a');
  b.ownerLeft('a');
  assert.equal(b.current.title, 'Film 2');
});

test('ignores broken or hostile messages', () => {
  const { reels: [a] } = room('a');
  const base = { id: 'x', v: 1, by: 'z', title: 'T' };
  for (const m of [null, 5, {}, { t: 'all' }, { t: 'item' }, { t: 'play', play: { v: 'no' } }, { t: 'play', play: { v: 5, by: 'z', pos: NaN } },
    { t: 'item', item: { ...base, kind: 'web', src: 'javascript:alert(1)' } }, { t: 'item', item: { ...base, kind: 'youtube', src: '"><script>' } },
    { t: 'item', item: { ...base, kind: 'other' } }, { t: 'item', item: { ...base, v: 1e300, kind: 'youtube', src: 'aqz-KE-bpKQ' } },
  ]) a.receive(m);
  assert.equal(a.items.size, 0);
  assert.equal(a.play.v, 0);
});
