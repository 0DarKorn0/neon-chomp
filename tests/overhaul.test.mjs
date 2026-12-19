// Tests for the roguelite overhaul: growing maze, ghost archetypes, bosses and
// elites, wave mutators, crystal effects, overdrives, revive and multi-shields.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/engine.js';
import { computeStats, activeSynergies } from '../src/upgrades.js';
import {
  COLS,
  ROWS,
  GHOST_ROSTER,
  FRENZY_CHARGE,
  FRUIT_DURATION,
  FRUIT_VALUES,
  SHIELD_HARD_CAP,
  INVULN_AFTER_SHIELD,
  DYING_TIME,
  PAC_BASE_SPEED,
  getGhostRoster,
  getBossVariant,
  isBossLevel,
  MAX_MAZE_RINGS,
} from '../src/constants.js';
import {
  createMazeForLevel,
  validateMaze,
  getMazeRings,
  getMazeDimensions,
  isPacWalkable,
  isGhostWalkable,
  ghostHomeFor,
} from '../src/maze.js';
import { FRUIT_TIERS } from '../src/biomes.js';
import { MUTATORS, getMutator } from '../src/mutators.js';
import { seededRng, startPlaying, advance, advanceUntil } from './helpers.mjs';

function withUpgrades(game, counts) {
  game.upgradeCounts = { ...counts };
  game.stats = computeStats(game.upgradeCounts);
  return game;
}

function placeGhostOnPac(game, ghost) {
  ghost.state = 'normal';
  ghost.x = game.pac.x;
  ghost.y = game.pac.y;
  ghost.dir = { x: 1, y: 0 };
  ghost.immunityPowerId = -1;
  ghost.waypoints = [];
}

function eventsOf(events, type) {
  return events.filter((e) => e.type === type);
}

function findDot(game) {
  for (let r = 0; r < game.maze.rowCount; r++) {
    for (let c = 0; c < game.maze.cols; c++) {
      const p = game.maze.pelletGrid[r]?.[c];
      if (p && !p.eaten && p.type === 'dot') return { c, r };
    }
  }
  throw new Error('no dot pellet found');
}

/** Finish the current wave and pick the first of the given explicit offers. */
function finishWaveWith(game, offers, id = offers[0]) {
  game.completeLevel();
  game.offers = [...offers];
  game.drainEvents();
  const picked = game.chooseUpgrade(id);
  assert.ok(picked, `expected to pick ${id}`);
  return picked;
}

// ---------------------------------------------------------------------------
// Growing maze
// ---------------------------------------------------------------------------
test('maze grows by a 3-tile ring at waves 9 and 17, capped at two rings', () => {
  assert.equal(MAX_MAZE_RINGS, 2);
  assert.equal(getMazeRings(1), 0);
  assert.equal(getMazeRings(8), 0);
  assert.equal(getMazeRings(9), 1);
  assert.equal(getMazeRings(16), 1);
  assert.equal(getMazeRings(17), 2);
  assert.equal(getMazeRings(250), 2, 'endless waves stay capped at the largest board');

  assert.deepEqual(getMazeDimensions(0), { rings: 0, cols: 28, rowCount: 31, pad: 0 });
  assert.deepEqual(getMazeDimensions(1), { rings: 1, cols: 34, rowCount: 37, pad: 3 });
  assert.deepEqual(getMazeDimensions(2), { rings: 2, cols: 40, rowCount: 43, pad: 6 });

  const base = createMazeForLevel(1);
  const ring1 = createMazeForLevel(9);
  const ring2 = createMazeForLevel(17);

  assert.equal(base.cols, COLS);
  assert.equal(base.rowCount, ROWS);
  assert.equal(base.rings, 0);
  assert.equal(ring1.rings, 1);
  assert.equal(ring1.cols, COLS + 6);
  assert.equal(ring1.rowCount, ROWS + 6);
  assert.equal(ring2.rings, 2);
  assert.equal(ring2.cols, COLS + 12);
  assert.equal(ring2.rowCount, ROWS + 12);

  // Every ring adds a valid, connected board with more pellets.
  for (const maze of [base, ring1, ring2]) {
    assert.deepEqual(validateMaze(maze.rows), []);
    assert.equal(maze.totalPellets, maze.totalDots + maze.totalPower);
    assert.ok(maze.totalPellets > 200);
    assert.ok(isPacWalkable(maze.rows, Math.floor(maze.pacStart.x), maze.pacStart.y));
    assert.ok(maze.fruitSpot.x > 0 && maze.fruitSpot.x < maze.cols - 1);
    assert.ok(maze.fruitSpot.y > 0 && maze.fruitSpot.y < maze.rowCount - 1);
    assert.equal(maze.centerX, 13.5 + 3 * maze.rings);
    assert.equal(maze.houseRow, 14 + 3 * maze.rings);
  }
  assert.ok(ring1.totalPellets > base.totalPellets);
  assert.ok(ring2.totalPellets > ring1.totalPellets);

  // Ghost home cells follow the board centre, keeping them inside the house.
  const overlordHome = ghostHomeFor({ home: { x: 13, y: 14 } }, ring2);
  assert.equal(overlordHome.x, ring2.centerX - 0.5);
  assert.equal(overlordHome.y, ring2.houseRow);
  assert.equal(overlordHome.x, 19);
  assert.equal(overlordHome.y, 20);
});

test('finishing wave 8 and 16 emits mazeGrow and rebuilds actors on the larger board', () => {
  const game = new Game({ rng: seededRng(101) });
  startPlaying(game);

  // Wave 8 → 9: first ring.
  game.level = 8;
  game.prepareLevel();
  assert.equal(game.maze.rings, 0);
  assert.equal(game.pelletsRemaining, 244);

  finishWaveWith(game, ['crit', 'turbo', 'shield']);
  assert.equal(game.level, 9);
  assert.equal(game.state, 'ready');
  assert.equal(game.maze.rings, 1);
  assert.equal(game.maze.cols, 34);
  assert.equal(game.maze.rowCount, 37);
  assert.equal(game.pelletsRemaining, game.maze.totalPellets);
  assert.equal(game.fruit.x, game.maze.fruitSpot.x);
  assert.equal(game.fruit.y, game.maze.fruitSpot.y);
  assert.equal(game.ghosts.length, 10, 'wave 9 roster adds Mimik and the Gatekeeper mini-boss');

  let events = game.drainEvents();
  const grow = eventsOf(events, 'mazeGrow');
  assert.equal(grow.length, 1);
  assert.deepEqual({ rings: grow[0].rings, cols: grow[0].cols, rowCount: grow[0].rowCount }, { rings: 1, cols: 34, rowCount: 37 });
  const levelStart = eventsOf(events, 'levelStart')[0];
  assert.equal(levelStart.rings, 1);
  assert.equal(levelStart.cols, 34);
  assert.equal(levelStart.rowCount, 37);
  assert.equal(levelStart.boss, false);
  assert.equal(levelStart.miniboss, true);
  assert.equal(levelStart.bossId, 'gatekeeper');
  assert.equal(eventsOf(events, 'cycleStart').length, 0, 'wave 9 is still in cycle 2');

  // Wave 16 → 17: second ring.
  game.state = 'playing';
  game.level = 16;
  game.prepareLevel();
  game.upgradeCounts = {};
  game.stats = computeStats({});
  finishWaveWith(game, ['crit', 'turbo', 'shield']);
  assert.equal(game.level, 17);
  assert.equal(game.maze.rings, 2);
  assert.equal(game.maze.cols, 40);
  assert.equal(game.maze.rowCount, 43);
  events = game.drainEvents();
  const grow2 = eventsOf(events, 'mazeGrow');
  assert.equal(grow2.length, 1);
  assert.deepEqual({ rings: grow2[0].rings, cols: grow2[0].cols, rowCount: grow2[0].rowCount }, { rings: 2, cols: 40, rowCount: 43 });
  assert.equal(game.pelletsRemaining, game.maze.totalPellets);
  // Wave 17 is not a boss wave, and (17 - 1) % 6 = 4 so the biome is cathedral.
  assert.equal(game.getBiome().id, 'cathedral');
  // The 6-world cycle is longer than the 4-wave pattern, so bosses now rotate.
  assert.equal(game.contract !== undefined, true);
  // Pac-Man, ghosts and fruit all sit on walkable / valid cells of the big maze.
  assert.ok(isPacWalkable(game.maze.rows, Math.floor(game.pac.x), Math.round(game.pac.y)));
  for (const ghost of game.ghosts) {
    assert.ok(ghost.home.x > 0 && ghost.home.x < game.maze.cols);
    assert.ok(ghost.home.y > 0 && ghost.home.y < game.maze.rowCount);
  }

  // Later waves never shrink or grow past the cap.
  game.state = 'playing';
  game.level = 24;
  game.prepareLevel();
  assert.equal(game.maze.rings, 2);
  assert.equal(game.maze.cols, 40);
});

// ---------------------------------------------------------------------------
// Wave mutators ("Zakłócenia")
// ---------------------------------------------------------------------------
test('mutator catalogue: 16 boon-and-price twists, calm wave 1, rotating from wave 2', () => {
  assert.equal(MUTATORS.length, 16);
  assert.equal(new Set(MUTATORS.map((m) => m.id)).size, 16);
  for (const m of MUTATORS) {
    assert.ok(m.name.length >= 3 && m.desc.length >= 10);
    assert.match(m.icon, /^i-[a-z]+$/);
    assert.match(m.color, /^#[0-9a-f]{6}$/i);
    assert.ok(m.mods && Object.keys(m.mods).length >= 2, `${m.id} has a boon and a price`);
    assert.ok(!('invertControls' in m.mods) && !('invert' in m.mods), `${m.id} never inverts controls`);
  }
  assert.equal(getMutator(1), null);
  assert.equal(getMutator(0), null);
  assert.equal(getMutator(2).id, 'frenzyStorm');
  const sequence = Array.from({ length: 16 }, (_, i) => getMutator(i + 2).id);
  assert.equal(new Set(sequence).size, 16, 'every mutator appears once per block of 16 waves');
  assert.equal(getMutator(10).id, 'mirror');
  assert.equal(getMutator(18).id, getMutator(2).id, 'rotation repeats every 16 waves');
  assert.equal(getMutator(100).id, getMutator(2 + ((100 - 2) % 16)).id);
});

test('engine applies the wave mutator to speed, frenzy, crystals, shields and scores', () => {
  // Wave 2 — Burza Szału: +30% frenzy charge, −15% frenzy duration.
  const storm = new Game({ rng: seededRng(110) });
  startPlaying(storm);
  assert.equal(storm.mutator, null, 'wave 1 is calm');
  storm.level = 2;
  storm.prepareLevel();
  assert.equal(storm.mutator.id, 'frenzyStorm');
  assert.equal(storm.getLevelMeta().mutator, 'frenzyStorm');
  storm.frenzyMeter = 0;
  storm.addFrenzy(10);
  assert.ok(Math.abs(storm.frenzyMeter - 13) < 1e-9, 'frenzy charge ×1.3');
  assert.ok(Math.abs(storm.getFrenzyDuration() - 4.25) < 1e-9, '5 s × 0.85');

  // Wave 4 — Kryształowy Rozkwit: earlier crystals, +3 s duration, faster ghosts.
  const bloom = new Game({ rng: seededRng(111) });
  startPlaying(bloom);
  bloom.level = 4;
  bloom.prepareLevel();
  assert.equal(bloom.mutator.id, 'crystalBloom');
  assert.ok(bloom.fruit.nextThreshold < Math.ceil(bloom.maze.totalPellets * 0.3));
  bloom.pac.x = 1;
  bloom.pac.y = 1;
  bloom.dotsEatenLevel = bloom.fruit.nextThreshold;
  bloom.updateFruit(0);
  assert.equal(bloom.fruit.active, true);
  assert.ok(Math.abs(bloom.fruit.timer - (FRUIT_DURATION + 3)) < 1e-9);
  // 6% faster ghosts than the un-mutated speed curve (applied in getGhostSpeed).
  const lvl4GhostSpeed = Math.min(8.9, 6.7 + 3 * 0.21);
  assert.ok(Math.abs(bloom.getGhostBaseSpeed() - lvl4GhostSpeed) < 1e-9);
  const pinky = bloom.getGhost('pinky');
  pinky.state = 'normal';
  pinky.x = bloom.maze.houseExit.x;
  pinky.y = bloom.maze.houseExit.y;
  assert.ok(Math.abs(bloom.getGhostSpeed(pinky) - lvl4GhostSpeed * 1.06) < 1e-9);

  // Wave 5 — Polowanie: power pellets last 1 s shorter.
  const hunt = new Game({ rng: seededRng(112) });
  startPlaying(hunt);
  hunt.level = 5;
  hunt.prepareLevel();
  assert.equal(hunt.mutator.id, 'hunt');
  // 7.2 − 4×0.3 = 6.0 base, minus 1.0 = 5.0.
  assert.ok(Math.abs(hunt.getPowerDuration() - 5.0) < 1e-9);

  // Wave 7 — Podwójne Ryzyko: start the wave with +1 shield.
  const doubleTrouble = new Game({ rng: seededRng(113) });
  startPlaying(doubleTrouble);
  doubleTrouble.level = 7;
  doubleTrouble.prepareLevel();
  assert.equal(doubleTrouble.mutator.id, 'doubleTrouble');
  assert.equal(doubleTrouble.shield, 1);
  // The extra shield is not carried over to a calm wave.
  doubleTrouble.level = 1;
  doubleTrouble.prepareLevel();
  assert.equal(doubleTrouble.shield, 0);

  // Wave 9 — Ciemny Tunel: dots charge 15% less frenzy, tunnels speed Pac-Man up.
  const tunnel = new Game({ rng: seededRng(114) });
  startPlaying(tunnel);
  tunnel.level = 9;
  tunnel.prepareLevel();
  assert.equal(tunnel.mutator.id, 'darkTunnel');
  // Dots charge frenzy 15% weaker: 0.38 × 0.85 = 0.323.
  tunnel.frenzyMeter = 0;
  tunnel.frenzyTimer = 0;
  tunnel.rng = () => 0.999; // no crit, no golden dot
  const dot = findDot(tunnel);
  tunnel.consumeAt(dot.c, dot.r);
  assert.ok(Math.abs(tunnel.frenzyMeter - FRENZY_CHARGE.dot * 0.85) < 1e-9);
  const tunnelRow = tunnel.maze.tunnelRow;
  tunnel.pac.x = 0;
  tunnel.pac.y = tunnelRow;
  const tunnelSpeed = tunnel.getPacSpeed();
  tunnel.pac.x = Math.round(tunnel.maze.centerX);
  tunnel.pac.y = tunnel.maze.pacStart.y;
  const openSpeed = tunnel.getPacSpeed();
  assert.ok(Math.abs(tunnelSpeed - openSpeed * 1.2) < 1e-9, 'tunnel grants +20% speed, only there');
});

// ---------------------------------------------------------------------------
// Ghosts: archetypes, bosses, elites
// ---------------------------------------------------------------------------
test('ghost roster grows with waves and adds the boss every fourth wave', () => {
  assert.equal(GHOST_ROSTER.length, 18);
  assert.deepEqual(getGhostRoster(1), ['blinky', 'pinky', 'inky', 'clyde']);
  assert.deepEqual(getGhostRoster(2), ['blinky', 'pinky', 'inky', 'clyde', 'shade']);
  assert.deepEqual(getGhostRoster(3), ['blinky', 'pinky', 'inky', 'clyde', 'shade', 'warden']);
  assert.deepEqual(getGhostRoster(4), ['blinky', 'pinky', 'inky', 'clyde', 'shade', 'warden', 'overlord']);
  assert.deepEqual(getGhostRoster(5), ['blinky', 'pinky', 'inky', 'clyde', 'shade', 'warden', 'dasher']);
  assert.ok(getGhostRoster(7).includes('wraith'));
  assert.ok(getGhostRoster(9).includes('mimik'));
  assert.ok(getGhostRoster(9).includes('gatekeeper'));
  assert.ok(getGhostRoster(11).includes('splitter'));
  assert.ok(getGhostRoster(11).includes('twins'));
  assert.ok(getGhostRoster(13).includes('blinker'));
  assert.ok(getGhostRoster(15).includes('guardian'));
  const bossIds = ['overlord', 'harbinger', 'ashlord', 'architect'];
  for (const level of [1, 2, 3, 4, 5, 6, 7, 8, 12, 17, 40]) {
    assert.equal(isBossLevel(level), level % 4 === 0, `boss flag for wave ${level}`);
    const roster = getGhostRoster(level);
    const bosses = roster.filter((id) => bossIds.includes(id));
    assert.equal(bosses.length, isBossLevel(level) ? 1 : 0, `exactly one boss variant on wave ${level}`);
  }
  // Bosses rotate through all four variants with every boss wave: 4→overlord,
  // 8→harbinger, 12→ashlord, 16→architect, and wave 20 starts the next lap.
  assert.equal(getBossVariant(4).id, 'overlord');
  assert.equal(getBossVariant(8).id, 'harbinger');
  assert.equal(getBossVariant(12).id, 'ashlord');
  assert.equal(getBossVariant(16).id, 'architect');
  assert.equal(getBossVariant(20).id, 'overlord');
  assert.equal(getBossVariant(24).id, 'harbinger');
  assert.deepEqual(getGhostRoster(8), [
    'blinky', 'pinky', 'inky', 'clyde', 'shade', 'warden', 'dasher', 'wraith', 'harbinger',
  ]);

  const game = new Game({ rng: seededRng(120) });
  startPlaying(game);
  assert.equal(game.ghosts.length, 4);
  assert.ok(game.ghosts.every((g) => !g.boss && !g.elite));

  game.level = 4;
  game.prepareLevel();
  assert.equal(game.ghosts.length, 7);
  const boss = game.ghosts.find((g) => g.boss);
  assert.ok(boss, 'wave 4 has a boss');
  assert.equal(boss.id, 'overlord');
  assert.equal(boss.armor, 3);
  assert.equal(boss.maxArmor, 3);
  assert.equal(boss.elite, null, 'the boss is never also an elite');
  assert.ok(game.ghosts.some((g) => g.id === 'shade'));
  assert.ok(game.ghosts.some((g) => g.id === 'warden' && g.armor >= 1));

  game.level = 8;
  game.prepareLevel();
  assert.equal(game.ghosts.length, 9);
  for (const id of ['blinky', 'pinky', 'inky', 'clyde', 'shade', 'warden', 'dasher', 'wraith', 'harbinger']) {
    assert.ok(game.ghosts.some((g) => g.id === id), `wave 8 includes ${id}`);
  }
  assert.ok(!game.ghosts.some((g) => g.id === 'mimik'), 'late archetypes wait for wave 9+');
});

test('elites join from wave 4: one non-boss ghost is promoted with bonus stats', () => {
  for (let level = 1; level <= 12; level++) {
    const game = new Game({ rng: seededRng(130 + level) });
    startPlaying(game);
    game.level = level;
    game.prepareLevel();
    const elites = game.ghosts.filter((g) => g.elite);
    if (level < 4) {
      assert.equal(elites.length, 0, `no elites on wave ${level}`);
      continue;
    }
    assert.equal(elites.length, 1, `exactly one elite on wave ${level}`);
    const elite = elites[0];
    assert.ok(!elite.boss);
    assert.ok(['swift', 'gilded', 'armored'].includes(elite.elite.id));
    assert.ok(elite.elite.name.length >= 3 && elite.elite.desc.length >= 5);
    assert.match(elite.elite.color, /^#[0-9a-f]{6}$/i);
    assert.ok(elite.elite.id !== 'swift' || elite.speedMult > 1);
    assert.ok(elite.elite.id !== 'gilded' || elite.pointsMult > 1);
    assert.ok(elite.elite.id !== 'armored' || elite.maxArmor >= 1);
  }
});

test('boss armor absorbs bites in power mode, then the boss is eaten and defeated', () => {
  const game = new Game({ rng: seededRng(140) });
  startPlaying(game);
  game.level = 4;
  game.prepareLevel();
  game.drainEvents();

  const boss = game.ghosts.find((g) => g.boss);
  assert.equal(boss.armor, 3);

  // Without power, touching the boss is fatal (with no shield). Start on the
  // last life so the death animation ends the run.
  game.lives = 1;
  placeGhostOnPac(game, boss);
  game.resolveCollisions();
  assert.equal(game.state, 'dying', 'boss is lethal outside power mode');
  advanceUntil(game, () => game.state === 'gameover', { maxSteps: 200 });
  assert.equal(game.state, 'gameover');

  // Fresh run: in power mode each bite cracks one armor point.
  const run = new Game({ rng: seededRng(141) });
  startPlaying(run);
  run.level = 4;
  run.prepareLevel();
  run.startPower(30, { source: 'pellet' });
  run.drainEvents();
  const boss2 = run.ghosts.find((g) => g.boss);
  // The boss waits inside the ghost house and cannot be bitten there; once it
  // is out on the board, power mode makes it edible.
  assert.equal(boss2.state, 'house');
  assert.equal(run.isGhostEdible(boss2), false, 'bosses are untouchable inside the house');
  boss2.state = 'normal';
  boss2.x = run.maze.houseExit.x;
  boss2.y = run.maze.houseExit.y;
  assert.equal(run.isGhostEdible(boss2), true);

  const scoreBefore = run.score;
  let guard = 0;
  while (boss2.armor > 0 && guard++ < 10) {
    run.invulnTimer = 0;
    boss2.hitCooldown = 0;
    placeGhostOnPac(run, boss2);
    const before = boss2.armor;
    run.resolveCollisions();
    assert.equal(boss2.armor, before - 1, 'one armor point per bite');
    assert.equal(boss2.state, 'normal', 'boss survives until its armor is gone');
  }
  assert.equal(boss2.armor, 0);
  assert.equal(run.runStats.bossKills, 0);

  let events = run.drainEvents();
  const armorEvents = eventsOf(events, 'ghostArmor');
  assert.equal(armorEvents.length, 3);
  assert.equal(armorEvents.filter((e) => e.armorBroken).length, 1, 'only the last bite breaks armor');
  assert.ok(armorEvents.every((e) => e.boss === true && e.points > 0));
  assert.ok(run.score > scoreBefore);
  assert.equal(run.isGhostEdible(boss2), true, 'a broken boss can still be eaten in the same power');

  // Final bite: eaten, boss counter and event fire.
  run.invulnTimer = 0;
  boss2.hitCooldown = 0;
  placeGhostOnPac(run, boss2);
  run.resolveCollisions();
  assert.equal(boss2.state, 'eaten');
  assert.equal(run.runStats.bossKills, 1);
  events = run.drainEvents();
  const eaten = eventsOf(events, 'ghostEaten');
  assert.equal(eaten.length, 1);
  assert.equal(eaten[0].boss, true);
  assert.equal(eaten[0].id, 'overlord');
  const defeated = eventsOf(events, 'bossDefeated');
  assert.equal(defeated.length, 1);
  assert.equal(defeated[0].level, 4);
  assert.ok(defeated[0].points > 0);
  assert.equal(run.state, 'playing');
});

test('elite and warden armor works the same way; boss augments reward boss kills', () => {
  // Warden has 1 armor even before elites: two bites in power mode.
  const game = new Game({ rng: seededRng(150) });
  startPlaying(game);
  game.level = 3;
  game.prepareLevel();
  game.startPower(20, { source: 'pellet' });
  const warden = game.getGhost('warden');
  assert.equal(warden.armor, 1);
  game.drainEvents();
  for (let i = 0; i < 2; i++) {
    game.invulnTimer = 0;
    warden.hitCooldown = 0;
    placeGhostOnPac(game, warden);
    game.resolveCollisions();
  }
  assert.equal(warden.state, 'eaten');
  let events = game.drainEvents();
  assert.equal(eventsOf(events, 'ghostArmor').length, 1);
  assert.equal(eventsOf(events, 'ghostEaten').length, 1);

  // Boss with Łupy z Bossów: +1 life healed and +25 frenzy meter on the kill.
  const run = new Game({ rng: seededRng(151) });
  startPlaying(run);
  run.level = 4;
  run.upgradeCounts = { bossLoot: 1 };
  run.stats = computeStats(run.upgradeCounts);
  assert.equal(run.stats.bossLife, 1);
  assert.equal(run.stats.bossFrenzyBonus, 25);
  run.prepareLevel();
  run.startPower(30, { source: 'pellet' });
  run.lives = 3;
  run.frenzyMeter = 0;
  run.drainEvents();
  const boss = run.ghosts.find((g) => g.boss);
  // Custom bossDamage 2 would speed this up; default needs maxArmor + 1 bites.
  let guard = 0;
  while (boss.armor > 0 && guard++ < 10) {
    run.invulnTimer = 0;
    boss.hitCooldown = 0;
    placeGhostOnPac(run, boss);
    run.resolveCollisions();
  }
  run.invulnTimer = 0;
  boss.hitCooldown = 0;
  placeGhostOnPac(run, boss);
  run.resolveCollisions();
  assert.equal(boss.state, 'eaten');
  assert.equal(run.runStats.bossKills, 1);
  assert.equal(run.lives, 4, 'bossLoot heals one life');
  assert.ok(
    Math.abs(run.frenzyMeter - (FRENZY_CHARGE.ghost + run.stats.bossFrenzyBonus)) < 1e-9,
    'bossLoot adds its frenzy charge on top of the ghost-eaten charge',
  );
});

// ---------------------------------------------------------------------------
// Crystals: 8 tiers, 8 real effects
// ---------------------------------------------------------------------------
test('crystal catalogue: 8 tiers with unique names and gameplay effects', () => {
  assert.equal(FRUIT_TIERS.length, 8);
  assert.equal(FRUIT_VALUES.length, 8);
  assert.deepEqual(
    FRUIT_TIERS.map((t) => t.effect),
    ['surge', 'power', 'fever', 'shield', 'life', 'magnet', 'timebubble', 'core'],
  );
  assert.equal(new Set(FRUIT_TIERS.map((t) => t.name)).size, 8);
  for (const tier of FRUIT_TIERS) {
    assert.ok(tier.name.length >= 5 && tier.short.length >= 3);
    assert.ok(tier.effectName.length >= 3 && tier.effectText.length >= 10);
    assert.match(tier.color, /^#[0-9a-f]{6}$/i);
    assert.match(tier.color2, /^#[0-9a-f]{6}$/i);
  }
});

test('every crystal tier applies its gameplay effect when collected', () => {
  const makeGame = (tier, seed) => {
    const game = new Game({ rng: seededRng(seed) });
    startPlaying(game);
    game.level = tier + 1;
    game.prepareLevel();
    game.frenzyMeter = 0;
    game.powerTimer = 0;
    game.feverTimer = 0;
    game.invulnTimer = 0;
    game.hasteTimer = 0;
    game.magnetTimer = 0;
    game.slowTimer = 0;
    game.shield = 0;
    game.frenzyTimer = 0;
    game.drainEvents();
    assert.equal(game.getFruitTierIndex(), tier);
    return game;
  };

  // 0 — Cyjanowy Kryształ (surge): +20 frenzy, 1.5 s haste.
  let g = makeGame(0, 200);
  g.applyCrystalEffect(0);
  assert.ok(Math.abs(g.frenzyMeter - 20) < 1e-9);
  assert.ok(Math.abs(g.hasteTimer - 1.5) < 1e-9);
  assert.equal(g.hasteBoost, 1.15);
  assert.equal(eventsOf(g.drainEvents(), 'crystalEffect')[0].effect, 'surge');

  // 1 — Różowy Diament (power): 4 s of power mode.
  g = makeGame(1, 201);
  g.applyCrystalEffect(1);
  assert.ok(Math.abs(g.powerTimer - 4) < 1e-9);
  assert.equal(g.isPowerActive(), true);
  assert.equal(g.isGhostEdible(g.getGhost('blinky')), true);
  assert.equal(eventsOf(g.drainEvents(), 'powerStart')[0].source, 'crystal');

  // 2 — Złoty Brylant (fever): 6 s of gold fever → ×1.5 score.
  g = makeGame(2, 202);
  g.applyCrystalEffect(2);
  assert.ok(Math.abs(g.feverTimer - 6) < 1e-9);
  assert.equal(g.getGlobalScoreMult(), 1.5);
  assert.equal(eventsOf(g.drainEvents(), 'goldFever').length, 1);

  // 3 — Szmaragdowa Łza (shield): +1 shield.
  g = makeGame(3, 203);
  g.applyCrystalEffect(3);
  assert.equal(g.shield, 1);
  assert.equal(eventsOf(g.drainEvents(), 'shieldGain')[0].source, 'crystal');

  // 4 — Prismatyczny Rdzeń (life): +1 life and +15 frenzy; at the cap → +750 pts.
  g = makeGame(4, 204);
  g.lives = 3;
  g.applyCrystalEffect(4);
  assert.equal(g.lives, 4);
  assert.ok(Math.abs(g.frenzyMeter - 15) < 1e-9);
  assert.equal(eventsOf(g.drainEvents(), 'extraLife')[0].reason, 'crystal');
  const capped = makeGame(4, 205);
  capped.lives = capped.getMaxLives();
  const beforeScore = capped.score;
  capped.applyCrystalEffect(4);
  assert.equal(capped.lives, capped.getMaxLives(), 'lives never exceed the cap');
  assert.equal(capped.score - beforeScore, 750);

  // 5 — Fioletowa Gwiazda (magnet): 7 s magnet, 2.5 s haste.
  g = makeGame(5, 206);
  g.applyCrystalEffect(5);
  assert.ok(Math.abs(g.magnetTimer - 7) < 1e-9);
  assert.ok(Math.abs(g.hasteTimer - 2.5) < 1e-9);
  assert.ok(Math.abs(g.getMagnetRadius() - 3.5) < 1e-9);

  // 6 — Korona Pustki (timebubble): 5 s slow, 3 s invulnerability.
  g = makeGame(6, 207);
  g.applyCrystalEffect(6);
  assert.ok(Math.abs(g.slowTimer - 5) < 1e-9);
  assert.ok(Math.abs(g.slowFactor - 0.45) < 1e-9);
  assert.ok(Math.abs(g.invulnTimer - 3) < 1e-9);
  assert.equal(eventsOf(g.drainEvents(), 'timeBubble').length, 1);

  // 7 — Rdzeń Nieskończoności (core): frenzy + power + fever + shield.
  g = makeGame(7, 208);
  g.applyCrystalEffect(7);
  assert.ok(Math.abs(g.frenzyMeter - 30) < 1e-9);
  assert.ok(Math.abs(g.powerTimer - 3) < 1e-9);
  assert.ok(Math.abs(g.feverTimer - 4) < 1e-9);
  assert.equal(g.shield, 1);
  const coreEvents = g.drainEvents();
  assert.equal(eventsOf(coreEvents, 'goldFever').length, 1);
  assert.equal(eventsOf(coreEvents, 'powerStart').length, 1);
  assert.equal(eventsOf(coreEvents, 'shieldGain').length, 1);
});

test('collecting a crystal awards points, triggers its tier effect and clears it', () => {
  const game = new Game({ rng: seededRng(210) });
  startPlaying(game);
  assert.equal(game.getFruitTierIndex(), 0, 'wave 1 uses the surge crystal');
  game.rng = () => 0.99; // deterministic: no double-roll, no crit / golden rolls
  game.frenzyMeter = 0;
  game.frenzyTimer = 0;
  game.hasteTimer = 0;
  game.fruit.active = true;
  game.fruit.spawned = 1;
  game.fruit.timer = 5;
  game.pac.x = game.fruit.x;
  game.pac.y = game.fruit.y;
  game.drainEvents();

  game.updateFruit(0.016);
  assert.equal(game.fruit.active, false, 'crystal disappears on pickup');
  assert.equal(game.runStats.fruits, 1);
  // Tier 0 surge: +20 frenzy on top of the fruit base charge, plus 1.5 s haste.
  assert.ok(Math.abs(game.frenzyMeter - (FRENZY_CHARGE.fruit + 20)) < 1e-9);
  assert.ok(Math.abs(game.hasteTimer - 1.5) < 1e-9);
  assert.equal(game.hasteBoost, 1.15);
  let events = game.drainEvents();
  const collect = eventsOf(events, 'fruitCollect')[0];
  assert.ok(collect);
  assert.equal(collect.tier, 0);
  assert.equal(collect.effect, 'surge');
  assert.equal(collect.points, FRUIT_VALUES[0], 'tier-0 crystal awards its base value');
  assert.equal(collect.doubled, false);
  const fx = eventsOf(events, 'crystalEffect')[0];
  assert.equal(fx.effect, 'surge');
  assert.equal(fx.tier, 0);

  // A double-roll (Kryształowe Odbicie style augments) applies the effect twice.
  const double = new Game({ rng: seededRng(211) });
  startPlaying(double);
  withUpgrades(double, { crystalDouble: 1 });
  double.prepareLevel();
  double.rng = () => 0.01; // below crystalDoubleChance → doubled
  assert.ok(double.stats.crystalDoubleChance > 0.01);
  double.frenzyMeter = 0;
  double.frenzyTimer = 0;
  double.hasteTimer = 0;
  double.fruit.active = true;
  double.fruit.spawned = 1;
  double.fruit.timer = 5;
  double.pac.x = double.fruit.x;
  double.pac.y = double.fruit.y;
  double.drainEvents();
  double.updateFruit(0.016);
  events = double.drainEvents();
  const doubled = eventsOf(events, 'fruitCollect')[0];
  assert.equal(doubled.doubled, true);
  assert.ok(double.frenzyMeter >= FRENZY_CHARGE.fruit + 40 - 1e-9, 'surge effect applied twice');
});

// ---------------------------------------------------------------------------
// Defense: revive, multi-shield, regeneration
// ---------------------------------------------------------------------------
test('Druga Szansa revives once per stack at the last life, then the next hit is fatal', () => {
  const game = new Game({ rng: seededRng(220) });
  startPlaying(game);
  withUpgrades(game, { secondChance: 2 });
  game.prepareLevel();
  assert.equal(game.stats.reviveCharges, 2);

  game.lives = 1;
  game.state = 'playing';
  game.drainEvents();
  game.killPac();
  assert.equal(game.state, 'playing', 'first revive ignores the fatal hit');
  assert.equal(game.lives, 1);
  assert.equal(game.runStats.revives, 1);
  assert.equal(game.invulnTimer, 3);
  assert.equal(eventsOf(game.drainEvents(), 'revive').length, 1);

  game.killPac();
  assert.equal(game.state, 'playing', 'second stack revives again');
  assert.equal(game.lives, 1);
  assert.equal(game.runStats.revives, 2);

  game.killPac();
  assert.equal(game.state, 'dying', 'no revives left');
  assert.equal(game.lives, 0);
  advance(game, DYING_TIME + 0.1);
  assert.equal(game.state, 'gameover');
  assert.equal(eventsOf(game.drainEvents(), 'gameOver').length, 1);
});

test('shields stack up to the hard cap and each absorbs one collision', () => {
  const game = new Game({ rng: seededRng(230) });
  startPlaying(game);
  game.drainEvents();
  assert.equal(game.shield, 0);

  assert.equal(game.addShield(2, 'test'), 2);
  assert.equal(game.addShield(10, 'test'), SHIELD_HARD_CAP - 2, 'clamped to SHIELD_HARD_CAP');
  assert.equal(game.shield, SHIELD_HARD_CAP);
  assert.equal(game.addShield(1, 'test'), 0, 'no gain at the cap');
  assert.equal(game.addShield(-3, 'test'), 0, 'negative amounts are ignored');
  const gains = eventsOf(game.drainEvents(), 'shieldGain');
  assert.equal(gains.length, 2);
  assert.equal(gains[1].shield, SHIELD_HARD_CAP);

  const blinky = game.getGhost('blinky');
  const livesBefore = game.lives;
  for (let i = 0; i < SHIELD_HARD_CAP; i++) {
    game.invulnTimer = 0;
    placeGhostOnPac(game, blinky);
    game.resolveCollisions();
    assert.equal(game.shield, SHIELD_HARD_CAP - 1 - i, `shield ${i + 1} absorbs the hit`);
    assert.equal(game.state, 'playing');
    assert.equal(game.lives, livesBefore);
    assert.ok(Math.abs(game.invulnTimer - INVULN_AFTER_SHIELD) < 1e-9);
  }
  const breaks = eventsOf(game.drainEvents(), 'shieldBreak');
  assert.equal(breaks.length, SHIELD_HARD_CAP);
  assert.equal(game.runStats.shieldBlocks, SHIELD_HARD_CAP);

  // While invulnerable another overlap does nothing.
  game.invulnTimer = INVULN_AFTER_SHIELD;
  placeGhostOnPac(game, blinky);
  game.resolveCollisions();
  assert.equal(game.state, 'playing');
  assert.equal(game.lives, livesBefore);

  // No shields left and no invulnerability → the hit costs a life.
  game.invulnTimer = 0;
  placeGhostOnPac(game, blinky);
  game.resolveCollisions();
  assert.equal(game.state, 'dying');
  assert.equal(game.lives, livesBefore - 1);
});

test('shield augments start the wave with multiple shields and regenerate over time', () => {
  const game = new Game({ rng: seededRng(240) });
  startPlaying(game);
  withUpgrades(game, { shield: 1, doubleShell: 1 });
  game.prepareLevel();
  assert.equal(game.stats.shieldMax, 2);
  assert.equal(game.shield, 2, 'both shield augments apply at wave start');

  // Regen shield: a lost shield returns after its timer.
  const regen = new Game({ rng: seededRng(241) });
  startPlaying(regen);
  withUpgrades(regen, { regenShield: 1 });
  regen.prepareLevel();
  assert.equal(regen.shield, 1);
  assert.ok(regen.stats.shieldRegen > 0);
  regen.shield = 0;
  regen.shieldRegenTimer = 0;
  regen.drainEvents();
  regen.updateEffects(regen.stats.shieldRegen - 1);
  assert.equal(regen.shield, 0, 'not yet regenerated');
  regen.updateEffects(1.01);
  assert.equal(regen.shield, 1, 'regenerated after shieldRegen seconds');
  assert.equal(eventsOf(regen.drainEvents(), 'shieldGain')[0].source, 'regen');
});

// ---------------------------------------------------------------------------
// Golden dots & overdrive cards
// ---------------------------------------------------------------------------
test('golden dots multiply the pellet value and grant bonus frenzy', () => {
  const game = new Game({ rng: seededRng(250) });
  startPlaying(game);
  withUpgrades(game, { goldenTouch: 1 });
  assert.equal(game.stats.goldenDotChance, 0.05);
  game.frenzyMeter = 0;
  game.rng = () => 0; // always roll the golden chance
  const lucky = findDot(game);
  game.consumeAt(lucky.c, lucky.r);
  assert.equal(game.runStats.goldenDots, 1);
  assert.equal(game.score, 50, '10 base × 5 golden multiplier');
  let ev = eventsOf(game.drainEvents(), 'pellet')[0];
  assert.equal(ev.golden, true);
  assert.equal(ev.points, 50);
  assert.ok(Math.abs(game.frenzyMeter - (FRENZY_CHARGE.dot + FRENZY_CHARGE.golden)) < 1e-9);

  // A miss gives an ordinary dot.
  game.rng = () => 0.999;
  const plain = findDot(game);
  game.consumeAt(plain.c, plain.r);
  assert.equal(game.runStats.goldenDots, 1);
  ev = eventsOf(game.drainEvents(), 'pellet')[0];
  assert.equal(ev.golden, false);
  assert.equal(ev.points, 10);
});

// ---------------------------------------------------------------------------
// New ghost archetypes: Shade, Dasher, Wraith
// ---------------------------------------------------------------------------
test('Shade targets Pac-Man’s trail seven cells behind the current position', () => {
  const game = new Game({ rng: seededRng(160) });
  startPlaying(game);
  game.level = 2;
  game.prepareLevel();
  const shade = game.getGhost('shade');
  assert.ok(shade, 'Shade joins on wave 2');
  assert.equal(shade.ai, 'trail');

  game.pac.x = 10;
  game.pac.y = 20;
  game.pacTrail = Array.from({ length: 10 }, (_, i) => ({ x: i + 1, y: 5 }));
  // 10 entries → index 10 - 1 - 7 = 2 → { x: 3, y: 5 }.
  assert.deepEqual(game.getChaseTarget(shade), { x: 3, y: 5 });

  // A short trail falls back to Pac-Man's current cell.
  game.pacTrail = [{ x: 10, y: 20 }];
  assert.deepEqual(game.getChaseTarget(shade), { x: 10, y: 20 });
});

test('Dasher charges down corridors at +45% speed and emits ghostDash', () => {
  const game = new Game({ rng: seededRng(161) });
  startPlaying(game);
  game.level = 5;
  game.prepareLevel();
  const dasher = game.getGhost('dasher');
  assert.ok(dasher, 'Dasher joins on wave 5');
  assert.equal(dasher.ai, 'dasher');

  dasher.state = 'normal';
  dasher.x = game.maze.houseExit.x;
  dasher.y = game.maze.houseExit.y;
  dasher.dir = { x: -1, y: 0 };
  dasher.waypoints = [];
  dasher.dashing = 0;
  dasher.dashTimer = 0.01;
  game.drainEvents();

  const normalSpeed = game.getGhostSpeed(dasher);
  game.updateGhost(dasher, 0.05);
  const dashes = eventsOf(game.drainEvents(), 'ghostDash');
  assert.equal(dashes.length, 1);
  assert.equal(dashes[0].id, 'dasher');
  assert.ok(dasher.dashing > 1.2, 'dash lasts about 1.3 s');
  // Measure the boost away from tunnel cells by comparing the speed formula.
  const dashingSpeed = game.getGhostSpeed({ ...dasher, x: game.maze.houseExit.x, y: game.maze.houseExit.y });
  assert.ok(
    Math.abs(dashingSpeed - normalSpeed * 1.45) < 1e-6,
    `expected ×1.45 dash speed (${normalSpeed} → ${dashingSpeed})`,
  );
});

test('Wraith teleports 3–8 cells away from Pac-Man onto a walkable cell', () => {
  const game = new Game({ rng: seededRng(162) });
  startPlaying(game);
  game.level = 7;
  game.prepareLevel();
  const wraith = game.getGhost('wraith');
  assert.ok(wraith, 'Wraith joins on wave 7');
  assert.equal(wraith.ai, 'wraith');

  wraith.state = 'normal';
  wraith.x = game.maze.houseExit.x;
  wraith.y = game.maze.houseExit.y;
  wraith.dir = { x: -1, y: 0 };
  wraith.waypoints = [];
  wraith.wraithTimer = 0.01;
  const pc = Math.round(game.pac.x);
  const pr = Math.round(game.pac.y);
  game.drainEvents();

  game.updateGhost(wraith, 0.05);
  const teleports = eventsOf(game.drainEvents(), 'ghostTeleport');
  assert.equal(teleports.length, 1);
  const ev = teleports[0];
  assert.equal(ev.id, 'wraith');
  assert.equal(ev.fromX, game.maze.houseExit.x);
  assert.equal(ev.fromY, game.maze.houseExit.y);
  assert.ok(Number.isInteger(ev.c) && Number.isInteger(ev.r));
  assert.ok(isGhostWalkable(game.maze.rows, ev.c, ev.r) || game.maze.rows[ev.r][ev.c] === ' ');
  const dx = Math.abs(ev.c - pc);
  const dist = Math.min(dx, game.maze.cols - dx) + Math.abs(ev.r - pr);
  assert.ok(dist >= 3 && dist <= 8, `teleport distance ${dist} should be between 3 and 8`);
  assert.ok(wraith.wraithTimer > 3, 'teleport cooldown resets');
});

// ---------------------------------------------------------------------------
// Synergy unlocked through the draft
// ---------------------------------------------------------------------------
test('picking a synergy partner in the draft activates the bonus for the next wave', () => {
  const game = new Game({ rng: seededRng(270) });
  startPlaying(game);
  game.upgradeCounts = { turbo: 1 };
  game.stats = computeStats(game.upgradeCounts);
  assert.equal(activeSynergies(game.upgradeCounts).length, 0);

  finishWaveWith(game, ['magnet', 'crit', 'shield'], 'magnet');
  assert.equal(game.upgradeCounts.magnet, 1);
  assert.ok(activeSynergies(game.upgradeCounts).some((s) => s.id === 'warpSpeed'));
  // turbo 1 → +7% speed, magnet 1 → 1.6 radius; Wir Kuracji → +8% speed, +0.5 radius.
  assert.ok(Math.abs(game.stats.speedMult - 1.15) < 1e-9);
  assert.ok(Math.abs(game.stats.magnetRadius - 2.1) < 1e-9);
  assert.ok(Math.abs(game.getMagnetRadius() - 2.1) < 1e-9, 'synergy radius is live in the engine');
  assert.ok(Math.abs(game.getPacSpeed() - PAC_BASE_SPEED * 1.15) < 1e-9, 'synergy speed is live in the engine');
  assert.equal(game.level, 2);
  assert.equal(game.state, 'ready');
});

test('overdrive cards are pickable endlessly and apply their pick-time rewards', () => {
  const game = new Game({ rng: seededRng(260) });
  startPlaying(game);

  // odLife below the life cap: +1 life.
  game.lives = 2;
  finishWaveWith(game, ['odLife', 'odScore', 'odSpeed']);
  assert.equal(game.upgradeCounts.odLife, 1);
  assert.equal(game.lives, 3);

  // odLife at the life cap: +750 raw points instead.
  game.state = 'playing';
  game.lives = game.getMaxLives();
  game.completeLevel();
  game.offers = ['odLife', 'odScore', 'odSpeed'];
  const beforeScore = game.score;
  game.chooseUpgrade('odLife');
  assert.equal(game.lives, game.getMaxLives());
  assert.equal(game.score - beforeScore, 750);
  assert.equal(game.upgradeCounts.odLife, 2);

  // odScore and odSpeed stack without a cap.
  game.state = 'playing';
  withUpgrades(game, { odScore: 2, odSpeed: 3 });
  assert.ok(Math.abs(game.stats.scoreMult - 1.2) < 1e-9);
  assert.ok(Math.abs(game.getPacSpeed() - 7.4 * 1.06) < 1e-9);
  assert.equal(game.getMaxLives(), 5);
});
