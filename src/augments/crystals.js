// Crystals ("Kryształy") — each gem tier now carries a real gameplay effect,
// and these augments bend those effects into build engines (15).
export const CRYSTAL_AUGMENTS = [
  {
    id: 'crystalCore',
    name: 'Fasetowany Rdzeń',
    icon: 'i-diamond',
    rarity: 'rare',
    color: '#9ff7ff',
    maxStacks: 4,
    tags: ['crystal'],
    desc: 'Wszystkie efekty kryształów są o 20% silniejsze.',
    flavor: 'Każdy faset odbija trochę więcej mocy.',
    apply(stats) {
      stats.fruitEffectMult += 0.2;
    },
  },
  {
    id: 'crystalLong',
    name: 'Długi Blask',
    icon: 'i-clock',
    rarity: 'common',
    color: '#ffd45c',
    maxStacks: 4,
    tags: ['crystal', 'time'],
    desc: 'Czas trwania efektów czasowych kryształów +2,5 s.',
    flavor: 'Kryształ gaśnie wolniej, niż powinien.',
    apply(stats) {
      stats.crystalDurationBonus += 2.5;
    },
  },
  {
    id: 'crystalPower',
    name: 'Kryształowa Moc',
    icon: 'i-flame',
    rarity: 'rare',
    color: '#ff9f4a',
    maxStacks: 3,
    tags: ['crystal', 'power'],
    desc: 'Kryształy dają +1,0 s Mocy (Różowy Diament, Pryzmat, Rdzeń).',
    flavor: 'Kryształ zamiast kulki energii. Wygodniej.',
    apply(stats) {
      stats.crystalPowerBonus += 1.0;
    },
  },
  {
    id: 'crystalCharge',
    name: 'Kryształowy Ładunek',
    icon: 'i-battery',
    rarity: 'common',
    color: '#ffe14a',
    maxStacks: 4,
    tags: ['crystal', 'frenzy'],
    desc: 'Każdy kryształ ładuje +12% Pulsu Szału i natychmiast daje +4 Pulsu.',
    flavor: 'Błysk prosto do zbiornika.',
    apply(stats) {
      stats.crystalFrenzyBonus += 12;
      stats.crystalPulseGain += 4;
    },
  },
  {
    id: 'crystalWard',
    name: 'Kryształowa Tarcza',
    icon: 'i-shield',
    rarity: 'rare',
    color: '#4fe9ff',
    maxStacks: 2,
    tags: ['crystal', 'shield'],
    desc: 'Kryształowe efekty tarczy dają +1 tarczę (Szmaragd, Rdzeń).',
    flavor: 'Szmaragd smakuje bezpieczeństwem.',
    apply(stats) {
      stats.crystalShieldBonus += 1;
    },
  },
  {
    id: 'crystalMagnet',
    name: 'Kryształowy Magnes',
    icon: 'i-magnet',
    rarity: 'rare',
    color: '#ff7be8',
    maxStacks: 3,
    tags: ['crystal', 'magnet'],
    desc: 'Przyciągasz aktywne kryształy z odległości 1,3 kratki.',
    flavor: 'Szkło lgnie do Ciebie jak do magnesu.',
    apply(stats) {
      stats.crystalMagnetRadius += 1.3;
    },
  },
  {
    id: 'crystalDouble',
    name: 'Podwójne Załamanie',
    icon: 'i-double',
    rarity: 'epic',
    color: '#ff7be8',
    maxStacks: 2,
    tags: ['crystal'],
    desc: '15% szans, że efekt kryształu zadziała dwa razy.',
    flavor: 'Światło wchodzi raz, wychodzi dwa razy.',
    apply(stats) {
      stats.crystalDoubleChance = Math.min(0.6, stats.crystalDoubleChance + 0.15);
    },
  },
  {
    id: 'crystalHalo',
    name: 'Poświata',
    icon: 'i-star',
    rarity: 'rare',
    color: '#ffe9a8',
    maxStacks: 3,
    tags: ['crystal', 'shield'],
    desc: 'Po zebraniu kryształu zyskujesz 0,8 s nietykalności, a trwający Szał wydłuża się o +0,5 s.',
    flavor: 'Przez chwilę jesteś zrobiony ze światła.',
    apply(stats) {
      stats.crystalInvuln += 0.8;
      stats.crystalFrenzyExtend += 0.5;
    },
  },
  {
    id: 'crystalChain',
    name: 'Kryształowy Łańcuch',
    icon: 'i-chain',
    rarity: 'epic',
    color: '#c79bff',
    maxStacks: 1,
    tags: ['crystal', 'ghost', 'combo'],
    desc: 'Kryształ natychmiast ustawia łańcuch duchów na poziom 1 (pierwszy duch ×2).',
    flavor: 'Kryształ jest zaliczką na przyszłe trofea.',
    apply(stats) {
      stats.crystalComboStart += 1;
    },
  },
  {
    id: 'crystalBait',
    name: 'Wcześniejszy Błysk',
    icon: 'i-orbit',
    rarity: 'common',
    color: '#a8ff4f',
    maxStacks: 4,
    tags: ['crystal', 'time'],
    desc: 'Kryształy pojawiają się, gdy zjesz o 8% mniej planszy (min. 50% progu).',
    flavor: 'Kryształy nie lubią czekać.',
    apply(stats) {
      stats.fruitSpawnThresholdMult = Math.max(0.5, stats.fruitSpawnThresholdMult - 0.08);
    },
  },
  {
    id: 'crystalGreed',
    name: 'Kryształowa Chciwość',
    icon: 'i-spark',
    rarity: 'rare',
    color: '#ffd45c',
    maxStacks: 3,
    tags: ['crystal', 'score'],
    desc: 'Kryształy dają +35% punktów, a ich efekty +10%.',
    flavor: 'Chcesz wszystkiego. I słusznie.',
    apply(stats) {
      stats.fruitValueMult += 0.35;
      stats.fruitEffectMult += 0.1;
    },
  },
  {
    id: 'crystalClock',
    name: 'Krystaliczny Zegar',
    icon: 'i-clock',
    rarity: 'rare',
    color: '#8fe8ff',
    maxStacks: 3,
    tags: ['crystal', 'time', 'power'],
    desc: 'Efekty czasowe kryształów +2 s, a Moc z kryształów +0,6 s.',
    flavor: 'Czas jest tylko kolejnym kryształem.',
    apply(stats) {
      stats.crystalDurationBonus += 2;
      stats.crystalPowerBonus += 0.6;
    },
  },
  {
    id: 'crystalFever',
    name: 'Złota Gorączka',
    icon: 'i-flame',
    rarity: 'rare',
    color: '#ffbf3d',
    maxStacks: 3,
    tags: ['crystal', 'score'],
    desc: 'Gorączka Złota ma mnożnik punktów +0,25, a jej rozpoczęcie ładuje +12 Pulsu Szału.',
    flavor: 'Im więcej złota, tym więcej złota.',
    apply(stats) {
      stats.crystalFeverBonus += 0.25;
      stats.crystalFeverFrenzy += 12;
    },
  },
  {
    id: 'crystalStorm',
    name: 'Kryształowa Burza',
    icon: 'i-bolt',
    rarity: 'common',
    color: '#9ff7ff',
    maxStacks: 3,
    tags: ['crystal', 'frenzy'],
    desc: 'Efekty kryształów +12%, każdy kryształ ładuje +6% Pulsu i daje +2 Pulsu.',
    flavor: 'Okruchy światła wirują wokół Ciebie.',
    apply(stats) {
      stats.fruitEffectMult += 0.12;
      stats.crystalFrenzyBonus += 6;
      stats.crystalPulseGain += 2;
    },
  },
  {
    id: 'thirdCrystal',
    name: 'Trzeci Kryształ',
    icon: 'i-gem',
    rarity: 'epic',
    color: '#ff7be8',
    maxStacks: 1,
    tags: ['crystal'],
    desc: 'Na każdej fali pojawia się o jeden kryształ więcej.',
    flavor: 'Dwa to przypadek. Trzy to kolekcja.',
    apply(stats) {
      stats.fruitCount += 1;
    },
  },
];
