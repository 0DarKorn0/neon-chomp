// Persistent meta-progression: save shape + validation, starter characters,
// achievements and run history helpers. Pure module (no DOM, no timers).
import { MODE_IDS, ASCENSION_MAX } from './modes.js';
import { normalizeCosmetics, cosmeticSparksForRun } from './cosmetics.js';

export const SAVE_VERSION = 2;

export const DEFAULT_KEYS = Object.freeze({
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
  frenzy: 'Space',
  dash: 'KeyQ',
  bomb: 'KeyE',
  freeze: 'KeyR',
});

export const KEY_ACTIONS = Object.freeze([
  { id: 'up', label: 'Góra' },
  { id: 'down', label: 'Dół' },
  { id: 'left', label: 'Lewo' },
  { id: 'right', label: 'Prawo' },
  { id: 'frenzy', label: 'Neonowy Szał' },
  { id: 'dash', label: 'Dash' },
  { id: 'bomb', label: 'Bomba' },
  { id: 'freeze', label: 'Zamrożenie' },
]);

export const DEFAULT_SETTINGS = Object.freeze({
  musicVol: 0.85,
  sfxVol: 0.9,
  musicOn: true,
  reduceFx: false,
  lang: 'pl',
  vibration: true,
  touchSwap: false,
  highContrast: false,
  bigHud: false,
  keys: DEFAULT_KEYS,
});

export function defaultSave() {
  return {
    bestScore: 0,
    bestWave: 1,
    runs: 0,
    muted: false,
    settings: { ...DEFAULT_SETTINGS, keys: { ...DEFAULT_KEYS } },
    achievements: {},
    unlockedCharacters: ['classic'],
    character: 'classic',
    bestAscension: 0,
    ascensionUnlocked: 0,
    daily: {},
    history: [],
    classicTop: [],
    tutorialDone: false,
    lastReplay: null,
    stats: {
      totalDots: 0,
      totalGhosts: 0,
      totalBosses: 0,
      totalTokens: 0,
      tokensSpent: 0,
      playTime: 0,
      totalLevels: 0,
      totalEvents: 0,
    },
    // v1.2: cosmetic currency, wardrobe, per-mode/character stats, mid-run save
    sparks: 0,
    ownedCosmetics: ['default', 'frame-default', 'theme-default'],
    equipped: { palette: 'default', frame: 'frame-default', theme: 'theme-default' },
    modeStats: {},
    charStats: {},
    activeRun: null,
  };
}

function toInt(value, fallback, min = 0, max = Number.MAX_SAFE_INTEGER) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function toNum(value, fallback, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function sanitizeKeyMap(raw) {
  const keys = { ...DEFAULT_KEYS };
  if (isPlainObject(raw)) {
    for (const action of KEY_ACTIONS) {
      const code = raw[action.id];
      if (typeof code === 'string' && code.length >= 1 && code.length <= 24) keys[action.id] = code;
    }
  }
  return keys;
}

export function sanitizeSettings(raw) {
  const base = { ...DEFAULT_SETTINGS, keys: { ...DEFAULT_KEYS } };
  if (!isPlainObject(raw)) return base;
  base.musicVol = toNum(raw.musicVol, base.musicVol, 0, 1);
  base.sfxVol = toNum(raw.sfxVol, base.sfxVol, 0, 1);
  base.musicOn = raw.musicOn === undefined ? base.musicOn : !!raw.musicOn;
  base.reduceFx = !!raw.reduceFx;
  base.lang = raw.lang === 'en' ? 'en' : 'pl';
  base.vibration = raw.vibration === undefined ? base.vibration : !!raw.vibration;
  base.touchSwap = raw.touchSwap === undefined ? base.touchSwap : !!raw.touchSwap;
  base.highContrast = !!raw.highContrast;
  base.bigHud = !!raw.bigHud;
  base.keys = sanitizeKeyMap(raw.keys);
  return base;
}

function sanitizeDaily(raw) {
  const out = {};
  if (!isPlainObject(raw)) return out;
  const keys = Object.keys(raw).slice(-40);
  for (const key of keys) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue;
    const entry = raw[key];
    if (!isPlainObject(entry)) continue;
    out[key] = {
      score: toInt(entry.score, 0, 0),
      level: toInt(entry.level, 1, 1),
      mode: MODE_IDS.includes(entry.mode) ? entry.mode : 'daily',
    };
  }
  return out;
}

function sanitizeHistory(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isPlainObject)
    .slice(0, 25)
    .map((entry) => ({
      date: typeof entry.date === 'string' ? entry.date.slice(0, 24) : '',
      mode: MODE_IDS.includes(entry.mode) ? entry.mode : 'roguelite',
      seed: typeof entry.seed === 'string' ? entry.seed.slice(0, 20) : '',
      score: toInt(entry.score, 0, 0),
      level: toInt(entry.level, 1, 1),
      time: toNum(entry.time, 0, 0, 1e7),
      character: typeof entry.character === 'string' ? entry.character.slice(0, 24) : 'classic',
      ascension: toInt(entry.ascension, 0, 0, 10),
      cause: typeof entry.cause === 'string' ? entry.cause.slice(0, 24) : 'ghost',
      augments: Array.isArray(entry.augments)
        ? entry.augments.filter((id) => typeof id === 'string').slice(0, 40)
        : [],
    }));
}

function sanitizeClassicTop(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isPlainObject)
    .map((entry) => ({
      score: toInt(entry.score, 0, 0),
      level: toInt(entry.level, 1, 1),
      date: typeof entry.date === 'string' ? entry.date.slice(0, 24) : '',
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);
}

function sanitizeAchievements(raw) {
  const out = {};
  if (!isPlainObject(raw)) return out;
  for (const id of Object.keys(raw)) {
    if (typeof id !== 'string' || id.length > 40) continue;
    if (raw[id]) out[id] = 1;
  }
  return out;
}

function sanitizeStats(raw) {
  const base = defaultSave().stats;
  if (!isPlainObject(raw)) return base;
  for (const key of Object.keys(base)) base[key] = toNum(raw[key], 0, 0, 1e12);
  return base;
}

export const MODE_STAT_IDS = Object.freeze(['roguelite', 'classic', 'daily', 'bossrush']);
export const CHAR_STAT_IDS = Object.freeze(['classic', 'glutton', 'engineer', 'wraith', 'none']);

export function blankUsageStats() {
  return { runs: 0, bestScore: 0, bestLevel: 1, totalScore: 0, playTime: 0, bosses: 0, totalTokens: 0 };
}

function sanitizeUsageMap(raw, allowed) {
  const out = {};
  if (!isPlainObject(raw)) return out;
  for (const id of allowed) {
    const entry = raw[id];
    if (!isPlainObject(entry)) continue;
    const clean = blankUsageStats();
    clean.runs = toInt(entry.runs, 0, 0);
    clean.bestScore = toInt(entry.bestScore, 0, 0);
    clean.bestLevel = toInt(entry.bestLevel, 1, 1);
    clean.totalScore = toInt(entry.totalScore, 0, 0);
    clean.playTime = toNum(entry.playTime, 0, 0, 1e9);
    clean.bosses = toInt(entry.bosses, 0, 0);
    clean.totalTokens = toInt(entry.totalTokens, 0, 0);
    if (clean.runs > 0 || clean.bestScore > 0 || clean.totalScore > 0) out[id] = clean;
  }
  return out;
}

function sanitizeActiveRun(raw) {
  if (!isPlainObject(raw)) return null;
  if (raw.v !== 1) return null;
  if (!MODE_IDS.includes(raw.mode)) return null;
  if (raw.state !== 'ready' && raw.state !== 'playing') return null;
  if (typeof raw.seed !== 'string' || raw.seed.length === 0 || raw.seed.length > 64) return null;
  let cloned;
  try {
    const text = JSON.stringify(raw);
    if (text.length > 160000) return null;
    cloned = JSON.parse(text);
  } catch {
    return null;
  }
  return cloned;
}

/** Normalise any raw object (old save, corrupted save, imported file) into a valid save. */
export function normalizeSave(raw) {
  const base = defaultSave();
  if (!isPlainObject(raw)) return base;
  base.bestScore = toInt(raw.bestScore, 0, 0);
  base.bestWave = toInt(raw.bestWave, 1, 1);
  base.runs = toInt(raw.runs, 0, 0);
  base.muted = !!raw.muted;
  base.settings = sanitizeSettings(raw.settings);
  base.achievements = sanitizeAchievements(raw.achievements);
  const unlocked = new Set(['classic']);
  if (Array.isArray(raw.unlockedCharacters)) {
    for (const id of raw.unlockedCharacters) {
      if (typeof id === 'string' && CHARACTERS[id]) unlocked.add(id);
    }
  }
  base.unlockedCharacters = [...unlocked];
  base.character = typeof raw.character === 'string' && unlocked.has(raw.character) ? raw.character : 'classic';
  base.bestAscension = toInt(raw.bestAscension, 0, 0, ASCENSION_MAX);
  // v1.3: Ascension levels unlock one by one after winning wave 12. Old saves
  // (without the field) migrate to their best cleared ascension.
  base.ascensionUnlocked = toInt(
    raw.ascensionUnlocked,
    Math.max(base.bestAscension, 0),
    0,
    ASCENSION_MAX,
  );
  base.daily = sanitizeDaily(raw.daily);
  base.history = sanitizeHistory(raw.history);
  base.classicTop = sanitizeClassicTop(raw.classicTop);
  base.tutorialDone = !!raw.tutorialDone;
  base.lastReplay = isPlainObject(raw.lastReplay) ? raw.lastReplay : null;
  base.stats = sanitizeStats(raw.stats);
  base.sparks = toInt(raw.sparks, 0, 0, 1e9);
  const cosmetics = normalizeCosmetics(raw.ownedCosmetics, raw.equipped);
  base.ownedCosmetics = cosmetics.owned;
  base.equipped = cosmetics.equipped;
  base.modeStats = sanitizeUsageMap(raw.modeStats, MODE_STAT_IDS);
  base.charStats = sanitizeUsageMap(raw.charStats, CHAR_STAT_IDS);
  base.activeRun = sanitizeActiveRun(raw.activeRun);
  return base;
}

const KNOWN_SAVE_KEYS = [
  'bestScore',
  'bestWave',
  'runs',
  'muted',
  'settings',
  'achievements',
  'unlockedCharacters',
  'character',
  'bestAscension',
  'ascensionUnlocked',
  'daily',
  'history',
  'classicTop',
  'tutorialDone',
  'lastReplay',
  'stats',
  'sparks',
  'ownedCosmetics',
  'equipped',
  'modeStats',
  'charStats',
  'activeRun',
];

/** Serialise the save as a portable, versioned JSON document. */
export function exportSave(save) {
  const normalised = normalizeSave(save);
  return JSON.stringify({ app: 'neon-chomp', version: SAVE_VERSION, save: normalised }, null, 2);
}

/** Parse + validate an exported save. Returns { ok, save } or { ok: false, error }. */
export function importSave(text) {
  let parsed;
  try {
    parsed = typeof text === 'string' ? JSON.parse(text) : text;
  } catch {
    return { ok: false, error: 'Nieprawidłowy JSON.' };
  }
  if (!isPlainObject(parsed)) return { ok: false, error: 'Plik nie zawiera obiektu zapisu.' };
  let payload = parsed;
  if (isPlainObject(parsed.save) && (parsed.app === 'neon-chomp' || parsed.version)) {
    payload = parsed.save;
  }
  const hasKnown = KNOWN_SAVE_KEYS.some((key) => Object.prototype.hasOwnProperty.call(payload, key));
  if (!hasKnown) return { ok: false, error: 'Brak rozpoznawalnych pól zapisu NEON CHOMP.' };
  if (parsed.app && parsed.app !== 'neon-chomp') return { ok: false, error: 'To nie jest plik zapisu NEON CHOMP.' };
  return { ok: true, save: normalizeSave(payload) };
}

// ---------------------------------------------------------------------------
// Starter characters ("kapsuły startowe")
// ---------------------------------------------------------------------------
export const CHARACTERS = Object.freeze({
  classic: {
    id: 'classic',
    name: 'Klasyk',
    title: 'Kapsuła Klasyczna',
    color: '#ffe14a',
    icon: 'i-star',
    desc: '+1 tarcza na starcie każdej fali.',
    flavor: 'Stary, dobry żółty. Zawsze ma plan B.',
    unlock: null,
    apply(stats) {
      stats.startShieldBonus += 1;
    },
  },
  glutton: {
    id: 'glutton',
    name: 'Głodny',
    title: 'Kapsuła Apetytu',
    color: '#ff8a3d',
    icon: 'i-frenzy',
    desc: 'Puls Szału ładuje się +15% szybciej, a start ma +10% ładunku.',
    flavor: 'Kropki to tylko przystawka.',
    unlock: 'deepDiver',
    apply(stats) {
      stats.frenzyRateMult += 0.15;
      stats.startCharge += 0.1;
    },
  },
  engineer: {
    id: 'engineer',
    name: 'Inżynier',
    title: 'Kapsuła Majstra',
    color: '#3ff2ff',
    icon: 'i-bolt',
    desc: 'Ceny w automacie −25%, a na start dostajesz +1 żeton.',
    flavor: 'Wszystko da się naprawić... albo przekręcić.',
    unlock: 'tinkerer',
    apply(stats) {
      stats.shopDiscount += 0.25;
      stats.startTokens += 1;
    },
  },
  wraith: {
    id: 'wraith',
    name: 'Widmo',
    title: 'Kapsuła Cienia',
    color: '#b58cff',
    icon: 'i-ghost',
    desc: 'Zakłócenia specjalne (lustro, mgła, ślisko) działają co drugą falę, a kary pozostałych są o połowę mniejsze.',
    flavor: 'Trochę tu, trochę tam.',
    unlock: 'bossHunter',
    apply(stats) {
      stats.mutatorResist += 0.5;
    },
  },
});

export const CHARACTER_IDS = Object.freeze(Object.keys(CHARACTERS));

export function getCharacter(id) {
  return CHARACTERS[id] || CHARACTERS.classic;
}

/** Add characters unlocked by owned achievements; returns newly unlocked ids. */
export function refreshUnlockedCharacters(save) {
  const added = [];
  if (!Array.isArray(save.unlockedCharacters)) save.unlockedCharacters = ['classic'];
  if (!save.unlockedCharacters.includes('classic')) save.unlockedCharacters.push('classic');
  for (const id of CHARACTER_IDS) {
    const def = CHARACTERS[id];
    if (!def.unlock) continue;
    if (save.achievements && save.achievements[def.unlock] && !save.unlockedCharacters.includes(id)) {
      save.unlockedCharacters.push(id);
      added.push(id);
    }
  }
  return added;
}

// ---------------------------------------------------------------------------
// Achievements (16)
// ---------------------------------------------------------------------------
function rs(ctx) {
  return (ctx && ctx.game && ctx.game.runStats) || {};
}

function ownedTypes(ctx) {
  const counts = ctx && ctx.game && ctx.game.upgradeCounts;
  if (!counts) return 0;
  return Object.keys(counts).filter((id) => counts[id] > 0).length;
}

export const ACHIEVEMENTS = Object.freeze([
  {
    id: 'firstGhost',
    name: 'Pierwszy Kęs',
    desc: 'Zjedz pierwszego ducha.',
    icon: 'i-ghost',
    color: '#ff7be8',
    sparks: 10,
    check: (ctx, save) => rs(ctx).ghosts >= 1 || save.bestScore > 0,
  },
  {
    id: 'quadCombo',
    name: 'Kwartet Krzyku',
    desc: 'Zjedz 4 duchy w jednej Mocy lub jednym Szału (łańcuch ×8).',
    icon: 'i-chain',
    color: '#ffe14a',
    sparks: 15,
    check: (ctx) => (rs(ctx).bestCombo || 1) >= 8,
  },
  {
    id: 'bossSlayer',
    name: 'Pogromca Nadzorcy',
    desc: 'Pokonaj bossa fali.',
    icon: 'i-crown',
    color: '#ffd45c',
    sparks: 15,
    check: (ctx) => (rs(ctx).bossKills || 0) >= 1,
  },
  {
    id: 'bossHunter',
    name: 'Łowca Bossów',
    desc: 'Pokonaj 5 bossów w jednym biegu. Odblokowuje kapsułę Widmo.',
    icon: 'i-sword',
    color: '#ff5d8f',
    reward: 'wraith',
    sparks: 30,
    check: (ctx) => (rs(ctx).bossKills || 0) >= 5,
  },
  {
    id: 'deepDiver',
    name: 'Głęboki Oddech',
    desc: 'Dotrzyj do 20. fali. Odblokowuje kapsułę Głodny.',
    icon: 'i-rocket',
    color: '#3ff2ff',
    reward: 'glutton',
    sparks: 25,
    check: (ctx, save) => (ctx && ctx.game && ctx.game.level >= 20) || save.bestWave >= 20,
  },
  {
    id: 'globetrotter',
    name: 'Podróżnik Sześciu Światów',
    desc: 'Odwiedź wszystkie 6 światów w jednym biegu.',
    icon: 'i-orbit',
    color: '#8dffdc',
    sparks: 25,
    check: (ctx) => (ctx && ctx.game && ctx.game.level >= 6) || false,
  },
  {
    id: 'tinkerer',
    name: 'Majster Automatu',
    desc: 'Wydaj łącznie 20 żetonów w automacie. Odblokowuje kapsułę Inżynier.',
    icon: 'i-dice',
    color: '#4fe9ff',
    reward: 'engineer',
    sparks: 25,
    check: (ctx, save) => (save.stats && save.stats.tokensSpent >= 20) || false,
  },
  {
    id: 'collector',
    name: 'Kolekcjoner',
    desc: 'Zdobądź 25 różnych augmentów w jednym biegu.',
    icon: 'i-gem',
    color: '#ff7be8',
    sparks: 30,
    check: (ctx) => ownedTypes(ctx) >= 25,
  },
  {
    id: 'evolver',
    name: 'Nowa Forma',
    desc: 'Zdobądź ewolucję augmentu.',
    icon: 'i-double',
    color: '#c79bff',
    sparks: 25,
    check: (ctx) => (rs(ctx).evolutions || 0) >= 1,
  },
  {
    id: 'pactmaker',
    name: 'Handlarz Dusz',
    desc: 'Zawrzyj pakt: weź legendę i zapłać klątwą.',
    icon: 'i-flame',
    color: '#ff5d6c',
    sparks: 20,
    check: (ctx) => (rs(ctx).pacts || 0) >= 1,
  },
  {
    id: 'ironRun',
    name: 'Bez Tarczy',
    desc: 'Ukończ 10 fal w jednym biegu, nie tracąc ani jednej tarczy.',
    icon: 'i-shield',
    color: '#4fe9ff',
    sparks: 30,
    check: (ctx) => (rs(ctx).levelsCleared || 0) >= 10 && (rs(ctx).shieldBlocks || 0) === 0,
  },
  {
    id: 'noPowerWave',
    name: 'Czysta Energia',
    desc: 'Ukończ falę bez zjadania kulek energii.',
    icon: 'i-bolt',
    color: '#ffe14a',
    sparks: 15,
    check: (ctx) => (rs(ctx).powerFreeWaves || 0) >= 1,
  },
  {
    id: 'cycleMaster',
    name: 'Zdobywca Pętli',
    desc: 'Ukończ pełny cykl światów (6 fal).',
    icon: 'i-loop',
    color: '#ffb347',
    sparks: 35,
    check: (ctx) => !!(ctx && ctx.extra && ctx.extra.cycleCleared),
  },
  {
    id: 'ascensionClear',
    name: 'Wyniesiony',
    desc: 'Ukończ pełny cykl na poziomie ascension 1 lub wyższym.',
    icon: 'i-star',
    color: '#ff8a3d',
    sparks: 45,
    check: (ctx) => !!(ctx && ctx.extra && ctx.extra.cycleCleared) && (ctx.ascension || 0) >= 1,
  },
  {
    id: 'dailyDevotee',
    name: 'Codzienny Rytuał',
    desc: 'Rozegraj bieg dzienny do końca.',
    icon: 'i-clock',
    color: '#9ff7ff',
    sparks: 20,
    check: (ctx) => !!(ctx && ctx.extra && ctx.extra.finishedDaily),
  },
  {
    id: 'classicAce',
    name: 'Arcade\'owy Mistrz',
    desc: 'Zdobądź 10 000 punktów w trybie klasycznym.',
    icon: 'i-trophy',
    color: '#ffd45c',
    sparks: 25,
    check: (ctx) => !!(ctx && ctx.mode === 'classic' && ctx.game && ctx.game.score >= 10000),
  },
  {
    id: 'reactorWalker',
    name: 'Serce Reaktora',
    desc: 'Dotrzyj do 6. fali — świata Reaktora.',
    icon: 'i-flame',
    color: '#ff6b3d',
    sparks: 20,
    check: (ctx, save) => (ctx && ctx.game && ctx.game.level >= 6) || save.bestWave >= 6,
  },
  {
    id: 'eventTrio',
    name: 'Trzy Znaki',
    desc: 'Rozstrzygnij 3 wydarzenia między falami w jednym biegu.',
    icon: 'i-spark',
    color: '#c79bff',
    sparks: 25,
    check: (ctx) => (rs(ctx).eventsResolved || 0) >= 3,
  },
  {
    id: 'ascensionFive',
    name: 'Piąty Krąg',
    desc: 'Ukończ pełny cykl na poziomie ascension 5 lub wyższym.',
    icon: 'i-crown',
    color: '#ff8a3d',
    sparks: 50,
    check: (ctx) => !!(ctx && ctx.extra && ctx.extra.cycleCleared) && (ctx.ascension || 0) >= 5,
  },
  {
    id: 'resumeRun',
    name: 'Powrót do Gry',
    desc: 'Wznów zapisany bieg po przerwie.',
    icon: 'i-clock',
    color: '#4fe9ff',
    sparks: 15,
    check: (ctx) => !!(ctx && ctx.extra && ctx.extra.resumed),
  },
]);

export function isAchievementUnlocked(save, id) {
  return !!(save && save.achievements && save.achievements[id]);
}

export function achievementProgress(save) {
  const unlocked = ACHIEVEMENTS.filter((a) => isAchievementUnlocked(save, a.id)).length;
  return { unlocked, total: ACHIEVEMENTS.length };
}

/**
 * Evaluate every achievement against the current context and persist newly
 * earned ones in the save. Returns the list of newly unlocked definitions.
 * ctx = { game, mode, ascension, extra }
 */
export function evaluateAchievements(save, ctx = {}) {
  if (!save.achievements) save.achievements = {};
  const fresh = [];
  for (const def of ACHIEVEMENTS) {
    if (save.achievements[def.id]) continue;
    let ok = false;
    try {
      ok = !!def.check(ctx, save);
    } catch {
      ok = false;
    }
    if (ok) {
      save.achievements[def.id] = 1;
      // Achievements pay out cosmetic sparks ("Iskry") once.
      save.sparks = toInt(save.sparks, 0, 0, 1e9) + Math.max(0, Math.floor(Number(def.sparks) || 0));
      fresh.push(def);
    }
  }
  if (fresh.length) refreshUnlockedCharacters(save);
  return fresh;
}

/** Spark payout for a finished run (pure bonus on top of achievement sparks). */
export function computeRunSparks(summary = {}) {
  return cosmeticSparksForRun(summary);
}

/**
 * Record a finished run in per-mode and per-character stats. Returns the
 * cleaned { mode, character } keys that were updated.
 */
export function recordRunStats(save, summary = {}) {
  const mode = MODE_IDS.includes(summary.mode) ? summary.mode : 'roguelite';
  const character = CHAR_STAT_IDS.includes(summary.character) ? summary.character : 'none';
  const score = toInt(summary.score, 0, 0);
  const level = toInt(summary.level, 1, 1);
  const time = toNum(summary.time, 0, 0, 1e7);
  const bosses = toInt(summary.bosses, 0, 0);
  const tokens = toInt(summary.tokens, 0, 0);
  const modes = sanitizeUsageMap(save.modeStats, MODE_STAT_IDS);
  const chars = sanitizeUsageMap(save.charStats, CHAR_STAT_IDS);
  const bump = (entry) => {
    entry.runs += 1;
    entry.bestScore = Math.max(entry.bestScore, score);
    entry.bestLevel = Math.max(entry.bestLevel, level);
    entry.totalScore += score;
    entry.playTime = Math.round((entry.playTime + time) * 10) / 10;
    entry.bosses += bosses;
    entry.totalTokens += tokens;
  };
  modes[mode] = modes[mode] || blankUsageStats();
  bump(modes[mode]);
  chars[character] = chars[character] || blankUsageStats();
  bump(chars[character]);
  save.modeStats = modes;
  save.charStats = chars;
  return { mode, character };
}

// ---------------------------------------------------------------------------
// History / statistics
// ---------------------------------------------------------------------------
export function addHistoryEntry(save, entry) {
  if (!Array.isArray(save.history)) save.history = [];
  const clean = {
    date: typeof entry.date === 'string' ? entry.date.slice(0, 24) : '',
    mode: MODE_IDS.includes(entry.mode) ? entry.mode : 'roguelite',
    seed: typeof entry.seed === 'string' ? entry.seed.slice(0, 20) : '',
    score: toInt(entry.score, 0, 0),
    level: toInt(entry.level, 1, 1),
    time: toNum(entry.time, 0, 0, 1e7),
    character: typeof entry.character === 'string' ? entry.character.slice(0, 24) : 'classic',
    ascension: toInt(entry.ascension, 0, 0, 10),
    cause: typeof entry.cause === 'string' ? entry.cause.slice(0, 24) : 'ghost',
    augments: Array.isArray(entry.augments)
      ? entry.augments.filter((id) => typeof id === 'string').slice(0, 40)
      : [],
  };
  save.history.unshift(clean);
  if (save.history.length > 25) save.history.length = 25;
  return clean;
}

export function recordClassicScore(save, entry) {
  if (!Array.isArray(save.classicTop)) save.classicTop = [];
  const clean = {
    score: toInt(entry.score, 0, 0),
    level: toInt(entry.level, 1, 1),
    date: typeof entry.date === 'string' ? entry.date.slice(0, 24) : '',
  };
  if (clean.score <= 0) return { rank: -1, top: save.classicTop };
  save.classicTop.push(clean);
  save.classicTop.sort((a, b) => b.score - a.score);
  save.classicTop = save.classicTop.slice(0, 10);
  const rank = save.classicTop.indexOf(clean);
  return { rank, top: save.classicTop };
}

export function computeHistoryStats(save) {
  const history = Array.isArray(save.history) ? save.history : [];
  const topRuns = [...history].sort((a, b) => b.score - a.score).slice(0, 10);
  const total = history.length;
  const avgLevel = total ? history.reduce((sum, e) => sum + (e.level || 1), 0) / total : 0;
  const avgScore = total ? history.reduce((sum, e) => sum + (e.score || 0), 0) / total : 0;
  const counts = new Map();
  const modes = {};
  for (const entry of history) {
    modes[entry.mode] = (modes[entry.mode] || 0) + 1;
    for (const id of entry.augments || []) counts.set(id, (counts.get(id) || 0) + 1);
  }
  const favoriteAugments = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([id, count]) => ({ id, count }));
  const dailyHistory = Object.entries(save.daily || {})
    .map(([date, entry]) => ({ date, ...entry }))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  return {
    total,
    topRuns,
    avgLevel,
    avgScore,
    favoriteAugments,
    modes,
    dailyHistory,
    bestScore: save.bestScore || 0,
    bestWave: save.bestWave || 1,
  };
}
