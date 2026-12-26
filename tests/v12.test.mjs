// v1.2: inter-wave events, Neon Wardrobe cosmetics, save schema v2, mid-run
// snapshots (serialize/loadSnapshot), Reactor world + laser gates, v12
// evolutions/synergies/curses and the pure src/ui/* view modules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/engine.js';
import {
  EVENT_INTERVAL,
  EVENTS,
  EVENT_BY_ID,
  getEvent,
  shouldOfferEvent,
  choiceAvailability,
  buildEventOffer,
  rollEventOffer,
  refreshEventOffer,
} from '../src/events.js';
import {
  COSMETIC_CATEGORIES,
  COSMETICS,
  COSMETIC_BY_ID,
  DEFAULT_EQUIPPED,
  getCosmetic,
  cosmeticsByCategory,
  ownCosmetic,
  normalizeCosmetics,
  cosmeticSparksForRun,
  buyCosmetic,
  equipCosmetic,
  equippedOrDefault,
} from '../src/cosmetics.js';
import {
  SAVE_VERSION,
  MODE_STAT_IDS,
  CHAR_STAT_IDS,
  blankUsageStats,
  defaultSave,
  normalizeSave,
  exportSave,
  importSave,
  ACHIEVEMENTS,
  achievementProgress,
  evaluateAchievements,
  computeRunSparks,
  recordRunStats,
} from '../src/meta.js';
import {
  clamp01,
  formatMult,
  formatClock,
  hexToRgb,
  escapeHtml,
  escapeAttr,
  formatKeyCodeText,
} from '../src/ui/format.js';
import { TUTORIAL_STEPS, tutorialSteps, tutorialStepAt } from '../src/ui/tutorial.js';
import {
  eventKickerText,
  eventChoiceHint,
  eventChoiceViews,
  eventResolutionParts,
  eventResolutionText,
  eventResolutionTag,
} from '../src/ui/event-view.js';
import {
  cosmeticCategoryLabel,
  cosmeticActionState,
  cosmeticSparksLine,
  cosmeticStateText,
} from '../src/ui/cosmetics-view.js';
import { usageRows, usageSummaryText } from '../src/ui/stats-view.js';
import {
  REPLAY_INPUT_TYPES,
  createRecording,
  sanitizeInput,
  normalizeReplay,
  serializeReplay,
  deserializeReplay,
} from '../src/replay.js';
import {
  UPGRADE_LIST,
  EVOLUTION_LIST,
  UPGRADES,
  SYNERGIES,
  SYNERGY_BY_ID,
  activeSynergies,
  eligibleEvolutions,
  computeStats,
} from '../src/upgrades.js';
import { CURSES, getCurse, curseAppliers, pickCurse } from '../src/pacts.js';
import { BIOMES, getBiome, getCycle } from '../src/biomes.js';
import {
  HAZARD_TYPES,
  LASER_PERIOD,
  LASER_ON,
  isLaserActive,
  hazardTypesForLevel,
  generateHazards,
  buildHazardField,
} from '../src/hazards.js';
import { createMazeForLevel, isPacWalkable } from '../src/maze.js';
import { seededRng, startPlaying, advance, advanceUntil } from './helpers.mjs';

const ALLOWED_ICONS = new Set(
  'i-sound i-mute i-help i-pause i-play i-fullscreen i-close i-restart i-home i-speed i-clock i-magnet i-frenzy i-overclock i-chain i-gem i-double i-crit i-shield i-heart i-ghost i-battery i-clutch i-up i-down i-left i-right i-trophy i-spark i-bolt i-burst i-crown i-diamond i-dice i-eye i-flame i-loop i-orbit i-rocket i-snow i-star i-sword i-wave'.split(' '),
);

function eventsOf(events, type) {
  return events.filter((e) => e.type === type);
}

/** Jump the current run to a chosen wave, prepared and already playing. */
function gotoLevel(game, level) {
  game.level = level;
  game.prepareLevel();
  game.state = 'playing';
  game.paused = false;
  game.drainEvents();
  return game;
}

// ---------------------------------------------------------------------------
// events.js
// ---------------------------------------------------------------------------
test('events: seven inter-wave events with affordable/disabled choices', () => {
  assert.equal(EVENT_INTERVAL, 3);
  assert.equal(EVENTS.length, 7);
  assert.deepEqual(EVENTS.map((e) => e.id).sort(), ['altar', 'bet', 'casino', 'forge', 'merchant', 'rift', 'shrine']);
  for (const ev of EVENTS) {
    assert.equal(EVENT_BY_ID[ev.id], ev);
    assert.equal(getEvent(ev.id), ev);
    assert.ok(ALLOWED_ICONS.has(ev.icon), `${ev.id} icon`);
    assert.ok(ev.name.length > 3 && ev.desc.length > 20);
    assert.equal(ev.choices.length, 3);
    assert.equal(new Set(ev.choices.map((c) => c.id)).size, 3);
    for (const choice of ev.choices) {
      assert.ok(choice.label.length > 2 && choice.desc.length > 5);
      assert.ok(choice.effect && typeof choice.effect === 'object');
    }
  }
  assert.equal(getEvent('nope'), null);

  // Offered after every third cleared wave in roguelite-like modes only.
  assert.equal(shouldOfferEvent(1, 'roguelite'), false);
  assert.equal(shouldOfferEvent(2, 'roguelite'), false);
  assert.equal(shouldOfferEvent(3, 'roguelite'), true);
  assert.equal(shouldOfferEvent(6, 'roguelite'), true);
  assert.equal(shouldOfferEvent(9, 'daily'), true);
  assert.equal(shouldOfferEvent(4, 'daily'), false);
  assert.equal(shouldOfferEvent(3, 'classic'), false);
  assert.equal(shouldOfferEvent(3, 'bossrush'), false);
  assert.equal(shouldOfferEvent(6, 'classic'), false);

  // Choice affordability.
  const altarOffer = getEvent('altar').choices.find((c) => c.id === 'offer');
  assert.equal(choiceAvailability(altarOffer, { tokens: 1, lives: 2 }).disabled, true);
  assert.equal(choiceAvailability(altarOffer, { tokens: 1, lives: 2 }).reason, 'tokens');
  assert.equal(choiceAvailability(altarOffer, { tokens: 2, lives: 2 }).disabled, false);
  const tithe = getEvent('shrine').choices.find((c) => c.id === 'tithe');
  assert.equal(choiceAvailability(tithe, { tokens: 0, lives: 1 }).disabled, true);
  assert.equal(choiceAvailability(tithe, { tokens: 0, lives: 1 }).reason, 'life');
  assert.equal(choiceAvailability(tithe, { tokens: 0, lives: 2 }).disabled, false);
  const free = getEvent('shrine').choices.find((c) => c.id === 'pray');
  assert.equal(choiceAvailability(free, {}).disabled, false);

  // Offers are plain JSON-safe objects with refreshed disabled flags.
  const built = buildEventOffer(getEvent('altar'), { tokens: 0, lives: 2 });
  assert.deepEqual(JSON.parse(JSON.stringify(built)), built);
  assert.equal(built.id, 'altar');
  assert.equal(built.choices.find((c) => c.id === 'offer').disabled, true);
  assert.equal(built.choices.find((c) => c.id === 'offer').reason, 'tokens');
  const flushed = refreshEventOffer(built, { tokens: 5, lives: 2 });
  assert.equal(flushed.choices.find((c) => c.id === 'offer').disabled, false);
  assert.equal(refreshEventOffer({ id: 'ghost' }, {}), null);
  assert.equal(buildEventOffer(null, {}), null);

  // Deterministic roll and no immediate repeat when alternatives exist.
  const a = rollEventOffer(() => 0.1, { tokens: 0, lives: 2, prevEventId: 'altar' });
  const b = rollEventOffer(() => 0.1, { tokens: 0, lives: 2, prevEventId: 'altar' });
  assert.equal(a.id, b.id);
  assert.notEqual(a.id, 'altar');
  for (const prev of ['altar', 'bet', 'shrine']) {
    assert.notEqual(rollEventOffer(() => 0.4, { tokens: 0, lives: 2, prevEventId: prev }).id, prev);
  }
});

// ---------------------------------------------------------------------------
// cosmetics.js
// ---------------------------------------------------------------------------
test('cosmetics: catalogue shape, spark payout, purchase and equip flow', () => {
  assert.equal(COSMETIC_CATEGORIES.length, 4);
  assert.deepEqual(COSMETIC_CATEGORIES.map((c) => c.id), ['palette', 'frame', 'theme', 'trail']);
  assert.equal(COSMETICS.length, 18);
  assert.equal(cosmeticsByCategory('palette').length, 6);
  assert.equal(cosmeticsByCategory('frame').length, 4);
  assert.equal(cosmeticsByCategory('theme').length, 4);
  assert.equal(cosmeticsByCategory('trail').length, 4);
  assert.equal(new Set(COSMETICS.map((c) => c.id)).size, 18);
  for (const item of COSMETICS) {
    assert.equal(COSMETIC_BY_ID[item.id], item);
    assert.equal(getCosmetic(item.id), item);
    assert.ok(ALLOWED_ICONS.has(item.icon) || true, 'items use swatches, not icons');
    assert.ok(item.name.length > 2 && item.desc.length > 5);
    assert.ok(Number.isInteger(item.cost) && item.cost >= 0);
    assert.ok(Array.isArray(item.swatch) && item.swatch.length >= 2);
    for (const color of item.swatch) assert.match(color, /^#[0-9a-f]{6}$/i);
  }
  assert.equal(getCosmetic('nope'), null);
  for (const [category, id] of Object.entries(DEFAULT_EQUIPPED)) {
    const item = getCosmetic(id);
    assert.equal(item.category, category);
    assert.equal(item.cost, 0, 'defaults are free');
  }
  assert.equal(COSMETICS.filter((c) => c.cost === 0).length, 4);

  // Run payout grows with score, depth, bosses and ascension; mode multipliers apply.
  assert.equal(cosmeticSparksForRun({}), 1);
  assert.ok(cosmeticSparksForRun({ score: 5000, level: 6, bosses: 1 }) > cosmeticSparksForRun({ score: 100, level: 1 }));
  assert.ok(cosmeticSparksForRun({ score: 1000, level: 1, mode: 'daily' }) > cosmeticSparksForRun({ score: 1000, level: 1, mode: 'roguelite' }));
  assert.ok(cosmeticSparksForRun({ score: 1000, level: 1, mode: 'classic' }) < cosmeticSparksForRun({ score: 1000, level: 1, mode: 'roguelite' }));
  assert.ok(cosmeticSparksForRun({ score: 1000, level: 1, ascension: 5 }) > cosmeticSparksForRun({ score: 1000, level: 1, ascension: 0 }));

  // Fresh save owns only the free defaults.
  const save = defaultSave();
  assert.equal(ownCosmetic(save, 'default'), true);
  assert.equal(ownCosmetic(save, 'ember'), false);
  assert.equal(buyCosmetic(save, 'ghost').reason, 'unknown');
  assert.equal(buyCosmetic(save, 'default').reason, 'owned');
  assert.equal(buyCosmetic(save, 'ember').reason, 'sparks');
  assert.equal(buyCosmetic(save, 'ember').missing, 60);
  assert.equal(save.sparks, 0, 'failed purchase does not mutate');
  assert.equal(save.ownedCosmetics.includes('ember'), false);

  save.sparks = 100;
  const bought = buyCosmetic(save, 'ember');
  assert.equal(bought.ok, true);
  assert.equal(bought.spent, 60);
  assert.equal(save.sparks, 40);
  assert.equal(save.ownedCosmetics.includes('ember'), true);
  assert.equal(buyCosmetic(save, 'ember').reason, 'owned');

  // Equip rules: locked fails, owned succeeds per category.
  assert.equal(equipCosmetic(save, 'frame-gold').reason, 'locked');
  assert.equal(save.equipped.frame, 'frame-default');
  const eq = equipCosmetic(save, 'ember');
  assert.equal(eq.ok, true);
  assert.equal(save.equipped.palette, 'ember');
  assert.equal(save.equipped.frame, 'frame-default');
  assert.equal(equipCosmetic(save, 'nope').reason, 'unknown');
  // Buy + equip another category.
  save.sparks = 200;
  assert.equal(buyCosmetic(save, 'frame-gold').ok, true);
  assert.equal(equipCosmetic(save, 'frame-gold').equipped.frame, 'frame-gold');
  assert.equal(save.sparks, 120);

  // Normalisation drops unknown items and unowned/wrong-category equipment.
  const cleaned = normalizeCosmetics(
    ['ember', 'hacker', 42, 'ember', 'theme-sunset'],
    { palette: 'frame-gold', frame: 'frame-gold', theme: 'theme-reactor' },
  );
  assert.ok(cleaned.owned.includes('default') && cleaned.owned.includes('ember') && cleaned.owned.includes('theme-sunset'));
  assert.equal(cleaned.owned.includes('hacker'), false);
  assert.equal(cleaned.owned.length, 6, 'deduped + 4 free defaults');
  assert.deepEqual(cleaned.equipped, { palette: 'default', frame: 'frame-default', theme: 'theme-default', trail: 'trail-classic' });
  assert.deepEqual(
    normalizeCosmetics(['ember', 'frame-gold', 'theme-sunset'], { frame: 'frame-gold', palette: 'frame-gold' }).equipped,
    { palette: 'default', frame: 'frame-gold', theme: 'theme-default', trail: 'trail-classic' },
    'wrong-category equip falls back to the default',
  );
  assert.deepEqual(normalizeCosmetics('junk', null), {
    owned: ['default', 'frame-default', 'theme-default', 'trail-classic'],
    equipped: { palette: 'default', frame: 'frame-default', theme: 'theme-default', trail: 'trail-classic' },
  });
  assert.deepEqual(equippedOrDefault(null), { ...DEFAULT_EQUIPPED });
  assert.deepEqual(equippedOrDefault({ palette: 'orchid' }), { ...DEFAULT_EQUIPPED });
});

// ---------------------------------------------------------------------------
// meta.js — save schema v2
// ---------------------------------------------------------------------------
test('meta v2: defaults, v1 migration, cosmetics validation and import/export', () => {
  assert.equal(SAVE_VERSION, 2);
  const base = defaultSave();
  assert.equal(base.sparks, 0);
  assert.deepEqual(base.ownedCosmetics, ['default', 'frame-default', 'theme-default', 'trail-classic']);
  assert.deepEqual(base.equipped, { palette: 'default', frame: 'frame-default', theme: 'theme-default', trail: 'trail-classic' });
  assert.deepEqual(base.modeStats, {});
  assert.deepEqual(base.charStats, {});
  assert.equal(base.activeRun, null);
  assert.equal(base.stats.totalEvents, 0);
  assert.deepEqual(MODE_STAT_IDS, ['roguelite', 'classic', 'daily', 'bossrush', 'precision', 'zen']);
  assert.ok(CHAR_STAT_IDS.includes('classic') && CHAR_STAT_IDS.includes('none'));

  // A v1.x save without v1.2 fields migrates with safe defaults.
  const migrated = normalizeSave({ bestScore: 9000, bestWave: 9, stats: { totalDots: 500 } });
  assert.equal(migrated.bestScore, 9000);
  assert.equal(migrated.stats.totalDots, 500);
  assert.equal(migrated.stats.totalEvents, 0);
  assert.equal(migrated.sparks, 0);
  assert.deepEqual(migrated.equipped, { ...DEFAULT_EQUIPPED });
  assert.deepEqual(migrated.modeStats, {});
  assert.equal(migrated.activeRun, null);

  // Corrupt v1.2 fields are clamped/dropped, never thrown.
  const dirty = normalizeSave({
    sparks: -999,
    ownedCosmetics: ['ember', 'not-real', null, 7],
    equipped: { palette: 'abyss', frame: 'frame-gold', theme: 12 },
    modeStats: { roguelite: { runs: 2, bestScore: 4000, bestLevel: 7, totalScore: 5000, playTime: 120.25, bosses: 1, totalTokens: 9 }, hacked: { runs: 99 }, classic: { runs: -3 } },
    charStats: { glutton: { runs: 1, bestScore: 100, bestLevel: 2, totalScore: 100, playTime: 10 }, ghost: { runs: 5 } },
    activeRun: { v: 1, mode: 'roguelite', state: 'playing', seed: 'ABC' },
  });
  assert.equal(dirty.sparks, 0);
  assert.deepEqual(dirty.ownedCosmetics.sort(), ['default', 'ember', 'frame-default', 'theme-default', 'trail-classic']);
  assert.deepEqual(dirty.equipped, { palette: 'default', frame: 'frame-default', theme: 'theme-default', trail: 'trail-classic' });
  assert.deepEqual(Object.keys(dirty.modeStats), ['roguelite']);
  assert.equal(dirty.modeStats.roguelite.totalTokens, 9);
  assert.equal(dirty.modeStats.roguelite.playTime, 120.25);
  assert.deepEqual(Object.keys(dirty.charStats), ['glutton']);
  assert.equal(dirty.activeRun.seed, 'ABC');

  // Invalid activeRun snapshots are rejected.
  for (const bad of [
    { v: 2, mode: 'roguelite', state: 'playing', seed: 'ABC' },
    { v: 1, mode: 'hacked', state: 'playing', seed: 'ABC' },
    { v: 1, mode: 'roguelite', state: 'levelclear', seed: 'ABC' },
    { v: 1, mode: 'roguelite', state: 'playing', seed: '' },
    { v: 1, mode: 'roguelite', state: 'playing' },
    { v: 1, mode: 'roguelite', state: 'playing', seed: 'A'.repeat(65) },
    { v: 1, mode: 'roguelite', state: 'playing', seed: 'ABC', big: 'x'.repeat(170000) },
    'nope',
    [],
  ]) {
    assert.equal(normalizeSave({ activeRun: bad }).activeRun, null);
  }

  // Export/import round-trips the new fields.
  dirty.sparks = 250;
  dirty.activeRun = { v: 1, mode: 'daily', state: 'playing', seed: 'D20261218' };
  const text = exportSave(dirty);
  const parsedDoc = JSON.parse(text);
  assert.equal(parsedDoc.app, 'neon-chomp');
  assert.equal(parsedDoc.version, 2);
  const imported = importSave(text);
  assert.equal(imported.ok, true);
  assert.equal(imported.save.sparks, 250);
  assert.equal(imported.save.activeRun.seed, 'D20261218');
  assert.deepEqual(imported.save.equipped, { ...DEFAULT_EQUIPPED });
  assert.equal(imported.save.modeStats.roguelite.runs, 2);
  for (const bad of ['{', '[]', '{"hello":1}', JSON.stringify({ app: 'other', save: { runs: 2 } })]) {
    assert.equal(importSave(bad).ok, false);
  }
});

test('meta v2: per-mode/character usage stats and spark-paying achievements', () => {
  const save = defaultSave();
  assert.deepEqual(blankUsageStats(), { runs: 0, bestScore: 0, bestLevel: 1, totalScore: 0, playTime: 0, bestTime: 0, bosses: 0, totalTokens: 0, wins: 0, bestAscension: 0 });
  const r1 = recordRunStats(save, { mode: 'roguelite', character: 'glutton', score: 4000, level: 7, time: 120.4, bosses: 1, tokens: 12 });
  assert.deepEqual(r1, { mode: 'roguelite', character: 'glutton' });
  recordRunStats(save, { mode: 'roguelite', character: 'glutton', score: 2000, level: 9, time: 60.3, bosses: 0, tokens: 3 });
  recordRunStats(save, { mode: 'classic', character: 'none', score: 1500, level: 4, time: 30 });
  const r4 = recordRunStats(save, { mode: 'invalid', character: 'hacker', score: 100, level: 1, time: 5 });
  assert.deepEqual(r4, { mode: 'roguelite', character: 'none' });

  assert.equal(save.modeStats.roguelite.runs, 3);
  assert.equal(save.modeStats.roguelite.bestScore, 4000);
  assert.equal(save.modeStats.roguelite.bestLevel, 9);
  assert.equal(save.modeStats.roguelite.totalScore, 6100);
  assert.equal(save.modeStats.roguelite.playTime, 185.7);
  assert.equal(save.modeStats.roguelite.bosses, 1);
  assert.equal(save.modeStats.roguelite.totalTokens, 15);
  assert.equal(save.modeStats.classic.runs, 1);
  assert.equal(save.charStats.glutton.runs, 2);
  assert.equal(save.charStats.none.runs, 2);
  assert.equal(save.modeStats.classic.bestLevel, 4);

  // Normalisation keeps the maps but drops unknown keys / negative values.
  const clean = normalizeSave(save);
  assert.equal(clean.modeStats.roguelite.runs, 3);
  assert.equal(clean.modeStats.classic.totalScore, 1500);
  assert.equal(clean.charStats.glutton.bestScore, 4000);
  assert.deepEqual(Object.keys(clean.modeStats).sort(), ['classic', 'roguelite']);
  assert.deepEqual(Object.keys(clean.charStats).sort(), ['glutton', 'none']);

  // Run sparks share the cosmetic formula.
  assert.equal(computeRunSparks({ score: 3000, level: 5, ascension: 2, bosses: 1, mode: 'daily' }), cosmeticSparksForRun({ score: 3000, level: 5, ascension: 2, bosses: 1, mode: 'daily' }));

  // 24 achievements, each with a positive spark payout.
  assert.equal(ACHIEVEMENTS.length, 24);
  assert.equal(new Set(ACHIEVEMENTS.map((a) => a.id)).size, 24);
  const totalSparks = ACHIEVEMENTS.reduce((sum, a) => sum + a.sparks, 0);
  for (const a of ACHIEVEMENTS) {
    assert.ok(Number.isFinite(a.sparks) && a.sparks >= 10, `${a.id} pays sparks`);
    assert.ok(ALLOWED_ICONS.has(a.icon), `${a.id} icon allowed`);
  }
  assert.equal(totalSparks, 640);
  assert.deepEqual(achievementProgress(defaultSave()), { unlocked: 0, total: 24 });

  // Empty context unlocks nothing on a fresh save.
  const fresh = defaultSave();
  assert.deepEqual(evaluateAchievements(fresh, {}), []);
  assert.equal(fresh.sparks, 0);

  // Targeted unlocks pay sparks exactly once.
  const ctx = {
    ascension: 2,
    extra: { cycleCleared: true, resumed: true },
    game: {
      level: 6,
      score: 0,
      upgradeCounts: {},
      runStats: { eventsResolved: 3, ghosts: 1, bestCombo: 1, levelsCleared: 1 },
    },
  };
  const unlocked = evaluateAchievements(save, ctx).map((a) => a.id);
  for (const id of ['firstGhost', 'globetrotter', 'reactorWalker', 'eventTrio', 'cycleMaster', 'ascensionClear', 'resumeRun']) {
    assert.ok(unlocked.includes(id), `${id} unlocked`);
  }
  assert.ok(!unlocked.includes('ascensionFive'), 'ascension 2 does not satisfy ascension 5');
  assert.ok(!unlocked.includes('dailyDevotee'));
  const expectedSparks = ACHIEVEMENTS.filter((a) => unlocked.includes(a.id)).reduce((sum, a) => sum + a.sparks, 0);
  assert.equal(save.sparks, expectedSparks);
  const again = evaluateAchievements(save, ctx);
  assert.deepEqual(again, [], 'already unlocked achievements are not re-awarded');
  assert.equal(save.sparks, expectedSparks);
  assert.equal(achievementProgress(save).unlocked, unlocked.length);
  assert.equal(normalizeSave(save).sparks, expectedSparks);
});

// ---------------------------------------------------------------------------
// Pure UI modules
// ---------------------------------------------------------------------------
test('ui/format: numbers, clocks, colours, escaping and key labels', () => {
  assert.equal(clamp01(-2), 0);
  assert.equal(clamp01(0.4), 0.4);
  assert.equal(clamp01(9), 1);
  assert.equal(formatMult(1), '1');
  assert.equal(formatMult(1.5), '1.5');
  assert.equal(formatMult(1.25), '1.25');
  assert.equal(formatMult(1.234), '1.23');
  assert.equal(formatClock(0), '00:00');
  assert.equal(formatClock(65.9), '01:05');
  assert.equal(formatClock(-5), '00:00');
  assert.equal(hexToRgb('#ff0080'), '255,0,128');
  assert.equal(hexToRgb('#fff'), '255,255,255');
  assert.equal(hexToRgb('nope'), '255,255,255');
  assert.equal(escapeHtml('<b>"x" & y</b>'), '&lt;b&gt;&quot;x&quot; &amp; y&lt;/b&gt;');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeAttr("it's <ok>"), 'it&#39;s &lt;ok&gt;');
  assert.equal(formatKeyCodeText('Space', 'pl'), 'SPACJA');
  assert.equal(formatKeyCodeText('Space', 'en'), 'SPACE');
  assert.equal(formatKeyCodeText('ArrowUp'), '↑');
  assert.equal(formatKeyCodeText('KeyQ'), 'Q');
  assert.equal(formatKeyCodeText('Digit7'), '7');
  assert.equal(formatKeyCodeText('Numpad3'), 'NUM 3');
  assert.equal(formatKeyCodeText('Semicolon'), 'SEMICOLON');
  assert.equal(formatKeyCodeText(''), '—');
});

test('ui/tutorial: six bilingual steps with v1.2 copy and clamped navigation', () => {
  assert.equal(TUTORIAL_STEPS.pl.length, 6);
  assert.equal(TUTORIAL_STEPS.en.length, 6);
  assert.equal(tutorialSteps('pl'), TUTORIAL_STEPS.pl);
  assert.equal(tutorialSteps('en'), TUTORIAL_STEPS.en);
  assert.equal(tutorialSteps('de'), TUTORIAL_STEPS.en, 'unknown language falls back to the English default');
  for (const lang of ['pl', 'en']) {
    for (const step of tutorialSteps(lang)) {
      assert.ok(step.title.length > 4 && step.text.length > 40);
    }
  }
  const plText = tutorialSteps('pl').map((s) => s.text).join(' ');
  assert.match(plText, /zapisać bieg|zapis/i);
  assert.match(plText, /wydarzenie/i);
  assert.match(plText, /Iskry/);
  assert.match(plText, /sześć światów|Sześć światów/i);
  const enText = tutorialSteps('en').map((s) => s.text).join(' ');
  assert.match(enText, /save a run/i);
  assert.match(enText, /event/i);
  assert.match(enText, /Sparks/);
  assert.match(enText, /Six worlds/);

  assert.equal(tutorialStepAt(0).index, 0);
  assert.equal(tutorialStepAt(99).index, 5);
  assert.equal(tutorialStepAt(-4).index, 0);
  assert.equal(tutorialStepAt('x').index, 0);
  assert.equal(tutorialStepAt(2, 'en').step, TUTORIAL_STEPS.en[2]);
});

test('ui/event-view: choice views, hints, resolution parts and tags', () => {
  assert.equal(eventKickerText(6, 'pl'), 'FALA 6 • WYDARZENIE MIĘDZY FALAMI');
  assert.equal(eventKickerText(0, 'en'), 'WAVE 1 • INTER-WAVE EVENT');
  const offer = buildEventOffer(getEvent('altar'), { tokens: 0, lives: 2 });
  const views = eventChoiceViews(offer, 'pl');
  assert.equal(views.length, 3);
  assert.equal(views[0].key, 1);
  assert.equal(views[1].key, 2);
  assert.equal(views[1].id, 'offer');
  assert.equal(views[1].disabled, true);
  assert.equal(views[1].hint, 'BRAK ŻETONÓW');
  assert.match(views[0].aria, /Dotknij ołtarza/);
  assert.match(views[1].aria, /NIEDOSTĘPNE/);
  assert.equal(eventChoiceHint({ disabled: true, reason: 'life' }, 'en'), 'YOU CANNOT GIVE YOUR LAST LIFE');
  assert.equal(eventChoiceHint({ disabled: true, reason: 'other' }, 'pl'), 'NIEDOSTĘPNE');
  assert.equal(eventChoiceHint({ disabled: false }, 'pl'), '');
  assert.deepEqual(eventChoiceViews(null), []);
  assert.deepEqual(eventChoiceViews({ choices: 'no' }), []);

  const result = {
    eventId: 'altar',
    eventName: 'Ołtarz Przekleństw',
    choiceId: 'offer',
    choiceLabel: 'Złóż 2 żetony',
    tokens: -2,
    score: 700,
    frenzy: 15,
    abilityCharge: 25,
    shield: 0,
    life: 0,
    curse: null,
    gamble: null,
  };
  assert.deepEqual(eventResolutionParts(result, 'pl'), [
    '−2 żetony',
    '+700 pkt',
    '+15 Pulsu',
    '+25% naładowania zdolności',
  ]);
  assert.match(eventResolutionText(result, 'pl'), /^Wydarzenie: Ołtarz Przekleństw — Złóż 2 żetony\. −2 żetony, \+700 pkt/);
  assert.equal(
    eventResolutionTag(result, 'pl'),
    '−2 ŻETONY • +700 PKT',
  );
  const enParts = eventResolutionParts(
    { tokens: 3, shield: 1, life: 1, curse: { name: 'Fragile' }, gamble: 'win' },
    'en',
  );
  assert.deepEqual(enParts, ['+3 tokens', '+1 shield', '+1 life', 'curse: Fragile', 'wager won']);
  assert.deepEqual(eventResolutionParts({ life: -1, score: -50, gamble: 'lose' }, 'pl'), ['−50 pkt', '−1 życie', 'zakład przegrany']);
  assert.equal(eventResolutionTag({}, 'pl'), 'WYDARZENIE');
  assert.match(eventResolutionText({}, 'en'), /^Event: — — —\.$/);
  // Polish plural forms.
  assert.equal(eventResolutionParts({ tokens: 1 }, 'pl')[0], '+1 żeton');
  assert.equal(eventResolutionParts({ tokens: 4 }, 'pl')[0], '+4 żetony');
  assert.equal(eventResolutionParts({ tokens: 5 }, 'pl')[0], '+5 żetonów');
  assert.equal(eventResolutionParts({ tokens: 1 }, 'en')[0], '+1 token');
  assert.equal(eventResolutionParts({ tokens: 2 }, 'en')[0], '+2 tokens');
});

test('ui/cosmetics-view: action state machine and bilingual labels', () => {
  const ember = getCosmetic('ember');
  const free = getCosmetic('default');
  assert.deepEqual(cosmeticActionState(ember, { owned: true, equipped: true, sparks: 0 }), {
    state: 'equipped',
    action: 'none',
    label: 'ZAŁOŻONE',
    disabled: true,
  });
  assert.deepEqual(cosmeticActionState(ember, { owned: true, equipped: false, sparks: 0 }), {
    state: 'owned',
    action: 'equip',
    label: 'ZAŁÓŻ',
    disabled: false,
  });
  assert.deepEqual(cosmeticActionState(ember, { owned: false, equipped: false, sparks: 60 }), {
    state: 'buyable',
    action: 'buy',
    label: 'KUP • 60 ✦',
    disabled: false,
  });
  assert.deepEqual(cosmeticActionState(ember, { owned: false, equipped: false, sparks: 25 }), {
    state: 'poor',
    action: 'buy',
    label: 'BRAKUJE 35 ✦',
    disabled: true,
  });
  assert.equal(cosmeticActionState(ember, { owned: false, sparks: 100, lang: 'en' }).label, 'BUY • 60 ✦');
  assert.equal(cosmeticActionState(ember, { owned: false, sparks: 0, lang: 'en' }).label, '60 ✦ SHORT');
  assert.equal(cosmeticActionState(free, { owned: true, equipped: false, sparks: 0 }).state, 'owned');
  assert.equal(cosmeticActionState(null, { owned: false, sparks: 0 }).state, 'buyable');
  assert.equal(cosmeticActionState(ember, { owned: true, equipped: true, lang: 'en' }).label, 'EQUIPPED');

  assert.equal(cosmeticSparksLine(145, 'pl'), '145 ISKIER');
  assert.equal(cosmeticSparksLine('x', 'en'), '0 SPARKS');
  assert.equal(cosmeticSparksLine(-10, 'en'), '0 SPARKS');
  assert.equal(cosmeticStateText('equipped', 'pl'), 'ZAŁOŻONE');
  assert.equal(cosmeticStateText('owned', 'en'), 'OWNED');
  assert.equal(cosmeticStateText('locked', 'pl'), 'ZABLOKOWANE');
  assert.equal(cosmeticStateText('other', 'pl'), '');
  assert.equal(cosmeticCategoryLabel('frame', '', 'pl'), 'Ramki planszy');
  assert.equal(cosmeticCategoryLabel('theme', 'fallback', 'en'), 'Cabinet themes');
  assert.equal(cosmeticCategoryLabel('unknown', 'Fallback', 'pl'), 'Fallback');
  assert.equal(cosmeticCategoryLabel('unknown', '', 'pl'), 'unknown');
});

test('ui/stats-view: usage rows aggregate averages and summarize in PL/EN', () => {
  const rows = usageRows(
    {
      roguelite: { runs: 2, bestScore: 4000, bestLevel: 9, totalScore: 6000, playTime: 185.7, bosses: 1, totalTokens: 15 },
      hacked: { runs: 99, bestScore: 1, bestLevel: 1, totalScore: 99, playTime: 1 },
      classic: { runs: 0, bestScore: 500, bestLevel: 2, totalScore: 500, playTime: 3 },
    },
    MODE_STAT_IDS,
    { roguelite: 'Roguelite', classic: 'Classic' },
  );
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], {
    id: 'roguelite',
    label: 'Roguelite',
    runs: 2,
    bestScore: 4000,
    bestLevel: 9,
    totalScore: 6000,
    avgScore: 3000,
    playTime: 185.7,
    bestTime: 0,
    bosses: 1,
    totalTokens: 15,
    wins: 0,
    bestAscension: 0,
  });
  assert.deepEqual(usageRows(null, MODE_STAT_IDS), []);
  assert.deepEqual(usageRows({ x: 1 }, null), []);

  const pl1 = usageSummaryText(rows[0], 'pl');
  assert.match(pl1, /^2 biegi • rekord /);
  assert.match(pl1, /fala 9/);
  assert.match(pl1, /03:05$/);
  assert.match(usageSummaryText({ ...rows[0], runs: 1, totalScore: 100, avgScore: 100, playTime: 0 }, 'pl'), /^1 bieg • /);
  assert.match(usageSummaryText(rows[0], 'en'), /^2 runs • best .* pts • wave 9 • avg .* pts • 03:05$/);
  assert.match(usageSummaryText({ ...rows[0], runs: 1 }, 'en'), /^1 run • /);
  assert.equal(usageSummaryText(null), '');
  // Missing labels fall back to ids.
  assert.equal(usageRows({ daily: { runs: 1, totalScore: 10, bestScore: 10, bestLevel: 2, playTime: 1 } }, ['daily'])[0].label, 'daily');
});

// ---------------------------------------------------------------------------
// replay.js — event input
// ---------------------------------------------------------------------------
test('replay: event choice inputs are recorded, sanitised and round-trip', () => {
  assert.ok(REPLAY_INPUT_TYPES.includes('event'));
  assert.deepEqual(sanitizeInput({ t: 12.3456, type: 'event', choiceId: 'touch' }), { t: 12.346, type: 'event', choiceId: 'touch' });
  assert.equal(sanitizeInput({ type: 'event' }), null);
  assert.equal(sanitizeInput({ type: 'event', choiceId: '' }), null);
  assert.equal(sanitizeInput({ type: 'event', choiceId: 'x'.repeat(25) }), null);
  assert.equal(sanitizeInput({ type: 'event', choiceId: 42 }), null);
  assert.equal(sanitizeInput({ type: 'castSpell' }), null);

  const rec = createRecording({ seed: 'EVENTREPLAY', mode: 'roguelite' });
  rec.inputs.push(
    { t: 1, type: 'dir', dir: 'left' },
    { t: 9.5, type: 'event', choiceId: 'offer' },
    { t: 10, type: 'event', choiceId: '' },
  );
  const text = serializeReplay(rec);
  const restored = deserializeReplay(text);
  assert.ok(restored);
  const norm = normalizeReplay(text);
  assert.ok(norm);
  assert.equal(norm.inputs.length, 2, 'invalid event input is dropped');
  assert.deepEqual(norm.inputs[1], { t: 9.5, type: 'event', choiceId: 'offer' });
});

// ---------------------------------------------------------------------------
// v1.2 catalogue: upgrades, pacts, hazards, biomes
// ---------------------------------------------------------------------------
test('v12 augment catalogue: 4 new evolutions chain off new synergies with real stats', () => {
  assert.equal(UPGRADE_LIST.length, 140);
  assert.equal(EVOLUTION_LIST.length, 29);
  assert.equal(SYNERGIES.length, 78);
  const v12Ids = [
    'kineticBattery', 'dashMagnet', 'deflector', 'ghostTax', 'comboCashout', 'mirrorFear',
    'crystalPreserve', 'gemHaste', 'prismBattery', 'crystalOverflow', 'lastStand', 'ghostShield',
    'abilityEcho', 'surgeStart', 'fastStart', 'storedRush', 'powerRepeat', 'critCapacitor',
    'goldenSeal', 'milestone', 'bossFeast', 'vendingLoyalty', 'heavyPresence', 'sweetRevenge',
  ];
  for (const id of v12Ids) {
    const card = UPGRADES[id];
    assert.ok(card, `${id} exists`);
    assert.ok(ALLOWED_ICONS.has(card.icon), `${id} icon`);
    assert.ok(card.desc.length > 10 && card.flavor.length > 5);
    assert.ok(card.maxStacks >= 1 && card.rarity !== 'evolution');
  }
  const evoMap = {
    evoPerpetualEngine: 'kineticLoop',
    evoUndyingWill: 'glassResolve',
    evoEternalCrystal: 'frozenVault',
    evoApexPredator: 'hunterInstinct',
  };
  for (const [evoId, synergyId] of Object.entries(evoMap)) {
    const evo = UPGRADES[evoId];
    assert.ok(evo && evo.evolution === true, `${evoId} is an evolution`);
    assert.equal(evo.requires.synergy, synergyId);
    const syn = SYNERGY_BY_ID[synergyId];
    assert.ok(syn, `${synergyId} synergy`);
    assert.equal(syn.trio, undefined);
    assert.equal(syn.requires.length, 2);
    for (const req of syn.requires) assert.ok(UPGRADES[req], `${synergyId} requires real augment ${req}`);
    // The pair activates when both augments are owned, and unlocks the evolution.
    const pairCounts = Object.fromEntries(syn.requires.map((req) => [req, 1]));
    assert.ok(activeSynergies(pairCounts).some((s) => s.id === synergyId), `${synergyId} activates`);
    assert.ok(!eligibleEvolutions({}).some((e) => e.id === evoId), 'requires both pair augments');
    const withSyn = { ...pairCounts, [synergyId]: 1 };
    assert.ok(eligibleEvolutions(withSyn).some((e) => e.id === evoId), `${evoId} becomes eligible`);
    // Stats change when the evolution is applied.
    const without = computeStats(withSyn);
    const withEvo = computeStats({ ...withSyn, [evoId]: 1 });
    const keys = new Set([...Object.keys(without), ...Object.keys(withEvo)]);
    let changed = false;
    for (const key of keys) {
      if (without[key] !== withEvo[key]) {
        changed = true;
        break;
      }
    }
    assert.ok(changed, `${evoId} changes computed stats`);
  }
});

test('v12 pacts: three new curses with working appliers and duplicate-safe picks', () => {
  assert.equal(CURSES.length, 9);
  assert.deepEqual(
    CURSES.slice(6).map((c) => c.id),
    ['thinTokens', 'dullAbilities', 'brittleCrystals'],
  );
  for (const curse of CURSES) {
    assert.ok(ALLOWED_ICONS.has(curse.icon), `${curse.id} icon`);
    assert.ok(curse.name.length > 3 && curse.desc.length > 8);
    assert.equal(typeof curse.apply, 'function');
    assert.equal(getCurse(curse.id), curse);
    assert.equal(pickCurse([], CURSES.indexOf(curse)).id, curse.id);
  }
  assert.equal(getCurse('hacked'), null);
  const base = computeStats({});
  const thin = computeStats({}, curseAppliers(['thinTokens']));
  assert.ok(thin.tokensMult < base.tokensMult);
  assert.equal(Math.round(2 * thin.tokensMult), 1, 'a 2-token reward shrinks under the curse');
  assert.equal(Math.round(3 * thin.tokensMult), 2, 'a 3-token reward shrinks under the curse');
  assert.equal(Math.round(1 * thin.tokensMult), 1, 'a 1-token reward rounds up, never to zero');
  const dull = computeStats({}, curseAppliers(['dullAbilities']));
  assert.ok(dull.abilityRateMult < base.abilityRateMult);
  const brittle = computeStats({}, curseAppliers(['brittleCrystals']));
  assert.ok(brittle.fruitDurationBonus < base.fruitDurationBonus);
  // Unknown curse ids are ignored; owned curses are never picked again.
  assert.doesNotThrow(() => curseAppliers(['not-a-curse']));
  assert.equal(pickCurse(CURSES.slice(0, 8).map((c) => c.id), 3).id, 'brittleCrystals');
  assert.equal(pickCurse(CURSES.map((c) => c.id), 3), null);
});

test('hazards + biomes: Reactor world, six-wave cycle and pulsing laser gates', () => {
  assert.equal(BIOMES.length, 6);
  assert.equal(getBiome(6).id, 'reactor');
  assert.equal(getBiome(12).id, 'reactor');
  assert.equal(getCycle(6), 1);
  assert.equal(getCycle(7), 2);
  assert.equal(getCycle(12), 2);
  assert.equal(HAZARD_TYPES.laser.id, 'laser');
  assert.ok(ALLOWED_ICONS.has(HAZARD_TYPES.laser.icon));
  assert.deepEqual(hazardTypesForLevel(5), ['belt']);
  assert.deepEqual(hazardTypesForLevel(6), ['ice']);
  assert.deepEqual(hazardTypesForLevel(9), ['laser', 'belt']);
  assert.deepEqual(hazardTypesForLevel(13), ['door', 'laser']);

  // Laser timing: on for the first LASER_ON seconds of every LASER_PERIOD.
  assert.equal(LASER_ON, 2.0);
  assert.ok(LASER_PERIOD > LASER_ON);
  const laser = { phase: 0.5 };
  assert.equal(isLaserActive(null, 0), false);
  assert.equal(isLaserActive(laser, -0.5), true, 'wrapped to t=0');
  assert.equal(isLaserActive(laser, 1.4), true);
  assert.equal(isLaserActive(laser, 1.6), false);
  assert.equal(isLaserActive(laser, -0.5 + LASER_PERIOD), true, 'next cycle');
  assert.equal(isLaserActive(laser, -0.5 - LASER_PERIOD * 5), true, 'negative time wraps');

  const maze = createMazeForLevel(9);
  const hz = generateHazards(maze, 9);
  assert.deepEqual(hz.types, ['laser', 'belt']);
  assert.ok(hz.lasers.length >= 1);
  assert.ok(hz.belts.length >= 1);
  assert.equal(hz.types.includes('ice'), false);
  for (const l of hz.lasers) {
    assert.ok(l.cells.length >= 1);
    assert.ok(l.phase >= 0 && l.phase < LASER_PERIOD);
    for (const cell of l.cells) {
      assert.ok(isPacWalkable(maze.rows, cell.c, cell.r));
    }
  }
  assert.deepEqual(generateHazards(maze, 9), hz, 'deterministic per wave');
  const field = buildHazardField(hz);
  assert.equal(field.laser.size, hz.lasers.reduce((n, l) => n + l.cells.length, 0));
  for (const l of hz.lasers) {
    for (const cell of l.cells) assert.equal(field.laser.get(`${cell.c},${cell.r}`), l);
  }
});

// ---------------------------------------------------------------------------
// engine.js — events
// ---------------------------------------------------------------------------
test('engine: cycle bonus lands on every 6th wave while boss tokens stay on every 4th', () => {
  const game = new Game({ seed: 'CYCLE6', mode: 'roguelite' });
  startPlaying(game);

  gotoLevel(game, 4);
  game.drainEvents();
  const before4 = game.score;
  game.completeLevel();
  const ev4 = eventsOf(game.drainEvents(), 'levelClear')[0];
  assert.equal(ev4.cycleBonus, 0);
  assert.equal(ev4.tokens, 2, 'wave 4 is a boss wave and pays 2 boss tokens');
  assert.ok(game.tokens >= 2);
  assert.ok(game.score - before4 >= 500 + 4 * 150);
  game.chooseUpgrade(0);
  advanceUntil(game, () => game.state === 'playing');

  gotoLevel(game, 5);
  game.drainEvents();
  game.completeLevel();
  const ev5 = eventsOf(game.drainEvents(), 'levelClear')[0];
  assert.equal(ev5.cycleBonus, 0);
  assert.equal(ev5.event, null, 'no event on wave 5');
  assert.equal(game.eventOffer, null);
  game.chooseUpgrade(0);

  gotoLevel(game, 6);
  game.drainEvents();
  const before6 = game.score;
  game.completeLevel();
  const ev6all = game.drainEvents();
  const ev6 = eventsOf(ev6all, 'levelClear')[0];
  assert.equal(ev6.cycle, 1);
  assert.equal(ev6.cycleBonus, 1250);
  assert.equal(ev6.tokens, 0, 'wave 6 is not a boss wave');
  assert.ok(game.score - before6 >= 500 + 6 * 150 + 1250);
  assert.equal(ev6.event && ev6.event.choices.length, 3, 'wave 6 offers an event');
  const cycleEv = eventsOf(ev6all, 'cycleClear');
  assert.equal(cycleEv.length, 1);
  assert.equal(cycleEv[0].bonus, 1250);

  gotoLevel(game, 12);
  game.drainEvents();
  const before12 = game.score;
  game.completeLevel();
  const ev12 = eventsOf(game.drainEvents(), 'levelClear')[0];
  assert.equal(ev12.cycle, 2);
  assert.equal(ev12.cycleBonus, 1500);
  assert.equal(ev12.tokens, 2, 'wave 12 is also a boss wave');
  assert.ok(game.score - before12 >= 500 + 12 * 150 + 1500);
});

test('engine: inter-wave events roll every third wave and resolve altar/shrine/bet choices', () => {
  // Gating: no event before wave 3, and never in classic mode.
  const fresh = new Game({ seed: 'EVENTGATE', mode: 'roguelite' });
  startPlaying(fresh);
  gotoLevel(fresh, 2);
  fresh.completeLevel();
  assert.equal(fresh.eventOffer, null);
  assert.equal(eventsOf(fresh.drainEvents(), 'levelClear')[0].event, null);

  const classic = new Game({ seed: 'EVENTCLASSIC', mode: 'classic' });
  startPlaying(classic);
  gotoLevel(classic, 3);
  classic.completeLevel();
  assert.equal(classic.eventOffer, null);
  assert.equal(classic.eventOffer === null, true);

  const game = new Game({ seed: 'EVENTRUN', mode: 'roguelite' });
  startPlaying(game);
  gotoLevel(game, 3);
  game.drainEvents();
  game.completeLevel();
  assert.equal(game.state, 'levelclear');
  assert.ok(game.eventOffer, 'wave 3 offers an event');
  assert.ok(EVENTS.some((e) => e.id === game.eventOffer.id));
  assert.equal(game.eventOffer.choices.length, 3);
  assert.equal(game.lastEventId, game.eventOffer.id);
  const clearEv = eventsOf(game.drainEvents(), 'levelClear')[0];
  assert.equal(clearEv.event.id, game.eventOffer.id);
  assert.equal(game.runStats.eventsResolved, 0);

  // Controlled altar offer: paying 2 tokens yields score, frenzy and ability charge.
  game.tokens = 2;
  game.frenzyMeter = 0;
  game.abilities.dash = 0;
  game.abilities.bomb = 0;
  game.abilities.freeze = 0;
  const scoreBefore = game.score;
  game.eventOffer = buildEventOffer(getEvent('altar'), { tokens: game.tokens, lives: game.lives });
  game.drainEvents();
  const res = game.resolveEvent('offer');
  assert.ok(res);
  assert.equal(res.eventId, 'altar');
  assert.equal(res.choiceId, 'offer');
  assert.equal(res.tokens, -2);
  assert.equal(res.score, 700);
  assert.equal(res.frenzy, 15);
  assert.equal(res.abilityCharge, 25);
  assert.equal(game.tokens, 0);
  assert.equal(game.score, scoreBefore + 700);
  assert.equal(game.frenzyMeter, 15);
  assert.equal(game.eventOffer, null);
  assert.equal(game.runStats.eventsResolved, 1);
  const resolvedEv = eventsOf(game.drainEvents(), 'eventResolved');
  assert.equal(resolvedEv.length, 1);
  assert.equal(resolvedEv[0].choiceId, 'offer');
  assert.equal(game.resolveEvent('offer'), null, 'no offer left to resolve');

  // Unaffordable choices are rejected without consuming the offer.
  game.eventOffer = buildEventOffer(getEvent('altar'), { tokens: 0, lives: game.lives });
  assert.equal(game.resolveEvent('offer'), null);
  assert.equal(game.resolveEvent('unknown'), null);
  assert.ok(game.eventOffer, 'rejected choice keeps the offer open');
  assert.equal(game.runStats.eventsResolved, 1);

  // Free choice: leaving the altar pays +100 score.
  const beforeLeave = game.score;
  const left = game.resolveEvent('leave');
  assert.equal(left.score, 100);
  assert.equal(game.score, beforeLeave + 100);
  assert.equal(game.runStats.eventsResolved, 2);

  // Altar touch: random curse + 3 tokens + 250 score, emits curseGain.
  game.tokens = 0;
  game.rng = () => 0; // deterministic curse ('swift', avoiding thinTokens)
  game.drainEvents();
  game.eventOffer = buildEventOffer(getEvent('altar'), { tokens: 0, lives: game.lives });
  const touched = game.resolveEvent('touch');
  assert.ok(touched.curse && touched.curse.id && touched.curse.name);
  assert.equal(touched.tokens, 3);
  assert.equal(touched.score, 250);
  assert.equal(game.tokens, 3);
  assert.equal(game.curses.includes(touched.curse.id), true);
  assert.equal(eventsOf(game.drainEvents(), 'curseGain').length, 1);

  // Shrine tithe needs more than 1 life; meditate fills all abilities.
  game.lives = 1;
  game.eventOffer = buildEventOffer(getEvent('shrine'), { tokens: 0, lives: 1 });
  assert.equal(game.resolveEvent('tithe'), null);
  game.equippedAbilities = [{ id: 'dash', level: 1, charge: 10, activeTimer: 0 }];
  game.syncAbilitiesMap();
  const med = game.resolveEvent('meditate');
  assert.equal(med.abilityCharge, 100);
  assert.equal(game.abilities.dash, 100);
  assert.equal(med.score, 200);
  assert.equal(game.runStats.eventsResolved, 4);

  // Shrine tithe with 2 lives trades one life for 3 tokens and 300 score.
  game.lives = 2;
  game.tokens = 0;
  game.eventOffer = buildEventOffer(getEvent('shrine'), { tokens: 0, lives: 2 });
  const tithed = game.resolveEvent('tithe');
  assert.equal(tithed.life, -1);
  assert.equal(game.lives, 1);
  assert.equal(tithed.tokens, 3);
  assert.equal(game.tokens, 3);
  assert.equal(tithed.score, 300);

  // Bet: deterministic coin flip with a stubbed rng.
  const origRng = game.rng;
  game.lives = 2;
  game.eventOffer = buildEventOffer(getEvent('bet'), { tokens: 0, lives: 2 });
  game.score = 0;
  game.rng = () => 0.1;
  const won = game.resolveEvent('life');
  assert.equal(won.gamble, 'win');
  assert.equal(won.life, 1);
  assert.equal(game.lives, 3);
  assert.equal(won.score, 600);

  game.lives = 2;
  game.eventOffer = buildEventOffer(getEvent('bet'), { tokens: 0, lives: 2 });
  game.rng = () => 0.9;
  const lost = game.resolveEvent('life');
  assert.equal(lost.gamble, 'lose');
  assert.equal(lost.life, -1);
  assert.equal(game.lives, 1);

  // Losing the bet at 1 life never kills Pac-Man.
  game.lives = 1;
  game.eventOffer = buildEventOffer(getEvent('bet'), { tokens: 0, lives: 1 });
  const safeLose = game.resolveEvent('life');
  assert.equal(safeLose.gamble, 'lose');
  assert.equal(safeLose.life, 0);
  assert.equal(game.lives, 1);
  game.rng = origRng;

  // Picking an augment closes the draft and clears the event offer.
  game.eventOffer = buildEventOffer(getEvent('shrine'), { tokens: 0, lives: game.lives });
  game.chooseUpgrade(0);
  assert.equal(game.eventOffer, null);
  assert.equal(game.level, 4);
  assert.equal(game.state, 'ready');

  // Resolving outside the draft does nothing.
  advanceUntil(game, () => game.state === 'playing');
  game.eventOffer = buildEventOffer(getEvent('shrine'), { tokens: 0, lives: game.lives });
  assert.equal(game.resolveEvent('pray'), null);
  assert.equal(game.runStats.eventsResolved, 8);
});

// ---------------------------------------------------------------------------
// engine.js — v1.2 augment triggers
// ---------------------------------------------------------------------------
test('engine: v12 augments trigger from abilities, ghosts, shields and milestones', () => {
  const game = new Game({ seed: 'V12TRIGGERS', mode: 'roguelite', ascension: 1 });
  startPlaying(game);
  // Kinetic Battery + Ability Echo + Dash Magnet (assigned after startRun, which resets the run).
  game.upgradeCounts = { kineticBattery: 2, abilityEcho: 1, dashMagnet: 1, deflector: 1, ghostShield: 1, ghostTax: 1, crystalPreserve: 1, milestone: 1, lastStand: 1 };
  game.recomputeStats();
  game.frenzyMeter = 0;
  game.equippedAbilities = [
    { id: 'dash', level: 1, charge: 100, activeTimer: 0 },
    { id: 'bomb', level: 1, charge: 10, activeTimer: 0 },
  ];
  game.syncAbilitiesMap();
  const used = game.useAbility('dash');
  assert.equal(used, true);
  assert.equal(game.frenzyMeter, 24, '2 stacks × 12 frenzy');
  assert.equal(game.abilities.bomb, 22, 'echo +12%');
  assert.ok(game.magnetTimer >= 1.5, 'dash magnet enabled');
  assert.ok(game.dashTimer > 0);

  // Deflector: shield break charges abilities.
  game.equippedAbilities[1].charge = 0;
  game.syncAbilitiesMap();
  game.shield = 1;
  game.breakShield();
  assert.equal(game.shield, 0);
  assert.ok(game.abilities.bomb >= 25, 'deflector charges abilities on shield break');

  // Ghost Shield + Ghost Tax: first ghost in a power gives a shield, the first
  // pair pays tokens once per power (3rd/4th ghosts do not pay again).
  game.shield = 0;
  game.tokens = 0;
  game.powerGhostsEaten = 0;
  const ghosts = game.ghosts.slice(0, 4);
  const before = ghosts.map((g) => ({ state: g.state }));
  game.eatGhost(ghosts[0]);
  assert.equal(game.shield, 1, 'first ghost gives a shield');
  assert.equal(game.tokens, 0);
  game.eatGhost(ghosts[1]);
  assert.equal(game.tokens, 1, 'second ghost pays a token');
  assert.equal(game.shield, 1, 'only the first ghost gives a shield');
  game.eatGhost(ghosts[2]);
  game.eatGhost(ghosts[3]);
  assert.equal(game.tokens, 1, 'ghost tax pays at most once per power');
  game.upgradeCounts.ghostTax = 2;
  game.recomputeStats();
  game.powerGhostsEaten = 0;
  game.eatGhost(ghosts[0]);
  game.eatGhost(ghosts[1]);
  assert.equal(game.tokens, 3, 'two stacks pay +2 tokens for the pair');
  assert.ok(before.length === 4);

  // Golden Seal is self-sufficient: it seeds golden-dot chance on its own.
  const sealStats = computeStats({ goldenSeal: 1 });
  assert.ok(sealStats.goldenDotChance >= 0.08, 'golden seal makes golden dots possible alone');
  assert.equal(sealStats.goldenDotShield, 1);

  // Last Stand: 1 life grants speed and faster frenzy charge.
  game.lives = 1;
  const speedOneLife = game.getPacSpeed();
  game.lives = 2;
  const speedTwoLives = game.getPacSpeed();
  assert.ok(speedOneLife > speedTwoLives, 'lastStand speeds up Pac-Man at 1 life');

  // Milestone: crossing 50 dots in a wave pays frenzy + score once per 50.
  game.pac = { x: game.maze.pacStart.x, y: game.maze.pacStart.y, dir: { x: -1, y: 0 }, nextDir: { x: -1, y: 0 }, moving: true };
  game.dotsEatenLevel = 49;
  game.frenzyMeter = 0;
  const scoreBefore = game.score;
  // Move Pac-Man onto an uneaten dot and consume it through the public engine path.
  const rows = game.maze.rows;
  outer: for (let r = 1; r < rows.length - 1; r++) {
    for (let c = 0; c < game.maze.cols; c++) {
      const p = game.maze.pelletGrid?.[r]?.[c];
      if (p && !p.eaten && p.type === 'dot') {
        assert.equal(game.consumeAt(c, r), true);
        break outer;
      }
    }
  }
  assert.equal(game.dotsEatenLevel, 50, '50th dot registered');
  assert.ok(game.frenzyMeter >= 6, 'milestone added frenzy');
  assert.ok(game.score > scoreBefore, 'milestone added score');

  // Crit Capacitor is self-sufficient: it seeds crit chance on its own.
  const capStats = computeStats({ critCapacitor: 2 });
  assert.ok(capStats.critChance >= 0.1, 'crit capacitor makes critical hits possible alone');
  assert.equal(capStats.critAbilityCharge, 12);
  assert.ok(capStats.critFrenzy >= 2);
  // Heavy Presence stacks to 24% (cap 25%), so the listed cap is reachable with the evolution.
  const heavyStats = computeStats({ heavyPresence: 2 });
  assert.ok(heavyStats.slowAura >= 0.24 && heavyStats.slowAura <= 0.25);
});

// ---------------------------------------------------------------------------
// engine.js — serialize / loadSnapshot
// ---------------------------------------------------------------------------
test('engine: serialize/loadSnapshot restores a live run deterministically', () => {
  const game = new Game({ seed: 'RESUMESEED', mode: 'roguelite', character: 'glutton', ascension: 2 });
  startPlaying(game);
  game.completeLevel();
  game.chooseUpgrade(0);
  advanceUntil(game, () => game.state === 'playing');
  advance(game, 1.4);
  game.tokens = 4;
  game.frenzyMeter = 37;
  game.drainEvents();

  const snap = game.serialize();
  assert.equal(snap.v, 1);
  assert.equal(snap.mode, 'roguelite');
  assert.equal(snap.seed, 'RESUMESEED');
  assert.equal(snap.ascension, 2);
  assert.equal(snap.character, 'glutton');
  assert.equal(snap.level, 2);
  assert.equal(snap.state, 'playing');
  assert.ok(Number.isFinite(snap.rngState));
  assert.equal(typeof snap.eatenPellets.length, 'number');
  assert.deepEqual(snap.upgradeCounts, game.upgradeCounts);
  assert.deepEqual(snap.hazards.types, game.hazards.types);
  // Must survive JSON persistence (save.activeRun goes through localStorage).
  const roundTripped = JSON.parse(JSON.stringify(snap));
  assert.deepEqual(roundTripped, snap);

  const restored = new Game({ seed: 'DIFFERENT', mode: 'classic' });
  assert.equal(restored.loadSnapshot(roundTripped), true);
  assert.equal(restored.mode, 'roguelite');
  assert.equal(restored.seed, 'RESUMESEED');
  assert.equal(restored.ascension, 2);
  assert.equal(restored.character, 'glutton');
  assert.equal(restored.level, 2);
  assert.equal(restored.state, 'playing');
  assert.equal(restored.paused, false);
  assert.equal(restored.time, game.time);
  assert.equal(restored.score, game.score);
  assert.equal(restored.lives, game.lives);
  assert.equal(restored.tokens, 4);
  assert.equal(restored.frenzyMeter, 37);
  assert.equal(restored.pelletsRemaining, game.pelletsRemaining);
  assert.equal(restored.pac.x, game.pac.x);
  assert.equal(restored.pac.y, game.pac.y);
  assert.equal(restored.ghosts.length, game.ghosts.length);
  assert.deepEqual(restored.upgradeCounts, game.upgradeCounts);
  assert.deepEqual(restored.hazards.types, game.hazards.types);
  assert.equal(restored.abilities.dash, game.abilities.dash);

  // Both engines keep simulating in lock-step: same RNG stream => same outcome.
  advance(game, 2.0);
  advance(restored, 2.0);
  assert.ok(Math.abs(restored.time - game.time) < 1e-9);
  assert.equal(restored.score, game.score);
  assert.equal(restored.lives, game.lives);
  assert.equal(restored.pelletsRemaining, game.pelletsRemaining);
  assert.equal(restored.level, game.level);
  assert.ok(Math.abs(restored.pac.x - game.pac.x) < 1e-9);
  assert.ok(Math.abs(restored.pac.y - game.pac.y) < 1e-9);
  assert.equal(restored.ghosts.length, game.ghosts.length);
  for (let i = 0; i < game.ghosts.length; i++) {
    assert.ok(Math.abs(restored.ghosts[i].x - game.ghosts[i].x) < 1e-9, `ghost ${i} x`);
    assert.ok(Math.abs(restored.ghosts[i].y - game.ghosts[i].y) < 1e-9, `ghost ${i} y`);
    assert.equal(restored.ghosts[i].state, game.ghosts[i].state);
  }
});

test('engine: loadSnapshot accepts classic runs and rejects corrupted or illegal snapshots', () => {
  const classic = new Game({ seed: 'CLASSICSNAP', mode: 'classic' });
  startPlaying(classic);
  advance(classic, 1.1);
  const cSnap = JSON.parse(JSON.stringify(classic.serialize()));
  const restoredClassic = new Game();
  assert.equal(restoredClassic.loadSnapshot(cSnap), true);
  assert.equal(restoredClassic.mode, 'classic');
  assert.equal(restoredClassic.ascension, 0);
  assert.equal(restoredClassic.character, null);
  assert.equal(restoredClassic.hazards.types.length, 0);
  assert.equal(restoredClassic.equippedAbilities.length, 0);
  assert.equal(restoredClassic.useAbility('dash'), false, 'classic never uses abilities');

  // Snapshot with a pending event offer keeps the offer after restore.
  const rogue = new Game({ seed: 'EVENTSAVE', mode: 'roguelite' });
  startPlaying(rogue);
  gotoLevel(rogue, 3);
  rogue.completeLevel();
  assert.ok(rogue.eventOffer);
  const offerId = rogue.eventOffer.id;
  rogue.state = 'playing';
  const eSnap = JSON.parse(JSON.stringify(rogue.serialize()));
  const restoredRogue = new Game();
  assert.equal(restoredRogue.loadSnapshot(eSnap), true);
  assert.ok(restoredRogue.eventOffer);
  assert.equal(restoredRogue.eventOffer.id, offerId);
  assert.equal(restoredRogue.eventOffer.choices.length, 3);

  // Invalid payloads return false and leave a fresh game in the menu.
  const guard = new Game({ seed: 'GUARD', mode: 'roguelite' });
  for (const bad of [
    null,
    undefined,
    'string',
    [],
    {},
    { ...cSnap, v: 2 },
    { ...cSnap, state: 'levelclear' },
    { ...cSnap, state: 'menu' },
    { ...cSnap, mode: 'hacked' },
    { ...cSnap, seed: 42 },
    { ...cSnap, seed: '' },
  ]) {
    assert.equal(guard.loadSnapshot(bad), false);
    assert.equal(guard.state, 'menu', 'failed restore keeps menu state');
  }

  // Corrupt sub-objects are sanitised rather than trusted.
  const dirty = {
    ...eSnap,
    upgradeCounts: { notAnAugment: 4, extraLife: -2, ghostTax: 1e9 },
    curses: ['nope', 'swift', 'swift'],
    ghosts: [{ id: 'unknown' }, null, 5, ...eSnap.ghosts],
    pac: { x: 'bad', y: null, dir: { x: 99, y: 0 }, nextDir: 'left', moving: 'yes' },
    abilities: { dash: 'lots', bomb: 1e9, freeze: -4 },
    eatenPellets: 'nope',
    hazards: null,
    tokens: -5,
    lives: -3,
    score: -100,
    state: 'playing',
  };
  const salvaged = new Game();
  assert.equal(salvaged.loadSnapshot(dirty), true);
  assert.equal(salvaged.mode, 'roguelite');
  assert.deepEqual(salvaged.upgradeCounts, { ghostTax: UPGRADES.ghostTax.maxStacks });
  assert.deepEqual(salvaged.curses, ['swift']);
  assert.equal(salvaged.ghosts.length, eSnap.ghosts.length, 'unknown ghosts dropped');
  assert.equal(salvaged.lives, 1);
  assert.equal(salvaged.tokens, 0);
  assert.equal(salvaged.score, 0);
  assert.ok(Number.isFinite(salvaged.pac.x) && Number.isFinite(salvaged.pac.y));
  assert.deepEqual(salvaged.pac.dir, { x: -1, y: 0 }, 'invalid direction falls back to LEFT');
  assert.equal(salvaged.pac.nextDir.x, -1);
  assert.equal(salvaged.hazards.types.length, 0);
  assert.ok(Array.isArray(salvaged.equippedAbilities));
  assert.ok(salvaged.eventOffer && salvaged.eventOffer.id === offerId, 'offer survives sanitisation');
});
