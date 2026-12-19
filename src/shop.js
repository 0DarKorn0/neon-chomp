// The between-wave "AUTOMAT" (vending machine): spend run tokens on draft
// manipulation, extra lives, augment stacks and instant crystals. Pure module.

export const SHOP_ITEMS = Object.freeze([
  {
    id: 'reroll',
    name: 'Przerzut',
    icon: 'i-dice',
    color: '#3ff2ff',
    cost: 2,
    desc: 'Wylosuj od nowa karty w bieżącym drafcie.',
  },
  {
    id: 'discard',
    name: 'Wyrzuć kartę',
    icon: 'i-close',
    color: '#ff8a3d',
    cost: 1,
    desc: 'Usuń jedną ofertę z draftu (wybierz kartę po zakupie).',
  },
  {
    id: 'life',
    name: 'Dodatkowe życie',
    icon: 'i-heart',
    color: '#ff4f6d',
    cost: 4,
    desc: '+1 życie od razu (do maksymalnego limitu).',
  },
  {
    id: 'stack',
    name: 'Ulepsz augment',
    icon: 'i-double',
    color: '#c79bff',
    cost: 3,
    desc: '+1 stos losowego posiadanego augmentu (poniżej maksimum).',
  },
  {
    id: 'crystal',
    name: 'Losowy kryształ',
    icon: 'i-gem',
    color: '#ff7be8',
    cost: 2,
    desc: 'Natychmiastowy efekt losowego kryształu dostępnego na tej fali.',
  },
  {
    id: 'charge',
    name: 'Doładowanie',
    icon: 'i-battery',
    color: '#3ff2ff',
    cost: 2,
    desc: '+50% naładowania wszystkich zdolności i +15 Pulsu Szału.',
  },
]);

export const SHOP_BY_ID = Object.freeze(Object.fromEntries(SHOP_ITEMS.map((item) => [item.id, item])));

export function getShopItem(id) {
  return SHOP_BY_ID[id] || null;
}

/** Price after the character discount (never below 1 token). */
export function shopCost(itemOrId, discount = 0) {
  const item = typeof itemOrId === 'string' ? SHOP_BY_ID[itemOrId] : itemOrId;
  if (!item) return 0;
  const cut = Math.max(0, Math.min(0.6, Number(discount) || 0));
  return Math.max(1, Math.floor(item.cost * (1 - cut)));
}
