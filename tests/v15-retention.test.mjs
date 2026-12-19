// v1.5 retention, meta-progression, codex, streaks, capsules & trail cosmetics tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultSave,
  normalizeSave,
  computeDailyStreak,
  recordWeeklyRun,
  recordCodexProgress,
  getCodexCount,
  getCodexSummary,
  recordRunStats,
  CHARACTERS,
  CHARACTER_IDS,
  ACHIEVEMENTS,
  evaluateAchievements,
  getAchievementProgress,
  refreshUnlockedCharacters,
  BOUNTY_DEFS,
  evaluateBounties,
  getCapsuleMasteryCount,
} from '../src/meta.js';
import {
  COSMETICS,
  COSMETIC_CATEGORIES,
  COSMETIC_PALETTE_COLORS,
  TRAIL_STYLES,
  DEFAULT_EQUIPPED,
  normalizeCosmetics,
  buyCosmetic,
  equipCosmetic,
  cosmeticSparksForRun,
} from '../src/cosmetics.js';
import {
  hasAffordableCosmetic,
  nextAffordableCosmetic,
  nextGoalCosmetic,
  closestAchievements,
  buildPostRunGoals,
  bountyCardViews,
} from '../src/ui/retention-view.js';
import {
  usageRows,
  usageSummaryText,
  weeklyHistoryRows,
  dailyStreakSummary,
  codexSummaryRows,
  codexGridItems,
} from '../src/ui/stats-view.js';

test('v15 daily: sanitizeDaily preserves time and character; streak computes accurately', () => {
  const raw = {
    daily: {
      '2026-12-16': { score: 1200, level: 4, time: 112.5, character: 'glutton' },
      '2026-12-17': { score: 2400, level: 6, time: 165.2, character: 'classic' },
      '2026-12-19': { score: 3100, level: 7, time: 198.0, character: 'engineer' },
      bad: { score: 999 },
    },
  };
  const save = normalizeSave(raw);
  assert.equal(save.daily['2026-12-16'].time, 112.5);
  assert.equal(save.daily['2026-12-16'].character, 'glutton');
  assert.equal(save.daily['2026-12-19'].time, 198.0);
  assert.equal(save.daily['2026-12-19'].character, 'engineer');
  assert.equal(save.daily.bad, undefined);

  assert.deepEqual(computeDailyStreak(save.daily, '2026-12-19'), { current: 1, best: 2, playedToday: true });
  assert.deepEqual(computeDailyStreak(save.daily, '2026-12-20'), { current: 1, best: 2, playedToday: false });
  assert.deepEqual(computeDailyStreak(save.daily, '2026-12-21'), { current: 0, best: 2, playedToday: false });
  assert.deepEqual(computeDailyStreak({}, '2026-12-19'), { current: 0, best: 0, playedToday: false });

  const sumPl = dailyStreakSummary({ current: 3, best: 5, playedToday: false }, 'pl');
  assert.match(sumPl.text, /3/);
  assert.match(sumPl.text, /gotowe na dziś/);
  const sumEn = dailyStreakSummary({ current: 3, best: 5, playedToday: true }, 'en');
  assert.match(sumEn.text, /played today/);
});

test('v15 weekly & bossrush bestTime tracking', () => {
  const save = defaultSave();
  recordWeeklyRun(save, 'W202651', { score: 4200, level: 8, time: 205, character: 'classic' });
  recordWeeklyRun(save, 'W202651', { score: 3900, level: 9, time: 190, character: 'glutton' });
  recordWeeklyRun(save, 'W202652', { score: 5100, level: 10, time: 230, character: 'engineer' });
  assert.equal(save.weekly.W202651.score, 4200);
  assert.equal(save.weekly.W202651.level, 9);
  assert.equal(save.weekly.W202651.runs, 2);
  assert.equal(save.weekly.W202651.character, 'classic');

  const norm = normalizeSave(save);
  const rows = weeklyHistoryRows(norm);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].week, 'W202652');

  recordRunStats(norm, { mode: 'bossrush', character: 'classic', score: 3000, level: 8, time: 145.5 });
  recordRunStats(norm, { mode: 'bossrush', character: 'classic', score: 3500, level: 12, time: 118.2 });
  recordRunStats(norm, { mode: 'bossrush', character: 'classic', score: 2000, level: 4, time: 200.0 });
  assert.equal(norm.modeStats.bossrush.bestTime, 118.2);
  const usage = usageRows(norm.modeStats, ['bossrush'], { bossrush: 'Boss Rush' });
  assert.match(usageSummaryText(usage[0], 'en'), /best time 01:58/);
  assert.match(usageSummaryText(usage[0], 'pl'), /naj\. czas 01:58/);
});

test('v15 codex: records unique discoveries and retroactively seeds from history', () => {
  const oldSave = normalizeSave({
    history: [
      { mode: 'roguelite', score: 1000, level: 3, augments: ['speed', 'magnet'] },
      { mode: 'roguelite', score: 2000, level: 5, augments: ['magnet', 'shield'] },
    ],
  });
  assert.deepEqual(oldSave.codex.augments.sort(), ['magnet', 'shield', 'speed']);
  assert.equal(getCodexCount(oldSave), 3);

  const res = recordCodexProgress(oldSave, {
    augments: ['speed', 'crit'],
    evolutions: ['evoSolarDynasty'],
    synergies: ['solarCycle'],
    bosses: ['overlord'],
    curses: ['swift'],
  });
  assert.equal(res.totalAdded, 5);
  assert.equal(getCodexCount(oldSave), 8);

  const res2 = recordCodexProgress(oldSave, { augments: ['crit'], bosses: ['overlord'] });
  assert.equal(res2.totalAdded, 0);

  const summary = getCodexSummary(oldSave, { augments: 140, evolutions: 29, synergies: 64, bosses: 4, curses: 12 });
  assert.equal(summary.discovered, 8);
  assert.equal(summary.categories.augments.count, 4);
  const rows = codexSummaryRows(summary, 'en');
  assert.equal(rows.length, 5);
  assert.equal(rows[0].label, 'Augments');
});

test('v15 capsules & achievements: collector/alchemist unlock and progress bars work', () => {
  assert.equal(CHARACTER_IDS.length, 6);
  assert.ok(CHARACTERS.collector && CHARACTERS.alchemist);
  const stats = { draftOptionsBonus: 0, periodicFreeReroll: 0, fruitDurationMult: 1, fruitCount: 0, crystalAbilityCharge: 0 };
  CHARACTERS.collector.apply(stats);
  CHARACTERS.alchemist.apply(stats);
  assert.equal(stats.draftOptionsBonus, 1);
  assert.equal(stats.periodicFreeReroll, 3);
  assert.ok(stats.fruitDurationMult > 1.3);
  assert.equal(stats.fruitCount, 1);
  assert.equal(stats.crystalAbilityCharge, 15);

  const save = defaultSave();
  save.stats.tokensSpent = 12;
  const prog = getAchievementProgress('tinkerer', save);
  assert.deepEqual(prog, { current: 12, target: 20, ratio: 0.6 });
  assert.equal(getAchievementProgress('firstGhost', save), null);

  const fresh = evaluateAchievements(save, {
    extra: { synergyCount: 3, codexTotal: 35, dailyStreak: 3 },
    game: { runStats: { eventsResolved: 4 } },
  });
  const ids = fresh.map((a) => a.id);
  assert.ok(ids.includes('synergySeeker'));
  assert.ok(ids.includes('codexScholar'));
  assert.ok(ids.includes('dailyStreak3'));
  assert.ok(ids.includes('eventExplorer'));
  refreshUnlockedCharacters(save);
  assert.ok(save.unlockedCharacters.includes('collector'));
  assert.ok(save.unlockedCharacters.includes('alchemist'));
  assert.equal(ACHIEVEMENTS.length, 24);
});

test('v15 cosmetics: trail category, canvas palette map, and equip flow', () => {
  assert.equal(COSMETIC_CATEGORIES.length, 4);
  assert.equal(COSMETICS.length, 18);
  assert.equal(DEFAULT_EQUIPPED.trail, 'trail-classic');
  assert.equal(Object.keys(COSMETIC_PALETTE_COLORS).length, 6);
  assert.equal(Object.keys(TRAIL_STYLES).length, 4);

  const save = defaultSave();
  save.sparks = 100;
  assert.equal(buyCosmetic(save, 'trail-comet').ok, true);
  assert.equal(equipCosmetic(save, 'trail-comet').equipped.trail, 'trail-comet');
  const norm = normalizeCosmetics(save.ownedCosmetics, save.equipped);
  assert.equal(norm.equipped.trail, 'trail-comet');
});

test('v15 retention-view: affordable badge, closest achievements, post-run goals', () => {
  const save = defaultSave();
  assert.equal(hasAffordableCosmetic(save), false);
  assert.equal(nextAffordableCosmetic(save), null);
  save.sparks = 60;
  assert.equal(hasAffordableCosmetic(save), true);
  assert.equal(nextAffordableCosmetic(save).id, 'ember');
  assert.equal(nextGoalCosmetic(save).affordable, true);

  save.stats.tokensSpent = 16;
  const closest = closestAchievements(save, 2);
  assert.equal(closest[0].id, 'tinkerer');
  assert.ok(closest[0].ratio >= 0.8);

  const goals = buildPostRunGoals({
    save,
    runScore: 4000,
    runWave: 5,
    prevBestScore: 5000,
    prevBestWave: 7,
    codexAdded: 3,
    lang: 'en',
  });
  assert.equal(goals.length, 4);
  assert.equal(goals[0].kind, 'codex');
  assert.equal(goals[1].kind, 'record');
  assert.equal(goals[2].kind, 'cosmetic');
  assert.equal(goals[3].kind, 'achievement');
});

test('v16 bounties, capsule mastery, endless sparks & codex grid', () => {
  assert.equal(BOUNTY_DEFS.length, 12);
  const save = defaultSave();
  assert.equal(save.bounties.length, 3);
  const views = bountyCardViews(save);
  assert.equal(views.length, 3);

  const beforeSparks = save.sparks;
  const res = evaluateBounties(save, {
    score: 15000,
    level: 6,
    stats: { ghosts: 10, bosses: 1, bossKills: 1, eventsResolved: 2, nearMisses: 3, fruits: 4, abilitiesUsed: 6, tokens: 10 },
    synergyCount: 2,
    cursesCount: 1,
  });
  assert.ok(res.completed.length >= 1);
  assert.ok(res.sparksEarned > 0);
  assert.equal(save.sparks, beforeSparks + res.sparksEarned);
  assert.equal(save.bounties.length, 3, 'bounties rotate back to 3 active slots');

  // Capsule mastery tracking (wins + bestAscension)
  recordRunStats(save, { mode: 'roguelite', character: 'classic', score: 8000, level: 12, time: 300, victory: true, ascension: 3 });
  assert.equal(save.charStats.classic.wins, 1);
  assert.equal(save.charStats.classic.bestAscension, 3);
  assert.deepEqual(getCapsuleMasteryCount(save), { mastered: 1, total: 6 });

  // Endless spark milestones
  const base15 = cosmeticSparksForRun({ score: 5000, level: 15, bosses: 3 });
  const m16 = cosmeticSparksForRun({ score: 5000, level: 16, bosses: 3 });
  const m20 = cosmeticSparksForRun({ score: 5000, level: 20, bosses: 3 });
  const m24 = cosmeticSparksForRun({ score: 5000, level: 24, bosses: 3 });
  assert.ok(m16 >= base15 + 15);
  assert.ok(m20 >= m16 + 10);
  assert.ok(m24 >= m20 + 15);

  // Interactive Codex discovery grid
  recordCodexProgress(save, { bosses: ['overlord'] });
  const grid = codexGridItems(save, [
    { id: 'overlord', name: 'Nadzorca', desc: 'Boss 1' },
    { id: 'harbinger', name: 'Harbinger', desc: 'Boss 2' },
  ], 'bosses');
  assert.equal(grid[0].discovered, true);
  assert.equal(grid[0].name, 'Nadzorca');
  assert.equal(grid[1].discovered, false);
  assert.equal(grid[1].name, '???');
});

test('v16.0 modes: precision & zen modeStats, spark multipliers and weekly medals', () => {
  const save = defaultSave();
  recordRunStats(save, { mode: 'precision', character: 'classic', score: 16000, level: 8, time: 180 });
  recordRunStats(save, { mode: 'zen', character: 'classic', score: 6000, level: 5, time: 210 });
  assert.equal(save.modeStats.precision.bestScore, 16000);
  assert.equal(save.modeStats.zen.bestScore, 6000);

  const rogue = cosmeticSparksForRun({ mode: 'roguelite', score: 5000, level: 5, bosses: 1 });
  const prec = cosmeticSparksForRun({ mode: 'precision', score: 5000, level: 5, bosses: 1 });
  const zen = cosmeticSparksForRun({ mode: 'zen', score: 5000, level: 5, bosses: 1 });
  assert.ok(prec > rogue, 'precision awards bonus sparks');
  assert.ok(zen < rogue, 'zen awards reduced sparks');

  recordWeeklyRun(save, 'W202651', { score: 31000, level: 12, time: 240, character: 'classic', medal: 'gold' });
  recordWeeklyRun(save, 'W202652', { score: 16000, level: 8, time: 190, character: 'glutton', medal: 'silver' });
  recordWeeklyRun(save, 'W202653', { score: 6000, level: 4, time: 120, character: 'engineer', medal: 'bronze' });
  const norm = normalizeSave(save);
  const rows = weeklyHistoryRows(norm);
  assert.equal(rows.find((r) => r.week === 'W202651').medal, 'gold');
  assert.equal(rows.find((r) => r.week === 'W202652').medal, 'silver');
  assert.equal(rows.find((r) => r.week === 'W202653').medal, 'bronze');
});

test('v1.7.0 accessibility settings: colorblind and uiScale defaults and sanitization', () => {
  const base = defaultSave();
  assert.equal(base.settings.colorblind, 'off');
  assert.equal(base.settings.uiScale, 100);

  const valid = normalizeSave({ settings: { colorblind: 'deuteranopia', uiScale: 115 } });
  assert.equal(valid.settings.colorblind, 'deuteranopia');
  assert.equal(valid.settings.uiScale, 115);

  const dirty = normalizeSave({ settings: { colorblind: 'invalid-mode', uiScale: 250 } });
  assert.equal(dirty.settings.colorblind, 'off');
  assert.equal(dirty.settings.uiScale, 100);
});
