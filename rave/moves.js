// Everything you can do besides dancing. Like the dances, each one fills in a pose. t: seconds since it began, b: the beat.
const { sin, cos, min, PI } = Math;
const both = fn => [fn(-1, 0), fn(1, 1)], ease = t => t * t * (3 - 2 * t);
export const SPIN = 0.62; // seconds to go all the way round

function tumble(p, t, way) {
  const k = min(1, t / SPIN), tuck = sin(PI * k);
  p.middle = true; p.quick = 45; p.rx = way * 2 * PI * ease(k);
  p.hands = both(s => [s * (0.6 - tuck * 0.12), 1.2 - tuck * 0.35, 0.1 + tuck * 0.3]); p.feet = both(s => [s * 0.2, 0.13 + tuck * 0.22, 0.04 + tuck * 0.26]);
}
/** Others know these by their place in the list, so only add to the end. */
export const ACTS = {
  jump(p) { p.hands = both(s => [s * 0.66, 1.4, 0.06]); p.feet = both((s, i) => [s * 0.24, 0.2 + i * 0.1, i ? 0.16 : -0.14]); },
  flip(p, t) { tumble(p, t, 1); },
  backflip(p, t) { tumble(p, t, -1); },
  crouch(p, t, b) { p.y = -0.34 + sin(PI * b) ** 2 * 0.05; p.rx = 0.2; p.feet = both(s => [s * 0.3, 0.47, 0.12]); p.hands = both(s => [s * 0.5, 0.72, 0.34]); },
  slide(p) { p.quick = 24; p.y = -0.4; p.rx = -0.5; p.feet = both(s => [s * 0.27, 0.62, 0.34]); p.hands = both(s => [s * 0.78, 1.32, 0.1]); },
  sit(p, t, b) { p.y = -0.28; p.rz = sin(PI * b / 2) * 0.07; p.feet = both(s => [s * 0.23, 0.42, 0.5]); p.hands = both(s => [s * 0.56, 0.5, -0.12]); },
  surf(p, t, b) { p.middle = true; p.quick = 9; p.y = -0.5; p.rx = -PI / 2; p.ry = sin(PI * b / 8) * 0.25; p.hands = both((s, i) => [s * 0.72, 1.25 + sin(PI * b + i * PI) * 0.22, 0.12]); p.feet = both((s, i) => [s * 0.24, 0.1, 0.04 + sin(PI * b + i * PI) * 0.16]); },
  /** Goes on top of whatever else you're doing. */
  wave(p, t) { p.hands[1] = [0.62 + sin(t * 11) * 0.17, 1.62, 0.12]; },
};
export const ACT = Object.keys(ACTS);
