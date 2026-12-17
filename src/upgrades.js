// NEON CHOMP augment system — 108 draftable augments, 34 named synergies and
// four endless "Przeciążenie" fallback cards so the draft never dead-ends.
import { MAX_LIVES, HARD_MAX_LIVES } from './constants.js';
import { LEGACY_AUGMENTS } from './augments/legacy.js';
import { DOT_AUGMENTS } from './augments/dots.js';
import { FRENZY_AUGMENTS } from './augments/frenzy.js';
import { GHOST_AUGMENTS } from './augments/ghosts.js';
import { CRYSTAL_AUGMENTS } from './augments/crystals.js';
import { DEFENSE_AUGMENTS } from './augments/defense.js';
import { UTILITY_AUGMENTS } from './augments/utility.js';

export const RARITIES = Object.freeze({
  common: { label: 'ZWYCZAJNY', color: '#7fe9ff', weight: 10, order: 0 },
  rare: { label: 'RZADKI', color: '#c79bff', weight: 5.5, order: 1 },
  epic: { label: 'EPICKI', color: '#ffd45c', weight: 2.2, order: 2 },
  legendary: { label: 'LEGENDARNY', color: '#ff7a3d', weight: 0.8, order: 3 },
  overdrive: { label: 'PRZECIĄŻENIE', color: '#9ff7ff', weight: 0, order: 4 },
});

export const BASE_STATS = Object.freeze({
  // --- classic 14 stats (kept for backwards compatibility) -----------------
  speedMult: 1,
  powerBonus: 0,
  magnetRadius: 0,
  frenzyDuration: 5.0,
  frenzyRateMult: 1.0,
  chainExtend: 0,
  fruitValueMult: 1,
  fruitDurationBonus: 0,
  fruitCount: 1,
  critChance: 0,
  shieldMax: 0,
  clutch: false,
  ghostValueMult: 1,
  startCharge: 0,
  // --- scoring & dots -------------------------------------------------------
  scoreMult: 1,
  dotValueMult: 1,
  powerPelletValueMult: 1,
  levelBonusMult: 1,
  goldenDotChance: 0,
  goldenDotValue: 5,
  critValueBonus: 75,
  critFrenzy: 0,
  dotFrenzyMult: 1,
  dotComboBonus: 0,
  streakEvery: 0,
  streakBonus: 0,
  // --- frenzy ---------------------------------------------------------------
  frenzyScoreMult: 2.0,
  frenzyCharges: 1,
  frenzyMeterKeep: 0,
  frenzyDurationMult: 1.0,
  frenzySpeedBonus: 0,
  frenzyGhostSlow: 0,
  frenzyShield: 0,
  frenzyBlast: 0,
  frenzyEcho: 0,
  autoFrenzy: false,
  frenzyInvuln: 0,
  powerPacSpeed: 0,
  powerFrenzyMult: 1,
  frenzyCritChance: 0,
  // --- ghosts, combos, risk ------------------------------------------------
  ghostSlow: 0,
  eatHaste: 0,
  comboStep: 2.0,
  comboStart: 0,
  comboKeep: 0,
  bossDamage: 1,
  ghostFrenzyBonus: 0,
  comboShieldEvery: 0,
  shieldBreakSlow: 0,
  shieldBreakFrenzy: 0,
  riskGhostSpeed: 0,
  riskScoreMult: 1,
  // --- defence & lives ------------------------------------------------------
  shieldRegen: 0,
  startShieldBonus: 0,
  invulnBonus: 0,
  startInvuln: 0,
  reviveCharges: 0,
  maxLivesBonus: 0,
  extraLifeDiscount: 0,
  clutchSpeed: 0.15,
  clutchMult: 1.25,
  // --- crystals -------------------------------------------------------------
  fruitEffectMult: 1,
  crystalDurationBonus: 0,
  crystalPowerBonus: 0,
  crystalFrenzyBonus: 0,
  crystalShieldBonus: 0,
  crystalMagnetRadius: 0,
  crystalDoubleChance: 0,
  crystalInvuln: 0,
  crystalComboStart: 0,
  crystalFeverBonus: 0,
  fruitSpawnThresholdMult: 1,
  // --- movement, tunnels, draft --------------------------------------------
  tunnelSpeed: 0,
  tunnelGhostSlow: 0,
  tunnelFrenzy: 0,
  cornerAssist: 0,
  turnFrenzy: 0,
  afterFrenzyHaste: 0,
  ghostReleaseDelay: 0,
  offerCountBonus: 0,
  magnetFrenzyMult: 1,
  bossLife: 0,
  bossFrenzyBonus: 0,
});

export const UPGRADE_LIST = Object.freeze([
  ...LEGACY_AUGMENTS,
  ...DOT_AUGMENTS,
  ...FRENZY_AUGMENTS,
  ...GHOST_AUGMENTS,
  ...CRYSTAL_AUGMENTS,
  ...DEFENSE_AUGMENTS,
  ...UTILITY_AUGMENTS,
]);

// Endless fallback cards, added only when the regular pool cannot fill the draft.
export const OVERDRIVE_LIST = Object.freeze([
  {
    id: 'odScore',
    name: 'Przeciążenie: Mnożnik',
    icon: 'i-diamond',
    rarity: 'overdrive',
    color: '#7fe9ff',
    maxStacks: 999,
    tags: ['overdrive'],
    overdrive: true,
    desc: '+10% wszystkich punktów. Karta przeciążenia — dostępna bez końca.',
    flavor: 'Pula się skończyła. Zaczyna się przeciążenie.',
    apply(stats) {
      stats.scoreMult += 0.1;
    },
  },
  {
    id: 'odSpeed',
    name: 'Przeciążenie: Silnik',
    icon: 'i-speed',
    rarity: 'overdrive',
    color: '#ff6fdc',
    maxStacks: 999,
    tags: ['overdrive'],
    overdrive: true,
    desc: '+2% prędkości Pac-Mana. Karta przeciążenia — dostępna bez końca.',
    flavor: 'Licznik obrotów już dawno wyszedł za skalę.',
    apply(stats) {
      stats.speedMult += 0.02;
    },
  },
  {
    id: 'odFrenzy',
    name: 'Przeciążenie: Ładowanie',
    icon: 'i-battery',
    rarity: 'overdrive',
    color: '#ffe14a',
    maxStacks: 999,
    tags: ['overdrive'],
    overdrive: true,
    desc: '+15% tempa ładowania Pulsu Szału. Karta przeciążenia — dostępna bez końca.',
    flavor: 'Zbiornik świeci na biało. To chyba dobrze.',
    apply(stats) {
      stats.frenzyRateMult += 0.15;
    },
  },
  {
    id: 'odLife',
    name: 'Przeciążenie: Życie',
    icon: 'i-heart',
    rarity: 'overdrive',
    color: '#ff5f9e',
    maxStacks: 999,
    tags: ['overdrive'],
    overdrive: true,
    desc: 'Natychmiast +1 życie. Przy pełnym limicie: +750 pkt. Dostępna bez końca.',
    flavor: 'Układ krążenia mówi „dość”. Ty mówisz „jeszcze”.',
    apply() {},
    onPick(game) {
      if (game.lives < game.getMaxLives()) {
        game.lives++;
        game.emit('extraLife', { lives: game.lives, reason: 'overdrive' });
      } else {
        game.addScore(750, { raw: true });
      }
    },
  },
]);

export const UPGRADES = Object.freeze(
  Object.fromEntries([...UPGRADE_LIST, ...OVERDRIVE_LIST].map((upgrade) => [upgrade.id, upgrade])),
);

// ---------------------------------------------------------------------------
// Named synergies — pair and trio "kapstony" that reward deliberate builds.
// Each entry fires in computeStats when every required augment is owned.
// ---------------------------------------------------------------------------
export const SYNERGIES = Object.freeze([
  {
    id: 'warpSpeed',
    name: 'Wir Kuracji',
    requires: ['turbo', 'magnet'],
    desc: '+8% prędkości i +0,5 kratki zasięgu magnesu.',
    apply(stats) {
      stats.speedMult += 0.08;
      stats.magnetRadius += 0.5;
    },
  },
  {
    id: 'endlessFeast',
    name: 'Nieskończona Uczta',
    requires: ['bigMouth', 'chain'],
    desc: 'Moc trwa +0,8 s, a każdy zjedzony w niej duch wydłuża ją o +0,5 s.',
    apply(stats) {
      stats.powerBonus += 0.8;
      stats.chainExtend += 0.5;
    },
  },
  {
    id: 'frenzyReactor',
    name: 'Reaktor Szału',
    requires: ['frenzyCore', 'overclock'],
    desc: 'Szał trwa +1,0 s i ładuje się +20% szybciej.',
    apply(stats) {
      stats.frenzyDuration += 1.0;
      stats.frenzyRateMult += 0.2;
    },
  },
  {
    id: 'criticalTrophy',
    name: 'Krytyczne Trofeum',
    requires: ['crit', 'ghostHunter'],
    desc: 'Duchy dają +30% punktów, a kryty +40 punktów.',
    apply(stats) {
      stats.ghostValueMult += 0.3;
      stats.critValueBonus += 40;
    },
  },
  {
    id: 'amberFortress',
    name: 'Bursztynowa Twierdza',
    requires: ['shield', 'fruitDouble'],
    desc: 'Start z dodatkową tarczą i +20% siły efektów kryształów.',
    apply(stats) {
      stats.startShieldBonus += 1;
      stats.fruitEffectMult += 0.2;
    },
  },
  {
    id: 'lastHunter',
    name: 'Ostatni Łowca',
    requires: ['clutch', 'ghostHunter'],
    desc: 'Przy 1 życiu Adrenalina daje +8% prędkości i +0,2 punktów; duchy +40%.',
    apply(stats) {
      stats.clutchSpeed += 0.08;
      stats.clutchMult += 0.2;
      stats.ghostValueMult += 0.4;
    },
  },
  {
    id: 'coldIgnition',
    name: 'Zimny Zapłon',
    requires: ['startCharge', 'frenzyCore'],
    desc: '+20% Pulsu na start i +0,8 s trwania Szału.',
    apply(stats) {
      stats.startCharge += 0.2;
      stats.frenzyDuration += 0.8;
    },
  },
  {
    id: 'facetedAppetite',
    name: 'Fasetowany Apetyt',
    requires: ['fruit', 'crystalCore'],
    desc: 'Kryształy dają +35% punktów, a ich efekty są +15% silniejsze.',
    apply(stats) {
      stats.fruitValueMult += 0.35;
      stats.fruitEffectMult += 0.15;
    },
  },
  {
    id: 'goldRush',
    name: 'Złoty Wyścig',
    requires: ['goldenTouch', 'midas'],
    desc: '+6% szans i +3 do mnożnika Złotych Kropek.',
    apply(stats) {
      stats.goldenDotChance += 0.06;
      stats.goldenDotValue += 3;
    },
  },
  {
    id: 'perpetual',
    name: 'Perpetuum Mobile',
    requires: ['afterglow', 'frenzyCap'],
    desc: 'Puls ładuje się +25% szybciej i zachowujesz dodatkowe 10% po aktywacji.',
    apply(stats) {
      stats.frenzyRateMult += 0.25;
      stats.frenzyMeterKeep += 0.1;
    },
  },
  {
    id: 'shockwave',
    name: 'Fala Odwetowa',
    requires: ['blast', 'panicShield'],
    desc: 'Fala uderzeniowa Szału +1,2 kratki i dodatkowa tarcza na start fali.',
    apply(stats) {
      stats.frenzyBlast += 1.2;
      stats.startShieldBonus += 1;
    },
  },
  {
    id: 'ignition',
    name: 'Zapłon',
    requires: ['autoFrenzy', 'startCharge'],
    desc: '+35% Pulsu na start i +20% tempa ładowania.',
    apply(stats) {
      stats.startCharge += 0.35;
      stats.frenzyRateMult += 0.2;
    },
  },
  {
    id: 'longGoodbye',
    name: 'Długie Pożegnanie',
    requires: ['echo', 'deepFrenzy'],
    desc: 'Szał trwa +10% dłużej, a Echo zostaje na +1,2 s.',
    apply(stats) {
      stats.frenzyDurationMult += 0.1;
      stats.frenzyEcho += 1.2;
    },
  },
  {
    id: 'avalanche',
    name: 'Lawina',
    requires: ['comboHead', 'comboStepPlus'],
    desc: 'Duchy dają +40% punktów, a łańcuch ma +10% szans przetrwać koniec Mocy.',
    apply(stats) {
      stats.ghostValueMult += 0.4;
      stats.comboKeep += 0.1;
    },
  },
  {
    id: 'unbrokenChain',
    name: 'Niezniszczalny Łańcuch',
    requires: ['comboAnchor', 'comboShield'],
    desc: 'Tarcza za łańcuch wypada o 1 ducha wcześniej; łańcuch +15% szans przetrwać, duchy +15%.',
    apply(stats) {
      if (stats.comboShieldEvery > 0) stats.comboShieldEvery = Math.max(2, stats.comboShieldEvery - 1);
      stats.comboKeep += 0.15;
      stats.ghostValueMult += 0.15;
    },
  },
  {
    id: 'doublePull',
    name: 'Podwójne Przyciąganie',
    requires: ['crystalMagnet', 'crystalDouble'],
    desc: 'Zasięg magnesu kryształów +1,0 kratki i +10% szans na podwójny efekt.',
    apply(stats) {
      stats.crystalMagnetRadius += 1.0;
      stats.crystalDoubleChance += 0.1;
    },
  },
  {
    id: 'crystalReactor',
    name: 'Kryształowy Reaktor',
    requires: ['crystalCharge', 'frenzyCore'],
    desc: 'Kryształy ładują +15% Pulsu, a Szał trwa +0,8 s.',
    apply(stats) {
      stats.crystalFrenzyBonus += 15;
      stats.frenzyDuration += 0.8;
    },
  },
  {
    id: 'prismFlash',
    name: 'Przebłysk',
    requires: ['crystalLong', 'crystalCore'],
    desc: 'Czasowe efekty kryształów +2 s, a same kryształy zostają +3 s.',
    apply(stats) {
      stats.crystalDurationBonus += 2;
      stats.fruitDurationBonus += 3;
    },
  },
  {
    id: 'dancer',
    name: 'Tancerz',
    requires: ['slalom', 'nitro'],
    desc: 'Zakręty ładują +1,2 Pulsu, a w Szałie jesteś szybszy o +4%.',
    apply(stats) {
      stats.turnFrenzy += 1.2;
      stats.frenzySpeedBonus += 0.04;
    },
  },
  {
    id: 'tunnelDrive',
    name: 'Tunelowy Napęd',
    requires: ['tunnelRacer', 'tunnelCharge'],
    desc: '+10% prędkości w tunelu i +8% Pulsu na sekundę w tunelu.',
    apply(stats) {
      stats.tunnelSpeed += 0.1;
      stats.tunnelFrenzy += 8;
    },
  },
  {
    id: 'retribution',
    name: 'Odwet',
    requires: ['shieldBomb', 'comboShield'],
    desc: 'Pęknięcie tarczy ładuje +15 Pulsu i zwalnia duchy o dodatkowe 1 s.',
    apply(stats) {
      stats.shieldBreakFrenzy += 15;
      stats.shieldBreakSlow += 1;
    },
  },
  {
    id: 'phoenixShell',
    name: 'Feniks',
    requires: ['regenShield', 'doubleShell'],
    desc: 'Regeneracja tarczy szybsza o 2 s i +0,5 s nietykalności.',
    apply(stats) {
      if (stats.shieldRegen > 0) stats.shieldRegen = Math.max(2, stats.shieldRegen - 2);
      stats.invulnBonus += 0.5;
    },
  },
  {
    id: 'giantSlayer',
    name: 'Pogromca Olbrzymów',
    requires: ['bossHunter', 'sweetFear'],
    desc: 'Ukąszenia bossów i pancerzy +1, a duchy dają +25% punktów.',
    apply(stats) {
      stats.bossDamage += 1;
      stats.ghostValueMult += 0.25;
    },
  },
  {
    id: 'razorsEdge',
    name: 'Krawędź',
    requires: ['glassCannon', 'secondChance'],
    desc: '+15% punktów i +0,4 s nietykalności.',
    apply(stats) {
      stats.riskScoreMult += 0.15;
      stats.invulnBonus += 0.4;
    },
  },
  {
    id: 'resonanceField',
    name: 'Rezonans Ładu',
    requires: ['magnetFever', 'dotFever'],
    desc: 'Kropki i magnes ładują Puls o dodatkowe +30% (magnes łącznie +40%).',
    apply(stats) {
      stats.dotFrenzyMult += 0.3;
      stats.magnetFrenzyMult += 0.4;
    },
  },
  {
    id: 'twinDrive',
    name: 'Podwójny Napęd',
    requires: ['powerSpeed', 'nitro'],
    desc: '+4% prędkości, +4% w Mocy i +4% w Szałie.',
    apply(stats) {
      stats.speedMult += 0.04;
      stats.powerPacSpeed += 0.04;
      stats.frenzySpeedBonus += 0.04;
    },
  },
  {
    id: 'critLoop',
    name: 'Krytyczna Pętla',
    requires: ['critPower', 'critFrenzy'],
    desc: '+6% szans na kryt i +2 Pulsu za każdy kryt.',
    apply(stats) {
      stats.critChance += 0.06;
      stats.critFrenzy += 2;
    },
  },
  {
    id: 'curator',
    name: 'Kurator Sektorów',
    requires: ['offerMore', 'levelBonus'],
    desc: '+25% bonusu za falę i +5% wszystkich punktów.',
    apply(stats) {
      stats.levelBonusMult += 0.25;
      stats.scoreMult += 0.05;
    },
  },
  // --- trio capstones -------------------------------------------------------
  {
    id: 'untouchable',
    name: 'Nieuchwytny',
    trio: true,
    requires: ['turbo', 'slalom', 'afterburner'],
    desc: 'KAPSTON: +6% prędkości, +0,8 Pulsu za zakręt i 0,5 s nietykalności na starcie fali.',
    apply(stats) {
      stats.speedMult += 0.06;
      stats.turnFrenzy += 0.8;
      stats.startInvuln += 0.5;
    },
  },
  {
    id: 'goldenFever',
    name: 'Złota Gorączka',
    trio: true,
    requires: ['goldenTouch', 'midas', 'crit'],
    desc: 'KAPSTON: +4% szans i +4 do mnożnika Złotych Kropek oraz +6% szans na kryt.',
    apply(stats) {
      stats.goldenDotChance += 0.04;
      stats.goldenDotValue += 4;
      stats.critChance += 0.06;
    },
  },
  {
    id: 'eternalBarrier',
    name: 'Wieczna Bariera',
    trio: true,
    requires: ['shield', 'regenShield', 'doubleShell'],
    desc: 'KAPSTON: regeneracja tarczy szybsza o 2 s i +0,6 s nietykalności.',
    apply(stats) {
      if (stats.shieldRegen > 0) stats.shieldRegen = Math.max(2, stats.shieldRegen - 2);
      stats.invulnBonus += 0.6;
    },
  },
  {
    id: 'crystalGod',
    name: 'Kryształowy Bóg',
    trio: true,
    requires: ['crystalCore', 'crystalDouble', 'crystalGreed'],
    desc: 'KAPSTON: efekty kryształów +35% i +10% szans na podwójne działanie.',
    apply(stats) {
      stats.fruitEffectMult += 0.35;
      stats.crystalDoubleChance += 0.1;
    },
  },
  {
    id: 'endlessFrenzy',
    name: 'Nieskończony Szał',
    trio: true,
    requires: ['frenzyCap', 'overclock', 'afterglow'],
    desc: 'KAPSTON: Puls ładuje się +25% szybciej, Szał trwa +15% dłużej, start z +25% Pulsu.',
    apply(stats) {
      stats.frenzyRateMult += 0.25;
      stats.frenzyDurationMult += 0.15;
      stats.startCharge += 0.25;
    },
  },
  {
    id: 'endlessAvalanche',
    name: 'Nieprzerwana Lawina',
    trio: true,
    requires: ['comboHead', 'comboStepPlus', 'comboAnchor'],
    desc: 'KAPSTON: mnożnik łańcucha +0,3, łańcuch +15% szans przetrwać, duchy +30% punktów.',
    apply(stats) {
      stats.comboStep += 0.3;
      stats.comboKeep += 0.15;
      stats.ghostValueMult += 0.3;
    },
  },
]);

export const SYNERGY_BY_ID = Object.freeze(
  Object.fromEntries(SYNERGIES.map((synergy) => [synergy.id, synergy])),
);

/** Synergies currently active for the given owned-count map. */
export function activeSynergies(upgradeCounts = {}) {
  return SYNERGIES.filter((synergy) => synergy.requires.every((id) => (upgradeCounts[id] || 0) > 0));
}

/** All synergies an augment participates in (for draft card hints). */
export function synergiesFor(upgradeId) {
  return SYNERGIES.filter((synergy) => synergy.requires.includes(upgradeId));
}

/**
 * Describe how an offered card would connect with the current build.
 * Returns entries: { id, name, desc, ownedPartners, missing, activeIfPicked, trio }.
 */
export function synergyHints(upgradeId, upgradeCounts = {}) {
  return synergiesFor(upgradeId).map((synergy) => {
    const partners = synergy.requires.filter((id) => id !== upgradeId);
    const ownedPartners = partners.filter((id) => (upgradeCounts[id] || 0) > 0);
    const missing = partners.filter((id) => !(upgradeCounts[id] || 0));
    return {
      id: synergy.id,
      name: synergy.name,
      desc: synergy.desc,
      trio: !!synergy.trio,
      partners,
      ownedPartners,
      missing,
      activeIfPicked: missing.length === 0,
      progress: ownedPartners.length > 0,
    };
  });
}

export function getMaxLives(upgradeCounts) {
  return Math.min(HARD_MAX_LIVES, MAX_LIVES + Math.floor(computeStats(upgradeCounts).maxLivesBonus || 0));
}

export function computeStats(upgradeCounts = {}) {
  const stats = { ...BASE_STATS };
  for (const upgrade of [...UPGRADE_LIST, ...OVERDRIVE_LIST]) {
    const count = Math.max(0, Math.floor(upgradeCounts[upgrade.id] || 0));
    for (let i = 0; i < count; i++) upgrade.apply(stats);
  }
  for (const synergy of SYNERGIES) {
    if (synergy.requires.every((id) => (upgradeCounts[id] || 0) > 0)) synergy.apply(stats);
  }
  return stats;
}

/**
 * Pick a weighted sample of eligible augments without replacement. Cards that
 * would complete a synergy with the current build get a weight boost. When
 * fewer than `count` regular cards are eligible (or the player owns everything)
 * the draft is padded with endless "Przeciążenie" fallback cards.
 *
 * @param {Record<string, number>} owned
 * @param {number} lives
 * @param {() => number} rng
 * @param {number} count
 */
export function rollUpgradeOffers(owned = {}, lives = 3, rng = Math.random, count = 3) {
  const stats = computeStats(owned);
  const desired = Math.max(1, count + Math.floor(stats.offerCountBonus || 0));
  const maxLives = Math.min(HARD_MAX_LIVES, MAX_LIVES + Math.floor(stats.maxLivesBonus || 0));

  const eligible = UPGRADE_LIST.filter((upgrade) => {
    const stacks = owned[upgrade.id] || 0;
    if (stacks >= upgrade.maxStacks) return false;
    if (upgrade.id === 'extraLife' && lives >= maxLives) return false;
    return true;
  });

  const makesSynergy = (upgrade) => {
    for (const synergy of synergiesFor(upgrade.id)) {
      const partners = synergy.requires.filter((id) => id !== upgrade.id);
      if (partners.every((id) => (owned[id] || 0) > 0)) return true;
    }
    return false;
  };

  const picks = [];
  const pool = [...eligible];
  while (picks.length < desired && pool.length > 0) {
    let total = 0;
    const weights = pool.map((upgrade) => {
      let w = RARITIES[upgrade.rarity]?.weight || 1;
      if (makesSynergy(upgrade)) w *= 2.4;
      total += w;
      return w;
    });
    let roll = rng() * total;
    let chosenIndex = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      roll -= weights[i];
      if (roll < 0) {
        chosenIndex = i;
        break;
      }
    }
    picks.push(pool[chosenIndex]);
    pool.splice(chosenIndex, 1);
  }

  // Endless fallback: pad the draft with overdrive cards when the regular pool
  // is empty or thin. Choose distinct overdrives so every card is a real choice.
  if (picks.length < desired) {
    const fallback = [...OVERDRIVE_LIST];
    while (picks.length < desired && fallback.length > 0) {
      const idx = Math.floor(rng() * fallback.length) % fallback.length;
      picks.push(fallback[idx]);
      fallback.splice(idx, 1);
    }
    // In the improbable case more cards are requested than fallback types.
    while (picks.length < desired) {
      picks.push(OVERDRIVE_LIST[picks.length % OVERDRIVE_LIST.length]);
    }
  }

  // Keep offers visually ordered by rarity (stable within equal rarities).
  return picks.sort((a, b) => RARITIES[a.rarity].order - RARITIES[b.rarity].order);
}

export function upgradeDescription(upgrade, stacks = 0) {
  if (!upgrade) return '';
  if (upgrade.overdrive) return upgrade.desc;
  const tagText = upgrade.maxStacks > 1 ? ` (stos ${stacks + 1}/${upgrade.maxStacks})` : '';
  return `${upgrade.desc}${tagText}`;
}
