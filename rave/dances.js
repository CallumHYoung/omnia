// The dances. Each one fills in a pose for a point in the beat, so everyone doing the same dance is in step with everyone else.
const { sin, cos, abs, max, floor, PI } = Math;
const hop = b => abs(sin(PI * b)), saw = b => b - floor(b), ease = t => t * t * (3 - 2 * t);

/** Standing still. hands and feet: left then right, each [x, y, z]. rx, ry, rz turn the whole body about its middle, or its feet. */
export const stand = () => ({ y: 0, rx: 0, ry: 0, rz: 0, middle: false, quick: 16, hands: [[-0.53, 0.8, 0.05], [0.53, 0.8, 0.05]], feet: [[-0.2, 0.13, 0.04], [0.2, 0.13, 0.04]] });
const both = fn => [fn(-1, 0), fn(1, 1)];

const ROBOT = [ // left hand, right hand, turn, tilt
  [[-0.62, 1.4, 0.2], [0.62, 0.75, 0.2], 0.5, 0], [[-0.62, 1.4, 0.2], [0.62, 1.4, 0.2], 0.5, 0.14], [[-0.6, 0.7, 0.35], [0.62, 1.5, 0], 0, 0.14], [[-0.6, 0.7, 0.35], [0.6, 0.7, 0.35], -0.5, 0],
  [[-0.85, 1.05, 0], [0.85, 1.05, 0], -0.5, -0.14], [[-0.85, 1.05, 0], [0.55, 1.05, 0.45], 0, -0.14], [[-0.55, 1.05, 0.45], [0.55, 1.05, 0.45], 0, 0], [[-0.6, 1.55, 0], [0.6, 0.65, 0], 0.9, 0],
];

export const DANCES = {
  groove: { name: 'Groove', pose(p, b) { p.y = hop(b) * 0.18; p.rz = sin(PI * b) * 0.17; p.ry = sin(PI * b / 2) * 0.7; p.hands = both((s, i) => [s * 0.55, 1.42 + sin(PI * b + i * PI) * 0.2, 0.12]); } },
  shuffle: { name: 'Shuffle', pose(p, b) {
    const w = 2 * PI * b; p.quick = 26; p.y = hop(b * 2) * 0.1; p.rx = 0.1; p.rz = sin(w) * 0.07; p.ry = sin(PI * b / 4) * 0.6;
    p.feet = both(s => [s * 0.2, 0.13 + max(0, s * cos(w)) * 0.3, 0.04 + s * sin(w) * 0.46]); p.hands = both(s => [s * 0.5, 0.95 + max(0, s * cos(w)) * 0.28, 0.1 - s * sin(w) * 0.42]);
  } },
  roof: { name: 'Raise the roof', pose(p, b) { const k = hop(b); p.y = -0.04 + k * 0.12; p.rz = sin(PI * b / 2) * 0.12; p.hands = both(s => [s * 0.4, 1.5 + k * 0.38, 0.06]); } },
  robot: { name: 'Robot', pose(p, b) { const [l, r, turn, tilt] = ROBOT[floor(b) % 8]; p.quick = 30; p.hands = [l, r].map(h => [...h]); p.ry = turn; p.rz = tilt; p.y = saw(b) < 0.12 ? 0.05 : 0; } },
  disco: { name: 'Disco point', pose(p, b) {
    const side = floor(b / 8) % 2 ? -1 : 1, up = floor(b) % 2 === 0, i = side > 0 ? 1 : 0; p.quick = 20; p.y = hop(b) * 0.06; p.rz = side * (up ? 0.16 : -0.14); p.ry = side * (up ? 0.25 : -0.3);
    p.hands[i] = up ? [side * 0.78, 1.82, 0.1] : [-side * 0.2, 0.62, 0.52]; p.hands[1 - i] = [-side * 0.47, 0.66, 0.1]; p.feet[i] = [side * 0.42, 0.13, 0.04];
  } },
  floss: { name: 'Floss', pose(p, b) { const w = PI * b * 2, sw = sin(w), front = floor(b * 2 / 2) % 2 ? 1 : -1; p.quick = 24; p.rz = sw * 0.16; p.hands = both(s => [s * 0.36 - sw * 0.42, 0.66, s * front * 0.46]); } },
  stomp: { name: 'Stomp', pose(p, b) {
    const n = floor(b * 2), s0 = n % 2 ? 1 : -1, k = sin(PI * saw(b * 2)); p.quick = 34; p.y = k * 0.14; p.rx = -0.06; p.rz = s0 * 0.08; p.ry = sin(PI * b / 8) * 0.5;
    p.feet = both(s => [s * 0.2, 0.13 + (s === s0 ? k * 0.3 : 0), 0.04 + (s === s0 ? k * 0.55 : 0)]); p.hands = both(s => [s * 0.5, 1 + (s === s0 ? -0.2 : 0.2) * k, 0.3]);
  } },
  twirl: { name: 'Twirl', pose(p, b) { p.quick = 22; p.ry = PI * b; p.y = hop(b) * 0.14; p.rz = 0.13; p.hands = both((s, i) => [s * 0.86, 1.12 + sin(PI * b + i * PI) * 0.18, 0]); p.feet[1] = [0.32, 0.3, 0]; } },
  headbang: { name: 'Headbang', pose(p, b) { const k = 0.5 + 0.5 * cos(2 * PI * b); p.quick = 24; p.rx = 0.05 + k * 0.62; p.feet = both(s => [s * 0.36, 0.13, s * 0.2]); p.hands = both(s => [s * 0.58, 1.3 - k * 0.25, 0.2]); } },
  chicken: { name: 'Chicken', pose(p, b) { const f = abs(sin(2 * PI * b)); p.quick = 26; p.y = -0.03 + hop(b) * 0.08; p.rx = 0.12 + (saw(b) < 0.4 ? 0.2 : 0); p.ry = (floor(b / 4) % 2 ? 1 : -1) * 0.6; p.hands = both(s => [s * (0.48 + f * 0.26), 0.98 + f * 0.2, -0.06]); p.feet = both((s, i) => [s * 0.24, 0.13 + (floor(b) % 2 === i ? 0.16 : 0), 0.06]); } },
  liquid: { name: 'Light show', pose(p, b) { p.quick = 22; p.y = hop(b / 2) * 0.05; p.rz = sin(PI * b / 2) * 0.1; p.hands = both((s, i) => { const w = PI * b + i * PI; return [s * 0.3 + sin(w) * 0.42, 1.18 + sin(2 * w) * 0.36, 0.55 + cos(w) * 0.12]; }); } },
  worm: { name: 'The worm', pose(p, b) { const w = PI * b; p.middle = true; p.quick = 20; p.rx = PI / 2 + sin(w * 2) * 0.42; p.y = -0.46 + abs(sin(w)) * 0.34; p.hands = both(s => [s * 0.5, 1.1, 0.34]); p.feet = both(s => [s * 0.2, 0.1 - max(0, sin(w * 2)) * 0.1, -0.1 - max(0, -sin(w * 2)) * 0.25]); } },
  headspin: { name: 'Headspin', pose(p, b) { const w = PI * b; p.middle = true; p.quick = 22; p.flat = true; p.rz = PI; p.ry = w * 1.5; p.y = -0.19 + hop(b) * 0.03; p.hands = both(s => [s * 0.62, 1.5, 0.1]); p.feet = both((s, i) => [s * (0.34 + 0.2 * sin(w + i)), 0.02, s * 0.3 * sin(w)]); } },
  flip: { name: 'Backflip', pose(p, b) {
    const t = b % 4; p.middle = true;
    if (t < 2.5) { p.y = hop(b) * 0.12; p.hands = both(s => [s * 0.6, 1.1 + hop(b) * 0.3, 0.1]); return; }
    if (t < 3) { p.y = -0.1; p.rx = 0.15; p.hands = both(s => [s * 0.55, 0.6, -0.3]); return; } // crouch, then go
    const k = t - 3; p.quick = 40; p.y = sin(PI * k) * 1.5; p.rx = -2 * PI * ease(k); p.hands = both(s => [s * 0.45, 0.8, 0.4]); p.feet = both(s => [s * 0.2, 0.3, 0.28]);
  } },
};
export const STEPS = Object.keys(DANCES);
