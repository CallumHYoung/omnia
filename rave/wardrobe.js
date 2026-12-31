// What's in the wardrobe, and how an outfit is written down to remember it and send it to friends. No 3D in here: raver.js makes
// the clothes. To add something, give it a line here and a maker with the same id there.

/** Costumes come with colours and a pattern that suit them. a: main, b: second, c: the part that lights up. */
export const SUITS = {
  none: { name: 'No costume' },
  bunny: { name: 'Rave bunny', a: '#fff4fb', b: '#ff7ac0', c: '#ff4fd8' },
  fox: { name: 'Fox', a: '#f26a1b', b: '#fff1de', c: '#ffd23e' },
  tiger: { name: 'Tiger', a: '#ff8a1f', b: '#1a1012', c: '#7dff5a', pattern: 'tiger' },
  cat: { name: 'Neon cat', a: '#241a3a', b: '#ff5fc4', c: '#29f0ff', pattern: 'circuit' },
  panda: { name: 'Panda', a: '#f7f5ef', b: '#17161a', c: '#8dff6a' },
  frog: { name: 'Frog', a: '#49c43f', b: '#e9ffb0', c: '#ff5fa8' },
  shark: { name: 'Shark', a: '#3f7ea6', b: '#eef8ff', c: '#19e0ff' },
  dino: { name: 'T. rex', a: '#35a853', b: '#ffd23e', c: '#ff7a1a' },
  dragon: { name: 'Dragon', a: '#b81c36', b: '#ffb020', c: '#ff6a10', pattern: 'scales' },
  unicorn: { name: 'Unicorn', a: '#fbf7ff', b: '#ff9ad8', c: '#ffe066' },
  axolotl: { name: 'Axolotl', a: '#ffb0cd', b: '#ff4f8f', c: '#ff5fd0' },
  bee: { name: 'Bee', a: '#ffc21a', b: '#19130c', c: '#bff4ff', pattern: 'bands' },
  octopus: { name: 'Octopus', a: '#7c3cf0', b: '#ff9ad5', c: '#52f7ff' },
  jelly: { name: 'Jellyfish', a: '#1a3a8f', b: '#8a5cff', c: '#3fe8ff', pattern: 'wave' },
  lobster: { name: 'Lobster', a: '#e2301c', b: '#ff9d6a', c: '#ffd23e' },
  penguin: { name: 'Penguin', a: '#1b2436', b: '#f6fbff', c: '#ff9a1f' },
  flamingo: { name: 'Flamingo', a: '#ff6fa3', b: '#ffd0de', c: '#ff3f8f' },
  giraffe: { name: 'Giraffe', a: '#f5c65c', b: '#8f4d1c', c: '#ffe066', pattern: 'giraffe' },
  elephant: { name: 'Elephant', a: '#8a97b8', b: '#ffb3cf', c: '#b58cff' },
  cow: { name: 'Cow', a: '#fbfaf5', b: '#1c1a1e', c: '#ffd23e', pattern: 'cow' },
  snail: { name: 'Snail', a: '#d9b48a', b: '#ff7a5c', c: '#7dffb0' },
  disco: { name: 'Mirror ball', a: '#20202b', b: '#dfe6ff', c: '#ff4fd8', pattern: 'sequins' },
  tv: { name: 'TV head', a: '#2a2a33', b: '#e9a23b', c: '#4dffb0', pattern: 'checks' },
  speaker: { name: 'Speaker stack', a: '#1b1b20', b: '#c9ccd6', c: '#ff5a1f' },
  robot: { name: 'Robot', a: '#aab4c4', b: '#ff7a1a', c: '#29f0ff', pattern: 'circuit' },
  astronaut: { name: 'Astronaut', a: '#f3f5fa', b: '#ff6a3a', c: '#52d8ff' },
  alien: { name: 'Alien', a: '#7dff5a', b: '#1f6b3a', c: '#c8ff3f' },
  skeleton: { name: 'Skeleton', a: '#0c0b12', b: '#17151f', c: '#dffcff', pattern: 'bones' },
  ghost: { name: 'Ghost', a: '#eef4ff', b: '#c9d6ff', c: '#9ab8ff' },
  banana: { name: 'Banana', a: '#ffd92e', b: '#6b4a14', c: '#fff27a' },
  pineapple: { name: 'Pineapple', a: '#f2a71b', b: '#a85c12', c: '#5dff6a', pattern: 'scales' },
  mushroom: { name: 'Mushroom', a: '#fff1da', b: '#e8262a', c: '#ffffff' },
  cactus: { name: 'Cactus', a: '#2f9d57', b: '#e6ffd0', c: '#ff4fa0', pattern: 'pinstripe' },
};
export const PATTERNS = {
  plain: { name: 'Plain' }, equaliser: { name: 'Equaliser' }, rainbow: { name: 'Rainbow' }, wave: { name: 'Neon waves' }, circuit: { name: 'Circuit' },
  galaxy: { name: 'Galaxy' }, tiedye: { name: 'Tie-dye' }, sequins: { name: 'Sequins' }, checks: { name: 'Checks' }, bands: { name: 'Bands' },
  pinstripe: { name: 'Pinstripe' }, tiger: { name: 'Tiger' }, leopard: { name: 'Leopard' }, giraffe: { name: 'Giraffe' }, cow: { name: 'Cow' },
  scales: { name: 'Scales' }, bones: { name: 'Glowing bones' },
};
export const HATS = {
  none: { name: 'No hat' }, bucket: { name: 'Fluffy bucket hat' }, headphones: { name: 'Cat headphones' }, mohawk: { name: 'Light-up mohawk' }, halo: { name: 'Halo' },
  flowers: { name: 'Flower crown' }, crown: { name: 'Crown' }, wizard: { name: 'Wizard hat' }, party: { name: 'Party hat' }, propeller: { name: 'Propeller cap' },
  buns: { name: 'Space buns' }, antlers: { name: 'Glowing antlers' }, cowboy: { name: 'Cowboy hat' }, cone: { name: 'Traffic cone' }, duck: { name: 'Rubber duck' }, cake: { name: 'Birthday cake' },
};
export const FACES = {
  none: { name: 'Bare face' }, hearts: { name: 'Heart glasses' }, stars: { name: 'Star glasses' }, visor: { name: 'Light visor' }, goggles: { name: 'Goggles' }, shades: { name: 'Pixel shades' },
  threed: { name: '3D glasses' }, gasmask: { name: 'Gas mask' }, bandana: { name: 'Bandana' }, moustache: { name: 'Moustache' }, clown: { name: 'Clown nose' }, glitter: { name: 'Face gems' },
};
export const BACKS = {
  none: { name: 'Nothing' }, butterfly: { name: 'Butterfly wings' }, angel: { name: 'Angel wings' }, bat: { name: 'Bat wings' }, peacock: { name: 'Peacock lights' }, jetpack: { name: 'Jetpack' },
  cape: { name: 'Cape' }, boombox: { name: 'Boombox' }, shell: { name: 'Turtle shell' }, balloons: { name: 'Balloons' }, totem: { name: 'Festival flag' },
};
export const HANDS = {
  none: { name: 'Empty hands' }, sticks: { name: 'Glow sticks' }, gloves: { name: 'Light gloves' }, swords: { name: 'Light swords' }, poi: { name: 'Glowing poi' }, fans: { name: 'Fans' },
  pompoms: { name: 'Pompoms' }, foam: { name: 'Foam fingers' }, hammer: { name: 'Squeaky hammers' }, maracas: { name: 'Maracas' },
};
export const FEET = {
  none: { name: 'Plain feet' }, fluffies: { name: 'Fluffy boots' }, platforms: { name: 'Light-up platforms' }, skates: { name: 'Roller skates' }, moon: { name: 'Moon boots' }, clown: { name: 'Clown shoes' }, chicken: { name: 'Chicken feet' },
};

/** The order here is the order things are written in, so only ever add to the end. */
export const SLOTS = { suit: SUITS, pattern: PATTERNS, hat: HATS, face: FACES, back: BACKS, hands: HANDS, feet: FEET };
const PLAIN = { suit: 'none', pattern: 'plain', hat: 'none', face: 'none', back: 'none', hands: 'none', feet: 'none' };
const KINDS = Object.keys(SLOTS), PAINTS = ['a', 'b', 'c'];

const isColor = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
const lighter = (hex, by) => '#' + [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(v + (255 - v) * by).toString(16).padStart(2, '0'); }).join('');
const pick = list => list[Math.floor(Math.random() * list.length)];

/** A full outfit from a partial one. Anything unknown is left off, because outfits also arrive from other people. */
export function outfit(some, color = '#8899aa') {
  const look = {};
  for (const k of KINDS) look[k] = Object.hasOwn(SLOTS[k], some?.[k]) ? some[k] : PLAIN[k];
  if (some?.pattern === undefined) look.pattern = SUITS[look.suit].pattern || 'plain';
  const suit = SUITS[look.suit], base = isColor(color) ? color.toLowerCase() : '#8899aa';
  look.a = isColor(some?.a) ? some.a.toLowerCase() : suit.a || base;
  look.b = isColor(some?.b) ? some.b.toLowerCase() : suit.b || lighter(base, 0.55);
  look.c = isColor(some?.c) ? some.c.toLowerCase() : suit.c || '#29f0ff';
  return look;
}
/** Put a costume on: it brings its own colours and pattern, and leaves hats and the rest alone. */
export const wear = (look, suit, color) => outfit({ ...look, suit, pattern: SUITS[suit]?.pattern, a: null, b: null, c: null }, color);
export const fold = look => [...KINDS.map(k => look[k]), ...PAINTS.map(k => look[k].slice(1))].join('.');
export function unfold(text, color) {
  const bits = typeof text === 'string' && text.length < 200 ? text.split('.') : [], some = {};
  KINDS.forEach((k, i) => { some[k] = bits[i]; });
  PAINTS.forEach((k, i) => { some[k] = '#' + bits[KINDS.length + i]; });
  return outfit(some, color);
}

/** Ready-made outfits, for people who just want to get in there. */
export const READY = [
  { name: 'Just me' },
  { name: 'Bass bunny', suit: 'bunny', face: 'hearts', hands: 'sticks', feet: 'fluffies' },
  { name: 'Shark attack', suit: 'shark', hat: 'headphones', face: 'visor', hands: 'swords' },
  { name: 'Party rex', suit: 'dino', hat: 'party', hands: 'maracas', face: 'threed' },
  { name: 'Space cowboy', suit: 'astronaut', hat: 'cowboy', back: 'jetpack', feet: 'moon', hands: 'gloves' },
  { name: 'Cosmic unicorn', suit: 'unicorn', pattern: 'galaxy', a: '#2a1466', b: '#ff9ad8', back: 'butterfly', feet: 'platforms', hands: 'poi' },
  { name: 'Disco inferno', suit: 'disco', back: 'angel', hands: 'gloves', feet: 'platforms' },
  { name: 'Royal lobster', suit: 'lobster', hat: 'crown', back: 'cape' },
  { name: 'Holy cow', suit: 'cow', hat: 'flowers', face: 'shades', hands: 'fans', feet: 'skates' },
  { name: 'Night dragon', suit: 'dragon', a: '#1a1030', b: '#7b2cff', c: '#3fffb0', hands: 'sticks', face: 'goggles' },
  { name: 'Duck, duck, tiger', suit: 'tiger', hat: 'duck', hands: 'foam', feet: 'clown' },
  { name: 'Warehouse', pattern: 'equaliser', a: '#121016', b: '#ff3fa8', c: '#3fffd0', face: 'gasmask', hat: 'mohawk', hands: 'sticks', feet: 'fluffies' },
  { name: 'Banana split', suit: 'banana', face: 'shades', feet: 'skates', back: 'boombox' },
  { name: 'Peacock', pattern: 'rainbow', a: '#102a5c', b: '#12c9a0', c: '#3fffd0', back: 'peacock', face: 'glitter', hat: 'halo', hands: 'fans' },
];

/** Something ridiculous. */
export function surprise() {
  const some = {};
  for (const k of KINDS) some[k] = Math.random() < (k === 'suit' ? 0.9 : k === 'pattern' ? 0.35 : 0.6) ? pick(Object.keys(SLOTS[k])) : undefined;
  if (Math.random() < 0.4 || !some.suit || some.suit === 'none') for (const k of PAINTS) some[k] = pick(['#ff2d8a', '#ffd23e', '#29f0ff', '#7dff5a', '#8a4bff', '#ff6a10', '#f7f5ef', '#17161a', '#1f6bff', '#ff9ad8']);
  return outfit(some, '#ff2d8a');
}
