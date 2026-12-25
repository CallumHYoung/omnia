// The little person everyone walks around as, plus the name and speech bubble above them.
import * as THREE from './vendor/three.js';

export const MOVES = ['', 'wave', 'dance', 'sit'];

const dark = new THREE.MeshLambertMaterial({ color: '#16202b' });
const white = new THREE.Color('#ffffff');
const body = new THREE.CapsuleGeometry(0.42, 0.62, 6, 18);
const hand = new THREE.SphereGeometry(0.14, 10, 8);
const foot = new THREE.SphereGeometry(0.19, 10, 8).scale(1, 0.65, 1.35);
const eye = new THREE.SphereGeometry(0.075, 8, 8).scale(1, 1.35, 0.6);
const pack = new THREE.BoxGeometry(0.52, 0.52, 0.26);

export function buildAvatar(scene, tagLayer) {
  const group = new THREE.Group();
  const lean = new THREE.Group();
  group.add(lean);
  const coat = new THREE.MeshLambertMaterial();
  const trim = new THREE.MeshLambertMaterial();
  const part = (geometry, material, x, y, z) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z); m.castShadow = true;
    lean.add(m);
    return m;
  };
  part(body, coat, 0, 0.92, 0);
  part(pack, trim, 0, 0.9, -0.44);
  const eyes = [-0.15, 0.15].map(x => part(eye, dark, x, 1.2, 0.385)), blink = Math.random() * 4;
  const hands = [-1, 1].map(s => part(hand, trim, s * 0.53, 0.8, 0.05));
  const feet = [-1, 1].map(s => part(foot, trim, s * 0.2, 0.13, 0.04));
  scene.add(group);

  const tag = document.createElement('div');
  tag.className = 'tag';
  const bubble = document.createElement('div');
  bubble.className = 'bubble'; bubble.hidden = true;
  const name = document.createElement('div');
  name.className = 'name';
  tag.append(bubble, name);
  tagLayer.append(tag);

  let stride = 0, quietAt = 0;
  const head = new THREE.Vector3();

  return {
    group,
    dress({ name: text, color }) {
      name.textContent = text;
      coat.color.set(color);
      trim.color.set(color).lerp(white, 0.45);
      if (coat.color.r + coat.color.g + coat.color.b > 2.2) trim.color.set('#8fa0ad'); // pale coats still need contrast
    },
    speak(text) {
      bubble.textContent = text; bubble.hidden = false;
      quietAt = performance.now() + 4000 + text.length * 50;
    },
    animate(dt, time, speed, airborne, move) {
      const walking = speed > 0.4;
      for (const e of eyes) e.scale.y = (time + blink) % 4.3 < 0.13 ? 0.12 : 1;
      stride += dt * Math.min(speed, 12) * 1.75;
      const swing = walking ? Math.sin(stride) : 0;
      const sit = move === 'sit', dance = move === 'dance', wave = move === 'wave';
      const ease = 1 - Math.exp(-dt * 16);
      const to = (o, k, value) => { o[k] += (value - o[k]) * ease; };
      to(lean.position, 'y', sit ? -0.12 : walking ? Math.abs(Math.cos(stride)) * 0.09 : dance ? Math.abs(Math.sin(time * 7)) * 0.22 : Math.sin(time * 2) * 0.012);
      to(lean.rotation, 'x', airborne ? -0.12 : walking ? Math.min(speed, 10) * 0.016 : sit ? -0.08 : 0);
      to(lean.rotation, 'z', dance ? Math.sin(time * 7) * 0.22 : 0);
      to(lean.rotation, 'y', dance ? Math.sin(time * 3.5) * 0.9 : 0);
      feet.forEach((f, i) => {
        const s = i ? -1 : 1;
        to(f.position, 'z', sit ? 0.5 : 0.04 + s * swing * 0.3);
        to(f.position, 'y', sit ? 0.3 : airborne ? 0.02 : 0.13 + (walking ? Math.max(0, s * Math.cos(stride)) * 0.14 : 0));
      });
      hands.forEach((h, i) => {
        const s = i ? 1 : -1;
        const raised = airborne || dance || (wave && i);
        to(h.position, 'y', raised ? 1.45 + (dance ? Math.sin(time * 7 + i * 3) * 0.22 : 0) : 0.8);
        to(h.position, 'x', s * (wave && i ? 0.62 + Math.sin(time * 11) * 0.2 : 0.53));
        to(h.position, 'z', sit ? 0.28 : 0.05 + s * swing * 0.22);
      });
    },
    placeTag(camera, width, height) {
      if (!bubble.hidden && performance.now() > quietAt) bubble.hidden = true;
      head.copy(group.position); head.y += 1.95;
      const distance = head.distanceTo(camera.position);
      head.project(camera);
      const visible = head.z < 1 && distance < 45;
      tag.style.visibility = visible ? '' : 'hidden';
      if (!visible) return;
      const x = (head.x * 0.5 + 0.5) * width, y = (-head.y * 0.5 + 0.5) * height;
      tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      tag.style.zIndex = String(Math.round(1000 - distance * 10));
    },
    remove() { scene.remove(group); coat.dispose(); trim.dispose(); tag.remove(); },
  };
}
