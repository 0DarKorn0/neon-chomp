import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/engine.js';
import { EVENTS, buildEventOffer, choiceAvailability } from '../src/events.js';
import { CONTRACTS, rollContract, contractProgressLabel } from '../src/contracts.js';
import { SHOP_ITEMS, getShopItem } from '../src/shop.js';
import { BASE_STATS, UPGRADE_LIST, computeStats } from '../src/upgrades.js';

function createGame(opts = {}) {
  return new Game({ seed: opts.seed || 'v15-test', mode: opts.mode || 'roguelite', character: opts.character || 'classic' });
}

test('v1.5 shop: charge item grants +50% ability charge and +15 frenzy', () => {
  assert.equal(SHOP_ITEMS.length, 6);
  assert.ok(getShopItem('charge'));
  const game = createGame();
  game.state = 'levelclear';
  game.tokens = 5;
  game.equippedAbilities = [
    { id: 'dash', level: 1, charge: 10, activeTimer: 0 },
    { id: 'bomb', level: 1, charge: 20, activeTimer: 0 },
  ];
  game.syncAbilitiesMap();
  game.frenzyMeter = 0;
  const res = game.buyShopItem('charge');
  assert.ok(res);
  assert.equal(res.item, 'charge');
  assert.equal(game.tokens, 3);
  assert.equal(game.abilities.dash, 60);
  assert.equal(game.abilities.bomb, 70);
  assert.equal(game.frenzyMeter, 15);
  // With 0 equipped powers, charge gives +35 frenzy instead.
  game.equippedAbilities = [];
  game.syncAbilitiesMap();
  game.frenzyMeter = 0;
  const resEmpty = game.buyShopItem('charge');
  assert.equal(resEmpty.frenzy, 35);
  assert.equal(game.frenzyMeter, 35);
});

test('v1.5 events: 7 events including forge, casino, rift and merchant', () => {
  assert.equal(EVENTS.length, 7);
  const ids = EVENTS.map((e) => e.id);
  for (const id of ['altar', 'bet', 'shrine', 'forge', 'casino', 'rift', 'merchant']) {
    assert.ok(ids.includes(id), `missing event ${id}`);
  }

  // forge: temper upgrades an owned augment
  const g1 = createGame({ seed: 'forge-1' });
  g1.state = 'levelclear';
  g1.tokens = 5;
  g1.upgradeCounts = { turbo: 1 };
  g1.recomputeStats();
  g1.eventOffer = buildEventOffer(EVENTS.find((e) => e.id === 'forge'), g1.getEventResources());
  const temperedRes = g1.resolveEvent('temper');
  assert.ok(temperedRes && temperedRes.tempered);
  assert.equal(g1.upgradeCounts.turbo, 2);
  assert.equal(g1.tokens, 3);
  assert.ok(g1.drainEvents().some((e) => e.type === 'augmentTempered' && e.id === 'turbo'));

  // casino: gamble tokens (win path with forced rng)
  const g2 = createGame({ seed: 'casino-1' });
  g2.state = 'levelclear';
  g2.tokens = 4;
  g2.rng = () => 0.1; // < 0.55 => win
  g2.eventOffer = buildEventOffer(EVENTS.find((e) => e.id === 'casino'), g2.getEventResources());
  const winRes = g2.resolveEvent('gambleTokens');
  assert.equal(winRes.gamble, 'win');
  assert.equal(g2.tokens, 7); // 4 - 2 + 5

  // rift: purgeCurse disabled with 0 curses, enabled with >=1 curse
  const riftDef = EVENTS.find((e) => e.id === 'rift');
  const purgeChoice = riftDef.choices.find((c) => c.id === 'purge');
  assert.equal(choiceAvailability(purgeChoice, { tokens: 5, lives: 3, curses: 0 }).disabled, true);
  assert.equal(choiceAvailability(purgeChoice, { tokens: 5, lives: 3, curses: 1 }).disabled, false);
  const g3 = createGame({ seed: 'rift-1' });
  g3.state = 'levelclear';
  g3.tokens = 5;
  g3.curses = ['swift'];
  g3.recomputeStats();
  g3.eventOffer = buildEventOffer(riftDef, g3.getEventResources());
  const purgeRes = g3.resolveEvent('purge');
  assert.equal(purgeRes.cursePurged, 'swift');
  assert.equal(g3.curses.length, 0);
  assert.ok(g3.drainEvents().some((e) => e.type === 'cursePurged' && e.curseId === 'swift'));

  // rift: flux adds +1 free reroll
  const g3b = createGame({ seed: 'rift-2' });
  g3b.state = 'levelclear';
  g3b.tokens = 5;
  g3b.eventOffer = buildEventOffer(riftDef, g3b.getEventResources());
  g3b.resolveEvent('flux');
  assert.equal(g3b.draftFreeReroll, 1);

  // merchant: sell shield trade
  const g4 = createGame({ seed: 'merch-1' });
  g4.state = 'levelclear';
  g4.tokens = 1;
  g4.shield = 2;
  g4.eventOffer = buildEventOffer(EVENTS.find((e) => e.id === 'merchant'), g4.getEventResources());
  const sellRes = g4.resolveEvent('sellShield');
  assert.equal(g4.shield, 1);
  assert.equal(g4.tokens, 4);
  assert.equal(sellRes.frenzy, 20);
});

test('v1.5 contracts: seeded variation and abilityMaster/goldenRush tracking', () => {
  assert.equal(CONTRACTS.length, 9);
  const legacyA = rollContract(2, { boss: false, hasShield: true });
  const legacyB = rollContract(2, { boss: false, hasShield: true });
  assert.equal(legacyA.id, legacyB.id);

  const seen = new Set();
  for (let i = 0; i < 40; i++) {
    seen.add(rollContract(3, { boss: false, hasShield: true, seed: `seed-${i}` }).id);
  }
  assert.ok(seen.size >= 4, `expected seeded variety, got ${[...seen].join(', ')}`);
  assert.equal(
    contractProgressLabel({ id: 'abilityMaster', target: 2, progress: 1, status: 'active' }),
    '1 / 2',
  );
  assert.equal(
    contractProgressLabel({ id: 'goldenRush', target: 6, progress: 3, status: 'active' }),
    '3 / 6',
  );

  // Engine tracks abilityMaster when using abilities
  const game = createGame({ seed: 'ability-contract' });
  game.state = 'playing';
  game.contract = {
    id: 'abilityMaster',
    name: 'Mistrz Zdolności',
    icon: 'i-bolt',
    color: '#3ff2ff',
    desc: 'Użyj dowolnych zdolności 2 razy w tej fali.',
    target: 2,
    rewardTokens: 2,
    rewardPoints: 450,
    progress: 0,
    status: 'active',
    level: 2,
    elapsed: 0,
    timeLimit: 0,
  };
  game.equippedAbilities = [
    { id: 'dash', level: 1, charge: 100, activeTimer: 0 },
    { id: 'bomb', level: 1, charge: 100, activeTimer: 0 },
  ];
  game.syncAbilitiesMap();
  assert.equal(game.useAbility('dash'), true);
  assert.equal(game.contract.progress, 1);
  assert.equal(game.useAbility('bomb'), true);
  assert.equal(game.contract.progress, 2);
});

test('v1.5 mirrorReward grants +12% on fog, slippery and darkTunnel mutators', () => {
  const game = createGame();
  const baseMult = game.getGlobalScoreMult();
  game.upgradeCounts = { mirrorReward: 1 };
  game.recomputeStats();
  for (const id of ['fog', 'slippery', 'darkTunnel']) {
    game.mutator = { id, mods: {} };
    const m = game.getGlobalScoreMult();
    assert.ok(Math.abs(m - baseMult * 1.12) < 1e-6, `expected +12% for ${id}, got ${m}`);
  }
});

test('v1.5 frenzyCap allows 50% overflow charge during Frenzy and autoFrenzy chains on end', () => {
  const game = createGame();
  game.state = 'playing';
  game.upgradeCounts = { frenzyCap: 1, autoFrenzy: 1 };
  game.recomputeStats();
  game.frenzyMeter = 120;
  assert.equal(game.activateFrenzy(), true);
  assert.ok(game.frenzyTimer > 0);
  const before = game.frenzyMeter;
  game.addFrenzy(40); // 50% overflow => +20
  assert.ok(game.frenzyMeter > before, `expected overflow charge during frenzy (${before} -> ${game.frenzyMeter})`);

  // Ensure second charge triggers automatically on frenzyEnd
  game.frenzyMeter = 100;
  game.frenzyTimer = 0.01;
  game.drainEvents();
  game.updatePlaying(0.05);
  assert.ok(game.frenzyTimer > 1, 'expected autoFrenzy to chain when previous frenzy ends');
});

test('v1.5 capsules: collector (4 cards + periodic reroll) and alchemist (crystal bonuses)', () => {
  const base = createGame({ character: 'classic' });
  assert.equal(base.getDraftOfferCount(), 3);

  const collector = createGame({ character: 'collector' });
  assert.equal(collector.getDraftOfferCount(), 4);
  collector.level = 3;
  collector.completeLevel();
  assert.equal(collector.offers.length, 4);
  assert.equal(collector.draftFreeReroll, 1);

  const alchemist = createGame({ character: 'alchemist' });
  assert.ok(Math.abs(alchemist.stats.fruitDurationMult - 1.4) < 1e-9);
  assert.equal(alchemist.stats.fruitCount, 2);
  assert.equal(alchemist.stats.crystalAbilityCharge, 15);
});

test('v1.5 nearMiss event awards score/frenzy with cooldown and survives snapshot', () => {
  const game = createGame();
  game.state = 'playing';
  game.invulnTimer = 0;
  game.powerTimer = 0;
  game.frenzyTimer = 0;
  game.frenzyMeter = 0;
  game.score = 0;
  game.nearMissCooldown = 0;
  // Place one lethal ghost 0.8 tiles away (> COLLISION_DIST, <= 0.95)
  const g = game.ghosts[0];
  g.state = 'normal';
  g.x = game.pac.x + 0.8;
  g.y = game.pac.y;
  for (let i = 1; i < game.ghosts.length; i++) game.ghosts[i].state = 'house';

  game.drainEvents();
  game.resolveCollisions();
  assert.equal(game.score, 25);
  assert.equal(game.frenzyMeter, 4);
  assert.ok(game.nearMissCooldown > 2);
  assert.ok(game.drainEvents().some((e) => e.type === 'nearMiss'));

  // Cooldown prevents spamming immediately
  game.resolveCollisions();
  assert.equal(game.score, 25);

  // Snapshot round-trip preserves nearMissCooldown & bossIds
  game.runStats.bossIds = ['overlord'];
  const snap = game.serialize();
  const clone = createGame();
  assert.equal(clone.loadSnapshot(snap), true);
  assert.ok(clone.nearMissCooldown > 2);
  assert.deepEqual(clone.runStats.bossIds, ['overlord']);
});

test('v1.5 getCodexDiscovery and all 6 ability stats are wired', () => {
  const game = createGame();
  game.upgradeCounts = { turbo: 1, magnet: 1 };
  game.curses = ['swift'];
  game.runStats.bossIds = ['overlord'];
  const disc = game.getCodexDiscovery();
  assert.deepEqual(disc.augments.sort(), ['magnet', 'turbo']);
  assert.deepEqual(disc.synergies, ['warpSpeed']);
  assert.deepEqual(disc.bosses, ['overlord']);
  assert.deepEqual(disc.curses, ['swift']);

  for (const key of [
    'abilityPower',
    'dashDurationBonus',
    'dashSpeedBonus',
    'bombRadiusBonus',
    'bombArmorBonus',
    'freezeDurationBonus',
  ]) {
    const touched = UPGRADE_LIST.some((u) => computeStats({ [u.id]: 1 })[key] !== BASE_STATS[key]);
    assert.ok(touched, `ability stat ${key} should be wired`);
  }
});

test('v1.5 beginner Wave 1 pacing: Roguelite Asc 0 seeded vs Asc 1 / Classic / Wave 2', () => {
  const starter = new Game({ seed: 'STARTER-1', mode: 'roguelite', ascension: 0 });
  assert.equal(starter.isStarterWave(), true);
  assert.deepEqual(
    starter.ghosts.map((g) => g.id),
    ['blinky', 'pinky', 'inky'],
  );
  // New 2-slot active deck starts empty (0/2) on Wave 1 for beginners.
  assert.equal(starter.equippedAbilities.length, 0);

  const asc1 = new Game({ seed: 'STARTER-1', mode: 'roguelite', ascension: 1 });
  assert.equal(asc1.isStarterWave(), false);
  assert.equal(asc1.ghosts.length, 4);
  assert.equal(asc1.equippedAbilities.length, 0);
  assert.ok(starter.getGhostBaseSpeed() < asc1.getGhostBaseSpeed(), 'starter ghosts slower');
  assert.ok(starter.getPowerDuration() > asc1.getPowerDuration(), 'starter power longer');

  const classic = new Game({ mode: 'classic' });
  assert.equal(classic.isStarterWave(), false);
  assert.equal(classic.ghosts.length, 4);

  // Wave 2 exits beginner pacing and restores full ghost roster
  starter.level = 2;
  starter.prepareLevel();
  assert.equal(starter.isStarterWave(), false);
  assert.ok(starter.ghosts.length >= 4, `expected >= 4 ghosts on wave 2, got ${starter.ghosts.length}`);
});

test('v1.6 synergyActivated event, Asc 10 speed cap & power floor, and nearMisses counter', () => {
  const game = createGame({ seed: 'SYN-EVT' });
  game.state = 'levelclear';
  game.upgradeCounts = { turbo: 1 };
  game.recomputeStats();
  game.offers = ['magnet'];
  game.drainEvents();
  game.chooseUpgrade('magnet');
  const synEvt = game.drainEvents().find((e) => e.type === 'synergyActivated');
  assert.ok(synEvt, 'expected synergyActivated event');
  assert.ok(synEvt.synergies.some((s) => s.id === 'warpSpeed' && s.tier === 'pair'));

  // Asc 10 speed soft cap <= 10.8 and Power floor >= 2.8s
  const asc10 = new Game({ seed: 'ASC10-CAP', mode: 'roguelite', ascension: 10 });
  asc10.level = 16;
  asc10.prepareLevel();
  const g = asc10.ghosts[0];
  g.state = 'normal';
  g.dashing = 0;
  g.charging = 0;
  assert.ok(asc10.getGhostSpeed(g) <= 10.8 + 1e-6, `expected Asc 10 speed <= 10.8, got ${asc10.getGhostSpeed(g)}`);
  assert.ok(asc10.getPowerDuration() >= 2.8 - 1e-6, `expected Asc 10 power >= 2.8, got ${asc10.getPowerDuration()}`);

  // nearMiss increments runStats.nearMisses and survives snapshot
  asc10.state = 'playing';
  asc10.invulnTimer = 0;
  asc10.powerTimer = 0;
  asc10.frenzyTimer = 0;
  asc10.nearMissCooldown = 0;
  asc10.runStats.nearMisses = 0;
  g.x = asc10.pac.x + 0.8;
  g.y = asc10.pac.y;
  for (let i = 1; i < asc10.ghosts.length; i++) asc10.ghosts[i].state = 'house';
  asc10.resolveCollisions();
  assert.equal(asc10.runStats.nearMisses, 1);
  const clone = createGame();
  assert.equal(clone.loadSnapshot(asc10.serialize()), true);
  assert.equal(clone.runStats.nearMisses, 1);
});

test('v1.6 14-power 2-slot active deck: equip, level I-III, swap, Wave 1 guarantee, engineer start & all 14 powers', async () => {
  const { ABILITY_IDS, ABILITY_DEFS, MAX_ABILITY_SLOTS, abilityCardId, getAbilityParams } = await import('../src/abilities.js');
  const { POWER_CARDS, rollUpgradeOffers } = await import('../src/upgrades.js');
  assert.equal(ABILITY_IDS.length, 14);
  assert.equal(POWER_CARDS.length, 14);
  assert.equal(MAX_ABILITY_SLOTS, 2);

  // Engineer starts with 1 seeded power; classic/plain starts 0/2.
  const eng = new Game({ seed: 'ENG-POW', mode: 'roguelite', character: 'engineer' });
  assert.equal(eng.equippedAbilities.length, 1);
  assert.ok(ABILITY_IDS.includes(eng.equippedAbilities[0].id));
  assert.equal(eng.equippedAbilities[0].level, 1);

  // Wave 1 draft with 0 equipped powers ALWAYS offers at least 1 power card.
  for (let s = 1; s <= 25; s++) {
    const offers = rollUpgradeOffers({}, 3, () => ((s * 37) % 100) / 100, 3, {
      equippedPowers: [],
      wave: 1,
    });
    assert.ok(offers.some((c) => c.kind === 'power'), `seed ${s} missing guaranteed Wave 1 power card`);
  }

  // Equip -> Level II -> Level III -> Swap slot 1 when 2/2 full.
  const game = createGame({ seed: 'DECK-FLOW' });
  game.state = 'levelclear';
  game.offers = [abilityCardId('dash')];
  game.chooseUpgrade(0);
  assert.equal(game.equippedAbilities.length, 1);
  assert.equal(game.equippedAbilities[0].id, 'dash');
  assert.equal(game.equippedAbilities[0].level, 1);
  assert.equal(game.equippedAbilities[0].charge, 100);

  game.state = 'levelclear';
  game.offers = [abilityCardId('dash')];
  game.chooseUpgrade(0);
  assert.equal(game.equippedAbilities[0].level, 2);

  game.state = 'levelclear';
  game.offers = [abilityCardId('dash')];
  game.chooseUpgrade(0);
  assert.equal(game.equippedAbilities[0].level, 3);

  game.state = 'levelclear';
  game.offers = [abilityCardId('beam')];
  game.chooseUpgrade(0);
  assert.equal(game.equippedAbilities.length, 2);
  assert.equal(game.equippedAbilities[1].id, 'beam');

  // 2/2 full: replace slot 0 with vacuum.
  game.state = 'levelclear';
  game.offers = [abilityCardId('vacuum')];
  game.chooseUpgrade(0, { replaceSlot: 0 });
  assert.equal(game.equippedAbilities[0].id, 'vacuum');
  assert.equal(game.equippedAbilities[1].id, 'beam');

  // Every one of the 14 powers fires cleanly via useAbilitySlot(0) & scales with level.
  for (const id of ABILITY_IDS) {
    assert.ok(ABILITY_DEFS[id].short && ABILITY_DEFS[id].shortEn, `missing short label for ${id}`);
    assert.ok(getAbilityParams(id, {}, 3).chargePerSec > getAbilityParams(id, {}, 1).chargePerSec);
    const pg = createGame({ seed: `POW-${id}` });
    pg.state = 'playing';
    pg.pac.x = 2;
    pg.pac.y = 1;
    pg.pac.dir = { x: 1, y: 0 };
    pg.pacHistory = [{ x: 1, y: 1 }];
    pg.equippedAbilities = [
      { id, level: 1, charge: 100, activeTimer: 0 },
      { id: id === 'surge' ? 'dash' : 'surge', level: 1, charge: 20, activeTimer: 0 },
    ];
    pg.syncAbilitiesMap();
    assert.equal(pg.useAbilitySlot(0), true, `power ${id} failed to cast`);
    assert.equal(pg.equippedAbilities[0].charge, 0, `power ${id} did not reset charge`);
  }

  // Snapshot round-trip preserves equippedAbilities, zones, beam & aegisTimer.
  const snapGame = createGame({ seed: 'SNAP-POW' });
  snapGame.state = 'playing';
  snapGame.equippedAbilities = [
    { id: 'decoy', level: 2, charge: 77, activeTimer: 1.5 },
    { id: 'aegis', level: 1, charge: 100, activeTimer: 0 },
  ];
  snapGame.aegisTimer = 1.8;
  snapGame.powerZones = [{ kind: 'gravity', x: 5, y: 5, r: 3.2, timer: 2.5, maxTimer: 4 }];
  snapGame.activeBeam = { x0: 1, y0: 1, x1: 6, y1: 1, timer: 0.3, maxTimer: 0.45, color: '#ff4fd8' };
  const snap = JSON.parse(JSON.stringify(snapGame.serialize()));
  const restored = createGame();
  assert.equal(restored.loadSnapshot(snap), true);
  assert.equal(restored.equippedAbilities.length, 2);
  assert.equal(restored.equippedAbilities[0].id, 'decoy');
  assert.equal(restored.equippedAbilities[0].level, 2);
  assert.equal(restored.aegisTimer, 1.8);
  assert.equal(restored.powerZones.length, 1);
  assert.ok(restored.activeBeam);
});
