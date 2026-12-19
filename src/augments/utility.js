// Movement, handling, draft choice and cross-archetype glue (17).
export const UTILITY_AUGMENTS = [
  {
    id: 'cornerCut',
    name: 'Ciasny Skręt',
    icon: 'i-loop',
    rarity: 'rare',
    color: '#5ce1e6',
    maxStacks: 3,
    tags: ['speed', 'control'],
    desc: 'Skręty są zaliczane o 0,07 kratki wcześniej — prowadzenie jest wybaczające.',
    flavor: 'Zakręt? Jaki zakręt?',
    apply(stats) {
      stats.cornerAssist += 0.07;
    },
  },
  {
    id: 'slalom',
    name: 'Slalom',
    icon: 'i-wave',
    rarity: 'rare',
    color: '#a8ff4f',
    maxStacks: 3,
    tags: ['frenzy', 'control'],
    desc: 'Każdy zakręt ładuje +1,6 Pulsu Szału (min. 0,22 s przerwy między zakrętami).',
    flavor: 'Im więcej zygzaków, tym gorętszy silnik.',
    apply(stats) {
      stats.turnFrenzy += 1.6;
    },
  },
  {
    id: 'afterburner',
    name: 'Dopalacz',
    icon: 'i-rocket',
    rarity: 'rare',
    color: '#ff9f4a',
    maxStacks: 2,
    tags: ['frenzy', 'speed'],
    desc: 'Po zakończeniu Szału przez 1,2 s masz +20% prędkości.',
    flavor: 'Szał się kończy, rozpęd zostaje.',
    apply(stats) {
      stats.afterFrenzyHaste += 1.2;
    },
  },
  {
    id: 'quietStart',
    name: 'Ciche Wejście',
    icon: 'i-eye',
    rarity: 'common',
    color: '#b69bff',
    maxStacks: 3,
    tags: ['ghost', 'start'],
    desc: 'Duchy wychodzą z domku o 1,1 s później.',
    flavor: 'Jeszcze śpią. Ty już jesz.',
    apply(stats) {
      stats.ghostReleaseDelay += 1.1;
    },
  },
  {
    id: 'offerMore',
    name: 'Szeroki Wybór',
    icon: 'i-dice',
    rarity: 'legendary',
    color: '#ffd45c',
    maxStacks: 1,
    tags: ['utility', 'capstone'],
    desc: 'Po każdej fali wybierasz z 4 kart zamiast 3.',
    flavor: 'Trzy to dylemat. Cztery to luksus.',
    apply(stats) {
      stats.offerCountBonus += 1;
    },
  },
  {
    id: 'tunnelRacer',
    name: 'Tunelowy Sprinter',
    icon: 'i-speed',
    rarity: 'common',
    color: '#5ce1e6',
    maxStacks: 3,
    tags: ['tunnel', 'speed'],
    desc: 'W tunelach jesteś szybszy o 12%.',
    flavor: 'Tunel to Twój tor wyścigowy.',
    apply(stats) {
      stats.tunnelSpeed += 0.12;
    },
  },
  {
    id: 'magnetBig',
    name: 'Czarna Dziura',
    icon: 'i-orbit',
    rarity: 'rare',
    color: '#8dffdc',
    maxStacks: 2,
    tags: ['magnet'],
    desc: 'Magnes obejmuje 2,2 kratki (pierwszy stos) i rośnie o 0,6 za kolejny.',
    flavor: 'Kropki nie mają szans. Ani trochę.',
    apply(stats) {
      stats.magnetRadius = stats.magnetRadius === 0 ? 2.2 : stats.magnetRadius + 0.6;
    },
  },
  {
    id: 'coldStart',
    name: 'Zimny Start',
    icon: 'i-battery',
    rarity: 'common',
    color: '#9ff7ff',
    maxStacks: 3,
    tags: ['frenzy', 'power', 'start'],
    desc: 'Startujesz z +20% Pulsu, a kulki energii działają +0,5 s dłużej.',
    flavor: 'Silnik pracuje na wolnych obrotach, zanim wejdziesz na planszę.',
    apply(stats) {
      stats.startCharge += 0.2;
      stats.powerBonus += 0.5;
    },
  },
  {
    id: 'crystalVortex',
    name: 'Kryształowy Wir',
    icon: 'i-gem',
    rarity: 'common',
    color: '#ff7be8',
    maxStacks: 3,
    tags: ['crystal', 'magnet', 'time'],
    desc: 'Kryształy są przyciągane z +0,8 kratki i zostają o 2 s dłużej.',
    flavor: 'Wir wciąga blask, zanim zdąży zgasnąć.',
    apply(stats) {
      stats.crystalMagnetRadius += 0.8;
      stats.fruitDurationBonus += 2;
    },
  },
  {
    id: 'frenzyFeast',
    name: 'Uczta Szału',
    icon: 'i-flame',
    rarity: 'common',
    color: '#ffe14a',
    maxStacks: 3,
    tags: ['frenzy', 'ghost'],
    desc: 'Puls ładuje się +12% szybciej, duchy w mocy dają +2,5 Pulsu, a zjedzenie ducha w Szałie wydłuża go o +0,25 s.',
    flavor: 'Im częściej ucztujesz, tym szybciej robisz się głodny.',
    apply(stats) {
      stats.frenzyRateMult += 0.12;
      stats.ghostFrenzyBonus += 2.5;
      stats.frenzyGhostExtend += 0.25;
    },
  },
  {
    id: 'critFrenzyCore',
    name: 'Iskra Krytyczna',
    icon: 'i-crit',
    rarity: 'common',
    color: '#ffe66d',
    maxStacks: 3,
    tags: ['crit', 'frenzy'],
    desc: '+5% szans na kryt, +0,4 s trwania Szału, a kryt w trakcie Szału wydłuża go o +0,25 s.',
    flavor: 'Kryt iskrzy. Iskra podpala Puls.',
    apply(stats) {
      stats.critChance = Math.min(0.6, stats.critChance + 0.05);
      stats.frenzyDuration += 0.4;
      stats.critFrenzyExtend += 0.25;
    },
  },
  {
    id: 'magnetCrit',
    name: 'Namierzony Kryt',
    icon: 'i-magnet',
    rarity: 'rare',
    color: '#5ce1e6',
    maxStacks: 3,
    tags: ['magnet', 'crit', 'frenzy'],
    desc: 'Magnes ładuje +30% więcej Pulsu, kryty dają +30 punktów i włączają magnes na 1,5 s.',
    flavor: 'Magnes celuje w słabe punkty kropek.',
    apply(stats) {
      stats.magnetFrenzyMult += 0.3;
      stats.critValueBonus += 30;
      stats.critMagnet += 1.5;
    },
  },
  {
    id: 'powerLong',
    name: 'Przedłużacz Mocy',
    icon: 'i-clock',
    rarity: 'common',
    color: '#5ce1ff',
    maxStacks: 3,
    tags: ['power'],
    desc: 'Moc trwa +1,0 s dłużej, kulki energii dają +25% punktów, a koniec Mocy ładuje +6 Pulsu.',
    flavor: 'Jeszcze jedna sekunda. Zawsze jeszcze jedna.',
    apply(stats) {
      stats.powerBonus += 1.0;
      stats.powerPelletValueMult += 0.25;
      stats.powerEndFrenzy += 6;
    },
  },
  {
    id: 'speedDot',
    name: 'Głodny Bieg',
    icon: 'i-speed',
    rarity: 'common',
    color: '#ffb347',
    maxStacks: 4,
    tags: ['speed', 'dot'],
    desc: '+3% prędkości, +6% punktów z kropek, a każdy kryt daje +15% prędkości na 0,6 s.',
    flavor: 'Szybsze nogi, szybsze zęby.',
    apply(stats) {
      stats.speedMult += 0.03;
      stats.dotValueMult += 0.06;
      stats.critHaste += 0.6;
    },
  },
  {
    id: 'duelist',
    name: 'Pojedynek',
    icon: 'i-sword',
    rarity: 'rare',
    color: '#ff5d8f',
    maxStacks: 3,
    tags: ['ghost', 'crit'],
    desc: 'Duchy warte +25% punktów i +3% szans na kryt.',
    flavor: 'Wchodzisz między nie jak na ring.',
    apply(stats) {
      stats.ghostValueMult += 0.25;
      stats.critChance = Math.min(0.6, stats.critChance + 0.03);
    },
  },
  {
    id: 'prismDash',
    name: 'Tęczowy Zryw',
    icon: 'i-diamond',
    rarity: 'common',
    color: '#9ff7ff',
    maxStacks: 3,
    tags: ['speed', 'crystal'],
    desc: '+4% prędkości, +1 s do czasowych efektów kryształów, a Dash jest o +15% szybszy i ładuje +6 Pulsu Szału.',
    flavor: 'Pędzisz, zostawiając za sobą kolorowy ślad.',
    apply(stats) {
      stats.speedMult += 0.04;
      stats.crystalDurationBonus += 1;
      stats.dashFrenzyGain += 6;
      stats.dashSpeedBonus += 0.15;
    },
  },
  {
    id: 'highScore',
    name: 'Rekordzista',
    icon: 'i-trophy',
    rarity: 'common',
    color: '#ffd45c',
    maxStacks: 4,
    tags: ['score'],
    desc: 'Wszystkie punkty +4%, bonus za falę +8%, a każdy duch w łańcuchu daje +20 punktów bazowych.',
    flavor: 'Tablica wyników już się boi.',
    apply(stats) {
      stats.scoreMult += 0.04;
      stats.levelBonusMult += 0.08;
      stats.ghostChainScore += 20;
    },
  },
];
