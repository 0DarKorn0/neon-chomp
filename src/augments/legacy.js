// The original 14 augments. Kept intact so veteran builds still feel familiar.
export const LEGACY_AUGMENTS = [
  {
    id: 'turbo',
    name: 'Turbo Piętki',
    icon: 'i-speed',
    rarity: 'common',
    color: '#ff6fdc',
    maxStacks: 6,
    tags: ['speed'],
    desc: '+7% prędkości Pac-Mana.',
    flavor: 'Nogi same wiedzą, gdzie skręcić.',
    apply(stats) {
      stats.speedMult += 0.07;
    },
  },
  {
    id: 'bigMouth',
    name: 'Słodka Furia',
    icon: 'i-clock',
    rarity: 'common',
    color: '#ffb347',
    maxStacks: 5,
    tags: ['power', 'frenzy'],
    desc: 'Kulki energii działają o 1,5 s dłużej.',
    flavor: 'Cukier zostaje we krwi na dłużej.',
    apply(stats) {
      stats.powerBonus += 1.5;
    },
  },
  {
    id: 'frenzyCore',
    name: 'Rdzeń Szału',
    icon: 'i-frenzy',
    rarity: 'common',
    color: '#ffe14a',
    maxStacks: 5,
    tags: ['frenzy'],
    desc: 'Neonowy Szał trwa o 1,2 s dłużej.',
    flavor: 'Więcej mocy. Mniej hamulców.',
    apply(stats) {
      stats.frenzyDuration += 1.2;
    },
  },
  {
    id: 'overclock',
    name: 'Overclock',
    icon: 'i-overclock',
    rarity: 'common',
    color: '#a8ff4f',
    maxStacks: 5,
    tags: ['frenzy'],
    desc: 'Puls Szału ładuje się o 25% szybciej.',
    flavor: 'Chłodzenie? Nie znamy tego słowa.',
    apply(stats) {
      stats.frenzyRateMult += 0.25;
    },
  },
  {
    id: 'fruit',
    name: 'Kryształowy Apetyt',
    icon: 'i-gem',
    rarity: 'common',
    color: '#ff7be8',
    maxStacks: 5,
    tags: ['crystal'],
    desc: 'Kryształy dają +50% punktów i zostają o 4 s dłużej.',
    flavor: 'Błyszczy. Pachnie punktami.',
    apply(stats) {
      stats.fruitValueMult += 0.5;
      stats.fruitDurationBonus += 4;
    },
  },
  {
    id: 'magnet',
    name: 'Magnes Kwantowy',
    icon: 'i-magnet',
    rarity: 'rare',
    color: '#5ce1e6',
    maxStacks: 3,
    tags: ['magnet'],
    desc: 'Przyciąga kropki z odległości 1,6 kratki (+0,4 za stack).',
    flavor: 'Kropki przychodzą same. Kultura wymaga.',
    apply(stats) {
      stats.magnetRadius = stats.magnetRadius === 0 ? 1.6 : stats.magnetRadius + 0.4;
    },
  },
  {
    id: 'chain',
    name: 'Łańcuch Energii',
    icon: 'i-chain',
    rarity: 'rare',
    color: '#b69bff',
    maxStacks: 3,
    tags: ['power', 'ghost'],
    desc: 'Każdy zjedzony w mocy duch wydłuża ją o 0,8 s.',
    flavor: 'Im więcej zjadasz, tym dłużej trwa zabawa.',
    apply(stats) {
      stats.chainExtend += 0.8;
    },
  },
  {
    id: 'crit',
    name: 'Krytyczny Kęs',
    icon: 'i-crit',
    rarity: 'rare',
    color: '#ffd45c',
    maxStacks: 4,
    tags: ['crit', 'dot'],
    desc: '12% szans, że zwykła kropka da +75 punktów.',
    flavor: 'Co dziesiąta kropka ma charakter.',
    apply(stats) {
      stats.critChance = Math.min(0.48, stats.critChance + 0.12);
    },
  },
  {
    id: 'clutch',
    name: 'Adrenalina',
    icon: 'i-clutch',
    rarity: 'rare',
    color: '#ff8a3d',
    maxStacks: 1,
    tags: ['risk', 'defense'],
    desc: 'Przy ostatnim życiu: +15% prędkości i +25% punktów.',
    flavor: 'Im mniej życia, tym więcej ognia.',
    apply(stats) {
      stats.clutch = true;
    },
  },
  {
    id: 'ghostHunter',
    name: 'Pogromca Duchów',
    icon: 'i-ghost',
    rarity: 'rare',
    color: '#ff5d8f',
    maxStacks: 4,
    tags: ['ghost'],
    desc: 'Duchy zjadane w mocy dają +35% punktów.',
    flavor: 'Kolekcjonujesz je jak trofea.',
    apply(stats) {
      stats.ghostValueMult += 0.35;
    },
  },
  {
    id: 'startCharge',
    name: 'Rezonans',
    icon: 'i-battery',
    rarity: 'rare',
    color: '#8dffdc',
    maxStacks: 2,
    tags: ['frenzy', 'start'],
    desc: 'Każdą falę zaczynasz z +35% naładowania Pulsu Szału.',
    flavor: 'Zaczynasz z ręką na czerwonym przycisku.',
    apply(stats) {
      stats.startCharge += 0.35;
    },
  },
  {
    id: 'fruitDouble',
    name: 'Podwójna Porcja',
    icon: 'i-double',
    rarity: 'epic',
    color: '#ffd45c',
    maxStacks: 1,
    tags: ['crystal'],
    desc: 'Na każdej fali pojawiają się dwa kryształy.',
    flavor: 'Dwa razy więcej blasku. Zero kompromisów.',
    apply(stats) {
      stats.fruitCount = 2;
    },
  },
  {
    id: 'shield',
    name: 'Tarcza Awaryjna',
    icon: 'i-shield',
    rarity: 'epic',
    color: '#4fe9ff',
    maxStacks: 1,
    tags: ['shield'],
    desc: 'Pochłania jedno zderzenie z duchem. Odnawia się co falę.',
    flavor: 'Nie musisz uciekać. Raz.',
    apply(stats) {
      stats.shieldMax = 1;
    },
  },
  {
    id: 'extraLife',
    name: 'Zapasowe Serce',
    icon: 'i-heart',
    rarity: 'epic',
    color: '#ff5f9e',
    maxStacks: 3,
    tags: ['life'],
    desc: 'Natychmiast zyskujesz +1 życie.',
    flavor: 'Śmierć to tylko sugestia.',
    apply() {
      // Immediate effect handled by the engine when the card is drafted.
    },
  },
];
