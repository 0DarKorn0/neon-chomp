import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/engine.js';

function createGame(opts = {}) {
  return new Game({ seed: opts.seed || 'V17TEST', mode: opts.mode || 'roguelite', ascension: opts.ascension || 0 });
}

test('v1.7 goldCourier: spawns at <=45% pellets, flees, pays +2 tokens/+600/+20 frenzy, survives snapshot', () => {
  const game = createGame({ seed: 'COURIER1' });
  game.level = 2;
  game.prepareLevel();
  game.state = 'playing';
  game.pelletsRemaining = Math.floor(game.maze.totalPellets * 0.44);
  game.drainEvents();
  game.updateMidWaveEncounters(0.05);

  assert.ok(game.goldCourier, 'goldCourier should spawn');
  assert.ok(Math.hypot(game.goldCourier.x - game.pac.x, game.goldCourier.y - game.pac.y) >= 7);
  assert.ok(game.drainEvents().some((e) => e.type === 'courierSpawn'));

  // Snapshot round-trip preserves courier & spawned flag
  const snap = JSON.parse(JSON.stringify(game.serialize()));
  const restored = createGame();
  assert.equal(restored.loadSnapshot(snap), true);
  assert.ok(restored.goldCourier);
  assert.equal(restored.courierSpawnedThisWave, true);

  // Move Pac-Man onto courier to catch it
  game.goldCourier.x = game.pac.x;
  game.goldCourier.y = game.pac.y;
  game.tokens = 0;
  game.score = 0;
  game.frenzyMeter = 0;
  game.drainEvents();
  game.updateMidWaveEncounters(0.05);
  assert.equal(game.goldCourier, null);
  assert.equal(game.tokens, 2);
  assert.equal(game.score, 600);
  assert.ok(game.frenzyMeter >= 20, `expected >= 20 frenzy from courier, got ${game.frenzyMeter}`);
  assert.ok(game.drainEvents().some((e) => e.type === 'courierCaught' && e.tokens === 2));

  // Does not respawn twice in the same wave
  game.updateMidWaveEncounters(0.05);
  assert.equal(game.goldCourier, null);
});

test('v1.7 overchargeZone: spawns at <=65% pellets, grants 2x score & +50% frenzy, expires & survives snapshot', () => {
  const game = createGame({ seed: 'ZONE1' });
  game.level = 3;
  game.prepareLevel();
  game.state = 'playing';
  game.pelletsRemaining = Math.floor(game.maze.totalPellets * 0.64);
  game.drainEvents();
  game.updateMidWaveEncounters(0.05);

  assert.ok(game.overchargeZone, 'overchargeZone should spawn');
  assert.ok(game.drainEvents().some((e) => e.type === 'overchargeZoneStart'));

  // Move Pac-Man outside vs inside zone
  game.pac.x = game.overchargeZone.cx;
  game.pac.y = game.overchargeZone.cy;
  assert.equal(game.isPacInOverchargeZone(), true);
  game.frenzyMeter = 0;
  game.addFrenzy(10);
  const insideFrenzy = game.frenzyMeter;
  assert.ok(Math.abs(insideFrenzy - 15) < 1e-6, `expected +50% frenzy inside zone, got ${insideFrenzy}`);
  assert.ok(Math.abs(game.getGlobalScoreMult() - 2) < 1e-6);

  // Snapshot round-trip
  const snap = JSON.parse(JSON.stringify(game.serialize()));
  const restored = createGame();
  assert.equal(restored.loadSnapshot(snap), true);
  assert.ok(restored.overchargeZone);
  assert.equal(restored.overchargeSpawnedThisWave, true);

  // Expires cleanly
  game.overchargeZone.timer = 0.02;
  game.drainEvents();
  game.updateMidWaveEncounters(0.05);
  assert.equal(game.overchargeZone, null);
  assert.ok(game.drainEvents().some((e) => e.type === 'overchargeZoneEnd'));
});

test('v1.7 boss Phase 2 telegraph: emits bossTelegraph and executes signature twist after 0.9s', () => {
  const game = createGame({ seed: 'BOSS-TEL' });
  game.level = 4;
  game.prepareLevel();
  game.state = 'playing';
  const boss = game.ghosts.find((g) => g.boss);
  assert.ok(boss);
  boss.state = 'normal';
  boss.phase = 1;
  boss.maxArmor = 4;
  boss.armor = 3; // Next hit -> armor 2 (ratio 0.5 => phase 2)
  boss.hitCooldown = 0;
  boss.telegraphTimer = 0;
  boss.telegraphPending = false;
  const ghostsBefore = game.ghosts.length + (game.pendingGhosts ? game.pendingGhosts.length : 0);

  game.drainEvents();
  game.biteGhost(boss);
  assert.equal(boss.phase, 2);
  assert.ok(boss.telegraphTimer > 0.8 && boss.telegraphTimer <= 0.9);
  assert.equal(boss.telegraphPending, true);
  assert.ok(game.drainEvents().some((e) => e.type === 'bossTelegraph' && e.id === boss.id));

  // Advancing 1.0s executes the Phase 2 twist (overlord summons 1 minion)
  game.updateGhost(boss, 1.0);
  assert.equal(boss.telegraphPending, false);
  const ghostsAfter = game.ghosts.length + (game.pendingGhosts ? game.pendingGhosts.length : 0);
  assert.ok(ghostsAfter >= ghostsBefore + 1 || boss.dashing > 0, 'expected Phase 2 signature twist');

  // Ashlord charge twist test
  const ash = { ...boss, id: 'ashlord', bossStyle: 'charge', telegraphTimer: 0.1, telegraphPending: true, dashing: 0 };
  game.triggerBossPhase2Twist(ash);
  assert.equal(ash.dashing, 1.8);
});
