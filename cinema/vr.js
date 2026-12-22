// Watching in a headset: entering VR, pointing, walking with the sticks, and a control tray floating in front of you.
import * as THREE from '../lobby/vendor/three.js';

const W = 1024, H = 560;

/**
 * actions: { toggle, back, forward, skip, seek(fraction), quieter, louder, shelf(index), sit(seat), leave(world) }
 * status(): what the tray should say right now
 */
export function setupVR({ renderer, scene, camera, rig, theatre, status, actions, onStart, onEnd }) {
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');

  // ---- tray ----
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const tray = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.35), new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false }));
  tray.rotation.x = -0.85;
  tray.visible = false;
  rig.add(tray);

  let buttons = [], drawn = '', pointedAt = null, awakeUntil = 0;
  const fit = (words, x, y, max, size, weight = 700) => {
    do { g.font = `${weight} ${size}px Overpass, sans-serif`; size -= 2; } while (g.measureText(words).width > max && size > 20);
    g.fillText(words, x, y, max);
  };
  function drawTray() {
    const s = status();
    const key = JSON.stringify([s, pointedAt]);
    if (key === drawn) return;
    drawn = key;
    buttons = [];
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#16202b'; g.beginPath(); g.roundRect(0, 0, W, H, 36); g.fill();
    g.textBaseline = 'middle';
    const button = (id, label, x, y, w, h, strong) => {
      const over = pointedAt === id;
      buttons.push({ id, x, y, w, h });
      g.fillStyle = over ? '#ffd970' : strong ? '#ffc83d' : '#2b3b4c';
      g.beginPath(); g.roundRect(x, y, w, h, 18); g.fill();
      g.fillStyle = over || strong ? '#16202b' : '#ffffff';
      g.textAlign = 'center'; fit(label, x + w / 2, y + h / 2 + 3, w - 24, 38);
    };
    g.textAlign = 'left'; g.fillStyle = '#ffffff';
    if (s.title) {
      fit(s.title, 48, 66, W - 96, 50, 900);
      g.fillStyle = '#b9c4ce'; fit(s.next ? 'Next: ' + s.next : 'Nothing queued after this', 48, 122, W - 96, 32, 500);
      if (s.length) {
        buttons.push({ id: 'seek', x: 48, y: 150, w: W - 96, h: 76 });
        g.fillStyle = '#3a4c5e'; g.beginPath(); g.roundRect(48, 180, W - 96, 16, 8); g.fill();
        g.fillStyle = '#ffc83d'; g.beginPath(); g.roundRect(48, 180, Math.max(16, (W - 96) * s.fraction), 16, 8); g.fill();
      }
      g.fillStyle = '#ffffff'; g.fillText(s.clock, 48, 240);
      button('back', '-10 s', 48, 280, 200, 110); button('toggle', s.on ? 'Pause' : 'Play', 268, 280, 280, 110, true);
      button('forward', '+10 s', 568, 280, 200, 110); button('skip', 'Skip', 788, 280, 188, 110);
    } else {
      fit('Nothing playing', 48, 66, W - 96, 50, 900);
      g.fillStyle = '#b9c4ce'; fit('Pick a short film, or ask someone on a computer to add one.', 48, 122, W - 96, 32, 500);
      s.shelf.forEach((name, i) => button('shelf' + i, name, 48 + i * 316, 190, 296, 200, i === 0));
    }
    button('quieter', 'Quieter', 48, 414, 250, 100); button('louder', 'Louder', 726, 414, 250, 100);
    g.textAlign = 'center'; g.fillStyle = '#ffffff'; fit(s.volume ? `Volume ${s.volume}` : 'Muted', W / 2, 466, 380, 38);
    texture.needsUpdate = true;
  }

  // ---- pointing ----
  const ray = new THREE.Raycaster(), turn = new THREE.Matrix4();
  const beam = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]);
  const hands = [0, 1].map(i => {
    const hand = renderer.xr.getController(i);
    const line = new THREE.Line(beam, new THREE.LineBasicMaterial({ color: '#ffc83d', transparent: true, opacity: 0.7 }));
    line.visible = false;
    hand.add(line);
    rig.add(hand);
    hand.addEventListener('connected', e => { hand.userData.source = e.data; });
    hand.addEventListener('disconnected', () => { hand.userData.source = null; line.visible = false; });
    hand.addEventListener('selectstart', () => press(hand));
    return { hand, line };
  });

  function look(hand) {
    turn.identity().extractRotation(hand.matrixWorld);
    ray.ray.origin.setFromMatrixPosition(hand.matrixWorld);
    ray.ray.direction.set(0, 0, -1).applyMatrix4(turn);
    const onTray = ray.intersectObject(tray)[0];
    if (onTray) {
      const x = onTray.uv.x * W, y = (1 - onTray.uv.y) * H;
      const b = buttons.find(k => x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h);
      return { distance: onTray.distance, tray: true, button: b?.id ?? null, fraction: b ? (x - b.x) / b.w : 0 };
    }
    const seat = ray.intersectObjects(theatre.seatMeshes)[0];
    for (const d of theatre.doors) {
      const t = (d.place.z - ray.ray.origin.z) / ray.ray.direction.z;
      if (!(t > 0) || t > 40 || (seat && seat.distance < t)) continue;
      const x = ray.ray.origin.x + ray.ray.direction.x * t, y = ray.ray.origin.y + ray.ray.direction.y * t;
      if (Math.abs(x - d.x) < 1.4 && y > 2.7 && y < 6.3) return { distance: t, door: d.world };
    }
    return seat ? { distance: seat.distance, seat: seat.instanceId } : null;
  }
  function press(hand) {
    const at = look(hand);
    awakeUntil = performance.now() + 5000;
    if (!at) return;
    if (at.button === 'seek') actions.seek(at.fraction);
    else if (at.button?.startsWith('shelf')) actions.shelf(Number(at.button.slice(5)));
    else if (at.button) actions[at.button]();
    else if (at.door) actions.leave(at.door);
    else if (at.seat !== undefined) actions.sit(theatre.seats[at.seat]);
  }

  // ---- where your head is ----
  const head = new THREE.Vector3(), facing = new THREE.Vector3();
  const readHead = () => { camera.getWorldPosition(head); camera.getWorldDirection(facing); };
  let settle = null;

  /** Moves the room around the wearer so their real head ends up at x, z, looking along yaw. */
  function place({ x, y, z, yaw = 0, seated }) { settle = { x, y, z, yaw, seated }; }
  function settleNow() {
    const local = camera.position, forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    if (local.lengthSq() < 0.0001) return; // the headset hasn't reported yet
    const { x, y, z, yaw, seated } = settle;
    settle = null;
    const spin = yaw - Math.atan2(-forward.x, -forward.z), c = Math.cos(spin), s = Math.sin(spin);
    rig.rotation.y = spin;
    rig.position.set(x - (local.x * c + local.z * s), y + (seated ? Math.min(0, 1.3 - local.y) : 0), z - (-local.x * s + local.z * c));
    const ahead = 0.62, flat = Math.hypot(forward.x, forward.z) || 1;
    tray.position.set(local.x + (forward.x / flat) * ahead, local.y - 0.52, local.z + (forward.z / flat) * ahead);
    tray.rotation.set(-0.85, Math.atan2(-forward.x, -forward.z), 0, 'YXZ');
    rig.updateMatrixWorld(true);
  }

  let turned = false;
  /** Reads the sticks. Returns how far to walk this frame, in room directions. */
  function sticks(dt) {
    let x = 0, z = 0, spin = 0;
    for (const { hand } of hands) {
      const source = hand.userData.source, axes = source?.gamepad?.axes;
      if (!axes) continue;
      const [sx, sy] = axes.length >= 4 ? [axes[2], axes[3]] : [axes[0] || 0, axes[1] || 0];
      if (source.handedness === 'right') spin = sx;
      else { x = Math.abs(sx) > 0.15 ? sx : 0; z = Math.abs(sy) > 0.15 ? sy : 0; }
    }
    if (Math.abs(spin) < 0.4) turned = false;
    else if (Math.abs(spin) > 0.7 && !turned) {
      turned = true;
      const angle = -Math.sign(spin) * Math.PI / 6;
      readHead();
      rig.position.sub(head).applyAxisAngle(rig.up, angle).add(head);
      rig.rotation.y += angle;
    }
    const flat = Math.hypot(facing.x, facing.z) || 1, fx = facing.x / flat, fz = facing.z / flat;
    return { x: (-fx * z - fz * x) * 2.6 * dt, z: (-fz * z + fx * x) * 2.6 * dt };
  }

  renderer.xr.addEventListener('sessionstart', () => { tray.visible = true; awakeUntil = performance.now() + 8000; onStart(); });
  renderer.xr.addEventListener('sessionend', () => {
    tray.visible = false;
    settle = null;
    for (const { line } of hands) line.visible = false;
    theatre.lift(null);
    onEnd();
  });

  return {
    head, facing, place, sticks,
    get active() { return renderer.xr.isPresenting; },
    async supported() { try { return Boolean(await navigator.xr?.isSessionSupported('immersive-vr')); } catch { return false; } },
    async enter() {
      const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
      await renderer.xr.setSession(session);
    },
    leave: () => renderer.xr.getSession()?.end(),
    /** Call once per frame while in VR, before drawing. */
    update(dt) {
      if (settle) settleNow();
      readHead();
      let seat = null;
      pointedAt = null;
      for (const { hand, line } of hands) {
        if (!hand.userData.source) continue;
        const at = look(hand);
        if (at?.tray) { pointedAt = at.button ?? pointedAt; awakeUntil = performance.now() + 3500; }
        if (at?.seat !== undefined) seat = at.seat;
        line.visible = Boolean(at) && performance.now() < awakeUntil + 60000;
        line.scale.z = at ? at.distance : 1;
        line.material.opacity = at?.tray || at?.door ? 0.8 : 0.25;
      }
      theatre.lift(seat);
      drawTray();
      // Dim the tray while nobody is using it, so it doesn't glow under the film.
      const want = performance.now() < awakeUntil ? 1 : 0.22;
      tray.material.opacity += (want - tray.material.opacity) * (1 - Math.exp(-dt * 5));
    },
  };
}

/** Names and speech for headsets, where the normal web page labels can't be seen. */
export function buildLabel(scene) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 160 });
  const g = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }));
  sprite.scale.set(1.2, 0.375, 1);
  sprite.visible = false;
  scene.add(sprite);
  let drawn = '', words = '', until = 0;
  return {
    sprite,
    speak(message) { words = message; until = performance.now() + 5000 + message.length * 50; },
    draw(name) {
      const now = performance.now() < until ? words : '';
      if (drawn === name + '\n' + now) return;
      drawn = name + '\n' + now;
      g.clearRect(0, 0, 512, 160);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const plate = (text, y, size, back, front) => {
        g.font = `700 ${size}px Overpass, sans-serif`;
        const w = Math.min(500, g.measureText(text).width + 32);
        g.fillStyle = back; g.beginPath(); g.roundRect(256 - w / 2, y - size * 0.75, w, size * 1.5, 12); g.fill();
        g.fillStyle = front; g.fillText(text, 256, y + 3, 480);
      };
      if (now) plate(now.length > 60 ? now.slice(0, 58) + '…' : now, 44, 38, '#ffffff', '#16202b');
      plate(name, 122, 34, '#16202b', '#ffffff');
      texture.needsUpdate = true;
    },
    get talking() { return performance.now() < until; },
    remove() { scene.remove(sprite); texture.dispose(); sprite.material.dispose(); },
  };
}
