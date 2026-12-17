import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/engine.js';
import { computeStats, UPGRADES } from '../src/upgrades.js';
import {
  FRENZY_CHARGE,
  FRUIT_DURATION,
  INVULN_AFTER_SHIELD,
  MAX_LIVES,
  READY_TIME,
  DYING_TIME,
  EXTRA_LIFE_EVERY,
} from '../src/constants.js';
import { HOUSE_EXIT, isGhostWalkable } from '../src/maze.js';
import { COLS, ROWS } from '../src/constants.js';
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

function makeGhostsNormalAtPac(game) {
  for (const ghost of game.ghosts) placeGhostOnPac(game, ghost);
}

function eventsOf(events, type) {
  return events.filter((e) => e.type === type);
}

// ---------------------------------------------------------------------------
// Lifecycle, states and pause
// ---------------------------------------------------------------------------
test('startRun enters READY, then GO after READY_TIME', () => {
  const game = new Game({ rng: seededRng(1) });
  assert.equal(game.state, 'menu');
  assert.equal(game.startRun(), 'ready');
  assert.equal(game.readyTimer, READY_TIME);
  assert.equal(game.lives, 3);
  const firstEvents = game.drainEvents().map((e) => e.type);
  assert.deepEqual(firstEvents, ['runStart', 'levelStart', 'ready']);

  advance(game, READY_TIME - 0.1);
  assert.equal(game.state, 'ready');
  advance(game, 0.15);
  assert.equal(game.state, 'playing');
  assert.ok(eventsOf(game.drainEvents(), 'go').length === 1);
  assert.ok(game.playTime >= 0 && game.playTime < 0.1);
});

test('update clamps large dt to 0.05 seconds', () => {
  const game = new Game({ rng: seededRng(2) });
  game.startRun();
  game.drainEvents();
  const before = game.readyTimer;
  game.update(5);
  assert.ok(Math.abs(before - game.readyTimer - 0.05) < 1e-9);
});

test('toMenu resets run progress and clears events', () => {
  const game = new Game({ rng: seededRng(3) });
  startPlaying(game);
  game.score = 12345;
  game.level = 4;
  game.lives = 1;
  game.frenzyMeter = 80;
  game.toMenu();
  assert.equal(game.state, 'menu');
  assert.equal(game.score, 0);
  assert.equal(game.level, 1);
  assert.equal(game.lives, 3);
  assert.equal(game.frenzyMeter, 0);
  assert.deepEqual(game.drainEvents(), []);
  assert.equal(game.pelletsRemaining, game.maze.totalPellets);
});

test('pause and resume freeze simulation and emit events', () => {
  const game = new Game({ rng: seededRng(4) });
  assert.equal(game.pause(), false, 'cannot pause in menu');
  startPlaying(game);
  const t0 = game.time;
  assert.equal(game.pause(), true);
  assert.equal(game.pause(), false, 'second pause is a no-op');
  assert.deepEqual(game.drainEvents().map((e) => e.type), ['pause']);
  game.update(0.05);
  assert.equal(game.time, t0);
  assert.equal(game.resume(), true);
  assert.equal(game.resume(), false);
  assert.deepEqual(game.drainEvents().map((e) => e.type), ['resume']);
  game.update(0.05);
  assert.ok(game.time > t0);
});

test('pause is rejected during levelclear', () => {
  const game = new Game({ rng: seededRng(5) });
  startPlaying(game);
  game.completeLevel();
  game.drainEvents();
  assert.equal(game.state, 'levelclear');
  assert.equal(game.pause(), false);
});

// ---------------------------------------------------------------------------
// Pellets and scoring
// ---------------------------------------------------------------------------
test('eating a dot scores 10, charges frenzy and emits a pellet event', () => {
  const game = new Game({ rng: seededRng(6) });
  startPlaying(game);
  const before = game.pelletsRemaining;
  assert.equal(game.consumeAt(1, 1), true);
  assert.equal(game.score, 10);
  assert.equal(game.pelletsRemaining, before - 1);
  assert.equal(game.dotsEatenLevel, 1);
  assert.equal(game.runStats.dots, 1);
  const ev = eventsOf(game.drainEvents(), 'pellet');
  assert.equal(ev.length, 1);
  assert.deepEqual(
    { c: ev[0].c, r: ev[0].r, points: ev[0].points, crit: ev[0].crit, power: ev[0].power },
    { c: 1, r: 1, points: 10, crit: false, power: false },
  );
  assert.ok(Math.abs(game.frenzyMeter - FRENZY_CHARGE.dot) < 1e-9);
  assert.equal(game.consumeAt(1, 1), false, 'already eaten pellet cannot be eaten twice');
});

test('critical pellets add +75 base points and count crits', () => {
  const game = new Game({ rng: () => 0 }); // rng() = 0 always rolls below crit chance
  startPlaying(game);
  withUpgrades(game, { crit: 4 });
  assert.ok(Math.abs(game.stats.critChance - 0.48) < 1e-9);
  game.consumeAt(1, 1);
  const ev = eventsOf(game.drainEvents(), 'pellet')[0];
  assert.equal(ev.crit, true);
  assert.equal(ev.points, 85);
  assert.equal(game.score, 85);
  assert.equal(game.runStats.crits, 1);
});

test('power pellet scores 50, starts power mode, reverses ghosts and charges frenzy', () => {
  const game = new Game({ rng: seededRng(7) });
  startPlaying(game);
  const blinky = game.getGhost('blinky');
  assert.equal(blinky.dir.x, -1, 'blinky starts moving left');
  assert.equal(game.consumeAt(1, 3), true);
  assert.equal(game.score, 50);
  assert.ok(Math.abs(game.powerTimer - 7.2) < 1e-9);
  assert.equal(game.isPowerActive(), true);
  assert.equal(blinky.dir.x, 1, 'normal ghost was reversed');
  assert.ok(Math.abs(game.frenzyMeter - FRENZY_CHARGE.power) < 1e-9);

  const events = game.drainEvents();
  const pellet = eventsOf(events, 'pellet')[0];
  assert.equal(pellet.power, true);
  const powerStart = eventsOf(events, 'powerStart')[0];
  assert.ok(powerStart);
  assert.ok(Math.abs(powerStart.duration - 7.2) < 1e-9);
});

test('power duration decays with level and has a floor', () => {
  const game = new Game({ rng: seededRng(8) });
  game.level = 1;
  assert.ok(Math.abs(game.getPowerDuration() - 7.2) < 1e-9);
  game.level = 2;
  assert.ok(Math.abs(game.getPowerDuration() - 6.9) < 1e-9);
  game.level = 14;
  assert.ok(Math.abs(game.getPowerDuration() - 3.4) < 1e-9);
  game.level = 99;
  assert.ok(Math.abs(game.getPowerDuration() - 3.4) < 1e-9);
});

test('ghost base speed scales with level and respects the cap', () => {
  const game = new Game({ rng: seededRng(9) });
  game.level = 1;
  assert.ok(Math.abs(game.getGhostBaseSpeed() - 6.7) < 1e-9);
  game.level = 3;
  assert.ok(Math.abs(game.getGhostBaseSpeed() - 7.12) < 1e-9);
  game.level = 50;
  assert.equal(game.getGhostBaseSpeed(), 8.9);
});

// ---------------------------------------------------------------------------
// Frenzy / Puls Szału
// ---------------------------------------------------------------------------
test('frenzy activates at 100%, doubles score, speeds Pac-Man and makes ghosts edible', () => {
  const game = new Game({ rng: seededRng(10) });
  startPlaying(game);
  assert.equal(game.activateFrenzy(), false, 'not charged yet');
  game.frenzyMeter = 100;
  const pacSpeedBefore = game.getPacSpeed();
  assert.equal(game.activateFrenzy(), true);
  assert.equal(game.activateFrenzy(), false, 'cannot double-activate');
  assert.equal(game.frenzyTimer, 5);
  assert.equal(game.frenzyMeter, 0);
  assert.equal(game.isFrenzyActive(), true);
  assert.equal(game.isPowerActive(), true);
  assert.equal(game.getGlobalScoreMult(), 2);
  assert.ok(Math.abs(game.getPacSpeed() - pacSpeedBefore * 1.18) < 1e-9);
  assert.equal(game.runStats.frenzies, 1);

  const ev = eventsOf(game.drainEvents(), 'frenzyStart')[0];
  assert.ok(ev);
  assert.equal(ev.duration, 5);

  for (const ghost of game.ghosts) {
    ghost.state = 'normal';
    assert.equal(game.isGhostEdible(ghost), true);
    assert.equal(game.isGhostDangerous(ghost), false);
  }

  // Dots are worth double during frenzy.
  game.consumeAt(1, 1);
  const pellet = eventsOf(game.drainEvents(), 'pellet')[0];
  assert.equal(pellet.points, 20);
  assert.equal(game.score, 20);
});

test('frenzy ghosts award doubled 200/400/800/1600 points', () => {
  const game = new Game({ rng: seededRng(11) });
  startPlaying(game);
  game.frenzyMeter = 100;
  game.activateFrenzy();
  game.drainEvents();
  makeGhostsNormalAtPac(game);
  game.resolveCollisions();
  const eaten = eventsOf(game.drainEvents(), 'ghostEaten');
  assert.equal(eaten.length, 4);
  assert.deepEqual(eaten.map((e) => e.multiplier), [1, 2, 4, 8]);
  assert.deepEqual(eaten.map((e) => e.combo), [1, 2, 3, 4]);
  assert.deepEqual(eaten.map((e) => e.points), [400, 800, 1600, 3200]);
  assert.equal(game.score, 6000);
  assert.equal(game.runStats.ghosts, 4);
  assert.equal(game.runStats.bestCombo, 16);
  assert.equal(game.getComboMultiplier(), 16);
  assert.equal(game.state, 'playing', 'eating ghosts never kills Pac-Man');
  for (const ghost of game.ghosts) assert.equal(ghost.state, 'eaten');
});

test('frightened ghosts without frenzy award 200/400/800/1600', () => {
  const game = new Game({ rng: seededRng(12) });
  startPlaying(game);
  game.startPowerFromPellet(1, 3);
  game.drainEvents();
  makeGhostsNormalAtPac(game);
  game.resolveCollisions();
  const eaten = eventsOf(game.drainEvents(), 'ghostEaten');
  assert.deepEqual(eaten.map((e) => e.points), [200, 400, 800, 1600]);
  assert.equal(game.score, 3000);
  assert.equal(game.getComboMultiplier(), 16);
});

test('Pogromca Duchów increases ghost value and chain extend stretches power', () => {
  const game = new Game({ rng: seededRng(13) });
  startPlaying(game);
  withUpgrades(game, { ghostHunter: 2, chain: 1 });
  game.startPowerFromPellet(1, 3);
  const before = game.powerTimer;
  game.drainEvents();
  const blinky = game.getGhost('blinky');
  placeGhostOnPac(game, blinky);
  game.resolveCollisions();
  const ev = eventsOf(game.drainEvents(), 'ghostEaten')[0];
  // 200 * 1 * 1.7 = 340
  assert.equal(ev.points, 340);
  assert.equal(ev.extended, true);
  assert.ok(Math.abs(game.powerTimer - (before + 0.8)) < 1e-9);
  assert.equal(game.ghostCombo, 1);
});

test('power expiry resets the ghost combo', () => {
  const game = new Game({ rng: seededRng(14) });
  startPlaying(game);
  game.startPowerFromPellet(1, 3);
  const blinky = game.getGhost('blinky');
  placeGhostOnPac(game, blinky);
  game.resolveCollisions();
  assert.equal(game.ghostCombo, 1);
  // Keep every other ghost safely parked.
  for (const id of ['pinky', 'inky', 'clyde']) game.getGhost(id).state = 'house';
  game.powerTimer = 0.01;
  game.drainEvents();
  game.update(0.05);
  const ev = eventsOf(game.drainEvents(), 'powerEnd');
  assert.equal(ev.length, 1);
  assert.equal(game.ghostCombo, 0);
  assert.equal(game.isPowerActive(), false);
});

test('activateFrenzy is rejected during READY', () => {
  const game = new Game({ rng: seededRng(15) });
  game.startRun();
  game.frenzyMeter = 100;
  assert.equal(game.activateFrenzy(), false);
});

test('Adrenalina (clutch) boosts score and speed at one life only', () => {
  const game = new Game({ rng: seededRng(16) });
  startPlaying(game);
  withUpgrades(game, { clutch: 1 });
  assert.equal(game.getGlobalScoreMult(), 1);
  const baseSpeed = 7.4;
  assert.ok(Math.abs(game.getPacSpeed() - baseSpeed) < 1e-9);
  game.lives = 1;
  assert.equal(game.getGlobalScoreMult(), 1.25);
  assert.ok(Math.abs(game.getPacSpeed() - baseSpeed * 1.15) < 1e-9);
  game.frenzyMeter = 100;
  game.activateFrenzy();
  assert.equal(game.getGlobalScoreMult(), 2.5);
  game.consumeAt(1, 1);
  assert.equal(game.score, 25, '10 * 2 * 1.25');
});

// ---------------------------------------------------------------------------
// Collisions, shield, death and respawn
// ---------------------------------------------------------------------------
test('shield absorbs one collision, grants invulnerability and reverses ghosts', () => {
  const game = new Game({ rng: seededRng(17) });
  startPlaying(game);
  withUpgrades(game, { shield: 1 });
  game.shield = game.stats.shieldMax; // fresh-wave shield charge
  assert.equal(game.shield, 1);
  const blinky = game.getGhost('blinky');
  placeGhostOnPac(game, blinky);
  game.resolveCollisions();
  assert.equal(game.shield, 0);
  assert.equal(game.lives, 3);
  assert.equal(game.state, 'playing');
  assert.equal(game.invulnTimer, INVULN_AFTER_SHIELD);
  assert.equal(game.runStats.shieldBlocks, 1);
  assert.equal(blinky.dir.x, -1, 'blinky was reversed by the shield burst');
  const ev = eventsOf(game.drainEvents(), 'shieldBreak');
  assert.equal(ev.length, 1);
  assert.equal(ev[0].x, game.pac.x);

  // Still invulnerable: another overlap does nothing.
  placeGhostOnPac(game, blinky);
  game.resolveCollisions();
  assert.equal(game.lives, 3);
  assert.equal(game.state, 'playing');

  // Once invulnerability ends the next hit kills.
  game.invulnTimer = 0;
  placeGhostOnPac(game, blinky);
  game.resolveCollisions();
  assert.equal(game.state, 'dying');
  assert.equal(game.lives, 2);
  assert.equal(ev.length, 1);
});

test('a hit without shield costs a life and respawns; losing all lives ends the run', () => {
  const game = new Game({ rng: seededRng(18) });
  startPlaying(game);
  const blinky = game.getGhost('blinky');

  // First life lost -> respawn READY with 1.55 s timer.
  placeGhostOnPac(game, blinky);
  game.resolveCollisions();
  assert.equal(game.state, 'dying');
  assert.equal(game.lives, 2);
  let events = game.drainEvents();
  assert.equal(eventsOf(events, 'pacDeath')[0].lives, 2);
  assert.equal(eventsOf(events, 'pacDeath')[0].level, 1);

  advance(game, DYING_TIME - 0.05);
  assert.equal(game.state, 'dying');
  game.update(0.05);
  assert.equal(game.state, 'ready');
  assert.equal(game.readyTimer, 1.55);
  events = game.drainEvents();
  const ready = eventsOf(events, 'ready')[0];
  assert.equal(ready.respawn, true);
  assert.equal(game.lives, 2);

  advanceUntil(game, () => game.state === 'playing', { maxSteps: 60 });
  assert.equal(game.state, 'playing');

  // Second life lost.
  placeGhostOnPac(game, game.getGhost('blinky'));
  game.resolveCollisions();
  advanceUntil(game, () => game.state !== 'dying', { maxSteps: 80 });
  assert.equal(game.state, 'ready');
  assert.equal(game.lives, 1);
  advanceUntil(game, () => game.state === 'playing', { maxSteps: 60 });

  // Last life lost -> game over.
  game.drainEvents();
  placeGhostOnPac(game, game.getGhost('blinky'));
  game.resolveCollisions();
  assert.equal(game.state, 'dying');
  assert.equal(game.lives, 0);
  advance(game, DYING_TIME + 0.2);
  assert.equal(game.state, 'gameover');
  events = game.drainEvents();
  const over = eventsOf(events, 'gameOver')[0];
  assert.ok(over);
  assert.equal(over.score, game.score);
  assert.equal(over.level, 1);
  assert.equal(over.stats.deaths, 3);
});

test('pause is allowed while dying and freezes the death timer', () => {
  const game = new Game({ rng: seededRng(19) });
  startPlaying(game);
  placeGhostOnPac(game, game.getGhost('blinky'));
  game.resolveCollisions();
  assert.equal(game.state, 'dying');
  assert.equal(game.pause(), true);
  assert.equal(game.paused, true);
  const timer = game.deathTimer;
  game.update(0.05);
  assert.equal(game.deathTimer, timer);
  game.resume();
});

// ---------------------------------------------------------------------------
// Fruit gems
// ---------------------------------------------------------------------------
test('fruit spawns at threshold, can be collected for tier value and charges frenzy', () => {
  const game = new Game({ rng: seededRng(20) });
  startPlaying(game);
  assert.equal(game.fruit.nextThreshold, Math.ceil(game.maze.totalPellets * 0.3));
  // Keep Pac-Man far from the fruit spot while spawning.
  game.pac.x = 1;
  game.pac.y = 1;
  game.dotsEatenLevel = game.fruit.nextThreshold;
  game.updateFruit(0);
  assert.equal(game.fruit.active, true);
  assert.equal(game.fruit.spawned, 1);
  assert.ok(Math.abs(game.fruit.timer - FRUIT_DURATION) < 1e-9);
  let ev = eventsOf(game.drainEvents(), 'fruitSpawn')[0];
  assert.deepEqual({ tier: ev.tier, value: ev.value }, { tier: 0, value: 100 });
  assert.equal(ev.x, 13.5);
  assert.equal(ev.y, 17);

  game.pac.x = 13.5;
  game.pac.y = 17;
  game.updateFruit(0);
  assert.equal(game.fruit.active, false);
  assert.equal(game.runStats.fruits, 1);
  assert.equal(game.score, 100);
  // Tier-0 crystal ("surge") adds +20 frenzy charge on top of the fruit base.
  assert.ok(Math.abs(game.frenzyMeter - (FRENZY_CHARGE.fruit + 20)) < 1e-9);
  ev = eventsOf(game.drainEvents(), 'fruitCollect')[0];
  assert.deepEqual({ points: ev.points, base: ev.base, tier: ev.tier }, { points: 100, base: 100, tier: 0 });
  // Single-fruit games do not spawn another gem on the same wave.
  assert.equal(game.fruit.spawned, 1);
  assert.equal(game.stats.fruitCount, 1);
});

test('fruit expires after its timer runs out', () => {
  const game = new Game({ rng: seededRng(21) });
  startPlaying(game);
  game.pac.x = 1;
  game.pac.y = 1;
  game.fruit.active = true;
  game.fruit.spawned = 1;
  game.fruit.timer = 0.05;
  game.updateFruit(0.1);
  assert.equal(game.fruit.active, false);
  assert.equal(game.fruit.timer, 0);
  assert.equal(eventsOf(game.drainEvents(), 'fruitExpire').length, 1);
  assert.equal(game.runStats.fruits, 0);
});

test('fruit collect is multiplied by frenzy', () => {
  const game = new Game({ rng: seededRng(22) });
  startPlaying(game);
  game.frenzyMeter = 100;
  game.activateFrenzy();
  game.fruit.active = true;
  game.fruit.spawned = 1;
  game.fruit.timer = 5;
  game.pac.x = 13.5;
  game.pac.y = 17;
  game.drainEvents();
  game.updateFruit(0);
  const ev = eventsOf(game.drainEvents(), 'fruitCollect')[0];
  assert.equal(ev.base, 100);
  assert.equal(ev.points, 200);
  assert.equal(game.score, 200);
});

test('Podwójna Porcja spawns two gems per wave at reachable thresholds', () => {
  const game = new Game({ rng: seededRng(23) });
  startPlaying(game);
  withUpgrades(game, { fruitDouble: 1 });
  assert.equal(game.stats.fruitCount, 2);
  game.pac.x = 1;
  game.pac.y = 1;

  const t1 = game.fruit.nextThreshold;
  assert.equal(t1, 74);
  game.dotsEatenLevel = t1;
  game.updateFruit(0);
  assert.equal(game.fruit.spawned, 1);
  const t2 = game.fruit.nextThreshold;
  assert.equal(t2, 153);
  assert.ok(t2 < game.maze.totalPellets, 'second threshold is reachable');
  game.pac.x = 13.5;
  game.pac.y = 17;
  game.updateFruit(0);
  assert.equal(game.runStats.fruits, 1);

  game.pac.x = 1;
  game.pac.y = 1;
  game.dotsEatenLevel = t2;
  game.updateFruit(0);
  assert.equal(game.fruit.spawned, 2);
  assert.equal(game.fruit.active, true);
  game.pac.x = 13.5;
  game.pac.y = 17;
  game.updateFruit(0);
  assert.equal(game.runStats.fruits, 2);

  // No third gem.
  const nextThreshold = game.fruit.nextThreshold;
  game.pac.x = 1;
  game.pac.y = 1;
  game.dotsEatenLevel = 244;
  game.updateFruit(0);
  assert.equal(game.fruit.spawned, 2);
  assert.equal(game.fruit.active, false);
  assert.ok(nextThreshold <= 244);
});

test('Kryształowy Apetyt raises fruit value and duration', () => {
  const game = new Game({ rng: seededRng(24) });
  startPlaying(game);
  withUpgrades(game, { fruit: 2 });
  assert.equal(game.getFruitValue(), 200);
  game.pac.x = 1;
  game.pac.y = 1;
  game.dotsEatenLevel = game.fruit.nextThreshold;
  game.updateFruit(0);
  assert.ok(Math.abs(game.fruit.timer - (FRUIT_DURATION + 8)) < 1e-9);
  assert.equal(eventsOf(game.drainEvents(), 'fruitSpawn')[0].value, 200);
});

// ---------------------------------------------------------------------------
// Extra lives and magnet
// ---------------------------------------------------------------------------
test('extra life is granted every 10,000 points, capped at max lives', () => {
  const game = new Game({ rng: seededRng(25) });
  startPlaying(game);
  game.addScore(EXTRA_LIFE_EVERY - 10, { raw: true });
  assert.equal(game.score, 9990);
  assert.equal(game.lives, 3);
  assert.equal(eventsOf(game.drainEvents(), 'extraLife').length, 0);
  game.addScore(10, { raw: true });
  assert.equal(game.score, 10000);
  assert.equal(game.lives, 4);
  assert.equal(game.nextExtraLife, 20000);
  let ev = eventsOf(game.drainEvents(), 'extraLife');
  assert.equal(ev.length, 1);
  assert.equal(ev[0].lives, 4);

  // At max lives the threshold still advances but no life is added.
  game.lives = MAX_LIVES;
  game.score = 19980;
  game.addScore(20, { raw: true });
  assert.equal(game.lives, MAX_LIVES);
  assert.equal(game.nextExtraLife, 30000);
  assert.equal(eventsOf(game.drainEvents(), 'extraLife').length, 0);
});

test('Magnes Kwantowy pulls nearby pellets into Pac-Man', () => {
  const game = new Game({ rng: seededRng(26) });
  startPlaying(game);
  withUpgrades(game, { magnet: 1 });
  assert.equal(game.stats.magnetRadius, 1.6);
  // Tile (1,1) is a dot; radius 1.6 covers (1,1), (2,1), (1,2) but not (1,3) power or (3,1).
  game.pac.x = 1;
  game.pac.y = 1;
  game.collectMagnet();
  const ev = eventsOf(game.drainEvents(), 'pellet');
  const eatenCells = ev.map((e) => `${e.c},${e.r}`).sort();
  assert.deepEqual(eatenCells, ['1,1', '1,2', '2,1']);
  assert.ok(ev.every((e) => e.magnet === true));
  assert.equal(game.maze.pelletGrid[1][3].eaten, false, 'dot at distance 2 stays on the board');
  assert.equal(game.maze.pelletGrid[3][1].eaten, false, 'power pellet at distance 2 stays on the board');
  assert.equal(game.maze.pelletGrid[3][1].type, 'power');
  assert.equal(game.pelletsRemaining, 244 - 3);
  assert.equal(game.powerTimer, 0, 'magnet should not pull the power pellet at distance 2');
});

// ---------------------------------------------------------------------------
// Level clear and augment draft
// ---------------------------------------------------------------------------
test('clearing the final pellet completes the level, adds bonus and rolls offers', () => {
  const game = new Game({ rng: seededRng(27) });
  startPlaying(game);
  for (const p of game.maze.pellets) {
    if (!(p.c === 12 && p.r === 23)) p.eaten = true;
  }
  game.pelletsRemaining = 1;
  assert.equal(game.getLevelProgress(), 243 / 244);

  advanceUntil(game, () => game.state === 'levelclear', { maxSteps: 40 });
  assert.equal(game.state, 'levelclear');
  assert.equal(game.pelletsRemaining, 0);

  const events = game.drainEvents();
  const pellet = eventsOf(events, 'pellet')[0];
  assert.ok(pellet);
  assert.equal(pellet.c, 12);
  const clear = eventsOf(events, 'levelClear')[0];
  assert.ok(clear);
  const bonus = 500 + 1 * 150;
  assert.equal(clear.bonus, bonus);
  assert.equal(clear.level, 1);
  assert.equal(game.score, 10 + bonus);
  assert.equal(clear.score, game.score);
  assert.equal(game.offers.length, 3);
  assert.equal(new Set(game.offers).size, 3);
  assert.deepEqual([...clear.offers].sort(), [...game.offers].sort());
  for (const id of game.offers) assert.ok(UPGRADES[id]);
  assert.equal(game.runStats.levelsCleared, 1);
});

test('choosing an augment advances to the next level with fresh READY state', () => {
  const game = new Game({ rng: seededRng(28) });
  startPlaying(game);
  game.completeLevel();
  game.drainEvents();
  const offers = [...game.offers];
  const chosen = game.chooseUpgrade(0);
  assert.equal(chosen.id, offers[0]);
  assert.equal(game.state, 'ready');
  assert.equal(game.level, 2);
  assert.equal(game.readyTimer, READY_TIME);
  assert.equal(game.upgradeCounts[chosen.id], 1);
  assert.deepEqual(game.offers, []);
  assert.equal(game.pelletsRemaining, game.maze.totalPellets);
  assert.equal(game.getBiome().id, 'sunset');
  assert.deepEqual(game.stats, computeStats({ [chosen.id]: 1 }));

  const events = game.drainEvents();
  const picked = eventsOf(events, 'upgradeChosen')[0];
  assert.deepEqual(picked, { type: 'upgradeChosen', id: chosen.id, stacks: 1, level: 2 });
  assert.equal(eventsOf(events, 'levelStart')[0].level, 2);
  assert.equal(eventsOf(events, 'ready')[0].intro, true);
  assert.equal(eventsOf(events, 'ready')[0].level, 2);

  // New level can transition to playing.
  advanceUntil(game, () => game.state === 'playing', { maxSteps: 80 });
  assert.equal(game.state, 'playing');
  assert.equal(game.level, 2);
  // Power duration decays on the new level (base 6.9) unless bigMouth was picked.
  if (chosen.id !== 'bigMouth') {
    assert.ok(Math.abs(game.getPowerDuration() - 6.9) < 1e-9);
  }
});

test('chooseUpgrade validates index, offers, max stacks and supports ids', () => {
  const game = new Game({ rng: seededRng(29) });
  startPlaying(game);
  game.completeLevel();
  assert.equal(game.chooseUpgrade(99), null);
  assert.equal(game.chooseUpgrade('not-an-offer'), null);
  assert.equal(game.state, 'levelclear');

  // Maxed-out upgrade is never granted.
  game.upgradeCounts = { turbo: UPGRADES.turbo.maxStacks };
  game.offers = ['turbo', 'crit', 'shield'];
  assert.equal(game.chooseUpgrade(0), null);
  assert.equal(game.state, 'levelclear');

  // Choosing by id works for a non-maxed offer.
  const picked = game.chooseUpgrade('shield');
  assert.equal(picked.id, 'shield');
  assert.equal(game.shield, 1, 'shield is applied to the new level');
  assert.equal(game.level, 2);

  // Outside levelclear, choosing is rejected.
  assert.equal(game.chooseUpgrade('crit'), null);
});

test('Zapasowe Serce grants +1 life immediately on pick', () => {
  const game = new Game({ rng: seededRng(30) });
  startPlaying(game);
  game.lives = 4;
  game.completeLevel();
  game.offers = ['extraLife', 'crit', 'shield'];
  const picked = game.chooseUpgrade(0);
  assert.equal(picked.id, 'extraLife');
  assert.equal(game.lives, 5);
  assert.equal(game.upgradeCounts.extraLife, 1);
});

test('Rezonans starts each new wave with bonus frenzy charge', () => {
  const game = new Game({ rng: seededRng(31) });
  startPlaying(game);
  withUpgrades(game, { startCharge: 2 });
  game.prepareLevel(); // re-run wave setup with the augment active
  assert.ok(Math.abs(game.frenzyMeter - 70) < 1e-9);
  game.frenzyMeter = 10;
  game.completeLevel();
  game.offers = ['crit', 'shield', 'turbo'];
  game.chooseUpgrade(0);
  // prepareLevel adds 70 on top of the carried 10.
  assert.ok(Math.abs(game.frenzyMeter - 80) < 1e-9);
});

test('frenzyReady is emitted exactly when the meter crosses 100', () => {
  const game = new Game({ rng: seededRng(32) });
  startPlaying(game);
  game.frenzyMeter = 99.9;
  game.addFrenzy(1);
  let ev = eventsOf(game.drainEvents(), 'frenzyReady');
  assert.equal(ev.length, 1);
  assert.equal(game.frenzyMeter, 100);
  game.addFrenzy(1);
  ev = eventsOf(game.drainEvents(), 'frenzyReady');
  assert.equal(ev.length, 0);
  assert.equal(game.frenzyMeter, 100, 'meter is capped at 100');
});

// ---------------------------------------------------------------------------
// Eaten ghosts return to the house from anywhere on the board
// ---------------------------------------------------------------------------
test('eaten ghosts navigate back to the house exit from varied cells', () => {
  const starts = [
    { x: 1, y: 1, dir: { x: 1, y: 0 } },
    { x: 26, y: 29, dir: { x: -1, y: 0 } },
    { x: 13, y: 23, dir: { x: -1, y: 0 } },
    { x: 6, y: 14, dir: { x: -1, y: 0 } },
    { x: 12, y: 20, dir: { x: 0, y: 1 } },
    { x: 1, y: 29, dir: { x: 1, y: 0 } },
    { x: 21, y: 5, dir: { x: -1, y: 0 } },
  ];

  for (const start of starts) {
    const game = new Game({ rng: seededRng(33) });
    startPlaying(game);
    const ghost = game.getGhost('blinky');
    assert.ok(isGhostWalkable(game.maze.rows, start.x, start.y));
    ghost.state = 'normal';
    ghost.x = start.x;
    ghost.y = start.y;
    ghost.dir = { ...start.dir };
    ghost.waypoints = [];
    game.eatGhost(ghost);
    assert.equal(ghost.state, 'eaten');

    let steps = 0;
    while (ghost.state === 'eaten' && steps++ < 3000) {
      game.moveGridGhost(ghost, 0.02);
    }
    assert.equal(ghost.state, 'entering', `ghost from (${start.x},${start.y}) reached the house exit`);
    assert.equal(ghost.x, HOUSE_EXIT.x);
    assert.equal(ghost.y, HOUSE_EXIT.y);
    assert.ok(steps < 3000);

    // Scripted path into the house.
    let guard = 0;
    while (ghost.state === 'entering' && guard++ < 200) game.updateGhost(ghost, 0.02);
    assert.equal(ghost.state, 'house');
    assert.equal(ghost.x, ghost.home.x);
    assert.equal(ghost.y, ghost.home.y);
  }
});

test('a ghost that returned home waits, leaves the house and re-enters normal play', () => {
  const game = new Game({ rng: seededRng(34) });
  startPlaying(game);
  game.playTime = 10;
  const ghost = game.getGhost('pinky');
  ghost.state = 'eaten';
  ghost.x = 1;
  ghost.y = 1;
  ghost.dir = { x: 1, y: 0 };
  ghost.waypoints = [];

  let steps = 0;
  while (ghost.state === 'eaten' && steps++ < 3000) game.moveGridGhost(ghost, 0.02);
  assert.equal(ghost.state, 'entering');
  let guard = 0;
  while (ghost.state === 'entering' && guard++ < 400) game.updateGhost(ghost, 0.02);
  assert.equal(ghost.state, 'house');
  assert.ok(ghost.releaseOverride > 10, 'house wait timer was scheduled');

  // Wait out the release delay, then ride the scripted exit. The real engine
  // advances playTime inside update(), so mirror that here.
  guard = 0;
  while (ghost.state === 'house' && guard++ < 200) {
    game.playTime += 0.02;
    game.updateGhost(ghost, 0.02);
  }
  assert.equal(ghost.state, 'leaving');
  guard = 0;
  while (ghost.state === 'leaving' && guard++ < 400) game.updateGhost(ghost, 0.02);
  assert.equal(ghost.state, 'normal');
  assert.equal(ghost.x, HOUSE_EXIT.x);
  assert.equal(ghost.y, HOUSE_EXIT.y);
  assert.equal(ghost.dir.x, -1);
});

test('ghost mode schedule transitions from scatter to chase and emits modeChange', () => {
  const game = new Game({ rng: seededRng(35) });
  startPlaying(game);
  assert.equal(game.ghostMode, 'scatter');
  assert.ok(Math.abs(game.ghostModeTimer - Math.max(2.8, 6.5)) < 1e-9);
  // Advance scatter timer directly to force the first switch.
  game.ghostModeTimer = 0.01;
  // Avoid collisions by parking every ghost in the house.
  for (const ghost of game.ghosts) ghost.state = 'house';
  game.update(0.05);
  assert.equal(game.ghostMode, 'chase');
  assert.equal(eventsOf(game.drainEvents(), 'modeChange')[0].mode, 'chase');
});

// ---------------------------------------------------------------------------
// Sanity: full-run simulation stays consistent
// ---------------------------------------------------------------------------
test('a long unattended simulation never corrupts engine state', () => {
  const game = new Game({ rng: seededRng(36) });
  startPlaying(game);
  for (let i = 0; i < 4000; i++) {
    game.update(0.05);
    if (game.state === 'gameover') break;
    if (game.state === 'levelclear') {
      game.chooseUpgrade(0);
    }
    const c = Math.round(game.pac.x);
    const r = Math.round(game.pac.y);
    assert.ok(Number.isFinite(game.pac.x) && Number.isFinite(game.pac.y));
    assert.ok(c >= 0 && c <= COLS, `pac col ${c} in range`);
    assert.ok(r >= 0 && r <= ROWS, `pac row ${r} in range`);
    for (const ghost of game.ghosts) {
      assert.ok(Number.isFinite(ghost.x) && Number.isFinite(ghost.y));
      assert.ok(ghost.x >= -1 && ghost.x <= COLS, `ghost x ${ghost.x} in range`);
      assert.ok(ghost.y >= -1 && ghost.y <= ROWS, `ghost y ${ghost.y} in range`);
    }
    assert.ok(game.pelletsRemaining >= 0);
    assert.ok(Number.isFinite(game.score));
  }
  assert.ok(game.runStats.time > 0);
});
