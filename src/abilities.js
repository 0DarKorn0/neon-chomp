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
    desc: 'Fazowy zryw: 2 ładunki, taranuje duchy (ogłuszenie 1,5 s). Ładuje się po 11 kropkach.',
    descEn: 'Phase dash: 2 charges, rams ghosts (1.5s stun). Recharges every 11 dots.',
    chargePerSec: 6.2,
    chargeRate: 6.2,
    duration: 0.24,
    invuln: 0.38,
    speedMult: 2.5,
    charges: 2,
    rechargeDots: 11,
    ramStun: 1.5,
    ramPoints: 150,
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
    chargePerSec: 6.0,
    chargeRate: 6.0,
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
    chargePerSec: 5.2,
    chargeRate: 5.2,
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
    chargePerSec: 5.6,
    chargeRate: 5.6,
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
    chargePerSec: 4.0,
    chargeRate: 4.0,
    radius: 4.0,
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
    chargePerSec: 4.4,
    chargeRate: 4.4,
    duration: 3.8,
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
    chargePerSec: 5.0,
    chargeRate: 5.0,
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
    desc: '2,4 s tarczy odbijającej: dotyk groźnego ducha odsyła go do domu i daje +15 Pulsu.',
    descEn: '2.4s reflective guard: lethal ghost contact bounces it home and grants +15 Frenzy.',
    chargePerSec: 4.1,
    chargeRate: 4.1,
    duration: 2.4,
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
    desc: 'Włącza 2,8 s mini-Mocy: duchy stają się jadalne bez kulki energii.',
    descEn: 'Triggers 2.8s of mini-Power, turning ghosts edible without a power pellet.',
    chargePerSec: 3.8,
    chargeRate: 3.8,
    duration: 2.8,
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
    chargePerSec: 5.0,
    chargeRate: 5.0,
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
    desc: 'Tworzy strefę grawitacji (4 s, promień 3,0): spowalnia duchy o 65% i przyciąga kropki oraz kryształy.',
    descEn: 'Creates a 4s gravity well (radius 3.0) that slows ghosts 65% and pulls dots & crystals.',
    chargePerSec: 4.2,
    chargeRate: 4.2,
    duration: 4.0,
    radius: 3.0,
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
    desc: 'Natychmiast pochłania wszystkie kropki i aktywne kryształy w promieniu 3,6 kratki.',
    descEn: 'Instantly collects every dot and active crystal within 3.6 tiles.',
    chargePerSec: 4.1,
    chargeRate: 4.1,
    radius: 3.6,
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
    desc: 'Zamienia do 10 pobliskich kropek w Złote i przywołuje kryształ (maks. 1 bonusowy na falę).',
    descEn: 'Turns up to 10 nearby dots golden and spawns a crystal (max 1 bonus per wave).',
    chargePerSec: 3.9,
    chargeRate: 3.9,
    count: 10,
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
    desc: 'Daje +35 Pulsu Szału i ładuje drugi slot mocy o +32%.',
    descEn: 'Adds +35 Frenzy charge and charges your other equipped power slot by +32%.',
    chargePerSec: 4.0,
    chargeRate: 4.0,
    frenzyGain: 35,
    otherCharge: 32,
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
    const rate = Math.max(
      0.25,
      (Number(stats.abilityRateMult) || 1) * (Number(stats.abilityChargeMult) || 1),
    );
    out.maxCharges = def.charges || 2;
    out.rechargeDots = Math.max(4, Math.round((def.rechargeDots || 11) / rate));
    out.ramStun = def.ramStun || 1.5;
    out.ramPoints = def.ramPoints || 150;
  } else if (id === 'bomb') {
    out.radius = (def.radius + (stats.bombRadiusBonus || 0)) * (1 + (lv - 1) * 0.2) * Math.sqrt(statPower);
    out.armorDamage = 1 + Math.floor(stats.bombArmorBonus || 0) + (lv >= 3 ? 1 : 0);
  } else if (id === 'freeze') {
    out.duration = (def.duration + (stats.freezeDurationBonus || 0)) * (1 + (lv - 1) * 0.21);
    out.slow = Math.max(0.18, Math.min(0.75, def.slow / Math.sqrt(statPower * lvScale)));
  } else if (id === 'beam') {
    out.armorDamage = 1 + Math.floor(stats.bombArmorBonus || 0) + (lv >= 3 ? 1 : 0);
  } else if (id === 'vacuum') {
    out.radius = (def.radius + (lv - 1) * 0.7) * Math.sqrt(statPower);
  } else if (id === 'gravity') {
    out.radius = (def.radius + (lv - 1) * 0.6) * Math.sqrt(statPower);
  } else if (id === 'fury') {
    out.duration = def.duration + (lv - 1) * 0.6;
  } else if (id === 'aegis') {
    out.duration = def.duration + (lv - 1) * 0.6;
  } else if (id === 'midas') {
    out.count = def.count + (lv - 1) * 3;
  } else if (id === 'surge') {
    out.frenzyGain = Math.min(58, Math.round((def.frenzyGain + (lv - 1) * 8.5) * Math.sqrt(statPower)));
    out.otherCharge = Math.min(50, def.otherCharge + (lv - 1) * 8);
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

// ---------------------------------------------------------------------------
// 10 Dual-Power Combos (when both powers in a pair are equipped together)
// ---------------------------------------------------------------------------
export const POWER_COMBOS = Object.freeze([
  {
    id: 'baitTrap',
    pair: Object.freeze(['decoy', 'bomb']),
    name: 'Pułapka Wybuchowa',
    nameEn: 'Explosive Trap',
    desc: 'Bomba detonuje też przy aktywnym Wabiku, odsyłając pobliskie duchy.',
    descEn: 'Bomb also detonates at your active Decoy, banishing nearby ghosts.',
  },
  {
    id: 'prismVortex',
    pair: Object.freeze(['gravity', 'beam']),
    name: 'Pryzmatyczny Wir',
    nameEn: 'Prism Vortex',
    desc: 'Promień aktywuje Grawitację: wciąga dodatkowe kropki z okolic końcówki.',
    descEn: 'Beam triggers Gravity pull, collecting extra dots near the beam end.',
  },
  {
    id: 'shadowStrike',
    pair: Object.freeze(['blink', 'fury']),
    name: 'Cieniowy Atak',
    nameEn: 'Shadow Strike',
    desc: 'Przeskok daje 1,5 s mini-Mocy; duchy przy miejscu lądowania są jadalne.',
    descEn: 'Blink grants 1.5s mini-Power, making nearby ghosts edible.',
  },
  {
    id: 'rammingGuard',
    pair: Object.freeze(['dash', 'aegis']),
    name: 'Taran Egidy',
    nameEn: 'Aegis Ram',
    desc: 'Dash automatycznie włącza 1,2 s Egidy, odbijając groźne duchy.',
    descEn: 'Dash automatically triggers 1.2s of Aegis reflective guard.',
  },
  {
    id: 'shatterBlast',
    pair: Object.freeze(['freeze', 'bomb']),
    name: 'Lodowy Roztrzask',
    nameEn: 'Shatter Blast',
    desc: 'Bomba podczas Zamrożenia zdejmuje bossom +1 pancerza i daje +150 pkt.',
    descEn: 'Bomb during Freeze strips +1 extra boss armor and awards +150 pts.',
  },
  {
    id: 'gildedVacuum',
    pair: Object.freeze(['vacuum', 'midas']),
    name: 'Złote Ssanie',
    nameEn: 'Gilded Vacuum',
    desc: 'Odkurzacz ozłaca co trzecią pochłoniętą kropkę (+20 pkt za każdą).',
    descEn: 'Vacuum gilds every third dot it eats (+20 bonus pts each).',
  },
  {
    id: 'mirageRecall',
    pair: Object.freeze(['recall', 'decoy']),
    name: 'Miraż',
    nameEn: 'Mirage',
    desc: 'Cofnięcie zostawia darmowy 2,5 s Wabik w miejscu, z którego uciekasz.',
    descEn: 'Recall leaves a free 2.5s Decoy behind at your previous spot.',
  },
  {
    id: 'cycloneSprint',
    pair: Object.freeze(['sprint', 'vacuum']),
    name: 'Cyklon',
    nameEn: 'Cyclone',
    desc: 'Odkurzacz daje też 1,5 s Sprintu (+30% prędkości).',
    descEn: 'Vacuum also grants 1.5s of Sprint (+30% speed).',
  },
  {
    id: 'overdriveFury',
    pair: Object.freeze(['surge', 'fury']),
    name: 'Furia Przepięcia',
    nameEn: 'Overdrive Fury',
    desc: 'Furia ładuje +15 Pulsu, a Przepięcie daje 1,2 s mini-Mocy.',
    descEn: 'Fury grants +15 Frenzy and Surge grants 1.2s of mini-Power.',
  },
  {
    id: 'photonDash',
    pair: Object.freeze(['dash', 'beam']),
    name: 'Fotonowy Zryw',
    nameEn: 'Photon Dash',
    desc: 'Dash wystrzeliwuje krótki impuls energii: +60 pkt i +8 Pulsu.',
    descEn: 'Dash unleashes a photon pulse for +60 pts and +8 Frenzy.',
  },
]);

/** Return the active dual-power combo for the currently equipped slots, or null. */
export function findPowerCombo(equippedAbilities = []) {
  if (!Array.isArray(equippedAbilities) || equippedAbilities.length < 2) return null;
  const ids = new Set(
    equippedAbilities.map((s) => (typeof s === 'string' ? s : s && s.id)).filter(Boolean),
  );
  if (ids.size < 2) return null;
  for (const combo of POWER_COMBOS) {
    if (ids.has(combo.pair[0]) && ids.has(combo.pair[1])) return combo;
  }
  return null;
}

/** Return the dual-power combo that would activate by equipping `powerId`, or null. */
export function getPowerComboPreview(powerId, equippedAbilities = []) {
  if (!powerId || !Array.isArray(equippedAbilities) || equippedAbilities.length === 0) return null;
  const equippedIds = new Set(
    equippedAbilities.map((s) => (typeof s === 'string' ? s : s && s.id)).filter(Boolean),
  );
  if (equippedIds.has(powerId)) return null;
  for (const combo of POWER_COMBOS) {
    const [a, b] = combo.pair;
    if ((a === powerId && equippedIds.has(b)) || (b === powerId && equippedIds.has(a))) {
      return combo;
    }
  }
  return null;
}
