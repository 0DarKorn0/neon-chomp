// v1.2 "Neonowe kombinacje" — 24 augmenty oparte na wyzwalaczach i warunkach
// (zdolności ↔ Szał, kryształy, łańcuch, tarcze, żetony), a nie tylko płaskich
// procentach. Każdy nowy statystyk jest wpięty w silnik (src/engine.js).
export const V12_AUGMENTS = [
  {
    id: 'kineticBattery',
    name: 'Bateria Kinetyczna',
    icon: 'i-battery',
    rarity: 'rare',
    color: '#ffe14a',
    maxStacks: 3,
    tags: ['frenzy', 'ability'],
    desc: 'Każde użycie zdolności ładuje +12 Pulsu Szału i zwiększa moc zdolności o +15% (za stos).',
    flavor: 'Dash, bomba, mróz — nieważne co, byle z rozmachem.',
    apply(stats) {
      stats.abilityFrenzyGain += 12;
      stats.abilityPower += 0.15;
    },
  },
  {
    id: 'dashMagnet',
    name: 'Smuga Magnesu',
    icon: 'i-magnet',
    rarity: 'common',
    color: '#c79bff',
    maxStacks: 3,
    tags: ['ability', 'magnet'],
    desc: 'Dash trwa +0,08 s dłużej i włącza magnes na 1,5 s (za stos).',
    flavor: 'Zostawiasz za sobą lepki neonowy ślad.',
    apply(stats) {
      stats.dashMagnet += 1.5;
      stats.dashDurationBonus += 0.08;
    },
  },
  {
    id: 'deflector',
    name: 'Deflektor',
    icon: 'i-shield',
    rarity: 'rare',
    color: '#4fe9ff',
    maxStacks: 2,
    tags: ['shield', 'ability'],
    desc: 'Pęknięcie tarczy ładuje wszystkie zdolności o +25%, a Bomba zdejmuje +1 pancerza bossa (za stos).',
    flavor: 'Tarcza pęka, ale energia zostaje w obiegu.',
    apply(stats) {
      stats.shieldBreakAbilityCharge += 25;
      stats.bombArmorBonus += 1;
    },
  },
  {
    id: 'ghostTax',
    name: 'Dziesięcina Duchów',
    icon: 'i-dice',
    rarity: 'rare',
    color: '#ffb347',
    maxStacks: 2,
    tags: ['ghost', 'token'],
    desc: 'Pierwsza dwójka duchów zjedzona w jednej Mocy daje +1 żeton (za stos).',
    flavor: 'Nawet widma muszą się z czegoś utrzymać.',
    apply(stats) {
      stats.ghostTokens += 1;
    },
  },
  {
    id: 'comboCashout',
    name: 'Procent Łańcucha',
    icon: 'i-diamond',
    rarity: 'epic',
    color: '#ffe14a',
    maxStacks: 2,
    tags: ['ghost', 'score'],
    desc: 'Koniec Mocy wypłaca +100 pkt za każdego ducha w łańcuchu (za stos).',
    flavor: 'Łańcuch nie znika. Zamienia się w gotówkę.',
    apply(stats) {
      stats.comboCashout += 100;
    },
  },
  {
    id: 'mirrorFear',
    name: 'Lustrzany Lęk',
    icon: 'i-eye',
    rarity: 'epic',
    color: '#ff7be8',
    maxStacks: 1,
    tags: ['frenzy', 'ghost'],
    desc: 'Start Szału wydłuża go o +0,3 s za każdego normalnego ducha na planszy (maks. +1,5 s).',
    flavor: 'Nie wiedzą, dokąd uciekać, więc uciekają dłużej.',
    apply(stats) {
      stats.frenzyReverseExtend += 0.3;
    },
  },
  {
    id: 'crystalPreserve',
    name: 'Kryształowa Konserwa',
    icon: 'i-clock',
    rarity: 'rare',
    color: '#9ff7ff',
    maxStacks: 3,
    tags: ['crystal', 'frenzy'],
    desc: 'Kryształy zostają na planszy o 2 s dłużej, a kryształ, który wygasł, daje +5 Pulsu Szału (za stos).',
    flavor: 'Szkło, które nie zdążyło zostać zjedzone, wciąż coś zostawia.',
    apply(stats) {
      stats.fruitDurationBonus += 2;
      stats.fruitExpireFrenzy += 5;
    },
  },
  {
    id: 'gemHaste',
    name: 'Fasetowany Pęd',
    icon: 'i-speed',
    rarity: 'rare',
    color: '#8dffdc',
    maxStacks: 2,
    tags: ['crystal', 'speed'],
    desc: 'Każdy zebrany kryształ daje +0,6 s przyspieszenia 1,15× (za stos).',
    flavor: 'Faseta błyska, nogi już niosą.',
    apply(stats) {
      stats.crystalHaste += 0.6;
    },
  },
  {
    id: 'prismBattery',
    name: 'Pryzmatyczna Bateria',
    icon: 'i-bolt',
    rarity: 'common',
    color: '#3ff2ff',
    maxStacks: 3,
    tags: ['crystal', 'ability'],
    desc: 'Kryształy ładują zdolności o dodatkowe +8% (za stos).',
    flavor: 'Światło wchodzi jednym końcem, prąd wychodzi drugim.',
    apply(stats) {
      stats.crystalAbilityCharge += 8;
    },
  },
  {
    id: 'crystalOverflow',
    name: 'Fasetowany Nadmiar',
    icon: 'i-gem',
    rarity: 'rare',
    color: '#ff7be8',
    maxStacks: 3,
    tags: ['crystal', 'score'],
    desc: 'Kryształ zebrany w trakcie Szału lub Gorączki Złota daje +150 pkt (za stos).',
    flavor: 'Kryształ w kryształu — podwójny blask.',
    apply(stats) {
      stats.crystalFrenzyScore += 150;
    },
  },
  {
    id: 'lastStand',
    name: 'Ostatnia Linia',
    icon: 'i-heart',
    rarity: 'epic',
    color: '#ff5d6c',
    maxStacks: 2,
    tags: ['risk', 'life'],
    desc: 'Przy 1 życiu: +8% prędkości i +15% tempa ładowania Pulsu (za stos).',
    flavor: 'Nie masz już nic do stracenia. I to jest Twoja przewaga.',
    apply(stats) {
      stats.lastStandSpeed += 0.08;
      stats.lastStandFrenzy += 0.15;
    },
  },
  {
    id: 'ghostShield',
    name: 'Duchowa Tarcza',
    icon: 'i-shield',
    rarity: 'epic',
    color: '#8dffdc',
    maxStacks: 1,
    tags: ['ghost', 'shield'],
    desc: 'Pierwszy duch zjedzony w każdej Mocy lub w każdym Szałie daje +1 tarczę.',
    flavor: 'Zjedzone widmo zostawia po sobie chłodną osłonę.',
    apply(stats) {
      stats.ghostShieldOnEat += 1;
    },
  },
  {
    id: 'abilityEcho',
    name: 'Echo Zdolności',
    icon: 'i-loop',
    rarity: 'epic',
    color: '#3ff2ff',
    maxStacks: 2,
    tags: ['ability'],
    desc: 'Użycie zdolności ładuje pozostałe dwie o +12% i zwiększa promień Bomby o +0,6 kratki (za stos).',
    flavor: 'Jedno naciśnięcie, trzy odpowiedzi.',
    apply(stats) {
      stats.abilityEchoCharge += 12;
      stats.bombRadiusBonus += 0.6;
    },
  },
  {
    id: 'surgeStart',
    name: 'Iskra Szału',
    icon: 'i-frenzy',
    rarity: 'common',
    color: '#ffe14a',
    maxStacks: 3,
    tags: ['frenzy', 'ability'],
    desc: 'Aktywowanie Szału ładuje wszystkie zdolności o +10%, a Zamrożenie trwa +0,8 s dłużej (za stos).',
    flavor: 'Szał odpala nie tylko Ciebie.',
    apply(stats) {
      stats.frenzyStartAbilityCharge += 10;
      stats.freezeDurationBonus += 0.8;
    },
  },
  {
    id: 'fastStart',
    name: 'Zryw',
    icon: 'i-rocket',
    rarity: 'common',
    color: '#ff9f4a',
    maxStacks: 3,
    tags: ['start', 'speed'],
    desc: 'Przez pierwsze 3 s fali jesteś szybszy o 7% (za stos).',
    flavor: 'Najważniejsze jest pierwsze zakręcenie.',
    apply(stats) {
      stats.waveStartSpeed += 0.07;
    },
  },
  {
    id: 'storedRush',
    name: 'Zapasowy Zryw',
    icon: 'i-burst',
    rarity: 'epic',
    color: '#ff8a3d',
    maxStacks: 2,
    tags: ['start', 'frenzy'],
    desc: 'Na starcie fali masz 25% szansy (za stos) na natychmiastową Moc przez 2,5 s.',
    flavor: 'Fala jeszcze nie ruszyła, a Ty już jesteś w gazie.',
    apply(stats) {
      stats.wavePowerChance += 0.25;
    },
  },
  {
    id: 'powerRepeat',
    name: 'Powtórka Mocy',
    icon: 'i-chain',
    rarity: 'rare',
    color: '#ffb347',
    maxStacks: 2,
    tags: ['power'],
    desc: 'Kulka energii zjedzona, gdy Moc już trwa, wydłuża ją o +1,0 s i daje +100 pkt (za stos).',
    flavor: 'Druga kulka nigdy nie jest zbyteczna.',
    apply(stats) {
      stats.powerStackExtend += 1.0;
    },
  },
  {
    id: 'critCapacitor',
    name: 'Krytyczny Kondensator',
    icon: 'i-crit',
    rarity: 'epic',
    color: '#ff4f6d',
    maxStacks: 2,
    tags: ['crit', 'ability'],
    desc: 'Kryty są o 5% częstsze (za stos), a każdy kryty ładuje zdolności o +6% i daje +1 Puls Szału.',
    flavor: 'Iskra krytyka trafia prosto do akumulatorów.',
    apply(stats) {
      stats.critChance = Math.min(0.6, (stats.critChance || 0) + 0.05);
      stats.critAbilityCharge += 6;
      stats.critFrenzy += 1;
    },
  },
  {
    id: 'goldenSeal',
    name: 'Złota Pieczęć',
    icon: 'i-star',
    rarity: 'legendary',
    color: '#ffd45c',
    maxStacks: 1,
    tags: ['gold', 'shield'],
    desc: 'Złote kropki są o 8% częstsze, a złota kropka zjedzona bez aktywnej Mocy daje +1 tarczę (maks. raz na 8 s).',
    flavor: 'Samo złoto nie chroni. Ale odpowiednio dotknięte — tak.',
    apply(stats) {
      stats.goldenDotChance += 0.08;
      stats.goldenDotShield += 1;
    },
  },
  {
    id: 'milestone',
    name: 'Kamienie Milowe',
    icon: 'i-spark',
    rarity: 'common',
    color: '#a8ff4f',
    maxStacks: 3,
    tags: ['dot', 'frenzy'],
    desc: 'Co 50 kropek zjedzonych w fali daje +6 Pulsu i +40 pkt (za stos).',
    flavor: 'Setka za setką. Każda dziesiątka coś znaczy.',
    apply(stats) {
      stats.milestoneFrenzy += 6;
      stats.milestoneScore += 40;
    },
  },
  {
    id: 'bossFeast',
    name: 'Uczta na Bossie',
    icon: 'i-crown',
    rarity: 'epic',
    color: '#ff8a3d',
    maxStacks: 2,
    tags: ['boss', 'ability'],
    desc: 'Zerwanie pancerza bossa daje +150 pkt i ładuje zdolności o +15% (za stos).',
    flavor: 'Im grubsza zbroja, tym sutszy kąsek.',
    apply(stats) {
      stats.bossArmorBreakAbility += 15;
      stats.bossArmorBreakScore += 150;
    },
  },
  {
    id: 'vendingLoyalty',
    name: 'Lojalność Automatu',
    icon: 'i-dice',
    rarity: 'rare',
    color: '#5ce1e6',
    maxStacks: 1,
    tags: ['token', 'utility'],
    desc: '+1 żeton za każdy ukończony kontrakt i +10 Pulsu za każdy zakup w automacie.',
    flavor: 'Automatu się nie oszukuje. Automat się odwiedza.',
    apply(stats) {
      stats.contractTokenBonus += 1;
      stats.shopFrenzy += 10;
    },
  },
  {
    id: 'heavyPresence',
    name: 'Ciężka Obecność',
    icon: 'i-orbit',
    rarity: 'epic',
    color: '#b58cff',
    maxStacks: 2,
    tags: ['ghost', 'control'],
    desc: 'Duchy w promieniu 2,5 kratki są o 12% wolniejsze (za stos, maks. 25%).',
    flavor: 'Powietrze wokół Ciebie gęstnieje jak syrop.',
    apply(stats) {
      stats.slowAura += 0.12;
    },
  },
  {
    id: 'sweetRevenge',
    name: 'Słodka Zemsta',
    icon: 'i-flame',
    rarity: 'rare',
    color: '#ff5d6c',
    maxStacks: 2,
    tags: ['risk', 'defense'],
    desc: 'Utrata tarczy lub życia daje +20 Pulsu; po odrodzeniu masz +0,6 s nietykalności (za stos).',
    flavor: 'Każdy cios to paliwo.',
    apply(stats) {
      stats.breakFrenzyGain += 20;
      stats.respawnInvulnBonus += 0.6;
    },
  },
];
