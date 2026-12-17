// Ghost-hunting, combos, armour and tunnel play (16).
export const GHOST_AUGMENTS = [
  {
    id: 'ghostSlow',
    name: 'Ciężkie Powietrze',
    icon: 'i-snow',
    rarity: 'rare',
    color: '#8fe8ff',
    maxStacks: 3,
    tags: ['ghost', 'control'],
    desc: 'Groźne duchy (poza Mocą i Szałem) poruszają się o 5% wolniej.',
    flavor: 'Każdy ich krok wygląda, jakby przedzierali się przez wodę.',
    apply(stats) {
      stats.ghostSlow += 0.05;
    },
  },
  {
    id: 'comboStepPlus',
    name: 'Szybka Matematyka',
    icon: 'i-crown',
    rarity: 'epic',
    color: '#ffd45c',
    maxStacks: 2,
    tags: ['ghost', 'score'],
    desc: 'Każdy kolejny duch w łańcuchu mnoży punkty przez 2,35 zamiast 2.',
    flavor: 'Podwójne, poczwórne, ośmiokrotne… a potem jeszcze więcej.',
    apply(stats) {
      stats.comboStep += 0.35;
    },
  },
  {
    id: 'comboHead',
    name: 'Rozbieg',
    icon: 'i-flame',
    rarity: 'rare',
    color: '#ff9f4a',
    maxStacks: 2,
    tags: ['ghost', 'combo'],
    desc: 'Moc i Szał startują z pierwszym stopniem łańcucha: pierwszy duch liczony jest jak drugi (×2).',
    flavor: 'Nie zaczynasz od zera. Zaczynasz od przewagi.',
    apply(stats) {
      stats.comboStart += 1;
    },
  },
  {
    id: 'comboAnchor',
    name: 'Zakładnik',
    icon: 'i-chain',
    rarity: 'rare',
    color: '#b69bff',
    maxStacks: 3,
    tags: ['ghost', 'combo'],
    desc: 'Gdy Moc się kończy, 25% szans, że łańcuch duchów przetrwa.',
    flavor: 'Jeden z nich zawsze zostaje. Pilnuje wyniku.',
    apply(stats) {
      stats.comboKeep = Math.min(0.75, stats.comboKeep + 0.25);
    },
  },
  {
    id: 'bossHunter',
    name: 'Rozłupywacz',
    icon: 'i-sword',
    rarity: 'rare',
    color: '#ff6b6b',
    maxStacks: 3,
    tags: ['ghost', 'boss'],
    desc: 'Każde ugryzienie zdejmuje bossom i opancerzonym duchom o 1 punkt wytrzymałości więcej.',
    flavor: 'Pancerz to tylko sugestia dla zębów.',
    apply(stats) {
      stats.bossDamage += 1;
    },
  },
  {
    id: 'ghostFrenzyCore',
    name: 'Pożeracz Pulsu',
    icon: 'i-battery',
    rarity: 'common',
    color: '#a8ff4f',
    maxStacks: 4,
    tags: ['ghost', 'frenzy'],
    desc: 'Każdy zjedzony w mocy duch ładuje +6 Pulsu Szału.',
    flavor: 'Strach jest paliwem. Ty jesteś silnikiem.',
    apply(stats) {
      stats.ghostFrenzyBonus += 6;
    },
  },
  {
    id: 'comboShield',
    name: 'Nagroda za Łańcuch',
    icon: 'i-shield',
    rarity: 'rare',
    color: '#4fe9ff',
    maxStacks: 2,
    tags: ['ghost', 'shield'],
    desc: 'Co 4 duchy zjedzone w jednej Mocy dają +1 tarczę. Kolejny stos skraca to do 3 duchów.',
    flavor: 'Za każde cztery trofea należy się medal.',
    apply(stats) {
      stats.comboShieldEvery = stats.comboShieldEvery === 0 ? 4 : Math.max(2, stats.comboShieldEvery - 1);
    },
  },
  {
    id: 'shieldBomb',
    name: 'Tarcza Odwetowa',
    icon: 'i-burst',
    rarity: 'rare',
    color: '#5ce1ff',
    maxStacks: 2,
    tags: ['shield', 'ghost', 'frenzy'],
    desc: 'Pęknięcie tarczy zwalnia duchy na 1,8 s (Bańka Czasu) i ładuje +15 Pulsu.',
    flavor: 'Nie jesteś bezbronny. Jesteś miną.',
    apply(stats) {
      stats.shieldBreakSlow += 1.8;
      stats.shieldBreakFrenzy += 15;
    },
  },
  {
    id: 'eatHaste',
    name: 'Uczta',
    icon: 'i-speed',
    rarity: 'common',
    color: '#ff9f4a',
    maxStacks: 3,
    tags: ['ghost', 'speed'],
    desc: 'Po zjedzeniu ducha dostajesz +25% prędkości na 2,2 s.',
    flavor: 'Po dużym kęsie trzeba trochę pobiec.',
    apply(stats) {
      stats.eatHaste += 2.2;
    },
  },
  {
    id: 'sweetFear',
    name: 'Słodszy Strach',
    icon: 'i-heart',
    rarity: 'common',
    color: '#ff7be8',
    maxStacks: 3,
    tags: ['ghost', 'power'],
    desc: 'Duchy warte +20% punktów, a Moc trwa +0,6 s dłużej.',
    flavor: 'Strach przedłuża życie. Dosłownie.',
    apply(stats) {
      stats.ghostValueMult += 0.2;
      stats.powerBonus += 0.6;
    },
  },
  {
    id: 'tunnelHunter',
    name: 'Tunelowy Drapieżnik',
    icon: 'i-eye',
    rarity: 'common',
    color: '#5ce1e6',
    maxStacks: 3,
    tags: ['tunnel', 'ghost', 'speed'],
    desc: 'W tunelach jesteś szybszy o 8%, a duchy dodatkowo o 12% wolniejsze.',
    flavor: 'W tunelu to Ty jesteś cieniem.',
    apply(stats) {
      stats.tunnelSpeed += 0.08;
      stats.tunnelGhostSlow += 0.12;
    },
  },
  {
    id: 'tunnelCharge',
    name: 'Tunelowy Generator',
    icon: 'i-loop',
    rarity: 'rare',
    color: '#7fffe1',
    maxStacks: 2,
    tags: ['tunnel', 'frenzy'],
    desc: 'Przebywanie w tunelu ładuje +12% Pulsu Szału na sekundę.',
    flavor: 'Przeciąg w tunelu kręci małą turbiną.',
    apply(stats) {
      stats.tunnelFrenzy += 12;
    },
  },
  {
    id: 'eliteHunter',
    name: 'Łowca Elit',
    icon: 'i-crown',
    rarity: 'rare',
    color: '#ffd45c',
    maxStacks: 3,
    tags: ['ghost', 'score'],
    desc: 'Duchy warte +30% punktów, a wszystkie punkty +3%.',
    flavor: 'Elity mają grubsze korony. Ty masz głodniejsze zęby.',
    apply(stats) {
      stats.ghostValueMult += 0.3;
      stats.scoreMult += 0.03;
    },
  },
  {
    id: 'wardenCrush',
    name: 'Kruszyciel',
    icon: 'i-burst',
    rarity: 'rare',
    color: '#7dffb2',
    maxStacks: 2,
    tags: ['ghost', 'boss'],
    desc: 'Pancerze i bossowie pękają od +1 ukąszenia, a duchy dają +15% punktów.',
    flavor: 'Warden sprawdza zęby na własnej zbroi.',
    apply(stats) {
      stats.bossDamage += 1;
      stats.ghostValueMult += 0.15;
    },
  },
  {
    id: 'ghostChain',
    name: 'Łańcuch Duchów',
    icon: 'i-chain',
    rarity: 'rare',
    color: '#c79bff',
    maxStacks: 2,
    tags: ['ghost', 'power', 'frenzy'],
    desc: 'Duch zjedzony w mocy wydłuża ją o +0,4 s i ładuje +3 Pulsu.',
    flavor: 'Każdy kolejny ogniw ciągnie następny.',
    apply(stats) {
      stats.chainExtend += 0.4;
      stats.ghostFrenzyBonus += 3;
    },
  },
  {
    id: 'fearHarvest',
    name: 'Żniwa Strachu',
    icon: 'i-ghost',
    rarity: 'rare',
    color: '#ff8a3d',
    maxStacks: 2,
    tags: ['ghost', 'combo'],
    desc: 'Duchy warte +25% punktów; łańcuch ma +10% szans przetrwać koniec Mocy.',
    flavor: 'Zbierasz strach, zanim zdąży dojrzeć.',
    apply(stats) {
      stats.ghostValueMult += 0.25;
      stats.comboKeep += 0.1;
    },
  },
];
