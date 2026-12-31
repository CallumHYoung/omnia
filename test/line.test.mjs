import test from 'node:test';
import assert from 'node:assert/strict';
import { Line } from '../rave/line.js';

function club(...names) {
  const post = [];
  let time = 0;
  const lines = names.map((name, i) => new Line({
    me: name, name: () => name, now: () => time + i * 55555, send: (m, to) => post.push({ from: name, to, m: JSON.parse(JSON.stringify(m)) }),
  }));
  const deliver = () => { while (post.length) { const { from, to, m } = post.shift(); for (const l of lines) if (l.me !== from && (!to || to === l.me)) l.reel.receive(m); } };
  return { lines, deliver, wait: s => { time += s * 1000; } };
}
const video = (n, room = 'deep') => ({ kind: 'web', src: `https://sets.example/${n}.mp4`, title: 'Set ' + n, room });

test('one video each, then the booth passes on, and the room changes with the DJ', () => {
  const { lines: [a, b, c], deliver } = club('a', 'b', 'c');
  a.stepUp(video(1, 'foundry')); deliver(); b.stepUp(video(2, 'carnival')); deliver(); c.stepUp(video(3)); deliver();
  assert.ok(a.myTurn && !b.myTurn);
  assert.deepEqual(c.waiting.map(i => i.dj), ['b', 'c']);
  assert.equal(c.place, 2);
  for (const l of [a, b, c]) l.reel.ended(l.set.id); // everyone's player notices the end at once
  deliver();
  for (const l of [a, b, c]) { assert.equal(l.set.dj, 'b'); assert.equal(l.set.room, 'carnival'); assert.deepEqual(l.waiting.map(i => i.dj), ['c']); }
});

test('going again means the back of the line', () => {
  const { lines: [a, b], deliver } = club('a', 'b');
  a.stepUp(video(1)); deliver(); b.stepUp(video(2)); deliver(); a.stepUp(video(3)); deliver();
  assert.deepEqual(b.waiting.map(i => i.dj), ['b', 'a']);
});

test('changing your pick keeps your place, and you only ever hold one', () => {
  const { lines: [a, b, c], deliver } = club('a', 'b', 'c');
  a.stepUp(video(1)); deliver(); b.stepUp(video(2)); deliver(); c.stepUp(video(3)); deliver();
  b.stepUp(video(9, 'foundry')); deliver();
  assert.deepEqual(a.waiting.map(i => [i.dj, i.title, i.room]), [['b', 'Set 9', 'foundry'], ['c', 'Set 3', 'deep']]);
  b.stepUp({ kind: 'file', title: 'Mine', room: 'deep' }); deliver();
  assert.deepEqual(a.waiting.map(i => [i.dj, i.title]), [['b', 'Mine'], ['c', 'Set 3']]);
  b.stepUp(video(4)); deliver();
  assert.deepEqual(a.waiting.map(i => [i.dj, i.title]), [['b', 'Set 4'], ['c', 'Set 3']]);
});

test('someone leaving gives up their place, but a set that can finish does', () => {
  const { lines: [a, b, c], deliver } = club('a', 'b', 'c');
  a.stepUp(video(1)); deliver(); b.stepUp(video(2)); deliver(); c.stepUp(video(3)); deliver();
  a.left('b'); c.left('b'); deliver();
  assert.deepEqual(a.waiting.map(i => i.dj), ['c']);
  c.left('a'); deliver();
  assert.equal(c.set.title, 'Set 1');
  const two = club('a', 'b');
  two.lines[0].stepUp({ kind: 'file', title: 'From my disk', room: 'deep' }); two.deliver();
  two.lines[1].left('a'); two.deliver();
  assert.equal(two.lines[1].set, null);
});

test('refuses nonsense from other browsers', () => {
  const { lines: [a] } = club('a');
  for (const bad of [{ dj: '' }, { kind: 'house', src: 'nowhere' }, { kind: 'script' }, { src: 'javascript:alert(1)' }]) {
    a.reel.receive({ t: 'item', item: { id: 'x', v: 1, by: 'z', dj: 'z', kind: 'web', src: 'https://ok.example/a.mp4', room: 'deep', ...bad } });
    assert.equal(a.reel.items.size, 0);
  }
  a.reel.receive({ t: 'item', item: { id: 'x', v: 1, by: 'z', dj: 'z', kind: 'web', src: 'https://ok.example/a.mp4', room: '../../etc' } });
  assert.equal(a.waiting[0].room, 'foundry');
});
