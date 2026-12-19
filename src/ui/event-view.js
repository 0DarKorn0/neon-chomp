// Pure view-model helpers for the "Wydarzenia między falami" overlay.
// The engine owns the offer object; this module only turns it into labels.

const EVENT_LABELS = Object.freeze({
  pl: {
    kicker: 'WYDARZENIE MIĘDZY FALAMI',
    wave: 'FALA',
    noTokens: 'BRAK ŻETONÓW',
    noLife: 'NIE MOŻESZ ODDAĆ OSTATNIEGO ŻYCIA',
    noShield: 'BRAK TARCZY',
    noCurses: 'BRAK KLĄTW',
    noAugments: 'BRAK AUGMENTÓW',
    unavailable: 'NIEDOSTĘPNE',
    resolved: 'Wydarzenie',
    tokensGain: (n) => `+${n} żeton${n === 1 ? '' : n > 1 && n < 5 ? 'y' : 'ów'}`,
    tokensLoss: (n) => `−${n} żeton${n === 1 ? '' : n > 1 && n < 5 ? 'y' : 'ów'}`,
    score: (n) => `+${n} pkt`,
    frenzy: (n) => `+${n} Pulsu`,
    shield: (n) => `+${n} tarcza`,
    lifeGain: '+1 życie',
    lifeLoss: '−1 życie',
    charge: (n) => `+${n}% naładowania zdolności`,
    curse: (name) => `klątwa: ${name}`,
    gambleWin: 'zakład wygrany',
    gambleLose: 'zakład przegrany',
    tagEvent: 'WYDARZENIE',
  },
  en: {
    kicker: 'INTER-WAVE EVENT',
    wave: 'WAVE',
    noTokens: 'NOT ENOUGH TOKENS',
    noLife: 'YOU CANNOT GIVE YOUR LAST LIFE',
    noShield: 'NO SHIELD AVAILABLE',
    noCurses: 'NO CURSES TO PURGE',
    noAugments: 'NO AUGMENTS TO TEMPER',
    unavailable: 'UNAVAILABLE',
    resolved: 'Event',
    tokensGain: (n) => `+${n} token${n === 1 ? '' : 's'}`,
    tokensLoss: (n) => `−${n} token${n === 1 ? '' : 's'}`,
    score: (n) => `+${n} pts`,
    frenzy: (n) => `+${n} Pulse`,
    shield: (n) => `+${n} shield`,
    lifeGain: '+1 life',
    lifeLoss: '−1 life',
    charge: (n) => `+${n}% ability charge`,
    curse: (name) => `curse: ${name}`,
    gambleWin: 'wager won',
    gambleLose: 'wager lost',
    tagEvent: 'EVENT',
  },
});

function labels(lang) {
  return EVENT_LABELS[lang === 'en' ? 'en' : 'pl'];
}

export function eventKickerText(level, lang = 'pl') {
  const t = labels(lang);
  return `${t.wave} ${Math.max(1, Math.floor(Number(level) || 1))} • ${t.kicker}`;
}

export function eventChoiceHint(choice, lang = 'pl') {
  if (!choice || !choice.disabled) return '';
  const t = labels(lang);
  if (choice.reason === 'tokens') return t.noTokens;
  if (choice.reason === 'life') return t.noLife;
  if (choice.reason === 'shield') return t.noShield;
  if (choice.reason === 'curses') return t.noCurses;
  if (choice.reason === 'augments') return t.noAugments;
  return t.unavailable;
}

/** Build per-choice rendered state (labels, disabled flag, keyboard hint). */
export function eventChoiceViews(offer, lang = 'pl') {
  if (!offer || !Array.isArray(offer.choices)) return [];
  const t = labels(lang);
  return offer.choices.map((choice, index) => {
    const disabled = !!choice.disabled;
    return {
      index,
      id: String(choice.id || ''),
      label: String(choice.label || ''),
      desc: String(choice.desc || ''),
      disabled,
      hint: eventChoiceHint(choice, lang),
      key: index + 1,
      aria: `${choice.label}: ${choice.desc}${disabled ? ` (${t.unavailable})` : ''}`,
    };
  });
}

/** Human readable result parts, e.g. ["+3 żetony", "+250 pkt"]. */
export function eventResolutionParts(result, lang = 'pl') {
  const t = labels(lang);
  const r = result && typeof result === 'object' ? result : {};
  const parts = [];
  const tokens = Math.trunc(Number(r.tokens) || 0);
  if (tokens > 0) parts.push(t.tokensGain(tokens));
  else if (tokens < 0) parts.push(t.tokensLoss(-tokens));
  const score = Math.trunc(Number(r.score) || 0);
  if (score > 0) parts.push(t.score(score));
  else if (score < 0) parts.push(`−${-score} pkt`);
  const frenzy = Math.round(Number(r.frenzy) || 0);
  if (frenzy > 0) parts.push(t.frenzy(frenzy));
  const shield = Math.trunc(Number(r.shield) || 0);
  if (shield > 0) parts.push(t.shield(shield));
  const life = Math.trunc(Number(r.life) || 0);
  if (life > 0) parts.push(t.lifeGain);
  else if (life < 0) parts.push(t.lifeLoss);
  const charge = Math.round(Number(r.abilityCharge) || 0);
  if (charge > 0) parts.push(t.charge(charge));
  if (r.curse && r.curse.name) parts.push(t.curse(r.curse.name));
  if (r.gamble === 'win') parts.push(t.gambleWin);
  else if (r.gamble === 'lose') parts.push(t.gambleLose);
  return parts;
}

export function eventResolutionText(result, lang = 'pl') {
  const t = labels(lang);
  const r = result && typeof result === 'object' ? result : {};
  const head = `${t.resolved}: ${r.eventName || r.eventId || '—'} — ${r.choiceLabel || r.choiceId || '—'}`;
  const parts = eventResolutionParts(r, lang);
  return parts.length ? `${head}. ${parts.join(', ')}.` : `${head}.`;
}

/** Short upper-case FX tag drawn over Pac-Man. */
export function eventResolutionTag(result, lang = 'pl') {
  const t = labels(lang);
  const parts = eventResolutionParts(result, lang);
  if (!parts.length) return t.tagEvent;
  return parts
    .slice(0, 2)
    .join(' • ')
    .toUpperCase();
}
