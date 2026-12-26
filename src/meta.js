// Persistent meta-progression: save shape + validation, starter characters,
// achievements and run history helpers. Pure module (no DOM, no timers).
import { MODE_IDS, ASCENSION_MAX } from './modes.js';
import { normalizeCosmetics, cosmeticSparksForRun, COSMETIC_PALETTE_COLORS } from './cosmetics.js';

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
  { id: 'dash', label: 'Slot mocy 1' },
  { id: 'bomb', label: 'Slot mocy 2' },
  { id: 'freeze', label: 'Rezerwowy' },
]);

export const DEFAULT_SETTINGS = Object.freeze({
  musicVol: 0.85,
  sfxVol: 0.9,
  musicOn: true,
  reduceFx: false,
  lang: 'en',
  langExplicit: false,
  vibration: true,
  touchSwap: false,
  highContrast: false,
  bigHud: false,
  colorblind: 'off',
  uiScale: 100,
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
    weekly: {},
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
    ownedCosmetics: ['default', 'frame-default', 'theme-default', 'trail-classic'],
    equipped: { palette: 'default', frame: 'frame-default', theme: 'theme-default', trail: 'trail-classic' },
    modeStats: {},
    charStats: {},
    codex: { augments: [], evolutions: [], synergies: [], bosses: [], curses: [] },
    bounties: defaultBounties(0),
    bountyIndex: 0,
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
  base.langExplicit = raw.langExplicit === true;
  // English is the default. Older saves always stored lang:'pl' because it was
  // the old default; only keep Polish when the player explicitly chose it.
  base.lang = base.langExplicit && raw.lang === 'pl' ? 'pl' : 'en';
  base.vibration = raw.vibration === undefined ? base.vibration : !!raw.vibration;
  base.touchSwap = raw.touchSwap === undefined ? base.touchSwap : !!raw.touchSwap;
  base.highContrast = !!raw.highContrast;
  base.bigHud = !!raw.bigHud;
  base.colorblind = ['off', 'deuteranopia', 'protanopia', 'tritanopia'].includes(raw.colorblind) ? raw.colorblind : 'off';
  base.uiScale = [90, 100, 115].includes(Number(raw.uiScale)) ? Number(raw.uiScale) : 100;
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
      time: toNum(entry.time, 0, 0, 1e7),
      character: typeof entry.character === 'string' && entry.character.length > 0 ? entry.character.slice(0, 24) : 'classic',
    };
  }
  return out;
}

function sanitizeWeekly(raw) {
  const out = {};
  if (!isPlainObject(raw)) return out;
  const keys = Object.keys(raw).slice(-40);
  for (const key of keys) {
    if (!/^W\d{6}$/.test(key)) continue;
    const entry = raw[key];
    if (!isPlainObject(entry)) continue;
    out[key] = {
      score: toInt(entry.score, 0, 0),
      level: toInt(entry.level, 1, 1),
      time: toNum(entry.time, 0, 0, 1e7),
      character: typeof entry.character === 'string' && entry.character.length > 0 ? entry.character.slice(0, 24) : 'classic',
      runs: toInt(entry.runs, 1, 1),
      medal: entry.medal === 'gold' || entry.medal === 'silver' || entry.medal === 'bronze' ? entry.medal : null,
    };
  }
  return out;
}

export function computeDailyStreak(dailyMap, todayKey) {
  const map = isPlainObject(dailyMap) ? dailyMap : {};
  const dates = Object.keys(map).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort();
  if (!dates.length) return { current: 0, best: 0, playedToday: false };
  const parseDay = (k) => {
    const [y, m, d] = k.split('-').map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  };
  let best = 0;
  let run = 0;
  let prevDay = null;
  for (const k of dates) {
    const day = parseDay(k);
    run = prevDay !== null && day === prevDay + 1 ? run + 1 : 1;
    if (run > best) best = run;
    prevDay = day;
  }
  const today = typeof todayKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(todayKey)
    ? todayKey
    : dates[dates.length - 1];
  const playedToday = !!map[today];
  const dateSet = new Set(dates);
  let cursor = parseDay(today);
  if (!playedToday) cursor -= 1;
  let current = 0;
  while (true) {
    const dt = new Date(cursor * 86400000);
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
    if (!dateSet.has(key)) break;
    current += 1;
    cursor -= 1;
  }
  return { current, best, playedToday };
}

export function recordWeeklyRun(save, weekKey, entry = {}) {
  if (!save || typeof weekKey !== 'string' || !/^W\d{6}$/.test(weekKey)) return null;
  if (!isPlainObject(save.weekly)) save.weekly = {};
  const score = toInt(entry.score, 0, 0);
  const level = toInt(entry.level, 1, 1);
  const time = toNum(entry.time, 0, 0, 1e7);
  const character = typeof entry.character === 'string' && entry.character.length > 0 ? entry.character.slice(0, 24) : 'classic';
  const medal = entry.medal === 'gold' || entry.medal === 'silver' || entry.medal === 'bronze'
    ? entry.medal
    : (score >= 30000 ? 'gold' : score >= 15000 ? 'silver' : score >= 5000 ? 'bronze' : null);
  const prev = isPlainObject(save.weekly[weekKey]) ? save.weekly[weekKey] : null;
  if (!prev) {
    save.weekly[weekKey] = { score, level, time, character, runs: 1, medal };
  } else {
    const isBetter = score > (prev.score || 0);
    save.weekly[weekKey] = {
      score: isBetter ? score : (prev.score || 0),
      level: Math.max(prev.level || 1, level),
      time: isBetter ? time : (prev.time || 0),
      character: isBetter ? character : (prev.character || 'classic'),
      runs: (prev.runs || 1) + 1,
      medal: isBetter ? medal : (prev.medal || medal || null),
    };
  }
  const keys = Object.keys(save.weekly).sort();
  while (keys.length > 40) {
    delete save.weekly[keys.shift()];
  }
  return save.weekly[weekKey];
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

export const MODE_STAT_IDS = Object.freeze(['roguelite', 'classic', 'daily', 'bossrush', 'precision', 'zen']);
export const CHAR_STAT_IDS = Object.freeze(['classic', 'glutton', 'engineer', 'wraith', 'collector', 'alchemist', 'none']);

export const CODEX_CATEGORIES = Object.freeze(['augments', 'evolutions', 'synergies', 'bosses', 'curses']);

export function blankCodex() {
  return { augments: [], evolutions: [], synergies: [], bosses: [], curses: [] };
}

function sanitizeIdList(raw, maxLen = 400) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const id of raw) {
    if (typeof id !== 'string') continue;
    const clean = id.trim().slice(0, 48);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= maxLen) break;
  }
  return out;
}

export function sanitizeCodex(raw, history = []) {
  const out = blankCodex();
  if (isPlainObject(raw)) {
    for (const cat of CODEX_CATEGORIES) {
      out[cat] = sanitizeIdList(raw[cat], 400);
    }
    return out;
  }
  // Retroactively seed discovered augments from existing run history for old v2 saves.
  if (Array.isArray(history) && history.length) {
    const seen = new Set();
    for (const entry of history) {
      if (!entry || !Array.isArray(entry.augments)) continue;
      for (const id of entry.augments) {
        if (typeof id !== 'string') continue;
        const clean = id.trim().slice(0, 48);
        if (clean && !seen.has(clean)) {
          seen.add(clean);
          out.augments.push(clean);
        }
      }
    }
  }
  return out;
}

export function recordCodexProgress(save, discovery = {}) {
  if (!save) return { added: blankCodex(), totalAdded: 0 };
  if (!isPlainObject(save.codex)) save.codex = sanitizeCodex(null, save.history);
  const added = blankCodex();
  let totalAdded = 0;
  for (const cat of CODEX_CATEGORIES) {
    const existing = new Set(Array.isArray(save.codex[cat]) ? save.codex[cat] : []);
    const incoming = sanitizeIdList(discovery[cat], 400);
    for (const id of incoming) {
      if (!existing.has(id)) {
        existing.add(id);
        added[cat].push(id);
        totalAdded += 1;
      }
    }
    save.codex[cat] = [...existing].slice(0, 400);
  }
  return { added, totalAdded };
}

export function getCodexCount(save) {
  const codex = save && isPlainObject(save.codex) ? save.codex : blankCodex();
  let total = 0;
  for (const cat of CODEX_CATEGORIES) {
    if (Array.isArray(codex[cat])) total += codex[cat].length;
  }
  return total;
}

export function getCodexSummary(save, totals = {}) {
  const codex = save && isPlainObject(save.codex) ? save.codex : blankCodex();
  const safeTotals = {
    augments: Math.max(0, toInt(totals.augments, 140, 0)),
    evolutions: Math.max(0, toInt(totals.evolutions, 22, 0)),
    synergies: Math.max(0, toInt(totals.synergies, 56, 0)),
    bosses: Math.max(0, toInt(totals.bosses, 4, 0)),
    curses: Math.max(0, toInt(totals.curses, 12, 0)),
  };
  const categories = {};
  let discovered = 0;
  let total = 0;
  for (const cat of CODEX_CATEGORIES) {
    const count = Array.isArray(codex[cat]) ? codex[cat].length : 0;
    const cap = safeTotals[cat];
    categories[cat] = { count, total: cap, pct: cap > 0 ? Math.min(100, Math.round((count / cap) * 100)) : 0 };
    discovered += count;
    total += cap;
  }
  return {
    categories,
    discovered,
    total,
    pct: total > 0 ? Math.min(100, Math.round((discovered / total) * 100)) : 0,
  };
}

export function blankUsageStats() {
  return { runs: 0, bestScore: 0, bestLevel: 1, totalScore: 0, playTime: 0, bestTime: 0, bosses: 0, totalTokens: 0, wins: 0, bestAscension: 0 };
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
    clean.bestTime = toNum(entry.bestTime, 0, 0, 1e7);
    clean.bosses = toInt(entry.bosses, 0, 0);
    clean.totalTokens = toInt(entry.totalTokens, 0, 0);
    clean.wins = toInt(entry.wins, 0, 0);
    clean.bestAscension = toInt(entry.bestAscension, 0, 0, ASCENSION_MAX);
    if (clean.runs > 0 || clean.bestScore > 0 || clean.totalScore > 0) out[id] = clean;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Rotating Run Bounties (3 active missions)
// ---------------------------------------------------------------------------
export const BOUNTY_DEFS = Object.freeze([
  { id: 'ghosts8', name: 'Pogromca Duchów', desc: 'Zjedz 8 duchów w jednym biegu.', icon: 'i-ghost', target: 8, reward: 25, metric: 'ghosts' },
  { id: 'synergies2', name: 'Tkacz Synergii', desc: 'Aktywuj 2 synergie w jednym biegu.', icon: 'i-spark', target: 2, reward: 30, metric: 'synergies' },
  { id: 'bossSlay', name: 'Polowanie na Bossa', desc: 'Pokonaj bossa w jednym biegu.', icon: 'i-crown', target: 1, reward: 30, metric: 'bosses' },
  { id: 'wave6', name: 'Pełny Cykl', desc: 'Dotrzyj do 6. fali w jednym biegu.', icon: 'i-rocket', target: 6, reward: 35, metric: 'level' },
  { id: 'events2', name: 'Poszukiwacz Znaków', desc: 'Rozstrzygnij 2 wydarzenia między falami.', icon: 'i-dice', target: 2, reward: 25, metric: 'events' },
  { id: 'nearMiss3', name: 'Na Włosku', desc: 'Zalicz 3 bliskie minięcia duchów.', icon: 'i-speed', target: 3, reward: 25, metric: 'nearMisses' },
  { id: 'crystals4', name: 'Kolekcjoner Kryształów', desc: 'Zbierz 4 kryształy w jednym biegu.', icon: 'i-gem', target: 4, reward: 25, metric: 'fruits' },
  { id: 'abilities6', name: 'Mistrz Mocy', desc: 'Użyj zdolności 6 razy w jednym biegu.', icon: 'i-bolt', target: 6, reward: 25, metric: 'abilitiesUsed' },
  { id: 'score12k', name: 'Wielki Wynik', desc: 'Zdobądź 12 000 punktów w jednym biegu.', icon: 'i-trophy', target: 12000, reward: 35, metric: 'score' },
  { id: 'tokens10', name: 'Pełna Sakiewka', desc: 'Zdobądź 10 żetonów w jednym biegu.', icon: 'i-diamond', target: 10, reward: 30, metric: 'tokens' },
  { id: 'curseSurvive', name: 'Próba Klątwy', desc: 'Ukończ bieg z aktywną klątwą paktu.', icon: 'i-flame', target: 1, reward: 35, metric: 'curses' },
  { id: 'wave4Clean', name: 'Głęboki Start', desc: 'Dotrzyj do 4. fali w jednym biegu.', icon: 'i-shield', target: 4, reward: 40, metric: 'level' },
]);

export const BOUNTY_BY_ID = Object.freeze(Object.fromEntries(BOUNTY_DEFS.map((b) => [b.id, b])));

function toBountySlot(def) {
  return { id: def.id, target: def.target, reward: def.reward };
}

export function defaultBounties(startIndex = 0) {
  const out = [];
  const base = Math.max(0, Math.floor(Number(startIndex) || 0));
  for (let i = 0; i < 3; i++) {
    out.push(toBountySlot(BOUNTY_DEFS[(base + i) % BOUNTY_DEFS.length]));
  }
  return out;
}

export function normalizeBounties(raw, rawIndex = 0) {
  const startIdx = toInt(rawIndex, 0, 0, 1e9);
  const out = [];
  const seen = new Set();
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!isPlainObject(item) || typeof item.id !== 'string') continue;
      const def = BOUNTY_BY_ID[item.id];
      if (!def || seen.has(def.id)) continue;
      seen.add(def.id);
      out.push(toBountySlot(def));
      if (out.length === 3) break;
    }
  }
  let cursor = startIdx;
  let guard = 0;
  while (out.length < 3 && guard < BOUNTY_DEFS.length * 2) {
    const def = BOUNTY_DEFS[cursor % BOUNTY_DEFS.length];
    cursor += 1;
    guard += 1;
    if (!seen.has(def.id)) {
      seen.add(def.id);
      out.push(toBountySlot(def));
    }
  }
  return { bounties: out, bountyIndex: startIdx };
}

function readBountyMetric(def, runCtx) {
  const st = (runCtx && runCtx.stats) || {};
  switch (def.metric) {
    case 'ghosts': return Number(st.ghosts) || 0;
    case 'synergies': return Number(runCtx && runCtx.synergyCount) || Number(st.synergies) || 0;
    case 'bosses': return Number(st.bossKills) || 0;
    case 'level': return Number(runCtx && runCtx.level) || 1;
    case 'events': return Number(st.eventsResolved) || 0;
    case 'nearMisses': return Number(st.nearMisses) || 0;
    case 'fruits': return Number(st.fruits) || 0;
    case 'abilitiesUsed': return Number(st.abilitiesUsed) || 0;
    case 'score': return Number(runCtx && runCtx.score) || 0;
    case 'tokens': return Number(st.tokens) || 0;
    case 'curses': return Number(runCtx && runCtx.cursesCount) || 0;
    default: return 0;
  }
}

export function evaluateBounties(save, runCtx = {}) {
  if (!save) return { completed: [], sparksEarned: 0, nextBounties: [] };
  const norm = normalizeBounties(save.bounties, save.bountyIndex);
  let cursor = norm.bountyIndex + 3;
  const active = [...norm.bounties];
  const completed = [];
  let sparksEarned = 0;
  const remaining = [];
  const used = new Set(active.map((b) => b.id));
  for (const slot of active) {
    const def = BOUNTY_BY_ID[slot.id];
    if (!def) continue;
    const val = readBountyMetric(def, runCtx);
    if (val >= def.target) {
      completed.push(def);
      sparksEarned += def.reward;
      used.delete(def.id);
    } else {
      remaining.push(slot);
    }
  }
  while (remaining.length < 3) {
    const candidate = BOUNTY_DEFS[cursor % BOUNTY_DEFS.length];
    cursor += 1;
    if (used.has(candidate.id)) continue;
    used.add(candidate.id);
    remaining.push(toBountySlot(candidate));
    if (cursor - norm.bountyIndex > BOUNTY_DEFS.length * 4) break;
  }
  save.bounties = remaining.slice(0, 3);
  save.bountyIndex = cursor % BOUNTY_DEFS.length;
  if (sparksEarned > 0) {
    save.sparks = toInt(save.sparks, 0, 0, 1e9) + sparksEarned;
  }
  return { completed, sparksEarned, nextBounties: save.bounties };
}

export function getCapsuleMasteryCount(save) {
  const chars = (save && isPlainObject(save.charStats)) ? save.charStats : {};
  let mastered = 0;
  for (const id of CHARACTER_IDS) {
    if (chars[id] && Number(chars[id].wins) > 0) mastered += 1;
  }
  return { mastered, total: CHARACTER_IDS.length };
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
  base.weekly = sanitizeWeekly(raw.weekly);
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
  base.codex = sanitizeCodex(raw.codex, base.history);
  const bNorm = normalizeBounties(raw.bounties, raw.bountyIndex);
  base.bounties = bNorm.bounties;
  base.bountyIndex = bNorm.bountyIndex;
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
  'weekly',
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
  'codex',
  'bounties',
  'bountyIndex',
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
    desc: '+1 tarcza na starcie każdej fali i +0,3 s nietykalności po jej pęknięciu. W Precyzji zamiast tarczy: +0,8 s nietykalności na starcie fali.',
    flavor: 'Stary, dobry żółty. Zawsze ma plan B.',
    unlock: null,
    look: {
      motif: 'classic',
      paletteAware: true,
      hi: '#fffde2',
      pac: '#ffe64f',
      deep: '#ffc21f',
      rim: '#ff9f0a',
      glow: '#ff9f2e',
      trail: '#ffe14a',
      accent: '#3ff2ff',
    },
    apply(stats, ctx = {}) {
      // Precision mode disables shields entirely, so the Classic capsule
      // converts its shield into a short wave-start invulnerability window.
      if (ctx && ctx.mode === 'precision') {
        stats.startInvuln += 0.8;
        return;
      }
      stats.startShieldBonus += 1;
      stats.invulnBonus += 0.3;
    },
  },
  glutton: {
    id: 'glutton',
    name: 'Głodny',
    title: 'Kapsuła Apetytu',
    color: '#ff8a3d',
    icon: 'i-frenzy',
    desc: 'Puls Szału ładuje się +20% szybciej, start ma +15% ładunku, a Szał trwa +0,5 s dłużej.',
    flavor: 'Kropki to tylko przystawka.',
    unlock: 'deepDiver',
    look: {
      motif: 'chomp',
      paletteAware: false,
      hi: '#fff1d6',
      pac: '#ff8a3d',
      deep: '#ff6a1f',
      rim: '#c94312',
      glow: '#ff8a3d',
      trail: '#ff8a3d',
      accent: '#ffd45c',
    },
    apply(stats) {
      stats.frenzyRateMult += 0.2;
      stats.startCharge += 0.15;
      stats.frenzyDuration += 0.5;
    },
  },
  engineer: {
    id: 'engineer',
    name: 'Inżynier',
    title: 'Kapsuła Majstra',
    color: '#3ff2ff',
    icon: 'i-bolt',
    desc: 'Ceny w automacie −25%, startujesz z +1 żetonem i 1 losową mocą aktywną.',
    flavor: 'Wszystko da się naprawić... albo przekręcić.',
    unlock: 'tinkerer',
    look: {
      motif: 'antenna',
      paletteAware: false,
      hi: '#effdff',
      pac: '#3ff2ff',
      deep: '#1ec8ec',
      rim: '#0b7fb3',
      glow: '#3ff2ff',
      trail: '#3ff2ff',
      accent: '#ffe14a',
    },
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
    look: {
      motif: 'wisp',
      paletteAware: false,
      hi: '#f3ecff',
      pac: '#b58cff',
      deep: '#9366f0',
      rim: '#5b34b0',
      glow: '#b58cff',
      trail: '#b58cff',
      accent: '#e8ddff',
    },
    apply(stats) {
      stats.mutatorResist += 0.5;
    },
  },
  collector: {
    id: 'collector',
    name: 'Kolekcjoner',
    title: 'Kapsuła Archiwisty',
    color: '#ff7be8',
    icon: 'i-diamond',
    desc: '+1 karta do wyboru w drafcie (4 karty) oraz darmowy przerzut co 3 fale.',
    flavor: 'Im więcej kart, tym lepsza kombinacja.',
    unlock: 'synergySeeker',
    look: {
      motif: 'orbit',
      paletteAware: false,
      hi: '#fff0fc',
      pac: '#ff7be8',
      deep: '#f257d6',
      rim: '#a82b93',
      glow: '#ff7be8',
      trail: '#ff7be8',
      accent: '#ffd45c',
    },
    apply(stats) {
      stats.draftOptionsBonus = (stats.draftOptionsBonus || 0) + 1;
      stats.periodicFreeReroll = 3;
    },
  },
  alchemist: {
    id: 'alchemist',
    name: 'Alchemik',
    title: 'Kapsuła Pryzmatu',
    color: '#8dffdc',
    icon: 'i-gem',
    desc: 'Kryształy zostają na planszy +40% dłużej, pojawia się +1 kryształ na falę i każdy ładuje zdolności o +15%.',
    flavor: 'Z każdego błysku wyciąga czystą energię.',
    unlock: 'codexScholar',
    look: {
      motif: 'prism',
      paletteAware: false,
      hi: '#f2fffb',
      pac: '#8dffdc',
      deep: '#5fe9c4',
      rim: '#1d8f7a',
      glow: '#8dffdc',
      trail: '#8dffdc',
      accent: '#ffe14a',
    },
    apply(stats) {
      stats.fruitDurationMult = (stats.fruitDurationMult || 1) + 0.4;
      stats.fruitCount = (stats.fruitCount || 0) + 1;
      stats.crystalAbilityCharge = (stats.crystalAbilityCharge || 0) + 15;
    },
  },
});

export const CHARACTER_IDS = Object.freeze(Object.keys(CHARACTERS));

/**
 * Resolve the in-game Pac-Man look for a starter capsule. The Classic capsule
 * follows the equipped cosmetic palette when a non-default palette is active;
 * the other capsules keep their own colors so every character reads at a glance.
 */
export function characterLookFor(id, palette, paletteId = null) {
  const def = id && CHARACTERS[id] ? CHARACTERS[id] : CHARACTERS.classic;
  const base = def.look || CHARACTERS.classic.look;
  if (!base.paletteAware) return base;
  const pal = palette && typeof palette === 'object' ? palette : COSMETIC_PALETTE_COLORS.default;
  const isDefault =
    paletteId === 'default' || (!paletteId && pal === COSMETIC_PALETTE_COLORS.default) || pal === COSMETIC_PALETTE_COLORS.default;
  if (isDefault) return base;
  return {
    ...base,
    hi: '#fffef2',
    pac: pal.pac || base.pac,
    deep: pal.trail || base.deep,
    rim: pal.pacGlow || base.rim,
    glow: pal.pacGlow || base.glow,
    trail: pal.trail || base.trail,
    accent: pal.accent || base.accent,
  };
}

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
// Achievements (24)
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
  {
    id: 'synergySeeker',
    name: 'Architekt Synergii',
    desc: 'Aktywuj 3 synergie w jednym biegu. Odblokowuje kapsułę Kolekcjoner.',
    icon: 'i-spark',
    color: '#ff7be8',
    reward: 'collector',
    sparks: 35,
    check: (ctx) => Math.max(Number(ctx && ctx.extra && ctx.extra.synergyCount) || 0, Number(rs(ctx).synergies) || 0) >= 3,
  },
  {
    id: 'codexScholar',
    name: 'Badacz Kodeksu',
    desc: 'Odkryj 35 unikalnych wpisów w Kodeksie. Odblokowuje kapsułę Alchemik.',
    icon: 'i-eye',
    color: '#8dffdc',
    reward: 'alchemist',
    sparks: 40,
    check: (ctx, save) => Math.max(Number(ctx && ctx.extra && ctx.extra.codexTotal) || 0, getCodexCount(save)) >= 35,
  },
  {
    id: 'dailyStreak3',
    name: 'Seria Dnia',
    desc: 'Utrzymaj serię 3 kolejnych dni z Biegiem Dziennym.',
    icon: 'i-flame',
    color: '#ffb347',
    sparks: 35,
    check: (ctx, save) => {
      const passed = Number(ctx && ctx.extra && ctx.extra.dailyStreak) || 0;
      const computed = computeDailyStreak(save && save.daily).best;
      return Math.max(passed, computed) >= 3;
    },
  },
  {
    id: 'eventExplorer',
    name: 'Kronikarz Zdarzeń',
    desc: 'Rozstrzygnij 4 wydarzenia w jednym biegu albo 10 łącznie.',
    icon: 'i-dice',
    color: '#c79bff',
    sparks: 30,
    check: (ctx, save) => (rs(ctx).eventsResolved || 0) >= 4 || (save && save.stats && save.stats.totalEvents >= 10),
  },
]);

export function getAchievementProgress(achId, save) {
  if (!save) return null;
  const st = save.stats || {};
  switch (achId) {
    case 'deepDiver': {
      const current = Math.min(20, Math.max(1, Number(save.bestWave) || 1));
      return { current, target: 20, ratio: current / 20 };
    }
    case 'reactorWalker': {
      const current = Math.min(6, Math.max(1, Number(save.bestWave) || 1));
      return { current, target: 6, ratio: current / 6 };
    }
    case 'tinkerer': {
      const current = Math.min(20, Math.max(0, Math.floor(Number(st.tokensSpent) || 0)));
      return { current, target: 20, ratio: current / 20 };
    }
    case 'codexScholar': {
      const current = Math.min(35, getCodexCount(save));
      return { current, target: 35, ratio: current / 35 };
    }
    case 'dailyStreak3': {
      const current = Math.min(3, computeDailyStreak(save.daily).best);
      return { current, target: 3, ratio: current / 3 };
    }
    case 'eventExplorer': {
      const current = Math.min(10, Math.max(0, Math.floor(Number(st.totalEvents) || 0)));
      return { current, target: 10, ratio: current / 10 };
    }
    default:
      return null;
  }
}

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
  const victory = !!summary.victory;
  const ascension = toInt(summary.ascension, 0, 0, ASCENSION_MAX);
  const modes = sanitizeUsageMap(save.modeStats, MODE_STAT_IDS);
  const chars = sanitizeUsageMap(save.charStats, CHAR_STAT_IDS);
  const bump = (entry) => {
    entry.runs += 1;
    entry.bestScore = Math.max(entry.bestScore, score);
    entry.bestLevel = Math.max(entry.bestLevel, level);
    entry.totalScore += score;
    entry.playTime = Math.round((entry.playTime + time) * 10) / 10;
    if (time > 0 && (entry.bestTime <= 0 || time < entry.bestTime)) {
      entry.bestTime = Math.round(time * 10) / 10;
    }
    entry.bosses += bosses;
    entry.totalTokens += tokens;
    if (victory) {
      entry.wins = (entry.wins || 0) + 1;
      entry.bestAscension = Math.max(entry.bestAscension || 0, ascension);
    }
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
  const weeklyHistory = Object.entries(save.weekly || {})
    .map(([week, entry]) => ({ week, ...entry }))
    .sort((a, b) => (a.week < b.week ? 1 : -1));
  const dailyStreak = computeDailyStreak(save.daily);
  return {
    total,
    topRuns,
    avgLevel,
    avgScore,
    favoriteAugments,
    modes,
    dailyHistory,
    weeklyHistory,
    dailyStreak,
    codexTotal: getCodexCount(save),
    bestScore: save.bestScore || 0,
    bestWave: save.bestWave || 1,
  };
}
