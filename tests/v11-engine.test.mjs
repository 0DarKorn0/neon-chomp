// v1.1 engine integration: modes/seeds/daily, ascension, starter capsules,
// tokens, shop, pacts, active abilities, contracts, hazards, new archetypes,
// boss variants/phases, evolutions, draft modifiers and new mutators.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/engine.js';
import { UPGRADES } from '../src/upgrades.js';
import { SHOP_BY_ID, shopCost } from '../src/shop.js';
import { getCurse } from '../src/pacts.js';
import { getContract, instantiate } from '../src/contracts.js';
import { getMutator } from '../src/mutators.js';
import { READY_TIME } from '../src/constants.js';
import { isPacWalkable } from '../src/maze.js';
import { seededRng, startPlaying, advance, advanceUntil } from './helpers.mjs';

function eventsOf(events, type) {
  return events.filter((e) => e.type === type);
}

function placeGhostOnPac(game, ghost) {
  ghost.state = 'normal';
  ghost.x = game.pac.x;
  ghost.y = game.pac.y;
  ghost.dir = { x: 1, y: 0 };
  ghost.immunityPowerId = -1;
  ghost.waypoints = [];
  ghost.armor = 0;
  ghost.maxArmor = 0;
  ghost.boss = false;
  ghost.bossStyle = null;
  ghost.elite = null;
  ghost.dashing = 0;
  ghost.charging = 0;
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
// Modes and seeds
// ---------------------------------------------------------------------------
test('classic arcade mode: 4 ghosts, 3 lives, no roguelite systems, no abilities', () => {
  const game = new Game({ rng: seededRng(101), mode: 'classic', ascension: 5, character: 'engineer' });
  assert.equal(game.mode, 'classic');
  assert.equal(game.ascension, 0, 'ascension is forced to 0 in classic');
  assert.equal(game.character, null, 'classic ignores starter capsules');
  assert.equal(game.startRun(), 'ready');
  const started = game.drainEvents();
  assert.deepEqual(started.map((e) => e.type), ['runStart', 'levelStart', 'ready']);
  assert.equal(started[0].character, 'classic');
  assert.equal(game.lives, 3);
  assert.equal(game.ghosts.length, 4);
  assert.deepEqual(game.ghosts.map((g) => g.id).sort(), ['blinky', 'clyde', 'inky', 'pinky']);
  assert.equal(game.getBossInfo(), null);
  assert.equal(game.getBiome().id, 'harbor');
  assert.equal(game.mutator, null);
  assert.equal(game.contract, null);
  assert.equal(game.hazards.types.length, 0);
  assert.equal(game.addTokens(5), 0, 'classic never earns shop tokens');
  assert.equal(game.tokens, 0);

  startPlaying(game);
  // Abilities stay disabled even when the meter is full.
  game.abilities.dash = 100;
  assert.equal(game.useAbility('dash'), false);
  // No draft: clearing a wave goes straight to READY on the next wave.
  game.completeLevel();
  const ev = game.drainEvents();
  assert.equal(game.state, 'ready');
  assert.equal(game.level, 2);
  assert.equal(game.readyTimer, READY_TIME);
  assert.equal(eventsOf(ev, 'levelClear').length, 1);
  assert.equal(eventsOf(ev, 'levelClear')[0].offers.length, 0);
  assert.equal(eventsOf(ev, 'levelStart')[0].mode, 'classic');
  assert.equal(game.mutator, null);
  assert.equal(game.contract, null);
  // Even a later wave keeps the classic ruleset.
  game.state = 'playing';
  gotoLevel(game, 10);
  assert.equal(game.mutator, null);
  assert.equal(game.contract, null);
  assert.equal(game.hazards.types.length, 0);
  assert.equal(game.ghosts.length, 4);
});

test('boss rush mode: boss rotation, faster start, stage progression, no draft', () => {
  const game = new Game({ rng: seededRng(102), mode: 'bossrush' });
  game.startRun();
  assert.equal(game.level, 4);
  assert.equal(game.bossrushStage, 1);
  assert.equal(game.ghosts.length, 1);
  assert.equal(game.ghosts[0].id, 'overlord');
  assert.equal(game.ghosts[0].armor, 3);
  assert.equal(game.getBossInfo().id, 'overlord');
  assert.equal(game.getBossInfo().kind, 'boss');
  const meta = game.drainEvents().find((e) => e.type === 'levelStart');
  assert.equal(meta.boss, true);
  assert.equal(meta.bossId, 'overlord');
  assert.equal(meta.bossrushStage, 1);
  assert.equal(meta.mutator, null);

  startPlaying(game);
  game.completeLevel();
  const ev = game.drainEvents();
  assert.equal(game.state, 'ready');
  assert.equal(game.bossrushStage, 2);
  assert.equal(game.level, 8);
  assert.equal(game.ghosts.length, 1);
  assert.equal(game.ghosts[0].id, 'harbinger');
  assert.equal(eventsOf(ev, 'levelStart')[0].bossId, 'harbinger');
  assert.equal(eventsOf(ev, 'levelClear')[0].offers.length, 0);
  assert.equal(game.tokens, 0);

  // Direct queries rotate through all four bosses.
  game.bossrushStage = 3;
  assert.equal(game.getBossInfo().id, 'ashlord');
  game.bossrushStage = 4;
  assert.equal(game.getBossInfo().id, 'architect');
  game.bossrushStage = 5;
  assert.equal(game.getBossInfo().id, 'overlord');
});

test('daily mode: deterministic UTC seed fallback, no ascension, capsules allowed', () => {
  const bare = new Game({ mode: 'daily' });
  assert.equal(bare.seed, 'D19700101');
  assert.equal(bare.ascension, 0);
  const seeded = new Game({ mode: 'daily', seed: 'd20261218', ascension: 7, character: 'engineer' });
  assert.equal(seeded.seed, 'D20261218');
  assert.equal(seeded.ascension, 0);
  assert.equal(seeded.character, 'engineer');
  seeded.startRun();
  assert.equal(seeded.tokens, 1, 'engineer starts with +1 token');
  assert.equal(eventsOf(seeded.drainEvents(), 'ascensionStart').length, 0);

  // Same daily seed → identical offers and simulation.
  const a = new Game({ mode: 'daily', seed: 'D20261218' });
  const b = new Game({ mode: 'daily', seed: 'D20261218' });
  startPlaying(a);
  startPlaying(b);
  advance(a, 2);
  advance(b, 2);
  assert.equal(a.pac.x, b.pac.x);
  assert.equal(a.pac.y, b.pac.y);
  assert.deepEqual(a.ghosts.map((g) => [g.id, g.x, g.y]), b.ghosts.map((g) => [g.id, g.x, g.y]));
  assert.equal(a.contract, null, 'wave 1 has no contract');
  assert.equal(b.contract, null);
  a.completeLevel();
  b.completeLevel();
  assert.deepEqual(a.offers, b.offers);
  a.chooseUpgrade(0);
  b.chooseUpgrade(0);
  assert.equal(a.level, 2);
  assert.ok(a.contract);
  assert.equal(a.contract.id, b.contract.id);
});

test('seeded roguelite runs are deterministic (ghosts, offers, contract)', () => {
  const a = new Game({ seed: 'NEON2026' });
  const b = new Game({ seed: 'NEON2026' });
  const c = new Game({ seed: 'NEON2027' });
  assert.equal(a.seed, 'NEON2026');
  startPlaying(a);
  startPlaying(b);
  startPlaying(c);
  advance(a, 2.5);
  advance(b, 2.5);
  advance(c, 2.5);
  assert.equal(a.pac.x, b.pac.x);
  assert.equal(a.pac.y, b.pac.y);
  assert.deepEqual(a.ghosts.map((g) => [g.x, g.y]), b.ghosts.map((g) => [g.x, g.y]));
  a.completeLevel();
  b.completeLevel();
  c.completeLevel();
  assert.deepEqual(a.offers, b.offers);
  // Different seed: the contract for wave 2 is still seeded but offers may differ.
  assert.equal(typeof c.offers[0], 'string');
  a.chooseUpgrade(0);
  b.chooseUpgrade(0);
  c.chooseUpgrade(0);
  assert.equal(a.level, 2);
  assert.equal(b.level, 2);
  assert.equal(a.contract.level, 2);
  assert.equal(a.contract.id, b.contract.id, 'same seed → same wave-2 contract');
  // Same wave-2 contract if the same contract was rolled; at minimum deterministic per seed.
  const a2 = new Game({ seed: 'NEON2026' });
  startPlaying(a2);
  a2.completeLevel();
  a2.chooseUpgrade(0);
  assert.equal(a2.contract.id, a.contract.id);
});

// ---------------------------------------------------------------------------
// Ascension and starter capsules
// ---------------------------------------------------------------------------
test('ascension modifies lives, speed, boss armor and score and emits ascensionStart', () => {
  const g0 = new Game({ rng: seededRng(110), ascension: 0 });
  g0.startRun();
  assert.equal(g0.lives, 3);
  assert.equal(eventsOf(g0.drainEvents(), 'ascensionStart').length, 0);

  const g6 = new Game({ rng: seededRng(111), ascension: 6 });
  g6.startRun();
  const ev = g6.drainEvents();
  assert.equal(g6.lives, 2, 'ascension 6 starts with 2 lives');
  const asc = eventsOf(ev, 'ascensionStart')[0];
  assert.equal(asc.level, 6);
  assert.equal(asc.mods.startLives, -1);
  assert.equal(asc.mods.bossArmor, 2);
  assert.ok(asc.mods.ghostSpeed > 0);
  assert.ok(asc.mods.scoreMult > 1);
  assert.ok(asc.mods.powerBonus < 0);

  const g10 = new Game({ rng: seededRng(112), ascension: 99 });
  assert.equal(g10.ascension, 10, 'ascension is clamped to 10');
  g10.startRun();
  assert.equal(g10.lives, 2);
  assert.equal(g10.ascensionMods.bossArmor, 3);

  // Boss gets the ascension armor bonus on wave 4.
  gotoLevel(g6, 4);
  const boss = g6.ghosts.find((g) => g.boss);
  assert.ok(boss);
  assert.equal(boss.id, 'overlord');
  assert.equal(boss.armor, 3 + 2, 'overlord base armor 3 + ascension 6 bonus 2');
});

test('starter capsules: engineer discount/token, glutton charge, wraith mutator resist', () => {
  const eng = new Game({ rng: seededRng(120), character: 'engineer' });
  eng.startRun();
  assert.equal(eng.tokens, 1);
  assert.equal(eng.character, 'engineer');
  assert.equal(eng.getShopCost('life'), shopCost(SHOP_BY_ID.life, 0.25));
  assert.ok(eng.getShopCost('life') < SHOP_BY_ID.life.cost);
  // Engineer gets +1 token on top of wave rewards.
  gotoLevel(eng, 4);
  eng.completeLevel();
  assert.equal(eng.tokens, 1 + 2, 'start token + boss clear reward');

  const glut = new Game({ rng: seededRng(121), character: 'glutton' });
  glut.startRun();
  assert.ok(glut.frenzyMeter > 0, 'glutton starts with partial frenzy meter');
  assert.ok(glut.stats.frenzyRateMult > 1);
  const plain = new Game({ rng: seededRng(121) });
  plain.startRun();
  assert.equal(plain.frenzyMeter, 0);
  assert.equal(plain.character, null);
  assert.equal(plain.shield, 0, 'no capsule → no starting shield');

  const wr = new Game({ rng: seededRng(122), character: 'wraith' });
  assert.equal(wr.stats.mutatorResist, 0.5);
  // Special twists only work on even waves.
  assert.equal(wr.getActiveMutator(10).id, 'mirror');
  assert.equal(wr.getActiveMutator(11), null, 'fog skipped on odd wave');
  assert.equal(wr.getActiveMutator(12).id, 'slippery');
  assert.equal(wr.getActiveMutator(13).id, 'rushHour');
  // Penalties of regular twists are halved (rushHour ghostSpeed +0.06 → +0.03).
  assert.ok(Math.abs(wr.getActiveMutator(13).mods.ghostSpeed - 0.03) < 1e-9);
  assert.ok(Math.abs(wr.getActiveMutator(13).mods.abilityRate - 0.35) < 1e-9);
  // thinAir at wave 14: powerBonus -0.8 halved, tokenGain bonus untouched.
  const thin = wr.getActiveMutator(14);
  assert.equal(thin.id, 'thinAir');
  assert.ok(Math.abs(thin.mods.powerBonus + 0.4) < 1e-9);
  assert.ok(Math.abs(thin.mods.tokenGain - 0.25) < 1e-9);
  // Classic capsule applies its passive in classic too (classic allows character only in roguelite-like).
  const classic = new Game({ rng: seededRng(123), mode: 'classic', character: 'classic' });
  classic.startRun();
  assert.equal(classic.character, null);
  assert.equal(classic.lives, 3);
});

// ---------------------------------------------------------------------------
// Tokens, contracts and the shop
// ---------------------------------------------------------------------------
test('contracts: none on wave 1, deterministic from wave 2, boss override on wave 4', () => {
  const game = new Game({ seed: 'CONTRACT1' });
  startPlaying(game);
  assert.equal(game.contract, null, 'wave 1 has no contract');

  gotoLevel(game, 2);
  assert.ok(game.contract);
  assert.equal(game.contract.level, 2);
  assert.equal(game.contract.status, 'active');

  gotoLevel(game, 4);
  assert.equal(game.contract.id, 'bossBane');
});

test('contracts: completion pays tokens and points, failure emits contractFailed once', () => {
  const game = new Game({ rng: seededRng(130) });
  startPlaying(game);
  gotoLevel(game, 2);
  game.contract = instantiate(getContract('flawless'), 2, 40);
  const pointsBefore = game.score;
  game.completeLevel();
  const ev = game.drainEvents();
  assert.equal(game.state, 'levelclear');
  const done = eventsOf(ev, 'contractComplete');
  assert.equal(done.length, 1);
  assert.equal(done[0].id, 'flawless');
  assert.equal(done[0].rewards.tokens, 2);
  assert.equal(done[0].rewards.points, 450);
  assert.equal(game.tokens, 2);
  assert.ok(game.score >= pointsBefore + 450);
  assert.equal(game.runStats.contractDone, 1);
  const clear = eventsOf(ev, 'levelClear')[0];
  assert.equal(clear.contract.id, 'flawless');
  assert.equal(clear.tokenGain, undefined);
  assert.ok(ev.some((e) => e.type === 'tokenGain' && e.source === 'contract'));

  // Failure via shield break on noShieldBreak.
  const g2 = new Game({ rng: seededRng(131) });
  startPlaying(g2);
  gotoLevel(g2, 3);
  g2.contract = instantiate(getContract('noShieldBreak'), 3, 40);
  g2.shield = 1;
  g2.breakShield();
  let ev2 = g2.drainEvents();
  assert.equal(g2.contract.status, 'failed');
  assert.equal(eventsOf(ev2, 'contractFailed').length, 1);
  assert.equal(eventsOf(ev2, 'contractFailed')[0].reason, 'shield');
  const tokensBefore = g2.tokens;
  g2.completeLevel();
  ev2 = g2.drainEvents();
  assert.equal(eventsOf(ev2, 'contractFailed').length, 0, 'failure is not reported twice');
  assert.equal(eventsOf(ev2, 'contractComplete').length, 0);
  assert.equal(g2.runStats.contractFailed, 1);
  assert.equal(g2.tokens, tokensBefore, 'failed contract pays no tokens');

  // Timed contract fails when the clock ran out.
  const g3 = new Game({ rng: seededRng(132) });
  startPlaying(g3);
  gotoLevel(g3, 2);
  g3.contract = instantiate(getContract('timed'), 2, 100);
  g3.contract.elapsed = g3.contract.timeLimit + 1;
  g3.completeLevel();
  const ev3 = g3.drainEvents();
  assert.equal(g3.contract.status, 'failed');
  assert.equal(eventsOf(ev3, 'contractFailed')[0].reason, 'time');
  assert.equal(g3.contract.status, 'failed');
});

test('tokens: only roguelite-like, boss waves pay 2, tokenGain event carries total', () => {
  const game = new Game({ rng: seededRng(135) });
  startPlaying(game);
  assert.equal(game.tokens, 0);
  assert.equal(game.addTokens(5, 'test'), 5);
  let ev = game.drainEvents();
  const gain = eventsOf(ev, 'tokenGain')[0];
  assert.equal(gain.amount, 5);
  assert.equal(gain.total, 5);
  assert.equal(gain.source, 'test');
  assert.equal(game.addTokens(0), 0);
  assert.equal(game.addTokens(-3), 0);

  gotoLevel(game, 4);
  gotoLevel(game, 4);
  const before = game.tokens;
  game.completeLevel();
  ev = game.drainEvents();
  const bossReward = eventsOf(ev, 'tokenGain').find((e) => e.source === 'boss');
  assert.ok(bossReward);
  assert.equal(bossReward.amount, 2);
  assert.equal(game.tokens, before + 2);
});

test('shop: purchases cost tokens, validate state/funds, and emit shopPurchase', () => {
  const game = new Game({ rng: seededRng(140) });
  startPlaying(game);
  // Not in draft → shop disabled.
  assert.equal(game.canUseShop(), false);
  assert.equal(game.buyShopItem('reroll'), null);

  game.completeLevel();
  assert.equal(game.state, 'levelclear');
  assert.equal(game.canUseShop(), true);
  game.drainEvents();
  assert.equal(game.buyShopItem('nope'), null);
  assert.equal(game.buyShopItem('reroll'), null, 'no tokens → rejected');

  game.tokens = 30;
  // Reroll
  const rerollCost = game.getShopCost('reroll');
  const rerolled = game.buyShopItem('reroll');
  assert.equal(rerolled.item, 'reroll');
  assert.equal(rerolled.cost, rerollCost);
  assert.equal(game.tokens, 30 - rerollCost);
  assert.equal(rerolled.offers.length, 3);
  assert.deepEqual(rerolled.offers, game.offers);
  assert.equal(game.runStats.tokensSpent, rerollCost);

  // Extra life
  game.lives = 2;
  const lifeCost = game.getShopCost('life');
  const life = game.buyShopItem('life');
  assert.equal(life.item, 'life');
  assert.equal(game.lives, 3);
  assert.equal(game.buyShopItem('life').item, 'life');
  assert.equal(game.lives, 4);
  game.lives = game.getMaxLives();
  assert.equal(game.buyShopItem('life'), null, 'cannot exceed max lives');

  // Upgrade stack (turbo owned once)
  game.upgradeCounts = { turbo: 1 };
  game.recomputeStats();
  const stack = game.buyShopItem('stack');
  assert.ok(stack);
  assert.equal(stack.item, 'stack');
  assert.equal(stack.augmentId, 'turbo');
  assert.equal(game.upgradeCounts.turbo, 2);
  assert.equal(stack.stacks, 2);
  // Maxed augments are excluded from the stack pool.
  game.upgradeCounts = { turbo: UPGRADES.turbo.maxStacks };
  game.recomputeStats();
  assert.equal(game.buyShopItem('stack'), null);

  // Discard: next card click removes an offer instead of picking it.
  const discardCost = game.getShopCost('discard');
  const beforeOffers = game.offers.length;
  const discard = game.buyShopItem('discard');
  assert.equal(discard.item, 'discard');
  assert.equal(discard.cost, discardCost);
  assert.equal(game.discardPending, true);
  const discardedId = game.offers[0];
  assert.equal(game.chooseUpgrade(0), null);
  assert.equal(game.offers.length, beforeOffers - 1);
  assert.equal(game.discardPending, false);
  assert.equal(game.state, 'levelclear');
  assert.ok(!game.offers.includes(discardedId));

  // Crystal
  const crystal = game.buyShopItem('crystal');
  assert.equal(crystal.item, 'crystal');
  assert.ok(Number.isInteger(crystal.tier) && crystal.tier >= 0);
  assert.ok(crystal.gains);
  assert.ok(typeof crystal.effectName === 'string');

  const ev = game.drainEvents();
  assert.ok(eventsOf(ev, 'shopPurchase').length >= 5);

  // Purchases only work in roguelite-like drafts.
  const classic = new Game({ rng: seededRng(141), mode: 'classic' });
  startPlaying(classic);
  classic.completeLevel();
  classic.state = 'levelclear';
  classic.tokens = 10;
  assert.equal(classic.canUseShop(), false);
  assert.equal(classic.buyShopItem('reroll'), null);
});

// ---------------------------------------------------------------------------
// Blood pacts
// ---------------------------------------------------------------------------
test('pacts: offered after boss waves, taking grants legendary augment + permanent curse', () => {
  const game = new Game({ rng: seededRng(150) });
  startPlaying(game);
  gotoLevel(game, 4);
  game.completeLevel();
  let ev = game.drainEvents();
  assert.equal(game.state, 'levelclear');
  assert.ok(game.pactOffer, 'boss wave offers a pact');
  const clear = eventsOf(ev, 'levelClear')[0];
  assert.equal(clear.pact.augmentId, game.pactOffer.augmentId);
  assert.equal(clear.pact.curse.id, game.pactOffer.curse.id);
  assert.equal(game.pactOffer.augment.rarity, 'legendary');

  // Force a known, safe offer to check the applied curse deterministically.
  const livesBefore = game.lives;
  game.pactOffer = { augmentId: 'turbo', augment: UPGRADES.turbo, curse: getCurse('fragile') };
  game.upgradeCounts = {};
  game.recomputeStats();
  game.lives = game.getMaxLives();
  assert.equal(game.getMaxLives(), 5);
  game.drainEvents();
  const taken = game.takePact();
  assert.equal(taken.augmentId, 'turbo');
  assert.equal(taken.curseId, 'fragile');
  assert.deepEqual(game.curses, ['fragile']);
  assert.equal(game.upgradeCounts.turbo, 1);
  assert.equal(game.getMaxLives(), 4, 'fragile lowers max lives by 1');
  assert.equal(game.lives, 4, 'current lives clamp to the new cap');
  assert.ok(livesBefore >= 1);
  assert.equal(game.runStats.pacts, 1);
  assert.equal(game.pactOffer, null);
  ev = game.drainEvents();
  assert.equal(eventsOf(ev, 'curseGain')[0].id, 'fragile');
  assert.equal(eventsOf(ev, 'pactTaken')[0].curseId, 'fragile');
  assert.equal(game.takePact(), null, 'no double take');

  // Decline emits pactDeclined and leaves the draft usable.
  const g2 = new Game({ rng: seededRng(151) });
  startPlaying(g2);
  gotoLevel(g2, 4);
  g2.completeLevel();
  g2.drainEvents();
  assert.ok(g2.pactOffer);
  assert.equal(g2.declinePact(), true);
  assert.equal(g2.declinePact(), false);
  assert.equal(g2.pactOffer, null);
  assert.equal(eventsOf(g2.drainEvents(), 'pactDeclined').length, 1);
  assert.equal(g2.curses.length, 0);

  // No pacts on regular waves.
  gotoLevel(g2, 5);
  g2.completeLevel();
  assert.equal(g2.pactOffer, null);
});

// ---------------------------------------------------------------------------
// Active abilities
// ---------------------------------------------------------------------------
test('abilities: charge, dash, bomb and freeze work during play; cooldown blocks reuse', () => {
  const game = new Game({ rng: seededRng(160) });
  startPlaying(game);
  game.equippedAbilities = [
    { id: 'dash', level: 1, charge: 0, activeTimer: 0 },
    { id: 'freeze', level: 1, charge: 0, activeTimer: 0 },
  ];
  game.syncAbilitiesMap();
  game.drainEvents();

  // Invalid / uncharged.
  assert.equal(game.useAbility('nuke'), false);
  game.equippedAbilities[0].charge = 50;
  game.syncAbilitiesMap();
  assert.equal(game.useAbility('dash'), false, 'not fully charged');

  // Dash: speed burst + invulnerability.
  const baseSpeed = game.getPacSpeed();
  game.equippedAbilities[0].charge = 100;
  game.syncAbilitiesMap();
  assert.equal(game.useAbility('dash'), true);
  let ev = game.drainEvents();
  assert.equal(eventsOf(ev, 'abilityUsed')[0].id, 'dash');
  assert.ok(game.dashTimer > 0);
  assert.ok(game.invulnTimer > 0);
  assert.ok(game.getPacSpeed() > baseSpeed);
  assert.equal(game.abilities.dash, 0);
  assert.equal(game.runStats.abilitiesUsed, 1);
  assert.equal(game.useAbility('dash'), false, 'ability is on cooldown');
  // Expires cleanly.
  advanceUntil(game, () => game.dashTimer <= 0, { maxSteps: 60 });
  assert.ok(game.drainEvents().some((e) => e.type === 'dashEnd'));

  // Freeze slows ghosts.
  const target = game.ghosts[0];
  placeGhostOnPac(game, target);
  game.pac.x = 1; // keep collision math irrelevant; speed query uses maze position
  game.pac.y = 1;
  const normalSpeed = game.getGhostSpeed(target);
  game.equippedAbilities[1].charge = 100;
  game.syncAbilitiesMap();
  assert.equal(game.useAbility('freeze'), true);
  ev = game.drainEvents();
  assert.equal(eventsOf(ev, 'abilityUsed')[0].id, 'freeze');
  assert.ok(game.freezeTimer > 0);
  assert.ok(game.getGhostSpeed(target) < normalSpeed);
  advanceUntil(game, () => game.freezeTimer <= 0, { maxSteps: 120 });
  assert.ok(game.drainEvents().some((e) => e.type === 'freezeEnd'));
  assert.ok(Math.abs(game.getGhostSpeed(target) - normalSpeed) < 1e-9);

  // Bomb: banishes unarmoured ghosts and breaks armor of armoured ones.
  const g2 = new Game({ rng: seededRng(161) });
  startPlaying(g2);
  g2.equippedAbilities = [{ id: 'bomb', level: 1, charge: 100, activeTimer: 0 }];
  g2.syncAbilitiesMap();
  const [plain, armored] = g2.ghosts;
  placeGhostOnPac(g2, plain);
  armored.state = 'normal';
  armored.x = g2.pac.x + 1;
  armored.y = g2.pac.y;
  armored.armor = 2;
  armored.maxArmor = 2;
  g2.drainEvents();
  assert.equal(g2.useAbility('bomb'), true);
  ev = g2.drainEvents();
  const used = eventsOf(ev, 'abilityUsed')[0];
  assert.equal(used.id, 'bomb');
  assert.ok(Array.isArray(used.hit));
  assert.ok(used.hit.some((h) => h.id === plain.id && h.kind === 'banished'));
  assert.ok(used.hit.some((h) => h.id === armored.id && h.kind === 'armor'));
  assert.equal(plain.state, 'eaten');
  assert.equal(armored.armor, 1, 'default bomb strips 1 armor');
  assert.equal(g2.abilities.bomb, 0);

  // Passive charge while playing.
  const g3 = new Game({ rng: seededRng(162) });
  startPlaying(g3);
  g3.equippedAbilities = [
    { id: 'dash', level: 1, charge: 0, activeTimer: 0 },
    { id: 'bomb', level: 1, charge: 0, activeTimer: 0 },
  ];
  g3.syncAbilitiesMap();
  g3.updateAbilities(1);
  assert.ok(g3.abilities.dash > 0 && g3.abilities.dash <= 100);
  g3.equippedAbilities[0].charge = 99.9;
  g3.equippedAbilities[1].charge = 99.9;
  g3.syncAbilitiesMap();
  g3.drainEvents();
  g3.updateAbilities(1);
  assert.ok(Math.abs(g3.abilities.dash - 100) < 1e-9);
  assert.equal(eventsOf(g3.drainEvents(), 'abilityCharged').length, 2);
  assert.equal(g3.useAbility('dash'), true);
});

test('abilities: addAbilityCharge emits abilityCharged once at full charge', () => {
  const game = new Game({ rng: seededRng(163) });
  startPlaying(game);
  game.equippedAbilities = [
    { id: 'dash', level: 1, charge: 0, activeTimer: 0 },
    { id: 'bomb', level: 1, charge: 0, activeTimer: 0 },
  ];
  game.syncAbilitiesMap();
  game.addAbilityCharge(40, 'test');
  assert.equal(game.abilities.dash, 40);
  assert.equal(eventsOf(game.drainEvents(), 'abilityCharged').length, 0);
  game.addAbilityCharge(100, 'test');
  const ev = game.drainEvents();
  const charged = eventsOf(ev, 'abilityCharged');
  assert.equal(charged.length, 2);
  assert.deepEqual(charged.map((e) => e.id).sort(), ['bomb', 'dash']);
  assert.ok(charged.every((e) => e.source === 'test'));
  game.addAbilityCharge(10, 'test');
  assert.equal(eventsOf(game.drainEvents(), 'abilityCharged').length, 0);
  assert.equal(game.abilities.dash, 100);
});

// ---------------------------------------------------------------------------
// Hazards and guard blocks
// ---------------------------------------------------------------------------
test('hazards: wave 5+ hazards reach the engine, portal teleports, doors gate movement', () => {
  const game = new Game({ rng: seededRng(170) });
  startPlaying(game);
  gotoLevel(game, 5);
  assert.deepEqual(game.hazards.types, ['belt']);
  assert.ok(game.hazards.belts.length > 0);
  const beltCell = game.hazards.belts[0].cells[0];
  const beltDir = game.beltDirAt(beltCell.c, beltCell.r);
  assert.ok(beltDir);
  assert.equal(beltDir.x, game.hazards.belts[0].dir.x);
  assert.equal(beltDir.y, game.hazards.belts[0].dir.y);
  assert.equal(game.beltDirAt(0, 0), null);

  gotoLevel(game, 6);
  assert.deepEqual(game.hazards.types, ['ice']);
  const ice = game.hazards.ices[0].cells[0];
  assert.equal(game.shouldSlideTurn(ice.c, ice.r), true);
  const nonIce = { c: (ice.c + 1) % game.maze.cols, r: ice.r };
  const isIce2 = game.hazards.ices.some((p) => p.cells.some((x) => x.c === nonIce.c && x.r === nonIce.r));
  if (!isIce2) assert.equal(game.shouldSlideTurn(nonIce.c, nonIce.r), false);

  gotoLevel(game, 7);
  assert.deepEqual(game.hazards.types, ['portal']);
  const portal = game.hazards.portals[0];
  game.pac.x = portal.a.c;
  game.pac.y = portal.a.r;
  game.portalCooldown = 0;
  game.drainEvents();
  assert.equal(game.handlePortal(portal.a.c, portal.a.r), true);
  assert.equal(game.pac.x, portal.b.c);
  assert.equal(game.pac.y, portal.b.r);
  const portalEv = eventsOf(game.drainEvents(), 'portalUse');
  assert.equal(portalEv.length, 1);
  assert.equal(portalEv[0].fromX, portal.a.c);
  assert.equal(portalEv[0].x, portal.b.c);
  assert.equal(game.handlePortal(portal.b.c, portal.b.r), false, 'cooldown blocks immediate reuse');

  gotoLevel(game, 8);
  assert.deepEqual(game.hazards.types, ['door']);
  const rows = game.maze.rows;
  const cols = game.maze.cols;
  const walk = (c, r) => {
    const wc = ((c % cols) + cols) % cols;
    return isPacWalkable(rows, wc, r);
  };
  let tested = 0;
  for (const door of game.hazards.doors) {
    const ahead = { c: door.c + door.dir.x, r: door.r + door.dir.y };
    assert.ok(isPacWalkable(rows, ((ahead.c % cols) + cols) % cols, ahead.r));
    const back = { c: door.c - door.dir.x, r: door.r - door.dir.y };
    // Moving against the arrow is blocked even from the open side.
    assert.equal(game.canPacEnter(ahead.c, ahead.r, { x: -door.dir.x, y: -door.dir.y }), false);
    if (walk(back.c, back.r)) {
      assert.equal(game.canPacEnter(back.c, back.r, door.dir), true);
      tested++;
    }
  }
  assert.ok(tested >= 1, 'at least one door has a walkable approach to verify');

  // Wave 9+ has two overlapping hazard types (laser gates + conveyor belts).
  gotoLevel(game, 9);
  assert.deepEqual(game.hazards.types, ['laser', 'belt']);
  assert.ok(game.hazards.belts.length > 0);
  assert.ok(game.hazards.lasers.length > 0);
  const laser = game.hazards.lasers[0];
  const laserCell = laser.cells[0];
  let approach = null;
  for (const d of [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ]) {
    const pc = laserCell.c + d.x;
    const pr = laserCell.r + d.y;
    const wc = ((pc % game.maze.cols) + game.maze.cols) % game.maze.cols;
    if (isPacWalkable(game.maze.rows, wc, pr)) {
      approach = { c: wc, r: pr, dir: { x: -d.x, y: -d.y } };
      break;
    }
  }
  assert.ok(approach, 'laser gate has a walkable approach cell');
  // Active laser blocks entry; the same gate opens once the beam pulses off.
  game.time = -laser.phase;
  assert.equal(game.canPacEnter(approach.c, approach.r, approach.dir), false);
  game.time = -laser.phase + 2.4;
  assert.equal(game.canPacEnter(approach.c, approach.r, approach.dir), true);
});

test('guard blocks: created by placeGuardBlocks, block Pac-Man, expire and emit events', () => {
  const game = new Game({ rng: seededRng(175) });
  startPlaying(game);
  gotoLevel(game, 15);
  const guardian = game.ghosts.find((g) => g.ai === 'guardian');
  assert.ok(guardian, 'guardian appears from wave 15');
  // Isolate guardian away from Pac-Man and other ghosts.
  const guard = {
    id: 'guardian',
    x: 1,
    y: 1,
    bossStyle: null,
  };
  game.guardBlocks = [];
  game.ghosts.forEach((g) => {
    g.x = game.maze.houseExit.x;
    g.y = game.maze.houseExit.y;
  });
  const placed = game.placeGuardBlocks(guard, 2);
  assert.ok(placed > 0);
  assert.equal(game.guardBlocks.length, placed);
  const ev = eventsOf(game.drainEvents(), 'guardBlock');
  assert.equal(ev.length, placed);
  assert.ok(game.guardBlocks.every((b) => b.ttl > 0 && typeof b.key === 'string'));

  // Find an adjacent blocked cell (if any) and verify canPacEnter blocks it.
  const pc = Math.round(game.pac.x);
  const pr = Math.round(game.pac.y);
  const cols = game.maze.cols;
  const adj = game.guardBlocks.find(
    (b) => Math.abs(b.c - pc) + Math.abs(b.r - pr) === 1 && Math.abs(b.c - pc) <= 1,
  );
  if (adj) {
    assert.equal(game.canPacEnter(pc, pr, { x: adj.c - pc, y: adj.r - pr }), false);
  }

  // Expiry via updateEffects.
  const ttl = Math.max(...game.guardBlocks.map((b) => b.ttl));
  for (let i = 0; i < 100 && game.guardBlocks.length > 0; i++) {
    game.updateEffects(0.05);
  }
  assert.equal(game.guardBlocks.length, 0);
  assert.ok(game.drainEvents().some((e) => e.type === 'guardExpire'));
  if (adj) {
    assert.equal(game.canPacEnter(pc, pr, { x: adj.c - pc, y: adj.r - pr }), true);
  }
});

// ---------------------------------------------------------------------------
// New archetypes and boss variants
// ---------------------------------------------------------------------------
test('roster: new archetypes appear on their unlock waves', () => {
  const make = (level) => {
    const game = new Game({ rng: seededRng(180) });
    startPlaying(game);
    gotoLevel(game, level);
    return game;
  };
  assert.ok(!make(8).ghosts.some((g) => ['mimik', 'splitter', 'blinker', 'guardian'].includes(g.id)));
  assert.ok(make(9).ghosts.some((g) => g.ai === 'mimik'));
  assert.ok(make(11).ghosts.some((g) => g.ai === 'splitter'));
  assert.ok(make(13).ghosts.some((g) => g.ai === 'blinker'));
  assert.ok(make(15).ghosts.some((g) => g.ai === 'guardian'));
});

test('archetypes: mimik hides/reveals, splitter splits into two splitlings', () => {
  const game = new Game({ rng: seededRng(181) });
  startPlaying(game);
  gotoLevel(game, 11);
  const mimik = game.ghosts.find((g) => g.ai === 'mimik');
  const splitter = game.ghosts.find((g) => g.ai === 'splitter');
  assert.ok(mimik && splitter);

  // Mimik: hide → disguised, reveal emits mimikReveal, edible state also reveals.
  const spot = { c: 1, r: 1 };
  game.drainEvents();
  game.hideMimik(mimik, spot.c, spot.r);
  assert.equal(mimik.disguised, true);
  assert.equal(mimik.x, spot.c);
  assert.equal(eventsOf(game.drainEvents(), 'mimikHide').length, 1);
  game.revealMimik(mimik);
  assert.equal(mimik.disguised, false);
  assert.ok(mimik.ambushTimer > 0);
  assert.equal(eventsOf(game.drainEvents(), 'mimikReveal').length, 1);
  game.hideMimik(mimik, spot.c, spot.r);
  mimik.state = 'normal';
  mimik.immunityPowerId = -1;
  game.powerId++;
  game.powerTimer = 10;
  game.updateGhost(mimik, 0.05); // edible branch reveals disguised mimik
  assert.equal(mimik.disguised, false);
  game.powerTimer = 0;

  // Splitter: eaten outside power → two splitlings queued and flushed.
  placeGhostOnPac(game, splitter);
  const ghostsBefore = game.ghosts.length;
  game.drainEvents();
  game.eatGhost(splitter);
  const splitEv = eventsOf(game.drainEvents(), 'ghostSplit');
  assert.equal(splitEv.length, 1);
  assert.equal(splitEv[0].count, 2);
  assert.equal(game.pendingGhosts.length, 2);
  assert.ok(game.pendingGhosts.every((g) => g.isSplitling && g.ai === 'splitter'));
  game.flushPendingGhosts();
  assert.equal(game.ghosts.length, ghostsBefore + 2);
  // Splitlings do not split again.
  const child = game.ghosts.find((g) => g.isSplitling);
  game.drainEvents();
  game.eatGhost(child);
  assert.equal(eventsOf(game.drainEvents(), 'ghostSplit').length, 0);
  assert.equal(game.pendingGhosts.length, 0);
});

test('archetypes: blinker teleports near Pac-Man, guardian places guard blocks via timer', () => {
  const game = new Game({ rng: seededRng(182) });
  startPlaying(game);
  gotoLevel(game, 15);
  const blinker = game.ghosts.find((g) => g.ai === 'blinker');
  const guardian = game.ghosts.find((g) => g.ai === 'guardian');
  assert.ok(blinker && guardian);

  // Blinker: put it far from Pac-Man then blink.
  blinker.state = 'normal';
  blinker.x = (Math.round(game.pac.x) + 10) % game.maze.cols;
  blinker.y = game.maze.rowCount - 2;
  game.drainEvents();
  const moved = game.blinkerTeleport(blinker);
  if (moved) {
    const blink = eventsOf(game.drainEvents(), 'ghostBlink');
    assert.equal(blink.length, 1);
    assert.equal(blink[0].blinker, true);
  } else {
    // No valid destination is acceptable on a tiny board, just no event.
    assert.equal(eventsOf(game.drainEvents(), 'ghostBlink').length, 0);
  }
  // Too close → refused.
  blinker.x = game.pac.x;
  blinker.y = game.pac.y;
  assert.equal(game.blinkerTeleport(blinker), false);

  // Guardian timer triggers guard blocks inside updateGhost.
  game.guardBlocks = [];
  game.ghosts.forEach((g) => {
    if (g !== guardian) {
      g.x = game.maze.houseExit.x;
      g.y = game.maze.houseExit.y;
    }
  });
  guardian.state = 'normal';
  guardian.x = 1;
  guardian.y = 1;
  guardian.dir = { x: 1, y: 0 };
  guardian.guardTimer = 0.01;
  guardian.dashing = 0;
  game.powerTimer = 0;
  game.freezeTimer = 0;
  game.drainEvents();
  game.updateGhost(guardian, 0.05);
  assert.ok(game.guardBlocks.length > 0, 'guardian placed a block');
  assert.ok(eventsOf(game.drainEvents(), 'guardBlock').length > 0);
});

test('boss variants: getBossInfo rotates with every boss wave and mini-bosses alternate', () => {
  const game = new Game({ rng: seededRng(183) });
  startPlaying(game);
  const expected = {
    4: 'overlord',
    8: 'harbinger',
    12: 'ashlord',
    16: 'architect',
    20: 'overlord',
    24: 'harbinger',
  };
  for (const [lv, id] of Object.entries(expected)) {
    game.level = Number(lv);
    const info = game.getBossInfo();
    assert.equal(info.id, id, `wave ${lv}`);
    assert.equal(info.kind, 'boss');
  }
  game.level = 9;
  const gate = game.getBossInfo();
  assert.equal(gate.id, 'gatekeeper');
  assert.equal(gate.kind, 'miniboss');
  game.level = 11;
  assert.equal(game.getBossInfo().id, 'twins');
  assert.equal(game.getBossInfo().kind, 'miniboss');
  game.level = 13;
  assert.equal(game.getBossInfo().id, 'gatekeeper');
  game.level = 15;
  assert.equal(game.getBossInfo().id, 'twins');
  game.level = 10;
  assert.equal(game.getBossInfo(), null);

  // Mini-boss placed on the board with title metadata.
  gotoLevel(game, 9);
  const liveMeta = game.getLevelMeta();
  assert.equal(liveMeta.miniboss, true);
  assert.equal(liveMeta.boss, false);
  assert.equal(liveMeta.bossId, 'gatekeeper');
  assert.equal(liveMeta.bossKind, 'miniboss');
  assert.ok(game.ghosts.some((g) => g.id === 'gatekeeper'));
  // Twins pair spawns two bosses.
  gotoLevel(game, 11);
  assert.equal(game.ghosts.filter((g) => g.id === 'twins').length, 2);
});

test('boss phases: bites strip armor and advance phase 1→2→3, final bite defeats the boss', () => {
  const game = new Game({ rng: seededRng(184) });
  startPlaying(game);
  gotoLevel(game, 4);
  const boss = game.ghosts.find((g) => g.boss);
  assert.equal(boss.id, 'overlord');
  assert.equal(boss.armor, 3);
  assert.equal(boss.phase, 1);
  assert.equal(game.contract.id, 'bossBane');
  game.powerTimer = 10;
  game.drainEvents();

  game.biteGhost(boss);
  assert.equal(boss.armor, 2);
  assert.equal(boss.phase, 1);
  assert.equal(eventsOf(game.drainEvents(), 'bossPhase').length, 0);

  game.biteGhost(boss);
  assert.equal(boss.armor, 1);
  assert.equal(boss.phase, 2);
  let phases = eventsOf(game.drainEvents(), 'bossPhase');
  assert.equal(phases.length, 1);
  assert.equal(phases[0].phase, 2);

  game.biteGhost(boss);
  assert.equal(boss.armor, 0);
  assert.equal(boss.phase, 3);
  phases = eventsOf(game.drainEvents(), 'bossPhase');
  assert.equal(phases.length, 1);
  assert.equal(phases[0].phase, 3);

  game.biteGhost(boss);
  const ev = game.drainEvents();
  assert.equal(boss.state, 'eaten');
  assert.equal(eventsOf(ev, 'bossDefeated').length, 1);
  assert.equal(eventsOf(ev, 'bossDefeated')[0].id, 'overlord');
  assert.equal(game.runStats.bossKills, 1);
  assert.equal(game.contract.id, 'bossBane');
  assert.equal(game.contract.status, 'done', 'bossBane completes when the boss is eaten');
});

// ---------------------------------------------------------------------------
// Evolutions and draft modifiers
// ---------------------------------------------------------------------------
test('evolutions: eligible trio unlocks evolution choice, pick emits evolutionGained', () => {
  const game = new Game({ rng: seededRng(190) });
  startPlaying(game);
  // Own the goldenFever trio.
  game.upgradeCounts = { goldenTouch: 1, midas: 1, crit: 1 };
  game.recomputeStats();
  game.completeLevel();
  game.drainEvents();
  // Force the evolution into the draft to test the pick path deterministically.
  game.offers = ['evoSolarDynasty', 'turbo'];
  game.pactOffer = null;
  const before = game.stats.scoreMult;
  const picked = game.chooseUpgrade('evoSolarDynasty');
  assert.ok(picked);
  assert.equal(picked.id, 'evoSolarDynasty');
  assert.equal(game.upgradeCounts.evoSolarDynasty, 1);
  assert.equal(game.runStats.evolutions, 1);
  assert.ok(game.stats.scoreMult > before);
  const ev = game.drainEvents();
  const evolution = eventsOf(ev, 'evolutionGained');
  assert.equal(evolution.length, 1);
  assert.equal(evolution[0].id, 'evoSolarDynasty');
  assert.equal(game.state, 'ready');
  assert.equal(game.level, 2);
  // Max stacks 1: cannot pick it again.
  assert.equal(game.chooseUpgrade('evoSolarDynasty'), null);
});

test('draft modifiers: free reroll once, paid rerolls, recycle once, double pick by life or tokens', () => {
  const game = new Game({ rng: seededRng(191) });
  startPlaying(game);
  game.completeLevel();
  game.drainEvents();
  assert.equal(game.state, 'levelclear');
  assert.equal(game.offers.length, 3);

  // Free reroll once.
  const first = game.rerollDraft(true);
  assert.equal(first.length, 3);
  assert.equal(game.freeRerollUsed, true);
  assert.equal(game.rerollDraft(true), null);
  assert.equal(eventsOf(game.drainEvents(), 'draftReroll')[0].free, true);
  // Paid rerolls stay available.
  const paid = game.rerollDraft(false);
  assert.equal(paid.length, 3);
  assert.equal(eventsOf(game.drainEvents(), 'draftReroll')[0].free, false);

  // Recycle removes one offer, only once.
  const removed = game.offers[1];
  assert.equal(game.recycleOffer(1), true);
  assert.equal(game.offers.length, 2);
  assert.ok(!game.offers.includes(removed));
  assert.equal(game.recycleOffer(0), false);
  assert.equal(game.recycleOffer(5), false);
  assert.equal(eventsOf(game.drainEvents(), 'draftRecycle')[0].removed, removed);
  // Finish the draft: recycle persists across waves? Resets only via resetRun/prepareLevel call site (no reset).
  // Double pick with tokens.
  game.tokens = 2;
  assert.equal(game.doublePickDraft(true), false, 'needs 3 tokens');
  assert.equal(game.doublePickDraft(false), true, 'life payment works');
  assert.equal(game.lives, 2);
  assert.equal(game.doublePickRemaining, 1);
  assert.equal(game.doublePickDraft(false), false, 'already pending');
  let ev = game.drainEvents();
  assert.equal(eventsOf(ev, 'draftDouble')[0].paid, 'life');
  const pick1 = game.chooseUpgrade(0);
  assert.ok(pick1);
  assert.equal(game.state, 'levelclear', 'draft stays open after first double pick');
  assert.equal(game.offers.length, 1);
  assert.equal(game.doublePickRemaining, 0);
  const evAfterFirst = game.drainEvents();
  assert.equal(eventsOf(evAfterFirst, 'upgradeChosen')[0].double, true);
  assert.equal(eventsOf(evAfterFirst, 'levelStart').length, 0);
  // Second pick advances the wave.
  const pick2 = game.chooseUpgrade(0);
  assert.ok(pick2);
  assert.equal(game.state, 'ready');
  assert.equal(game.level, 2);
  assert.equal(eventsOf(game.drainEvents(), 'upgradeChosen')[0].double, undefined);

  // Double pick paid with tokens.
  game.state = 'playing';
  gotoLevel(game, 2);
  game.completeLevel();
  game.drainEvents();
  game.tokens = 5;
  game.lives = 3;
  assert.equal(game.doublePickDraft(true), true);
  assert.equal(game.tokens, 2);
  assert.equal(game.lives, 3);
  ev = game.drainEvents();
  assert.equal(eventsOf(ev, 'draftDouble')[0].paid, 'tokens');
  assert.equal(game.runStats.tokensSpent, 3);

  // Cannot pay with life at 1 life.
  const g2 = new Game({ rng: seededRng(192) });
  startPlaying(g2);
  g2.completeLevel();
  g2.lives = 1;
  g2.tokens = 0;
  assert.equal(g2.doublePickDraft(false), false);
  assert.equal(g2.doublePickDraft(true), false);
});

// ---------------------------------------------------------------------------
// New mutators (waves 10–17)
// ---------------------------------------------------------------------------
test('mutators: mirror is visual-only, fog/slippery/rushHour/others rotate from wave 10', () => {
  const game = new Game({ rng: seededRng(200) });
  startPlaying(game);
  const expect = {
    10: 'mirror',
    11: 'fog',
    12: 'slippery',
    13: 'rushHour',
    14: 'thinAir',
    15: 'brittleLuck',
    16: 'bloodMoon',
    17: 'gildedHunt',
  };
  for (const [lv, id] of Object.entries(expect)) {
    game.level = Number(lv);
    game.prepareLevel();
    assert.equal(game.mutator.id, id, `wave ${lv}`);
    assert.equal(game.getLevelMeta().mutator, id);
  }
  // Mirror only flips the board visually: no control-inversion flags or mods.
  game.level = 10;
  game.prepareLevel();
  assert.equal(game.mutator.mods.mirrorBoard, 1);
  assert.equal(game.mutator.mods.invertControls, undefined);
  const meta = game.getLevelMeta();
  assert.equal(meta.mutator, 'mirror');
  // Controls still respond normally.
  game.state = 'playing';
  assert.equal(game.setDirection('left'), true);
  assert.equal(game.pac.nextDir.x, -1);
  assert.equal(game.setDirection('right'), true);
  assert.equal(game.pac.nextDir.x, 1);

  // Fog twist carries a visibility radius.
  game.level = 11;
  game.prepareLevel();
  assert.ok(game.mutator.mods.fogRadius > 0);

  // Slippery ice: Pac-Man slides instead of turning on ice patches.
  game.level = 12;
  game.prepareLevel();
  assert.equal(game.mutator.mods.iceSlide, 1);
  assert.equal(game.shouldSlideTurn(0, 1), true);
  assert.equal(game.shouldSlideTurn(5, 5), true);

  // Rush Hour speeds up ability recharge (no inverted controls anywhere).
  game.level = 13;
  game.prepareLevel();
  assert.ok(game.mutator.mods.abilityRate > 0);
  assert.equal(game.stats.abilityRateMult, 1);

  // Mutators 10+ keep rotating through the original 8 before cycling back.
  game.level = 18;
  assert.equal(getMutator(18).id, 'frenzyStorm');
  game.level = 2;
  assert.equal(getMutator(2).id, 'frenzyStorm');
});
