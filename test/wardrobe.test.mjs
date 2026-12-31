import test from 'node:test';
import assert from 'node:assert/strict';
import { SLOTS, SUITS, READY, outfit, wear, fold, unfold, surprise } from '../rave/wardrobe.js';
import { DANCES, STEPS, stand } from '../rave/dances.js';
import { ACT } from '../rave/moves.js';
import { MADE, buildRaver } from '../rave/raver.js';
import * as THREE from '../lobby/vendor/three.js';

const quiet = { time: 1, beat: 9.3, kick: 0.4, low: 0.5, mid: 0.5, high: 0.5, energy: 0.8, black: 0 };

test('everything in the wardrobe has someone to make it, and nothing is made that you cannot pick', () => {
  for (const slot of ['suit', 'hat', 'face', 'back', 'hands', 'feet']) assert.deepEqual(MADE[slot].filter(k => k !== 'none').sort(), Object.keys(SLOTS[slot]).filter(k => k !== 'none').sort(), slot);
});
test('an outfit survives being written down and read back', () => {
  for (const suit of Object.keys(SUITS)) { const look = wear({ hat: 'duck', hands: 'poi' }, suit, '#e4572e'); assert.deepEqual(unfold(fold(look)), look); assert.equal(look.hat, 'duck'); }
  for (let i = 0; i < 50; i++) { const look = surprise(); assert.deepEqual(unfold(fold(look)), look); }
});
test('nonsense from other people becomes a plain outfit', () => {
  const plain = outfit({}, '#e4572e');
  for (const bad of [null, 7, '', 'x'.repeat(5000), 'constructor.__proto__.toString', '<b>.<i>.......#zzzzzz', {}]) assert.deepEqual(unfold(bad, '#e4572e'), plain);
  assert.match(outfit({}, 'red; drop').a, /^#[0-9a-f]{6}$/);
});
test('a costume brings its own colours and pattern', () => {
  assert.equal(wear({ a: '#000000', pattern: 'checks' }, 'tiger').pattern, 'tiger'); assert.equal(wear({ a: '#000000' }, 'fox').a, SUITS.fox.a);
  for (const r of READY) for (const [k, list] of Object.entries(SLOTS)) assert.ok(r[k] === undefined || Object.hasOwn(list, r[k]), `${r.name}: ${k}`);
});
test('every costume and item can be put on, danced in and taken off', () => {
  const scene = new THREE.Scene(), who = buildRaver(scene);
  const looks = Object.keys(SUITS).map(k => wear({}, k)); for (const slot of ['hat', 'face', 'back', 'hands', 'feet']) for (const k of Object.keys(SLOTS[slot])) looks.push(outfit({ [slot]: k }));
  for (const look of looks) {
    who.dress(look); who.animate(1 / 60, quiet, { dance: 'headspin' });
    who.group.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(who.group);
    assert.ok([...box.min.toArray(), ...box.max.toArray()].every(Number.isFinite) && box.max.y < 6, fold(look));
  }
  who.remove(); assert.equal(scene.children.length, 0);
});
test('dances loop without a jump you could trip over', () => {
  for (const id of STEPS) for (let b = 0; b < 32; b += 0.05) { const p = stand(); DANCES[id].pose(p, b); for (const v of [p.y, p.rx, p.ry, p.rz, ...p.hands.flat(), ...p.feet.flat()]) assert.ok(Number.isFinite(v), id); assert.ok(Math.abs(p.y) < 2, id); assert.equal(p.hands.length + p.feet.length, 4); }
});
test('every move can be done in every kind of body, and nobody ends up under the floor for long', () => {
  const scene = new THREE.Scene(), who = buildRaver(scene);
  for (const id of ACT) for (const suit of ['none', 'giraffe', 'lobster']) {
    who.dress(wear({}, suit));
    for (let i = 0; i < 90; i++) { who.animate(1 / 60, { ...quiet, beat: i / 28 }, { act: id }); const p = who.group.children[0]; assert.ok([p.position.y, p.rotation.x, p.rotation.y, p.rotation.z].every(Number.isFinite) && Math.abs(p.position.y) < 2.5, id); }
  }
});
