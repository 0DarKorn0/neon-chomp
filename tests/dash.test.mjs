import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/engine.js';
import { ABILITY_DEFS, getAbilityParams } from '../src/abilities.js';
import { isPacWalkable } from '../src/maze.js';
import { advance, advanceUntil, startPlaying } from './helpers.mjs';

function dashGame(seed = 'DASH-TEST') {
  const game = new Game({ seed, mode: 'roguelite', character: 'classic' });
  startPlaying(game);
  game.state = 'levelclear';
  game.offers = ['power_dash'];
  game.chooseUpgrade(0);
  game.state = 'playing';
  game.drainEvents();
  return game;
}

function findCorridor(game, length = 3) {
  for (let r = 1; r < game.maze.rowCount - 1; r++) {
    for (let c = 1; c < game.maze.cols - length; c++) {
      let ok = true;
      for (let i = 0; i < length; i++) {
        if (!isPacWalkable(game.maze.rows, c + i, r)) {
          ok = false;
          break;
        }
      }
      if (ok) return { c, r };
    }
  }
  return null;
}

function placePac(game, c, r, dx = 1, dy = 0) {
  game.pac.x = c;
  game.pac.y = r;
  game.pac.dir = { x: dx, y: dy };
  game.pac.nextDir = { x: dx, y: dy };
}

test('dash definition matches Phase Dash: short fast burst, 2 charges, dot recharge, ram', () => {
  const def = ABILITY_DEFS.dash;
  assert.equal(def.duration, 0.24);
  assert.equal(def.speedMult, 2.5);
  assert.equal(def.invuln, 0.38);
  assert.equal(def.charges, 2);
  assert.equal(def.rechargeDots, 11);
  assert.equal(def.ramStun, 1.5);
  assert.equal(def.ramPoints, 150);
  const p1 = getAbilityParams('dash', {}, 1);
  const p3 = getAbilityParams('dash', {}, 3);
  assert.equal(p1.maxCharges, 2);
  assert.equal(p1.rechargeDots, 11);
  assert.ok(p3.speedMult > p1.speedMult);
  assert.ok(p3.duration > p1.duration);
  assert.ok(getAbilityParams('dash', { abilityRateMult: 1.1 }, 1).rechargeDots < 11);
});

test('dash stock: 2 charges, no chaining while active, dot recharge every 11 pellets', () => {
  const game = dashGame('DASH-STOCK');
  const slot = game.equippedAbilities[0];
  assert.equal(slot.id, 'dash');
  assert.equal(slot.charges, 2);
  assert.equal(slot.charge, 100);
  const spot = findCorridor(game, 4);
  assert.ok(spot, 'corridor found');
  placePac(game, spot.c, spot.r);
  const baseSpeed = game.getPacSpeed();

  assert.equal(game.useAbility('dash'), true);
  assert.equal(slot.charges, 1);
  assert.equal(slot.charge, 0);
  assert.equal(game.abilities.dash, 100, 'one charge left = still ready');
  assert.ok(Math.abs(game.dashTimer - 0.24) < 1e-9);
  assert.ok(Math.abs(game.invulnTimer - 0.38) < 1e-9);
  assert.ok(Math.abs(game.getPacSpeed() / baseSpeed - 2.5) < 1e-9);
  assert.equal(game.useAbility('dash'), false, 'cannot dash while already dashing');

  // Time alone does not recharge Dash; dots do.
  const beforeTime = slot.charge;
  game.updateAbilities(10);
  assert.equal(slot.charge, beforeTime, 'passive time gives no dash progress');
  advance(game, 0.3);
  assert.equal(game.dashTimer, 0);
  placePac(game, spot.c, spot.r);
  assert.equal(game.useAbility('dash'), true, 'second charge fires right after the first dash ends');
  assert.equal(slot.charges, 0);
  assert.equal(game.useAbility('dash'), false, 'no charges left');
  advance(game, 0.3);
  placePac(game, spot.c, spot.r);
  assert.equal(game.useAbility('dash'), false, 'still empty after 0.3s');

  // 11 pellets = 1 charge, emitted once.
  slot.charge = 0;
  game.syncAbilitiesMap();
  let eaten = 0;
  for (const pellet of game.maze.pellets) {
    if (pellet.eaten || pellet.type !== 'dot') continue;
    game.drainEvents();
    game.consumeAt(pellet.c, pellet.r);
    eaten++;
    const recharged = game.drainEvents().filter((e) => e.type === 'dashRecharged');
    if (eaten < 11) {
      assert.equal(slot.charges, 0, `no charge before 11 dots (${eaten})`);
      assert.equal(recharged.length, 0);
    } else {
      assert.equal(slot.charges, 1);
      assert.equal(recharged.length, 1);
      break;
    }
  }
  assert.equal(eaten, 11);
  assert.equal(slot.charges, 1);
  assert.equal(game.abilities.dash, 100);

  // Full stock caps progress at 100%; one more dot does nothing while full.
  slot.charges = 2;
  slot.charge = 100;
  const extra = game.maze.pellets.find((p) => !p.eaten && p.type === 'dot');
  assert.ok(extra);
  game.drainEvents();
  game.consumeAt(extra.c, extra.r);
  assert.equal(slot.charges, 2);
  assert.equal(slot.charge, 100);
  assert.equal(game.drainEvents().filter((e) => e.type === 'dashRecharged').length, 0);
});

test('dash ram: dashing through a ghost stuns it for 1.5s (+150), once per dash, no damage', () => {
  const game = dashGame('DASH-RAM');
  const spot = findCorridor(game, 5);
  assert.ok(spot);
  placePac(game, spot.c, spot.r);
  const ghost = game.ghosts.find((g) => !g.boss);
  ghost.state = 'normal';
  ghost.x = spot.c + 0.35;
  ghost.y = spot.r;
  ghost.dir = { x: 1, y: 0 };
  ghost.stunTimer = 0;
  ghost.disguised = false;
  for (const other of game.ghosts) {
    if (other !== ghost) other.state = 'house';
  }
  const scoreBefore = game.score;
  const livesBefore = game.lives;
  game.drainEvents();
  assert.equal(game.useAbility('dash'), true);
  game.resolveCollisions();
  assert.equal(livesBefore, game.lives, 'dash invulnerability protects Pac-Man');
  assert.equal(ghost.stunTimer, 1.5);
  const events = game.drainEvents();
  const rams = events.filter((e) => e.type === 'dashRam');
  assert.equal(rams.length, 1);
  assert.equal(rams[0].id, ghost.id);
  assert.equal(rams[0].stun, 1.5);
  assert.equal(game.score - scoreBefore, 150);
  assert.equal(game.getGhostSpeed(ghost), 0, 'stunned ghost is frozen');

  // Same dash cannot ram the same ghost twice.
  game.resolveCollisions();
  assert.equal(game.drainEvents().filter((e) => e.type === 'dashRam').length, 0);

  // Stunned ghost neither moves nor kills during the stun window.
  const gx = ghost.x;
  const gy = ghost.y;
  game.state = 'ready'; // keep updatePlaying from moving Pac-Man for this assertion
  game.updateGhost(ghost, 0.5);
  assert.equal(ghost.stunTimer, 1.0);
  assert.equal(ghost.x, gx);
  assert.equal(ghost.y, gy);
  game.updateGhost(ghost, 1.01);
  assert.equal(ghost.stunTimer, 0);
  assert.ok(game.getGhostSpeed(ghost) > 0, 'ghost resumes after stun');

  // A new dash can ram the same ghost again.
  game.state = 'playing';
  game.dashTimer = 0;
  game.invulnTimer = 0;
  placePac(game, spot.c, spot.r);
  ghost.x = spot.c + 0.35;
  ghost.y = spot.r;
  ghost.state = 'normal';
  game.equippedAbilities[0].charge = 100;
  game.syncAbilitiesMap();
  game.drainEvents();
  assert.equal(game.useAbility('dash'), true);
  game.resolveCollisions();
  assert.equal(game.drainEvents().filter((e) => e.type === 'dashRam').length, 1);
});

test('dash cannot start when standing still against a wall; respawn grants half stock', () => {
  const game = dashGame('DASH-STAND');
  // Find a walkable tile fully enclosed on the right by a wall.
  let blocked = null;
  for (let r = 1; r < game.maze.rowCount - 1 && !blocked; r++) {
    for (let c = 1; c < game.maze.cols - 1 && !blocked; c++) {
      if (isPacWalkable(game.maze.rows, c, r) && !isPacWalkable(game.maze.rows, c + 1, r)) {
        blocked = { c, r };
      }
    }
  }
  assert.ok(blocked, 'wall-adjacent tile found');
  placePac(game, blocked.c, blocked.r, 1, 0);
  assert.equal(game.useAbility('dash'), false, 'blocked dash does not consume a charge');
  assert.equal(game.equippedAbilities[0].charges, 2);

  // Respawn after losing a life restores 1 of 2 charges and clears progress.
  const slot = game.equippedAbilities[0];
  slot.charges = 0;
  slot.charge = 40;
  slot.activeTimer = 0;
  game.syncAbilitiesMap();
  game.lives = 2;
  game.killPac();
  assert.equal(game.state, 'dying');
  advanceUntil(game, () => game.state !== 'dying', { maxSteps: 80 });
  assert.equal(slot.charges, 1);
  assert.equal(slot.charge, 0);
  assert.equal(game.abilities.dash, 100);
});

test('dash stock snapshot round-trip, migration from old saves and addAbilityCharge', () => {
  const game = dashGame('DASH-SNAP');
  const slot = game.equippedAbilities[0];
  slot.charges = 1;
  slot.charge = 45;
  game.dashSeq = 7;
  game.syncAbilitiesMap();
  const snap = JSON.parse(JSON.stringify(game.serialize()));
  assert.equal(snap.equippedAbilities[0].charges, 1);
  assert.equal(snap.dashSeq, 7);
  const restored = new Game({ seed: 'OTHER', mode: 'classic' });
  assert.equal(restored.loadSnapshot(snap), true);
  assert.equal(restored.equippedAbilities[0].charges, 1);
  assert.equal(restored.equippedAbilities[0].charge, 45);
  assert.equal(restored.dashSeq, 7);

  // Old v1.7 snapshot had a single bar and no charges field.
  const oldFull = JSON.parse(JSON.stringify(snap));
  delete oldFull.equippedAbilities[0].charges;
  oldFull.equippedAbilities[0].charge = 100;
  const fullRestored = new Game();
  assert.equal(fullRestored.loadSnapshot(oldFull), true);
  assert.equal(fullRestored.equippedAbilities[0].charges, 2);
  assert.equal(fullRestored.equippedAbilities[0].charge, 100);

  const oldPartial = JSON.parse(JSON.stringify(snap));
  delete oldPartial.equippedAbilities[0].charges;
  oldPartial.equippedAbilities[0].charge = 50;
  const partialRestored = new Game();
  assert.equal(partialRestored.loadSnapshot(oldPartial), true);
  assert.equal(partialRestored.equippedAbilities[0].charges, 0);
  assert.equal(partialRestored.equippedAbilities[0].charge, 50);

  // Explicit charge effects (shop/echo/crit) feed dash recharge, granting a charge at 100%.
  const boosted = dashGame('DASH-CHARGE');
  const bSlot = boosted.equippedAbilities[0];
  bSlot.charges = 0;
  bSlot.charge = 0;
  boosted.syncAbilitiesMap();
  boosted.drainEvents();
  boosted.addAbilityCharge(60, 'test');
  assert.equal(bSlot.charges, 0);
  assert.ok(Math.abs(bSlot.charge - 60) < 1e-9);
  boosted.addAbilityCharge(50, 'test');
  assert.equal(bSlot.charges, 1);
  assert.ok(bSlot.charge < 100, 'overflow spills into the next charge progress');
  assert.equal(boosted.drainEvents().filter((e) => e.type === 'abilityCharged').length, 1);
});

test('dash update loop: actual movement covers a short fast burst and stun survives snapshot', () => {
  const game = dashGame('DASH-MOVE');
  const spot = findCorridor(game, 6);
  assert.ok(spot);
  placePac(game, spot.c, spot.r);
  const ghost = game.ghosts.find((g) => !g.boss);
  ghost.state = 'normal';
  ghost.x = spot.c + 1.5;
  ghost.y = spot.r;
  ghost.stunTimer = 0;
  ghost.disguised = false;
  const startX = game.pac.x;
  assert.equal(game.useAbility('dash'), true);
  advance(game, 0.15);
  assert.ok(game.pac.x > startX + 2, `dash covers ground quickly (${startX} -> ${game.pac.x})`);
  // Give the ghost the stun through collisions and verify snapshot keeps it.
  ghost.stunTimer = 1.2;
  ghost.lastRamDash = game.dashSeq;
  const snap = JSON.parse(JSON.stringify(game.serialize()));
  const restored = new Game();
  assert.equal(restored.loadSnapshot(snap), true);
  const rGhost = restored.ghosts.find((g) => g.id === ghost.id);
  assert.ok(Math.abs(rGhost.stunTimer - 1.2) < 1e-9);
  assert.equal(rGhost.lastRamDash, game.dashSeq);
});
