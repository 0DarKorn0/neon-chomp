// Dots, critical hits, golden pellets and score engines (14 augments).
export const DOT_AUGMENTS = [
  {
    id: 'goldenTouch',
    name: 'Złoty Dotyk',
    icon: 'i-spark',
    rarity: 'common',
    color: '#ffd45c',
    maxStacks: 4,
    tags: ['dot', 'gold'],
    desc: '5% szans, że zwykła kropka stanie się Złota: ×5 punktów i +1,5 Pulsu Szału.',
    flavor: 'Ktoś pozłocił ćwierć planszy. Nikt nie wie kto.',
    apply(stats) {
      stats.goldenDotChance = Math.min(0.6, stats.goldenDotChance + 0.05);
    },
  },
  {
    id: 'midas',
    name: 'Król Midasów',
    icon: 'i-crown',
    rarity: 'rare',
    color: '#ffbf3d',
    maxStacks: 3,
    tags: ['dot', 'gold'],
    desc: '+4% szans na Złotą Kropkę, +3 do jej mnożnika i +1,5 Pulsu za każdą Złotą Kropkę.',
    flavor: 'Wszystko, czego dotknie, zamienia się w combo.',
    apply(stats) {
      stats.goldenDotChance = Math.min(0.7, stats.goldenDotChance + 0.04);
      stats.goldenDotValue += 3;
      stats.goldenDotFrenzy += 1.5;
    },
  },
  {
    id: 'critPower',
    name: 'Wzmocniony Kęs',
    icon: 'i-sword',
    rarity: 'rare',
    color: '#ffcf5c',
    maxStacks: 4,
    tags: ['crit', 'dot'],
    desc: 'Krytyczne kropki dają +60 punktów bazowych, a każdy kryt daje +15% prędkości na 0,8 s.',
    flavor: 'Zęby jak brzytwa, apetyt jak rekin.',
    apply(stats) {
      stats.critValueBonus += 60;
      stats.critHaste += 0.8;
    },
  },
  {
    id: 'critFrenzy',
    name: 'Krytyczny Ładunek',
    icon: 'i-bolt',
    rarity: 'rare',
    color: '#ffe66d',
    maxStacks: 3,
    tags: ['crit', 'frenzy'],
    desc: '+4% szans na kryt. Każdy kryt ładuje +2,5 Pulsu Szału.',
    flavor: 'Iskra strzela prosto w zbiornik.',
    apply(stats) {
      stats.critChance = Math.min(0.6, stats.critChance + 0.04);
      stats.critFrenzy += 2.5;
    },
  },
  {
    id: 'dotFever',
    name: 'Gorączka Kropek',
    icon: 'i-flame',
    rarity: 'common',
    color: '#ff9b4a',
    maxStacks: 4,
    tags: ['dot', 'frenzy'],
    desc: 'Kropki ładują Puls Szału o 30% mocniej, a w trakcie Mocy każda kropka daje dodatkowe +0,8 Pulsu.',
    flavor: 'Każda kropka to mały łyk energii.',
    apply(stats) {
      stats.dotFrenzyMult += 0.3;
      stats.powerDotFrenzy += 0.8;
    },
  },
  {
    id: 'powerFever',
    name: 'Energia z Energii',
    icon: 'i-battery',
    rarity: 'common',
    color: '#7fffe1',
    maxStacks: 3,
    tags: ['power', 'frenzy'],
    desc: 'Kulki energii ładują Puls Szału o 50% mocniej, a zjedzone w trakcie Mocy wydłużają ją o +0,5 s.',
    flavor: 'Podwójne spożycie, podwójny ładunek.',
    apply(stats) {
      stats.powerFrenzyMult += 0.5;
      stats.powerPelletFrenzyExtend += 0.5;
    },
  },
  {
    id: 'streak',
    name: 'Seria',
    icon: 'i-chain',
    rarity: 'rare',
    color: '#ffa63d',
    maxStacks: 3,
    tags: ['dot', 'score'],
    desc: 'Co 25 zjedzonych kropek na fali: +40 pkt. Kolejny stos: próg −4, bonus +40.',
    flavor: 'Jedenasta kropka? Ciągle mało.',
    apply(stats) {
      if (stats.streakEvery === 0) {
        stats.streakEvery = 25;
        stats.streakBonus = 40;
      } else {
        stats.streakEvery = Math.max(8, stats.streakEvery - 4);
        stats.streakBonus += 40;
      }
    },
  },
  {
    id: 'dotValue',
    name: 'Pożywka',
    icon: 'i-gem',
    rarity: 'common',
    color: '#9ff4ff',
    maxStacks: 5,
    tags: ['dot', 'score'],
    desc: 'Zwykłe kropki dają +15% punktów, a kropki zjedzone w trakcie Mocy ładują +0,6 Pulsu.',
    flavor: 'Więcej mięsa w każdym kęsie.',
    apply(stats) {
      stats.dotValueMult += 0.15;
      stats.powerDotFrenzy += 0.6;
    },
  },
  {
    id: 'powerValue',
    name: 'Atomowy Kęs',
    icon: 'i-crit',
    rarity: 'common',
    color: '#ff7be8',
    maxStacks: 4,
    tags: ['power', 'score'],
    desc: 'Kulki energii dają +50% punktów, a zjedzone w trakcie Mocy wydłużają ją o +0,4 s.',
    flavor: 'Trzy gwiazdki Michelin w kategorii radioaktywności.',
    apply(stats) {
      stats.powerPelletValueMult += 0.5;
      stats.powerPelletFrenzyExtend += 0.4;
    },
  },
  {
    id: 'scoreCore',
    name: 'Mnożnik Rdzenia',
    icon: 'i-diamond',
    rarity: 'rare',
    color: '#c7a6ff',
    maxStacks: 5,
    tags: ['score'],
    desc: 'Wszystkie zdobywane punkty +6%, a każde przekroczone 1000 pkt ładuje +4 Pulsu Szału.',
    flavor: 'Matematyka jest po Twojej stronie.',
    apply(stats) {
      stats.scoreMult += 0.06;
      stats.scoreMilestoneFrenzy += 4;
    },
  },
  {
    id: 'comboDots',
    name: 'Kropki z Kolekcji',
    icon: 'i-star',
    rarity: 'rare',
    color: '#ff8fb8',
    maxStacks: 3,
    tags: ['dot', 'ghost'],
    desc: 'Kropki zjedzone przy aktywnym kombo duchów dają +12 pkt za każdy poziom kombo.',
    flavor: 'Łańcuch na duchach to dopiero rozgrzewka.',
    apply(stats) {
      stats.dotComboBonus += 12;
    },
  },
  {
    id: 'magnetFever',
    name: 'Magnetyczny Rezonans',
    icon: 'i-orbit',
    rarity: 'common',
    color: '#5ce1e6',
    maxStacks: 3,
    tags: ['magnet', 'frenzy'],
    desc: 'Kropki wciągnięte magnesem ładują Puls Szału o 50% mocniej.',
    flavor: 'Przyciąganie to też forma zbierania energii.',
    apply(stats) {
      stats.magnetFrenzyMult += 0.5;
    },
  },
  {
    id: 'levelBonus',
    name: 'Kolekcjoner Sektorów',
    icon: 'i-trophy',
    rarity: 'rare',
    color: '#ffd45c',
    maxStacks: 3,
    tags: ['score', 'utility'],
    desc: 'Bonus za ukończenie fali +20%, a koniec Mocy ładuje +10 Pulsu Szału.',
    flavor: 'Każdy sektor ma swoją cenę. Znasz ją na pamięć.',
    apply(stats) {
      stats.levelBonusMult += 0.2;
      stats.powerEndFrenzy += 10;
    },
  },
  {
    id: 'luckyDot',
    name: 'Szczęśliwa Kropka',
    icon: 'i-dice',
    rarity: 'rare',
    color: '#a8ff4f',
    maxStacks: 3,
    tags: ['dot', 'crit', 'gold'],
    desc: '+3% szans na Złotą Kropkę, +3% szans na kryt i +1,5 Pulsu za każdą Złotą Kropkę.',
    flavor: 'Los sprzyja głodnym.',
    apply(stats) {
      stats.goldenDotChance = Math.min(0.7, stats.goldenDotChance + 0.03);
      stats.critChance = Math.min(0.6, stats.critChance + 0.03);
      stats.goldenDotFrenzy += 1.5;
    },
  },
];
