// Game modes, deterministic seeds, daily/weekly challenges and ascension.
// Pure module (no DOM, no timers) — safe for engine, UI and Node tests.

export const MODE_IDS = Object.freeze(['roguelite', 'classic', 'daily', 'bossrush', 'precision', 'zen']);

export const MODE_DEFS = Object.freeze({
  roguelite: {
    id: 'roguelite',
    name: 'ROGUELITE',
    short: 'ROGUELITE',
    icon: 'i-spark',
    desc: 'Pełny bieg: augmenty, sklep, pakt, bossy i nieskończone fale.',
  },
  daily: {
    id: 'daily',
    name: 'DZIENNY BIEG',
    short: 'DAILY',
    icon: 'i-clock',
    desc: 'Ten sam seed dla wszystkich przez cały dzień (UTC). Jedna próba dziennie.',
  },
  classic: {
    id: 'classic',
    name: 'KLASYCZNY ARCADE',
    short: 'ARCADE',
    icon: 'i-ghost',
    desc: 'Bez augmentów i zakłóceń: 3 życia, 4 duchy, klasyczna plansza i ranking top 10.',
  },
  bossrush: {
    id: 'bossrush',
    name: 'BOSS RUSH',
    short: 'BOSS RUSH',
    icon: 'i-crown',
    desc: 'Same walki z bossami i mini-bossami. Liczy się czas i wynik.',
  },
  precision: {
    id: 'precision',
    name: 'PRECYZJA',
    short: 'PRECYZJA',
    icon: 'i-crit',
    desc: '1 życie, brak tarcz i dodatkowych żyć, +10% prędkości. Czysta perfekcja.',
  },
  zen: {
    id: 'zen',
    name: 'ZEN',
    short: 'ZEN',
    icon: 'i-heart',
    desc: 'Bez śmierci: duchy delikatnie wracają do domu. Idealny do nauki i testowania buildów.',
  },
});

export const SEED_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const SEED_MAX_LENGTH = 16;

/** Normalise a user-entered seed into uppercase A-Z / 0-9 (max 16 chars). */
export function normalizeSeed(value) {
  if (value === null || value === undefined) return null;
  const cleaned = String(value)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, SEED_MAX_LENGTH);
  return cleaned.length ? cleaned : null;
}

/** FNV-1a 32-bit string hash. */
export function hashString(text) {
  const str = String(text ?? '');
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** Deterministic mulberry32 PRNG returning floats in [0, 1). */
export function mulberry32(seed) {
  const initial = (Number(seed) >>> 0) || 0x9e3779b9;
  let state = initial;
  const next = function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // Save/resume snapshot hooks: pure read + restore of the 32-bit stream state.
  next.getState = () => state >>> 0;
  next.setState = (value) => {
    const n = Number(value);
    state = Number.isFinite(n) ? (n >>> 0) || initial : initial;
    return state;
  };
  return next;
}

/** Stable 32-bit integer derived from a seed code. */
export function seedToInt(seed) {
  const normalised = normalizeSeed(seed);
  return hashString(normalised ? `NEONCHOMP:${normalised}` : 'NEONCHOMP');
}

/** Deterministic RNG function for a seed code. */
export function makeRng(seed) {
  return mulberry32(seedToInt(seed));
}

/** Deterministic 0..1 value from integer coordinates (no RNG stream needed). */
export function hash01(a, b = 0, c = 0) {
  let h = hashString(`${Math.floor(a)}:${Math.floor(b)}:${Math.floor(c)}`);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

/** Random 6-character seed code (uses crypto when available). */
export function randomSeedCode(length = 6) {
  const n = Math.max(4, Math.min(SEED_MAX_LENGTH, Math.floor(length)));
  const out = [];
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const buf = new Uint32Array(n);
    cryptoObj.getRandomValues(buf);
    for (let i = 0; i < n; i++) out.push(SEED_ALPHABET[buf[i] % SEED_ALPHABET.length]);
    return out.join('');
  }
  for (let i = 0; i < n; i++) {
    out.push(SEED_ALPHABET[Math.floor(Math.random() * SEED_ALPHABET.length)]);
  }
  return out.join('');
}

function toDate(date) {
  if (date instanceof Date) return Number.isNaN(date.getTime()) ? new Date(0) : date;
  const parsed = new Date(date ?? Date.now());
  return Number.isNaN(parsed.getTime()) ? new Date(0) : parsed;
}

/** UTC calendar day key, e.g. 2026-12-17. */
export function dateKeyUTC(date = new Date()) {
  const d = toDate(date);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** ISO-8601 week key in UTC, e.g. 2026-W51. */
export function weekKeyUTC(date = new Date()) {
  const d = toDate(date);
  const copy = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = copy.getUTCDay() || 7;
  copy.setUTCDate(copy.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(copy.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((copy - yearStart) / 86400000 + 1) / 7);
  return `${copy.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** Seed shared by every player for the given UTC day. */
export function dailySeed(date = new Date()) {
  return `D${dateKeyUTC(date).replace(/-/g, '')}`;
}

/** Seed shared by every player for the given ISO week. */
export function weeklySeed(date = new Date()) {
  return `W${weekKeyUTC(date).replace(/[^0-9]/g, '').slice(0, 6)}`;
}

// ---------------------------------------------------------------------------
// Weekly challenge preset & medals
// ---------------------------------------------------------------------------
export const WEEKLY_MEDALS = Object.freeze({
  bronze: 5000,
  silver: 15000,
  gold: 30000,
});

const WEEKLY_CAPSULES = Object.freeze(['classic', 'glutton', 'engineer', 'wraith', 'collector', 'alchemist']);
const WEEKLY_MUTATORS = Object.freeze([
  'frenzyStorm',
  'glassDots',
  'crystalBloom',
  'hunt',
  'swarm',
  'doubleTrouble',
  'goldenHour',
  'rushHour',
]);

export function weeklyMedalForScore(score) {
  const s = Math.max(0, Number(score) || 0);
  if (s >= WEEKLY_MEDALS.gold) return 'gold';
  if (s >= WEEKLY_MEDALS.silver) return 'silver';
  if (s >= WEEKLY_MEDALS.bronze) return 'bronze';
  return null;
}

export function getWeeklyChallenge(weekKey = weeklySeed()) {
  const key = normalizeSeed(weekKey) || weeklySeed();
  const h = hashString(`WEEKLY:${key}`);
  const capsule = WEEKLY_CAPSULES[h % WEEKLY_CAPSULES.length];
  const mutatorId = WEEKLY_MUTATORS[(h >>> 5) % WEEKLY_MUTATORS.length];
  return {
    weekKey: key,
    seed: key,
    capsule,
    mutatorId,
    medals: WEEKLY_MEDALS,
  };
}

// ---------------------------------------------------------------------------
// Ascension 0..10
// ---------------------------------------------------------------------------
export const ASCENSION_MAX = 10;

export const ASCENSION_DEFS = Object.freeze([
  { level: 0, name: 'Normalny', desc: 'Bez dodatkowych utrudnień.' },
  { level: 1, name: 'Rykoszet', desc: 'Duchy +4% prędkości, Moc −0,15 s.' },
  { level: 2, name: 'Nerwy', desc: 'Duchy +8% prędkości, Moc −0,3 s, Szał −4%.' },
  { level: 3, name: 'Pancerna Gra', desc: 'Duchy +12%, bossy +1 pancerza.' },
  { level: 4, name: 'Głód', desc: 'Duchy +16%, Moc −0,6 s.' },
  { level: 5, name: 'Krótki Lont', desc: 'Duchy +20%, Szał −10%, Moc −0,75 s.' },
  { level: 6, name: 'Szklane Życie', desc: 'Startujesz z 2 życiami, bossy +2 pancerza.' },
  { level: 7, name: 'Tempo', desc: 'Duchy +28%, Moc −1,05 s.' },
  { level: 8, name: 'Ciemność', desc: 'Duchy +32%, Szał −16%, bossy +2 pancerza.' },
  { level: 9, name: 'Piekło', desc: 'Duchy +36%, bossy +3 pancerza, start z 2 życiami.' },
  { level: 10, name: 'Ostatni Krąg', desc: 'Duchy +40%, Moc −1,5 s, Szał −20%, bossy +3 pancerza, 2 życia.' },
]);

export function clampAscension(level) {
  const n = Math.floor(Number(level) || 0);
  return Math.max(0, Math.min(ASCENSION_MAX, n));
}

/** Numeric modifiers granted by an ascension level. */
export function getAscensionMods(level) {
  const lv = clampAscension(level);
  return {
    ghostSpeed: 0.04 * lv,
    powerBonus: -0.15 * lv,
    frenzyDurationMult: -0.02 * lv,
    startLives: lv >= 6 ? -1 : 0,
    bossArmor: Math.floor(lv / 3),
    scoreMult: 1 + 0.15 * lv,
    tokensMult: 1 + 0.05 * lv,
  };
}

/** Full ascension descriptor for UI. */
export function getAscension(level) {
  const lv = clampAscension(level);
  const base = ASCENSION_DEFS[lv] || ASCENSION_DEFS[0];
  return { ...base, level: lv, mods: getAscensionMods(lv) };
}

/** Ascension progression: level N+1 unlocks after clearing VICTORY_LEVEL on N. */
export function clampAscensionUnlocked(level) {
  return clampAscension(level);
}

/** The highest ascension selectable given the unlocked cap. */
export function highestAscensionFor(unlocked) {
  return clampAscension(unlocked);
}

export function isAscensionUnlocked(level, unlocked) {
  return clampAscension(level) <= highestAscensionFor(unlocked);
}

/** Next ascension unlocked after winning on `level` (capped at ASCENSION_MAX). */
export function nextAscensionUnlock(level) {
  return Math.min(ASCENSION_MAX, clampAscension(level) + 1);
}

/** Ascension that must be completed to unlock `level` (0 for level 0/1). */
export function ascensionUnlockRequirement(level) {
  return Math.max(0, clampAscension(level) - 1);
}

/** Clamp a requested ascension to what the player has unlocked. */
export function clampAscensionToUnlocked(level, unlocked) {
  return Math.min(clampAscension(level), highestAscensionFor(unlocked));
}

/** Clamp + validate a mode id. */
export function normalizeMode(mode) {
  return MODE_IDS.includes(mode) ? mode : 'roguelite';
}

/** Human-readable seed label for HUD/pause (never empty). */
export function displaySeed(seed) {
  const normalised = normalizeSeed(seed);
  return normalised ? normalised : 'LOSOWY';
}
