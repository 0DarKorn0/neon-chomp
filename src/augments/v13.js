// v1.3 "Fala Rozwoju" — 8 zatwierdzonych augmentów z własnymi mechanikami
// (bankowanie Pulsu, fałszywe cienie, odsetki i kredyt żetonów, ostatni kęs,
// kaskada kryształów, umowa z automatem i nagroda za lustrzany labirynt).
export const V13_AUGMENTS = [
  {
    id: 'bankPulse',
    name: 'Bank Pulsu',
    icon: 'i-battery',
    rarity: 'epic',
    color: '#ffe14a',
    maxStacks: 1,
    tags: ['frenzy', 'shield'],
    desc: 'Nadmiar Pulsu ponad 100 zamienia się w tarcze: 1 tarcza za każde 25 nadmiarowych Pulsów. Szał aktywujesz już tylko ręcznie.',
    flavor: 'Nie marnujesz energii. Odkładasz ją na czarną godzinę.',
    apply(stats) {
      stats.bankPulse = true;
    },
  },
  {
    id: 'fakeShadow',
    name: 'Fałszywy Cień',
    icon: 'i-ghost',
    rarity: 'rare',
    color: '#9ff7ff',
    maxStacks: 1,
    tags: ['ability', 'ghost'],
    desc: 'Co trzeci Dash zostawia na 2 s nieruchomy cień, który przyciąga 2 najbliższe duchy.',
    flavor: 'Gonią coś, co nigdy nie było na planszy.',
    apply(stats) {
      stats.fakeShadow = true;
    },
  },
  {
    id: 'tokenInterest',
    name: 'Odsetki od Żetonów',
    icon: 'i-gem',
    rarity: 'rare',
    color: '#ffd45c',
    maxStacks: 1,
    tags: ['token', 'shop'],
    desc: 'Koniec fali: +1 żeton, jeśli nic nie kupiłeś w automacie, i +2 żetony, jeśli zaczynałeś falę z co najmniej 6 żetonami.',
    flavor: 'Cierpliwość też potrafi naliczać procenty.',
    apply(stats) {
      stats.tokenInterest = true;
    },
  },
  {
    id: 'spiritLoan',
    name: 'Kredyt u Ducha',
    icon: 'i-dice',
    rarity: 'rare',
    color: '#c79bff',
    maxStacks: 1,
    tags: ['token', 'shop'],
    desc: 'Raz na bieg możesz pożyczyć w automacie 2 żetony. Duch zabiera po 1 żetonie przez 3 kolejne fale.',
    flavor: 'Pożyczka bez odsetek? Duch zawsze coś sobie odbije.',
    apply(stats) {
      stats.spiritLoan = true;
    },
  },
  {
    id: 'lastBite',
    name: 'Ostatni Kęs',
    icon: 'i-flame',
    rarity: 'epic',
    color: '#ff7a3d',
    maxStacks: 1,
    tags: ['dot', 'defense'],
    desc: 'Ostatnia kropka fali daje +150 Pulsu i 2 s nietykalności, a fala kończy się dopiero po 3 s.',
    flavor: 'Deser podawany jest po tym, jak zniknie cała reszta.',
    apply(stats) {
      stats.lastBite = true;
    },
  },
  {
    id: 'crystalCascade',
    name: 'Kaskada Kryształów',
    icon: 'i-gem',
    rarity: 'epic',
    color: '#ff7be8',
    maxStacks: 1,
    tags: ['crystal', 'power'],
    desc: 'Kryształ zjedzony w trakcie Mocy wywołuje falę o promieniu 1 kratki: sąsiednie kropki dają tylko Puls, bez punktów.',
    flavor: 'Jeden błysk pociąga za sobą całą lawinę świateł.',
    apply(stats) {
      stats.crystalCascade = true;
    },
  },
  {
    id: 'vendingContract',
    name: 'Umowa z Automatem',
    icon: 'i-dice',
    rarity: 'legendary',
    color: '#5ce1e6',
    maxStacks: 1,
    tags: ['token', 'shop', 'pact'],
    desc: 'Raz na bieg dowolny zakup w automacie jest darmowy. Następny pakt proponuje klątwę o jeden poziom gorszą.',
    flavor: 'Automat nie podpisuje umów. Automat je zawiera.',
    apply(stats) {
      stats.vendingContract = true;
    },
    onPick(game) {
      if (game) game.vendingWorsePactPending = true;
    },
  },
  {
    id: 'mirrorReward',
    name: 'Lustrzana Nagroda',
    icon: 'i-eye',
    rarity: 'rare',
    color: '#ff7be8',
    maxStacks: 1,
    tags: ['mutator', 'score', 'token'],
    desc: 'W Lustrzanym Labiryncie: +25% punktów i +1 żeton za falę ukończoną bez użycia Dasha. Dodatkowo +12% punktów na mutatorach Mgła, Śliskie Korytarze i Ciemny Tunel.',
    flavor: 'Odbicie też potrafi zapłacić za dobry występ.',
    apply(stats) {
      stats.mirrorReward = true;
    },
  },
];
