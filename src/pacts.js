// Blood pacts: after every boss wave the draft offers a powerful augment at
// the price of a permanent run curse. Pure module.

export const CURSES = Object.freeze([
  {
    id: 'swift',
    name: 'Szybkie Cienie',
    icon: 'i-speed',
    color: '#ff5d6c',
    desc: 'Duchy są o 8% szybsze.',
    apply(stats) {
      stats.ghostSpeed = (stats.ghostSpeed || 0) + 0.08;
    },
  },
  {
    id: 'shortPower',
    name: 'Krótka Moc',
    icon: 'i-clock',
    color: '#ff8a3d',
    desc: 'Moc z kulek energii trwa o 1,2 s krócej.',
    apply(stats) {
      stats.powerBonus -= 1.2;
    },
  },
  {
    id: 'frailFrenzy',
    name: 'Kruchy Szał',
    icon: 'i-frenzy',
    color: '#ffb347',
    desc: 'Neonowy Szał trwa o 15% krócej.',
    apply(stats) {
      stats.frenzyDurationMult -= 0.15;
    },
  },
  {
    id: 'fragile',
    name: 'Szklane Życie',
    icon: 'i-heart',
    color: '#ff4f6d',
    desc: 'Maksymalne życie −1 (nadmiarowe życia przepadają).',
    apply(stats) {
      stats.maxLivesBonus -= 1;
    },
  },
  {
    id: 'noShields',
    name: 'Złamane Tarcze',
    icon: 'i-shield',
    color: '#9ff7ff',
    desc: 'Nie zaczynasz fal z tarczami (tarcze z kryształów i Szału nadal działają).',
    apply(stats) {
      stats.noStartShield = true;
    },
  },
  {
    id: 'bossArmor',
    name: 'Pancerny Boss',
    icon: 'i-crown',
    color: '#ffd45c',
    desc: 'Bossy i mini-bossy mają +1 pancerza.',
    apply(stats) {
      stats.bossArmorBonus = (stats.bossArmorBonus || 0) + 1;
    },
  },
  {
    id: 'thinTokens',
    name: 'Puste Kieszenie',
    icon: 'i-dice',
    color: '#9ff7ff',
    desc: 'Żetony z nagród i kontraktów są o połowę mniejsze (zaokrąglane w górę).',
    apply(stats) {
      stats.tokensMult -= 0.5;
    },
  },
  {
    id: 'dullAbilities',
    name: 'Tępe Krawędzie',
    icon: 'i-battery',
    color: '#ffb347',
    desc: 'Zdolności ładują się o 25% wolniej.',
    apply(stats) {
      stats.abilityRateMult -= 0.25;
    },
  },
  {
    id: 'brittleCrystals',
    name: 'Kruche Kryształy',
    icon: 'i-gem',
    color: '#ff7be8',
    desc: 'Kryształy zostają na planszy o 1,5 s krócej.',
    apply(stats) {
      stats.fruitDurationBonus -= 1.5;
    },
  },
]);

// Worse-tier curses ("klątwy o jeden poziom gorsze") used by Umowa z Automatem.
// Kept in a separate list so the base pact pool, its order and its RNG stay intact.
export const ELITE_CURSES = Object.freeze([
  {
    id: 'voraciousShadows',
    name: 'Żarłoczne Cienie',
    icon: 'i-ghost',
    color: '#ff3d6e',
    elite: true,
    desc: 'Duchy są o 15% szybsze.',
    apply(stats) {
      stats.ghostSpeed = (stats.ghostSpeed || 0) + 0.15;
    },
  },
  {
    id: 'shatteredPower',
    name: 'Zgaszona Moc',
    icon: 'i-battery',
    color: '#ff6a3d',
    elite: true,
    desc: 'Moc z kulek energii trwa o 2,0 s krócej.',
    apply(stats) {
      stats.powerBonus -= 2.0;
    },
  },
  {
    id: 'hollowFrenzy',
    name: 'Pusty Szał',
    icon: 'i-frenzy',
    color: '#ff8a3d',
    elite: true,
    desc: 'Neonowy Szał trwa o 25% krócej.',
    apply(stats) {
      stats.frenzyDurationMult -= 0.25;
    },
  },
]);

export const CURSE_BY_ID = Object.freeze(
  Object.fromEntries([...CURSES, ...ELITE_CURSES].map((c) => [c.id, c])),
);

export function getCurse(id) {
  return CURSE_BY_ID[id] || null;
}

/** Stat appliers for a list of owned curse ids (unknown ids are skipped). */
export function curseAppliers(curseIds = []) {
  const list = [];
  for (const id of curseIds || []) {
    const curse = CURSE_BY_ID[id];
    if (curse) list.push(curse.apply);
  }
  return list;
}

/** Deterministic curse pick that avoids duplicates already owned. */
export function pickCurse(owned = [], salt = 0) {
  const taken = new Set(owned || []);
  const pool = CURSES.filter((c) => !taken.has(c.id));
  if (pool.length === 0) return null;
  const idx = Math.abs(Math.floor(Number(salt) || 0)) % pool.length;
  return pool[idx];
}

/** Deterministic worse-tier curse pick (Umowa z Automatem); null if all owned. */
export function pickWorseCurse(owned = [], salt = 0) {
  const taken = new Set(owned || []);
  const pool = ELITE_CURSES.filter((c) => !taken.has(c.id));
  if (pool.length === 0) return null;
  const idx = Math.abs(Math.floor(Number(salt) || 0)) % pool.length;
  return pool[idx];
}

/** How many pacts can be offered for a completed wave. */
export function isPactWave(level) {
  return Math.max(1, Math.floor(level)) % 4 === 0;
}
