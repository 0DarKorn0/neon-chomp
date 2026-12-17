// Shared constants for NEON CHOMP. Pure JS — safe to import from Node tests.

export const COLS = 28;
export const ROWS = 31;

// Logical canvas geometry (CSS pixels). The board is fitted into this fixed
// 652 x 718 arena; larger mazes use a slightly smaller tile size.
export const TILE = 22;
export const PAD = 18;
export const VIEW_W = COLS * TILE + PAD * 2; // 652
export const VIEW_H = ROWS * TILE + PAD * 2; // 718

// Maze growth: every two loops the arena gains a perimeter ring up to +2.
export const MAX_MAZE_RINGS = 2;
export const RING_TILES = 3;

export const UP = Object.freeze({ x: 0, y: -1 });
export const DOWN = Object.freeze({ x: 0, y: 1 });
export const LEFT = Object.freeze({ x: -1, y: 0 });
export const RIGHT = Object.freeze({ x: 1, y: 0 });

export const DIR_LIST = [UP, LEFT, DOWN, RIGHT];

export const DIR_BY_NAME = Object.freeze({
  up: UP,
  down: DOWN,
  left: LEFT,
  right: RIGHT,
  w: UP,
  s: DOWN,
  a: LEFT,
  d: RIGHT,
});

export function dirEquals(a, b) {
  return !!a && !!b && a.x === b.x && a.y === b.y;
}

export function isReverse(a, b) {
  return !!a && !!b && a.x === -b.x && a.y === -b.y && (a.x !== 0 || a.y !== 0);
}

// ---------------------------------------------------------------------------
// Gameplay tuning
// ---------------------------------------------------------------------------
export const START_LIVES = 3;
export const MAX_LIVES = 5;
export const HARD_MAX_LIVES = 8;
export const PAC_BASE_SPEED = 7.4; // tiles / second
export const GHOST_BASE_SPEED = 6.7;
export const GHOST_LEVEL_SPEED = 0.21;
export const GHOST_MAX_SPEED = 8.9;
export const FRIGHTENED_SPEED_MULT = 0.64;
export const FRENZY_GHOST_SPEED_MULT = 0.55;
export const EATEN_GHOST_SPEED = 14.5;
export const TUNNEL_SPEED_MULT = 0.62;
export const FRENZY_PAC_SPEED_MULT = 1.18;
export const FRENZY_DURATION = 5.0;
export const PELLET_POWER_TIME = 7.2;
export const PELLET_POWER_LEVEL_DECAY = 0.3;
export const PELLET_POWER_MIN_TIME = 3.4;
export const FRUIT_X = 13.5;
export const FRUIT_Y = 17;
export const FRUIT_DURATION = 9.5;
export const FRUIT_VALUES = [100, 300, 500, 700, 1000, 1500, 2000, 3000];
export const EXTRA_LIFE_EVERY = 10000;
export const FRENZY_CHARGE = Object.freeze({
  dot: 0.38,
  power: 12,
  ghost: 16,
  fruit: 10,
  golden: 1.5,
});
export const COLLISION_DIST = 0.68;
export const FRUIT_COLLISION_DIST = 0.86;
export const READY_TIME = 1.9;
export const DYING_TIME = 1.7;
export const INVULN_AFTER_SHIELD = 2.2;
export const SHIELD_HARD_CAP = 5;
export const ELROY_RATIO_1 = 0.2;
export const ELROY_BOOST_1 = 1.07;
export const ELROY_RATIO_2 = 0.08;
export const ELROY_BOOST_2 = 1.15;

// ---------------------------------------------------------------------------
// Ghost roster
// ---------------------------------------------------------------------------
export const GHOST_DEFS = Object.freeze({
  blinky: {
    id: 'blinky',
    name: 'Blinky',
    title: 'Cień',
    color: '#ff3d71',
    color2: '#b3134a',
    glow: '#ff2e63',
    scatter: { x: 26, y: -2 },
    home: { x: 13, y: 14 },
    start: { x: 13, y: 11 },
    startsOutside: true,
    ai: 'chaser',
    blurb: 'Goni bez litości i przyspiesza, gdy na planszy ubywa kropek.',
  },
  pinky: {
    id: 'pinky',
    name: 'Pinky',
    title: 'Szelest',
    color: '#ff7be8',
    color2: '#b0299e',
    glow: '#ff5fe0',
    scatter: { x: 1, y: -2 },
    home: { x: 13.5, y: 14 },
    ai: 'ambusher',
    blurb: 'Zastawia pułapki cztery kratki przed Tobą.',
  },
  inky: {
    id: 'inky',
    name: 'Inky',
    title: 'Miraż',
    color: '#2fe8ff',
    color2: '#0c7fac',
    glow: '#29dcff',
    scatter: { x: 26, y: 31 },
    home: { x: 11.5, y: 14 },
    ai: 'flanker',
    blurb: 'Liczy trajektorię razem z Blinkym i wchodzi z boku.',
  },
  clyde: {
    id: 'clyde',
    name: 'Clyde',
    title: 'Błysk',
    color: '#ffb347',
    color2: '#b35f12',
    glow: '#ff9f2e',
    scatter: { x: 1, y: 31 },
    home: { x: 15.5, y: 14 },
    ai: 'coward',
    blurb: 'Odważny z daleka, nieśmiały z bliska.',
  },
  shade: {
    id: 'shade',
    name: 'Shade',
    title: 'Cień za Tobą',
    color: '#b58cff',
    color2: '#5b2bb8',
    glow: '#9d6bff',
    scatter: { x: 26, y: 1 },
    home: { x: 12.5, y: 14 },
    ai: 'trail',
    blurb: 'Depcze Ci po piętach — podąża Twoim śladem z opóźnieniem.',
  },
  warden: {
    id: 'warden',
    name: 'Warden',
    title: 'Opancerzony',
    color: '#7dffb2',
    color2: '#127a5b',
    glow: '#4dff9e',
    scatter: { x: 1, y: 31 },
    home: { x: 14.5, y: 14 },
    ai: 'chaser',
    armor: 1,
    blurb: 'Ma pancerz: pierwsze zderzenie w mocy tylko go pęka. Wymaga dwóch kęsów.',
  },
  dasher: {
    id: 'dasher',
    name: 'Dasher',
    title: 'Pędnik',
    color: '#ff8a3d',
    color2: '#a63208',
    glow: '#ff6a1f',
    scatter: { x: 26, y: 31 },
    home: { x: 12.5, y: 14 },
    ai: 'dasher',
    blurb: 'Co kilka sekund odpala szarżę prosto korytarzem.',
  },
  wraith: {
    id: 'wraith',
    name: 'Wraith',
    title: 'Zjawa',
    color: '#ff5fa8',
    color2: '#7d0f5f',
    glow: '#ff3d98',
    scatter: { x: 1, y: 1 },
    home: { x: 14.5, y: 14 },
    ai: 'wraith',
    blurb: 'Znika i teleportuje się w pobliże Pac-Mana. Uważaj na różowe błyski.',
  },
  overlord: {
    id: 'overlord',
    name: 'Nadzorca',
    title: 'Władca Pętli',
    color: '#ffd45c',
    color2: '#b3175c',
    glow: '#ff8a3d',
    scatter: { x: 26, y: -2 },
    home: { x: 13, y: 14 },
    startsOutside: false,
    boss: true,
    armor: 3,
    ai: 'boss',
    blurb: 'Boss końca pętli. Tylko w Szałie lub Mocy zdejmiesz jego punkty życia.',
  },
});

// Classic four (kept for backwards compatibility with the base board tests).
export const GHOST_ORDER = ['blinky', 'pinky', 'inky', 'clyde'];
// Full roster in introduction order.
export const GHOST_ROSTER = [
  'blinky',
  'pinky',
  'inky',
  'clyde',
  'shade',
  'warden',
  'dasher',
  'wraith',
  'overlord',
];

export function isBossLevel(level) {
  return Math.max(1, Math.floor(level)) % 4 === 0;
}

/** Ghosts active on a given wave. New archetypes join as loops progress. */
export function getGhostRoster(level) {
  const roster = [...GHOST_ORDER];
  if (level >= 2) roster.push('shade');
  if (level >= 3) roster.push('warden');
  if (level >= 5) roster.push('dasher');
  if (level >= 7) roster.push('wraith');
  if (isBossLevel(level)) roster.push('overlord');
  return roster;
}

/** Stepped mode schedule. Scatter phases shrink, chase phases grow with level. */
export function buildModeSchedule(level) {
  const scatterA = Math.max(2.8, 6.5 - (level - 1) * 0.35);
  const scatterB = Math.max(2.2, 5.0 - (level - 1) * 0.3);
  const scatterC = Math.max(1.8, 4.0 - (level - 1) * 0.25);
  const chaseA = Math.min(30, 18 + (level - 1) * 1.4);
  const chaseB = Math.min(36, 22 + (level - 1) * 1.6);
  return [
    { mode: 'scatter', time: scatterA },
    { mode: 'chase', time: chaseA },
    { mode: 'scatter', time: scatterB },
    { mode: 'chase', time: chaseB },
    { mode: 'scatter', time: scatterC },
    { mode: 'chase', time: Infinity },
  ];
}
