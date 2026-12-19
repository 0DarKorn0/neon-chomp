// Cosmetic reward shop ("Szafa Neonów"): palettes, frames and cabinet themes
// bought with sparks earned from achievements and finished runs. Pure module.

export const COSMETIC_CATEGORIES = Object.freeze([
  { id: 'palette', name: 'Palety', icon: 'i-spark', desc: 'Kolory interfejsu i akcentów HUD.' },
  { id: 'frame', name: 'Ramki planszy', icon: 'i-diamond', desc: 'Oprawa ekranu w gabinecie.' },
  { id: 'theme', name: 'Motywy gabinetu', icon: 'i-crown', desc: 'Dekoracje wokół automatu.' },
  { id: 'trail', name: 'Ślady', icon: 'i-wave', desc: 'Smuga świetlna za Pac-Manem na planszy.' },
]);

export const COSMETICS = Object.freeze([
  // Palettes (6)
  { id: 'default', category: 'palette', name: 'Klasyczny Neon', desc: 'Domyślna paleta: żółć, cyjan i magenta.', cost: 0, swatch: ['#ffe14a', '#3ff2ff', '#ff4fd8'] },
  { id: 'ember', category: 'palette', name: 'Żar Popiołu', desc: 'Czerwień, bursztyn i rozżarzony pomarańcz.', cost: 60, swatch: ['#ff8a3d', '#ff5d5d', '#ffd45c'] },
  { id: 'mint', category: 'palette', name: 'Miętowy Prąd', desc: 'Chłodna mięta i elektryczny turkus.', cost: 75, swatch: ['#8dffdc', '#24f5c8', '#3ff2ff'] },
  { id: 'orchid', category: 'palette', name: 'Orchidea', desc: 'Fiolet, fuksja i różowy neon.', cost: 90, swatch: ['#c79bff', '#ff7be8', '#ff4fd8'] },
  { id: 'solar', category: 'palette', name: 'Burza Słoneczna', desc: 'Złoto, miedź i biel błyskawicy.', cost: 110, swatch: ['#ffd45c', '#ff9f4a', '#fff4d6'] },
  { id: 'abyss', category: 'palette', name: 'Głębia', desc: 'Lodowy błękit i granatowa poświata.', cost: 130, swatch: ['#5fa8ff', '#9ff7ff', '#4f6dff'] },
  // Board frames (4)
  { id: 'frame-default', category: 'frame', name: 'Standardowa', desc: 'Domyślna oprawa ekranu.', cost: 0, swatch: ['#2ee9ff', '#ff4fd8'] },
  { id: 'frame-gold', category: 'frame', name: 'Złocona', desc: 'Bursztynowa ramka z podwójnym sznytem.', cost: 80, swatch: ['#ffd45c', '#ff8a3d'] },
  { id: 'frame-circuit', category: 'frame', name: 'Obwód', desc: 'Zielone ścieżki drukowane wokół ekranu.', cost: 100, swatch: ['#a8ff4f', '#24f5c8'] },
  { id: 'frame-void', category: 'frame', name: 'Pustka', desc: 'Fioletowa ramka z nikłą aureolą.', cost: 140, swatch: ['#b69bff', '#5533ff'] },
  // Cabinet themes (4)
  { id: 'theme-default', category: 'theme', name: 'Nocny Posterunek', desc: 'Domyślny klimat salonu gier.', cost: 0, swatch: ['#0b0a1f', '#2ee9ff'] },
  { id: 'theme-sunset', category: 'theme', name: 'Zachód', desc: 'Ciepłe światło i różowo-pomarańczowe tło.', cost: 90, swatch: ['#2a0f3d', '#ffb347'] },
  { id: 'theme-toxic', category: 'theme', name: 'Szklarnia', desc: 'Kwaśna zieleń i morski chłód.', cost: 110, swatch: ['#0c2a25', '#a8ff4f'] },
  { id: 'theme-reactor', category: 'theme', name: 'Reaktor', desc: 'Rozżarzona rdza i ogniste iskry.', cost: 160, swatch: ['#2a0c0c', '#ff6b3d'] },
  // In-game Pac-Man trails (4)
  { id: 'trail-classic', category: 'trail', name: 'Klasyczny Ślad', desc: 'Subtelna poświata dopasowana do palety.', cost: 0, swatch: ['#ffe14a', '#ff9f2e'] },
  { id: 'trail-comet', category: 'trail', name: 'Kometa', desc: 'Gęsta, wydłużona smuga jak ogon komety.', cost: 70, swatch: ['#3ff2ff', '#ffffff'] },
  { id: 'trail-spark', category: 'trail', name: 'Iskry', desc: 'Rozsypujące się pikselowe iskierki za ruchem.', cost: 95, swatch: ['#ff8a3d', '#ffd45c'] },
  { id: 'trail-prism', category: 'trail', name: 'Pryzmat', desc: 'Tęczowa, zmienna smuga neonowych barw.', cost: 130, swatch: ['#ff4fd8', '#3ff2ff', '#ffe14a'] },
]);

export const COSMETIC_PALETTE_COLORS = Object.freeze({
  default: Object.freeze({ pac: '#ffe14a', pacGlow: '#ff9f2e', trail: '#ffe14a', accent: '#3ff2ff' }),
  ember: Object.freeze({ pac: '#ffb347', pacGlow: '#ff5d5d', trail: '#ff8a3d', accent: '#ffd45c' }),
  mint: Object.freeze({ pac: '#8dffdc', pacGlow: '#24f5c8', trail: '#24f5c8', accent: '#3ff2ff' }),
  orchid: Object.freeze({ pac: '#ff9be8', pacGlow: '#ff4fd8', trail: '#c79bff', accent: '#ff7be8' }),
  solar: Object.freeze({ pac: '#fff0a8', pacGlow: '#ffd45c', trail: '#ffd45c', accent: '#ff9f4a' }),
  abyss: Object.freeze({ pac: '#9ff7ff', pacGlow: '#5fa8ff', trail: '#5fa8ff', accent: '#9ff7ff' }),
});

export const TRAIL_STYLES = Object.freeze({
  'trail-classic': Object.freeze({ kind: 'glow', interval: 0.045, life: 0.28, size: 10.8, count: 1 }),
  'trail-comet': Object.freeze({ kind: 'comet', interval: 0.026, life: 0.42, size: 11.4, count: 1 }),
  'trail-spark': Object.freeze({ kind: 'spark', interval: 0.038, life: 0.34, size: 2.6, count: 2 }),
  'trail-prism': Object.freeze({ kind: 'prism', interval: 0.03, life: 0.38, size: 11.0, count: 1, colors: Object.freeze(['#ffe14a', '#3ff2ff', '#ff4fd8', '#8dffdc']) }),
});

export const COSMETIC_BY_ID = Object.freeze(Object.fromEntries(COSMETICS.map((item) => [item.id, item])));

export const DEFAULT_EQUIPPED = Object.freeze({
  palette: 'default',
  frame: 'frame-default',
  theme: 'theme-default',
  trail: 'trail-classic',
});

export function getCosmetic(id) {
  return COSMETIC_BY_ID[id] || null;
}

export function cosmeticsByCategory(category) {
  return COSMETICS.filter((item) => item.category === category);
}

export function ownCosmetic(save, id) {
  const item = COSMETIC_BY_ID[id];
  const owned = save && Array.isArray(save.ownedCosmetics) ? save.ownedCosmetics : [];
  return !!item && (item.cost === 0 || owned.includes(id));
}

/** Validate and normalise cosmetics fields on a save (safe for old/corrupt saves). */
export function normalizeCosmetics(rawOwned, rawEquipped) {
  const owned = new Set();
  if (Array.isArray(rawOwned)) {
    for (const id of rawOwned) if (typeof id === 'string' && COSMETIC_BY_ID[id]) owned.add(id);
  }
  for (const item of COSMETICS) if (item.cost === 0) owned.add(item.id);
  const equipped = { ...DEFAULT_EQUIPPED };
  if (rawEquipped && typeof rawEquipped === 'object') {
    for (const category of ['palette', 'frame', 'theme', 'trail']) {
      const id = rawEquipped[category];
      const item = COSMETIC_BY_ID[id];
      if (item && item.category === category && owned.has(id)) equipped[category] = id;
    }
  }
  return { owned: [...owned], equipped };
}

/** Spark payout for a finished run: score, depth, ascension and bosses. */
export function cosmeticSparksForRun(summary = {}) {
  const score = Math.max(0, Number(summary.score) || 0);
  const level = Math.max(1, Math.floor(Number(summary.level) || 1));
  const ascension = Math.max(0, Math.min(10, Math.floor(Number(summary.ascension) || 0)));
  const bosses = Math.max(0, Math.floor(Number(summary.bosses) || 0));
  const mode = summary.mode || 'roguelite';
  const modeMult = mode === 'daily'
    ? 1.25
    : mode === 'bossrush'
      ? 1.1
      : mode === 'precision'
        ? 1.35
        : mode === 'zen'
          ? 0.5
          : mode === 'classic'
            ? 0.75
            : 1;
  const base = Math.floor(score / 500) + level + bosses * 4 + ascension * 5;
  let milestone = 0;
  if (level >= 24) milestone = 40;
  else if (level >= 20) milestone = 25;
  else if (level >= 16) milestone = 15;
  return Math.max(1, Math.round(base * modeMult) + milestone);
}

/**
 * Buy a cosmetic with sparks. Mutates save only on success.
 * Returns { ok, reason?, item?, spent?, sparks? }.
 */
export function buyCosmetic(save, id) {
  const item = COSMETIC_BY_ID[id];
  if (!item) return { ok: false, reason: 'unknown' };
  const owned = normalizeCosmetics(save.ownedCosmetics, save.equipped);
  if (item.cost === 0 || owned.owned.includes(id)) return { ok: false, reason: 'owned', item };
  const sparks = Math.max(0, Math.floor(Number(save.sparks) || 0));
  if (sparks < item.cost) return { ok: false, reason: 'sparks', item, missing: item.cost - sparks };
  save.sparks = sparks - item.cost;
  save.ownedCosmetics = [...owned.owned, id];
  save.equipped = owned.equipped;
  return { ok: true, item, spent: item.cost, sparks: save.sparks };
}

/** Equip an owned cosmetic. Returns { ok, reason?, item?, equipped? }. */
export function equipCosmetic(save, id) {
  const item = COSMETIC_BY_ID[id];
  if (!item) return { ok: false, reason: 'unknown' };
  const owned = normalizeCosmetics(save.ownedCosmetics, save.equipped);
  if (!owned.owned.includes(id)) return { ok: false, reason: 'locked', item };
  const key = item.category;
  save.ownedCosmetics = owned.owned;
  save.equipped = { ...owned.equipped, [key]: id };
  return { ok: true, item, equipped: { ...save.equipped } };
}

export function equippedOrDefault(equipped) {
  return normalizeCosmetics([], equipped).equipped;
}
