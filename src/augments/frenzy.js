// Frenzy ("Puls Szału") engine augments (17).
export const FRENZY_AUGMENTS = [
  {
    id: 'frenzyCap',
    name: 'Podwójny Zbiornik',
    icon: 'i-battery',
    rarity: 'legendary',
    color: '#ffe14a',
    maxStacks: 1,
    tags: ['frenzy', 'capstone'],
    desc: 'Puls może zmagazynować drugi pełny ładunek — aż do 200%.',
    flavor: 'Dlaczego jeden wybuch, skoro mogą być dwa?',
    apply(stats) {
      stats.frenzyCharges += 1;
    },
  },
  {
    id: 'afterglow',
    name: 'Powidok Szału',
    icon: 'i-orbit',
    rarity: 'rare',
    color: '#ffe66d',
    maxStacks: 3,
    tags: ['frenzy'],
    desc: 'Po aktywacji Szału zatrzymujesz 15% naładowanego Pulsu.',
    flavor: 'Szał nie gaśnie do końca. Zostaje popiół.',
    apply(stats) {
      stats.frenzyMeterKeep = Math.min(0.6, stats.frenzyMeterKeep + 0.15);
    },
  },
  {
    id: 'deepFrenzy',
    name: 'Głęboki Szał',
    icon: 'i-flame',
    rarity: 'common',
    color: '#ff9f4a',
    maxStacks: 4,
    tags: ['frenzy'],
    desc: 'Czas trwania Neonowego Szału +12%, a każdy zjedzony w Szałie duch wydłuża go o +0,25 s.',
    flavor: 'Wdech. Wydech. Jeszcze jeden poziom mocy.',
    apply(stats) {
      stats.frenzyDurationMult += 0.12;
      stats.frenzyGhostExtend += 0.25;
    },
  },
  {
    id: 'nitro',
    name: 'Nitro w Kołach',
    icon: 'i-speed',
    rarity: 'common',
    color: '#ff6fdc',
    maxStacks: 4,
    tags: ['frenzy', 'speed'],
    desc: 'W Szałie zyskujesz dodatkowe +5% prędkości, a start Szału daje +15% prędkości na 0,8 s.',
    flavor: 'Hamulce zostały w innym wymiarze.',
    apply(stats) {
      stats.frenzySpeedBonus += 0.05;
      stats.frenzyStartHaste += 0.8;
    },
  },
  {
    id: 'freezingFrenzy',
    name: 'Zamarzanie Czasu',
    icon: 'i-clock',
    rarity: 'rare',
    color: '#8fe8ff',
    maxStacks: 3,
    tags: ['frenzy', 'ghost'],
    desc: 'W Szałie duchy są dodatkowo o 4% wolniejsze, a zjedzenie ducha w Szałie zwalnia pozostałe duchy na 0,6 s.',
    flavor: 'Każdy ich krok brzmi jak skrzypienie lodu.',
    apply(stats) {
      stats.frenzyGhostSlow += 0.04;
      stats.frenzyKillFreeze += 0.6;
    },
  },
  {
    id: 'panicShield',
    name: 'Tarcza Paniki',
    icon: 'i-shield',
    rarity: 'epic',
    color: '#4fe9ff',
    maxStacks: 1,
    tags: ['frenzy', 'shield'],
    desc: 'Rozpoczęcie Szału natychmiast daje +1 tarczę.',
    flavor: 'Najlepsza obrona to głośny huk.',
    apply(stats) {
      stats.frenzyShield += 1;
    },
  },
  {
    id: 'blast',
    name: 'Fala Uderzeniowa',
    icon: 'i-bolt',
    rarity: 'epic',
    color: '#ff7be8',
    maxStacks: 2,
    tags: ['frenzy', 'ghost', 'area'],
    desc: 'Start Szału wciąga duchy w promieniu 2,2 kratki. Kolejny stos +2,2.',
    flavor: 'Nie musisz podchodzić. One przyjdą same.',
    apply(stats) {
      stats.frenzyBlast = stats.frenzyBlast === 0 ? 2.2 : stats.frenzyBlast + 2.2;
    },
  },
  {
    id: 'echo',
    name: 'Echo Szału',
    icon: 'i-wave',
    rarity: 'rare',
    color: '#8dffdc',
    maxStacks: 3,
    tags: ['frenzy', 'power'],
    desc: 'Po zakończeniu Szału zostaje 1,6 s zwykłej Mocy.',
    flavor: 'Krzyk odbija się od ścian labiryntu.',
    apply(stats) {
      stats.frenzyEcho += 1.6;
    },
  },
  {
    id: 'autoFrenzy',
    name: 'Samozapłon',
    icon: 'i-loop',
    rarity: 'rare',
    color: '#ffb347',
    maxStacks: 1,
    tags: ['frenzy', 'auto'],
    desc: 'Gdy Puls się zapełni, Neonowy Szał włącza się automatycznie (nie działa z Bankiem Pulsu).',
    flavor: 'Nie czekaj na sygnał. Sygnał jest w Tobie.',
    apply(stats) {
      stats.autoFrenzy = true;
    },
  },
  {
    id: 'frenzyInvuln',
    name: 'Niezniszczalny w Szał',
    icon: 'i-star',
    rarity: 'rare',
    color: '#ffe14a',
    maxStacks: 3,
    tags: ['frenzy', 'shield'],
    desc: 'Start Szału daje 0,8 s nietykalności.',
    flavor: 'Przez moment jesteś tylko ideą.',
    apply(stats) {
      stats.frenzyInvuln += 0.8;
    },
  },
  {
    id: 'powerSpeed',
    name: 'Moc w Nogi',
    icon: 'i-speed',
    rarity: 'common',
    color: '#5ce1ff',
    maxStacks: 3,
    tags: ['power', 'speed'],
    desc: 'W zwykłej Mocy (po kulce energii) jesteś szybszy o 5%.',
    flavor: 'Strach dodaje skrzydeł. Moc dodaje silnika.',
    apply(stats) {
      stats.powerPacSpeed += 0.05;
    },
  },
  {
    id: 'frenzyCrit',
    name: 'Krytyczny Szał',
    icon: 'i-crit',
    rarity: 'rare',
    color: '#ffd45c',
    maxStacks: 2,
    tags: ['frenzy', 'crit'],
    desc: 'W Szałie +15% szans na krytyczne kropki.',
    flavor: 'Rozpędzone zęby nie znają litości.',
    apply(stats) {
      stats.frenzyCritChance += 0.15;
    },
  },
  {
    id: 'superChain',
    name: 'Superprzewodnik',
    icon: 'i-chain',
    rarity: 'rare',
    color: '#b69bff',
    maxStacks: 2,
    tags: ['power', 'ghost', 'speed'],
    desc: 'Duch zjedzony w mocy wydłuża ją o +0,5 s, a zwykła Moc daje +3% prędkości.',
    flavor: 'Prąd płynie tam, gdzie Ty.',
    apply(stats) {
      stats.chainExtend += 0.5;
      stats.powerPacSpeed += 0.03;
    },
  },
  {
    id: 'longFuse',
    name: 'Długi Lont',
    icon: 'i-clock',
    rarity: 'common',
    color: '#ffb347',
    maxStacks: 3,
    tags: ['power', 'frenzy'],
    desc: 'Kulki energii działają +0,8 s dłużej i ładują +25% Pulsu.',
    flavor: 'Wolniej się pali, dłużej straszy.',
    apply(stats) {
      stats.powerBonus += 0.8;
      stats.powerFrenzyMult += 0.25;
    },
  },
  {
    id: 'frenzyScore',
    name: 'Mnożnik Szału',
    icon: 'i-diamond',
    rarity: 'epic',
    color: '#ffe14a',
    maxStacks: 2,
    tags: ['frenzy', 'score'],
    desc: 'Mnożnik punktów w Szałie rośnie z ×2 do ×2,25 za stos, a ukończenie fali w trakcie Szału daje +150 pkt.',
    flavor: 'Liczby płoną razem z Tobą.',
    apply(stats) {
      stats.frenzyScoreMult += 0.25;
      stats.fullFrenzyWaveScore += 150;
    },
  },
  {
    id: 'momentum',
    name: 'Rozpęd',
    icon: 'i-speed',
    rarity: 'common',
    color: '#ff8a3d',
    maxStacks: 4,
    tags: ['speed', 'frenzy'],
    desc: '+3% prędkości zawsze, +3% w Szałie, a start Szału daje +15% prędkości na 0,5 s.',
    flavor: 'Pierwszy krok jest najtrudniejszy. Potem już tylko szybciej.',
    apply(stats) {
      stats.speedMult += 0.03;
      stats.frenzySpeedBonus += 0.03;
      stats.frenzyStartHaste += 0.5;
    },
  },
  {
    id: 'quickCharge',
    name: 'Iskra',
    icon: 'i-bolt',
    rarity: 'common',
    color: '#a8ff4f',
    maxStacks: 3,
    tags: ['frenzy', 'start'],
    desc: 'Puls ładuje się +15% szybciej, każdą falę zaczynasz z +8% naładowania, a start Szału daje +15% prędkości na 0,4 s.',
    flavor: 'Wystarczy jedna iskra. Zawsze wystarczy.',
    apply(stats) {
      stats.frenzyRateMult += 0.15;
      stats.startCharge += 0.08;
      stats.frenzyStartHaste += 0.4;
    },
  },
];
