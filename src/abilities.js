// Active abilities: 14 draftable powers for 2 equippable slots (Q/Shift & E/2).
// Pure definitions + scaling helpers shared by engine, upgrades, HUD and tests.

export const MAX_ABILITY_SLOTS = 2;
export const MAX_ABILITY_LEVEL = 3;

export const ABILITY_MAX_CHARGE = 100;
export const ABILITY_START_CHARGE = 45;

export const ABILITY_IDS = Object.freeze([
  'dash',
  'blink',
  'recall',
  'sprint',
  'bomb',
  'freeze',
  'decoy',
  'aegis',
  'fury',
  'beam',
  'gravity',
  'vacuum',
  'midas',
  'surge',
]);

export const ABILITY_DEFS = Object.freeze({
  dash: {
    id: 'dash',
    name: 'Dash',
    nameEn: 'Dash',
    short: 'ZRYW',
    shortEn: 'DASH',
    icon: 'i-rocket',
    color: '#3ff2ff',
    keyLabel: 'Q',
    category: 'mobility',
    desc: 'Krótki zryw z nietykalnością. Przebija się przez korytarze.',
    descEn: 'Short invulnerable burst that zips through corridors.',
    chargePerSec: 5.5,
    chargeRate: 5.5,
    duration: 0.38,
    invuln: 0.45,
    speedMult: 1.6,
  },
  blink: {
    id: 'blink',
    name: 'Przeskok',
    nameEn: 'Blink',
    short: 'SKOK',
    shortEn: 'BLINK',
    icon: 'i-bolt',
    color: '#7fe9ff',
    keyLabel: 'Q',
    category: 'mobility',
    desc: 'Skok przez ścianę do najbliższego korytarza przed Tobą (lub 3 kratki w przód) z krótką nietykalnością.',
    descEn: 'Phase across one wall tile ahead (or 3 tiles forward) with brief invulnerability.',
    chargePerSec: 5.0,
    chargeRate: 5.0,
    distance: 3,
    invuln: 0.35,
  },
  recall: {
    id: 'recall',
    name: 'Cofnięcie',
    nameEn: 'Recall',
    short: 'COFNIJ',
    shortEn: 'RECALL',
    icon: 'i-loop',
    color: '#c79bff',
    keyLabel: 'Q',
    category: 'mobility',
    desc: 'Cofa Pac-Mana o ~2,5 s w historii ruchu, daje 0,8 s nietykalności i odpycha bliskie duchy.',
    descEn: 'Rewinds ~2.5s back along your path with 0.8s invulnerability and knockback.',
    chargePerSec: 4.2,
    chargeRate: 4.2,
    invuln: 0.8,
    radius: 2.2,
  },
  sprint: {
    id: 'sprint',
    name: 'Sprint',
    nameEn: 'Sprint',
    short: 'SPRINT',
    shortEn: 'SPRINT',
    icon: 'i-speed',
    color: '#a8ff4f',
    keyLabel: 'Q',
    category: 'mobility',
    desc: 'Przez 3 s zwiększa prędkość o +35% i włącza magnes na kropki (1,5 kratki).',
    descEn: 'Grants +35% speed and a 1.5-tile dot magnet for 3s.',
    chargePerSec: 4.8,
    chargeRate: 4.8,
    duration: 3.0,
    speedBoost: 0.35,
    magnetRadius: 1.5,
  },
  bomb: {
    id: 'bomb',
    name: 'Bomba',
    nameEn: 'Bomb',
    short: 'BOMBA',
    shortEn: 'BOMB',
    icon: 'i-burst',
    color: '#ff8a3d',
    keyLabel: 'E',
    category: 'offense',
    desc: 'Fala energii odsyła zwykłe duchy do domu i uszkadza pancerz bossów.',
    descEn: 'Shockwave sends normal ghosts home and strips boss armor.',
    chargePerSec: 3.4,
    chargeRate: 3.4,
    radius: 4.2,
    armorDamage: 1,
  },
  freeze: {
    id: 'freeze',
    name: 'Zamrożenie',
    nameEn: 'Freeze',
    short: 'MRÓZ',
    shortEn: 'FREEZE',
    icon: 'i-snow',
    color: '#9ff7ff',
    keyLabel: 'E',
    category: 'control',
    desc: 'Spowalnia wszystkie duchy na kilka sekund i wydłuża aktywną Moc o +1 s.',
    descEn: 'Slows all ghosts for several seconds and extends active Power by +1s.',
    chargePerSec: 4.0,
    chargeRate: 4.0,
    duration: 4.2,
    slow: 0.42,
    powerExtend: 1.0,
  },
  decoy: {
    id: 'decoy',
    name: 'Wabik',
    nameEn: 'Decoy',
    short: 'WABIK',
    shortEn: 'DECOY',
    icon: 'i-ghost',
    color: '#8dffdc',
    keyLabel: 'E',
    category: 'control',
    desc: 'Stawia hologram na 4 s, który przyciąga zwykłe duchy i odsyła je do domu po dotyku.',
    descEn: 'Places a 4s hologram that lures nearby ghosts and sends them home on contact.',
    chargePerSec: 3.8,
    chargeRate: 3.8,
    duration: 4.0,
    radius: 1.4,
  },
  aegis: {
    id: 'aegis',
    name: 'Egida',
    nameEn: 'Aegis',
    short: 'EGIDA',
    shortEn: 'AEGIS',
    icon: 'i-shield',
    color: '#ffd45c',
    keyLabel: 'E',
    category: 'defense',
    desc: '2,5 s tarczy odbijającej: dotyk groźnego ducha odsyła go do domu i daje +15 Pulsu.',
    descEn: '2.5s reflective guard: lethal ghost contact bounces it home and grants +15 Frenzy.',
    chargePerSec: 3.6,
    chargeRate: 3.6,
    duration: 2.5,
    frenzyGain: 15,
  },
  fury: {
    id: 'fury',
    name: 'Furia',
    nameEn: 'Fury',
    short: 'FURIA',
    shortEn: 'FURY',
    icon: 'i-sword',
    color: '#ff4f6d',
    keyLabel: 'E',
    category: 'offense',
    desc: 'Włącza 3 s mini-Mocy: duchy stają się jadalne bez kulki energii.',
    descEn: 'Triggers 3s of mini-Power, turning ghosts edible without a power pellet.',
    chargePerSec: 3.2,
    chargeRate: 3.2,
    duration: 3.0,
  },
  beam: {
    id: 'beam',
    name: 'Promień',
    nameEn: 'Beam',
    short: 'LASER',
    shortEn: 'BEAM',
    icon: 'i-flame',
    color: '#ff4fd8',
    keyLabel: 'E',
    category: 'offense',
    desc: 'Wiązka wzdłuż korytarza do ściany: zjada wszystkie kropki, ogłusza duchy i zdejmuje 1 pancerz bossa.',
    descEn: 'Corridor laser to the wall: eats all dots, stuns ghosts, and strips 1 boss armor.',
    chargePerSec: 3.7,
    chargeRate: 3.7,
    armorDamage: 1,
    duration: 0.45,
  },
  gravity: {
    id: 'gravity',
    name: 'Grawitacja',
    nameEn: 'Gravity',
    short: 'WIR',
    shortEn: 'GRAV',
    icon: 'i-orbit',
    color: '#b58cff',
    keyLabel: 'E',
    category: 'control',
    desc: 'Tworzy strefę grawitacji (4 s, promień 3,2): spowalnia duchy o 65% i przyciąga kropki oraz kryształy.',
    descEn: 'Creates a 4s gravity well (radius 3.2) that slows ghosts 65% and pulls dots & crystals.',
    chargePerSec: 3.5,
    chargeRate: 3.5,
    duration: 4.0,
    radius: 3.2,
    slow: 0.65,
  },
  vacuum: {
    id: 'vacuum',
    name: 'Odkurzacz',
    nameEn: 'Vacuum',
    short: 'SSANIE',
    shortEn: 'VAC',
    icon: 'i-magnet',
    color: '#5ce1e6',
    keyLabel: 'Q',
    category: 'economy',
    desc: 'Natychmiast pochłania wszystkie kropki i aktywne kryształy w promieniu 4,5 kratki.',
    descEn: 'Instantly collects every dot and active crystal within 4.5 tiles.',
    chargePerSec: 3.9,
    chargeRate: 3.9,
    radius: 4.5,
  },
  midas: {
    id: 'midas',
    name: 'Midas',
    nameEn: 'Midas',
    short: 'ZŁOTO',
    shortEn: 'MIDAS',
    icon: 'i-diamond',
    color: '#ffd45c',
    keyLabel: 'E',
    category: 'economy',
    desc: 'Zamienia do 12 pobliskich kropek w Złote i przywołuje kryształ, jeśli żaden nie jest aktywny.',
    descEn: 'Turns up to 12 nearby dots golden and spawns a bonus crystal if none is active.',
    chargePerSec: 3.3,
    chargeRate: 3.3,
    count: 12,
  },
  surge: {
    id: 'surge',
    name: 'Przepięcie',
    nameEn: 'Surge',
    short: 'ŁADUJ',
    shortEn: 'SURGE',
    icon: 'i-battery',
    color: '#ffe14a',
    keyLabel: 'Q',
    category: 'economy',
    desc: 'Daje +45 Pulsu Szału i ładuje drugi slot mocy o +40%.',
    descEn: 'Adds +45 Frenzy charge and charges your other equipped power slot by +40%.',
    chargePerSec: 3.6,
    chargeRate: 3.6,
    frenzyGain: 45,
    otherCharge: 40,
  },
});

export function abilityCardId(id) {
  return `power_${id}`;
}

export function isPowerCard(card) {
  return !!(card && card.kind === 'power');
}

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

/**
 * Scaled parameters for any of the 14 active powers at level 1..3.
 * Power/radius/duration scale +25% and charge rate scales +15% per level above 1.
 */
export function getAbilityParams(id, stats = {}, level = 1) {
  const def = ABILITY_DEFS[id];
  if (!def) return null;
  const lv = Math.max(1, Math.min(MAX_ABILITY_LEVEL, Math.floor(Number(level) || 1)));
  const lvScale = 1 + (lv - 1) * 0.25;
  const chargeLvScale = 1 + (lv - 1) * 0.15;
  const statPower = Math.max(0.5, Number(stats.abilityPower) || 1);
  const statRate = Math.max(
    0.25,
    (Number(stats.abilityRateMult) || 1) * (Number(stats.abilityChargeMult) || 1),
  );
  const baseRate = def.chargePerSec || def.chargeRate || 4.0;
  const chargePerSec = baseRate * chargeLvScale * statRate;
  const mult = lvScale * Math.sqrt(statPower);

  const out = {
    id,
    level: lv,
    chargePerSec,
    duration: (def.duration || 0) * lvScale,
    radius: (def.radius || 0) * mult,
    invuln: (def.invuln || 0) * (1 + (lv - 1) * 0.15),
    speedMult: (def.speedMult || 1) + (lv - 1) * 0.12,
    armorDamage: Math.max(0, (def.armorDamage || 0) + (lv >= 3 ? 1 : 0)),
    frenzyGain: Math.round((def.frenzyGain || 0) * lvScale * Math.sqrt(statPower)),
    otherCharge: Math.round((def.otherCharge || 0) * lvScale),
    count: Math.round((def.count || 0) * lvScale),
    slow: def.slow || 0.42,
    powerExtend: (def.powerExtend || 0) * lvScale,
    speedBoost: (def.speedBoost || 0) * lvScale,
    magnetRadius: (def.magnetRadius || 0) * lvScale,
    distance: (def.distance || 3) + (lv - 1),
  };

  if (id === 'dash') {
    out.duration = (def.duration + (stats.dashDurationBonus || 0)) * (1 + (lv - 1) * 0.2);
    out.invuln = (def.invuln + (stats.dashDurationBonus || 0) * 0.5) * (1 + (lv - 1) * 0.15);
    out.speedMult = def.speedMult + (stats.dashSpeedBonus || 0) + (lv - 1) * 0.15;
  } else if (id === 'bomb') {
    out.radius = (def.radius + (stats.bombRadiusBonus || 0)) * mult;
    out.armorDamage = 1 + Math.floor(stats.bombArmorBonus || 0) + (lv >= 3 ? 1 : 0);
  } else if (id === 'freeze') {
    out.duration = (def.duration + (stats.freezeDurationBonus || 0)) * lvScale;
    out.slow = Math.max(0.18, Math.min(0.75, def.slow / Math.sqrt(statPower * lvScale)));
  } else if (id === 'beam') {
    out.armorDamage = 1 + Math.floor(stats.bombArmorBonus || 0) + (lv >= 3 ? 1 : 0);
  }

  return out;
}

/** Backwards-compatible wrapper used by existing v1.1 tests. */
export function abilityValues(id, stats = {}, level = 1) {
  const p = getAbilityParams(id, stats, level);
  if (!p) return null;
  if (id === 'dash') {
    return { duration: p.duration, invuln: p.invuln, speedMult: p.speedMult };
  }
  if (id === 'bomb') {
    return { radius: p.radius, armorDamage: p.armorDamage };
  }
  if (id === 'freeze') {
    return { duration: p.duration, slow: p.slow };
  }
  return p;
}

export function chargeLabel(charge) {
  return `${Math.max(0, Math.min(100, Math.floor(charge || 0)))}%`;
}
