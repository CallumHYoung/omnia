import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanName, cleanColor, safeUrl, findWorld, portalUrl } from '../kit/omnia.js';
import { build, checkWorld } from '../tools/build.mjs';

const worlds = [
  { id: 'lobby', lobby: true, url: 'https://c.github.io/omnia/' },
  { id: 'starter', url: 'https://c.github.io/omnia/starter/' },
  { id: 'cave', url: 'https://friend.dev/cave/index.html' },
  { id: 'cavern', url: 'https://friend.dev/cavern' },
];

test('finds which world an address is in', () => {
  const at = href => findWorld(worlds, href)?.id ?? null;
  assert.equal(at('https://c.github.io/omnia/?portal=true'), 'lobby');
  assert.equal(at('https://c.github.io/omnia/index.html'), 'lobby');
  assert.equal(at('https://c.github.io/omnia/starter/'), 'starter');
  assert.equal(at('https://c.github.io/omnia/other/'), null);
  assert.equal(at('https://friend.dev/cave'), 'cave');
  assert.equal(at('https://friend.dev/cave/level/2'), 'cave');
  assert.equal(at('https://friend.dev/cavern/'), 'cavern');
  assert.equal(at('javascript:alert(1)'), null);
});

test('portal links carry the traveller and keep the world\'s own query', () => {
  const u = new URL(portalUrl('https://friend.dev/cave/?mode=night', { name: 'Al & Bo', color: '#ff8800', ref: 'https://c.github.io/omnia/' }));
  assert.equal(u.searchParams.get('mode'), 'night');
  assert.equal(u.searchParams.get('portal'), 'true');
  assert.equal(u.searchParams.get('username'), 'Al & Bo');
  assert.equal(u.searchParams.get('color'), 'ff8800');
  assert.equal(u.searchParams.get('ref'), 'https://c.github.io/omnia/');
  assert.equal(portalUrl('javascript:alert(1)', { name: 'x', color: '#000000' }), null);
});

test('cleans what arrives from links and other players', () => {
  assert.equal(cleanName('  a\u0000b\u202e\n  c  '), 'ab c');
  assert.equal(cleanName('x'.repeat(99)).length, 24);
  assert.equal(cleanName(null), '');
  assert.equal(cleanColor('F80'), '#ff8800');
  assert.equal(cleanColor('red;background:url(x)'), null);
  assert.equal(safeUrl('data:text/html,x'), null);
});

test('world files are checked', () => {
  const good = { title: 'A', author: 'B', url: 'https://a.b/', description: 'C', color: '#123456' };
  assert.deepEqual(checkWorld('my-world', good), []);
  assert.equal(checkWorld('My World', good).length, 1);
  assert.equal(checkWorld('a', { ...good, url: 'http://a.b/' }).length, 1);
  assert.equal(checkWorld('a', { ...good, url: undefined }).length, 1);
  assert.equal(checkWorld('a', { ...good, colour: 'x' }).length, 1);
  assert.equal(checkWorld('a', null).length, 1);
});

test('the real registry is valid', async () => {
  const { problems, data } = await build();
  assert.deepEqual(problems, []);
  assert.equal(data.worlds[0].id, 'lobby');
});
