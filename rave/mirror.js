// Little pictures of what's in the wardrobe, taken with the same 3D the Dome uses. Each is made once, a few per second, when first needed.
import * as THREE from '../lobby/vendor/three.js';
import { buildRaver, tick } from './raver.js';

const film = x => { x *= 0.72; x = Math.min(1, Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14))); return x < 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055; };
const POSED = { time: 1, beat: 3.12, kick: 0.6, low: 0.8, mid: 0.65, high: 0.5, energy: 0.8, black: 0 };

export function buildMirror(renderer, SIZE = 176) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.1, 30), target = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, samples: 4 });
  const key = new THREE.DirectionalLight('#fff2e4', 5), back = new THREE.DirectionalLight('#b48cff', 4); key.position.set(-2, 4, 5); back.position.set(3, 3, -4);
  scene.add(new THREE.HemisphereLight('#ffffff', '#4a4058', 3), key, back);
  const model = buildRaver(scene), pixels = new Uint16Array(SIZE * SIZE * 4), canvas = document.createElement('canvas'), done = new Map(), waiting = [];
  canvas.width = canvas.height = SIZE;
  const ink = canvas.getContext('2d'), sheet = ink.createImageData(SIZE, SIZE), un = THREE.DataUtils.fromHalfFloat;
  /** focus: where to look, [height of the middle, how much fits, turn]. Leave the first two at 0 to fit the whole outfit in. */
  function snap(look, [middle, fits, turn]) {
    model.dress(look); model.animate(1, POSED); model.group.rotation.y = turn; fits ||= Math.max(2.35, model.tall * 1.28); middle ||= model.tall * 0.56;
    camera.position.set(0, middle + 0.25, fits / Math.tan(12 * Math.PI / 180) / 2); camera.lookAt(0, middle, 0);
    tick(POSED);
    const solid = renderer.getClearAlpha(); renderer.setClearAlpha(0);
    renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, camera); renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, pixels); renderer.setRenderTarget(null); renderer.setClearAlpha(solid);
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) { const from = (y * SIZE + x) * 4, to = ((SIZE - 1 - y) * SIZE + x) * 4; for (let c = 0; c < 3; c++) sheet.data[to + c] = film(un(pixels[from + c])) * 255; sheet.data[to + 3] = Math.min(1, un(pixels[from + 3])) * 255; }
    ink.putImageData(sheet, 0, 0); return canvas.toDataURL();
  }
  return {
    /** Fill in an <img>, now or when its turn comes. */
    picture(img, key, look, focus) { if (done.has(key)) img.src = done.get(key); else waiting.push({ img, key, look, focus }); },
    /** Forget the ones nobody is looking at any more, then take one picture. Call once a frame, before `tick`. */
    work() {
      let next; while ((next = waiting.shift()) && !next.img.isConnected);
      if (!next) return;
      if (!done.has(next.key)) done.set(next.key, snap(next.look, next.focus));
      next.img.src = done.get(next.key);
    },
    snap,
  };
}
