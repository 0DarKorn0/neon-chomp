// Minimal PL/EN localisation layer. The DOM pass (applyLanguage) lives in
// main.js; this module stays pure so it can be tested in Node.

export const LANGUAGES = Object.freeze(['pl', 'en']);

export const STRINGS = Object.freeze({
  pl: {
    'menu.start': 'ROZPOCZNIJ GRĘ',
    'menu.mode': 'TRYB GRY',
    'menu.mode.roguelite': 'ROGUELITE',
    'menu.mode.daily': 'DZIENNY BIEG',
    'menu.mode.classic': 'KLASYCZNY ARCADE',
    'menu.mode.bossrush': 'BOSS RUSH',
    'menu.seed': 'KOD SEEDA',
    'menu.seedPlaceholder': 'np. NEON2026',
    'menu.seedRandom': 'LOSUJ',
    'menu.weekly': 'TYDZIEŃ',
    'menu.ascension': 'ASCENSION',
    'menu.character': 'KAPSUŁA STARTOWA',
    'menu.requires': 'WYMAGA',
    'menu.brief.classic': '3 życia • 4 duchy • plansza 28×31 • ranking TOP 10',
    'menu.brief.bossrush': 'Tylko bossy i mini-bossy • czas • wynik',
    'menu.dailyUsed': 'Dzisiejszy bieg dzienny został już rozegrany.',
    'menu.tutorial': 'SAMOUCZEK',
    'menu.achievements': 'OSIĄGNIĘCIA',
    'menu.stats': 'STATYSTYKI',
    'menu.settings': 'USTAWIENIA',
    'menu.replay': 'ODTWÓRZ BIEG',
    'menu.cosmetics': 'SZATA NEONÓW',
    'menu.sparks': 'ISKIER',
    'menu.how': 'JAK GRAĆ?',
    'pause.title': 'PAUZA',
    'pause.resume': 'WZNÓW',
    'pause.restart': 'OD NOWA',
    'pause.menu': 'MENU',
    'pause.settings': 'USTAWIENIA',
    'upgrade.title': 'WYBIERZ AUGMENT',
    'upgrade.shop': 'AUTOMAT',
    'upgrade.freeReroll': 'DARMOWY PRZERZUT',
    'upgrade.recycle': 'RECYKLING',
    'upgrade.doublePick': 'PODWÓJNY WYBÓR',
    'upgrade.pact': 'PAKT',
    'upgrade.pactAccept': 'PRZYJMIJ PAKT',
    'upgrade.pactDecline': 'ODRZUĆ',
    'gameover.title': 'KONIEC GRY',
    'gameover.again': 'ZAGRAJ PONOWNIE',
    'gameover.menu': 'MENU',
    'gameover.share': 'KARTA WYNIKU PNG',
    'gameover.replaySave': 'ZAPISZ POWTÓRKĘ',
    'shop.title': 'AUTOMAT',
    'shop.tokens': 'ŻETONY',
    'shop.close': 'WRÓĆ DO DRAFTU',
    'settings.title': 'USTAWIENIA',
    'settings.music': 'MUZYKA',
    'settings.sfx': 'EFEKTY DŹWIĘKOWE',
    'settings.musicOn': 'Muzyka włączona',
    'settings.reduceFx': 'Ogranicz efekty (reduce motion / flashes)',
    'settings.vibration': 'Wibracje na telefonie',
    'settings.touchSwap': 'Zamień strony sterowania dotykowego (D-pad po prawej)',
    'deck.coin': 'WSTAW MONETĘ',
    'draft.owned': 'POSIADANE AUGMENTY',
    'draft.ownedEmpty': 'Brak — pierwszy augment wybierzesz po tej fali.',
    'draft.synergies': 'SYNERGIE',
    'settings.highContrast': 'Wysoki kontrast',
    'settings.bigHud': 'Większa czcionka HUD',
    'settings.language': 'Język',
    'settings.keys': 'REMAP KLAWISZY',
    'settings.export': 'EKSPORTUJ ZAPIS (JSON)',
    'settings.import': 'IMPORTUJ ZAPIS',
    'settings.reset': 'RESETUJ ZAPIS',
    'settings.close': 'ZAMKNIJ',
    'achievements.title': 'OSIĄGNIĘCIA',
    'stats.title': 'STATYSTYKI I HISTORIA',
    'tutorial.next': 'DALEJ',
    'tutorial.skip': 'POMIŃ',
    'contract.label': 'KONTRAKT',
    'hud.tokens': 'ŻETONY',
    'replay.title': 'POWTÓRKA',
    'replay.exit': 'WYJDŹ Z POWTÓRKI',
    'replay.speed': 'PRĘDKOŚĆ',
    'cosmetics.title': 'SZATA NEONÓW',
    'cosmetics.close': 'WRÓĆ DO MENU',
  },
  en: {
    'menu.start': 'START GAME',
    'menu.mode': 'GAME MODE',
    'menu.mode.roguelite': 'ROGUELITE',
    'menu.mode.daily': 'DAILY RUN',
    'menu.mode.classic': 'CLASSIC ARCADE',
    'menu.mode.bossrush': 'BOSS RUSH',
    'menu.seed': 'SEED CODE',
    'menu.seedPlaceholder': 'e.g. NEON2026',
    'menu.seedRandom': 'RANDOM',
    'menu.weekly': 'WEEKLY',
    'menu.ascension': 'ASCENSION',
    'menu.character': 'STARTER CAPSULE',
    'menu.requires': 'NEEDS',
    'menu.brief.classic': '3 lives • 4 ghosts • 28×31 board • top-10 ranking',
    'menu.brief.bossrush': 'Bosses & mini-bosses only • time • score',
    'menu.dailyUsed': 'Today\'s daily run has already been played.',
    'menu.tutorial': 'TUTORIAL',
    'menu.achievements': 'ACHIEVEMENTS',
    'menu.stats': 'STATISTICS',
    'menu.settings': 'SETTINGS',
    'menu.replay': 'LAST REPLAY',
    'menu.cosmetics': 'NEON WARDROBE',
    'menu.sparks': 'SPARKS',
    'menu.how': 'HOW TO PLAY?',
    'pause.title': 'PAUSED',
    'pause.resume': 'RESUME',
    'pause.restart': 'RESTART',
    'pause.menu': 'MENU',
    'pause.settings': 'SETTINGS',
    'upgrade.title': 'CHOOSE AN AUGMENT',
    'upgrade.shop': 'VENDING MACHINE',
    'upgrade.freeReroll': 'FREE REROLL',
    'upgrade.recycle': 'RECYCLE',
    'upgrade.doublePick': 'DOUBLE PICK',
    'upgrade.pact': 'PACT',
    'upgrade.pactAccept': 'ACCEPT PACT',
    'upgrade.pactDecline': 'DECLINE',
    'gameover.title': 'GAME OVER',
    'gameover.again': 'PLAY AGAIN',
    'gameover.menu': 'MENU',
    'gameover.share': 'SCORE CARD PNG',
    'gameover.replaySave': 'SAVE REPLAY',
    'shop.title': 'VENDING MACHINE',
    'shop.tokens': 'TOKENS',
    'shop.close': 'BACK TO DRAFT',
    'settings.title': 'SETTINGS',
    'settings.music': 'MUSIC',
    'settings.sfx': 'SOUND EFFECTS',
    'settings.musicOn': 'Music enabled',
    'settings.reduceFx': 'Reduce effects (motion / flashes)',
    'settings.vibration': 'Vibration on phone',
    'settings.touchSwap': 'Swap touch control sides (D-pad on the right)',
    'deck.coin': 'INSERT COIN',
    'draft.owned': 'OWNED AUGMENTS',
    'draft.ownedEmpty': 'None yet — pick your first augment after this wave.',
    'draft.synergies': 'SYNERGIES',
    'settings.highContrast': 'High contrast',
    'settings.bigHud': 'Bigger HUD font',
    'settings.language': 'Language',
    'settings.keys': 'KEY REMAP',
    'settings.export': 'EXPORT SAVE (JSON)',
    'settings.import': 'IMPORT SAVE',
    'settings.reset': 'RESET SAVE',
    'settings.close': 'CLOSE',
    'achievements.title': 'ACHIEVEMENTS',
    'stats.title': 'STATISTICS & HISTORY',
    'tutorial.next': 'NEXT',
    'tutorial.skip': 'SKIP',
    'contract.label': 'CONTRACT',
    'hud.tokens': 'TOKENS',
    'replay.title': 'REPLAY',
    'replay.exit': 'EXIT REPLAY',
    'replay.speed': 'SPEED',
    'cosmetics.title': 'NEON WARDROBE',
    'cosmetics.close': 'BACK TO MENU',
  },
});

export const UI_TEXT_SELECTORS = Object.freeze({
  '#btnStart .btn-label': 'menu.start',
  '#btnHow .btn-label': 'menu.how',
  '#btnResume .btn-label': 'pause.resume',
  '#btnRestartPause .btn-label': 'pause.restart',
  '#btnMenuPause .btn-label': 'pause.menu',
  '#btnPlayAgain .btn-label': 'gameover.again',
  '#btnMenuGameover .btn-label': 'gameover.menu',
  '#upgradeTitle': 'upgrade.title',
  '#shopTitle': 'shop.title',
  '#shopClose': 'shop.close',
  '#settingsTitle': 'settings.title',
  '#achievementsTitle': 'achievements.title',
  '#statsTitle': 'stats.title',
});

export function normalizeLang(lang) {
  return LANGUAGES.includes(lang) ? lang : 'pl';
}

export function translate(lang, key, fallback) {
  const l = normalizeLang(lang);
  const table = STRINGS[l] || STRINGS.pl;
  if (Object.prototype.hasOwnProperty.call(table, key)) return table[key];
  if (Object.prototype.hasOwnProperty.call(STRINGS.pl, key)) return STRINGS.pl[key];
  return fallback !== undefined ? fallback : key;
}

export function makeTranslator(lang) {
  const l = normalizeLang(lang);
  return (key, fallback) => translate(l, key, fallback);
}

export function listKeys() {
  return Object.keys(STRINGS.pl);
}

/** Language-aware number formatting used by the UI. */
export function formatNumberLang(value, lang = 'pl') {
  const n = Math.round(Number(value) || 0);
  try {
    return n.toLocaleString(normalizeLang(lang) === 'en' ? 'en-US' : 'pl-PL');
  } catch {
    return String(n);
  }
}
