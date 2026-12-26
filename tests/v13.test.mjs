// v1.3: progressive Ascension unlocks + victory screen, rule-based procedural
// mazes in seeded runs, the 8 new augments, reworked catalogue and v1.3
// synergies/evolutions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game } from '../src/engine.js';
import { VICTORY_LEVEL, FRENZY_CHARGE, INVULN_AFTER_SHIELD } from '../src/constants.js';
import {
  ASCENSION_MAX,
  ASCENSION_DEFS,
  highestAscensionFor,
  clampAscensionUnlocked,
  isAscensionUnlocked,
  nextAscensionUnlock,
  ascensionUnlockRequirement,
  clampAscensionToUnlocked,
} from '../src/modes.js';
import { defaultSave, normalizeSave, exportSave, importSave } from '../src/meta.js';
import { createProceduralMaze, MAZE, isGhostWalkable } from '../src/maze.js';
import { getMutatorById } from '../src/mutators.js';
import {
  UPGRADES,
  UPGRADE_LIST,
  EVOLUTION_LIST,
  SYNERGIES,
  SYNERGY_BY_ID,
  BASE_STATS,
  computeStats,
  activeSynergies,
  eligibleEvolutions,
} from '../src/upgrades.js';
import {
  CURSES,
  ELITE_CURSES,
  CURSE_BY_ID,
  getCurse,
  curseAppliers,
  pickCurse,
  pickWorseCurse,
} from '../src/pacts.js';
import { startPlaying, advanceUntil } from './helpers.mjs';

const ALLOWED_ICONS = new Set(
  'i-sound i-mute i-help i-pause i-play i-fullscreen i-close i-restart i-home i-speed i-clock i-magnet i-frenzy i-overclock i-chain i-gem i-double i-crit i-shield i-heart i-ghost i-battery i-clutch i-up-down-left-right i-trophy i-spark i-bolt i-burst i-crown i-diamond i-dice i-eye i-flame i-loop i-orbit i-rocket i-snow i-star i-sword i-wave'.split(' '),
);
const ENGINE_SOURCE = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8');
const V13_IDS = [
  'bankPulse',
  'fakeShadow',
  'tokenInterest',
  'spiritLoan',
  'lastBite',
  'crystalCascade',
  'vendingContract',
  'mirrorReward',
];
const V13_NUMERIC_STATS = [
  'shadowDurationBonus',
  'powerDotFrenzy',
  'powerPelletFrenzyExtend',
  'scoreMilestoneFrenzy',
  'crystalPulseGain',
  'crystalFrenzyExtend',
  'crystalFeverFrenzy',
  'frenzyGhostExtend',
  'frenzyKillFreeze',
  'dashFrenzyGain',
  'frenzyStartHaste',
  'critHaste',
  'critMagnet',
  'critFrenzyExtend',
  'shieldBreakInvuln',
  'ghostChainScore',
  'powerEndFrenzy',
  'fullFrenzyWaveScore',
];

function eventsOf(events, type) {
  return events.filter((e) => e.type === type);
}

function gotoLevel(game, level) {
  game.level = level;
  game.prepareLevel();
  game.state = 'playing';
  game.paused = false;
  game.drainEvents();
  return game;
}

function withUpgrades(game, counts) {
  game.upgradeCounts = { ...counts };
  game.recomputeStats();
  return game;
}

/** Start a seeded roguelite run with the given augments active on a chosen wave. */
function makeGame(seed, counts = {}, level = 1) {
  const game = new Game({ seed, mode: 'roguelite' });
  startPlaying(game);
  withUpgrades(game, counts);
  gotoLevel(game, level);
  game.contract = null;
  return game;
}

function findPellet(game, type) {
  for (let r = 0; r < game.maze.rowCount; r++) {
    for (let c = 0; c < game.maze.cols; c++) {
      const p = game.maze.pelletGrid[r]?.[c];
      if (p && !p.eaten && p.type === type) return { c, r, pellet: p };
    }
  }
  throw new Error(`no ${type} pellet found`);
}

function findCascadeCenter(game) {
  const rows = game.maze.rowCount;
  const cols = game.maze.cols;
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      const neighbors = [];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const p = game.maze.pelletGrid[r + dr]?.[c + dc];
          if (p && !p.eaten && p.type === 'dot') {
            neighbors.push({ c: c + dc, r: r + dr, pellet: p });
          }
        }
      }
      if (neighbors.length >= 2) return { c, r, neighbors };
    }
  }
  throw new Error('no dot cluster found');
}

// ---------------------------------------------------------------------------
// Ascension progression + save migration
// ---------------------------------------------------------------------------
test('v13 ascension: levels unlock one at a time after winning wave 12', () => {
  assert.equal(VICTORY_LEVEL, 12);
  assert.equal(ASCENSION_MAX, 10);
  assert.equal(ASCENSION_DEFS.length, 11);
  assert.equal(highestAscensionFor(0), 0);
  assert.equal(highestAscensionFor(4), 4);
  assert.equal(highestAscensionFor(99), 10);
  assert.equal(clampAscensionUnlocked(-3), 0);
  assert.equal(clampAscensionUnlocked(15), 10);
  assert.equal(isAscensionUnlocked(0, 0), true);
  assert.equal(isAscensionUnlocked(1, 0), false);
  assert.equal(isAscensionUnlocked(1, 1), true);
  assert.equal(isAscensionUnlocked(10, 9), false);
  assert.equal(nextAscensionUnlock(0), 1);
  assert.equal(nextAscensionUnlock(9), 10);
  assert.equal(nextAscensionUnlock(10), 10);
  assert.equal(ascensionUnlockRequirement(0), 0);
  assert.equal(ascensionUnlockRequirement(1), 0);
  assert.equal(ascensionUnlockRequirement(2), 1);
  assert.equal(ascensionUnlockRequirement(10), 9);
  assert.equal(clampAscensionToUnlocked(7, 2), 2);
  assert.equal(clampAscensionToUnlocked(1, 6), 1);
});

test('v13 meta: ascensionUnlocked has safe defaults, validation and survives export/import', () => {
  assert.equal(defaultSave().ascensionUnlocked, 0);
  assert.equal(normalizeSave(null).ascensionUnlocked, 0);
  // Old saves without the field migrate to their highest cleared ascension.
  assert.equal(normalizeSave({ bestAscension: 4 }).ascensionUnlocked, 4);
  assert.equal(normalizeSave({ bestAscension: 14 }).ascensionUnlocked, 10);
  assert.equal(normalizeSave({ ascensionUnlocked: 3 }).ascensionUnlocked, 3);
  assert.equal(normalizeSave({ ascensionUnlocked: 99 }).ascensionUnlocked, 10);
  assert.equal(normalizeSave({ ascensionUnlocked: -4 }).ascensionUnlocked, 0);
  assert.equal(normalizeSave({ ascensionUnlocked: 'x' }).ascensionUnlocked, 0);
  const save = defaultSave();
  save.ascensionUnlocked = 5;
  save.bestScore = 1234;
  const restored = importSave(exportSave(save));
  assert.equal(restored.ok, true);
  assert.equal(restored.save.ascensionUnlocked, 5);
  assert.equal(restored.save.bestScore, 1234);
});

// ---------------------------------------------------------------------------
// Victory event + endless continuation + retiring the run
// ---------------------------------------------------------------------------
test('v13 engine: clearing wave 12 emits victory once and the run can continue endlessly', () => {
  const game = new Game({ seed: 'VICTORYRUN', mode: 'roguelite', ascension: 0 });
  startPlaying(game);
  gotoLevel(game, 11);
  game.completeLevel();
  game.drainEvents();
  assert.equal(eventsOf(game.drainEvents(), 'victory').length, 0);
  assert.equal(game.victoryShown, false);

  gotoLevel(game, 12);
  const scoreBefore = game.score;
  game.completeLevel();
  const events = game.drainEvents();
  assert.equal(game.state, 'levelclear');
  const clears = eventsOf(events, 'levelClear');
  assert.equal(clears.length, 1);
  assert.equal(clears[0].cycle, 2);
  const wins = eventsOf(events, 'victory');
  assert.equal(wins.length, 1);
  assert.equal(wins[0].level, 12);
  assert.equal(wins[0].mode, 'roguelite');
  assert.equal(wins[0].ascension, 0);
  assert.equal(wins[0].mode, 'roguelite');
  assert.equal(wins[0].score, game.score);
  assert.ok(wins[0].score > scoreBefore);
  assert.ok(wins[0].stats.levelsCleared >= 1);
  assert.equal(game.victoryShown, true);

  // Endless continuation: draft, pick, wave 13, and no duplicate victory.
  const picked = game.chooseUpgrade(0);
  assert.ok(picked);
  advanceUntil(game, () => game.state === 'playing');
  gotoLevel(game, 13);
  game.completeLevel();
  const after = game.drainEvents();
  assert.equal(eventsOf(after, 'victory').length, 0);
  assert.equal(game.state, 'levelclear');
  game.chooseUpgrade(0);
  advanceUntil(game, () => game.state === 'playing');
  gotoLevel(game, 18);
  game.completeLevel();
  game.drainEvents();
  assert.equal(eventsOf(game.drainEvents(), 'victory').length, 0, 'victory still once per run');
});

test('v13 engine: victory also fires in daily runs, but not in classic or bossrush', () => {
  const classic = new Game({ mode: 'classic' });
  startPlaying(classic);
  gotoLevel(classic, 12);
  classic.completeLevel();
  classic.drainEvents();
  assert.equal(eventsOf(classic.drainEvents(), 'victory').length, 0);
  assert.equal(classic.victoryShown, false);
  assert.equal(classic.level, 13);

  const bossrush = new Game({ seed: 'BR', mode: 'bossrush' });
  startPlaying(bossrush);
  gotoLevel(bossrush, 12);
  bossrush.completeLevel();
  bossrush.drainEvents();
  assert.equal(eventsOf(bossrush.drainEvents(), 'victory').length, 0);

  const daily = new Game({ seed: 'D20260101', mode: 'daily' });
  startPlaying(daily);
  gotoLevel(daily, 12);
  daily.completeLevel();
  const wins = eventsOf(daily.drainEvents(), 'victory');
  assert.equal(wins.length, 1);
  assert.equal(wins[0].mode, 'daily');
  assert.equal(daily.ascension, 0);
});

test('v13 engine: retireRun ends a won run with a victory gameOver event', () => {
  const game = new Game({ seed: 'RETIRE', mode: 'roguelite', ascension: 3 });
  startPlaying(game);
  gotoLevel(game, 12);
  game.completeLevel();
  game.drainEvents();
  assert.equal(game.state, 'levelclear');
  assert.equal(game.retireRun('victory'), true);
  const over = eventsOf(game.drainEvents(), 'gameOver');
  assert.equal(over.length, 1);
  assert.equal(over[0].victory, true);
  assert.equal(over[0].cause, 'victory');
  assert.equal(over[0].level, 12);
  assert.equal(over[0].ascension, 3);
  assert.equal(game.state, 'gameover');
  assert.equal(game.retireRun('victory'), false, 'cannot retire twice');
});

test('v13 engine: victoryShown survives serialize/loadSnapshot', () => {
  const game = new Game({ seed: 'VSAVE', mode: 'roguelite' });
  startPlaying(game);
  gotoLevel(game, 12);
  game.completeLevel();
  game.drainEvents();
  game.chooseUpgrade(0);
  advanceUntil(game, () => game.state === 'playing');
  const snap = JSON.parse(JSON.stringify(game.serialize()));
  assert.equal(snap.victoryShown, true);
  const restored = new Game({ mode: 'classic' });
  assert.equal(restored.loadSnapshot(snap), true);
  assert.equal(restored.victoryShown, true);
  gotoLevel(restored, 13);
  restored.completeLevel();
  restored.drainEvents();
  assert.equal(eventsOf(restored.drainEvents(), 'victory').length, 0);
});

// ---------------------------------------------------------------------------
// Seeded procedural boards in engine runs
// ---------------------------------------------------------------------------
test('v13 engine: seeded roguelite/daily runs use procedural boards and restore them from snapshots', () => {
  const game = new Game({ seed: 'PROC-1', mode: 'roguelite' });
  startPlaying(game);
  assert.equal(game.seed, 'PROC1');
  assert.deepEqual(game.maze.rows, createProceduralMaze(1, game.seed, { starter: true }).rows);
  assert.notDeepEqual(game.maze.rows, MAZE);

  const snap = JSON.parse(JSON.stringify(game.serialize()));
  const restored = new Game({ mode: 'classic' });
  assert.equal(restored.loadSnapshot(snap), true);
  assert.deepEqual(restored.maze.rows, game.maze.rows);

  // Next wave gets a fresh deterministic board for the same seed + wave.
  game.completeLevel();
  game.chooseUpgrade(0);
  advanceUntil(game, () => game.state === 'playing');
  assert.equal(game.level, 2);
  assert.deepEqual(game.maze.rows, createProceduralMaze(2, game.seed).rows);

  // Classic and bossrush keep the legacy static layout (unseeded).
  const classic = new Game({ mode: 'classic' });
  startPlaying(classic);
  assert.deepEqual(classic.maze.rows, MAZE);
  const bossrush = new Game({ seed: 'SEEDONLY', mode: 'bossrush' });
  startPlaying(bossrush);
  assert.equal(bossrush.maze.rows.length, 31);
  assert.deepEqual(bossrush.maze.rows, MAZE);

  const daily = new Game({ mode: 'daily' });
  startPlaying(daily);
  assert.deepEqual(daily.maze.rows, createProceduralMaze(1, daily.seed).rows);
});

// ---------------------------------------------------------------------------
// v1.3 catalogue: augments, synergies, evolutions and reworked flat cards
// ---------------------------------------------------------------------------
const V13_SYNERGY_COUNTS = {
  overflowEngine: { bankPulse: 1, overclock: 1 },
  phantomTrap: { fakeShadow: 1, blast: 1 },
  compoundInterest: { tokenInterest: 1, mirrorReward: 1 },
  debtCollector: { spiritLoan: 1, vendingContract: 1 },
  finalFeast: { lastBite: 1, streak: 1 },
  crystalNova: { crystalCascade: 1, crystalCore: 1 },
  mirrorEcho: { mirrorReward: 1, crystalDouble: 1 },
  webOfShadows: { fakeShadow: 1, ghostSlow: 1 },
  powerCascade: { crystalCascade: 1, powerLong: 1 },
  savingsShield: { bankPulse: 1, shield: 1 },
  bloodContract: { lastBite: 1, berserk: 1 },
  tokenStorm: { tokenInterest: 1, ghostTax: 1 },
};
const V13_TRIO_COUNTS = {
  perfectVault: { bankPulse: 1, crystalCascade: 1, crystalGreed: 1 },
  shadowLegion: { fakeShadow: 1, dashMagnet: 1, heavyPresence: 1 },
  goldenEconomy: { tokenInterest: 1, vendingContract: 1, goldenTouch: 1 },
  undyingGreed: { lastBite: 1, spiritLoan: 1, crystalFever: 1 },
  mirrorEmpire: { mirrorReward: 1, highScore: 1, comboStepPlus: 1 },
  singularity: { magnet: 1, crystalMagnet: 1, prismDash: 1 },
};
const V13_SYNERGY_DELTAS = [
  ['overflowEngine', 'frenzyRateMult', 0.15],
  ['overflowEngine', 'magnetRadius', 0.5],
  ['phantomTrap', 'frenzyBlast', 1.0],
  ['phantomTrap', 'shadowDurationBonus', 0.8],
  ['compoundInterest', 'scoreMult', 0.08],
  ['compoundInterest', 'levelBonusMult', 0.15],
  ['debtCollector', 'shopFrenzy', 15],
  ['debtCollector', 'shopDiscount', 0.12],
  ['finalFeast', 'streakBonus', 60],
  ['finalFeast', 'levelBonusMult', 0.2],
  ['crystalNova', 'fruitEffectMult', 0.15],
  ['crystalNova', 'crystalFrenzyBonus', 8],
  ['mirrorEcho', 'fruitValueMult', 0.1],
  ['mirrorEcho', 'crystalDoubleChance', 0.1],
  ['webOfShadows', 'ghostSlow', 0.04],
  ['webOfShadows', 'shadowDurationBonus', 0.6],
  ['powerCascade', 'powerBonus', 0.7],
  ['powerCascade', 'powerPelletValueMult', 0.25],
  ['savingsShield', 'startShieldBonus', 1],
  ['savingsShield', 'invulnBonus', 0.4],
  ['bloodContract', 'riskScoreMult', 0.08],
  ['bloodContract', 'lastStandSpeed', 0.08],
  ['tokenStorm', 'ghostValueMult', 0.2],
  ['tokenStorm', 'ghostTokens', 1],
];
const V13_EVOS = {
  evoOverflowSingularity: 'overflowEngine',
  evoShadowSovereign: 'phantomTrap',
  evoGoldenLedger: 'compoundInterest',
  evoDebtThrone: 'debtCollector',
  evoLastSupper: 'finalFeast',
  evoPrismNova: 'crystalNova',
  evoMirrorMonarch: 'mirrorEcho',
  evoUmbralWeb: 'webOfShadows',
  evoCascadeCore: 'powerCascade',
  evoAegisVault: 'savingsShield',
  evoBloodCrown: 'bloodContract',
  evoTempest: 'tokenStorm',
};
const REWORKED_DELTAS = {
  goldenTouch: { goldenDotChance: 0.05 },
  midas: { goldenDotChance: 0.04, goldenDotValue: 3, goldenDotFrenzy: 1.5 },
  critPower: { critValueBonus: 60, critHaste: 0.8 },
  dotFever: { dotFrenzyMult: 0.3, powerDotFrenzy: 0.8 },
  powerFever: { powerFrenzyMult: 0.5, powerPelletFrenzyExtend: 0.5 },
  dotValue: { dotValueMult: 0.15, powerDotFrenzy: 0.6 },
  powerValue: { powerPelletValueMult: 0.5, powerPelletFrenzyExtend: 0.4 },
  scoreCore: { scoreMult: 0.06, scoreMilestoneFrenzy: 4 },
  levelBonus: { levelBonusMult: 0.2, powerEndFrenzy: 10 },
  luckyDot: { critChance: 0.03, goldenDotChance: 0.03, goldenDotFrenzy: 1.5 },
  critFrenzy: { critChance: 0.04, critFrenzy: 2.5 },
  streak: { streakEvery: 25, streakBonus: 40 },
  comboDots: { dotComboBonus: 12 },
  magnetFever: { magnetFrenzyMult: 0.5 },
  crystalCharge: { crystalFrenzyBonus: 12, crystalPulseGain: 4 },
  crystalHalo: { crystalInvuln: 0.8, crystalFrenzyExtend: 0.5 },
  crystalFever: { crystalFeverBonus: 0.25, crystalFeverFrenzy: 12 },
  crystalStorm: { fruitEffectMult: 0.12, crystalFrenzyBonus: 6, crystalPulseGain: 2 },
  frenzyFeast: { frenzyRateMult: 0.12, ghostFrenzyBonus: 2.5, frenzyGhostExtend: 0.25 },
  critFrenzyCore: { frenzyDuration: 0.4, critChance: 0.05, critFrenzyExtend: 0.25 },
  magnetCrit: { critValueBonus: 30, magnetFrenzyMult: 0.3, critMagnet: 1.5 },
  powerLong: { powerBonus: 1, powerPelletValueMult: 0.25, powerEndFrenzy: 6 },
  speedDot: { speedMult: 0.03, dotValueMult: 0.06, critHaste: 0.6 },
  prismDash: { speedMult: 0.04, crystalDurationBonus: 1, dashFrenzyGain: 6 },
  highScore: { scoreMult: 0.04, levelBonusMult: 0.08, ghostChainScore: 20 },
  deepFrenzy: { frenzyDurationMult: 0.12, frenzyGhostExtend: 0.25 },
  momentum: { speedMult: 0.03, frenzySpeedBonus: 0.03, frenzyStartHaste: 0.5 },
  quickCharge: { frenzyRateMult: 0.15, startCharge: 0.08, frenzyStartHaste: 0.4 },
  nitro: { frenzySpeedBonus: 0.05, frenzyStartHaste: 0.8 },
  freezingFrenzy: { frenzyGhostSlow: 0.04, frenzyKillFreeze: 0.6 },
  berserk: { speedMult: 0.04, riskGhostSpeed: 0.05, riskScoreMult: 0.12, lastStandSpeed: 0.08 },
  thickSkin: { invulnBonus: 0.35, startInvuln: 0.35, shieldBreakInvuln: 0.3 },
  frenzyScore: { frenzyScoreMult: 0.25, fullFrenzyWaveScore: 150 },
};

function isClose(actual, expected, eps = 1e-9) {
  return Math.abs(actual - expected) <= eps;
}

/** Isolate the stat delta contributed by a synergy (cards applied additively). */
function synergyDelta(counts, field) {
  const base = computeStats({})[field];
  const parts = Object.entries(counts).map(([id, n]) => computeStats({ [id]: n })[field]);
  const additive = parts.reduce((sum, v) => sum + v, 0) - (parts.length - 1) * base;
  return computeStats(counts)[field] - additive;
}

test('v13 catalogue: 8 v13 augments, 78 synergies and 12 v13 evolutions are wired', () => {
  assert.equal(UPGRADE_LIST.length, 140);
  assert.equal(EVOLUTION_LIST.length, 29);
  assert.equal(SYNERGIES.length, 78);
  assert.equal(SYNERGIES.filter((s) => s.trio).length, 12);
  assert.equal(SYNERGIES.filter((s) => !s.trio).length, 66);

  const baseStats = computeStats({});
  for (const id of V13_IDS) {
    const card = UPGRADES[id];
    assert.ok(card, `missing v13 augment ${id}`);
    assert.equal(UPGRADE_LIST.filter((u) => u.id === id).length, 1, `duplicate ${id}`);
    assert.ok(ALLOWED_ICONS.has(card.icon), `${id} uses unapproved icon ${card.icon}`);
    assert.equal(card.maxStacks, 1, `${id} should be unique`);
    assert.ok(card.name && card.desc && card.flavor, `${id} text`);
    const stats = computeStats({ [id]: 1 });
    assert.ok(stats[id] === true, `${id} should set stats.${id}`);
  }
  for (const key of V13_NUMERIC_STATS) {
    assert.equal(typeof BASE_STATS[key], 'number', `BASE_STATS.${key}`);
    assert.equal(typeof baseStats[key], 'number', `stats.${key}`);
  }
  // Boolean flags are part of BASE_STATS with safe defaults.
  for (const key of ['bankPulse', 'fakeShadow', 'tokenInterest', 'spiritLoan', 'lastBite', 'crystalCascade', 'vendingContract', 'mirrorReward']) {
    assert.equal(baseStats[key], false, `BASE_STATS.${key} default`);
  }

  // New pairs: activeSynergies fires and the stat bonus is additive on top of cards.
  for (const [synergyId, counts] of Object.entries(V13_SYNERGY_COUNTS)) {
    const synergy = SYNERGY_BY_ID[synergyId];
    assert.ok(synergy, `missing synergy ${synergyId}`);
    assert.equal(!!synergy.trio, false, `${synergyId} should be a pair`);
    assert.ok(synergy.name && synergy.desc);
    for (const id of synergy.requires) assert.ok(UPGRADES[id], `synergy ${synergyId} references ${id}`);
    const active = activeSynergies(counts).map((s) => s.id);
    assert.ok(active.includes(synergyId), `${synergyId} should activate`);
  }
  for (const [synergyId, field, delta] of V13_SYNERGY_DELTAS) {
    const actual = synergyDelta(V13_SYNERGY_COUNTS[synergyId], field);
    assert.ok(isClose(actual, delta), `${synergyId}.${field}: ${actual} != ${delta}`);
  }
  // New trios.
  for (const [trioId, counts] of Object.entries(V13_TRIO_COUNTS)) {
    const trio = SYNERGY_BY_ID[trioId];
    assert.ok(trio, `missing trio ${trioId}`);
    assert.equal(trio.trio, true, `${trioId} should be a trio`);
    assert.equal(trio.requires.length, 3);
    assert.ok(trio.name && trio.desc);
    for (const id of trio.requires) assert.ok(UPGRADES[id], `trio ${trioId} references ${id}`);
    const active = activeSynergies(counts).map((s) => s.id);
    assert.ok(active.includes(trioId), `${trioId} should activate`);
  }

  // New evolutions hang off the new synergies and become eligible with their pair.
  assert.equal(Object.keys(V13_EVOS).length, 12);
  for (const [evoId, synergyId] of Object.entries(V13_EVOS)) {
    const evo = EVOLUTION_LIST.find((e) => e.id === evoId);
    assert.ok(evo, `missing evolution ${evoId}`);
    assert.equal(evo.requires.synergy, synergyId);
    assert.ok(ALLOWED_ICONS.has(evo.icon), `${evoId} icon`);
    const eligible = eligibleEvolutions(V13_SYNERGY_COUNTS[synergyId]).map((e) => e.id);
    assert.ok(eligible.includes(evoId), `${evoId} should be eligible with ${synergyId}`);
  }
  assert.deepEqual(
    eligibleEvolutions({ bankPulse: 1, overclock: 1 }).map((e) => e.id),
    ['evoOverflowSingularity'],
  );
});

test('v13 catalogue: reworked flat augments carry their v1.3 stat deltas', () => {
  for (const [id, expected] of Object.entries(REWORKED_DELTAS)) {
    const card = UPGRADES[id];
    assert.ok(card, `missing reworked card ${id}`);
    const base = computeStats({});
    const stats = computeStats({ [id]: 1 });
    assert.equal(card.name && card.desc && card.flavor, card.flavor, `${id} text`);
    for (const [field, delta] of Object.entries(expected)) {
      const actual = stats[field] - base[field];
      assert.ok(isClose(actual, delta, 1e-9), `${id}.${field}: ${actual} != ${delta}`);
    }
  }
  const auto = computeStats({ autoFrenzy: 1 });
  assert.equal(computeStats({}).autoFrenzy, false);
  assert.equal(auto.autoFrenzy, true);
});

// ---------------------------------------------------------------------------
// v1.3 augment mechanics
// ---------------------------------------------------------------------------
test('v13 bankPulse: overflow becomes shields with a 25-point carry and manual-only frenzy', () => {
  const game = makeGame('BANK', { bankPulse: 1 });
  assert.equal(game.getMaxFrenzyMeter(), 100);
  assert.equal(game.shield, 0);
  game.addFrenzyMeter(125);
  assert.equal(game.frenzyMeter, 100);
  assert.equal(game.shield, 1);
  assert.equal(game.bankPulseRemainder, 0);
  game.addFrenzyMeter(24);
  assert.equal(game.shield, 1);
  assert.equal(game.bankPulseRemainder, 24);
  game.addFrenzyMeter(1);
  assert.equal(game.shield, 2);
  assert.equal(game.bankPulseRemainder, 0);
  assert.equal(game.frenzyMeter, 100);
  game.addFrenzyMeter(-50);
  assert.equal(game.frenzyMeter, 50);

  const auto = makeGame('BANK2', { bankPulse: 1, autoFrenzy: 1 });
  assert.equal(auto.shield, 0);
  auto.addFrenzy(150);
  assert.equal(auto.frenzyMeter, 100);
  assert.equal(auto.shield, 2);
  assert.equal(auto.frenzyTimer, 0, 'Bank Pulsu disables automatic Szał');
  assert.equal(auto.activateFrenzy(), true);
  assert.ok(auto.frenzyTimer > 0);
  assert.equal(auto.frenzyMeter, 0);
  assert.equal(auto.shield, 2);

  const plainAuto = makeGame('BANK3', { autoFrenzy: 1 });
  plainAuto.addFrenzy(150);
  assert.ok(plainAuto.frenzyTimer > 0, 'Samozapłon alone still auto-activates');
  assert.equal(plainAuto.frenzyMeter, 0);
});

test('v13 bankPulse: carried meter overflows into shields on top of wave-start shields', () => {
  const solo = makeGame('BANKWAVE', { bankPulse: 1 });
  solo.frenzyMeter = 150;
  solo.shield = 0;
  gotoLevel(solo, 2);
  assert.equal(solo.frenzyMeter, 100);
  assert.equal(solo.shield, 2);
  assert.equal(solo.bankPulseRemainder, 0);

  // savingsShield: 1 (shieldMax) + 1 (startShieldBonus) = 2 base shields,
  // and the 2 overflow shields must be added on top instead of overwritten.
  const syn = makeGame('BANKWAVE2', { bankPulse: 1, shield: 1 });
  assert.equal(syn.stats.shieldMax, 1);
  assert.equal(syn.stats.startShieldBonus, 1);
  assert.equal(syn.shield, 2);
  syn.frenzyMeter = 150;
  gotoLevel(syn, 2);
  assert.equal(syn.frenzyMeter, 100);
  assert.equal(syn.shield, 4);
});

test('v13 fakeShadow: every third Dash spawns a 2 s lure for the two nearest ghosts', () => {
  const game = makeGame('SHADOW', { fakeShadow: 1 }, 4);
  assert.ok(game.ghosts.some((g) => g.boss), 'boss wave has a boss ghost');
  game.nextShadowId = 1;
  game.pac.x = 4;
  game.pac.y = 1;
  for (const g of game.ghosts) {
    g.state = 'house';
    g.shadowTarget = null;
    g.x = 1;
    g.y = 1;
  }
  const m0 = game.ghosts[0];
  const m1 = game.ghosts[1];
  const m2 = game.ghosts[2];
  const m3 = game.ghosts[3];
  m0.state = 'normal';
  m0.x = 2;
  m0.y = 1;
  m1.state = 'normal';
  m1.x = 6;
  m1.y = 1;
  m2.state = 'leaving';
  m2.x = 8;
  m2.y = 1;
  m3.state = 'normal';
  m3.x = 20;
  m3.y = 1;
  const boss = game.ghosts.find((g) => g.boss);
  boss.state = 'normal';
  boss.x = 4;
  boss.y = 2;

  const useDash = () => {
    // Phase Dash cannot be re-triggered while a dash is already active.
    game.dashTimer = 0;
    game.equippedAbilities = [{ id: 'dash', level: 1, charge: 100, activeTimer: 0 }];
    game.syncAbilitiesMap();
    return game.useAbility('dash');
  };

  game.drainEvents();
  assert.equal(useDash(), true);
  assert.equal(game.fakeShadows.length, 0);
  assert.equal(game.dashUsedThisWave, true);
  game.drainEvents();
  assert.equal(useDash(), true);
  assert.equal(game.fakeShadows.length, 0);
  game.drainEvents();
  assert.equal(useDash(), true);
  const thirdEvents = game.drainEvents();
  assert.equal(game.fakeShadows.length, 1);
  const shadow = game.fakeShadows[0];
  assert.equal(shadow.id, 1);
  assert.equal(shadow.x, 4);
  assert.equal(shadow.y, 1);
  assert.equal(shadow.timer, 2);
  assert.equal(shadow.duration, 2);
  assert.deepEqual(shadow.targets, [m0.index, m1.index]);
  const usedDash = eventsOf(thirdEvents, 'abilityUsed').find((e) => e.id === 'dash');
  assert.equal(usedDash.shadow, 1);
  const created = eventsOf(thirdEvents, 'fakeShadow');
  assert.equal(created.length, 1);
  assert.equal(created[0].id, 1);
  assert.equal(created[0].timer, 2);
  assert.deepEqual(created[0].targets, [m0.index, m1.index]);
  assert.equal(m0.shadowTarget, 1);
  assert.equal(m1.shadowTarget, 1);
  assert.equal(m2.shadowTarget, null);
  assert.equal(boss.shadowTarget, null);
  assert.deepEqual(game.getFakeShadowTarget(m0), { x: 4, y: 1 });
  assert.equal(game.getFakeShadowTarget(m2), null);

  // 6th Dash spawns a second shadow with the next id.
  useDash();
  useDash();
  game.drainEvents();
  useDash();
  assert.equal(game.fakeShadows.length, 2);
  assert.equal(game.fakeShadows[1].id, 2);
  assert.equal(m0.shadowTarget, 2);
  assert.deepEqual(game.getFakeShadowTarget(m0), { x: 4, y: 1 });

  // Both expire after 2 s, unlinking every ghost.
  game.drainEvents();
  game.updateEffects(2.01);
  assert.equal(game.fakeShadows.length, 0);
  assert.equal(m0.shadowTarget, null);
  assert.equal(m1.shadowTarget, null);
  assert.equal(game.getFakeShadowTarget(m0), null);
  const ended = eventsOf(game.drainEvents(), 'fakeShadowEnd');
  assert.deepEqual(ended.map((e) => e.id).sort(), [1, 2]);

  // Phantom Trap synergy extends the lure to 2.8 s.
  const syn = makeGame('SHADOW2', { fakeShadow: 1, blast: 1 });
  syn.equippedAbilities = [{ id: 'dash', level: 1, charge: 100, activeTimer: 0 }];
  syn.syncAbilitiesMap();
  for (let i = 0; i < 3; i++) {
    syn.dashTimer = 0; // Phase Dash cannot be re-triggered while active.
    syn.equippedAbilities[0].charge = 100;
    syn.syncAbilitiesMap();
    syn.useAbility('dash');
  }
  assert.equal(syn.fakeShadows.length, 1);
  assert.equal(syn.fakeShadows[0].timer, 2.8);
});

test('v13 fakeShadow: targeted ghosts are lured toward the shadow instead of chasing Pac-Man', () => {
  const game = makeGame('LURE', { fakeShadow: 1 });
  const ghost = game.ghosts.find((g) => g.id === 'blinky') || game.ghosts[0];
  ghost.state = 'normal';
  ghost.dir = { x: 0, y: 0 };
  ghost.ai = 'chaser';
  ghost.dashing = 0;
  ghost.charging = 0;
  ghost.boss = false;
  game.ghostMode = 'chase';
  const dirs = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ];
  const rows = game.maze.rows;
  let found = null;
  for (let r = 1; r < game.maze.rowCount - 1 && !found; r++) {
    for (let c = 1; c < game.maze.cols - 1 && !found; c++) {
      const cands = dirs.filter((d) => isGhostWalkable(rows, c + d.x, r + d.y));
      if (cands.length < 3) continue;
      const shadows = [
        { x: c + 40, y: r + 30 },
        { x: c - 40, y: r - 30 },
        { x: c + 40, y: r - 30 },
        { x: c - 40, y: r + 30 },
      ];
      const pacs = [
        { x: c + 1, y: r },
        { x: c - 1, y: r },
        { x: c, y: r + 1 },
        { x: c, y: r - 1 },
      ];
      for (const spot of shadows) {
        for (const pacSpot of pacs) {
          // Require a unique closest direction so candidate order cannot matter.
          const unique = (target) => {
            const dists = cands.map((d) => (c + d.x - target.x) ** 2 + (r + d.y - target.y) ** 2);
            const min = Math.min(...dists);
            return dists.filter((v) => v === min).length === 1;
          };
          if (!unique(pacSpot) || !unique(spot)) continue;
          const chase = game.pickClosest(cands, c, r, pacSpot);
          const lure = game.pickClosest(cands, c, r, spot);
          if (chase.x !== lure.x || chase.y !== lure.y) {
            found = { c, r, spot, pacSpot, chase, lure };
            break;
          }
        }
        if (found) break;
      }
    }
  }
  assert.ok(found, 'expected a maze junction where lure and chase directions differ');

  game.pac.x = found.pacSpot.x;
  game.pac.y = found.pacSpot.y;
  ghost.x = found.c;
  ghost.y = found.r;
  ghost.shadowTarget = 9;
  game.fakeShadows = [
    { id: 9, x: found.spot.x, y: found.spot.y, timer: 2, duration: 2, targets: [ghost.index] },
  ];
  const lured = game.chooseGhostDir(ghost, found.c, found.r, false);
  assert.deepEqual({ x: lured.x, y: lured.y }, { x: found.lure.x, y: found.lure.y });
  assert.notDeepEqual(
    { x: lured.x, y: lured.y },
    { x: found.chase.x, y: found.chase.y },
  );

  ghost.shadowTarget = null;
  game.fakeShadows = [];
  const chased = game.chooseGhostDir(ghost, found.c, found.r, false);
  assert.deepEqual({ x: chased.x, y: chased.y }, { x: found.chase.x, y: found.chase.y });
});

test('v13 tokenInterest: wave-end interest, stash bonus, shop spending and double-pick cost', () => {
  const game = makeGame('INTEREST', { tokenInterest: 1 });
  game.tokens = 2;
  gotoLevel(game, 1);
  assert.equal(game.tokensAtWaveStart, 2);
  game.completeLevel();
  let clear = eventsOf(game.drainEvents(), 'levelClear').at(-1);
  assert.equal(clear.interestTokens, 1);
  assert.equal(clear.bonusTokens, 1);
  assert.equal(game.tokens, 3);
  assert.equal(game.shopSpentThisWave, 0);

  // Spending 2 tokens in the intermission forfeits the +1 no-spend interest.
  const buy = game.buyShopItem('reroll');
  assert.ok(buy && buy.cost === 2 && buy.free === false);
  assert.equal(game.shopSpentThisWave, 2);
  assert.equal(game.tokens, 1);
  assert.ok(game.chooseUpgrade(0));
  advanceUntil(game, () => game.state === 'playing');
  assert.equal(game.level, 2);
  assert.equal(game.tokensAtWaveStart, 1);
  game.completeLevel();
  clear = eventsOf(game.drainEvents(), 'levelClear').at(-1);
  assert.equal(clear.interestTokens, 0);
  assert.equal(clear.bonusTokens, 0);
  assert.equal(game.tokens, 1);
  assert.equal(game.shopSpentThisWave, 0);

  // The next wave without spending pays +1 again.
  assert.ok(game.chooseUpgrade(0));
  advanceUntil(game, () => game.state === 'playing');
  game.contract = null;
  assert.equal(game.tokensAtWaveStart, 1);
  game.completeLevel();
  clear = eventsOf(game.drainEvents(), 'levelClear').at(-1);
  assert.equal(clear.interestTokens, 1);
  assert.equal(game.tokens, 2);

  // Starting the wave with >= 6 tokens adds +2 on top of the +1.
  const stash = makeGame('INTEREST_STASH', { tokenInterest: 1 });
  stash.tokens = 6;
  gotoLevel(stash, 1);
  stash.completeLevel();
  const stashClear = eventsOf(stash.drainEvents(), 'levelClear').at(-1);
  assert.equal(stashClear.interestTokens, 3);
  assert.equal(stashClear.bonusTokens, 3);
  assert.equal(stash.tokens, 9);

  // doublePickDraft paid with tokens counts as shop spending for the wave.
  const doubleGame = makeGame('INTEREST_DOUBLE', { tokenInterest: 1 });
  doubleGame.tokens = 3;
  gotoLevel(doubleGame, 1);
  doubleGame.completeLevel();
  doubleGame.drainEvents();
  assert.equal(doubleGame.doublePickDraft(true), true);
  assert.equal(doubleGame.tokens, 1);
  assert.equal(doubleGame.shopSpentThisWave, 3);
  assert.ok(doubleGame.chooseUpgrade(0));
  assert.ok(doubleGame.chooseUpgrade(0));
  advanceUntil(doubleGame, () => doubleGame.state === 'playing');
  assert.equal(doubleGame.level, 2);
  assert.equal(doubleGame.tokensAtWaveStart, 1);
  doubleGame.completeLevel();
  const doubleClear = eventsOf(doubleGame.drainEvents(), 'levelClear').at(-1);
  assert.equal(doubleClear.interestTokens, 0);
  assert.equal(doubleGame.tokens, 1);
});

test('v13 spiritLoan: borrow 2 tokens once per run and repay 1 token across the next 3 waves', () => {
  const game = makeGame('LOAN', { spiritLoan: 1 });
  assert.equal(game.canTakeSpiritLoan(), false, 'only available in the intermission shop');
  assert.equal(game.takeSpiritLoan(), null);
  game.tokens = 2;
  game.completeLevel();
  game.drainEvents();
  assert.equal(game.canTakeSpiritLoan(), true);
  const beforeStats = game.runStats.tokens;
  const loan = game.takeSpiritLoan();
  assert.deepEqual(loan, { amount: 2, debt: 3, tokens: 4 });
  assert.equal(game.tokens, 4);
  assert.equal(game.spiritLoanUsed, true);
  assert.equal(game.spiritLoanDebt, 3);
  assert.equal(game.runStats.tokens, beforeStats + 2);
  const loanEvents = game.drainEvents();
  assert.equal(eventsOf(loanEvents, 'spiritLoan').length, 1);
  const gain = eventsOf(loanEvents, 'tokenGain').find((e) => e.source === 'loan');
  assert.ok(gain);
  assert.equal(gain.amount, 2);
  assert.equal(game.canTakeSpiritLoan(), false);
  assert.equal(game.takeSpiritLoan(), null);

  // Wave 2: 4 tokens - 1 debt = 3.
  assert.ok(game.chooseUpgrade(0));
  advanceUntil(game, () => game.state === 'playing');
  game.contract = null;
  assert.equal(game.level, 2);
  game.completeLevel();
  let events = game.drainEvents();
  let clear = eventsOf(events, 'levelClear').at(-1);
  let debt = eventsOf(events, 'tokenDebt');
  assert.equal(clear.loanPaid, 1);
  assert.equal(debt.length, 1);
  assert.deepEqual(debt[0], { type: 'tokenDebt', amount: 1, debtLeft: 2, tokens: 3 });
  assert.equal(game.tokens, 3);
  assert.equal(game.spiritLoanDebt, 2);

  // Wave 3: 3 - 1 = 2.
  assert.ok(game.chooseUpgrade(0));
  advanceUntil(game, () => game.state === 'playing');
  game.contract = null;
  assert.equal(game.level, 3);
  game.completeLevel();
  events = game.drainEvents();
  clear = eventsOf(events, 'levelClear').at(-1);
  debt = eventsOf(events, 'tokenDebt');
  assert.equal(clear.loanPaid, 1);
  assert.deepEqual(debt[0], { type: 'tokenDebt', amount: 1, debtLeft: 1, tokens: 2 });

  // Wave 4 (boss): +2 boss tokens first, then the final -1 debt.
  assert.ok(game.chooseUpgrade(0));
  advanceUntil(game, () => game.state === 'playing');
  game.contract = null;
  assert.equal(game.level, 4);
  game.completeLevel();
  events = game.drainEvents();
  clear = eventsOf(events, 'levelClear').at(-1);
  debt = eventsOf(events, 'tokenDebt');
  assert.equal(clear.tokens, 2);
  assert.equal(clear.loanPaid, 1);
  assert.equal(game.tokens, 3);
  assert.equal(game.spiritLoanDebt, 0);
  assert.deepEqual(debt[0], { type: 'tokenDebt', amount: 1, debtLeft: 0, tokens: 3 });

  // Paid off: no more debt events on the next wave.
  assert.ok(game.chooseUpgrade(0));
  advanceUntil(game, () => game.state === 'playing');
  game.completeLevel();
  events = game.drainEvents();
  assert.equal(eventsOf(events, 'tokenDebt').length, 0);
  assert.equal(eventsOf(events, 'levelClear').at(-1).loanPaid, 0);

  // An empty wallet pays 0 and still consumes one debt step.
  const broke = makeGame('LOAN2', { spiritLoan: 1 });
  broke.tokens = 0;
  broke.completeLevel();
  broke.drainEvents();
  broke.tokens = 0;
  broke.spiritLoanDebt = 1;
  broke.completeLevel();
  events = broke.drainEvents();
  debt = eventsOf(events, 'tokenDebt');
  assert.equal(debt.length, 1);
  assert.equal(debt[0].amount, 0);
  assert.equal(debt[0].debtLeft, 0);
  assert.equal(debt[0].tokens, 0);
  assert.equal(eventsOf(events, 'levelClear').at(-1).loanPaid, 0);

  // Fresh interest can be collected by the debt on the same wave end.
  const both = makeGame('LOAN3', { spiritLoan: 1, tokenInterest: 1 });
  both.tokens = 2;
  gotoLevel(both, 1);
  both.spiritLoanDebt = 1;
  both.completeLevel();
  const bothEvents = both.drainEvents();
  const bothClear = eventsOf(bothEvents, 'levelClear').at(-1);
  assert.equal(bothClear.interestTokens, 1);
  assert.equal(bothClear.loanPaid, 1);
  assert.equal(both.tokens, 2);
  assert.equal(eventsOf(bothEvents, 'tokenDebt')[0].amount, 1);
});

test('v13 lastBite: last pellet pays +150 Puls, 2 s invulnerability and a 3 s wave-end grace', () => {
  const game = makeGame('LASTBITE', { lastBite: 1 });
  game.pelletsRemaining = 0;
  game.lastBiteTriggered = false;
  game.lastBiteTimer = 0;
  game.invulnTimer = 0;
  game.frenzyMeter = 0;
  game.drainEvents();
  assert.equal(game.waveReadyToComplete(), false, 'wave must not end on the last pellet');
  assert.equal(game.lastBiteTriggered, true);
  assert.equal(game.lastBiteTimer, 3);
  assert.ok(isClose(game.invulnTimer, 2));
  assert.equal(game.frenzyMeter, 100, '150 Puls clamps to the 100 meter without frenzyCap');
  const bite = eventsOf(game.drainEvents(), 'lastBite');
  assert.equal(bite.length, 1);
  assert.equal(bite[0].timer, 3);
  assert.equal(bite[0].invuln, 2);
  assert.equal(bite[0].pulse, 150);

  assert.equal(game.waveReadyToComplete(), false, 'second call must not re-trigger');
  assert.equal(eventsOf(game.drainEvents(), 'lastBite').length, 0);
  game.updateEffects(2.9);
  assert.equal(game.waveReadyToComplete(), false, 'still inside the 3 s grace window');
  game.updateEffects(0.2);
  assert.equal(game.lastBiteTimer, 0);
  assert.equal(game.waveReadyToComplete(), true);

  game.completeLevel();
  assert.equal(game.lastBiteTriggered, false);
  assert.equal(game.lastBiteTimer, 0);

  // With frenzyCap the +150 Puls fills 150 of the 200-point meter.
  const capped = makeGame('LASTBITE2', { lastBite: 1, frenzyCap: 1 });
  assert.equal(capped.getMaxFrenzyMeter(), 200);
  capped.pelletsRemaining = 0;
  assert.equal(capped.waveReadyToComplete(), false);
  assert.equal(capped.frenzyMeter, 150);

  // Without Last Bite an empty board is immediately ready.
  const plain = makeGame('LASTBITE3', {});
  plain.pelletsRemaining = 0;
  assert.equal(plain.waveReadyToComplete(), true);
  assert.equal(plain.lastBiteTriggered, false);
});

test('v13 crystalCascade: crystals eaten during Power sweep adjacent dots for Puls only', () => {
  // Direct unit check: non-dot neighbours are never eaten and score stays untouched.
  const direct = makeGame('CASCADE', { crystalCascade: 1 });
  const spot = findCascadeCenter(direct);
  const skipped = spot.neighbors[0];
  skipped.pellet.type = 'power';
  const scoreBefore = direct.score;
  const pelletsBefore = direct.pelletsRemaining;
  const dotsBefore = direct.dotsEatenLevel;
  direct.frenzyMeter = 0;
  direct.drainEvents();
  const result = direct.applyCrystalCascade(spot.c, spot.r);
  const expectedCount = spot.neighbors.length - 1;
  assert.equal(result.count, expectedCount);
  assert.equal(result.eaten.length, expectedCount);
  assert.ok(isClose(result.pulse, FRENZY_CHARGE.dot * expectedCount));
  assert.equal(skipped.pellet.eaten, false, 'power pellets are not swept');
  for (const n of spot.neighbors.slice(1)) assert.equal(n.pellet.eaten, true);
  assert.equal(direct.pelletsRemaining, pelletsBefore - expectedCount);
  assert.equal(direct.dotsEatenLevel, dotsBefore + expectedCount);
  assert.equal(direct.score, scoreBefore, 'cascade dots give no points');
  assert.ok(isClose(direct.frenzyMeter, FRENZY_CHARGE.dot * expectedCount));
  const directEvents = eventsOf(direct.drainEvents(), 'crystalCascade');
  assert.equal(directEvents.length, 1);
  assert.equal(directEvents[0].count, expectedCount);
  assert.ok(isClose(directEvents[0].pulse, FRENZY_CHARGE.dot * expectedCount));

  // Without Power, collecting a crystal does not trigger the cascade.
  const calm = makeGame('CASCADE2', { crystalCascade: 1 });
  calm.rng = () => 0.99;
  const calmSpot = findCascadeCenter(calm);
  calm.fruit.active = true;
  calm.fruit.timer = 5;
  calm.fruit.x = calmSpot.c;
  calm.fruit.y = calmSpot.r;
  calm.powerTimer = 0;
  calm.frenzyTimer = 0;
  calm.pelletsRemaining = calm.maze.totalPellets;
  for (const n of calmSpot.neighbors) n.pellet.eaten = false;
  calm.drainEvents();
  calm.collectFruit();
  const calmCollect = eventsOf(calm.drainEvents(), 'fruitCollect')[0];
  assert.equal(calmCollect.cascade, null);
  for (const n of calmSpot.neighbors) assert.equal(n.pellet.eaten, false);

  // With Power active (non-frenzy), the same fruit sweeps the cluster.
  const hot = makeGame('CASCADE3', { crystalCascade: 1 });
  hot.rng = () => 0.99;
  const hotSpot = findCascadeCenter(hot);
  // Rebuild the board so the chosen cluster is intact with known neighbours.
  const neighborCount = hotSpot.neighbors.length;
  hot.fruit.active = true;
  hot.fruit.timer = 5;
  hot.fruit.x = hotSpot.c;
  hot.fruit.y = hotSpot.r;
  hot.frenzyTimer = 0;
  hot.powerTimer = 7;
  hot.frenzyMeter = 0;
  hot.score = 0;
  hot.nextExtraLife = 99999;
  const pelletsBeforeHot = hot.pelletsRemaining;
  hot.drainEvents();
  hot.collectFruit();
  const hotEvents = hot.drainEvents();
  const collect = eventsOf(hotEvents, 'fruitCollect')[0];
  assert.ok(collect.cascade);
  assert.equal(collect.cascade.count, neighborCount);
  assert.ok(isClose(collect.cascade.pulse, FRENZY_CHARGE.dot * neighborCount));
  assert.equal(eventsOf(hotEvents, 'crystalCascade').length, 1);
  assert.equal(hot.pelletsRemaining, pelletsBeforeHot - neighborCount);
  for (const n of hotSpot.neighbors) assert.equal(n.pellet.eaten, true);
  // Only the fruit value scores (level 1: 100); cascade dots add no score.
  assert.equal(collect.points, hot.getFruitValue());
  assert.equal(hot.score, hot.getFruitValue());
  // Fruit + surge charge (tier 1) + cascade Puls.
  assert.ok(isClose(hot.frenzyMeter, FRENZY_CHARGE.fruit + 20 + FRENZY_CHARGE.dot * neighborCount));
});

test('v13 vendingContract: free shop item once per run and a worse curse on the next pact', () => {
  const game = makeGame('VENDING', {});
  game.completeLevel();
  game.drainEvents();
  assert.equal(game.state, 'levelclear');
  game.offers = ['vendingContract'];
  const picked = game.chooseUpgrade('vendingContract');
  assert.ok(picked);
  assert.equal(game.upgradeCounts.vendingContract, 1);
  assert.equal(game.stats.vendingContract, true);
  assert.equal(game.vendingContractUsed, false);
  assert.equal(game.vendingWorsePactPending, true);
  advanceUntil(game, () => game.state === 'playing');
  assert.equal(game.level, 2);
  game.contract = null;
  assert.equal(game.tokens, 0);
  game.completeLevel();
  game.drainEvents();
  assert.equal(game.state, 'levelclear');

  assert.equal(game.canUseVendingFree(), true);
  const freeBuy = game.buyShopItem('reroll');
  assert.deepEqual(freeBuy, {
    item: 'reroll',
    cost: 0,
    listedCost: 2,
    tokens: 0,
    free: true,
    offers: freeBuy.offers,
  });
  assert.equal(freeBuy.offers.length, 3);
  assert.equal(game.vendingContractUsed, true);
  assert.equal(game.canUseVendingFree(), false);
  assert.equal(game.runStats.tokensSpent, 0);
  assert.equal(game.shopSpentThisWave, 0);
  const purchaseEvents = eventsOf(game.drainEvents(), 'shopPurchase');
  assert.equal(purchaseEvents.length, 1);
  assert.equal(purchaseEvents[0].free, true);
  assert.equal(purchaseEvents[0].cost, 0);
  assert.equal(purchaseEvents[0].listedCost, 2);

  // Without tokens the second purchase is rejected (no free item left).
  assert.equal(game.buyShopItem('reroll'), null);
  game.tokens = 5;
  const paid = game.buyShopItem('discard');
  assert.equal(paid.cost, 1);
  assert.equal(paid.listedCost, 1);
  assert.equal(paid.free, false);
  assert.equal(paid.tokens, 4);
  assert.equal(game.shopSpentThisWave, 1);
  assert.equal(game.runStats.tokensSpent, 1);
  assert.equal(game.discardPending, true);

  // Next pact rolls a worse-tier (elite) curse and clears the pending flag.
  const eliteOffer = game.rollPactOffer();
  assert.ok(eliteOffer);
  assert.ok(ELITE_CURSES.some((c) => c.id === eliteOffer.curse.id));
  assert.equal(eliteOffer.curse.elite, true);
  assert.equal(game.vendingWorsePactPending, false);
  const baseOffer = game.rollPactOffer();
  assert.ok(CURSES.some((c) => c.id === baseOffer.curse.id));

  // With all elite curses owned pickWorseCurse yields null and the pact falls back to base.
  game.curses = ELITE_CURSES.map((c) => c.id);
  game.recomputeStats();
  assert.equal(pickWorseCurse(game.curses, 9), null);
  game.vendingWorsePactPending = true;
  const fallback = game.rollPactOffer();
  assert.ok(CURSES.some((c) => c.id === fallback.curse.id));
  assert.equal(game.vendingWorsePactPending, false);

  // Taking vendingContract via a blood pact also arms the pending worse curse.
  const pactGame = makeGame('VENDING_PACT', {});
  pactGame.completeLevel();
  pactGame.drainEvents();
  pactGame.pactOffer = {
    augmentId: 'vendingContract',
    augment: UPGRADES.vendingContract,
    curse: CURSES[0],
  };
  const taken = pactGame.takePact();
  assert.ok(taken);
  assert.equal(taken.augmentId, 'vendingContract');
  assert.equal(pactGame.vendingWorsePactPending, true);
});

test('v13 pacts: three elite curses exist in the merged curse registry and apply their stats', () => {
  assert.equal(CURSES.length, 9);
  assert.equal(ELITE_CURSES.length, 3);
  assert.equal(Object.keys(CURSE_BY_ID).length, 12);
  for (const curse of ELITE_CURSES) {
    assert.equal(getCurse(curse.id), curse);
    assert.equal(curse.elite, true);
    assert.ok(ALLOWED_ICONS.has(curse.icon));
    assert.ok(curse.name && curse.desc);
    assert.equal(CURSES.some((c) => c.id === curse.id), false, 'elite curses stay out of the base pool');
  }
  for (const base of CURSES) assert.equal(getCurse(base.id), base);
  assert.equal(getCurse('nope'), null);
  assert.equal(curseAppliers(['nope']).length, 0);
  const base = computeStats({});
  const cursed = computeStats({}, curseAppliers(ELITE_CURSES.map((c) => c.id)));
  assert.ok(isClose(cursed.ghostSpeed - base.ghostSpeed, 0.15));
  assert.ok(isClose(cursed.powerBonus - base.powerBonus, -2.0));
  assert.ok(isClose(cursed.frenzyDurationMult - base.frenzyDurationMult, -0.25));
  assert.equal(pickCurse(CURSES.map((c) => c.id), 1), null);
  assert.equal(pickWorseCurse(['voraciousShadows'], 0).id, 'shatteredPower');
});

test('v13 mirrorReward: Lustrzany Labirynt scores +25% and pays +1 token for a dash-free wave', () => {
  const mirror = getMutatorById('mirror');
  assert.equal(mirror.id, 'mirror');
  assert.equal(mirror.mods.mirrorBoard, 1);

  const plain = makeGame('MIRROR0', {}, 10);
  assert.equal(plain.mutator.id, 'mirror');
  assert.equal(plain.getGlobalScoreMult(), 1);
  assert.equal(plain.addScore(100), 100);

  const other = makeGame('MIRROR_OTHER', { mirrorReward: 1 }, 1);
  assert.equal(other.mutator, null);
  assert.equal(other.getGlobalScoreMult(), 1);
  other.completeLevel();
  const otherClear = eventsOf(other.drainEvents(), 'levelClear').at(-1);
  assert.equal(otherClear.mirrorTokens, 0);

  const game = makeGame('MIRROR', { mirrorReward: 1 }, 10);
  assert.equal(game.mutator.id, 'mirror');
  assert.ok(isClose(game.getGlobalScoreMult(), 1.25));
  game.nextExtraLife = 99999;
  assert.equal(game.addScore(100), 125);
  assert.equal(game.score, 125);
  game.tokens = 0;
  game.drainEvents();
  game.completeLevel();
  let events = game.drainEvents();
  let clear = eventsOf(events, 'levelClear').at(-1);
  assert.equal(clear.mirrorTokens, 1);
  assert.equal(clear.bonusTokens, 1);
  assert.equal(clear.tokens, 0);
  assert.equal(clear.currentTokens, 1);
  assert.equal(game.tokens, 1);

  // Using Dash during the wave forfeits the mirror token.
  gotoLevel(game, 10);
  assert.equal(game.dashUsedThisWave, false);
  game.equippedAbilities = [{ id: 'dash', level: 1, charge: 100, activeTimer: 0 }];
  game.syncAbilitiesMap();
  assert.equal(game.useAbility('dash'), true);
  assert.equal(game.dashUsedThisWave, true);
  game.completeLevel();
  events = game.drainEvents();
  clear = eventsOf(events, 'levelClear').at(-1);
  assert.equal(clear.mirrorTokens, 0);
  assert.equal(clear.bonusTokens, 0);
  assert.equal(game.tokens, 1);

  // The next wave resets the dash flag.
  const dashAfter = makeGame('MIRROR_DASH', { mirrorReward: 1 }, 10);
  dashAfter.equippedAbilities = [{ id: 'dash', level: 1, charge: 100, activeTimer: 0 }];
  dashAfter.syncAbilitiesMap();
  dashAfter.useAbility('dash');
  assert.equal(dashAfter.dashUsedThisWave, true);
  dashAfter.completeLevel();
  dashAfter.drainEvents();
  assert.ok(dashAfter.chooseUpgrade(0));
  assert.equal(dashAfter.dashUsedThisWave, false);
});

// ---------------------------------------------------------------------------
// Reworked flat cards wired into the engine
// ---------------------------------------------------------------------------
test('v13 reworked dots: crit haste/magnet/extend, Power dot charge and score milestones', () => {
  const game = makeGame('DOTS', { critPower: 1, critFrenzyCore: 1, magnetCrit: 1, scoreCore: 1 });
  game.rng = () => 0;
  game.frenzyTimer = 5;
  game.powerTimer = 5;
  game.score = 0;
  game.nextExtraLife = 99999;
  const { c, r } = findPellet(game, 'dot');
  game.consumeAt(c, r);
  assert.ok(isClose(game.hasteTimer, 0.8), 'critPower applies 0.8 s haste');
  assert.equal(game.hasteBoost, 1.15);
  assert.ok(isClose(game.magnetTimer, 1.5), 'magnetCrit extends magnet');
  assert.ok(isClose(game.frenzyTimer, 5.25), 'critFrenzyCore extends active frenzy');
  assert.ok(isClose(game.powerTimer, 5.25));
  // Crit both cards add +90 crit damage on top of the base crit bonus; an
  // active Frenzy doubles points (frenzyScoreMult) and scoreCore adds +6%.
  assert.equal(game.stats.critValueBonus, 75 + 60 + 30);
  assert.equal(game.score, Math.round((10 + game.stats.critValueBonus) * game.getGlobalScoreMult()));

  // scoreCore: crossing a 1000-point threshold feeds 4 Puls.
  const milestone = makeGame('DOTS_MILESTONE', { scoreCore: 1 });
  milestone.nextExtraLife = 99999;
  const points = milestone.addScore(1000);
  assert.equal(points, 1060);
  assert.equal(milestone.score, 1060);
  assert.ok(isClose(milestone.frenzyMeter, 4));
  assert.equal(milestone.waveScore, 1060);

  // dotValue: powerDotFrenzy only fires while Power is active.
  const plain = makeGame('DOTS_POWER', { dotValue: 1 });
  plain.rng = () => 0.99;
  plain.nextExtraLife = 99999;
  const d1 = findPellet(plain, 'dot');
  plain.consumeAt(d1.c, d1.r);
  assert.ok(isClose(plain.frenzyMeter, 0.38));
  assert.equal(plain.score, Math.round(10 * plain.stats.dotValueMult));
  const powered = makeGame('DOTS_POWER2', { dotValue: 1 });
  powered.rng = () => 0.99;
  powered.powerTimer = 5;
  const d2 = findPellet(powered, 'dot');
  powered.consumeAt(d2.c, d2.r);
  assert.ok(isClose(powered.frenzyMeter, 0.38 + 0.6));

  // dotFever: faster dot charge and a bigger Power bonus.
  const fever = makeGame('DOTS_FEVER', { dotFever: 1 });
  fever.rng = () => 0.99;
  fever.powerTimer = 5;
  const d3 = findPellet(fever, 'dot');
  fever.consumeAt(d3.c, d3.r);
  assert.ok(isClose(fever.frenzyMeter, 0.38 * 1.3 + 0.8));

  // speedDot: crits grant 0.6 s haste.
  const sp = makeGame('SPEED_DOT', { speedDot: 1, critFrenzyCore: 1 });
  sp.rng = () => 0;
  const d4 = findPellet(sp, 'dot');
  sp.consumeAt(d4.c, d4.r);
  assert.ok(isClose(sp.hasteTimer, 0.6));
  assert.ok(isClose(sp.dashTimer, 0));
});

test('v13 reworked power cards: pellet value, Power Fever extension and Power-end charge', () => {
  const value = makeGame('POWER_VALUE', { powerValue: 1 });
  value.rng = () => 0.99;
  value.nextExtraLife = 99999;
  const p1 = findPellet(value, 'power');
  value.consumeAt(p1.c, p1.r);
  assert.equal(value.score, 75, '50 * 1.5');
  assert.ok(isClose(value.frenzyMeter, FRENZY_CHARGE.power));

  const fever = makeGame('POWER_FEVER', { powerFever: 1 });
  fever.rng = () => 0.99;
  fever.nextExtraLife = 99999;
  const first = findPellet(fever, 'power');
  fever.consumeAt(first.c, first.r);
  assert.ok(isClose(fever.frenzyMeter, FRENZY_CHARGE.power * 1.5));
  assert.equal(eventsOf(fever.drainEvents(), 'powerExtend').length, 0);
  const second = findPellet(fever, 'power');
  fever.powerTimer = 10;
  fever.frenzyTimer = 0;
  fever.frenzyMeter = 0;
  fever.drainEvents();
  fever.consumeAt(second.c, second.r);
  assert.ok(isClose(fever.powerTimer, 10.5));
  assert.ok(isClose(fever.frenzyMeter, FRENZY_CHARGE.power * 1.5));
  const ext = eventsOf(fever.drainEvents(), 'powerExtend');
  assert.equal(ext.length, 1);
  assert.equal(ext[0].source, 'powerFever');
  assert.equal(ext[0].seconds, 0.5);
  assert.equal(ext[0].points, 0);

  // levelBonus (10) and powerLong (6) feed Puls when Power ends naturally.
  for (const [id, expected] of [['levelBonus', 10], ['powerLong', 6]]) {
    const game = makeGame(`POWER_END_${id}`, { [id]: 1 });
    for (const g of game.ghosts) g.state = 'house';
    game.powerId = 3;
    game.powerTimer = 0.05;
    game.frenzyTimer = 0;
    game.frenzyMeter = 0;
    game.drainEvents();
    game.update(0.1);
    const events = game.drainEvents();
    assert.equal(eventsOf(events, 'powerEnd').length, 1, `${id} powerEnd`);
    assert.ok(isClose(game.frenzyMeter, expected), `${id} powerEndFrenzy ${game.frenzyMeter} != ${expected}`);
  }

  // levelBonus also scales the wave-clear bonus (650 * 1.2).
  const bonus = makeGame('LEVEL_BONUS', { levelBonus: 1 });
  gotoLevel(bonus, 1);
  bonus.completeLevel();
  const clear = eventsOf(bonus.drainEvents(), 'levelClear').at(-1);
  assert.equal(clear.bonus, 780);
  assert.equal(bonus.score, 780);
});

test('v13 reworked crystals: pulse gain, halo extension, fever charge and storm scaling', () => {
  const charge = makeGame('CRY_CHARGE', { crystalCharge: 1 });
  charge.rng = () => 0.99;
  charge.nextExtraLife = 99999;
  charge.fruit.active = true;
  charge.fruit.timer = 5;
  charge.frenzyMeter = 0;
  charge.collectFruit();
  // fruit 10 + crystalFrenzyBonus 12 + crystalPulseGain 4 + tier-1 surge 20.
  assert.ok(isClose(charge.frenzyMeter, 46));

  const halo = makeGame('CRY_HALO', { crystalHalo: 1 });
  halo.rng = () => 0.99;
  halo.frenzyTimer = 5;
  halo.powerTimer = 5;
  halo.invulnTimer = 0;
  halo.fruit.active = true;
  halo.fruit.timer = 5;
  halo.drainEvents();
  halo.collectFruit();
  const haloEvents = halo.drainEvents();
  assert.ok(isClose(halo.frenzyTimer, 5.5));
  assert.ok(isClose(halo.powerTimer, 5.5));
  assert.ok(isClose(halo.invulnTimer, 0.8));
  const haloCollect = eventsOf(haloEvents, 'fruitCollect')[0];
  assert.equal(haloCollect.frenzyExtend, 0.5);
  const haloExt = eventsOf(haloEvents, 'powerExtend');
  assert.equal(haloExt.length, 1);
  assert.equal(haloExt[0].source, 'crystalFrenzy');
  assert.equal(haloExt[0].seconds, 0.5);

  const fever = makeGame('CRY_FEVER', { crystalFever: 1 });
  fever.rng = () => 0.99;
  fever.frenzyMeter = 0;
  const summary = fever.applyCrystalEffect(2, { x: 1, y: 1 });
  assert.equal(summary.effect, 'fever');
  assert.equal(summary.gains.fever, 6);
  assert.equal(summary.gains.charge, 12);
  assert.ok(isClose(fever.feverTimer, 6));
  assert.ok(isClose(fever.frenzyMeter, 12));

  const storm = makeGame('CRY_STORM', { crystalStorm: 1 });
  storm.rng = () => 0.99;
  const stormSummary = storm.applyCrystalEffect(0, { x: 1, y: 1 });
  assert.equal(stormSummary.effect, 'surge');
  assert.ok(isClose(stormSummary.gains.charge, 20 * 1.12));
  assert.ok(isClose(stormSummary.gains.haste, 1.5 * 1.12));
  assert.ok(isClose(storm.hasteTimer, 1.68));

  const prism = makeGame('CRY_PRISM', { prismDash: 1 });
  prism.rng = () => 0.99;
  prism.equippedAbilities = [{ id: 'dash', level: 1, charge: 100, activeTimer: 0 }];
  prism.syncAbilitiesMap();
  prism.frenzyMeter = 0;
  prism.drainEvents();
  assert.equal(prism.useAbility('dash'), true);
  const used = eventsOf(prism.drainEvents(), 'abilityUsed')[0];
  assert.equal(used.frenzy, 6);
  assert.ok(isClose(prism.frenzyMeter, 6));
});

test('v13 reworked ghosts and frenzy: extensions, kill freeze, chain score and start haste', () => {
  for (const [id, expected] of [
    ['frenzyFeast', 0.25],
    ['deepFrenzy', 0.25],
  ]) {
    const game = makeGame(`EXT_${id}`, { [id]: 1 });
    game.frenzyTimer = 5;
    game.powerTimer = 5;
    const ghost = game.ghosts[0];
    game.drainEvents();
    game.eatGhost(ghost);
    assert.ok(isClose(game.frenzyTimer, 5 + expected), `${id} extends frenzy`);
    assert.ok(isClose(game.powerTimer, 5 + expected), `${id} extends power`);
    const events = game.drainEvents();
    const eaten = eventsOf(events, 'ghostEaten')[0];
    assert.equal(eaten.frenzyExtended, expected);
    const ext = eventsOf(events, 'powerExtend').find((e) => e.source === 'frenzyFeast');
    assert.ok(ext, `${id} powerExtend`);
    assert.equal(ext.seconds, expected);
  }

  const freeze = makeGame('KILL_FREEZE', { freezingFrenzy: 1 });
  freeze.frenzyTimer = 5;
  freeze.powerTimer = 5;
  freeze.slowTimer = 0;
  freeze.slowFactor = 0.45;
  freeze.drainEvents();
  freeze.eatGhost(freeze.ghosts[0]);
  assert.ok(isClose(freeze.slowTimer, 0.6));
  assert.equal(freeze.slowFactor, 0.5);
  const frozen = eventsOf(freeze.drainEvents(), 'ghostEaten')[0];
  assert.equal(frozen.frozen, 0.6);

  const calm = makeGame('KILL_FREEZE2', { freezingFrenzy: 1 });
  calm.frenzyTimer = 0;
  calm.slowTimer = 0;
  calm.drainEvents();
  calm.eatGhost(calm.ghosts[0]);
  assert.equal(calm.slowTimer, 0);
  assert.equal(eventsOf(calm.drainEvents(), 'ghostEaten')[0].frozen, 0);

  const chain = makeGame('GHOST_CHAIN', { highScore: 1 });
  chain.rng = () => 0.99;
  chain.score = 0;
  chain.nextExtraLife = 99999;
  chain.drainEvents();
  chain.eatGhost(chain.ghosts[0]);
  const chainEaten = eventsOf(chain.drainEvents(), 'ghostEaten')[0];
  assert.equal(chainEaten.points, 208, '200 * 1.04');
  assert.equal(chainEaten.chainBonus, 20);
  assert.equal(chain.score, 228);

  for (const [id, expected, startCharge] of [
    ['momentum', 0.5, 0],
    ['quickCharge', 0.4, 8],
    ['nitro', 0.8, 0],
  ]) {
    const game = makeGame(`HASTE_${id}`, { [id]: 1 });
    assert.ok(isClose(game.frenzyMeter, startCharge), `${id} startCharge ${game.frenzyMeter}`);
    game.frenzyMeter = 100;
    game.hasteTimer = 0;
    game.hasteBoost = 1;
    assert.equal(game.activateFrenzy(), true);
    assert.ok(isClose(game.hasteTimer, expected), `${id} start haste ${game.hasteTimer} != ${expected}`);
    assert.ok(game.hasteBoost >= 1.15 - 1e-9);
  }
});

test('v13 reworked defense and frenzy cards: thickSkin, berserk, frenzyScore and autoFrenzy', () => {
  const thick = makeGame('THICK', { thickSkin: 1 });
  assert.ok(isClose(thick.invulnTimer, 0.35), 'startInvuln');
  thick.shield = 2;
  thick.invulnTimer = 0;
  thick.breakShield();
  assert.equal(thick.shield, 1);
  assert.ok(isClose(thick.invulnTimer, INVULN_AFTER_SHIELD + 0.35 + 0.3));

  const berserk = makeGame('BERSERK', { berserk: 1 });
  assert.ok(isClose(berserk.getGlobalScoreMult(), 1.12));
  const speedFull = berserk.getPacSpeed();
  berserk.lives = 1;
  const speedLast = berserk.getPacSpeed();
  assert.ok(isClose(speedLast / speedFull, 1.08));
  const ghost = berserk.ghosts.find((g) => g.id === 'pinky') || berserk.ghosts[0];
  ghost.state = 'normal';
  ghost.x = Math.round(berserk.maze.cols / 2);
  ghost.y = 5;
  ghost.speedMult = 1;
  ghost.charging = 0;
  ghost.dashing = 0;
  const gs = berserk.getGhostSpeed(ghost);
  assert.ok(isClose(gs / berserk.getGhostBaseSpeed(), 1.05));

  const inFrenzy = makeGame('FRENZY_SCORE', { frenzyScore: 1 });
  inFrenzy.frenzyTimer = 5;
  inFrenzy.powerTimer = 5;
  inFrenzy.completeLevel();
  let clear = eventsOf(inFrenzy.drainEvents(), 'levelClear').at(-1);
  assert.equal(clear.bonus, 650);
  assert.equal(clear.frenzyFinishBonus, 150);
  assert.equal(inFrenzy.score, 800);

  const calm = makeGame('FRENZY_SCORE2', { frenzyScore: 1 });
  calm.completeLevel();
  clear = eventsOf(calm.drainEvents(), 'levelClear').at(-1);
  assert.equal(clear.bonus, 650);
  assert.equal(clear.frenzyFinishBonus, 0);
  assert.equal(calm.score, 650);

  const auto = makeGame('AUTO_ONLY', { autoFrenzy: 1 });
  auto.addFrenzy(120);
  assert.ok(auto.frenzyTimer > 0);
  assert.equal(auto.frenzyMeter, 0);
});

// ---------------------------------------------------------------------------
// Snapshot sanitization for the new v1.3 state fields
// ---------------------------------------------------------------------------
test('v13 snapshot: new state fields round-trip and dirty values are sanitized', () => {
  const game = makeGame('SNAP13', { fakeShadow: 1, bankPulse: 1 });
  game.bankPulseRemainder = 7.5;
  game.dashCounter = 2;
  game.tokens = 5;
  game.tokensAtWaveStart = 4;
  game.shopSpentThisWave = 3;
  game.spiritLoanDebt = 2;
  game.spiritLoanUsed = true;
  game.lastBiteTimer = 1.5;
  game.lastBiteTriggered = true;
  game.vendingContractUsed = true;
  game.vendingWorsePactPending = true;
  game.dashUsedThisWave = true;
  game.waveScore = 321;
  game.fakeShadows = [{ id: 2, x: 3, y: 4, timer: 1.2, duration: 2, targets: [0] }];
  game.nextShadowId = 5;
  for (const g of game.ghosts) g.shadowTarget = null;
  game.ghosts[0].shadowTarget = 2;

  const snap = JSON.parse(JSON.stringify(game.serialize()));
  assert.equal(snap.bankPulseRemainder, 7.5);
  assert.equal(snap.fakeShadows.length, 1);
  const restored = new Game({ mode: 'classic' });
  assert.equal(restored.loadSnapshot(snap), true);
  assert.equal(restored.bankPulseRemainder, 7.5);
  assert.equal(restored.dashCounter, 2);
  assert.equal(restored.tokens, 5);
  assert.equal(restored.tokensAtWaveStart, 4);
  assert.equal(restored.shopSpentThisWave, 3);
  assert.equal(restored.spiritLoanDebt, 2);
  assert.equal(restored.spiritLoanUsed, true);
  assert.equal(restored.lastBiteTimer, 1.5);
  assert.equal(restored.lastBiteTriggered, true);
  assert.equal(restored.vendingContractUsed, true);
  assert.equal(restored.vendingWorsePactPending, true);
  assert.equal(restored.dashUsedThisWave, true);
  assert.equal(restored.waveScore, 321);
  assert.equal(restored.nextShadowId, 5);
  assert.equal(restored.fakeShadows.length, 1);
  assert.equal(restored.fakeShadows[0].id, 2);
  assert.equal(restored.fakeShadows[0].timer, 1.2);
  assert.equal(restored.fakeShadows[0].duration, 2);
  assert.deepEqual(restored.fakeShadows[0].targets, [0]);
  assert.equal(restored.ghosts[0].shadowTarget, 2);

  // Corrupted values: clamp, drop or unlink them without failing the load.
  const dirty = JSON.parse(JSON.stringify(snap));
  dirty.bankPulseRemainder = 99;
  dirty.dashCounter = -4.8;
  delete dirty.tokensAtWaveStart;
  dirty.shopSpentThisWave = -2;
  dirty.spiritLoanDebt = -3;
  dirty.lastBiteTimer = 99;
  dirty.waveScore = -10;
  dirty.nextShadowId = 1;
  dirty.fakeShadows = [
    null,
    { id: 0, x: 1, y: 1, timer: 1, duration: 2 },
    { id: 2, x: 1, y: 1, timer: 0, duration: 2 },
    { id: 3, x: 'bad', y: 'bad', timer: 5, duration: 1 },
    { id: 3, x: 9, y: 9, timer: 0.5, duration: 1 },
    { id: 4, x: 7, y: 8, timer: 0.5, duration: 0.01 },
  ];
  dirty.ghosts[0].shadowTarget = 3;
  dirty.ghosts[1].shadowTarget = 3;
  dirty.ghosts[2].shadowTarget = 3;
  const dirtyRestored = new Game({ mode: 'classic' });
  assert.equal(dirtyRestored.loadSnapshot(dirty), true);
  assert.equal(dirtyRestored.bankPulseRemainder, 25);
  assert.equal(dirtyRestored.dashCounter, 0);
  assert.equal(dirtyRestored.tokensAtWaveStart, dirty.tokens);
  assert.equal(dirtyRestored.shopSpentThisWave, 0);
  assert.equal(dirtyRestored.spiritLoanDebt, 0);
  assert.equal(dirtyRestored.lastBiteTimer, 3);
  assert.equal(dirtyRestored.waveScore, 0);
  assert.equal(dirtyRestored.fakeShadows.length, 2);
  assert.deepEqual(dirtyRestored.fakeShadows.map((s) => s.id), [3, 4]);
  assert.equal(dirtyRestored.fakeShadows[0].timer, 1);
  assert.equal(dirtyRestored.fakeShadows[0].duration, 1);
  assert.equal(dirtyRestored.fakeShadows[0].x, dirtyRestored.maze.pacStart.x);
  assert.equal(dirtyRestored.fakeShadows[0].y, dirtyRestored.maze.pacStart.y);
  assert.equal(dirtyRestored.fakeShadows[1].duration, 0.1);
  assert.equal(dirtyRestored.fakeShadows[1].timer, 0.1);
  assert.equal(dirtyRestored.nextShadowId, 5);
  assert.equal(dirtyRestored.ghosts[0].shadowTarget, 3);
  assert.equal(dirtyRestored.ghosts[1].shadowTarget, 3);
  assert.equal(dirtyRestored.ghosts[2].shadowTarget, null, 'third target beyond the 2-ghost cap unlinked');
  assert.deepEqual(dirtyRestored.fakeShadows[0].targets, [0, 1]);

  // An unknown shadow id on a ghost is dropped when no matching shadow survives.
  const ghostOnly = JSON.parse(JSON.stringify(snap));
  ghostOnly.fakeShadows = [];
  ghostOnly.ghosts[0].shadowTarget = 2;
  ghostOnly.nextShadowId = 1;
  const ghostRestored = new Game({ mode: 'classic' });
  assert.equal(ghostRestored.loadSnapshot(ghostOnly), true);
  assert.equal(ghostRestored.ghosts[0].shadowTarget, null);
  assert.equal(ghostRestored.nextShadowId, 1);
});
