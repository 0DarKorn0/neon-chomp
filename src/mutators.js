// Wave mutators ("Zakłócenia") — one deterministic twist per wave starting from
// wave 2. Every mutator pairs a boon with a price so each wave asks for a small
// adaptation instead of a flat difficulty bump.
//
// v1.1 doubles the catalogue from 8 to 16. The first eight keep their order so
// waves 2-9 behave exactly like v1.0. New twists never invert player controls:
// "Lustrzany Labirynt" only mirrors the visual board, and everything else is a
// fair board/rule modifier.

export const MUTATORS = Object.freeze([
  {
    id: 'frenzyStorm',
    name: 'Burza Szału',
    icon: 'i-frenzy',
    color: '#ffe14a',
    desc: 'Puls ładuje się +30% szybciej, ale Szał trwa 15% krócej.',
    mods: { frenzyRate: 0.3, frenzyDurationMult: -0.15 },
  },
  {
    id: 'glassDots',
    name: 'Szklane Kropki',
    icon: 'i-diamond',
    color: '#9ff7ff',
    desc: 'Kropki dają +25% punktów, ale duchy są o 8% szybsze.',
    mods: { dotScore: 0.25, ghostSpeed: 0.08 },
  },
  {
    id: 'crystalBloom',
    name: 'Kryształowy Rozkwit',
    icon: 'i-gem',
    color: '#ff7be8',
    desc: 'Kryształy pojawiają się wcześniej i trwają +3 s, ale duchy są o 6% szybsze.',
    mods: { crystalThreshold: 0.8, crystalDuration: 3, ghostSpeed: 0.06 },
  },
  {
    id: 'hunt',
    name: 'Polowanie',
    icon: 'i-ghost',
    color: '#ff5d8f',
    desc: 'Duchy warte +35% punktów, ale Moc z kulek energii trwa o 1,0 s krócej.',
    mods: { ghostValue: 0.35, powerBonus: -1.0 },
  },
  {
    id: 'swarm',
    name: 'Rój',
    icon: 'i-loop',
    color: '#a8ff4f',
    desc: 'Duchy są o 5% szybsze, ale każdy zjedzony duch ładuje +8 Pulsu Szału.',
    mods: { ghostSpeed: 0.05, ghostFrenzy: 8 },
  },
  {
    id: 'doubleTrouble',
    name: 'Podwójne Ryzyko',
    icon: 'i-shield',
    color: '#4fe9ff',
    desc: 'Zaczynasz falę z +1 tarczą, ale duchy są o 10% szybsze.',
    mods: { startShield: 1, ghostSpeed: 0.1 },
  },
  {
    id: 'goldenHour',
    name: 'Złota Godzina',
    icon: 'i-spark',
    color: '#ffd45c',
    desc: 'Złote Kropki są o 10% częstsze, ale kryształy znikają o 2 s szybciej.',
    mods: { goldenChance: 0.1, crystalDuration: -2 },
  },
  {
    id: 'darkTunnel',
    name: 'Ciemny Tunel',
    icon: 'i-eye',
    color: '#b58cff',
    desc: 'W tunelach jesteś szybszy o 20%, ale kropki ładują Puls o 15% słabiej.',
    mods: { tunnelSpeed: 0.2, dotFrenzy: -0.15 },
  },
  // --- v1.1 twists (waves 10-17, then the 16-wave rotation repeats) ---------
  {
    id: 'mirror',
    name: 'Lustrzany Labirynt',
    icon: 'i-loop',
    color: '#7fe9ff',
    special: true,
    desc: 'Plansza odbija się w lustrze (sterowanie bez zmian!), a duchy są o 4% wolniejsze.',
    mods: { mirrorBoard: 1, ghostSpeed: -0.04 },
  },
  {
    id: 'fog',
    name: 'Gęsta Mgła',
    icon: 'i-eye',
    color: '#a8b4d8',
    special: true,
    desc: 'Widzisz tylko okolicę Pac-Mana, ale kropki dają +20% punktów.',
    mods: { fogRadius: 5.2, dotScore: 0.2 },
  },
  {
    id: 'slippery',
    name: 'Śliskie Korytarze',
    icon: 'i-snow',
    color: '#9ff7ff',
    special: true,
    desc: 'Na skręcie ślizgasz się o jeszcze jedną kratkę, ale duchy są o 5% wolniejsze.',
    mods: { iceSlide: 1, ghostSpeed: -0.05 },
  },
  {
    id: 'rushHour',
    name: 'Godziny Szczytu',
    icon: 'i-bolt',
    color: '#ffb347',
    desc: 'Zdolności ładują się +35% szybciej, ale duchy są o 6% szybsze.',
    mods: { abilityRate: 0.35, ghostSpeed: 0.06 },
  },
  {
    id: 'thinAir',
    name: 'Rozrzedzone Powietrze',
    icon: 'i-clock',
    color: '#d0c4ff',
    desc: 'Moc z kulek energii trwa o 0,8 s krócej, ale żetony z kontraktów i bossów +25%.',
    mods: { powerBonus: -0.8, tokenGain: 0.25 },
  },
  {
    id: 'brittleLuck',
    name: 'Kruchy Luz',
    icon: 'i-sword',
    color: '#ff8a3d',
    desc: 'Twoje ukąszenia zdejmują bossom +1 pancerza, ale duchy są o 5% szybsze.',
    mods: { bossDamageBonus: 1, ghostSpeed: 0.05 },
  },
  {
    id: 'bloodMoon',
    name: 'Krwawy Księżyc',
    icon: 'i-crit',
    color: '#ff4f6d',
    desc: 'Duchy dają +30% punktów, ale są o 5% szybsze.',
    mods: { ghostValue: 0.3, ghostSpeed: 0.05 },
  },
  {
    id: 'gildedHunt',
    name: 'Złoty Pościg',
    icon: 'i-gem',
    color: '#ffd45c',
    desc: 'Żetony zdobywane w fali +50%, ale duchy są o 8% szybsze.',
    mods: { tokenGain: 0.5, ghostSpeed: 0.08 },
  },
]);

export const MUTATOR_ROTATION = Object.freeze([
  'frenzyStorm',
  'glassDots',
  'crystalBloom',
  'hunt',
  'swarm',
  'doubleTrouble',
  'goldenHour',
  'darkTunnel',
  'mirror',
  'fog',
  'slippery',
  'rushHour',
  'thinAir',
  'brittleLuck',
  'bloodMoon',
  'gildedHunt',
]);

const BY_ID = Object.freeze(Object.fromEntries(MUTATORS.map((m) => [m.id, m])));

/** Mutator for a wave. Wave 1 is always calm (null). */
export function getMutator(level) {
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  if (lv < 2) return null;
  const id = MUTATOR_ROTATION[(lv - 2) % MUTATOR_ROTATION.length];
  return BY_ID[id] || null;
}

export function getMutatorById(id) {
  return BY_ID[id] || null;
}

export function isSpecialMutator(mutator) {
  return !!(mutator && mutator.special);
}
