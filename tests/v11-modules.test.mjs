// v1.1 pure modules: modes, meta, pacts, contracts, shop, hazards, abilities,
// replay, i18n, gamepad, share card and PWA helpers. No DOM required.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MODE_IDS,
  MODE_DEFS,
  SEED_MAX_LENGTH,
  normalizeSeed,
  hashString,
  mulberry32,
  seedToInt,
  makeRng,
  hash01,
  randomSeedCode,
  dateKeyUTC,
  weekKeyUTC,
  dailySeed,
  weeklySeed,
  ASCENSION_MAX,
  ASCENSION_DEFS,
  clampAscension,
  getAscensionMods,
  getAscension,
  normalizeMode,
  displaySeed,
} from '../src/modes.js';
import {
  DEFAULT_KEYS,
  KEY_ACTIONS,
  DEFAULT_SETTINGS,
  defaultSave,
  sanitizeKeyMap,
  sanitizeSettings,
  normalizeSave,
  exportSave,
  importSave,
  CHARACTERS,
  CHARACTER_IDS,
  getCharacter,
  refreshUnlockedCharacters,
  ACHIEVEMENTS,
  achievementProgress,
  evaluateAchievements,
  addHistoryEntry,
  recordClassicScore,
  computeHistoryStats,
} from '../src/meta.js';
import { CURSES, getCurse, curseAppliers, pickCurse, isPactWave } from '../src/pacts.js';
import {
  CONTRACTS,
  getContract,
  rollContract,
  instantiate,
  contractProgressLabel,
  isContractComplete,
} from '../src/contracts.js';
import { SHOP_ITEMS, SHOP_BY_ID, getShopItem, shopCost } from '../src/shop.js';
import {
  HAZARD_TYPES,
  HAZARD_START_LEVEL,
  hazardTypesForLevel,
  generateHazards,
  buildHazardField,
} from '../src/hazards.js';
import {
  ABILITY_IDS,
  ABILITY_DEFS,
  ABILITY_MAX_CHARGE,
  blankAbilityState,
  isAbilityId,
  abilityDef,
  abilityValues,
  chargeLabel,
} from '../src/abilities.js';
import {
  createRecording,
  sanitizeInput,
  normalizeReplay,
  serializeReplay,
  deserializeReplay,
  finalizeRecording,
  replaySummary,
} from '../src/replay.js';
import {
  LANGUAGES,
  STRINGS,
  UI_TEXT_SELECTORS,
  normalizeLang,
  translate,
  makeTranslator,
  listKeys,
  formatNumberLang,
} from '../src/i18n.js';
import {
  snapshotPad,
  readPadActions,
  edgePadActions,
  pickActivePad,
  vibrate,
} from '../src/gamepad.js';
import { SHARECARD_WIDTH, SHARECARD_HEIGHT, buildShareCardData, drawShareCard } from '../src/sharecard.js';
import {
  PWA_CACHE_NAME,
  PWA_ASSETS,
  MANIFEST,
  canRegisterServiceWorker,
  registerServiceWorker,
  isStandalone,
} from '../src/pwa.js';
import { createMazeForLevel } from '../src/maze.js';

// ---------------------------------------------------------------------------
// modes.js
// ---------------------------------------------------------------------------
test('modes: definitions cover the six playable modes', () => {
  assert.deepEqual([...MODE_IDS], ['roguelite', 'classic', 'daily', 'bossrush', 'precision', 'zen']);
  for (const id of MODE_IDS) {
    const def = MODE_DEFS[id];
    assert.equal(def.id, id);
    assert.ok(def.name.length >= 3);
    assert.ok(def.desc.length >= 10);
    assert.match(def.icon, /^i-[a-z]+$/);
  }
  assert.equal(normalizeMode('daily'), 'daily');
  assert.equal(normalizeMode('nope'), 'roguelite');
});

test('modes: seeds normalise, hash deterministically and drive a stable PRNG', () => {
  assert.equal(normalizeSeed(' neon-2026! '), 'NEON2026');
  assert.equal(normalizeSeed(''), null);
  assert.equal(normalizeSeed(null), null);
  assert.equal(normalizeSeed('a'.repeat(40)).length, SEED_MAX_LENGTH);
  assert.equal(hashString('NEON'), hashString('NEON'));
  assert.notEqual(hashString('NEON'), hashString('NEON2'));
  assert.equal(seedToInt('abcd'), seedToInt('ABCD'));
  const a = makeRng('NEON');
  const b = makeRng('NEON');
  for (let i = 0; i < 20; i++) {
    const v = a();
    assert.equal(v, b());
    assert.ok(v >= 0 && v < 1);
  }
  const c = mulberry32(123);
  const d = mulberry32(123);
  assert.equal(c(), d());
  const h = hash01(3, 4, 5);
  assert.ok(h >= 0 && h < 1);
  assert.equal(h, hash01(3, 4, 5));
  const code = randomSeedCode(8);
  assert.equal(code.length, 8);
  assert.match(code, /^[A-Z2-9]+$/);
  assert.equal(displaySeed(null), 'LOSOWY');
  assert.equal(displaySeed('neon'), 'NEON');
});

test('modes: daily and weekly seeds are deterministic UTC keys', () => {
  const date = new Date('2026-12-18T10:30:00Z');
  assert.equal(dateKeyUTC(date), '2026-12-18');
  assert.equal(dailySeed(date), 'D20261218');
  assert.equal(dailySeed(new Date('2026-12-18T23:59:59Z')), 'D20261218');
  assert.notEqual(dailySeed(date), dailySeed(new Date('2026-12-19T00:00:01Z')));
  assert.equal(weekKeyUTC(date), '2026-W51');
  assert.equal(weeklySeed(date), weeklySeed(new Date('2026-12-20T23:00:00Z')));
  assert.notEqual(weeklySeed(date), weeklySeed(new Date('2026-12-28T12:00:00Z')));
  assert.match(weeklySeed(date), /^W\d{6}$/);
});

test('modes: ascension 0..10 clamps and scales modifiers monotonically', () => {
  assert.equal(ASCENSION_MAX, 10);
  assert.equal(ASCENSION_DEFS.length, 11);
  assert.equal(clampAscension(-3), 0);
  assert.equal(clampAscension(99), 10);
  assert.equal(clampAscension('4'), 4);
  const m0 = getAscensionMods(0);
  assert.equal(m0.ghostSpeed, 0);
  assert.equal(m0.scoreMult, 1);
  assert.equal(m0.startLives, 0);
  const m10 = getAscensionMods(10);
  assert.ok(Math.abs(m10.ghostSpeed - 0.4) < 1e-9);
  assert.ok(Math.abs(m10.powerBonus + 1.5) < 1e-9);
  assert.equal(m10.startLives, -1);
  assert.equal(m10.bossArmor, 3);
  assert.ok(m10.scoreMult > 1);
  assert.equal(getAscensionMods(5).bossArmor, 1);
  assert.equal(getAscension(6).name, 'Szklane Życie');
  assert.equal(getAscension(99).level, 10);
});

// ---------------------------------------------------------------------------
// meta.js
// ---------------------------------------------------------------------------
test('meta: default save has every v1.1 field and normalises garbage', () => {
  const save = defaultSave();
  for (const key of [
    'settings',
    'achievements',
    'bestAscension',
    'daily',
    'history',
    'classicTop',
    'tutorialDone',
    'character',
    'unlockedCharacters',
    'lastReplay',
    'stats',
  ]) {
    assert.ok(key in save, `save.${key}`);
  }
  assert.deepEqual(save.unlockedCharacters, ['classic']);
  assert.equal(save.character, 'classic');
  assert.equal(normalizeSave(null).bestScore, 0);
  assert.equal(normalizeSave('nope').bestScore, 0);
  // Old v1.0 save without the new fields migrates safely.
  const old = normalizeSave({ bestScore: 4200, bestWave: 7, runs: 3, muted: true });
  assert.equal(old.bestScore, 4200);
  assert.equal(old.bestWave, 7);
  assert.equal(old.runs, 3);
  assert.equal(old.muted, true);
  assert.equal(old.settings.lang, 'en');
  assert.equal(old.character, 'classic');
  // Corrupt numeric fields fall back / clamp.
  const bad = normalizeSave({
    bestScore: -50,
    bestWave: 'x',
    ascension: 50,
    character: 'hacker',
    settings: { musicVol: 9, sfxVol: -4, lang: 'de', keys: { up: 'KeyW', dash: 123 } },
  });
  assert.equal(bad.bestScore, 0);
  assert.equal(bad.bestWave, 1);
  assert.equal(bad.character, 'classic');
  assert.equal(bad.settings.musicVol, 1);
  assert.equal(bad.settings.sfxVol, 0);
  assert.equal(bad.settings.lang, 'en');
  // Old saves always stored the former Polish default; only an explicit
  // language choice survives the switch to English as the default.
  assert.equal(sanitizeSettings({ lang: 'pl' }).lang, 'en');
  assert.equal(sanitizeSettings({ lang: 'pl', langExplicit: true }).lang, 'pl');
  assert.equal(DEFAULT_SETTINGS.lang, 'en');
  assert.equal(bad.settings.keys.up, 'KeyW');
  assert.equal(bad.settings.keys.dash, DEFAULT_KEYS.dash);
  assert.equal(sanitizeSettings({ highContrast: 1, bigHud: 'yes', vibration: false }).highContrast, true);
  assert.equal(sanitizeSettings({ vibration: false }).vibration, false);
  assert.equal(DEFAULT_SETTINGS.touchSwap, false, 'touch layout swap is opt-in');
  assert.equal(sanitizeSettings({}).touchSwap, false);
  assert.equal(sanitizeSettings({ touchSwap: 1 }).touchSwap, true);
  assert.equal(sanitizeSettings({ touchSwap: 'yes' }).touchSwap, true);
  assert.equal(sanitizeSettings({ touchSwap: 0 }).touchSwap, false);
  assert.equal(sanitizeKeyMap(null).frenzy, 'Space');
});

test('meta: save export/import round-trips and rejects invalid payloads', () => {
  const save = defaultSave();
  save.bestScore = 12345;
  save.settings.lang = 'en';
  save.achievements = { firstGhost: 1 };
  const text = exportSave(save);
  const parsed = JSON.parse(text);
  assert.equal(parsed.app, 'neon-chomp');
  assert.equal(parsed.save.bestScore, 12345);
  const imported = importSave(text);
  assert.equal(imported.ok, true);
  assert.equal(imported.save.bestScore, 12345);
  assert.equal(imported.save.settings.lang, 'en');
  assert.equal(imported.save.achievements.firstGhost, 1);
  assert.equal(importSave('{oops').ok, false);
  assert.equal(importSave('[]').ok, false);
  assert.equal(importSave('{"hello":1}').ok, false);
  assert.equal(importSave(JSON.stringify({ app: 'other', save: { bestScore: 5 } })).ok, false);
});

test('meta: starter characters (>= 4) apply distinct passives and unlock via achievements', () => {
  assert.ok(CHARACTER_IDS.length >= 4);
  for (const id of CHARACTER_IDS) {
    const ch = CHARACTERS[id];
    assert.equal(ch.id, id);
    assert.equal(typeof ch.apply, 'function');
    assert.ok(ch.name.length >= 3 && ch.desc.length >= 10);
  }
  assert.equal(getCharacter('missing').id, 'classic');
  assert.equal(getCharacter('engineer').id, 'engineer');
  // Save unlocks driven by achievement ids.
  const save = defaultSave();
  save.achievements = { deepDiver: 1, tinkerer: 1, bossHunter: 1 };
  const added = refreshUnlockedCharacters(save);
  assert.ok(added.includes('glutton'));
  assert.ok(added.includes('engineer'));
  assert.ok(added.includes('wraith'));
  assert.ok(save.unlockedCharacters.includes('classic'));
  const norm = normalizeSave({ unlockedCharacters: ['classic', 'engineer', 'nope'], character: 'engineer' });
  assert.deepEqual(norm.unlockedCharacters.sort(), ['classic', 'engineer']);
  assert.equal(norm.character, 'engineer');
  assert.equal(normalizeSave({ unlockedCharacters: ['classic'], character: 'wraith' }).character, 'classic');
});

test('meta: achievements (>= 12) evaluate, persist and unlock capsules', () => {
  assert.ok(ACHIEVEMENTS.length >= 12);
  const ids = new Set();
  for (const a of ACHIEVEMENTS) {
    assert.ok(!ids.has(a.id), `duplicate achievement ${a.id}`);
    ids.add(a.id);
    assert.equal(typeof a.check, 'function');
    assert.ok(a.name.length >= 3 && a.desc.length >= 8);
    assert.match(a.icon, /^i-[a-z]+$/);
  }
  const save = defaultSave();
  const ctx = {
    mode: 'roguelite',
    ascension: 2,
    extra: { cycleCleared: true, finishedDaily: false },
    game: {
      level: 21,
      score: 5000,
      upgradeCounts: { turbo: 1 },
      runStats: {
        ghosts: 4,
        bestCombo: 8,
        bossKills: 5,
        levelsCleared: 10,
        shieldBlocks: 0,
        powerFreeWaves: 1,
        evolutions: 1,
        pacts: 1,
      },
    },
  };
  const fresh = evaluateAchievements(save, ctx);
  const freshIds = fresh.map((a) => a.id);
  for (const id of [
    'firstGhost',
    'quadCombo',
    'bossSlayer',
    'bossHunter',
    'deepDiver',
    'globetrotter',
    'ironRun',
    'noPowerWave',
    'evolver',
    'pactmaker',
    'cycleMaster',
    'ascensionClear',
  ]) {
    assert.ok(freshIds.includes(id), `expected achievement ${id}`);
  }
  assert.equal(save.achievements.bossHunter, 1);
  assert.ok(save.unlockedCharacters.includes('wraith'));
  const prog = achievementProgress(save);
  assert.equal(prog.total, ACHIEVEMENTS.length);
  assert.equal(prog.unlocked, fresh.length);
  // Second pass unlocks nothing new.
  assert.equal(evaluateAchievements(save, ctx).length, 0);
  // Classic & daily achievements depend on mode-specific context.
  const save2 = defaultSave();
  const fresh2 = evaluateAchievements(save2, {
    mode: 'classic',
    game: { level: 1, score: 12000, upgradeCounts: {}, runStats: {} },
    extra: {},
  });
  assert.ok(fresh2.some((a) => a.id === 'classicAce'));
  const save3 = defaultSave();
  const fresh3 = evaluateAchievements(save3, {
    mode: 'daily',
    extra: { finishedDaily: true },
    game: { level: 2, score: 100, upgradeCounts: {}, runStats: {} },
  });
  assert.ok(fresh3.some((a) => a.id === 'dailyDevotee'));
  // tinkerer reads cumulative save stats.
  save.stats.tokensSpent = 25;
  assert.ok(evaluateAchievements(save, ctx).some((a) => a.id === 'tinkerer'));
});

test('meta: history entries cap at 25, classic top 10, stats aggregate', () => {
  const save = defaultSave();
  for (let i = 0; i < 30; i++) {
    addHistoryEntry(save, {
      date: '2026-12-18',
      mode: i % 2 === 0 ? 'roguelite' : 'classic',
      seed: `S${i}`,
      score: i * 100,
      level: (i % 9) + 1,
      time: 60 + i,
      augments: i % 3 === 0 ? ['turbo', 'shield'] : ['turbo'],
    });
  }
  assert.equal(save.history.length, 25);
  assert.equal(save.history[0].score, 2900);
  const stats = computeHistoryStats(save);
  assert.equal(stats.total, 25);
  assert.equal(stats.topRuns.length, 10);
  assert.equal(stats.topRuns[0].score, 2900);
  assert.equal(stats.favoriteAugments[0].id, 'turbo');
  assert.ok(stats.favoriteAugments[0].count >= stats.favoriteAugments[1].count);
  assert.ok(stats.avgLevel > 0 && stats.avgScore > 0);
  assert.ok(stats.modes.roguelite > 0 && stats.modes.classic > 0);

  for (const score of [500, 9000, 3000, 100, 7000, 2500, 11000, 4000, 800, 6000, 12000, 50]) {
    recordClassicScore(save, { score, level: 3, date: '2026-12-18' });
  }
  assert.equal(save.classicTop.length, 10);
  assert.equal(save.classicTop[0].score, 12000);
  assert.deepEqual(
    save.classicTop.map((e) => e.score),
    [...save.classicTop.map((e) => e.score)].sort((a, b) => b - a),
  );
  assert.equal(recordClassicScore(save, { score: 0, level: 1 }).rank, -1);
});

// ---------------------------------------------------------------------------
// pacts.js
// ---------------------------------------------------------------------------
test('pacts: curses are unique, stack via appliers, and pacts only appear on boss waves', () => {
  assert.ok(CURSES.length >= 4);
  const ids = new Set(CURSES.map((c) => c.id));
  assert.equal(ids.size, CURSES.length);
  for (const curse of CURSES) {
    assert.equal(typeof curse.apply, 'function');
    assert.ok(curse.name.length >= 3 && curse.desc.length >= 8);
  }
  assert.equal(getCurse('fragile').id, 'fragile');
  assert.equal(getCurse('nope'), null);
  assert.equal(curseAppliers(['fragile', 'unknown']).length, 1);
  // fragile lowers the life cap, not the current lives.
  const stats = { maxLivesBonus: 0 };
  getCurse('fragile').apply(stats);
  assert.equal(stats.maxLivesBonus, -1);
  // pickCurse avoids owned curses.
  const first = pickCurse([], 3);
  const second = pickCurse([first.id], 3);
  assert.notEqual(second.id, first.id);
  assert.equal(pickCurse(CURSES.map((c) => c.id), 1), null);
  assert.equal(isPactWave(4), true);
  assert.equal(isPactWave(8), true);
  assert.equal(isPactWave(3), false);
  assert.equal(isPactWave(1), false);
});

// ---------------------------------------------------------------------------
// contracts.js
// ---------------------------------------------------------------------------
test('contracts: deterministic wave objectives with boss override and rewards', () => {
  assert.ok(CONTRACTS.length >= 6);
  assert.equal(rollContract(1), null);
  const boss = rollContract(4, { boss: true });
  assert.equal(boss.id, 'bossBane');
  assert.equal(boss.level, 4);
  assert.ok(boss.rewardTokens > 0 && boss.rewardPoints > 0);
  // Seeded by wave: stable across calls.
  const a = rollContract(7, { prevId: null });
  const b = rollContract(7, { prevId: null });
  assert.equal(a.id, b.id);
  // Never repeats the previous contract back-to-back.
  for (let lv = 2; lv <= 60; lv++) {
    const first = rollContract(lv, { prevId: null });
    const second = rollContract(lv, { prevId: first.id });
    assert.notEqual(second.id, first.id, `wave ${lv} repeated ${first.id}`);
  }
  // noShieldBreak only appears when a shield is possible.
  let shieldOnly = false;
  for (let lv = 2; lv <= 80; lv++) {
    const without = rollContract(lv, { hasShield: false });
    assert.notEqual(without.id, 'noShieldBreak');
    const withShield = rollContract(lv, { hasShield: true });
    if (withShield.id === 'noShieldBreak') shieldOnly = true;
  }
  assert.ok(shieldOnly, 'noShieldBreak should be reachable with a shield');
  const timed = instantiate(getContract('timed'), 5, 100);
  assert.equal(timed.timeLimit, 52);
  assert.equal(timed.status, 'active');
  assert.equal(instantiate(getContract('timed'), 5, 20).timeLimit, 25);
  assert.match(contractProgressLabel(timed), /52 s/);
  timed.elapsed = 10;
  assert.match(contractProgressLabel(timed), /42 s/);
  const chain = instantiate(getContract('ghostChain'), 3, 60);
  assert.equal(isContractComplete(chain), false);
  chain.progress = chain.target;
  chain.status = 'done';
  assert.equal(isContractComplete(chain), true);
  assert.equal(contractProgressLabel(chain), 'WYKONANY');
  assert.equal(contractProgressLabel(chain, 'en'), 'COMPLETED');
});

// ---------------------------------------------------------------------------
// shop.js
// ---------------------------------------------------------------------------
test('shop: five items with discounts clamped and minimum price of one', () => {
  const ids = SHOP_ITEMS.map((i) => i.id);
  for (const id of ['reroll', 'discard', 'life', 'stack', 'crystal']) assert.ok(ids.includes(id), id);
  for (const item of SHOP_ITEMS) {
    assert.ok(item.cost >= 1);
    assert.match(item.icon, /^i-[a-z]+$/);
    assert.equal(getShopItem(item.id), item);
    assert.equal(SHOP_BY_ID[item.id], item);
  }
  const base = SHOP_BY_ID.life.cost;
  assert.equal(shopCost('life', 0), base);
  assert.equal(shopCost('life', 0.25), Math.max(1, Math.floor(base * 0.75)));
  assert.equal(shopCost('reroll', 0.25), 1, 'cost 2 with 25% off floors to 1');
  assert.equal(shopCost('discard', 0.25), 1, 'cost 1 with 25% off stays at the 1-token floor');
  assert.ok(shopCost('life', 0.6) >= 1);
  assert.ok(shopCost('life', 5) >= 1);
  assert.equal(shopCost('nope'), 0);
});

// ---------------------------------------------------------------------------
// hazards.js
// ---------------------------------------------------------------------------
test('hazards: rotation starts on wave 5 and overlaps two types from wave 9', () => {
  assert.equal(HAZARD_START_LEVEL, 5);
  for (let lv = 1; lv <= 4; lv++) assert.deepEqual(hazardTypesForLevel(lv), []);
  assert.deepEqual(hazardTypesForLevel(5), ['belt']);
  assert.deepEqual(hazardTypesForLevel(6), ['ice']);
  assert.deepEqual(hazardTypesForLevel(7), ['portal']);
  assert.deepEqual(hazardTypesForLevel(8), ['door']);
  assert.deepEqual(hazardTypesForLevel(9), ['laser', 'belt']);
  assert.deepEqual(hazardTypesForLevel(10), ['belt', 'ice']);
  assert.deepEqual(hazardTypesForLevel(12), ['portal', 'door']);
  for (const [id, def] of Object.entries(HAZARD_TYPES)) {
    assert.equal(def.id, id);
    assert.ok(def.desc.length >= 8);
  }
});

test('hazards: generation is deterministic, respects reserved cells, and builds lookup maps', () => {
  const maze = createMazeForLevel(9 > 8 ? 9 : 8); // 34x37 maze (rings 1)
  for (const lv of [5, 6, 7, 8, 9, 10, 11, 12]) {
    const h1 = generateHazards(maze, lv);
    const h2 = generateHazards(maze, lv);
    assert.deepEqual(h1, h2, `wave ${lv} generation must be deterministic`);
    assert.deepEqual(h1.types, hazardTypesForLevel(lv));
    const walk = (c, r) => {
      const ch = maze.rows[r]?.[((c % maze.cols) + maze.cols) % maze.cols];
      return ch !== '#' && ch !== '-' && ch !== ' ';
    };
    const near = (c, r, x, y, d) => Math.abs(c - x) + Math.abs(r - y) >= d;
    const px = Math.floor(maze.pacStart.x);
    const py = Math.round(maze.pacStart.y);
    for (const belt of h1.belts) {
      assert.ok(belt.cells.length >= 1);
      for (const cell of belt.cells) {
        assert.ok(walk(cell.c, cell.r));
        assert.ok(near(cell.c, cell.r, px, py, 5));
      }
    }
    for (const ice of h1.ices) for (const cell of ice.cells) assert.ok(walk(cell.c, cell.r));
    for (const portal of h1.portals) {
      assert.ok(walk(portal.a.c, portal.a.r) && walk(portal.b.c, portal.b.r));
      assert.ok(Math.abs(portal.a.c - portal.b.c) + Math.abs(portal.a.r - portal.b.r) >= 8);
    }
    for (const door of h1.doors) {
      assert.ok(walk(door.c, door.r));
      assert.ok(door.dir && (door.dir.x !== 0 || door.dir.y !== 0));
    }
    for (const laser of h1.lasers) {
      assert.ok(laser.cells.length >= 1);
      for (const cell of laser.cells) assert.ok(walk(cell.c, cell.r));
      assert.equal(typeof laser.phase, 'number');
    }
    const field = buildHazardField(h1);
    for (const belt of h1.belts) {
      for (const cell of belt.cells) assert.equal(field.belt.get(`${cell.c},${cell.r}`), belt.dir);
    }
    for (const portal of h1.portals) {
      assert.equal(field.portal.get(`${portal.a.c},${portal.a.r}`), portal.b);
      assert.equal(field.portal.get(`${portal.b.c},${portal.b.r}`), portal.a);
    }
    for (const door of h1.doors) assert.equal(field.door.get(`${door.c},${door.r}`), door.dir);
  }
  assert.ok(generateHazards(maze, 5).belts.length >= 1);
  assert.ok(generateHazards(maze, 6).ices.length >= 1);
  assert.ok(generateHazards(maze, 7).portals.length >= 1);
  assert.ok(generateHazards(maze, 8).doors.length >= 1);
  assert.ok(generateHazards(maze, 9).lasers.length >= 1);
  assert.deepEqual(generateHazards(maze, 2).types, []);
  const empty = buildHazardField(generateHazards(maze, 2));
  assert.equal(empty.belt.size, 0);
});

// ---------------------------------------------------------------------------
// abilities.js
// ---------------------------------------------------------------------------
test('abilities: definitions, charge state and augment-scaled values', () => {
  assert.equal(ABILITY_IDS.length, 14);
  for (const req of ['dash', 'bomb', 'freeze']) assert.ok(ABILITY_IDS.includes(req));
  const blank = blankAbilityState();
  for (const id of ['dash', 'bomb', 'freeze']) {
    assert.ok(blank[id] > 0 && blank[id] <= ABILITY_MAX_CHARGE);
  }
  for (const id of ABILITY_IDS) {
    const def = abilityDef(id);
    assert.equal(def.id, id);
    assert.ok(def.desc.length >= 10);
    assert.ok(def.chargeRate > 0);
    assert.ok(abilityValues(id, {}));
  }
  assert.equal(isAbilityId('dash'), true);
  assert.equal(isAbilityId('nope'), false);
  assert.equal(abilityDef('nope'), null);
  assert.equal(abilityValues('nope', {}), null);
  assert.equal(chargeLabel(42.9), '42%');
  assert.equal(chargeLabel(999), '100%');
  const dash = abilityValues('dash', { abilityPower: 2, dashDurationBonus: 0.1, dashSpeedBonus: 0.2 });
  assert.ok(dash.duration > ABILITY_DEFS.dash.duration);
  assert.ok(dash.speedMult > 1.6);
  const bomb = abilityValues('bomb', { abilityPower: 4, bombRadiusBonus: 1, bombArmorBonus: 2 });
  assert.ok(bomb.radius > ABILITY_DEFS.bomb.radius);
  assert.equal(bomb.armorDamage, 3);
  const freeze = abilityValues('freeze', { abilityPower: 4, freezeDurationBonus: 1 });
  assert.ok(freeze.duration > ABILITY_DEFS.freeze.duration);
  assert.ok(freeze.slow < ABILITY_DEFS.freeze.slow && freeze.slow >= 0.18);
});

// ---------------------------------------------------------------------------
// replay.js
// ---------------------------------------------------------------------------
test('replay: recordings sanitise inputs, round-trip JSON and summarise', () => {
  const rec = createRecording({ seed: 'NEON', mode: 'daily', ascension: 4, character: 'engineer' });
  assert.equal(rec.seed, 'NEON');
  assert.equal(rec.mode, 'daily');
  assert.equal(rec.ascension, 4);
  assert.equal(rec.character, 'engineer');
  assert.deepEqual(rec.inputs, []);
  assert.equal(sanitizeInput({ t: 1, type: 'dir', dir: 'up' }).dir, 'up');
  assert.equal(sanitizeInput({ t: 1, type: 'dir', dir: 'diagonal' }), null);
  assert.equal(sanitizeInput({ t: 1, type: 'warp' }), null);
  assert.equal(sanitizeInput({ t: 2, type: 'ability', ability: 'dash' }).ability, 'dash');
  assert.equal(sanitizeInput({ t: 2, type: 'ability', ability: 'nuke' }), null);
  assert.equal(sanitizeInput({ t: 3, type: 'draftMod', mod: 'doublePick' }).mod, 'doublePick');
  assert.equal(sanitizeInput({ t: 3, type: 'draftMod', mod: 'hack' }), null);
  assert.equal(sanitizeInput({ t: 4, type: 'shop', item: 'reroll' }).item, 'reroll');
  // Recording built by hand: out-of-order timestamps get sorted, junk dropped.
  const raw = {
    version: 1,
    seed: 'NEON',
    mode: 'roguelite',
    ascension: 0,
    character: 'classic',
    inputs: [
      { t: 5, type: 'upgrade', index: 1, id: 'turbo' },
      { t: 1, type: 'dir', dir: 'left' },
      { t: 2, type: 'bogus' },
      { t: 3, type: 'ability', ability: 'freeze' },
    ],
  };
  const norm = normalizeReplay(raw);
  assert.equal(norm.inputs.length, 3);
  assert.deepEqual(norm.inputs.map((i) => i.t), [1, 3, 5]);
  assert.equal(normalizeReplay('{not json'), null);
  assert.equal(normalizeReplay({ version: 99, inputs: [] }), null);
  finalizeRecording(rec, { score: 4321, level: 7, duration: 125.4, finished: true });
  rec.inputs = norm.inputs;
  const text = serializeReplay(rec);
  const back = deserializeReplay(text);
  assert.equal(back.score, 4321);
  assert.equal(back.level, 7);
  assert.equal(back.duration, 125.4);
  assert.equal(back.finished, true);
  assert.equal(back.inputs.length, 3);
  const summary = replaySummary(back);
  assert.match(summary, /DAILY/);
  assert.match(summary, /NEON/);
  assert.match(summary, /2:05/);
});

// ---------------------------------------------------------------------------
// i18n.js
// ---------------------------------------------------------------------------
test('i18n: PL and EN tables share every key and selectors point at real strings', () => {
  assert.deepEqual([...LANGUAGES], ['pl', 'en']);
  const plKeys = Object.keys(STRINGS.pl).sort();
  const enKeys = Object.keys(STRINGS.en).sort();
  assert.deepEqual(plKeys, enKeys);
  assert.ok(plKeys.length >= 25);
  for (const key of listKeys()) {
    assert.ok(STRINGS.pl[key].length > 0, `pl ${key}`);
    assert.ok(STRINGS.en[key].length > 0, `en ${key}`);
  }
  for (const key of Object.values(UI_TEXT_SELECTORS)) assert.ok(key in STRINGS.pl, `selector key ${key}`);
  assert.equal(normalizeLang('en'), 'en');
  assert.equal(normalizeLang('pl'), 'pl');
  assert.equal(normalizeLang('fr'), 'en');
  assert.equal(translate('en', 'menu.start'), 'START GAME');
  assert.equal(translate('pl', 'menu.start'), 'ROZPOCZNIJ GRĘ');
  assert.equal(translate('xx', 'menu.start'), 'START GAME');
  assert.equal(translate('en', 'missing.key', 'fallback'), 'fallback');
  const t = makeTranslator('en');
  assert.equal(t('pause.resume'), 'RESUME');
  assert.equal(formatNumberLang(12345, 'en'), '12,345');
});

// ---------------------------------------------------------------------------
// gamepad.js
// ---------------------------------------------------------------------------
test('gamepad: snapshot, actions, edge detection, active pad and vibration', () => {
  const pad = {
    index: 0,
    id: 'Mock Pad',
    connected: true,
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    axes: [0, 0],
  };
  let snap = snapshotPad(pad);
  assert.equal(snap.id, 'Mock Pad');
  assert.deepEqual(readPadActions(snap), []);
  assert.equal(snapshotPad(null), null);
  assert.deepEqual(readPadActions(null), []);
  pad.buttons[0].pressed = true; // A → frenzy
  pad.buttons[1].pressed = true; // B → dash
  pad.buttons[2].pressed = true; // X → bomb
  pad.buttons[3].pressed = true; // Y → freeze
  pad.buttons[9].pressed = true; // Start → pause
  pad.buttons[8].pressed = true; // Select → help
  pad.axes = [-0.9, 0.1]; // left
  snap = snapshotPad(pad);
  const actions = readPadActions(snap);
  assert.ok(actions.some((a) => a.type === 'dir' && a.dir === 'left'));
  assert.ok(actions.some((a) => a.type === 'frenzy'));
  assert.ok(actions.some((a) => a.type === 'ability' && a.ability === 'dash'));
  assert.ok(actions.some((a) => a.type === 'ability' && a.ability === 'bomb'));
  assert.ok(actions.some((a) => a.type === 'ability' && a.ability === 'freeze'));
  assert.ok(actions.some((a) => a.type === 'pause'));
  assert.ok(actions.some((a) => a.type === 'help'));
  // Deadzone ignores small stick drift.
  pad.axes = [0.2, -0.3];
  assert.deepEqual(readPadActions(snapshotPad(pad)).filter((a) => a.type === 'dir'), []);
  // Edge detection: held buttons do not retrigger, directions repeat after repeatMs.
  const state = {};
  const fresh = edgePadActions(snap, state, 1000);
  assert.ok(fresh.length > 0);
  assert.equal(edgePadActions(snap, state, 1050).filter((a) => a.type !== 'dir').length, 0);
  const repeat = edgePadActions(snap, state, 1000 + 200);
  assert.ok(repeat.some((a) => a.type === 'dir'));
  assert.equal(pickActivePad([null, { connected: false }, { id: 'p2', connected: true }]).id, 'p2');
  assert.equal(pickActivePad([]), null);
  // Vibration: respects option and missing API.
  let buzzed = null;
  const nav = { vibrate: (p) => { buzzed = p; return true; } };
  assert.equal(vibrate(25, true, nav), true);
  assert.equal(buzzed, 25);
  assert.equal(vibrate(25, false, nav), false);
  assert.equal(vibrate(25, true, {}), false);
  assert.equal(vibrate(25, true, null), typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' ? vibrate(25, true) : false);
});

// ---------------------------------------------------------------------------
// sharecard.js
// ---------------------------------------------------------------------------
test('sharecard: payload captures the run and drawing runs on any 2D context', () => {
  assert.ok(SHARECARD_WIDTH >= 1000 && SHARECARD_HEIGHT >= 1200);
  const data = buildShareCardData({
    game: {
      score: 9876,
      level: 12,
      mode: 'roguelite',
      seed: 'NEON',
      ascension: 3,
      character: 'engineer',
      upgradeCounts: { turbo: 2, shield: 1, odScore: 1 },
      runStats: { time: 245, dots: 500, ghosts: 22, bossKills: 3, fruits: 5, bestCombo: 8 },
    },
    save: { bestScore: 12000, runs: 14 },
    date: '2026-12-18',
  });
  assert.equal(data.score, 9876);
  assert.equal(data.level, 12);
  assert.equal(data.seed, 'NEON');
  assert.equal(data.ascension, 3);
  assert.equal(data.character, 'engineer');
  assert.equal(data.bestScore, 12000);
  assert.equal(data.owned.length, 3);
  // Minimal canvas 2D mock: any method call is a no-op, properties are stored.
  const calls = [];
  const ctx = new Proxy(
    {},
    {
      get(target, prop) {
        if (prop in target) return target[prop];
        return (...args) => {
          calls.push(String(prop));
          return undefined;
        };
      },
      set(target, prop, value) {
        target[prop] = value;
        return true;
      },
    },
  );
  ctx.fillText = (text) => calls.push(`text:${text}`);
  assert.doesNotThrow(() => drawShareCard(ctx, data));
  assert.ok(calls.includes('fillRect'));
  assert.ok(calls.some((c) => c.startsWith('text:') && c.includes('NEON')));
  assert.doesNotThrow(() => drawShareCard(null, data));
});

// ---------------------------------------------------------------------------
// pwa.js
// ---------------------------------------------------------------------------
test('pwa: manifest, asset cache list and guarded service-worker registration', async () => {
  assert.match(PWA_CACHE_NAME, /^neon-chomp-v/);
  assert.ok(PWA_ASSETS.includes('./index.html'));
  assert.ok(PWA_ASSETS.includes('./src/main.js'));
  assert.ok(PWA_ASSETS.includes('./manifest.webmanifest'));
  assert.ok(PWA_ASSETS.includes('./assets/icon-192.png'));
  assert.ok(PWA_ASSETS.includes('./assets/icon-512.png'));
  assert.equal(MANIFEST.start_url, './index.html');
  assert.equal(MANIFEST.display, 'standalone');
  assert.ok(MANIFEST.icons.length >= 2);
  // Not registrable on file:// or in the single-file offline build.
  const nav = { serviceWorker: { register: async () => ({ scope: './' }) } };
  assert.equal(canRegisterServiceWorker({ protocol: 'file:', pathname: '/x/index.html' }, nav), false);
  assert.equal(canRegisterServiceWorker({ protocol: 'http:', pathname: '/neon-chomp-offline.html' }, nav), false);
  assert.equal(canRegisterServiceWorker({ protocol: 'https:', pathname: '/' }, {}), false);
  assert.equal(canRegisterServiceWorker({ protocol: 'http:', pathname: '/index.html' }, nav), true);
  assert.equal(await registerServiceWorker({ loc: { protocol: 'file:', pathname: '/index.html' }, nav }), null);
  const okReg = await registerServiceWorker({ loc: { protocol: 'http:', pathname: '/index.html' }, nav });
  assert.deepEqual(okReg, { scope: './' });
  let errored = false;
  const failing = { serviceWorker: { register: async () => { throw new Error('blocked'); } } };
  const res = await registerServiceWorker({
    loc: { protocol: 'http:', pathname: '/index.html' },
    nav: failing,
    onError: () => { errored = true; },
  });
  assert.equal(res, null);
  assert.equal(errored, true);
  assert.equal(isStandalone({ matchMedia: () => ({ matches: true }) }), true);
  assert.equal(isStandalone({ matchMedia: () => ({ matches: false }), navigator: {} }), false);
  assert.equal(isStandalone(null), false);
});
