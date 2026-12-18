// Active abilities: Dash (Q), Bomb (E), Freeze (R). Pure definitions + tiny
// helpers shared by the engine (state/effects), HUD and tests.

export const ABILITY_IDS = Object.freeze(['dash', 'bomb', 'freeze']);

export const ABILITY_DEFS = Object.freeze({
  dash: {
    id: 'dash',
    name: 'Dash',
    icon: 'i-speed',
    color: '#3ff2ff',
    keyLabel: 'Q',
    desc: 'Krótki zryw z nietykalnością. Przebija się przez korytarze.',
    chargeRate: 5.5,
    duration: 0.38,
    invuln: 0.45,
  },
  bomb: {
    id: 'bomb',
    name: 'Bomba',
    icon: 'i-burst',
    color: '#ff8a3d',
    keyLabel: 'E',
    desc: 'Fala energii odsyła zwykłe duchy do domu i uszkadza pancerz bossów.',
    chargeRate: 3.4,
    radius: 4.2,
  },
  freeze: {
    id: 'freeze',
    name: 'Zamrożenie',
    icon: 'i-snow',
    color: '#9ff7ff',
    keyLabel: 'R',
    desc: 'Spowalnia wszystkie duchy na kilka sekund.',
    chargeRate: 4.0,
    duration: 4.2,
    slow: 0.42,
  },
});

export const ABILITY_MAX_CHARGE = 100;
export const ABILITY_START_CHARGE = 45;

export function blankAbilityState() {
  return {
    dash: ABILITY_START_CHARGE,
    bomb: ABILITY_START_CHARGE,
    freeze: ABILITY_START_CHARGE,
  };
}

export function isAbilityId(id) {
  return ABILITY_IDS.includes(id);
}

export function abilityDef(id) {
  return ABILITY_DEFS[id] || null;
}

/** Effective values after augment/character/crystal bonuses. */
export function abilityValues(id, stats = {}) {
  const def = ABILITY_DEFS[id];
  if (!def) return null;
  const power = Math.max(0.5, Number(stats.abilityPower) || 1);
  if (id === 'dash') {
    return {
      duration: def.duration + (stats.dashDurationBonus || 0),
      invuln: def.invuln + (stats.dashDurationBonus || 0) * 0.5,
      speedMult: 1.6 + (stats.dashSpeedBonus || 0),
    };
  }
  if (id === 'bomb') {
    return {
      radius: (def.radius + (stats.bombRadiusBonus || 0)) * Math.sqrt(power),
      armorDamage: 1 + Math.floor(stats.bombArmorBonus || 0),
    };
  }
  return {
    duration: def.duration + (stats.freezeDurationBonus || 0),
    slow: Math.max(0.18, Math.min(0.75, def.slow / Math.sqrt(power))),
  };
}

export function chargeLabel(charge) {
  return `${Math.max(0, Math.min(100, Math.floor(charge || 0)))}%`;
}
