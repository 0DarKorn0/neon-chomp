// v1.2 "Wydarzenia między falami": after every third cleared wave the draft
// pauses on a small choice event (altar, wager, shrine). Pure module — the
// engine rolls and resolves offers, the UI renders them.

export const EVENT_INTERVAL = 3;

export const EVENTS = Object.freeze([
  {
    id: 'altar',
    name: 'Ołtarz Przekleństw',
    icon: 'i-flame',
    color: '#ff5d6c',
    desc: 'Z pęknięcia w posadzce bije czerwony blask. Ołtarz przyjmie wszystko — pytanie tylko, co oddasz.',
    choices: [
      {
        id: 'touch',
        label: 'Dotknij ołtarza',
        desc: 'Losowa klątwa, ale bierzesz +3 żetony i +250 pkt.',
        effect: { curse: true, tokens: 3, score: 250 },
      },
      {
        id: 'offer',
        label: 'Złóż 2 żetony',
        desc: 'Koszt: 2 żetony. Zyskujesz +700 pkt, +25% naładowania zdolności i +15 Pulsu.',
        cost: { tokens: 2 },
        effect: { score: 700, abilityCharge: 25, frenzy: 15 },
      },
      {
        id: 'leave',
        label: 'Odwróć się',
        desc: 'Bezpiecznie: +100 pkt.',
        effect: { score: 100 },
      },
    ],
  },
  {
    id: 'bet',
    name: 'Zakład o Życie',
    icon: 'i-dice',
    color: '#ffd45c',
    desc: 'Ktoś w ciemnym płaszczu rzuca monetą. Uśmiecha się tak, jakby znał wynik.',
    choices: [
      {
        id: 'life',
        label: 'Postaw życie',
        desc: '50%: +1 życie (do limitu) i +600 pkt. 50%: tracisz 1 życie (nigdy ostatnie).',
        effect: { gamble: 'life' },
      },
      {
        id: 'tokens',
        label: 'Postaw 2 żetony',
        desc: 'Koszt: 2 żetony. Zyskujesz +1 tarczę, +20 Pulsu i +300 pkt.',
        cost: { tokens: 2 },
        effect: { shield: 1, frenzy: 20, score: 300 },
      },
      {
        id: 'leave',
        label: 'Nie ryzykuj',
        desc: 'Bezpiecznie: +100 pkt.',
        effect: { score: 100 },
      },
    ],
  },
  {
    id: 'shrine',
    name: 'Kapliczka',
    icon: 'i-spark',
    color: '#8dffdc',
    desc: 'Cicha kapliczka z migoczącym kryształem. Pachnie ozonem i starym papierem.',
    choices: [
      {
        id: 'pray',
        label: 'Pomodl się',
        desc: '+1 tarcza i +15 Pulsu Szału.',
        effect: { shield: 1, frenzy: 15 },
      },
      {
        id: 'meditate',
        label: 'Medytuj',
        desc: 'Wszystkie zdolności ładują się w pełni i +200 pkt.',
        effect: { abilityCharge: 100, score: 200 },
      },
      {
        id: 'tithe',
        label: 'Złóż dziesięcinę',
        desc: 'Tracisz 1 życie (nigdy ostatnie) i zyskujesz +3 żetony i +300 pkt.',
        cost: { life: 1 },
        effect: { tokens: 3, score: 300 },
      },
    ],
  },
  {
    id: 'forge',
    name: 'Kuźnia Neonów',
    icon: 'i-burst',
    color: '#ff8a3d',
    desc: 'W ciemnej hali pulsuje kowadło z plazmy. Możesz zahartować kartę albo przetopić złom na energię.',
    choices: [
      {
        id: 'temper',
        label: 'Zahartuj augment',
        desc: 'Koszt: 2 żetony. +1 stos losowego posiadanego augmentu (poniżej maksimum).',
        cost: { tokens: 2 },
        effect: { temper: true },
      },
      {
        id: 'reforge',
        label: 'Przetop iskrę',
        desc: 'Zyskujesz +3 żetony i +15 Pulsu Szału.',
        effect: { tokens: 3, frenzy: 15 },
      },
      {
        id: 'leave',
        label: 'Odejdź',
        desc: 'Bezpiecznie: +100 pkt.',
        effect: { score: 100 },
      },
    ],
  },
  {
    id: 'casino',
    name: 'Kasyno Widm',
    icon: 'i-dice',
    color: '#ff7be8',
    desc: 'Neony migoczą nad zielonym stołem. Krupier ma uśmiech z czystego ozonu.',
    choices: [
      {
        id: 'gambleTokens',
        label: 'Postaw 2 żetony',
        desc: 'Koszt: 2 żetony. 55%: +5 żetonów i +400 pkt. 45%: tracisz stawkę.',
        cost: { tokens: 2 },
        effect: { gamble: 'tokens' },
      },
      {
        id: 'safe',
        label: 'Weź żeton z podłogi',
        desc: '+1 żeton i +15% naładowania zdolności.',
        effect: { tokens: 1, abilityCharge: 15 },
      },
      {
        id: 'leave',
        label: 'Omiń stół',
        desc: 'Bezpiecznie: +100 pkt.',
        effect: { score: 100 },
      },
    ],
  },
  {
    id: 'rift',
    name: 'Szczelina Czasu',
    icon: 'i-loop',
    color: '#9ff7ff',
    desc: 'Powietrze faluje, a ściany labiryntu odbijają inne fale. Szczelina pochłonie jedną klątwę — za cenę.',
    choices: [
      {
        id: 'purge',
        label: 'Oczyść klątwę',
        desc: 'Koszt: 3 żetony. Usuwa 1 aktywną klątwę z biegu.',
        cost: { tokens: 3 },
        effect: { purgeCurse: true },
      },
      {
        id: 'flux',
        label: 'Dotknij wiru',
        desc: 'Koszt: 1 żeton. +40% naładowania zdolności i +1 darmowy przerzut draftu.',
        cost: { tokens: 1 },
        effect: { abilityCharge: 40, freeReroll: true },
      },
      {
        id: 'leave',
        label: 'Zamknij szczelinę',
        desc: 'Bezpiecznie: +100 pkt.',
        effect: { score: 100 },
      },
    ],
  },
  {
    id: 'merchant',
    name: 'Wędrowny Handlarz',
    icon: 'i-shield',
    color: '#4fe9ff',
    desc: 'Pod ścianą stoi cichy wózek z tarczami, kryształami i garścią żetonów.',
    choices: [
      {
        id: 'buyShield',
        label: 'Kup tarczę',
        desc: 'Koszt: 2 żetony. +1 tarcza i +200 pkt.',
        cost: { tokens: 2 },
        effect: { shield: 1, score: 200 },
      },
      {
        id: 'sellShield',
        label: 'Sprzedaj tarczę',
        desc: 'Koszt: 1 tarcza. Zyskujesz +3 żetony i +20 Pulsu Szału.',
        cost: { shield: 1 },
        effect: { tokens: 3, frenzy: 20 },
      },
      {
        id: 'leave',
        label: 'Idź dalej',
        desc: 'Bezpiecznie: +100 pkt.',
        effect: { score: 100 },
      },
    ],
  },
]);

export const EVENT_BY_ID = Object.freeze(Object.fromEntries(EVENTS.map((event) => [event.id, event])));

export function getEvent(id) {
  return EVENT_BY_ID[id] || null;
}

/** Events appear after every third cleared wave in roguelite-like modes. */
export function shouldOfferEvent(level, mode = 'roguelite') {
  if (mode !== 'roguelite' && mode !== 'daily') return false;
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  return lv >= EVENT_INTERVAL && lv % EVENT_INTERVAL === 0;
}

/** Is a choice affordable for the current run resources? */
export function choiceAvailability(choice, resources = {}) {
  const cost = choice && choice.cost ? choice.cost : {};
  const effect = choice && choice.effect ? choice.effect : {};
  const tokens = Math.max(0, Number(resources.tokens) || 0);
  const lives = Math.max(1, Number(resources.lives) || 1);
  const shield = Math.max(0, Number(resources.shield) || 0);
  if (cost.tokens && tokens < cost.tokens) return { disabled: true, reason: 'tokens' };
  if (cost.life && lives <= cost.life) return { disabled: true, reason: 'life' };
  if (cost.shield && shield < cost.shield) return { disabled: true, reason: 'shield' };
  if (effect.purgeCurse) {
    const hasNoCurses =
      (Array.isArray(resources.curses) && resources.curses.length === 0) ||
      resources.curses === 0;
    if (hasNoCurses) return { disabled: true, reason: 'curses' };
  }
  if (effect.temper && resources.upgradableAugments === 0) {
    return { disabled: true, reason: 'augments' };
  }
  return { disabled: false, reason: null };
}

/** Build a plain, serialisable offer (safe for the save file). */
export function buildEventOffer(event, resources = {}) {
  if (!event) return null;
  return {
    id: event.id,
    name: event.name,
    icon: event.icon,
    color: event.color,
    desc: event.desc,
    choices: event.choices.map((choice) => {
      const avail = choiceAvailability(choice, resources);
      return {
        id: choice.id,
        label: choice.label,
        desc: choice.desc,
        cost: choice.cost ? { ...choice.cost } : null,
        effect: { ...choice.effect },
        disabled: avail.disabled,
        reason: avail.reason,
      };
    }),
  };
}

/** Deterministic offer roll; avoids repeating the previous event when possible. */
export function rollEventOffer(rng, resources = {}) {
  const random = typeof rng === 'function' ? rng : Math.random;
  const prevId = resources.prevEventId || null;
  let pool = EVENTS.filter((event) => event.id !== prevId);
  if (pool.length === 0) pool = [...EVENTS];
  const idx = Math.floor(random() * pool.length) % pool.length;
  return buildEventOffer(pool[idx], resources);
}

/** Recompute disabled flags on a restored offer from the current resources. */
export function refreshEventOffer(offer, resources = {}) {
  const def = offer ? EVENT_BY_ID[offer.id] : null;
  if (!def) return null;
  return buildEventOffer(def, resources);
}
