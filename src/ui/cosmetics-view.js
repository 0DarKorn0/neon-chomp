// Pure view-model helpers for the cosmetic wardrobe ("Szafa Neonów").

const COSMETIC_LABELS = Object.freeze({
  pl: {
    equipped: 'ZAŁOŻONE',
    equip: 'ZAŁÓŻ',
    owned: 'POSIADANE',
    locked: 'ZABLOKOWANE',
    sparksLabel: 'ISKRY',
    sparksTotal: (n) => `${n} ISKIER`,
    buy: (cost) => `KUP • ${cost} ✦`,
    missing: (n) => `BRAKUJE ${n} ✦`,
    category: { palette: 'Palety', frame: 'Ramki planszy', theme: 'Motywy gabinetu', trail: 'Ślady' },
  },
  en: {
    equipped: 'EQUIPPED',
    equip: 'EQUIP',
    owned: 'OWNED',
    locked: 'LOCKED',
    sparksLabel: 'SPARKS',
    sparksTotal: (n) => `${n} SPARKS`,
    buy: (cost) => `BUY • ${cost} ✦`,
    missing: (n) => `${n} ✦ SHORT`,
    category: { palette: 'Palettes', frame: 'Board frames', theme: 'Cabinet themes', trail: 'Trails' },
  },
});

function labels(lang) {
  return COSMETIC_LABELS[lang === 'en' ? 'en' : 'pl'];
}

export function cosmeticCategoryLabel(id, fallback = '', lang = 'pl') {
  const t = labels(lang);
  return t.category[id] || fallback || id;
}

/**
 * Describe the action button for one cosmetic item.
 * Returns { state, action, label, disabled }.
 */
export function cosmeticActionState(item, ctx = {}) {
  const t = labels(ctx.lang);
  const owned = !!ctx.owned;
  const equipped = !!ctx.equipped;
  const sparks = Math.max(0, Math.floor(Number(ctx.sparks) || 0));
  const cost = Math.max(0, Math.floor(Number(item && item.cost) || 0));
  if (equipped) return { state: 'equipped', action: 'none', label: t.equipped, disabled: true };
  if (owned) return { state: 'owned', action: 'equip', label: t.equip, disabled: false };
  if (sparks >= cost) return { state: 'buyable', action: 'buy', label: t.buy(cost), disabled: false };
  return { state: 'poor', action: 'buy', label: t.missing(cost - sparks), disabled: true };
}

export function cosmeticSparksLine(sparks, lang = 'pl') {
  const t = labels(lang);
  return t.sparksTotal(Math.max(0, Math.floor(Number(sparks) || 0)));
}

export function cosmeticStateText(state, lang = 'pl') {
  const t = labels(lang);
  if (state === 'equipped') return t.equipped;
  if (state === 'owned') return t.owned;
  if (state === 'locked') return t.locked;
  return '';
}
