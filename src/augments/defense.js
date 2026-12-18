// Defence, lives, shields and risky pacts (15).
export const DEFENSE_AUGMENTS = [
  {
    id: 'regenShield',
    name: 'Powłoka Naprawcza',
    icon: 'i-shield',
    rarity: 'rare',
    color: '#5cecff',
    maxStacks: 3,
    tags: ['shield', 'life'],
    desc: 'Zyskujesz 1 tarczę na falę i regenerujesz ją co 9 s. Kolejne stosy skracają regenerację o 2,5 s.',
    flavor: 'Pęka, syczy i znowu jest. Jak dobre nawyki.',
    apply(stats) {
      if (stats.shieldRegen === 0) {
        stats.shieldRegen = 9;
        stats.shieldMax = Math.max(1, stats.shieldMax);
      } else {
        stats.shieldRegen = Math.max(2.5, stats.shieldRegen - 2.5);
      }
    },
  },
  {
    id: 'invulnLong',
    name: 'Dłuższa Nietykalność',
    icon: 'i-clock',
    rarity: 'common',
    color: '#9ff7ff',
    maxStacks: 3,
    tags: ['shield'],
    desc: 'Nietykalność po pęknięciu tarczy trwa +0,7 s dłużej.',
    flavor: 'Jeszcze pół kroku poza prawami fizyki.',
    apply(stats) {
      stats.invulnBonus += 0.7;
    },
  },
  {
    id: 'startWard',
    name: 'Tarcza Startowa',
    icon: 'i-star',
    rarity: 'common',
    color: '#8dffdc',
    maxStacks: 3,
    tags: ['shield', 'start'],
    desc: 'Każdą falę zaczynasz z 1,2 s nietykalności.',
    flavor: 'Zanim duchy zdążą Cię polubić, już jesteś poza zasięgiem.',
    apply(stats) {
      stats.startInvuln += 1.2;
    },
  },
  {
    id: 'secondChance',
    name: 'Druga Szansa',
    icon: 'i-heart',
    rarity: 'legendary',
    color: '#ff5f9e',
    maxStacks: 2,
    tags: ['life', 'capstone'],
    desc: 'Gdy stracisz ostatnie życie, odradzasz się z 1 życiem i 3 s nietykalności. Jeden raz za stos na bieg.',
    flavor: 'Koniec gry to tylko pierwsza propozycja.',
    apply(stats) {
      stats.reviveCharges += 1;
    },
  },
  {
    id: 'bigHeart',
    name: 'Powiększone Serce',
    icon: 'i-heart',
    rarity: 'legendary',
    color: '#ff7bb0',
    maxStacks: 1,
    tags: ['life', 'capstone'],
    desc: 'Limit żyć +1 (do 6) i natychmiast zyskujesz +1 życie.',
    flavor: 'Dodatkowe komory biją mocniej.',
    apply(stats) {
      stats.maxLivesBonus += 1;
    },
    onPick(game) {
      game.lives = Math.min(game.getMaxLives(), game.lives + 1);
    },
  },
  {
    id: 'lifeDiscount',
    name: 'Ekonomista Żyć',
    icon: 'i-trophy',
    rarity: 'rare',
    color: '#6dffb0',
    maxStacks: 3,
    tags: ['life', 'score'],
    desc: 'Dodatkowe życie co 10 000 pkt jest tańsze o 15% — kolejne progi są krótsze.',
    flavor: 'Życie nie ma ceny. Ma za to rabat.',
    apply(stats) {
      stats.extraLifeDiscount += 0.15;
    },
  },
  {
    id: 'startBarrier',
    name: 'Bariera Startowa',
    icon: 'i-shield',
    rarity: 'common',
    color: '#4fe9ff',
    maxStacks: 3,
    tags: ['shield', 'start'],
    desc: 'Każdą falę zaczynasz z +1 dodatkową tarczą ponad limit.',
    flavor: 'Dzień dobry. Zaczniemy od bezpieczeństwa.',
    apply(stats) {
      stats.startShieldBonus += 1;
    },
  },
  {
    id: 'glassCannon',
    name: 'Szklana Armata',
    icon: 'i-diamond',
    rarity: 'rare',
    color: '#ff7be8',
    maxStacks: 3,
    tags: ['risk', 'score'],
    desc: 'Wszystkie punkty +18%, ale duchy są o 7% szybsze.',
    flavor: 'Szkło jest kruche. Za to bardzo błyszczy.',
    apply(stats) {
      stats.riskScoreMult += 0.18;
      stats.riskGhostSpeed += 0.07;
    },
  },
  {
    id: 'clutchEdge',
    name: 'Ostatnia Granica',
    icon: 'i-clutch',
    rarity: 'rare',
    color: '#ff8a3d',
    maxStacks: 2,
    tags: ['risk', 'life'],
    desc: 'Włącza Adrenalinę i wzmacnia ją: przy 1 życiu +8% prędkości i +0,2 mnożnika punktów.',
    flavor: 'Nie ma nic bardziej motywującego niż ostatnia kreska.',
    apply(stats) {
      stats.clutch = true;
      stats.clutchSpeed += 0.08;
      stats.clutchMult += 0.2;
    },
  },
  {
    id: 'recklessCharge',
    name: 'Brawurowe Ładowanie',
    icon: 'i-bolt',
    rarity: 'rare',
    color: '#a8ff4f',
    maxStacks: 2,
    tags: ['risk', 'frenzy'],
    desc: 'Puls ładuje się +12% szybciej, a punkty +12%. Duchy są o 5% szybsze.',
    flavor: 'Wbij szpilkę w czerwony kabel. Najwyżej wybuchnie.',
    apply(stats) {
      stats.frenzyRateMult += 0.12;
      stats.riskScoreMult += 0.12;
      stats.riskGhostSpeed += 0.05;
    },
  },
  {
    id: 'bossLoot',
    name: 'Łupy z Bossów',
    icon: 'i-trophy',
    rarity: 'epic',
    color: '#ffd45c',
    maxStacks: 1,
    tags: ['boss', 'life', 'frenzy'],
    desc: 'Pokonanie bossa leczy +1 życie (do limitu) i ładuje +25 Pulsu Szału.',
    flavor: 'Nadzorca miał przy sobie apteczkę. I trochę dumy.',
    apply(stats) {
      stats.bossLife += 1;
      stats.bossFrenzyBonus += 25;
    },
  },
  {
    id: 'doubleShell',
    name: 'Podwójna Powłoka',
    icon: 'i-shield',
    rarity: 'epic',
    color: '#8fe8ff',
    maxStacks: 1,
    tags: ['shield'],
    desc: 'Zyskujesz +1 tarczę na falę (łączy się z Tarczą Awaryjną do dwóch).',
    flavor: 'Jedna tarcza to wypadek. Dwie to strategia.',
    apply(stats) {
      stats.shieldMax += 1;
    },
  },
  {
    id: 'berserk',
    name: 'Berserk',
    icon: 'i-sword',
    rarity: 'rare',
    color: '#ff5d5d',
    maxStacks: 2,
    tags: ['risk', 'speed', 'score'],
    desc: '+4% prędkości, +12% punktów i +8% prędkości przy 1 życiu, ale duchy są o 5% szybsze.',
    flavor: 'Uśmiech nie schodzi z twarzy. Ani z kłów.',
    apply(stats) {
      stats.speedMult += 0.04;
      stats.riskScoreMult += 0.12;
      stats.riskGhostSpeed += 0.05;
      stats.lastStandSpeed += 0.08;
    },
  },
  {
    id: 'lastBastion',
    name: 'Ostatni Bastion',
    icon: 'i-crown',
    rarity: 'rare',
    color: '#5cecff',
    maxStacks: 2,
    tags: ['shield', 'start'],
    desc: 'Każdą falę zaczynasz z +1 tarczą ponad limit i 0,8 s nietykalności.',
    flavor: 'Zamek stoi. Nawet gdy reszta już dawno padła.',
    apply(stats) {
      stats.startShieldBonus += 1;
      stats.startInvuln += 0.8;
    },
  },
  {
    id: 'thickSkin',
    name: 'Gruba Skóra',
    icon: 'i-ghost',
    rarity: 'common',
    color: '#9ff7ff',
    maxStacks: 4,
    tags: ['shield', 'start'],
    desc: '+0,35 s nietykalności po tarczy, po kryształe i na starcie fali oraz dodatkowe +0,3 s po pęknięciu tarczy.',
    flavor: 'Trochę jak pancerz, tylko wygodniejszy.',
    apply(stats) {
      stats.invulnBonus += 0.35;
      stats.startInvuln += 0.35;
      stats.shieldBreakInvuln += 0.3;
    },
  },
];
