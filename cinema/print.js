// Everything drawn flat: the carpet, posters, signs, and the cards that appear on the screen.
import * as THREE from '../lobby/vendor/three.js';

const TITLE = 'Limelight, Georgia, serif', TEXT = 'Overpass, "Segoe UI", sans-serif';
const CREAM = '#f4e6c6', GOLD = '#d9a648', NIGHT = '#120c0e';

/** Resolves once the lettering is ready to draw with. */
export const lettering = () => Promise.all([`40px Limelight`, '900 40px Overpass', '700 40px Overpass', '500 40px Overpass'].map(f => document.fonts.load(f))).catch(() => {});

function canvasTexture(width, height) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { g: canvas.getContext('2d'), canvas, texture };
}

/** Writes words as large as they'll go, up to size. Returns the size used. */
function fit(g, words, x, y, max, size, font, weight = '', least = 18) {
  do { g.font = `${weight} ${size}px ${font}`.trim(); size -= 2; } while (g.measureText(words).width > max && size > least);
  g.fillText(words, x, y, max);
  return size;
}

/** Splits words over at most `most` lines that fit. */
function wrap(g, words, max, most) {
  const lines = [];
  let line = '';
  for (const word of words.split(/\s+/)) {
    const longer = line ? line + ' ' + word : word;
    if (line && g.measureText(longer).width > max) { lines.push(line); line = word; } else line = longer;
  }
  lines.push(line);
  return lines.length <= most ? lines : [...lines.slice(0, most - 1), lines.slice(most - 1).join(' ')];
}

// ---------- carpet ----------

/** Overlapping fans, in a square that repeats. */
export function carpetTexture() {
  const { g, texture } = canvasTexture(512, 512);
  g.fillStyle = '#4a1c26'; g.fillRect(0, 0, 512, 512);
  const fan = (x, y) => {
    g.save();
    g.beginPath(); g.arc(x, y, 128, Math.PI, 0); g.closePath(); g.clip();
    for (const [r, color] of [[128, '#c08a3e'], [121, '#4a1c26'], [98, '#1e5552'], [74, '#c08a3e'], [69, '#6d2530'], [42, '#c08a3e'], [37, '#2a1218']]) {
      g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    g.strokeStyle = '#c08a3e'; g.lineWidth = 3;
    for (let i = 1; i < 8; i++) { const a = Math.PI + i * Math.PI / 8; g.beginPath(); g.moveTo(x + Math.cos(a) * 74, y + Math.sin(a) * 74); g.lineTo(x + Math.cos(a) * 98, y + Math.sin(a) * 98); g.stroke(); }
    g.restore();
  };
  for (let row = 0; row <= 5; row++) for (let i = -1; i <= 2; i++) fan(i * 256 + (row % 2 ? 128 : 0), row * 128);
  // the pile
  const pixels = g.getImageData(0, 0, 512, 512), d = pixels.data;
  for (let i = 0; i < d.length; i += 4) { const k = 0.86 + ((i * 7919) % 97) / 97 * 0.22; d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; }
  g.putImageData(pixels, 0, 0);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

// ---------- posters and signs, all on one sheet ----------

const SHEET = 2048;
/** Where each print sits on the sheet: x, y, width, height. */
export const PRINTS = {
  llama: [0, 0, 640, 960], bunny: [660, 0, 640, 960], sintel: [1320, 0, 640, 960],
  snacks: [0, 980, 1400, 220], menu: [0, 1220, 900, 620], rows: [920, 1220, 1080, 180], lounge: [920, 1420, 1080, 220],
};
/** A flat print, width metres wide. `part` picks one of several across, as [which, of]. */
export function print(name, width, part = [0, 1]) {
  const [x, y, w, h] = PRINTS[name], piece = w / part[1], left = x + part[0] * piece;
  const g = new THREE.PlaneGeometry(width, width * h / piece, 4, 4), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (left + uv.getX(i) * piece) / SHEET, 1 - (y + (1 - uv.getY(i)) * h) / SHEET);
  return g;
}

export function printSheet() {
  const { g, texture } = canvasTexture(SHEET, SHEET);
  const on = (name, draw) => { const [x, y, w, h] = PRINTS[name]; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); draw(w, h); g.restore(); };
  const shape = (color, ...points) => { g.fillStyle = color; g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill(); };
  const round = (color, x, y, rx, ry = rx, turn = 0) => { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, rx, ry, turn, 0, 7); g.fill(); };
  const poster = (words, foot, back, ink) => {
    g.fillStyle = back; g.fillRect(0, 748, 640, 212);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ink;
    if (words.length === 1) fit(g, words[0], 320, 836, 560, 150, TITLE); else words.forEach((w, i) => fit(g, w, 320, 802 + i * 76, 560, 80, TITLE));
    fit(g, foot, 320, 926, 560, 26, TEXT, '700');
  };
  function draw() {
    g.clearRect(0, 0, SHEET, SHEET);
    on('llama', () => { // a cold plain, a long road and one long neck
      g.fillStyle = '#e9b44c'; g.fillRect(0, 0, 640, 960);
      round('#f6dfa4', 452, 210, 104);
      shape('#7d4f50', [0, 470], [130, 300], [235, 420], [370, 250], [520, 430], [640, 340], [640, 760], [0, 760]);
      shape('#f3ead6', [370, 250], [335, 294], [368, 316], [392, 300], [416, 305]);
      shape('#c06c4e', [0, 540], [640, 480], [640, 760], [0, 760]);
      shape('#3a2b33', [250, 760], [352, 506], [366, 505], [560, 760]);
      shape('#e9b44c', [392, 760], [359, 520], [362, 520], [416, 760]);
      g.fillStyle = '#f6efe0';
      g.beginPath(); g.roundRect(70, 520, 210, 110, 54); g.fill();
      g.beginPath(); g.roundRect(222, 330, 56, 270, 28); g.fill();
      g.beginPath(); g.roundRect(222, 322, 104, 56, 26); g.fill();
      shape('#f6efe0', [228, 336], [226, 284], [246, 328]); shape('#f6efe0', [252, 330], [260, 280], [272, 330]);
      for (const x of [90, 128, 214, 248]) g.fillRect(x, 600, 20, 120);
      round('#2a1d22', 282, 344, 6);
      poster(['Llamigos'], 'Caminandes 3', '#2f3f4a', '#f6dfa4');
    });
    on('bunny', () => { // two ears over a hill
      g.fillStyle = '#9ccfc2'; g.fillRect(0, 0, 640, 960);
      g.fillStyle = '#b8dfd0';
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.beginPath(); g.moveTo(320, 470); g.arc(320, 470, 800, a, a + Math.PI / 12); g.fill(); }
      const fur = '#8a7d86', pink = '#e3a3a0';
      round(fur, 236, 230, 50, 170, -0.16); round(pink, 238, 240, 24, 126, -0.16);
      round(fur, 404, 230, 50, 170, 0.16); round(pink, 402, 240, 24, 126, 0.16);
      round(fur, 320, 480, 168, 146); round('#b9aeb2', 320, 548, 112, 82);
      round('#2a1d22', 254, 450, 15, 20); round('#2a1d22', 386, 450, 15, 20); round('#d97b78', 320, 502, 24, 16);
      g.fillStyle = '#fffaf0'; g.fillRect(300, 562, 18, 34); g.fillRect(322, 562, 18, 34);
      round('#5d9150', 320, 860, 520, 240); round('#74a95c', 120, 850, 300, 190);
      poster(['Big Buck', 'Bunny'], 'A very large rabbit loses his temper', '#29483f', '#f3e3a8');
    });
    on('sintel', () => { // someone small, something large
      const sky = g.createLinearGradient(0, 0, 0, 760);
      sky.addColorStop(0, '#1b2140'); sky.addColorStop(1, '#a34a3c');
      g.fillStyle = sky; g.fillRect(0, 0, 640, 960);
      round('#f2d6a2', 330, 300, 160);
      const wing = '#1a1424';
      shape(wing, [330, 320], [250, 210], [70, 170], [128, 250], [96, 322], [178, 312], [206, 382], [262, 330], [318, 372]);
      shape(wing, [320, 320], [400, 196], [590, 140], [530, 232], [570, 300], [486, 298], [458, 372], [396, 326], [340, 372]);
      shape(wing, [300, 330], [326, 236], [352, 330], [338, 470], [362, 540], [322, 476]);
      shape('#53303f', [0, 620], [150, 500], [290, 640], [430, 520], [640, 650], [640, 760], [0, 760]);
      shape('#1a1424', [0, 760], [0, 700], [250, 660], [420, 690], [640, 640], [640, 760]);
      round('#1a1424', 300, 588, 13); shape('#1a1424', [300, 592], [322, 668], [276, 668]);
      g.strokeStyle = '#1a1424'; g.lineWidth = 5; g.beginPath(); g.moveTo(330, 560); g.lineTo(322, 668); g.stroke();
      poster(['Sintel'], 'She is looking for a dragon', '#1a1424', '#f2d6a2');
    });
    on('snacks', (w, h) => {
      g.fillStyle = '#3c1015'; g.fillRect(0, 0, w, h);
      g.strokeStyle = GOLD; g.lineWidth = 8; g.strokeRect(12, 12, w - 24, h - 24);
      g.fillStyle = '#ffe2a6'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, 'Popcorn & Sweets', w / 2, h / 2 + 6, w - 140, 150, TITLE);
    });
    on('lounge', (w, h) => {
      g.fillStyle = '#0f3331'; g.fillRect(0, 0, w, h);
      g.strokeStyle = GOLD; g.lineWidth = 8; g.strokeRect(12, 12, w - 24, h - 24);
      g.fillStyle = '#ffe2a6'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, 'The Lounge', w / 2, h / 2 + 6, w - 140, 150, TITLE);
    });
    on('menu', (w, h) => {
      g.fillStyle = '#17120f'; g.fillRect(0, 0, w, h);
      g.fillStyle = CREAM; g.textBaseline = 'middle';
      ['Popcorn, sweet', 'Popcorn, salted', 'Half and half', 'Lemonade', 'Toffees'].forEach((item, i) => {
        const y = 82 + i * 114;
        g.textAlign = 'left'; g.font = `700 60px ${TEXT}`; g.fillText(item, 56, y);
        g.textAlign = 'right'; g.fillStyle = GOLD; g.fillText('free', w - 56, y); g.fillStyle = CREAM;
      });
    });
    on('rows', (w, h) => {
      g.fillStyle = '#c79a4b'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#2a1712'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 130px ${TEXT}`;
      [...'ABCDEF'].forEach((letter, i) => g.fillText(letter, 90 + i * 180, h / 2 + 10));
    });
    texture.needsUpdate = true;
  }
  draw();
  return { texture, draw };
}

// ---------- the letter board in the foyer ----------

export function letterBoard() {
  const { g, texture } = canvasTexture(1024, 640);
  let shown = '';
  return {
    texture,
    set(now = '', next = '', again = false) {
      const key = now + '\n' + next;
      if (key === shown && !again) return;
      shown = key;
      g.fillStyle = '#f7ecd2'; g.fillRect(0, 0, 1024, 640);
      g.fillStyle = '#cfc09a';
      for (let y = 172; y < 640; y += 116) g.fillRect(0, y, 1024, 5); // the rails the letters hang on
      g.fillStyle = '#7a2529'; g.fillRect(0, 0, 1024, 128);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#ffe2a6'; g.font = `84px ${TITLE}`; g.fillText(now ? 'Now Showing' : 'Tonight', 512, 70);
      g.fillStyle = '#1b1517';
      g.font = `900 84px ${TEXT}`;
      const lines = wrap(g, now || 'Your choice. Add a film from any seat.', 940, 3);
      lines.forEach((line, i) => fit(g, line, 512, 238 + i * 116, 940, 84, TEXT, '900'));
      if (next && lines.length < 3) { g.fillStyle = '#7a2529'; fit(g, 'Next: ' + next, 512, 588, 940, 56, TEXT, '700'); }
      texture.needsUpdate = true;
    },
  };
}

// ---------- cards on the screen ----------

export function screenCard() {
  const W = 1280, H = 720;
  const { g, canvas, texture } = canvasTexture(W, H);
  let shown = '';

  // A frame with stepped corners and rays rising behind the words.
  function housePlate() {
    g.fillStyle = NIGHT; g.fillRect(0, 0, W, H);
    g.save();
    g.beginPath(); g.rect(44, 44, W - 88, H - 88); g.clip();
    for (let i = 0; i < 24; i++) {
      const a = Math.PI + (i + 0.25) * Math.PI / 24;
      const ray = g.createRadialGradient(640, 700, 120, 640, 700, 760);
      ray.addColorStop(0, '#6d3a2466'); ray.addColorStop(1, '#6d3a2400');
      g.fillStyle = ray; g.beginPath(); g.moveTo(640, 700); g.arc(640, 700, 900, a, a + Math.PI / 48); g.fill();
    }
    g.restore();
    g.strokeStyle = GOLD;
    for (const [inset, line, cut] of [[36, 5, 44], [50, 2, 44]]) {
      const l = inset, t = inset, r = W - inset, b = H - inset, c = cut, s = cut / 2;
      g.lineWidth = line; g.beginPath();
      [[l + c, t], [r - c, t], [r - c, t + s], [r - s, t + s], [r - s, t + c], [r, t + c], [r, b - c], [r - s, b - c], [r - s, b - s], [r - c, b - s], [r - c, b], [l + c, b], [l + c, b - s],
        [l + s, b - s], [l + s, b - c], [l, b - c], [l, t + c], [l + s, t + c], [l + s, t + s], [l + c, t + s]].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath(); g.stroke();
    }
  }

  function house(lines) {
    housePlate();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = CREAM;
    fit(g, 'The Omnia', 640, 216, 900, 84, TITLE);
    fit(g, 'Picture House', 640, 330, 1060, 150, TITLE);
    g.fillStyle = GOLD; g.fillRect(490, 432, 300, 4); g.beginPath(); g.moveTo(640, 416); g.lineTo(658, 434); g.lineTo(640, 452); g.lineTo(622, 434); g.fill();
    g.fillStyle = CREAM;
    lines.forEach((line, i) => fit(g, line, 640, 522 + i * 56, 1040, 44, TEXT, '700'));
  }

  function words(title, lines) {
    housePlate();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = CREAM;
    g.font = `900 72px ${TEXT}`;
    const rows = wrap(g, title, 1060, 2), top = 360 - ((rows.length - 1) * 80 + lines.length * 52 + 20) / 2;
    rows.forEach((row, i) => fit(g, row, 640, top + i * 80, 1080, 72, TEXT, '900'));
    g.fillStyle = '#dcc9a2';
    lines.forEach((line, i) => fit(g, line, 640, top + rows.length * 80 + 14 + i * 52, 1080, 38, TEXT, '500'));
  }

  // The film leader: a hand sweeps round once a second.
  function leader(title, count, sweep) {
    const x = 640, y = 308;
    g.fillStyle = '#b9ab8e'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#94866b'; g.beginPath(); g.moveTo(x, y); g.arc(x, y, 900, -Math.PI / 2, -Math.PI / 2 + sweep * Math.PI * 2); g.fill();
    g.strokeStyle = '#2b211d'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.moveTo(x, 0); g.lineTo(x, H); g.stroke();
    const a = -Math.PI / 2 + sweep * Math.PI * 2;
    g.lineWidth = 7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 900, y + Math.sin(a) * 900); g.stroke();
    g.strokeStyle = '#f7eeda'; g.lineWidth = 9;
    for (const r of [214, 244]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); }
    g.fillStyle = '#1d1512'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `900 300px ${TEXT}`; g.fillText(count, x, y + 24);
    g.fillRect(0, 590, W, 130);
    g.fillStyle = CREAM; fit(g, title, 640, 660, 1160, 62, TEXT, '900', 30);
    // dust and a scratch, different each time
    const spot = Math.floor(sweep * 24) + Number(count) * 24;
    g.fillStyle = '#2b211d66';
    for (let i = 0; i < 9; i++) g.fillRect((spot * 397 + i * 811) % W, (spot * 211 + i * 467) % 580, 2 + (i % 3) * 2, 2 + ((i + spot) % 4) * 2);
    g.fillRect((spot * 97) % W, 0, 2, 590);
  }

  return {
    canvas, texture,
    draw({ title = '', lines = [], count = null, sweep = 0, house: isHouse = false }, again = false) {
      const step = Math.floor(sweep * 24) / 24; // 24 pictures a second, like film
      const key = JSON.stringify([title, lines, count, step, isHouse]);
      if (key === shown && !again) return;
      shown = key;
      if (count !== null) leader(title, count, step); else if (isHouse) house(lines); else words(title, lines);
      texture.needsUpdate = true;
    },
  };
}
