import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UPGRADE_LIST,
  OVERDRIVE_LIST,
  EVOLUTION_LIST,
  UPGRADES,
  RARITIES,
  BASE_STATS,
  SYNERGIES,
  SYNERGY_BY_ID,
  activeSynergies,
  synergiesFor,
  synergyHints,
  getCardSynergyPreview,
  getMaxLives,
  computeStats,
  eligibleEvolutions,
  isEvolutionEligible,
  rollUpgradeOffers,
  upgradeDescription,
} from '../src/upgrades.js';
import { MAX_LIVES, HARD_MAX_LIVES } from '../src/constants.js';
import { seededRng } from './helpers.mjs';

const MAXED = Object.fromEntries(UPGRADE_LIST.map((u) => [u.id, u.maxStacks]));
const ALL_MAXED = Object.fromEntries(
  [...UPGRADE_LIST, ...OVERDRIVE_LIST].map((u) => [u.id, u.maxStacks]),
);

/** Stats from the requires of a synergy without the synergy bonus itself. */
function statsWithoutSynergy(requiredIds) {
  const stats = { ...BASE_STATS };
  for (const id of requiredIds) UPGRADES[id].apply(stats);
  return stats;
}

// ---------------------------------------------------------------------------
// Catalogue shape
// ---------------------------------------------------------------------------
test('augment catalogue: 140 regular cards + 8 overdrive fallbacks + 29 evolutions + 14 power cards', () => {
  assert.equal(UPGRADE_LIST.length, 140);
  assert.equal(OVERDRIVE_LIST.length, 8);
  assert.equal(EVOLUTION_LIST.length, 29);
  assert.equal(Object.keys(UPGRADES).length, 191);

  const byRarity = {};
  for (const u of UPGRADE_LIST) byRarity[u.rarity] = (byRarity[u.rarity] || 0) + 1;
  assert.deepEqual(byRarity, { common: 44, rare: 66, epic: 24, legendary: 6 });

  const ids = new Set();
  for (const u of UPGRADE_LIST) {
    assert.match(u.id, /^[a-zA-Z]+$/);
    assert.ok(!ids.has(u.id), `duplicate id ${u.id}`);
    ids.add(u.id);
    assert.equal(UPGRADES[u.id], u);
    assert.ok(u.name.length >= 3, `name too short for ${u.id}`);
    assert.ok(u.desc.length >= 10, `desc too short for ${u.id}`);
    assert.ok(u.flavor.length >= 8, `flavor too short for ${u.id}`);
    assert.match(u.icon, /^i-[a-z]+$/);
    assert.match(u.color, /^#[0-9a-f]{6}$/i);
    assert.ok(Array.isArray(u.tags) && u.tags.length >= 1 && u.tags.every((t) => typeof t === 'string'));
    assert.ok(Number.isInteger(u.maxStacks) && u.maxStacks >= 1 && u.maxStacks <= 8, `maxStacks for ${u.id}`);
    assert.ok(RARITIES[u.rarity], `valid rarity for ${u.id}`);
    assert.equal(typeof u.apply, 'function');
    assert.ok(!u.overdrive, `regular card ${u.id} is not marked overdrive`);
  }

  assert.deepEqual(Object.keys(RARITIES), ['common', 'rare', 'epic', 'legendary', 'evolution', 'overdrive']);
  for (const o of OVERDRIVE_LIST) {
    assert.equal(o.rarity, 'overdrive');
    assert.equal(o.overdrive, true);
    assert.equal(o.maxStacks, 999);
    assert.equal(typeof o.apply, 'function');
    assert.ok(!ids.has(o.id), `overdrive id ${o.id} clashes with regular cards`);
    assert.equal(UPGRADES[o.id], o);
    assert.match(o.icon, /^i-[a-z]+$/);
    assert.ok(o.desc.length >= 10);
  }
  for (const e of EVOLUTION_LIST) {
    assert.equal(e.rarity, 'evolution');
    assert.equal(e.evolution, true);
    assert.equal(e.maxStacks, 1);
    assert.equal(typeof e.apply, 'function');
    assert.ok(!ids.has(e.id), `evolution id ${e.id} clashes with regular cards`);
    assert.equal(UPGRADES[e.id], e);
    assert.match(e.icon, /^i-[a-z]+$/);
    assert.ok(e.name.length >= 3 && e.desc.length >= 10);
    assert.ok(e.requires && (e.requires.synergy || Array.isArray(e.requires.maxed)));
  }
});

test('synergy catalogue: 66 pairs + 12 trios, every one has a real effect', () => {
  const pairs = SYNERGIES.filter((s) => !s.trio);
  const trios = SYNERGIES.filter((s) => s.trio);
  assert.equal(SYNERGIES.length, 78);
  assert.equal(pairs.length, 66);
  assert.equal(trios.length, 12);

  const ids = new Set();
  const names = new Set();
  for (const s of SYNERGIES) {
    assert.match(s.id, /^[a-zA-Z]+$/);
    assert.ok(!ids.has(s.id), `duplicate synergy id ${s.id}`);
    ids.add(s.id);
    assert.equal(SYNERGY_BY_ID[s.id], s);
    assert.ok(!names.has(s.name), `duplicate synergy name ${s.name}`);
    names.add(s.name);
    assert.ok(Array.isArray(s.requires) && s.requires.length >= 2 && s.requires.length <= 3);
    assert.equal(new Set(s.requires).size, s.requires.length, `duplicate requirement in ${s.id}`);
    for (const req of s.requires) assert.ok(UPGRADES[req], `${s.id} requires unknown ${req}`);
    assert.equal(!!s.trio, s.requires.length === 3, `trio flag matches requirement count for ${s.id}`);
    assert.ok(s.name.length >= 3 && s.desc.length >= 10);
    assert.equal(typeof s.apply, 'function');

    // Applying the ownership must change stats beyond the sum of the requirements.
    const owned = Object.fromEntries(s.requires.map((id) => [id, 1]));
    const withSynergy = computeStats(owned);
    const without = statsWithoutSynergy(s.requires);
    const changed = Object.keys(withSynergy).some(
      (key) => Math.abs(Number(withSynergy[key]) - Number(without[key])) > 1e-9,
    );
    assert.ok(changed, `synergy ${s.id} has no observable effect`);
  }
});

// ---------------------------------------------------------------------------
// computeStats + synergies
// ---------------------------------------------------------------------------
test('computeStats starts from BASE_STATS and stacks augments', () => {
  assert.deepEqual(computeStats({}), { ...BASE_STATS });
  assert.deepEqual(computeStats({ extraLife: 3 }), { ...BASE_STATS });
  assert.deepEqual(computeStats({}), computeStats({ unknownCard: 9 }), 'unknown ids are ignored');

  // Stacking without any active synergy partner.
  assert.ok(Math.abs(computeStats({ turbo: 3 }).speedMult - 1.21) < 1e-9);
  assert.ok(Math.abs(computeStats({ turbo: 6 }).speedMult - 1.42) < 1e-9);
  assert.ok(Math.abs(computeStats({ startCharge: 2 }).startCharge - 0.7) < 1e-9);
  assert.equal(computeStats({ bigHeart: 1 }).maxLivesBonus, 1);

  // First magnet stack is 1.6, extra stacks add +0.4 each.
  assert.equal(computeStats({ magnet: 1 }).magnetRadius, 1.6);
  assert.equal(computeStats({ magnet: 2 }).magnetRadius, 2.0);

  // Crit chance is capped at 48% even when over-stacked.
  assert.equal(computeStats({ crit: 20 }).critChance, 0.48);

  // Overdrive fallback cards keep stacking forever.
  assert.ok(Math.abs(computeStats({ odScore: 2 }).scoreMult - 1.2) < 1e-9);
  assert.ok(Math.abs(computeStats({ odSpeed: 5 }).speedMult - 1.1) < 1e-9);
  assert.ok(Math.abs(computeStats({ odFrenzy: 2 }).frenzyRateMult - 1.3) < 1e-9);
  assert.equal(computeStats({ offerMore: 1 }).offerCountBonus, 1);
  assert.equal(computeStats({ secondChance: 1 }).reviveCharges, 1);
  assert.equal(computeStats({ doubleShell: 1 }).shieldMax, 1);
  assert.ok(computeStats({ goldenTouch: 1 }).goldenDotChance > 0);
});

test('active synergies add bonus stats on top of their partners', () => {
  const owned = { turbo: 1, magnet: 1 };
  assert.equal(activeSynergies({ turbo: 1 }).length, 0);
  assert.deepEqual(activeSynergies(owned).map((s) => s.id), ['warpSpeed']);

  const stats = computeStats(owned);
  // turbo 1 → +7% speed; magnet 1 → 1.6 radius; Wir Kuracji → +8% speed, +0.5 radius.
  assert.ok(Math.abs(stats.speedMult - 1.15) < 1e-9);
  assert.ok(Math.abs(stats.magnetRadius - 2.1) < 1e-9);
  assert.ok(stats.speedMult > computeStats({ turbo: 1 }).speedMult);
  assert.ok(stats.magnetRadius > computeStats({ magnet: 1 }).magnetRadius);

  // A trio only fires when all three partners are owned.
  const trio = SYNERGIES.find((s) => s.id === 'goldenFever');
  assert.equal(trio.requires.length, 3);
  const twoOfThree = Object.fromEntries(trio.requires.slice(0, 2).map((id) => [id, 1]));
  const allThree = Object.fromEntries(trio.requires.map((id) => [id, 1]));
  assert.ok(!activeSynergies(twoOfThree).some((s) => s.id === 'goldenFever'));
  assert.ok(activeSynergies(allThree).some((s) => s.id === 'goldenFever'));
  const withTrio = computeStats(allThree);
  const withoutTrio = statsWithoutSynergy(trio.requires);
  assert.ok(withTrio.goldenDotChance > withoutTrio.goldenDotChance);
  assert.ok(withTrio.critChance > withoutTrio.critChance);
});

test('synergiesFor and synergyHints describe progress for draft cards', () => {
  assert.ok(synergiesFor('magnet').some((s) => s.id === 'warpSpeed'));
  assert.equal(synergiesFor('extraLife').length, 0);
  assert.deepEqual(synergyHints('extraLife', { turbo: 2 }), []);

  const magnetHints = synergyHints('magnet', { turbo: 1 });
  const warp = magnetHints.find((h) => h.id === 'warpSpeed');
  assert.ok(warp);
  assert.equal(warp.activeIfPicked, true);
  assert.equal(warp.progress, true);
  assert.deepEqual(warp.missing, []);
  assert.deepEqual(warp.ownedPartners, ['turbo']);
  assert.equal(warp.trio, false);

  // A trio in progress reports the missing third partner.
  const slalomHints = synergyHints('slalom', { turbo: 1 });
  const untouchable = slalomHints.find((h) => h.id === 'untouchable');
  assert.ok(untouchable);
  assert.equal(untouchable.trio, true);
  assert.equal(untouchable.progress, true);
  assert.equal(untouchable.activeIfPicked, false);
  assert.deepEqual(untouchable.missing, ['afterburner']);
  assert.deepEqual(untouchable.ownedPartners, ['turbo']);

  // Without any owned partners the synergy is still only a hint.
  const fresh = synergyHints('magnet', {});
  assert.ok(fresh.every((h) => h.activeIfPicked === false && h.progress === false));
});

test('getMaxLives adds bigHeart stacks and respects the hard cap', () => {
  assert.equal(getMaxLives({}), MAX_LIVES);
  assert.equal(getMaxLives({ bigHeart: 1 }), MAX_LIVES + 1);
  assert.equal(getMaxLives({ bigHeart: 50 }), HARD_MAX_LIVES);
  assert.ok(getMaxLives({ bigHeart: 20 }) <= HARD_MAX_LIVES);
});

// ---------------------------------------------------------------------------
// Draft rolling
// ---------------------------------------------------------------------------
test('rollUpgradeOffers returns 3 unique cards sorted by rarity', () => {
  for (let seed = 1; seed <= 120; seed++) {
    const offers = rollUpgradeOffers({}, 3, seededRng(seed));
    assert.equal(offers.length, 3);
    assert.equal(new Set(offers.map((u) => u.id)).size, 3);
    const orders = offers.map((u) => RARITIES[u.rarity].order);
    assert.deepEqual(orders, [...orders].sort((a, b) => a - b), 'sorted by rarity');
  }
});

test('rollUpgradeOffers is deterministic for a given RNG', () => {
  const a = rollUpgradeOffers({}, 3, seededRng(42)).map((u) => u.id);
  const b = rollUpgradeOffers({}, 3, seededRng(42)).map((u) => u.id);
  assert.deepEqual(a, b);
});

test('rarity weighting favours commons over rare, epic and legendary cards', () => {
  const counts = { common: 0, rare: 0, epic: 0, legendary: 0 };
  for (let seed = 1; seed <= 400; seed++) {
    for (const u of rollUpgradeOffers({}, 3, seededRng(seed * 7 + 3))) counts[u.rarity]++;
  }
  assert.ok(counts.common > counts.rare, 'commons should outnumber rares');
  assert.ok(counts.rare > counts.epic, 'rares should outnumber epics');
  assert.ok(counts.epic > counts.legendary, 'epics should outnumber legendaries');
  assert.ok(counts.legendary > 0, 'legendary cards still appear occasionally');
});

test('every augment in the catalogue can be offered', () => {
  assert.ok(2 < getMaxLives({}) && getMaxLives({}) <= HARD_MAX_LIVES, 'sanity: life count is valid');
  for (const upgrade of UPGRADE_LIST) {
    // Max out everything else: this card is the only regular card left, so it
    // must be offered first (before the overdrive padding).
    const owned = { ...MAXED };
    delete owned[upgrade.id];
    const desired = 3 + computeStats(owned).offerCountBonus;
    const offers = rollUpgradeOffers(owned, 2, seededRng(7), 3, { includeEvolutions: false });
    assert.equal(offers.length, desired);
    assert.equal(offers[0].id, upgrade.id, `expected ${upgrade.id} to be offered`);
    assert.equal(offers[0].rarity, upgrade.rarity);
    for (const u of offers.slice(1)) assert.equal(u.overdrive, true, 'padding must be overdrive cards');
    assert.equal(new Set(offers.map((u) => u.id)).size, desired);
  }
});

test('maxed-out augments are excluded and the draft pads with overdrives', () => {
  // One regular card left: itself + distinct overdrive fallbacks. Because
  // Szeroki Wybór is maxed in MAXED, the draft asks for 4 cards.
  const owned = { ...MAXED };
  owned.turbo = UPGRADES.turbo.maxStacks - 1;
  for (let seed = 1; seed <= 25; seed++) {
    const offers = rollUpgradeOffers(owned, 3, seededRng(seed), 3, { includeEvolutions: false });
    assert.equal(offers.length, 4);
    assert.equal(offers[0].id, 'turbo');
    assert.equal(new Set(offers.map((u) => u.id)).size, 4);
    assert.equal(offers[0].rarity, 'common');
    for (const fallback of offers.slice(1)) assert.equal(fallback.rarity, 'overdrive');
  }

  // Everything maxed: four distinct overdrive cards, never a regular upgrade.
  for (let seed = 1; seed <= 25; seed++) {
    const offers = rollUpgradeOffers(MAXED, 5, seededRng(seed), 3, { includeEvolutions: false });
    assert.equal(offers.length, 4);
    assert.equal(new Set(offers.map((u) => u.id)).size, 4);
    assert.ok(offers.every((u) => u.overdrive));
    for (const o of offers) assert.ok(OVERDRIVE_LIST.includes(o));
  }

  // Overdrive stacks never cap, so they stay eligible at 999 owned.
  const partly = { ...ALL_MAXED, odScore: 3, odSpeed: 3 };
  const offers = rollUpgradeOffers(partly, 5, seededRng(11), 3, { includeEvolutions: false });
  assert.equal(offers.length, 4);
  assert.equal(new Set(offers.map((u) => u.id)).size, 4);
  assert.ok(offers.every((u) => u.overdrive));
});

test('extraLife is only offered below the life cap', () => {
  const owned = { ...MAXED, extraLife: UPGRADES.extraLife.maxStacks - 1 };
  const lifeCap = getMaxLives(owned); // MAXED includes bigHeart, so the cap is 6.
  // At the cap extraLife is skipped, so the draft falls back to overdrives only.
  const capped = rollUpgradeOffers(owned, lifeCap, seededRng(1), 3, { includeEvolutions: false });
  assert.equal(capped.length, 4);
  assert.equal(new Set(capped.map((u) => u.id)).size, 4);
  assert.ok(capped.every((u) => u.rarity === 'overdrive'));

  // With a free life slot it becomes the only regular card on offer.
  const open = rollUpgradeOffers(owned, lifeCap - 1, seededRng(1), 3, { includeEvolutions: false });
  assert.equal(open.length, 4);
  assert.equal(open[0].id, 'extraLife');
  assert.deepEqual(open.slice(1).map((u) => u.rarity), ['overdrive', 'overdrive', 'overdrive']);
  assert.equal(new Set(open.map((u) => u.id)).size, 4, 'no duplicate padding');
});

test('Szeroki Wybór (offerMore) expands the draft to 4 cards, padded if needed', () => {
  const plain = rollUpgradeOffers({ offerMore: 1 }, 3, seededRng(5));
  assert.equal(plain.length, 4);
  assert.equal(new Set(plain.map((u) => u.id)).size, 4);
  const orders = plain.map((u) => RARITIES[u.rarity].order);
  assert.deepEqual(orders, [...orders].sort((a, b) => a - b));

  // Two regular cards left + offerMore → 2 regular + 2 distinct overdrives.
  const twoLeft = { ...MAXED };
  delete twoLeft.turbo;
  delete twoLeft.shield;
  const padded = rollUpgradeOffers(twoLeft, 3, seededRng(9), 3, { includeEvolutions: false });
  assert.equal(padded.length, 4);
  assert.deepEqual(padded.slice(0, 2).map((u) => u.id).sort(), ['shield', 'turbo']);
  assert.equal(new Set(padded.map((u) => u.id)).size, 4);
  assert.ok(padded.slice(2).every((u) => u.overdrive));

  // Full pool + offerMore → distinct overdrives only, no duplicates.
  const endless = rollUpgradeOffers(MAXED, 5, seededRng(3), 3, { includeEvolutions: false });
  assert.equal(endless.length, 4);
  assert.equal(new Set(endless.map((u) => u.id)).size, 4);
  assert.ok(endless.every((u) => u.overdrive));
});

test('custom offer count pads with distinct overdrives, then wraps repeats', () => {
  // MAXED includes offerMore (+1 card): count 3 → 4 distinct overdrives.
  const four = rollUpgradeOffers(MAXED, 5, seededRng(2), 3, { includeEvolutions: false });
  assert.equal(four.length, 4);
  assert.equal(new Set(four.map((u) => u.id)).size, 4);

  // count 9 → 10 cards while only eight overdrive fallbacks exist: unique first,
  // then wrapped repeats to keep the draft full.
  const offers = rollUpgradeOffers(MAXED, 5, seededRng(2), 9, { includeEvolutions: false });
  assert.equal(offers.length, 10);
  assert.equal(new Set(offers.slice(0, 8).map((u) => u.id)).size, 8, 'first eight are distinct');
  assert.deepEqual(
    offers.slice(0, 8).map((u) => u.id).sort(),
    OVERDRIVE_LIST.map((u) => u.id).sort(),
  );
  assert.equal(new Set(offers.map((u) => u.id)).size, 8);
  assert.ok(offers.every((u) => u.overdrive));
});

test('cards that complete a synergy are boosted in the draft', () => {
  const frequency = (owned, target, seeds = 1500) => {
    let count = 0;
    for (let seed = 1; seed <= seeds; seed++) {
      if (rollUpgradeOffers(owned, 3, seededRng(seed)).some((u) => u.id === target)) count++;
    }
    return count;
  };

  // Magnes Kwantowy completes "Wir Kuracji" with owned Turbo.
  const magnetBase = frequency({}, 'magnet');
  const magnetBoosted = frequency({ turbo: 1 }, 'magnet');
  assert.ok(magnetBase > 0, 'baseline magnet frequency');
  assert.ok(
    magnetBoosted > magnetBase * 1.6,
    `expected synergy boost for magnet (${magnetBase} → ${magnetBoosted})`,
  );

  // A card that shares no synergy with Turbo is not boosted by the same build.
  const controlBase = frequency({}, 'dotValue');
  const controlWithTurbo = frequency({ turbo: 1 }, 'dotValue');
  assert.ok(controlWithTurbo < controlBase * 1.3, `control card should stay flat (${controlBase} → ${controlWithTurbo})`);
});

test('upgradeDescription appends stack counters for stackable cards', () => {
  const turbo = UPGRADES.turbo;
  assert.ok(upgradeDescription(turbo, 0).endsWith(`(stos 1/${turbo.maxStacks})`));
  assert.ok(upgradeDescription(turbo, 2).endsWith(`(stos 3/${turbo.maxStacks})`));
  // Single-copy cards and overdrives never show a stack counter.
  assert.equal(upgradeDescription(UPGRADES.offerMore, 0), UPGRADES.offerMore.desc);
  assert.equal(upgradeDescription(UPGRADES.odSpeed, 0), UPGRADES.odSpeed.desc);
});

test('v1.5: all 6 ability stats are wired, all 12 trios have evolutions, and tags are unique', () => {
  const abilityKeys = [
    'abilityPower',
    'dashDurationBonus',
    'dashSpeedBonus',
    'bombRadiusBonus',
    'bombArmorBonus',
    'freezeDurationBonus',
  ];
  for (const key of abilityKeys) {
    const base = BASE_STATS[key];
    const touched = UPGRADE_LIST.some((u) => computeStats({ [u.id]: 1 })[key] !== base);
    assert.ok(touched, `expected at least one augment to modify ${key}`);
  }
  const evoSyns = new Set(EVOLUTION_LIST.map((e) => e.requires?.synergy));
  for (const s of SYNERGIES.filter((syn) => syn.trio)) {
    assert.ok(evoSyns.has(s.id), `trio synergy ${s.id} should have an evolution`);
  }
  for (const u of UPGRADE_LIST) {
    assert.equal(new Set(u.tags).size, u.tags.length, `duplicate tag on ${u.id}`);
  }
});

test('v1.5: partial trio progress and tag affinity boost draft frequency', () => {
  const freq = (owned, target, seeds = 1500) => {
    let count = 0;
    for (let seed = 1; seed <= seeds; seed++) {
      if (rollUpgradeOffers(owned, 3, seededRng(seed)).some((u) => u.id === target)) count++;
    }
    return count;
  };
  // Owning 1/3 of untouchable (turbo) boosts slalom (another member of untouchable).
  const slalomBase = freq({}, 'slalom');
  const slalomTrio = freq({ turbo: 1 }, 'slalom');
  assert.ok(
    slalomTrio > slalomBase * 1.25,
    `expected partial trio boost for slalom (${slalomBase} → ${slalomTrio})`,
  );
  // Owning 2 speed augments with no open synergy boosts another speed card via tag affinity.
  const momBase = freq({}, 'momentum');
  const momAffinity = freq({ cornerCut: 1, fastStart: 1 }, 'momentum');
  assert.ok(
    momAffinity > momBase * 1.1,
    `expected tag-affinity boost for momentum (${momBase} → ${momAffinity})`,
  );
});

test('v1.6: getCardSynergyPreview reports completes, trio advances, and evolution unlocks', () => {
  // Completing goldenFever trio unlocks evoSolarDynasty.
  const preview = getCardSynergyPreview('crit', { goldenTouch: 1, midas: 1 });
  assert.ok(preview.completes.some((c) => c.id === 'goldenFever' && c.tier === 'trio'));
  assert.ok(preview.unlocksEvolution && preview.unlocksEvolution.id === 'evoSolarDynasty');

  // Advancing untouchable from 1/3 -> 2/3 reports advances entry.
  const adv = getCardSynergyPreview('slalom', { turbo: 1 });
  assert.ok(adv.advances.some((a) => a.id === 'untouchable' && a.have === 2 && a.need === 3));

  // Build-Focus Slot guarantees at least 1 synergy-advancing card when >=2 regular cards owned.
  for (let seed = 1; seed <= 40; seed++) {
    const offers = rollUpgradeOffers({ goldenTouch: 1, midas: 1 }, 3, seededRng(seed));
    assert.equal(offers.length, 3);
    assert.ok(
      offers.some((u) => getCardSynergyPreview(u.id, { goldenTouch: 1, midas: 1 }).completes.some((c) => c.id === 'goldenFever')),
      `seed ${seed}: expected Build-Focus Slot to offer crit completing goldenFever`,
    );
  }
});
