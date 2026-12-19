// NEON CHOMP — presentation layer: wires the deterministic engine to the
// canvas renderer, synthesiser, HUD, overlays, input and persistent records.
import { Game } from './engine.js';
import { Renderer } from './renderer.js';
import { FX } from './fx.js';
import { Synth } from './audio.js';
import {
  UPGRADES,
  EVOLUTION_LIST,
  RARITIES,
  activeSynergies,
  synergyHints,
  getCardSynergyPreview,
  SYNERGIES,
  upgradeDescription,
} from './upgrades.js';
import { FRUIT_TIERS, getBiome, getCycle } from './biomes.js';
import { getMutator } from './mutators.js';
import { getMazeRings } from './maze.js';
import { FRUIT_DURATION, VICTORY_LEVEL, GHOST_DEFS, isBossLevel, isMiniBossLevel, getBossInfo } from './constants.js';
import { HAZARD_TYPES } from './hazards.js';
import {
  normalizeSave,
  defaultSave,
  exportSave,
  importSave,
  CHARACTERS,
  CHARACTER_IDS,
  getCharacter,
  refreshUnlockedCharacters,
  ACHIEVEMENTS,
  isAchievementUnlocked,
  achievementProgress,
  getAchievementProgress,
  evaluateAchievements,
  addHistoryEntry,
  recordClassicScore,
  computeDailyStreak,
  recordWeeklyRun,
  recordCodexProgress,
  getCodexSummary,
  getCodexCount,
  evaluateBounties,
  getCapsuleMasteryCount,
  computeHistoryStats,
  recordRunStats,
  computeRunSparks,
  MODE_STAT_IDS,
  CHAR_STAT_IDS,
  KEY_ACTIONS,
  DEFAULT_KEYS,
} from './meta.js';
import {
  COSMETICS,
  COSMETIC_CATEGORIES,
  getCosmetic,
  cosmeticsByCategory,
  ownCosmetic,
  buyCosmetic,
  equipCosmetic,
  normalizeCosmetics,
} from './cosmetics.js';
import { getEvent, choiceAvailability } from './events.js';
import {
  clamp01,
  formatMult,
  formatClock,
  hexToRgb,
  escapeHtml,
  escapeAttr,
  formatKeyCodeText,
} from './ui/format.js';
import { tutorialSteps, tutorialStepAt } from './ui/tutorial.js';
import {
  eventKickerText,
  eventChoiceViews,
  eventResolutionText,
  eventResolutionTag,
} from './ui/event-view.js';
import {
  cosmeticCategoryLabel,
  cosmeticActionState,
  cosmeticSparksLine,
  cosmeticStateText,
} from './ui/cosmetics-view.js';
import { usageRows, usageSummaryText, weeklyHistoryRows, dailyStreakSummary, codexSummaryRows, codexGridItems } from './ui/stats-view.js';
import { hasAffordableCosmetic, buildPostRunGoals, bountyCardViews } from './ui/retention-view.js';
import {
  MODE_IDS,
  MODE_DEFS,
  ASCENSION_DEFS,
  ASCENSION_MAX,
  getAscension,
  clampAscension,
  clampAscensionToUnlocked,
  highestAscensionFor,
  isAscensionUnlocked,
  nextAscensionUnlock,
  ascensionUnlockRequirement,
  randomSeedCode,
  dailySeed,
  weeklySeed,
  weeklyMedalForScore,
  getWeeklyChallenge,
  dateKeyUTC,
  displaySeed,
  normalizeMode,
  normalizeSeed,
} from './modes.js';
import { SHOP_ITEMS, getShopItem, shopCost } from './shop.js';
import { contractProgressLabel } from './contracts.js';
import { ABILITY_IDS, ABILITY_DEFS, abilityDef, chargeLabel, findPowerCombo, getPowerComboPreview } from './abilities.js';
import { CURSES, ELITE_CURSES, getCurse } from './pacts.js';
import {
  createRecording,
  sanitizeInput,
  normalizeReplay,
  serializeReplay,
  finalizeRecording,
  replaySummary,
  REPLAY_MAX_INPUTS,
} from './replay.js';
import { UI_TEXT_SELECTORS, translate, normalizeLang, formatNumberLang } from './i18n.js';
import { snapshotPad, edgePadActions, pickActivePad, vibrate } from './gamepad.js';
import { buildShareCardData, drawShareCard, SHARECARD_WIDTH, SHARECARD_HEIGHT } from './sharecard.js';
import { PWA_CACHE_NAME, canRegisterServiceWorker, installPwaHead, registerServiceWorker } from './pwa.js';

const $ = (id) => document.getElementById(id);

const E = {
  app: $('app'),
  canvas: $('gameCanvas'),
  menuOverlay: $('menuOverlay'),
  pauseOverlay: $('pauseOverlay'),
  upgradeOverlay: $('upgradeOverlay'),
  gameoverOverlay: $('gameoverOverlay'),
  helpOverlay: $('helpOverlay'),
  shopOverlay: $('shopOverlay'),
  settingsOverlay: $('settingsOverlay'),
  achievementsOverlay: $('achievementsOverlay'),
  statsOverlay: $('statsOverlay'),
  tutorialOverlay: $('tutorialOverlay'),
  confirmOverlay: $('confirmOverlay'),
  replayOverlay: $('replayOverlay'),
  eventOverlay: $('eventOverlay'),
  cosmeticsOverlay: $('cosmeticsOverlay'),
  victoryOverlay: $('victoryOverlay'),
  srAnnouncer: $('srAnnouncer'),

  eventKicker: $('eventKicker'),
  eventTitle: $('eventTitle'),
  eventDesc: $('eventDesc'),
  eventIconUse: $('eventIconUse'),
  eventChoices: $('eventChoices'),

  cosmeticsTitle: $('cosmeticsTitle'),
  cosmeticsSparks: $('cosmeticsSparks'),
  cosmeticsGrid: $('cosmeticsGrid'),
  btnCloseCosmetics: $('btnCloseCosmetics'),

  uiScore: $('uiScore'),
  uiBest: $('uiBest'),
  uiLives: $('uiLives'),
  uiMenuBest: $('uiMenuBest'),
  uiMenuProgress: $('uiMenuProgress'),
  uiMenuSparks: $('uiMenuSparks'),
  uiMenuStreak: $('uiMenuStreak'),

  btnSound: $('btnSound'),
  soundIconUse: $('soundIconUse'),
  btnHelp: $('btnHelp'),
  btnPause: $('btnPause'),
  pauseIconUse: $('pauseIconUse'),
  btnFullscreen: $('btnFullscreen'),

  frenzyCard: $('frenzyCard'),
  frenzyButton: $('frenzyButton'),
  uiFrenzyRing: $('uiFrenzyRing'),
  uiFrenzyPct: $('uiFrenzyPct'),
  uiFrenzySub: $('uiFrenzySub'),
  uiFrenzyMult: $('uiFrenzyMult'),
  uiFrenzyHint: $('uiFrenzyHint'),
  uiFrenzyKey: $('uiFrenzyKey'),
  uiFrenzyCharges: $('uiFrenzyCharges'),

  abilitiesCard: $('abilitiesCard'),
  uiTokens: $('uiTokens'),
  abilityRow: $('abilityRow'),
  uiPowerCombo: $('uiPowerCombo'),
  touchAbilities: $('touchAbilities'),

  uiComboPips: $('uiComboPips'),
  uiCombo: $('uiCombo'),
  uiPowerLabel: $('uiPowerLabel'),
  uiPowerTime: $('uiPowerTime'),
  uiPowerBar: $('uiPowerBar'),
  uiPowerFill: $('uiPowerFill'),
  uiComboHint: $('uiComboHint'),
  uiEffects: $('uiEffects'),

  uiWaveTip: $('uiWaveTip'),
  mWave: $('mWave'),
  mFrenzy: $('mFrenzy'),
  mCombo: $('mCombo'),
  btnTouchFrenzy: $('btnTouchFrenzy'),
  touchFrenzyPct: $('touchFrenzyPct'),
  btnTouchPause: $('btnTouchPause'),

  menuModes: $('menuModes'),
  menuModeDesc: $('menuModeDesc'),
  seedInput: $('seedInput'),
  btnSeedRandom: $('btnSeedRandom'),
  btnWeekly: $('btnWeekly'),
  ascSelect: $('ascSelect'),
  ascDesc: $('ascDesc'),
  characterList: $('characterList'),
  characterDetail: $('characterDetail'),
  menuModeNote: $('menuModeNote'),
  menuMessage: $('menuMessage'),

  btnStart: $('btnStart'),
  btnContinue: $('btnContinue'),
  btnCosmetics: $('btnCosmetics'),
  btnHow: $('btnHow'),
  btnTutorial: $('btnTutorial'),
  btnAchievements: $('btnAchievements'),
  btnStats: $('btnStats'),
  btnSettings: $('btnSettings'),
  btnReplay: $('btnReplay'),
  btnResume: $('btnResume'),
  btnHelpPause: $('btnHelpPause'),
  btnSettingsPause: $('btnSettingsPause'),
  btnRestartPause: $('btnRestartPause'),
  btnMenuPause: $('btnMenuPause'),
  btnPlayAgain: $('btnPlayAgain'),
  btnRetrySeed: $('btnRetrySeed'),
  btnMenuGameover: $('btnMenuGameover'),
  btnShareCard: $('btnShareCard'),
  btnSaveReplay: $('btnSaveReplay'),
  btnCloseHelp: $('btnCloseHelp'),

  pauseWave: $('pauseWave'),
  pauseScore: $('pauseScore'),
  pauseFrenzy: $('pauseFrenzy'),
  pauseSeed: $('pauseSeed'),

  upgradeKicker: $('upgradeKicker'),
  upgradeTitle: $('upgradeTitle'),
  upgradeSub: $('upgradeSub'),
  upgradeBonus: $('upgradeBonus'),
  upgradeCards: $('upgradeCards'),
  ownedList: $('ownedList'),
  ownedSynergies: $('ownedSynergies'),
  pactPanel: $('pactPanel'),
  pactAugmentName: $('pactAugmentName'),
  pactAugmentDesc: $('pactAugmentDesc'),
  pactCurseName: $('pactCurseName'),
  pactCurseDesc: $('pactCurseDesc'),
  btnPactAccept: $('btnPactAccept'),
  btnPactDecline: $('btnPactDecline'),
  draftTools: $('draftTools'),
  draftTokens: $('draftTokens'),
  btnShop: $('btnShop'),
  btnFreeReroll: $('btnFreeReroll'),
  btnRecycle: $('btnRecycle'),
  btnDoublePickLife: $('btnDoublePickLife'),
  btnDoublePickTokens: $('btnDoublePickTokens'),
  upgradeFootBar: $('upgradeFootBar'),

  shopTitle: $('shopTitle'),
  shopTokens: $('shopTokens'),
  shopNotice: $('shopNotice'),
  shopItems: $('shopItems'),
  shopLoan: $('shopLoan'),
  shopClose: $('shopClose'),

  gameoverKicker: $('gameoverKicker'),
  gameoverBadge: $('gameoverBadge'),
  gameoverTitle: $('gameoverTitle'),
  gameoverScore: $('gameoverScore'),
  gameoverRecord: $('gameoverRecord'),
  gameoverMeta: $('gameoverMeta'),
  gameoverGrid: $('gameoverGrid'),
  gameoverGoals: $('gameoverGoals'),
  gameoverSparks: $('gameoverSparks'),
  gameoverAugments: $('gameoverAugments'),

  victoryKicker: $('victoryKicker'),
  victoryBadge: $('victoryBadge'),
  victoryTitle: $('victoryTitle'),
  victoryText: $('victoryText'),
  victoryUnlock: $('victoryUnlock'),
  victoryGrid: $('victoryGrid'),
  btnVictoryContinue: $('btnVictoryContinue'),
  btnVictoryEnd: $('btnVictoryEnd'),

  settingsTitle: $('settingsTitle'),
  btnCloseSettings: $('btnCloseSettings'),
  setMusicVol: $('setMusicVol'),
  setMusicVolVal: $('setMusicVolVal'),
  setSfxVol: $('setSfxVol'),
  setSfxVolVal: $('setSfxVolVal'),
  setMusicOn: $('setMusicOn'),
  setReduceFx: $('setReduceFx'),
  setHighContrast: $('setHighContrast'),
  setBigHud: $('setBigHud'),
  setColorblind: $('setColorblind'),
  setUiScale: $('setUiScale'),
  setVibration: $('setVibration'),
  setTouchSwap: $('setTouchSwap'),
  setLang: $('setLang'),
  keyRemap: $('keyRemap'),
  keyRemapHint: $('keyRemapHint'),
  btnExportSave: $('btnExportSave'),
  btnImportSave: $('btnImportSave'),
  btnResetSave: $('btnResetSave'),
  importFile: $('importFile'),
  settingsNote: $('settingsNote'),
  settingsVersion: $('settingsVersion'),
  btnCloseSettingsBottom: $('btnCloseSettingsBottom'),

  achievementsTitle: $('achievementsTitle'),
  achievementsProgress: $('achievementsProgress'),
  achievementsSparks: $('achievementsSparks'),
  btnCloseAchievements: $('btnCloseAchievements'),
  achievementsBounties: $('achievementsBounties'),
  achievementsList: $('achievementsList'),

  statsTitle: $('statsTitle'),
  btnCloseStats: $('btnCloseStats'),
  statsSummary: $('statsSummary'),
  statsHistory: $('statsHistory'),
  statsClassic: $('statsClassic'),
  statsDaily: $('statsDaily'),
  statsWeekly: $('statsWeekly'),
  statsCodex: $('statsCodex'),
  statsModes: $('statsModes'),
  statsChars: $('statsChars'),

  tutorialStep: $('tutorialStep'),
  tutorialTitle: $('tutorialTitle'),
  tutorialText: $('tutorialText'),
  tutorialDots: $('tutorialDots'),
  btnTutorialNext: $('btnTutorialNext'),
  btnTutorialSkip: $('btnTutorialSkip'),

  confirmTitle: $('confirmTitle'),
  confirmText: $('confirmText'),
  btnConfirmYes: $('btnConfirmYes'),
  btnConfirmCancel: $('btnConfirmCancel'),

  replayTitle: $('replayTitle'),
  replayInfo: $('replayInfo'),
  btnReplaySpeed: $('btnReplaySpeed'),
  replaySpeedLabel: $('replaySpeedLabel'),
  btnReplayExit: $('btnReplayExit'),

  uiCycle: $('uiCycle'),
  uiWave: $('uiWave'),
  uiBiome: $('uiBiome'),
  uiBiomeTag: $('uiBiomeTag'),
  uiDots: $('uiDots'),
  uiWaveFill: $('uiWaveFill'),

  contractCard: $('contractCard'),
  uiContractReward: $('uiContractReward'),
  uiContractIcon: $('uiContractIcon'),
  uiContractIconUse: $('uiContractIconUse'),
  uiContractName: $('uiContractName'),
  uiContractDesc: $('uiContractDesc'),
  uiContractProgress: $('uiContractProgress'),
  uiContractFill: $('uiContractFill'),

  cursesCard: $('cursesCard'),
  uiCurseCount: $('uiCurseCount'),
  uiCurses: $('uiCurses'),

  uiFruitCard: $('uiFruitCard'),
  uiFruitStatus: $('uiFruitStatus'),
  uiFruitGem: $('uiFruitGem'),
  uiFruitName: $('uiFruitName'),
  uiFruitValue: $('uiFruitValue'),
  uiFruitFill: $('uiFruitFill'),
  uiFruitHint: $('uiFruitHint'),

  uiAugCount: $('uiAugCount'),
  uiAugments: $('uiAugments'),
  uiSynCount: $('uiSynCount'),
  uiSynergies: $('uiSynergies'),

  uiMazeInfo: $('uiMazeInfo'),
  uiSeed: $('uiSeed'),
  uiMutator: $('uiMutator'),
  uiMutatorName: $('uiMutatorName'),
  uiMutatorDesc: $('uiMutatorDesc'),
  uiFruitEffect: $('uiFruitEffect'),
  uiBossHud: $('uiBossHud'),
  uiBossKicker: $('uiBossKicker'),
  uiBossName: $('uiBossName'),
  uiBossPips: $('uiBossPips'),
};

// ---------------------------------------------------------------------------
// Persistent records
// ---------------------------------------------------------------------------
const SAVE_KEY = 'neon-chomp-save-v1';

function loadSave() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    const clean = normalizeSave(raw);
    refreshUnlockedCharacters(clean);
    return clean;
  } catch {
    // Storage can be blocked (private mode, file://) — defaults are fine.
    return defaultSave();
  }
}

const save = loadSave();

function persistSave() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Ignore quota / disabled storage.
  }
}

// ---------------------------------------------------------------------------
// Core objects + UI state
// ---------------------------------------------------------------------------
let game = new Game();
const renderer = new Renderer(E.canvas);
const fx = new FX();
const synth = new Synth();

const prefersReducedMotion = !!(
  window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
);
let lastFrame = performance.now();

const ui = {
  overlay: 'menu',
  helpOpen: false,
  helpPausedByUs: false,
  helpReturnFocus: null,
  draftInfo: null,
  picking: false,
  pendingUpgradeAt: 0,
  fruitOutcome: null,
  biomeId: null,
  recordAtRunStart: save.bestScore,
  livesCache: -1,
  effectsSig: '',
  augSig: '',
  fruitTierCache: -1,
  comboPipKey: '',
  announcerTimer: 0,
  synSig: '',
  bossSig: '',
  mutatorId: null,
  ringOffset: null,
  frenzyAria: '',
  mutatorHidden: null,
  mFrenzyChip: undefined,
  mComboChip: undefined,
  reduceFx: prefersReducedMotion,
  // v1.1 state
  mode: 'roguelite',
  character: save.character || 'classic',
  ascension: 0,
  ascPreview: null,
  victoryInfo: null,
  currentSetup: null,
  recording: null,
  replay: { active: false, rec: null, index: 0, speed: 1, time: 0, finished: false },
  recycleMode: false,
  panelReturn: 'menu',
  settingsReturn: 'menu',
  confirmReturn: 'menu',
  confirmAction: null,
  remapAction: null,
  remapMessage: '',
  tutorialIndex: 0,
  tutorialReturn: 'menu',
  padState: { edges: {} },
  abilitiesSig: '',
  contractSig: '',
  cursesSig: '',
  tokensCache: -1,
  seedCache: '',
  bossKickerCache: '',
  tokensSpentSynced: 0,
  lastClassicRank: -1,
  cycleClearedThisRun: false,
  replayJustFinished: false,
  menuMessageText: '',
  hitstopTimer: 0,
  lastCodexAdded: 0,
  pendingPowerSwap: null,
  _equippedKey: null,
  waveTipTimer: 0,
  waveTipShown: { start: false, frenzy: false },
};

function toS(x, y) {
  return renderer.w2s(x, y);
}

const OVERLAY_KEYS = [
  'menu',
  'pause',
  'upgrade',
  'gameover',
  'victory',
  'shop',
  'settings',
  'achievements',
  'stats',
  'tutorial',
  'confirm',
  'event',
  'cosmetics',
];
const overlayEls = {
  menu: E.menuOverlay,
  pause: E.pauseOverlay,
  upgrade: E.upgradeOverlay,
  gameover: E.gameoverOverlay,
  victory: E.victoryOverlay,
  shop: E.shopOverlay,
  settings: E.settingsOverlay,
  achievements: E.achievementsOverlay,
  stats: E.statsOverlay,
  tutorial: E.tutorialOverlay,
  confirm: E.confirmOverlay,
  event: E.eventOverlay,
  cosmetics: E.cosmeticsOverlay,
};
const overlayPrimary = {
  menu: E.btnStart,
  pause: E.btnResume,
  upgrade: null,
  gameover: E.btnPlayAgain,
  victory: E.btnVictoryContinue,
  shop: E.shopClose,
  settings: E.btnCloseSettings,
  achievements: E.btnCloseAchievements,
  stats: E.btnCloseStats,
  tutorial: E.btnTutorialNext,
  confirm: E.btnConfirmCancel,
  event: null,
  cosmetics: E.btnCloseCosmetics,
};

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------
const lang = () => normalizeLang(save.settings && save.settings.lang);
const tr = (key, fallback) => translate(lang(), key, fallback);

function formatNumber(value) {
  try {
    return formatNumberLang(value, lang());
  } catch {
    return String(Math.round(Number(value) || 0));
  }
}

const formatTime = formatClock;
const formatKeyCode = (code) => formatKeyCodeText(code, lang());

function setText(node, value) {
  if (node && node.textContent !== value) node.textContent = value;
}

function setWidth(node, pct) {
  if (!node) return;
  const clamped = Math.max(0, Math.min(100, pct));
  const scale = Math.round((clamped / 100) * 200) / 200;
  if (node._lastScaleX === scale) return;
  node._lastScaleX = scale;
  node.style.transform = `scaleX(${scale})`;
}

function setVar(node, name, value) {
  if (!node) return;
  if (node.style.getPropertyValue(name) !== value) node.style.setProperty(name, value);
}

function announce(message) {
  if (!E.srAnnouncer) return;
  window.clearTimeout(ui.announcerTimer);
  ui.announcerTimer = window.setTimeout(() => {
    E.srAnnouncer.textContent = message;
  }, 30);
}

function focusElement(node) {
  if (!node) return;
  try {
    node.focus({ preventScroll: true });
  } catch {
    try {
      node.focus();
    } catch {
      // ignore
    }
  }
}

function blurActive() {
  const active = document.activeElement;
  if (active && active !== document.body && typeof active.blur === 'function') active.blur();
}

function canPauseNow() {
  if (ui.replay.active) return false;
  return ['ready', 'playing', 'dying'].includes(game.state);
}

function isRunLive() {
  return ['ready', 'playing', 'dying', 'levelclear'].includes(game.state);
}

function isReducedFx() {
  return !!ui.reduceFx;
}

function modeLabel(id) {
  return tr(`menu.mode.${id}`, MODE_DEFS[id]?.name || id);
}

const MODE_DESC_EN = {
  roguelite: 'Full run: augments, vending machine, pacts, bosses and endless waves.',
  daily: 'The same seed for everyone for the whole UTC day. One attempt per day.',
  classic: 'No augments or twists: 3 lives, 4 ghosts, classic board and a top-10 ranking.',
  bossrush: 'Boss and mini-boss fights only. Time and score are what counts.',
};

function modeDesc(id) {
  if (lang() === 'en' && MODE_DESC_EN[id]) return MODE_DESC_EN[id];
  return MODE_DEFS[id]?.desc || '';
}

const KEY_LABELS_EN = {
  up: 'Up',
  down: 'Down',
  left: 'Left',
  right: 'Right',
  frenzy: 'Neon Frenzy',
  dash: 'Dash',
  bomb: 'Bomb',
  freeze: 'Freeze',
};

function keyActionLabel(action) {
  return lang() === 'en' ? KEY_LABELS_EN[action.id] || action.label : action.label;
}

function downloadBlob(blob, filename) {
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Settings, language, key remap
// ---------------------------------------------------------------------------
const KEY_REMAP_TEXT = {
  pl: {
    hint: 'Kliknij przycisk akcji, a potem naciśnij nowy klawisz. Esc anuluje. Akcje nie mogą mieć zdublowanych klawiszy.',
    listening: 'Naciśnij nowy klawisz dla akcji',
    cancel: 'Esc anuluje.',
    duplicate: 'Ten klawisz jest już przypisany do akcji',
    saved: 'Klawisz zapisany.',
  },
  en: {
    hint: 'Click an action button, then press a new key. Esc cancels. Actions cannot share a key.',
    listening: 'Press a new key for',
    cancel: 'Esc cancels.',
    duplicate: 'That key is already assigned to',
    saved: 'Key saved.',
  },
};

function applySettings() {
  const s = save.settings;
  if (!s) return;
  synth.setMuted(!!save.muted);
  synth.setVolumes({ music: s.musicVol, sfx: s.sfxVol });
  synth.setMusicEnabled(!!s.musicOn);
  ui.reduceFx = prefersReducedMotion || !!s.reduceFx;
  const body = document.body;
  body.classList.toggle('high-contrast', !!s.highContrast);
  body.classList.toggle('big-hud', !!s.bigHud);
  body.classList.toggle('touch-swap', !!s.touchSwap);
  body.classList.toggle('reduce-fx', !!ui.reduceFx);
  if (E.setMusicVol) E.setMusicVol.value = String(s.musicVol);
  if (E.setMusicVolVal) E.setMusicVolVal.textContent = `${Math.round(s.musicVol * 100)}%`;
  if (E.setSfxVol) E.setSfxVol.value = String(s.sfxVol);
  if (E.setSfxVolVal) E.setSfxVolVal.textContent = `${Math.round(s.sfxVol * 100)}%`;
  if (E.setMusicOn) E.setMusicOn.checked = !!s.musicOn;
  if (E.setReduceFx) E.setReduceFx.checked = !!s.reduceFx;
  if (E.setHighContrast) E.setHighContrast.checked = !!s.highContrast;
  if (E.setBigHud) E.setBigHud.checked = !!s.bigHud;
  if (E.setColorblind) E.setColorblind.value = s.colorblind || 'off';
  if (E.setUiScale) E.setUiScale.value = String(s.uiScale || 100);
  document.documentElement.dataset.uiScale = String(s.uiScale || 100);
  if (typeof renderer !== 'undefined' && renderer && typeof renderer.setColorblind === 'function') {
    renderer.setColorblind(s.colorblind || 'off');
  }
  if (E.setVibration) E.setVibration.checked = !!s.vibration;
  if (E.setTouchSwap) E.setTouchSwap.checked = !!s.touchSwap;
  if (E.setLang) E.setLang.value = normalizeLang(s.lang);
  applyCosmetics();
  applySoundUI();
  applyLanguage(s.lang);
}

function applyLanguage(nextLang) {
  const code = normalizeLang(nextLang);
  document.documentElement.lang = code;
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    const key = node.getAttribute('data-i18n');
    if (!key) return;
    const value = translate(code, key, node.textContent);
    if (node.textContent !== value) node.textContent = value;
  });
  document.querySelectorAll('[data-i18n-ph]').forEach((node) => {
    const key = node.getAttribute('data-i18n-ph');
    if (!key) return;
    const value = translate(code, key, node.getAttribute('placeholder') || '');
    if (node.getAttribute('placeholder') !== value) node.setAttribute('placeholder', value);
  });
  for (const [selector, key] of Object.entries(UI_TEXT_SELECTORS)) {
    const node = document.querySelector(selector);
    if (!node) continue;
    const value = translate(code, key, node.textContent);
    if (node.textContent !== value) node.textContent = value;
  }
  setText(E.btnTutorialNext, translate(code, 'tutorial.next', 'DALEJ'));
  setText(E.btnTutorialSkip, translate(code, 'tutorial.skip', 'POMIŃ'));
  setText(E.replayTitle, translate(code, 'replay.title', 'POWTÓRKA'));
  setText(E.btnConfirmYes, code === 'en' ? 'YES' : 'TAK');
  setText(E.btnConfirmCancel, code === 'en' ? 'CANCEL' : 'ANULUJ');
  setText(E.uiFrenzyKey, formatKeyCode(save.settings.keys.frenzy));
  renderKeyRemap();
  refreshMenu();
  if (ui.overlay === 'shop') renderShop();
  if (ui.overlay === 'upgrade' && ui.draftInfo) buildUpgradeCards(ui.draftInfo);
  if (ui.overlay === 'achievements') renderAchievements();
  if (ui.overlay === 'stats') renderStats();
  if (ui.overlay === 'tutorial') renderTutorial();
  if (ui.overlay === 'cosmetics') renderCosmetics();
  if (ui.overlay === 'event' && game.eventOffer) renderEventOverlay();
  if (ui.overlay === 'settings') {
    setText(E.settingsTitle, translate(code, 'settings.title', 'USTAWIENIA'));
  }
}

const KEY_HINT_DEFAULT = () => {
  const t = KEY_REMAP_TEXT[lang()] || KEY_REMAP_TEXT.pl;
  return t.hint;
};

function renderKeyRemap() {
  if (!E.keyRemap) return;
  const keys = (save.settings && save.settings.keys) || DEFAULT_KEYS;
  const t = KEY_REMAP_TEXT[lang()] || KEY_REMAP_TEXT.pl;
  E.keyRemap.innerHTML = KEY_ACTIONS.map((action) => {
    const listening = ui.remapAction === action.id;
    const code = keys[action.id] || DEFAULT_KEYS[action.id];
    const label = keyActionLabel(action);
    return `
      <div class="key-remap-row">
        <span class="key-remap-label">${escapeHtml(label)}</span>
        <button type="button" class="btn btn-chip btn-sm key-remap-btn${listening ? ' is-listening' : ''}" data-remap-action="${escapeAttr(action.id)}" aria-label="${escapeAttr(`${label}: ${formatKeyCode(code)}`)}">
          ${listening ? '…' : escapeHtml(formatKeyCode(code))}
        </button>
      </div>`;
  }).join('');
  E.keyRemap.querySelectorAll('.key-remap-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.remapAction = btn.dataset.remapAction;
      ui.remapMessage = '';
      renderKeyRemap();
      const active = E.keyRemap.querySelector('.key-remap-btn.is-listening');
      if (active) focusElement(active);
      synth.ensure();
      synth.sfxUI();
      announce(t.listening);
    });
  });
  if (E.keyRemapHint) {
    let text = KEY_HINT_DEFAULT();
    if (ui.remapMessage) {
      text = ui.remapMessage;
    } else if (ui.remapAction) {
      const action = KEY_ACTIONS.find((a) => a.id === ui.remapAction);
      text = `${t.listening}: ${keyActionLabel(action || { id: '', label: '' })}. ${t.cancel}`;
    }
    E.keyRemapHint.textContent = text;
  }
}

// ---------------------------------------------------------------------------
// Biome theming, sound, fullscreen
// ---------------------------------------------------------------------------
function applyCosmetics() {
  const clean = normalizeCosmetics(save.ownedCosmetics, save.equipped);
  save.ownedCosmetics = clean.owned;
  save.equipped = clean.equipped;
  const palette = getCosmetic(clean.equipped.palette) || getCosmetic('default');
  const frame = getCosmetic(clean.equipped.frame) || getCosmetic('frame-default');
  const theme = getCosmetic(clean.equipped.theme) || getCosmetic('theme-default');
  const root = document.documentElement;
  const swatch = (palette && palette.swatch) || ['#ffe14a', '#3ff2ff'];
  root.style.setProperty('--cosmetic-accent', swatch[0]);
  root.style.setProperty('--cosmetic-accent-rgb', hexToRgb(swatch[0]));
  root.style.setProperty('--cosmetic-accent2', swatch[1] || swatch[0]);
  root.style.setProperty('--cosmetic-accent2-rgb', hexToRgb(swatch[1] || swatch[0]));
  document.body.dataset.cosmeticPalette = palette ? palette.id : 'default';
  document.body.dataset.cosmeticFrame = frame ? frame.id : 'frame-default';
  document.body.dataset.cosmeticTheme = theme ? theme.id : 'theme-default';
  if (typeof renderer !== 'undefined' && renderer && typeof renderer.setCosmetics === 'function') {
    renderer.setCosmetics(clean.equipped);
  }
}

function applyBiome(biome, force = false) {
  if (!force && ui.biomeId === biome.id) return;
  ui.biomeId = biome.id;
  const root = document.documentElement;
  root.style.setProperty('--accent', biome.accent);
  root.style.setProperty('--accent-rgb', biome.accentRgb);
  root.style.setProperty('--accent2', biome.accent2);
  root.style.setProperty('--accent2-rgb', biome.accent2Rgb);
  document.body.dataset.biome = biome.id;
}

function applySoundUI() {
  const en = lang() === 'en';
  E.soundIconUse.setAttribute('href', save.muted ? '#i-mute' : '#i-sound');
  E.btnSound.setAttribute('aria-label', save.muted ? (en ? 'Turn sound on' : 'Włącz dźwięk') : (en ? 'Mute sound' : 'Wycisz dźwięk'));
  E.btnSound.setAttribute('aria-pressed', String(save.muted));
  E.btnSound.title = save.muted ? (en ? 'Sound off (M)' : 'Dźwięk wyłączony (M)') : (en ? 'Sound on (M)' : 'Dźwięk włączony (M)');
  E.btnSound.classList.toggle('is-muted', save.muted);
}

function toggleSound() {
  synth.ensure();
  save.muted = synth.toggleMuted();
  applySoundUI();
  persistSave();
  if (!save.muted) synth.sfxUI();
  const en = lang() === 'en';
  announce(save.muted ? (en ? 'Sound muted.' : 'Dźwięk wyciszony.') : (en ? 'Sound on.' : 'Dźwięk włączony.'));
}

async function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) {
      if (!document.documentElement.requestFullscreen) return;
      await document.documentElement.requestFullscreen();
    } else if (document.exitFullscreen) {
      await document.exitFullscreen();
    }
  } catch {
    // Fullscreen may be denied by the browser; nothing else to do.
  }
}

function applyFullscreenUI() {
  const on = !!document.fullscreenElement;
  E.btnFullscreen.setAttribute('aria-label', on ? 'Wyjdź z pełnego ekranu' : 'Pełny ekran');
  E.btnFullscreen.title = on ? 'Wyjdź z pełnego ekranu (F)' : 'Pełny ekran (F)';
  E.btnFullscreen.classList.toggle('is-active', on);
}

// ---------------------------------------------------------------------------
// Main menu (modes, seed, ascension, starter capsules)
// ---------------------------------------------------------------------------
function setMenuMessage(text) {
  ui.menuMessageText = text || '';
  if (!E.menuMessage) return;
  E.menuMessage.textContent = ui.menuMessageText;
  E.menuMessage.hidden = !ui.menuMessageText;
}

function renderCharacterDetail(id) {
  if (!E.characterDetail) return;
  const cid = CHARACTERS[id] ? id : 'classic';
  const c = CHARACTERS[cid];
  const unlocked = new Set(save.unlockedCharacters || ['classic']);
  const isUnlocked = unlocked.has(cid);
  const unlockAch = c.unlock ? ACHIEVEMENTS.find((a) => a.id === c.unlock) : null;
  const lockLine = isUnlocked
    ? ''
    : `<span class="character-detail-lock">${escapeHtml(`${tr('menu.requires', 'WYMAGA')}: ${unlockAch ? unlockAch.name : '—'}`)}</span>`;
  const flavorLine = isUnlocked && c.flavor
    ? `<span class="character-detail-flavor">${escapeHtml(c.flavor)}</span>`
    : '';
  E.characterDetail.style.setProperty('--char-color', c.color);
  E.characterDetail.classList.toggle('is-locked', !isUnlocked);
  E.characterDetail.innerHTML = `
    <span class="character-detail-ico" aria-hidden="true"><svg class="icon"><use href="#${c.icon}"></use></svg></span>
    <span class="character-detail-text">
      <span class="character-detail-head">
        <strong>${escapeHtml(c.title)}</strong>
        <em>${escapeHtml(c.desc)}</em>
      </span>
      ${lockLine}${flavorLine}
    </span>`;
}

// ---------------------------------------------------------------------------
// Ascension selector (progressive unlocking, hover/focus details)
// ---------------------------------------------------------------------------
function ascensionUnlockedCap() {
  return highestAscensionFor(save.ascensionUnlocked ?? 0);
}

function ascensionRequirementText(level) {
  const req = ascensionUnlockRequirement(level);
  return tr('menu.ascUnlockAt', 'Ukończ falę {wave} na poziomie {level}')
    .replace('{wave}', String(VICTORY_LEVEL))
    .replace('{level}', String(req));
}

function renderAscensionDetail(level) {
  if (!E.ascDesc) return;
  const lv = clampAscension(level);
  const asc = getAscension(lv);
  const unlocked = isAscensionUnlocked(lv, save.ascensionUnlocked ?? 0);
  const lockLine = unlocked
    ? ''
    : `<span class="asc-detail-lock"><svg class="icon icon-xs" aria-hidden="true"><use href="#i-shield"></use></svg> ${escapeHtml(
        `${tr('menu.ascLocked', 'ZABLOKOWANE')}: ${ascensionRequirementText(lv)}`,
      )}</span>`;
  E.ascDesc.classList.toggle('is-locked', !unlocked);
  E.ascDesc.innerHTML = `
    <strong class="asc-detail-title">${lv} • ${escapeHtml(asc.name)}</strong>
    <span class="asc-detail-desc">${escapeHtml(asc.desc)}</span>
    ${lockLine}`;
}

function updateAscensionChips() {
  if (!E.ascSelect) return;
  const cap = ascensionUnlockedCap();
  if (ui.ascension > cap) ui.ascension = 0;
  const selected = clampAscension(ui.ascension);
  E.ascSelect.querySelectorAll('.asc-chip').forEach((chip) => {
    const lv = clampAscension(chip.dataset.level);
    const unlocked = lv <= cap;
    const on = lv === selected;
    chip.classList.toggle('is-selected', on);
    chip.classList.toggle('is-locked', !unlocked);
    chip.setAttribute('aria-checked', on ? 'true' : 'false');
    chip.setAttribute('aria-disabled', unlocked ? 'false' : 'true');
    const name = getAscension(lv).name;
    const req = unlocked ? '' : ` • ${ascensionRequirementText(lv)}`;
    chip.setAttribute(
      'aria-label',
      `${tr('menu.ascension', 'ASCENSION')} ${lv} — ${name}${unlocked ? '' : ` (${tr('menu.ascLocked', 'ZABLOKOWANE')}${req})`}`,
    );
    chip.title = `${lv} — ${name}${req}`;
  });
}

function selectAscension(level) {
  const lv = clampAscension(level);
  const cap = ascensionUnlockedCap();
  if (lv > cap) {
    renderAscensionDetail(lv);
    setMenuMessage(`${tr('menu.ascLocked', 'ZABLOKOWANE')}: ${ascensionRequirementText(lv)}`);
    return false;
  }
  ui.ascension = lv;
  setMenuMessage('');
  updateAscensionChips();
  renderAscensionDetail(lv);
  return true;
}

function refreshMenu() {
  if (!E.menuModes) return;
  const mode = normalizeMode(ui.mode);
  E.menuModes.querySelectorAll('.mode-tab').forEach((btn) => {
    const on = btn.dataset.mode === mode;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  setText(E.menuModeDesc, modeDesc(mode));
  const seedField = E.seedInput ? E.seedInput.closest('.menu-field') : null;
  const ascField = E.ascSelect ? E.ascSelect.closest('.menu-field') : null;
  const charField = E.characterList ? E.characterList.closest('.menu-field') : null;
  const showSeed = mode === 'roguelite' || mode === 'daily' || mode === 'bossrush' || mode === 'precision' || mode === 'zen';
  const showAsc = mode === 'roguelite' || mode === 'precision';
  const showChar = mode === 'roguelite' || mode === 'daily' || mode === 'precision' || mode === 'zen';
  if (seedField) seedField.hidden = !showSeed;
  if (ascField) ascField.hidden = !showAsc;
  if (E.ascDesc) E.ascDesc.hidden = !showAsc;
  if (charField) charField.hidden = !showChar;
  if (E.btnWeekly) E.btnWeekly.hidden = mode !== 'roguelite';
  if (E.btnSeedRandom) {
    E.btnSeedRandom.hidden = !(mode === 'roguelite' || mode === 'bossrush' || mode === 'precision' || mode === 'zen');
  }
  if (E.seedInput) {
    E.seedInput.disabled = mode === 'daily';
    if (mode === 'daily') E.seedInput.value = dailySeed();
  }
  if (E.ascSelect) {
    const cap = ascensionUnlockedCap();
    if (ui.ascension > cap) ui.ascension = 0;
    updateAscensionChips();
    if (showAsc) renderAscensionDetail(ui.ascension);
  }
  // Starter capsules.
  if (E.characterList) {
    const unlocked = new Set(save.unlockedCharacters || ['classic']);
    if (!unlocked.has(ui.character)) ui.character = 'classic';
    E.characterList.innerHTML = CHARACTER_IDS.map((id) => {
      const c = CHARACTERS[id];
      const isUnlocked = unlocked.has(id);
      const selected = ui.character === id;
      const unlockAch = c.unlock ? ACHIEVEMENTS.find((a) => a.id === c.unlock) : null;
      const lockText = !isUnlocked
        ? `${tr('menu.requires', 'WYMAGA')}: ${unlockAch ? unlockAch.name : '—'}`
        : '';
      const lockNote = lockText
        ? `<span class="char-lock">${escapeHtml(lockText)}</span>`
        : '';
      const charStat = save.charStats && save.charStats[id];
      const masteryBadge = isUnlocked && charStat && charStat.wins > 0
        ? `<span class="char-mastery">★${charStat.bestAscension > 0 ? ` A${charStat.bestAscension}` : ''}</span>`
        : '';
      const aria = `${c.name} — ${c.title}: ${c.desc}${lockText ? ` (${lockText})` : ''}`;
      return `
        <span class="character-slot${isUnlocked ? '' : ' is-locked'}" data-character="${escapeAttr(id)}">
          <button type="button" class="character-card${selected ? ' is-selected' : ''}${isUnlocked ? '' : ' is-locked'}"
            role="radio" aria-checked="${selected ? 'true' : 'false'}" data-character="${escapeAttr(id)}"
            style="--char-color:${c.color}" ${isUnlocked ? '' : 'disabled'}
            aria-label="${escapeAttr(aria)}">
            <span class="character-ico"><svg class="icon" aria-hidden="true"><use href="#${c.icon}"></use></svg></span>
            <span class="character-text"><strong>${escapeHtml(c.name)}${masteryBadge}</strong><em>${escapeHtml(c.desc)}</em>${lockNote}</span>
          </button>
        </span>`;
    }).join('');
    const showCardDetail = (id) => renderCharacterDetail(id);
    E.characterList.querySelectorAll('.character-slot').forEach((slot) => {
      const card = slot.querySelector('.character-card');
      const cid = slot.dataset.character || 'classic';
      if (card && !card.disabled) {
        card.addEventListener('click', () => {
          ui.character = cid;
          save.character = ui.character;
          persistSave();
          refreshMenu();
          synth.ensure();
          synth.sfxUI();
        });
        card.addEventListener('focus', () => showCardDetail(cid));
        card.addEventListener('blur', () => showCardDetail(ui.character));
      }
      // Hovering / tapping a capsule previews it (locked ones included) in the detail panel.
      slot.addEventListener('pointerenter', (ev) => {
        if (ev.pointerType !== 'touch') showCardDetail(cid);
      });
      slot.addEventListener('pointerleave', (ev) => {
        if (ev.pointerType !== 'touch') showCardDetail(ui.character);
      });
      if (card && card.disabled) {
        slot.addEventListener('click', () => showCardDetail(cid));
      }
    });
    renderCharacterDetail(ui.character);
  }
  if (E.menuModeNote) {
    const briefKey = mode === 'classic' ? 'menu.brief.classic' : mode === 'bossrush' ? 'menu.brief.bossrush' : '';
    const briefIcon = mode === 'classic' ? 'i-ghost' : 'i-crown';
    if (briefKey) {
      const fallback = mode === 'classic'
        ? '3 życia • 4 duchy • plansza 28×31 • ranking TOP 10'
        : 'Tylko bossy i mini-bossy • czas • wynik';
      const facts = tr(briefKey, fallback)
        .split('•')
        .map((part) => part.trim())
        .filter(Boolean);
      E.menuModeNote.hidden = false;
      E.menuModeNote.innerHTML = `<svg class="icon icon-xs" aria-hidden="true"><use href="#${briefIcon}"></use></svg><span class="menu-mode-facts">${facts
        .map((fact) => `<b>${escapeHtml(fact)}</b>`)
        .join('')}</span>`;
    } else {
      E.menuModeNote.hidden = true;
      E.menuModeNote.innerHTML = '';
    }
  }
  if (E.menuMessage) {
    E.menuMessage.hidden = !ui.menuMessageText;
    if (ui.menuMessageText) E.menuMessage.textContent = ui.menuMessageText;
  }
  setText(E.uiMenuBest, formatNumber(save.bestScore));
  if (E.uiMenuProgress) {
    const prog = achievementProgress(save);
    setText(E.uiMenuProgress, `${tr('menu.achievements', 'OSIĄGNIĘCIA')}: ${prog.unlocked}/${prog.total}`);
  }
  if (E.uiMenuSparks) {
    setText(E.uiMenuSparks, `✦ ${formatNumber(save.sparks || 0)} ${tr('menu.sparks', 'ISKIER')}`);
  }
  if (E.btnCosmetics) {
    E.btnCosmetics.classList.toggle('has-badge', hasAffordableCosmetic(save));
  }
  if (E.uiMenuStreak) {
    const streak = computeDailyStreak(save.daily, dateKeyUTC());
    if (streak.current > 0 || !streak.playedToday) {
      E.uiMenuStreak.hidden = false;
      E.uiMenuStreak.classList.toggle('is-ready', !streak.playedToday);
      setText(
        E.uiMenuStreak,
        streak.current > 0
          ? (lang() === 'en' ? `🔥 ${streak.current}d${streak.playedToday ? '' : ' • DAILY READY'}` : `🔥 ${streak.current} d.${streak.playedToday ? '' : ' • DAILY GOTOWY'}`)
          : (lang() === 'en' ? 'DAILY READY' : 'DAILY GOTOWY'),
      );
    } else {
      E.uiMenuStreak.hidden = true;
    }
  }
  if (E.btnReplay) E.btnReplay.disabled = !save.lastReplay;
  if (E.btnContinue) {
    const active = save.activeRun && typeof save.activeRun === 'object' ? save.activeRun : null;
    E.btnContinue.hidden = !active;
    E.btnContinue.disabled = !active;
    if (active) {
      const lv = Math.max(1, Math.floor(Number(active.level) || 1));
      const activeMode = normalizeMode(active.mode);
      const activeChar = active.character && CHARACTERS[active.character] ? CHARACTERS[active.character].name : '';
      const label = lang() === 'en' ? 'CONTINUE' : 'KONTYNUUJ';
      const labelNode = E.btnContinue.querySelector('.btn-label');
      if (labelNode) setText(labelNode, label);
      const detail = `${modeLabel(activeMode)} • ${lang() === 'en' ? 'wave' : 'fala'} ${lv}${activeChar ? ` • ${activeChar}` : ''} • ${formatNumber(active.score || 0)} ${lang() === 'en' ? 'pts' : 'pkt'}`;
      setText(E.btnContinue.querySelector('.btn-continue-meta'), detail);
      E.btnContinue.setAttribute('aria-label', `${label}: ${detail}`);
    }
  }
}

function modeShortLabel(id) {
  const en = lang() === 'en';
  const map = en
    ? { roguelite: 'Roguelite', classic: 'Arcade', daily: 'Daily', bossrush: 'Boss', precision: 'Precision', zen: 'Zen' }
    : { roguelite: 'Roguelite', classic: 'Arcade', daily: 'Dzienny', bossrush: 'Boss', precision: 'Precyzja', zen: 'Zen' };
  return map[id] || modeLabel(id);
}

function buildMenuUI() {
  // Mode tabs.
  E.menuModes.innerHTML = MODE_IDS.map((id) => {
    const def = MODE_DEFS[id];
    return `
      <button type="button" class="mode-tab" role="tab" aria-selected="false" data-mode="${escapeAttr(id)}">
        <svg class="icon icon-xs" aria-hidden="true"><use href="#${def.icon}"></use></svg>
        <span>${escapeHtml(modeShortLabel(id))}</span>
      </button>`;
  }).join('');
  E.menuModes.querySelectorAll('.mode-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      setMode(btn.dataset.mode);
      synth.ensure();
      synth.sfxUI();
    });
  });
  // Ascension selector: custom chips with progressive unlock + hover/focus
  // details (level 0 is always available; winning wave 12 unlocks the next).
  E.ascSelect.innerHTML = ASCENSION_DEFS.map(
    (a) => `
      <button type="button" class="asc-chip" role="radio" aria-checked="false" data-level="${a.level}">
        <span class="asc-chip-num">${a.level}</span>
        <span class="asc-chip-lock" aria-hidden="true"><svg viewBox="0 0 12 14" width="10" height="12" focusable="false"><path d="M3 6V4a3 3 0 0 1 6 0v2h1v7H2V6h1Zm1.5 0h3V4a1.5 1.5 0 0 0-3 0v2Z" fill="currentColor"/></svg></span>
      </button>`,
  ).join('');
  E.ascSelect.querySelectorAll('.asc-chip').forEach((chip) => {
    const lv = clampAscension(chip.dataset.level);
    chip.addEventListener('click', () => {
      const ok = selectAscension(lv);
      synth.ensure();
      if (ok) synth.sfxUI();
    });
    chip.addEventListener('pointerenter', (ev) => {
      if (ev.pointerType !== 'touch') renderAscensionDetail(lv);
    });
    chip.addEventListener('pointerleave', (ev) => {
      if (ev.pointerType !== 'touch') renderAscensionDetail(ui.ascension);
    });
    chip.addEventListener('focus', () => renderAscensionDetail(lv));
    chip.addEventListener('blur', () => renderAscensionDetail(ui.ascension));
    chip.addEventListener('keydown', (ev) => {
      if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
      ev.preventDefault();
      const chips = Array.from(E.ascSelect.querySelectorAll('.asc-chip'));
      const idx = chips.indexOf(chip);
      const delta = ev.key === 'ArrowRight' ? 1 : -1;
      const next = chips[(idx + delta + chips.length) % chips.length];
      if (next) next.focus();
    });
  });
  // Seed input remembers roguelite text.
  E.seedInput.addEventListener('input', () => {
    const cleaned = E.seedInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
    if (E.seedInput.value !== cleaned) E.seedInput.value = cleaned;
    setMenuMessage('');
  });
  if (save.character && save.unlockedCharacters.includes(save.character)) ui.character = save.character;
  refreshMenu();
}

function setMode(mode, opts = {}) {
  const next = normalizeMode(mode);
  const prev = ui.mode;
  if (next !== prev) {
    if (next === 'daily') {
      E.seedInput.value = dailySeed();
    } else if (prev === 'daily') {
      E.seedInput.value = '';
    }
  }
  ui.mode = next;
  if (!opts.keepMessage) setMenuMessage('');
  refreshMenu();
}

// ---------------------------------------------------------------------------
// Overlays, pause and help
// ---------------------------------------------------------------------------
const DIALOG_OVERLAYS = new Set(['menu', 'pause', 'upgrade', 'gameover', 'victory', 'shop', 'settings', 'achievements', 'stats', 'tutorial', 'confirm', 'event', 'cosmetics']);

function setOverlay(name) {
  const next = name || null;
  ui.overlay = next;
  for (const key of OVERLAY_KEYS) {
    const node = overlayEls[key];
    if (!node) continue;
    const on = key === next;
    node.hidden = !on;
    if (DIALOG_OVERLAYS.has(key)) node.setAttribute('aria-modal', on ? 'true' : 'false');
  }
  if (!next) {
    blurActive();
    return;
  }
  if (ui.helpOpen || ui.replay.active) return;
  let target = overlayPrimary[next];
  if (next === 'upgrade') target = E.upgradeCards.querySelector('.upgrade-card') || E.btnFreeReroll;
  if (next === 'event') target = E.eventChoices.querySelector('.event-choice:not(:disabled)');
  if (!target) target = overlayEls[next]?.querySelector('button:not(:disabled)');
  if (!target) return;
  window.setTimeout(() => {
    if (!ui.helpOpen && !ui.replay.active && ui.overlay === next) focusElement(target);
  }, 45);
}

function focusOverlayPrimary() {
  const next = ui.overlay;
  if (!next) return;
  const target = next === 'upgrade'
    ? E.upgradeCards.querySelector('.upgrade-card') || E.btnFreeReroll
    : next === 'event'
      ? E.eventChoices.querySelector('.event-choice:not(:disabled)')
      : overlayPrimary[next];
  focusElement(target || overlayEls[next]?.querySelector('button:not(:disabled)'));
}

function pauseInternal() {
  if (game.paused || !canPauseNow()) return false;
  synth.ensure();
  synth.sfxUI();
  game.pause();
  processEvents(game.drainEvents());
  return true;
}

function attemptPause() {
  if (ui.helpOpen || ui.replay.active) return;
  pauseInternal();
}

function resumeGame() {
  if (!game.paused) return;
  synth.ensure();
  synth.sfxUI();
  game.resume();
  processEvents(game.drainEvents());
  lastFrame = performance.now();
}

function togglePause() {
  if (ui.replay.active) return;
  if (game.paused) {
    if (ui.overlay === 'pause' || !ui.overlay) resumeGame();
    return;
  }
  if (canPauseNow() && !game.paused) saveActiveRun();
  if (!canPauseNow()) return;
  attemptPause();
}

function openHelp() {
  if (ui.helpOpen) return;
  ui.helpReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const shouldPause = canPauseNow() && !game.paused;
  let pausedByUs = false;
  if (shouldPause) {
    ui.helpOpen = true;
    pausedByUs = pauseInternal();
    ui.helpOpen = false;
  }
  ui.helpPausedByUs = pausedByUs;
  ui.helpOpen = true;
  E.helpOverlay.hidden = false;
  focusElement(E.btnCloseHelp);
  announce('Jak grać. Instrukcja obsługi.');
}

function closeHelp() {
  if (!ui.helpOpen) return;
  ui.helpOpen = false;
  E.helpOverlay.hidden = true;
  const pausedByUs = ui.helpPausedByUs;
  ui.helpPausedByUs = false;
  const previous = ui.helpReturnFocus;
  ui.helpReturnFocus = null;
  if (pausedByUs) {
    if (game.paused) {
      // Pause overlay is visible underneath; keep it open, the player clicks Resume.
      if (ui.overlay === 'pause') focusOverlayPrimary();
      else resumeGame();
    }
    return;
  }
  if (previous && document.contains(previous) && !previous.closest('[hidden]')) {
    focusElement(previous);
  } else {
    focusOverlayPrimary();
  }
}

// ---------------------------------------------------------------------------
// Run lifecycle (modes, setup, fresh Game instances)
// ---------------------------------------------------------------------------
function currentMenuSetup() {
  const mode = normalizeMode(ui.mode);
  const ascension = mode === 'roguelite' || mode === 'precision'
    ? clampAscensionToUnlocked(ui.ascension, save.ascensionUnlocked ?? 0)
    : 0;
  let seed = null;
  let seedRandom = false;
  if (mode === 'daily') seed = dailySeed();
  else if (mode === 'classic') seed = null;
  else {
    seed = normalizeSeed(E.seedInput ? E.seedInput.value : '');
    if (!seed) {
      seed = randomSeedCode();
      seedRandom = true;
    }
  }
  const character = (mode === 'roguelite' || mode === 'daily' || mode === 'precision' || mode === 'zen')
    ? ui.character || 'classic'
    : null;
  return { mode, seed, seedRandom, ascension, character };
}

function createGame(options = {}) {
  const mode = normalizeMode(options.mode || 'roguelite');
  let seed = normalizeSeed(options.seed);
  if (mode === 'classic') seed = null;
  else if (mode === 'daily') seed = seed || dailySeed();
  else if (mode === 'bossrush') seed = seed || randomSeedCode();
  else seed = seed || randomSeedCode();
  const ascension = mode === 'roguelite' || mode === 'precision'
    ? clampAscensionToUnlocked(options.ascension, save.ascensionUnlocked ?? 0)
    : 0;
  let character = null;
  if (mode === 'roguelite' || mode === 'daily' || mode === 'precision' || mode === 'zen') {
    const unlocked = new Set(save.unlockedCharacters || ['classic']);
    const wanted = options.character;
    character = wanted && CHARACTERS[wanted] && unlocked.has(wanted) ? wanted : 'classic';
  }
  return new Game({ mode, seed, ascension, character });
}

function makeRecordingFor(game) {
  return createRecording({
    seed: game.seed,
    mode: game.mode,
    ascension: game.ascension,
    character: game.character || 'classic',
  });
}

// ---------------------------------------------------------------------------
// Mid-run save / resume (v1.2)
// ---------------------------------------------------------------------------
function saveActiveRun() {
  if (ui.replay.active) return false;
  if (game.state !== 'ready' && game.state !== 'playing') return false;
  try {
    save.activeRun = game.serialize();
    persistSave();
    return true;
  } catch {
    return false;
  }
}

function clearActiveRun() {
  if (save.activeRun !== null && save.activeRun !== undefined) {
    save.activeRun = null;
    persistSave();
  }
}

function resumeSavedRun() {
  const snap = save.activeRun;
  if (!snap || typeof snap !== 'object') {
    refreshMenu();
    return false;
  }
  if (ui.replay.active) exitReplay(true);
  if (ui.helpOpen) closeHelp();
  const next = new Game({
    mode: snap.mode,
    seed: snap.seed,
    ascension: snap.ascension,
    character: snap.character,
  });
  const ok = next.loadSnapshot(snap);
  if (!ok) {
    save.activeRun = null;
    persistSave();
    const msg = lang() === 'en'
      ? 'The saved run could not be restored and was cleared.'
      : 'Nie udało się wczytać zapisanego biegu — zapis został usunięty.';
    setMenuMessage(msg);
    refreshMenu();
    announce(msg);
    return false;
  }
  synth.ensure();
  game = next;
  fx.clear();
  ui.currentSetup = {
    mode: game.mode,
    seed: game.seed,
    seedRandom: false,
    ascension: game.ascension || 0,
    character: game.character || null,
  };
  ui.recording = makeRecordingFor(game);
  ui.recordAtRunStart = save.bestScore;
  ui.picking = false;
  ui.pendingUpgradeAt = 0;
  ui.draftInfo = null;
  ui.fruitOutcome = null;
  ui.recycleMode = false;
  ui.lastClassicRank = -1;
  ui.cycleClearedThisRun = game.level > 6;
  ui.contractSig = '';
  ui.cursesSig = '';
  ui.seedCache = '';
  ui.bossSig = '';
  ui.mutatorHidden = null;
  synth.setFrenzy(false);
  synth.setPaused(false);
  setFrenzyVisual(false);
  synth.setTrack(musicTrackForGame(), true);
  if (!synth.musicOn) synth.startMusic(musicTrackForGame());
  applyBiome(game.getBiome(), true);
  setOverlay(null);
  blurActive();
  ui.replay = { active: false, rec: null, index: 0, speed: 1, time: 0, finished: false };
  try {
    save.activeRun = game.serialize();
  } catch {
    // keep the previous snapshot if re-serialising fails
  }
  persistSave();
  synth.sfxResume();
  updateHUD(true);
  lastFrame = performance.now();
  const fresh = evaluateRunAchievements({ resumed: true });
  announce(lang() === 'en' ? 'Saved run resumed.' : 'Wznowiono zapisany bieg.');
  if (fresh && fresh.length) announceAchievements(fresh);
  return true;
}

function startRun(options = {}) {
  if (ui.replay.active) exitReplay(true);
  if (ui.helpOpen) closeHelp();
  // Button handlers pass a DOM Event, so only accept plain setup objects.
  const explicit = options && !(options instanceof Event) && typeof options === 'object' ? options : {};
  const fromMenu = !!explicit.fromMenu;
  let setup;
  if (fromMenu || !ui.currentSetup) setup = currentMenuSetup();
  else setup = { ...ui.currentSetup, ...(explicit.setup || {}) };
  if (explicit.setup) setup = { ...setup, ...explicit.setup };

  const nowKey = dateKeyUTC();
  if (setup.mode === 'daily' && save.daily && save.daily[nowKey]) {
    if (fromMenu) {
      ui.mode = 'daily';
      refreshMenu();
      setMenuMessage(tr('menu.dailyUsed', 'Dzisiejszy bieg dzienny został już rozegrany.'));
      announce(tr('menu.dailyUsed', 'Dzisiejszy bieg dzienny został już rozegrany.'));
      return false;
    }
    goToMenu();
    setMenuMessage(tr('menu.dailyUsed', 'Dzisiejszy bieg dzienny został już rozegrany.'));
    return false;
  }

  // Rebuild random seeds when replaying "Play again" / "Restart" so each run
  // is fresh, except daily (deterministic) and classic (no seed).
  if (!fromMenu && ui.currentSetup && !explicit.setup) {
    if (setup.mode === 'roguelite' || setup.mode === 'bossrush' || setup.mode === 'precision' || setup.mode === 'zen') {
      if (setup.seedRandom || ui.currentSetup.seedRandom) {
        setup.seed = randomSeedCode();
      } else {
        // Keep the explicit code entered in the menu; seeded runs are repeatable.
      }
    }
  }

  synth.ensure();
  if (isRunLive() && game.score > save.bestScore) {
    save.bestScore = game.score;
    if (game.level > save.bestWave) save.bestWave = game.level;
    persistSave();
  }
  ui.currentSetup = setup;
  ui.recordAtRunStart = save.bestScore;
  ui.picking = false;
  ui.pendingUpgradeAt = 0;
  ui.draftInfo = null;
  ui.fruitOutcome = null;
  ui.recycleMode = false;
  ui.recordDirty = true;
  ui.lastClassicRank = -1;
  ui.cycleClearedThisRun = false;
  ui.recordAtRunStart = save.bestScore;
  save.runs += 1;
  save.activeRun = null;
  persistSave();
  fx.clear();
  game = createGame(setup);
  ui.recording = makeRecordingFor(game);
  game.startRun();
  processEvents(game.drainEvents());
  blurActive();
  return true;
}

function goToMenu() {
  if (!ui.replay.active) saveActiveRun();
  if (ui.replay.active) exitReplay(true);
  if (ui.helpOpen) {
    ui.helpOpen = false;
    ui.helpPausedByUs = false;
    E.helpOverlay.hidden = true;
  }
  game.toMenu();
  fx.clear();
  ui.picking = false;
  ui.pendingUpgradeAt = 0;
  ui.draftInfo = null;
  ui.fruitOutcome = null;
  ui.recordDirty = false;
  ui.recycleMode = false;
  ui.recording = null;
  synth.setFrenzy(false);
  synth.setPaused(false);
  synth.setTrack('menu', true);
  E.app.classList.remove('frenzy-active');
  applyBiome(game.getBiome());
  refreshMenu();
  setOverlay('menu');
  updateHUD(true);
  if (!synth.muted) {
    synth.ensure();
    if (!synth.musicOn) synth.startMusic('menu');
  }
  announce('Menu główne.');
}

function triggerFrenzy() {
  if (game.state !== 'playing' || game.paused || ui.overlay || ui.helpOpen || ui.replay.active) return false;
  synth.ensure();
  const fired = game.activateFrenzy();
  if (fired) {
    recordInput('frenzy');
    processEvents(game.drainEvents());
    updateHUD();
    blurActive();
  }
  return fired;
}

function useAbilityFromUI(slotOrId) {
  if (game.state !== 'playing' || game.paused || ui.overlay || ui.helpOpen || ui.replay.active) return false;
  if (game.mode === 'classic') return false;
  synth.ensure();
  const used = typeof slotOrId === 'number' && typeof game.useAbilitySlot === 'function'
    ? game.useAbilitySlot(slotOrId)
    : game.useAbility(slotOrId);
  if (used) {
    recordInput('ability', { ability: typeof slotOrId === 'number' ? (game.equippedAbilities?.[slotOrId]?.id || 'dash') : slotOrId });
    processEvents(game.drainEvents());
    updateHUD();
    blurActive();
  }
  return used;
}

// ---------------------------------------------------------------------------
// Upgrade draft, vending machine and blood pacts
// ---------------------------------------------------------------------------
function syncDraftFromGame() {
  if (!ui.draftInfo) return;
  ui.draftInfo.offers = [...game.offers];
  ui.draftInfo.currentTokens = game.tokens;
  ui.draftInfo.pactOffer = game.pactOffer;
  if (game.state === 'levelclear') ui.draftInfo.score = game.score;
}

function refreshDraftUI() {
  if (!ui.draftInfo || !game.isRogueliteLike()) return;
  syncDraftFromGame();
  if (game.state !== 'levelclear') {
    ui.draftInfo = null;
    ui.recycleMode = false;
    return;
  }
  buildUpgradeCards(ui.draftInfo);
}

function renderSynergyHint(hint) {
  const partnerNames = hint.partners.map((id) => UPGRADES[id]?.name || id);
  const ownedNames = hint.ownedPartners.map((id) => UPGRADES[id]?.name || id);
  let status;
  if (hint.activeIfPicked) {
    status = '— AKTYWUJE SIĘ!';
  } else if (hint.progress) {
    status = `— masz ${ownedNames.join(' + ')} (${hint.ownedPartners.length}/${hint.partners.length})`;
  } else {
    status = `— wymaga: ${partnerNames.join(' + ')}`;
  }
  const cls = hint.activeIfPicked ? 'is-ready' : hint.progress ? 'is-progress' : '';
  return `
    <span class="card-synergy ${cls}" title="${escapeAttr(hint.desc)}">
      <span class="syn-tag">${hint.trio ? 'TRIO' : 'SYN'}</span>
      <b>${escapeHtml(hint.name)}</b>
      <em>${escapeHtml(status)}</em>
    </span>`;
}

function renderUpgradeCard(id, index) {
  const upgrade = UPGRADES[id];
  if (!upgrade) return '';
  const rarity = RARITIES[upgrade.rarity] || RARITIES.common;
  const owned = game.upgradeCounts[id] || 0;
  const isOverdrive = upgrade.rarity === 'overdrive' || upgrade.overdrive;
  const isEvolution = upgrade.rarity === 'evolution';
  const isPower = upgrade.kind === 'power' && !!upgrade.powerId;
  const equippedList = Array.isArray(game.equippedAbilities) ? game.equippedAbilities : [];
  const equippedMatch = isPower ? equippedList.find((s) => s && s.id === upgrade.powerId) : null;
  const isPowerFull = isPower && !equippedMatch && equippedList.length >= 2;
  let stackText;
  if (isPower) {
    if (equippedMatch) {
      const nextLv = Math.min(3, (equippedMatch.level || 1) + 1);
      stackText = tr('power.upgradeBadge', 'ULEPSZ MOC: POZ. {lv}').replace('{lv}', nextLv === 3 ? 'III' : 'II');
    } else if (isPowerFull) {
      stackText = tr('power.swapBadge', 'PODMIEŃ MOC');
    } else {
      stackText = `${tr('power.newBadge', 'NOWA MOC')} • ${equippedList.length + 1}/2`;
    }
  } else if (isEvolution) {
    stackText = 'EWOLUCJA • NOWA FORMA';
  } else if (isOverdrive) {
    stackText = owned > 0 ? `PRZECIĄŻENIE • POSIADASZ ×${owned} • ∞` : 'PRZECIĄŻENIE • ∞';
  } else if (owned > 0) {
    stackText = `POSIADASZ ×${owned} / ${upgrade.maxStacks}`;
  } else {
    stackText = `NOWY • MAKS. ${upgrade.maxStacks}`;
  }
  const hints = synergyHints(id, game.upgradeCounts);
  const comboCards = hints.filter((hint) => hint.activeIfPicked).length;
  const synergyHtml = hints.length
    ? `<span class="card-synergies">${hints.slice(0, 3).map(renderSynergyHint).join('')}</span>`
    : '';
  const rawDesc = upgradeDescription(upgrade, owned);
  const desc = isPower
    ? rawDesc.replace(/\s*\((?:stos|stack)\s*\d+\s*\/\s*\d+\)/i, ` ${tr('power.levelTag', '(Poz. {lv} / III)').replace('{lv}', abilityRomanLevel(equippedMatch ? Math.min(3, (equippedMatch.level || 1) + 1) : 1))}`)
    : rawDesc;
  const aria = `${upgrade.name}, ${rarity.label}: ${desc}${hints.length ? ' Synergie: ' + hints.map((h) => `${h.name}${h.activeIfPicked ? ' (aktywuje się)' : ''}`).join(', ') + '.' : ''} Wybierz klawiszem ${index + 1}.`;
  const classes = [
    'upgrade-card',
    `rarity-${upgrade.rarity}`,
    isPower ? 'is-power-card' : '',
    isEvolution ? 'is-evolution' : '',
    isOverdrive ? 'is-overdrive' : '',
    hints.length ? 'has-synergy' : '',
    comboCards > 0 ? 'is-combo' : '',
    hints.some((h) => h.progress) ? 'is-progress' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const flavor = upgrade.flavor || (isPower ? 'Aktywna moc do paska 0/2.' : isOverdrive ? 'Moc nie zna granic.' : isEvolution ? 'Nowa forma została odblokowana.' : '');
  const badge = isPower
    ? `<span class="card-special card-special-power">${escapeHtml(equippedMatch ? `POZ. ${equippedMatch.level === 2 ? 'III' : 'II'}` : isPowerFull ? tr('power.swapBadge', 'PODMIEŃ MOC') : tr('power.newBadge', 'NOWA MOC'))}</span>`
    : isEvolution
      ? '<span class="card-special">EWOLUCJA</span>'
      : isOverdrive
        ? '<span class="card-special">PRZECIĄŻENIE</span>'
        : '';
  let previewHtml = '';
  if (typeof getCardSynergyPreview === 'function') {
    const prev = getCardSynergyPreview(id, game.upgradeCounts || {});
    const parts = [];
    if (prev.completes && prev.completes.length) {
      const s = prev.completes[0];
      parts.push(`<span class="draft-syn-badge is-complete">⚡ ${escapeHtml(tr('draft.completes', 'DOMYKA'))}: ${escapeHtml(s.name)}</span>`);
    }
    if (prev.unlocksEvolution) {
      parts.push(`<span class="draft-syn-badge is-evo">★ ${escapeHtml(tr('draft.unlocksEvo', 'ODBLOKUJE'))}: ${escapeHtml(prev.unlocksEvolution.name)}</span>`);
    } else if (prev.advances && prev.advances.length) {
      const a = prev.advances[0];
      parts.push(`<span class="draft-syn-badge is-advance">◆ ${a.have}/${a.need} ${escapeHtml(tr('draft.advances', 'TRIO'))}: ${escapeHtml(a.name)}</span>`);
    }
    if (isPower && !equippedMatch && typeof getPowerComboPreview === 'function') {
      const pc = getPowerComboPreview(upgrade.powerId, game.equippedAbilities || []);
      if (pc) {
        const pcName = lang() === 'en' ? (pc.nameEn || pc.name) : pc.name;
        parts.push(`<span class="draft-syn-badge is-power-combo">⚡ ${escapeHtml(tr('power.comboDraft', 'KOMBO MOCY: {name}').replace('{name}', pcName))}</span>`);
      }
    }
    if (parts.length) previewHtml = `<span class="draft-syn-preview">${parts.join('')}</span>`;
  }
  return `
    <button type="button" class="${classes}" data-upgrade-index="${index}" data-upgrade-id="${escapeAttr(id)}"
      style="--card-color:${upgrade.color};--rarity-color:${rarity.color};--card-delay:${index}" aria-label="${escapeAttr(aria)}">
      <span class="upgrade-top">
        <span class="upgrade-icon"><svg class="icon" aria-hidden="true"><use href="#${upgrade.icon}"></use></svg></span>
        ${badge}
        <span class="upgrade-rarity">${escapeHtml(rarity.label)}</span>
      </span>
      <span class="upgrade-name">${escapeHtml(upgrade.name)}</span>
      <span class="upgrade-desc">${escapeHtml(desc)}</span>
      ${previewHtml}
      ${synergyHtml}
      <span class="upgrade-flavor">„${escapeHtml(flavor)}”</span>
      <span class="upgrade-foot"><span class="stack">${escapeHtml(stackText)}</span><kbd>${index + 1}</kbd></span>
    </button>`;
}

function renderPactPanel(info) {
  if (!E.pactPanel) return;
  const root = E.pactPanel.parentElement;
  const offer = info && info.pactOffer && !game.discardPending && !ui.recycleMode ? info.pactOffer : null;
  E.pactPanel.hidden = !offer;
  if (root) root.classList.toggle('has-pact', !!offer);
  if (!offer) return;
  const upgrade = UPGRADES[offer.augmentId];
  const curse = offer.curse || getCurse(offer.curseId);
  if (!upgrade || !curse) {
    E.pactPanel.hidden = true;
    if (root) root.classList.remove('has-pact');
    return;
  }
  const owned = game.upgradeCounts[offer.augmentId] || 0;
  setText(E.pactAugmentName, upgrade.name);
  setText(E.pactAugmentDesc, upgradeDescription(upgrade, owned));
  setText(E.pactCurseName, curse.name);
  setText(E.pactCurseDesc, curse.desc);
  E.btnPactAccept.disabled = false;
  E.btnPactDecline.disabled = false;
}

function renderOwnedAugments() {
  if (!E.ownedList) return;
  const owned = Object.entries(game.upgradeCounts || {}).filter(([id, count]) => count > 0 && UPGRADES[id]);
  if (!owned.length) {
    E.ownedList.innerHTML = `<span class="owned-empty">${escapeHtml(tr('draft.ownedEmpty', 'Brak — pierwszy augment wybierzesz po tej fali.'))}</span>`;
    if (E.ownedSynergies) E.ownedSynergies.textContent = '';
    return;
  }
  E.ownedList.innerHTML = owned
    .map(([id, count]) => {
      const upgrade = UPGRADES[id];
      const tip = `${upgrade.desc}${upgrade.flavor ? ` — ${upgrade.flavor}` : ''}`;
      return `<span class="augment-chip" style="--aug-color:${upgrade.color || '#3ff2ff'}" title="${escapeAttr(tip)}">
        <span class="augment-chip-ico" aria-hidden="true"><svg class="icon"><use href="#${upgrade.icon}"></use></svg></span>
        <span class="augment-chip-name">${escapeHtml(upgrade.name)}</span>
        <b class="augment-chip-count">×${count}</b>
      </span>`;
    })
    .join('');
  const activeSyn = activeSynergies(game.upgradeCounts || {});
  if (E.ownedSynergies) {
    E.ownedSynergies.textContent = activeSyn.length
      ? `${tr('draft.synergies', 'SYNERGIE')}: ${activeSyn.map((s) => s.name).join(' • ')}`
      : '';
  }
}

function buildUpgradeCards(info) {
  if (!info) return;
  syncDraftFromGame();
  const nextLevel = info.nextLevel || info.level + 1;
  const nextBiome = getBiome(nextLevel);
  const nextMutator = getMutator(nextLevel);
  const grows = getMazeRings(nextLevel) > getMazeRings(info.level);
  const bossInfo = getBossInfo(nextLevel);
  const active = activeSynergies(game.upgradeCounts).length;
  const offers = game.offers || info.offers || [];
  const discardMode = !!game.discardPending;
  const recycleMode = !!ui.recycleMode;
  const doubleMode = (game.doublePickRemaining || 0) > 0;

  setText(E.upgradeKicker, `FALA ${info.level} UKOŃCZONA`);
  let title = 'WYBIERZ AUGMENT';
  if (recycleMode) title = 'WYBIERZ KARTĘ DO RECYKLINGU';
  else if (discardMode) title = 'WYBIERZ KARTĘ DO WYRZUCENIA';
  else if (doubleMode) title = 'WYBIERZ DRUGI AUGMENT';
  setText(E.upgradeTitle, title);

  const tags = [`Fala ${nextLevel}: ${nextBiome.name}`];
  if (nextMutator) tags.push(`zakłócenie „${nextMutator.name}”`);
  if (grows) tags.push('labirynt rośnie!');
  if (bossInfo) tags.push(`${bossInfo.miniboss ? 'MINI-BOSS' : 'BOSS'} ${bossInfo.name}`);
  if (active > 0) tags.push(`aktywne synergie: ${active}`);
  if (info.contract && info.contract.status === 'done') tags.push(`kontrakt wykonany: +${info.contract.rewardTokens || 2} żetony`);
  const tokenExtras = [];
  if (info.interestTokens > 0) tokenExtras.push(tr('draft.interest', 'odsetki +{n} ż.').replace('{n}', String(info.interestTokens)));
  if (info.mirrorTokens > 0) tokenExtras.push(tr('draft.mirror', 'lustro +{n} ż.').replace('{n}', String(info.mirrorTokens)));
  if (info.loanPaid > 0) tokenExtras.push(tr('draft.loanPaid', 'dług −{n} ż.').replace('{n}', String(info.loanPaid)));
  if (info.frenzyFinishBonus > 0) {
    tokenExtras.push(tr('draft.frenzyFinish', 'finisz w Szałie +{n} pkt').replace('{n}', formatNumber(info.frenzyFinishBonus)));
  }
  if (tokenExtras.length) tags.push(tokenExtras.join(' • '));
  setText(E.upgradeSub, tags.join(' • '));
  setText(
    E.upgradeBonus,
    `+${formatNumber(info.bonus)} PKT${info.cycleBonus > 0 ? ` • CYKL +${formatNumber(info.cycleBonus)}` : ''} • WYNIK ${formatNumber(info.score)}`,
  );

  renderPactPanel(info);
  renderOwnedAugments();

  E.upgradeCards.innerHTML = offers.map((id, i) => renderUpgradeCard(id, i)).join('');
  E.upgradeCards.classList.toggle('is-discard-mode', discardMode);
  E.upgradeCards.classList.toggle('is-recycle-mode', recycleMode);
  E.upgradeCards.querySelectorAll('.upgrade-card').forEach((card) => {
    card.addEventListener('click', () => {
      pickUpgrade(Number(card.dataset.upgradeIndex));
    });
  });

  // Draft tools.
  if (E.draftTools) E.draftTools.hidden = !game.isRogueliteLike();
  setText(E.draftTokens, formatNumber(game.tokens));
  const noOffersChange = discardMode || recycleMode || doubleMode;
  E.btnShop.disabled = !game.canUseShop() || discardMode || recycleMode || doubleMode;
  E.btnFreeReroll.disabled = !((game.draftFreeReroll || 0) > 0 || !game.freeRerollUsed) || noOffersChange || offers.length <= 1;
  E.btnRecycle.disabled = !!game.recycleUsed || noOffersChange || offers.length <= 1;
  E.btnRecycle.classList.toggle('is-active', recycleMode);
  E.btnRecycle.setAttribute('aria-pressed', recycleMode ? 'true' : 'false');
  E.btnDoublePickLife.disabled = doubleMode || discardMode || recycleMode || offers.length <= 1 || game.lives <= 1;
  E.btnDoublePickTokens.disabled = doubleMode || discardMode || recycleMode || offers.length <= 1 || game.tokens < 3;

  let foot = 'KLIKNIJ KARTĘ LUB UŻYJ <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> <kbd>4</kbd> • KARTY Z SYNERGIĄ SĄ WYRÓŻNIONE';
  if (ui.pendingPowerSwap && E.upgradeFootBar) {
    const sw = ui.pendingPowerSwap;
    const eq = Array.isArray(game.equippedAbilities) ? game.equippedAbilities : [];
    const s0 = eq[0] ? abilityShortName(eq[0].id) : '—';
    const s1 = eq[1] ? abilityShortName(eq[1].id) : '—';
    E.upgradeFootBar.innerHTML = `<div class="power-swap-bar">
      <button type="button" class="btn btn-sm btn-primary" data-swap-slot="0">${escapeHtml(tr('power.replaceSlot', 'Zastąp Slot {slot}: {name}').replace('{slot}', '1').replace('{name}', s0))}</button>
      <button type="button" class="btn btn-sm btn-primary" data-swap-slot="1">${escapeHtml(tr('power.replaceSlot', 'Zastąp Slot {slot}: {name}').replace('{slot}', '2').replace('{name}', s1))}</button>
      <button type="button" class="btn btn-sm btn-ghost" data-swap-cancel="1">${escapeHtml(tr('power.cancelSwap', 'Anuluj'))}</button>
    </div>`;
    E.upgradeFootBar.querySelectorAll('[data-swap-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = Number(btn.dataset.swapSlot);
        ui.pendingPowerSwap = null;
        pickUpgrade(sw.index, { replaceSlot: slot });
      });
    });
    const cancelBtn = E.upgradeFootBar.querySelector('[data-swap-cancel]');
    if (cancelBtn) cancelBtn.addEventListener('click', () => {
      ui.pendingPowerSwap = null;
      if (ui.draftInfo) buildUpgradeCards(ui.draftInfo);
    });
    return;
  }
  if (discardMode) foot = '<b>WYRZUĆ KARTĘ:</b> KLIKNIJ OFERTĘ, KTÓRĄ CHCESZ USUNĄĆ Z DRAFTU.';
  else if (recycleMode) foot = '<b>RECYKLING:</b> KLIKNIJ KARTĘ, KTÓRĄ CHCESZ USUNĄĆ (1 RAZ NA FALĘ). <kbd>ESC</kbd> ANULUJE.';
  else if (doubleMode) foot = '<b>PODWÓJNY WYBÓR:</b> WYBIERZ JESZCZE JEDNĄ KARTĘ Z POZOSTAŁYCH OFERT.';
  else if (info.pactOffer) foot = 'PAKT JEST OPCJONALNY • MOŻESZ PRZYJĄĆ KLĄTWĘ ALBO WYBRAĆ ZWYKŁY AUGMENT PONIŻEJ';
  if (E.upgradeFootBar) E.upgradeFootBar.innerHTML = foot;
}

// ---------------------------------------------------------------------------
// Inter-wave events ("Wydarzenia między falami", v1.2)
// ---------------------------------------------------------------------------
function renderEventOverlay() {
  if (!E.eventChoices) return;
  const offer = game.eventOffer || (ui.draftInfo && ui.draftInfo.event) || null;
  if (!offer) return;
  const code = lang();
  const level = (ui.draftInfo && ui.draftInfo.level) || (game && game.level) || 1;
  setText(E.eventKicker, eventKickerText(level, code));
  setText(E.eventTitle, offer.name || '');
  setText(E.eventDesc, offer.desc || '');
  if (E.eventIconUse) E.eventIconUse.setAttribute('href', `#${offer.icon || 'i-spark'}`);
  if (E.eventOverlay) E.eventOverlay.style.setProperty('--event-color', offer.color || '#ffd45c');
  const views = eventChoiceViews(offer, code);
  E.eventChoices.innerHTML = views
    .map(
      (v) => `
      <button type="button" class="event-choice" data-event-choice="${escapeAttr(v.id)}"${v.disabled ? ' disabled' : ''} aria-label="${escapeAttr(v.aria)}">
        <span class="event-choice-key" aria-hidden="true">${v.key}</span>
        <span class="event-choice-body">
          <strong class="event-choice-label">${escapeHtml(v.label)}</strong>
          <span class="event-choice-desc">${escapeHtml(v.desc)}</span>
          ${v.hint ? `<em class="event-choice-hint">${escapeHtml(v.hint)}</em>` : ''}
        </span>
      </button>`,
    )
    .join('');
  E.eventChoices.querySelectorAll('.event-choice').forEach((btn) => {
    btn.addEventListener('click', () => resolveEventChoice(btn.dataset.eventChoice));
  });
}

function showEventOverlay() {
  if (game.state !== 'levelclear' || !game.eventOffer) return false;
  renderEventOverlay();
  setOverlay('event');
  announce(
    lang() === 'en'
      ? `${game.eventOffer.name}. Choose your response.`
      : `${game.eventOffer.name}. Wybierz reakcję.`,
  );
  return true;
}

function resolveEventChoice(choiceId) {
  if (ui.picking || game.state !== 'levelclear' || !game.eventOffer) return false;
  if (ui.overlay !== 'event' && ui.overlay !== null) return false;
  const offer = game.eventOffer;
  const def = getEvent(offer.id);
  const defChoice = def ? def.choices.find((c) => c.id === choiceId) : null;
  if (!defChoice) return false;
  const avail = choiceAvailability(defChoice, { tokens: game.tokens, lives: game.lives });
  if (avail.disabled) {
    synth.ensure();
    synth.sfxContractFail();
    return false;
  }
  synth.ensure();
  synth.sfxEvent();
  const result = game.resolveEvent(choiceId);
  if (!result) return false;
  recordInput('event', { choiceId });
  if (ui.draftInfo) {
    ui.draftInfo.event = null;
    ui.draftInfo.offers = [...game.offers];
    ui.draftInfo.currentTokens = game.tokens;
    ui.draftInfo.score = game.score;
    ui.draftInfo.pactOffer = game.pactOffer;
  }
  ui.pendingUpgradeAt = performance.now() + (ui.reduceFx ? 140 : 320);
  setOverlay(null);
  processEvents(game.drainEvents());
  return true;
}

function showUpgradeOverlay() {
  if (!ui.draftInfo || game.state !== 'levelclear' || !game.isRogueliteLike()) return;
  if (ui.draftInfo.event && game.eventOffer) {
    showEventOverlay();
    return;
  }
  ui.recycleMode = false;
  buildUpgradeCards(ui.draftInfo);
  setOverlay('upgrade');
}

function pickUpgrade(index, opts = {}) {
  if (ui.picking || game.state !== 'levelclear' || !game.isRogueliteLike() || !game.offers[index]) return;
  if (ui.overlay !== 'upgrade') return;
  synth.ensure();
  ui.picking = true;
  ui.pendingUpgradeAt = 0;

  if (ui.recycleMode) {
    const ok = game.recycleOffer(index);
    if (ok) recordInput('draftMod', { mod: 'recycle', index });
    ui.recycleMode = false;
    ui.picking = false;
    processEvents(game.drainEvents());
    refreshDraftUI();
    if (ui.overlay === 'upgrade' && ui.draftInfo) buildUpgradeCards(ui.draftInfo);
    blurActive();
    return;
  }

  const offerId = game.offers[index];
  const card = UPGRADES[offerId];
  const wasDiscard = !!game.discardPending;
  const eq = Array.isArray(game.equippedAbilities) ? game.equippedAbilities : [];
  if (
    !wasDiscard &&
    card &&
    card.kind === 'power' &&
    card.powerId &&
    !eq.some((s) => s && s.id === card.powerId) &&
    eq.length >= 2 &&
    opts.replaceSlot === undefined
  ) {
    ui.pendingPowerSwap = { index, id: offerId };
    ui.picking = false;
    if (ui.draftInfo) buildUpgradeCards(ui.draftInfo);
    return;
  }
  ui.pendingPowerSwap = null;
  recordInput('upgrade', { index, id: offerId });
  const chosen = opts.replaceSlot !== undefined
    ? game.chooseUpgrade(index, { replaceSlot: opts.replaceSlot })
    : game.chooseUpgrade(index);
  if (!chosen && !(wasDiscard && !game.discardPending)) {
    ui.picking = false;
    return;
  }
  processEvents(game.drainEvents());
  ui.picking = false;
  if (game.state === 'levelclear') {
    syncDraftFromGame();
    if (ui.overlay === 'upgrade' && ui.draftInfo) buildUpgradeCards(ui.draftInfo);
  }
  blurActive();
}

function acceptPact() {
  if (ui.picking || !game.pactOffer || game.state !== 'levelclear') return;
  synth.ensure();
  recordInput('pact');
  const result = game.takePact();
  if (!result) return;
  processEvents(game.drainEvents());
  syncDraftFromGame();
  if (ui.draftInfo) buildUpgradeCards(ui.draftInfo);
}

function declinePact() {
  if (!game.pactOffer || game.state !== 'levelclear') return;
  recordInput('declinePact');
  game.declinePact();
  processEvents(game.drainEvents());
  syncDraftFromGame();
  if (ui.draftInfo) buildUpgradeCards(ui.draftInfo);
}

function draftFreeReroll() {
  if (game.state !== 'levelclear' || !game.isRogueliteLike()) return;
  if (((game.draftFreeReroll || 0) <= 0 && game.freeRerollUsed) || game.discardPending || ui.recycleMode || game.doublePickRemaining > 0) return;
  synth.ensure();
  const res = game.rerollDraft(true);
  if (!res) return;
  recordInput('draftMod', { mod: 'freeReroll' });
  processEvents(game.drainEvents());
  syncDraftFromGame();
  if (ui.draftInfo) buildUpgradeCards(ui.draftInfo);
}

function toggleRecycleMode() {
  if (game.state !== 'levelclear' || !game.isRogueliteLike()) return;
  if (game.recycleUsed || game.discardPending || game.doublePickRemaining > 0 || game.offers.length <= 1) return;
  ui.recycleMode = !ui.recycleMode;
  synth.ensure();
  synth.sfxUI();
  if (ui.draftInfo) buildUpgradeCards(ui.draftInfo);
}

function draftDoublePick(useTokens) {
  if (game.state !== 'levelclear' || !game.isRogueliteLike()) return;
  if (game.doublePickRemaining > 0 || game.discardPending || ui.recycleMode || game.offers.length <= 1) return;
  synth.ensure();
  const ok = game.doublePickDraft(!!useTokens);
  if (!ok) return;
  recordInput('draftMod', { mod: 'doublePick', index: useTokens ? 1 : 0 });
  processEvents(game.drainEvents());
  syncDraftFromGame();
  if (ui.draftInfo) buildUpgradeCards(ui.draftInfo);
}

function canBuyShopItem(id) {
  const item = getShopItem(id);
  if (!item || !game.canUseShop()) return false;
  if (typeof game.isShopItemUsable === 'function' && !game.isShopItemUsable(id)) return false;
  if (id === 'life' && game.lives >= game.getMaxLives()) return false;
  if (id === 'discard' && game.offers.length <= 1) return false;
  if (id === 'stack') {
    const candidates = Object.keys(game.upgradeCounts).filter((uid) => {
      const card = UPGRADES[uid];
      return card && !card.evolution && (game.upgradeCounts[uid] || 0) > 0 && game.upgradeCounts[uid] < card.maxStacks;
    });
    if (!candidates.length) return false;
  }
  const free = typeof game.canUseVendingFree === 'function' && game.canUseVendingFree();
  if (!free && game.tokens < game.getShopCost(id)) return false;
  return true;
}

function renderShopNotice() {
  if (!E.shopNotice) return;
  const lines = [];
  const free = typeof game.canUseVendingFree === 'function' && game.canUseVendingFree();
  if (free) {
    lines.push(`<p class="shop-notice-line is-good">${escapeHtml(tr('shop.freePending', 'Umowa z Automatem: następny zakup jest darmowy.'))}</p>`);
  } else if (game.stats && game.stats.vendingContract) {
    lines.push(`<p class="shop-notice-line is-warn">${escapeHtml(tr('shop.freeUsed', 'Umowa z Automatem wykorzystana — następny pakt będzie groźniejszy.'))}</p>`);
  }
  const debt = game.spiritLoanDebt || 0;
  if (debt > 0) {
    lines.push(`<p class="shop-notice-line is-debt">${escapeHtml(tr('shop.loanDebt', 'Dług u Ducha: pozostało {count} żetonów.').replace('{count}', String(debt)))}</p>`);
  }
  if (game.stats && game.stats.tokenInterest) {
    if ((game.shopSpentThisWave || 0) > 0) {
      lines.push(`<p class="shop-notice-line is-warn">${escapeHtml(tr('shop.interestSpent', 'Wydano już {spent} ż. w automacie — premia odsetek +1 za brak zakupów przepadnie.').replace('{spent}', formatNumber(game.shopSpentThisWave)))}</p>`);
    } else {
      lines.push(`<p class="shop-notice-line">${escapeHtml(tr('shop.interest', 'Odsetki: +1 żeton za falę bez zakupów w automacie i +2 żetony przy starcie z co najmniej 6 żetonami.'))}</p>`);
    }
  }
  if (game.stats && game.stats.mirrorReward && game.mutator && game.mutator.id === 'mirror') {
    const spent = !!game.dashUsedThisWave;
    lines.push(`<p class="shop-notice-line ${spent ? 'is-warn' : 'is-good'}">${escapeHtml(tr(spent ? 'shop.mirrorSpent' : 'shop.mirrorReady', 'Lustrzana Nagroda: +1 żeton za falę bez Dasha.'))}</p>`);
  }
  E.shopNotice.hidden = lines.length === 0;
  E.shopNotice.innerHTML = lines.join('');
}

function renderShopLoan() {
  if (!E.shopLoan) return;
  const show = typeof game.canTakeSpiritLoan === 'function' && game.canTakeSpiritLoan();
  E.shopLoan.hidden = !show;
  E.shopLoan.disabled = !show;
}

function renderShop() {
  if (!E.shopItems) return;
  setText(E.shopTokens, formatNumber(game.tokens));
  const title = tr('shop.title', 'AUTOMAT');
  setText(E.shopTitle, title);
  renderShopNotice();
  renderShopLoan();
  const free = typeof game.canUseVendingFree === 'function' && game.canUseVendingFree();
  E.shopItems.innerHTML = SHOP_ITEMS.map((item) => {
    const cost = game.getShopCost(item.id);
    const usable = typeof game.isShopItemUsable === 'function' ? game.isShopItemUsable(item.id) : true;
    let reason = '';
    if (!usable) {
      if (item.id === 'life') reason = tr('shop.maxLives', 'MAKS. ŻYĆ');
      else if (item.id === 'discard') reason = tr('shop.noOffers', 'BRAK OFERT');
      else if (item.id === 'stack') reason = tr('shop.noTarget', 'BRAK CELU');
    }
    const isFree = free && usable;
    const disabled = !canBuyShopItem(item.id);
    const afford = free || game.tokens >= cost;
    const badge = isFree
      ? `<em class="shop-free">${escapeHtml(tr('shop.freeBadge', 'GRATIS'))}</em>`
      : reason
        ? `<em>${escapeHtml(reason)}</em>`
        : '';
    const costNumber = isFree ? `<s>${cost}</s>` : `<b>${cost}</b>`;
    const aria = isFree
      ? `${item.name}, ${item.desc} ${tr('shop.freeBadge', 'GRATIS')}.`
      : `${item.name}, ${item.desc} ${tr('shop.tokens', 'ŻETONY')}: ${cost}.`;
    return `
      <button type="button" class="shop-item${disabled ? ' is-disabled' : ''}${afford ? '' : ' is-poor'}${isFree ? ' is-free' : ''}" data-shop-id="${escapeAttr(item.id)}"
        style="--shop-color:${item.color};--shop-rgb:${hexToRgb(item.color)}" ${disabled ? 'disabled' : ''}
        aria-label="${escapeAttr(aria)}">
        <span class="shop-ico"><svg class="icon" aria-hidden="true"><use href="#${item.icon}"></use></svg></span>
        <span class="shop-body">
          <strong class="shop-name">${escapeHtml(item.name)}</strong>
          <span class="shop-desc">${escapeHtml(item.desc)}</span>
        </span>
        <span class="shop-cost">${badge}${costNumber} <svg class="icon icon-xs" aria-hidden="true"><use href="#i-gem"></use></svg></span>
      </button>`;
  }).join('');
  E.shopItems.querySelectorAll('.shop-item').forEach((btn) => {
    btn.addEventListener('click', () => buyShopItem(btn.dataset.shopId));
  });
}

function openShop() {
  if (!game.canUseShop() || game.discardPending || ui.recycleMode || game.doublePickRemaining > 0) return;
  synth.ensure();
  synth.sfxUI();
  renderShop();
  setOverlay('shop');
  announce(tr('shop.title', 'AUTOMAT'));
}

function closeShop() {
  if (ui.overlay !== 'shop') return;
  synth.ensure();
  synth.sfxUI();
  syncDraftFromGame();
  if (ui.draftInfo) {
    buildUpgradeCards(ui.draftInfo);
    setOverlay('upgrade');
  } else {
    setOverlay(null);
  }
}

function buyShopItem(id) {
  if (!game.canUseShop()) return null;
  synth.ensure();
  const result = game.buyShopItem(id);
  if (!result) {
    synth.sfxUI();
    return null;
  }
  recordInput('shop', { item: id });
  processEvents(game.drainEvents());
  syncDraftFromGame();
  if (result.item === 'discard') {
    if (ui.overlay === 'shop') {
      if (ui.draftInfo) {
        buildUpgradeCards(ui.draftInfo);
        setOverlay('upgrade');
      } else {
        setOverlay(null);
      }
    } else if (ui.draftInfo) {
      buildUpgradeCards(ui.draftInfo);
    }
  } else {
    if (ui.draftInfo) buildUpgradeCards(ui.draftInfo);
    if (ui.overlay === 'shop') {
      renderShop();
      const first = E.shopItems.querySelector('.shop-item:not(:disabled)');
      if (first) focusElement(first);
    }
  }
  updateHUD();
  return result;
}

function takeShopLoan() {
  if (!game.canUseShop()) return null;
  synth.ensure();
  const result = typeof game.takeSpiritLoan === 'function' ? game.takeSpiritLoan() : null;
  if (!result) {
    synth.sfxUI();
    return null;
  }
  recordInput('shop', { item: 'loan' });
  processEvents(game.drainEvents());
  syncDraftFromGame();
  if (ui.overlay === 'shop') {
    renderShop();
    const first = E.shopItems.querySelector('.shop-item:not(:disabled)');
    if (first) focusElement(first);
  }
  updateHUD();
  return result;
}

// ---------------------------------------------------------------------------
// Records, achievements, share card and game over
// ---------------------------------------------------------------------------
function commitRecords() {
  if (!isRunLive() || ui.replay.active) return false;
  let changed = false;
  if (game.score > save.bestScore) {
    save.bestScore = game.score;
    changed = true;
  }
  if (game.level > save.bestWave) {
    save.bestWave = game.level;
    changed = true;
  }
  if (changed) persistSave();
  return changed;
}

function announceAchievements(fresh) {
  if (!fresh || !fresh.length) return;
  for (const def of fresh) {
    const sparks = Math.max(0, Math.floor(Number(def.sparks) || 0));
    const msg = `${lang() === 'en' ? 'Achievement unlocked' : 'Osiągnięcie odblokowane'}: ${def.name}!${sparks > 0 ? ` +${sparks} ✦` : ''}`;
    announce(msg);
    const p = toS(game.pac.x, game.pac.y);
    fx.text(p.x, Math.max(36, p.y - 52), `TROFEA: ${def.name.toUpperCase()}${sparks > 0 ? ` +${sparks}✦` : ''}`, {
      color: def.color || '#ffe14a',
      size: 14,
      life: 1.8,
      vy: -16,
    });
    fx.sparkle(p.x, p.y - 20, def.color || '#ffe14a', 12);
    synth.sfxEvolution();
  }
  if (ui.overlay === 'achievements') renderAchievements();
  if (ui.overlay === 'menu') refreshMenu();
}

function evaluateRunAchievements(extra = {}) {
  if (ui.replay.active) return [];
  const fresh = evaluateAchievements(save, {
    game,
    mode: game.mode,
    ascension: game.ascension || 0,
    extra,
  });
  if (fresh.length) {
    persistSave();
    announceAchievements(fresh);
  }
  return fresh;
}

function commitRunTotals(stats) {
  const st = save.stats || (save.stats = {});
  st.totalDots = (st.totalDots || 0) + (stats.dots || 0);
  st.totalGhosts = (st.totalGhosts || 0) + (stats.ghosts || 0);
  st.totalBosses = (st.totalBosses || 0) + (stats.bossKills || 0);
  st.totalTokens = (st.totalTokens || 0) + (stats.tokens || 0);
  st.tokensSpent = (st.tokensSpent || 0) + (stats.tokensSpent || 0);
  st.playTime = (st.playTime || 0) + (stats.time || 0);
  st.totalLevels = (st.totalLevels || 0) + (stats.levelsCleared || 0);
  st.totalEvents = (st.totalEvents || 0) + (stats.eventsResolved || 0);
}

function finalizeRunOnGameOver(e) {
  const stats = e.stats || {};
  const iso = new Date().toISOString();
  save.activeRun = null;
  if (ui.recording) {
    save.lastReplay = finalizeRecording(ui.recording, {
      score: e.score,
      level: e.level,
      duration: stats.time || 0,
      finished: true,
    });
    ui.recording = null;
  }
  const prevBest = save.bestScore;
  if (e.score > save.bestScore) save.bestScore = e.score;
  if (e.level > save.bestWave) save.bestWave = e.level;
  if (e.mode === 'roguelite' && (e.ascension || 0) > (save.bestAscension || 0) && (e.level || 1) > 1) {
    save.bestAscension = e.ascension;
  }
  commitRunTotals(stats);
  save.runs = Math.max(1, save.runs || 1);
  recordRunStats(save, {
    mode: e.mode || game.mode,
    character: game.character || 'none',
    score: e.score,
    level: e.level,
    time: stats.time || 0,
    bosses: stats.bossKills || 0,
    tokens: stats.tokens || 0,
    victory: !!e.victory,
    ascension: e.ascension || 0,
  });
  const sparksEarned = computeRunSparks({
    mode: e.mode || game.mode,
    score: e.score,
    level: e.level,
    bosses: stats.bossKills || 0,
    ascension: e.ascension || 0,
  });
  save.sparks = Math.max(0, Math.floor(Number(save.sparks) || 0)) + sparksEarned;
  addHistoryEntry(save, {
    date: iso,
    mode: e.mode || game.mode,
    seed: game.seed || '',
    score: e.score,
    level: e.level,
    time: stats.time || 0,
    character: game.character || 'classic',
    ascension: game.ascension || 0,
    cause: e.victory ? 'victory' : 'ghost',
    augments: Object.keys(game.upgradeCounts || {}).filter((id) => (game.upgradeCounts[id] || 0) > 0),
  });
  if (e.mode === 'classic') {
    const res = recordClassicScore(save, { score: e.score, level: e.level, date: iso });
    ui.lastClassicRank = res.rank;
  }
  if (e.mode === 'daily') {
    const key = dateKeyUTC();
    if (!save.daily) save.daily = {};
    save.daily[key] = {
      score: e.score,
      level: e.level,
      time: stats.time || 0,
      character: game.character || 'classic',
    };
  }
  if (game.seed && /^W\d{6}$/.test(game.seed)) {
    recordWeeklyRun(save, game.seed, {
      score: e.score,
      level: e.level,
      time: stats.time || 0,
      character: game.character || 'classic',
      medal: typeof weeklyMedalForScore === 'function' ? weeklyMedalForScore(e.score) : null,
    });
  }
  const activeSynList = activeSynergies(game.upgradeCounts || {});
  const discovery = typeof game.getCodexDiscovery === 'function'
    ? game.getCodexDiscovery()
    : {
        augments: Object.keys(game.upgradeCounts || {}).filter((id) => (game.upgradeCounts[id] || 0) > 0),
        evolutions: Object.keys(game.upgradeCounts || {}).filter((id) => (game.upgradeCounts[id] || 0) > 0 && UPGRADES[id]?.rarity === 'evolution'),
        synergies: activeSynList.map((s) => s.id),
        bosses: Array.isArray(stats.bossIds) ? stats.bossIds : [],
        curses: Array.isArray(game.curses) ? game.curses : [],
      };
  const codexResult = recordCodexProgress(save, discovery);
  ui.lastCodexAdded = codexResult.totalAdded || 0;
  const streak = computeDailyStreak(save.daily, dateKeyUTC());
  const extra = {
    cycleCleared: !!ui.cycleClearedThisRun,
    finishedDaily: e.mode === 'daily',
    synergyCount: activeSynList.length,
    dailyStreak: streak.best,
    codexTotal: getCodexCount(save),
  };
  const fresh = evaluateAchievements(save, {
    game,
    mode: e.mode || game.mode,
    ascension: e.ascension || 0,
    extra,
  });
  const bountyResult = evaluateBounties(save, {
    score: e.score,
    level: e.level,
    stats,
    synergyCount: activeSynList.length,
    cursesCount: Array.isArray(game.curses) ? game.curses.length : 0,
  });
  const totalSparksEarned = sparksEarned + (bountyResult.sparksEarned || 0);
  refreshUnlockedCharacters(save);
  persistSave();
  return { prevBest, fresh, extra, sparksEarned: totalSparksEarned, codexAdded: codexResult.totalAdded || 0, bountiesCompleted: bountyResult.completed || [] };
}

function fillGameover(e, isNewRecord, fresh = [], sparksEarned = 0, prevBestScore = 0, codexAdded = 0, bountiesCompleted = []) {
  const stats = e.stats || {};
  const biome = game.getBiome();
  const mode = e.mode || game.mode;
  setText(E.gameoverKicker, `${biome.name} • FALA ${e.level} • ${modeLabel(mode).toUpperCase()}`);
  E.gameoverBadge.hidden = !isNewRecord;
  if (isNewRecord) {
    E.gameoverBadge.innerHTML = `<svg class="icon icon-xs"><use href="#i-trophy"></use></svg> ${lang() === 'en' ? 'NEW RECORD' : 'NOWY REKORD'}`;
  }
  setText(E.gameoverTitle, e.victory ? tr('victory.title', 'ZWYCIĘSTWO!') : tr('gameover.title', 'KONIEC GRY'));
  if (e.victory) setText(E.gameoverKicker, `${biome.name} • FALA ${e.level} • ${tr('victory.badge', 'ZWYCIĘSTWO')}`);
  setText(E.gameoverScore, formatNumber(e.score));
  setText(
    E.gameoverRecord,
    `${lang() === 'en' ? 'BEST' : 'REKORD'}: ${formatNumber(save.bestScore)} • ${lang() === 'en' ? 'RUNS' : 'BIEGÓW'}: ${save.runs}`,
  );
  if (E.gameoverSparks) {
    setText(
      E.gameoverSparks,
      lang() === 'en'
        ? `+${formatNumber(sparksEarned)} ✦ sparks for this run • ${formatNumber(save.sparks || 0)} total`
        : `+${formatNumber(sparksEarned)} ✦ iskier za ten bieg • razem ${formatNumber(save.sparks || 0)}`,
    );
  }
  const charDef = getCharacter(game.character || 'classic');
  const metaBits = [];
  if (mode === 'classic') {
    metaBits.push(`ARCADE TOP 10: ${ui.lastClassicRank >= 0 ? `#${ui.lastClassicRank + 1}` : '—'}`);
  }
  if (mode === 'daily') metaBits.push(`DAILY ${dateKeyUTC()}`);
  if (game.seed && mode !== 'classic') metaBits.push(`SEED ${displaySeed(game.seed)}`);
  if (mode === 'roguelite' && game.ascension > 0) metaBits.push(`ASCENSION ${game.ascension}`);
  if (charDef) metaBits.push(charDef.name.toUpperCase());
  setText(E.gameoverMeta, metaBits.join(' • '));

  const cells = [
    ['FALA', String(e.level), 'is-cyan'],
    ['CZAS', formatTime(stats.time), ''],
    ['KROPKI', formatNumber(stats.dots || 0), ''],
    ['DUCHY', formatNumber(stats.ghosts || 0), 'is-gold'],
    ['BOSSY', formatNumber(stats.bossKills || 0), ''],
    ['KRYSZTAŁY', formatNumber(stats.fruits || 0), ''],
    ['KOMBO', `×${formatMult(stats.bestCombo || 1)}`, 'is-gold'],
    ['SZAŁY', formatNumber(stats.frenzies || 0), ''],
    ['TARCZE', formatNumber(stats.shieldBlocks || 0), ''],
    ['ŻETONY', formatNumber(stats.tokens || 0), ''],
    ['WYDARZENIA', formatNumber(stats.eventsResolved || 0), ''],
    ['ISKRY', `+${formatNumber(sparksEarned)}`, 'is-gold'],
  ];
  E.gameoverGrid.innerHTML = cells
    .map(([label, value, cls]) => `<div class="result-cell ${cls}"><span>${label}</span><strong>${value}</strong></div>`)
    .join('');

  const owned = Object.entries(game.upgradeCounts || {}).filter(([, count]) => count > 0);
  const activeSyn = activeSynergies(game.upgradeCounts || {});
  const synergyHtml = activeSyn
    .map(
      (s) => `<span class="recap-chip recap-synergy" style="--aug-color:#ffd45c" title="${escapeAttr(s.desc)}"><svg class="icon" aria-hidden="true"><use href="#i-spark"></use></svg>${escapeHtml(s.name)}${s.trio ? ' <b>TRIO</b>' : ''}</span>`,
    )
    .join('');
  const freshHtml = (fresh || [])
    .map(
      (def) => `<span class="recap-chip recap-achievement" style="--aug-color:${def.color || '#ffe14a'}" title="${escapeAttr(def.desc)}"><svg class="icon" aria-hidden="true"><use href="#i-trophy"></use></svg>${escapeHtml(def.name)} <b>TROFEUM</b></span>`,
    )
    .join('');
  if (!owned.length && !freshHtml) {
    const emptyMsg = lang() === 'en'
      ? mode === 'classic'
        ? 'Classic arcade — no augments. Only the score counts.'
        : mode === 'bossrush'
          ? 'Boss Rush — no augments. Just time and score.'
          : 'No augments — build your combo next run.'
      : mode === 'classic'
        ? 'Klasyczny arcade — bez augmentów. Liczy się tylko wynik.'
        : mode === 'bossrush'
          ? 'Boss Rush — bez augmentów. Tylko czas i wynik.'
          : 'Bez augmentów — następnym razem zbuduj swoją kombinację.';
    E.gameoverAugments.innerHTML = `<span class="empty-note">${escapeHtml(emptyMsg)}</span>`;
  } else {
    E.gameoverAugments.innerHTML =
      freshHtml +
      synergyHtml +
      owned
        .map(([id, count]) => {
          const u = UPGRADES[id];
          if (!u) return '';
          return `<span class="recap-chip" style="--aug-color:${u.color}" title="${escapeAttr(u.desc)}"><svg class="icon" aria-hidden="true"><use href="#${u.icon}"></use></svg>${escapeHtml(u.name)}${count > 1 ? ` <b>×${count}</b>` : ''}</span>`;
        })
        .join('');
  }
  if (E.gameoverGoals) {
    const goals = buildPostRunGoals({
      save,
      runScore: e.score || 0,
      runWave: e.level || 1,
      prevBestScore,
      prevBestWave: save.bestWave || 1,
      codexAdded,
      bountiesCompleted,
      lang: lang(),
    });
    if (goals.length) {
      E.gameoverGoals.hidden = false;
      E.gameoverGoals.innerHTML = `<div class="gameover-goals-head">${escapeHtml(tr('gameover.nextGoals', 'NASTĘPNE CELE'))}</div>` +
        goals.map((g) => `
          <div class="goal-chip${g.highlight ? ' is-highlight' : ''}">
            <svg class="icon icon-xs" aria-hidden="true"><use href="#${g.icon}"></use></svg>
            <div class="goal-chip-body">
              <div class="goal-chip-top"><strong>${escapeHtml(g.label)}</strong><span>${escapeHtml(g.text)}</span></div>
              <div class="goal-chip-bar"><i style="width:${Math.round((g.ratio || 0) * 100)}%"></i></div>
            </div>
          </div>`).join('');
    } else {
      E.gameoverGoals.hidden = true;
      E.gameoverGoals.innerHTML = '';
    }
  }
  if (E.btnRetrySeed) {
    const canRetrySeed = mode === 'roguelite' && !!game.seed;
    E.btnRetrySeed.hidden = !canRetrySeed;
    E.btnRetrySeed.disabled = !canRetrySeed;
  }
  if (E.btnSaveReplay) E.btnSaveReplay.disabled = !save.lastReplay;
  if (E.btnShareCard) E.btnShareCard.disabled = false;
}

function fillVictory(e, unlock = {}) {
  const stats = e.stats || {};
  if (E.victoryKicker) {
    setText(
      E.victoryKicker,
      `${game.getBiome().name.toUpperCase()} • ${tr('victory.kicker', 'FALA 12 • WŁADCA POPIOŁU POKONANY')}`,
    );
  }
  if (E.victoryTitle) setText(E.victoryTitle, tr('victory.title', 'ZWYCIĘSTWO!'));
  if (E.victoryText) setText(E.victoryText, tr('victory.text', 'Pokonałeś Władcę Popiołu i domknąłeś drugi cykl światów.'));
  if (E.victoryUnlock) {
    let msg = '';
    if (unlock.newLevel !== null && unlock.newLevel !== undefined) {
      msg = tr('victory.unlocked', 'Odblokowano Ascension {level}: {name}')
        .replace('{level}', String(unlock.newLevel))
        .replace('{name}', getAscension(unlock.newLevel).name);
    } else if (unlock.maxed) {
      msg = tr('victory.maxed', 'Ascension 10 odblokowane — najwyższy poziom trudności.');
    } else if (unlock.dailyBlocked) {
      msg = tr('victory.dailyNote', 'Bieg dzienny nie zmienia odblokowania Ascension.');
    }
    E.victoryUnlock.hidden = !msg;
    E.victoryUnlock.textContent = msg;
    E.victoryUnlock.classList.toggle('is-new', !!(unlock.newLevel !== null && unlock.newLevel !== undefined));
  }
  const cells = [
    ['FALA', String(e.level), 'is-cyan'],
    ['WYNIK', formatNumber(e.score || 0), 'is-gold'],
    ['CZAS', formatTime(stats.time), ''],
    ['ŻYCIA', formatNumber(e.lives || 0), ''],
    ['DUCHY', formatNumber(stats.ghosts || 0), ''],
    ['BOSSY', formatNumber(stats.bossKills || 0), ''],
    ['KOMBO', `×${formatMult(stats.bestCombo || 1)}`, 'is-gold'],
    ['SZAŁY', formatNumber(stats.frenzies || 0), ''],
    ['ŻETONY', formatNumber(e.tokens || 0), ''],
    ['ASCENSION', String(e.ascension || 0), 'is-cyan'],
  ];
  if (E.victoryGrid) {
    E.victoryGrid.innerHTML = cells
      .map(([label, value, cls]) => `<div class="result-cell ${cls}"><span>${label}</span><strong>${value}</strong></div>`)
      .join('');
  }
}

function continueAfterVictory() {
  if (ui.overlay !== 'victory') return false;
  ui.victoryInfo = null;
  setOverlay(null);
  ui.pendingUpgradeAt = performance.now() + 140;
  synth.ensure();
  synth.sfxUI();
  announce(lang() === 'en' ? 'Endless mode continues. Choose an augment.' : 'Kontynuujesz bez końca. Wybierz augment.');
  return true;
}

function finishRunFromVictory() {
  if (ui.overlay !== 'victory') return false;
  ui.victoryInfo = null;
  setOverlay(null);
  if (!game.retireRun('victory')) return false;
  processEvents(game.drainEvents());
  return true;
}

function downloadShareCard() {
  try {
    const date = new Date().toISOString().slice(0, 10);
    const data = buildShareCardData({
      game,
      save,
      mode: game.mode,
      seed: game.seed || dateKeyUTC(),
      date,
      character: game.character || 'classic',
    });
    data.owned = (data.owned || []).map((entry) => ({
      ...entry,
      name: UPGRADES[entry.id]?.name || entry.id,
    }));
    const canvas = document.createElement('canvas');
    canvas.width = SHARECARD_WIDTH;
    canvas.height = SHARECARD_HEIGHT;
    const ctx = canvas.getContext('2d');
    drawShareCard(ctx, data);
    const done = (blob) => {
      if (!blob) {
        announce('Nie udało się wygenerować karty wyniku.');
        return;
      }
      downloadBlob(blob, 'neon-chomp-wynik.png');
      synth.sfxUI();
      announce('Karta wyniku PNG została pobrana.');
    };
    if (typeof canvas.toBlob === 'function') canvas.toBlob(done, 'image/png');
    else {
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = 'neon-chomp-wynik.png';
      a.click();
    }
  } catch {
    announce('Nie udało się wygenerować karty wyniku.');
  }
}

function downloadReplayFile() {
  const rec = normalizeReplay(save.lastReplay);
  if (!rec) {
    announce('Brak zapisanej powtórki.');
    return;
  }
  const blob = new Blob([serializeReplay(rec)], { type: 'application/json' });
  downloadBlob(blob, 'neon-chomp-replay.json');
  synth.sfxUI();
  announce('Powtórka zapisana jako JSON.');
}

function fillPauseStats() {
  setText(E.pauseWave, String(game.level));
  setText(E.pauseScore, formatNumber(game.score));
  setText(E.pauseFrenzy, game.frenzyTimer > 0 ? `${game.frenzyTimer.toFixed(1)} s` : `${Math.floor(game.frenzyMeter)}%`);
  setText(E.pauseSeed, game.seed ? displaySeed(game.seed) : '—');
}

function setFrenzyVisual(active) {
  E.app.classList.toggle('frenzy-active', !!active);
}

// ---------------------------------------------------------------------------
// Side panels: achievements, statistics, tutorial
// ---------------------------------------------------------------------------
function openSettingsPanel(returnKey) {
  ui.settingsReturn = returnKey || (ui.overlay && ui.overlay !== 'settings' ? ui.overlay : 'menu');
  ui.remapAction = null;
  ui.remapMessage = '';
  if (E.settingsNote) E.settingsNote.textContent = lang() === 'en'
    ? 'The save covers records, achievements, settings, capsules and run history.'
    : 'Zapis obejmuje rekordy, osiągnięcia, ustawienia, kapsuły i historię biegów.';
  if (E.settingsVersion) {
    E.settingsVersion.textContent = `v${PWA_CACHE_NAME.replace('neon-chomp-v', '')}`;
  }
  renderKeyRemap();
  synth.ensure();
  synth.sfxUI();
  setOverlay('settings');
  announce(tr('settings.title', 'Ustawienia'));
}

function closeSettingsPanel() {
  if (ui.overlay !== 'settings') return;
  const back = ui.settingsReturn || 'menu';
  ui.remapAction = null;
  ui.remapMessage = '';
  synth.ensure();
  synth.sfxUI();
  if (back === 'pause') {
    if (game.paused) {
      fillPauseStats();
      setOverlay('pause');
    } else {
      setOverlay('menu');
    }
    return;
  }
  if (back === 'menu') {
    refreshMenu();
    setOverlay('menu');
    return;
  }
  if (back === 'upgrade' && game.state === 'levelclear' && ui.draftInfo) {
    buildUpgradeCards(ui.draftInfo);
    setOverlay('upgrade');
    return;
  }
  if (back === 'gameover') {
    setOverlay('gameover');
    return;
  }
  setOverlay('menu');
}

function renderAchievements() {
  if (!E.achievementsList) return;
  const prog = achievementProgress(save);
  setText(E.achievementsProgress, `${prog.unlocked} / ${prog.total}`);
  setText(E.achievementsTitle, lang() === 'en' ? 'ACHIEVEMENTS' : 'OSIĄGNIĘCIA');
  if (E.achievementsSparks) {
    setText(E.achievementsSparks, `✦ ${formatNumber(save.sparks || 0)} ${lang() === 'en' ? 'SPARKS' : 'ISKIER'}`);
  }
  if (E.achievementsBounties) {
    const bViews = bountyCardViews(save);
    if (bViews.length) {
      E.achievementsBounties.innerHTML =
        `<div class="bounties-head">${escapeHtml(tr('bounties.title', 'AKTYWNE MISJE'))}</div>` +
        `<div class="bounties-grid">${bViews.map((b) => `
          <div class="bounty-card">
            <span class="bounty-ico" aria-hidden="true"><svg class="icon icon-xs"><use href="#${b.icon}"></use></svg></span>
            <div class="bounty-body">
              <strong>${escapeHtml(b.name)} <span>+${b.reward} ✦</span></strong>
              <small>${escapeHtml(b.desc)}</small>
            </div>
          </div>`).join('')}</div>`;
    } else {
      E.achievementsBounties.innerHTML = '';
    }
  }
  E.achievementsList.innerHTML = ACHIEVEMENTS.map((def) => {
    const unlocked = isAchievementUnlocked(save, def.id);
    const reward = def.reward && CHARACTERS[def.reward]
      ? `<span class="achievement-reward">${lang() === 'en' ? 'Unlocks capsule' : 'Odblokowuje kapsułę'}: ${escapeHtml(CHARACTERS[def.reward].name)}</span>`
      : '';
    const sparks = Math.max(0, Math.floor(Number(def.sparks) || 0));
    const sparksTag = sparks > 0
      ? `<span class="achievement-sparks">+${formatNumber(sparks)} ✦</span>`
      : '';
    const progInfo = !unlocked ? getAchievementProgress(def.id, save) : null;
    const progBar = progInfo
      ? `<div class="achievement-prog"><div class="achievement-prog-bar"><i style="width:${Math.round(progInfo.ratio * 100)}%"></i></div><span>${progInfo.current} / ${progInfo.target}</span></div>`
      : '';
    return `
      <div class="achievement-card${unlocked ? ' is-unlocked' : ' is-locked'}" style="--ach-color:${def.color || '#ffe14a'};--ach-rgb:${hexToRgb(def.color || '#ffe14a')}">
        <span class="achievement-ico" aria-hidden="true"><svg class="icon"><use href="#${def.icon}"></use></svg></span>
        <span class="achievement-body">
          <strong>${escapeHtml(def.name)} ${sparksTag}</strong>
          <span>${escapeHtml(def.desc)}</span>
          ${reward}
          ${progBar}
        </span>
        <span class="achievement-state" aria-label="${unlocked ? 'Zdobyte' : 'Zablokowane'}">${unlocked ? '✓' : '—'}</span>
      </div>`;
  }).join('');
}

function openAchievements() {
  renderAchievements();
  synth.ensure();
  synth.sfxUI();
  ui.settingsReturn = ui.overlay || 'menu';
  setOverlay('achievements');
  announce(lang() === 'en' ? 'Achievements.' : 'Osiągnięcia.');
}

function renderStats() {
  if (!E.statsSummary) return;
  const hs = computeHistoryStats(save);
  const st = save.stats || {};
  const prog = achievementProgress(save);
  const cards = [
    [lang() === 'en' ? 'RUNS' : 'BIEGI', formatNumber(hs.total), ''],
    [lang() === 'en' ? 'BEST SCORE' : 'NAJLEPSZY WYNIK', formatNumber(save.bestScore), 'is-gold'],
    [lang() === 'en' ? 'BEST WAVE' : 'NAJLEPSZA FALA', String(save.bestWave || 1), 'is-cyan'],
    [lang() === 'en' ? 'AVG WAVE' : 'ŚREDNIA FALA', hs.avgLevel.toFixed(1), ''],
    [lang() === 'en' ? 'AVG SCORE' : 'ŚREDNI WYNIK', formatNumber(hs.avgScore), ''],
    [lang() === 'en' ? 'PLAY TIME' : 'CZAS GRY', formatTime(st.playTime || 0), ''],
    [lang() === 'en' ? 'DOTS' : 'KROPKI', formatNumber(st.totalDots || 0), ''],
    [lang() === 'en' ? 'GHOSTS' : 'DUCHY', formatNumber(st.totalGhosts || 0), ''],
    [lang() === 'en' ? 'BOSSES' : 'BOSSY', formatNumber(st.totalBosses || 0), ''],
    [lang() === 'en' ? 'TOKENS SPENT' : 'ŻETONY WYDANE', formatNumber(st.tokensSpent || 0), ''],
    [lang() === 'en' ? 'ACHIEVEMENTS' : 'OSIĄGNIĘCIA', `${prog.unlocked}/${prog.total}`, 'is-cyan'],
    [lang() === 'en' ? 'BEST ASCENSION' : 'NAJWYŻSZA ASCENSION', String(save.bestAscension || 0), ''],
    [lang() === 'en' ? 'EVENTS' : 'WYDARZENIA', formatNumber(st.totalEvents || 0), ''],
    [lang() === 'en' ? 'SPARKS' : 'ISKIER', formatNumber(save.sparks || 0), 'is-gold'],
  ];
  E.statsSummary.innerHTML = cards
    .map(([label, value, cls]) => `<div class="stat-card ${cls}"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`)
    .join('');
  const fav = (hs.favoriteAugments || [])
    .map((a) => `${UPGRADES[a.id]?.name || a.id} ×${a.count}`)
    .join(' • ');
  if (fav) E.statsSummary.innerHTML += `<p class="stats-fav"><b>${lang() === 'en' ? 'Favourite augments' : 'Ulubione augmenty'}:</b> ${escapeHtml(fav)}</p>`;

  const modeName = (id) => modeLabel(id);
  if (!hs.total) {
    E.statsHistory.innerHTML = `<p class="empty-note">${lang() === 'en' ? 'No finished runs yet. Play a run to fill the journal.' : 'Brak ukończonych biegów. Rozegraj bieg, aby zapełnić dziennik.'}</p>`;
  } else {
    E.statsHistory.innerHTML = save.history
      .slice(0, 15)
      .map((entry) => {
        const date = String(entry.date || '').replace('T', ' ').slice(0, 16);
        const seed = entry.mode === 'classic' ? 'ARCADE' : `SEED ${entry.seed || '—'}`;
        const extra = entry.mode === 'roguelite' && entry.ascension > 0 ? ` • A${entry.ascension}` : '';
        return `<div class="stats-row">
          <div class="stats-row-main"><strong>${formatNumber(entry.score)} pkt</strong><span>${escapeHtml(modeName(entry.mode))} • ${escapeHtml(seed)}${extra} • Fala ${entry.level}</span></div>
          <div class="stats-row-side"><span>${escapeHtml(date)}</span><em>${formatTime(entry.time || 0)}</em></div>
        </div>`;
      })
      .join('');
  }
  const top = Array.isArray(save.classicTop) ? save.classicTop : [];
  if (!top.length) {
    E.statsClassic.innerHTML = `<p class="empty-note">${lang() === 'en' ? 'No classic scores yet.' : 'Brak wyników w Klasycznym Arcade.'}</p>`;
  } else {
    E.statsClassic.innerHTML = top
      .map((entry, i) => `<div class="stats-row"><div class="stats-row-main"><strong>#${i + 1} • ${formatNumber(entry.score)} pkt</strong><span>Fala ${entry.level}</span></div><div class="stats-row-side"><span>${escapeHtml(String(entry.date || '').slice(0, 10))}</span></div></div>`)
      .join('');
  }
  const daily = hs.dailyHistory || [];
  const streakInfo = dailyStreakSummary(computeDailyStreak(save.daily, dateKeyUTC()), lang());
  if (!daily.length) {
    E.statsDaily.innerHTML = `<p class="empty-note">${escapeHtml(streakInfo.text)}<br>${lang() === 'en' ? 'No daily runs yet.' : 'Brak rozegranych biegów dziennych.'}</p>`;
  } else {
    E.statsDaily.innerHTML =
      `<p class="stats-streak-note">${escapeHtml(streakInfo.text)}</p>` +
      daily
        .map((entry) => `<div class="stats-row"><div class="stats-row-main"><strong>${escapeHtml(entry.date)} • ${formatNumber(entry.score)} pkt</strong><span>Fala ${entry.level} • ${formatTime(entry.time || 0)}</span></div></div>`)
        .join('');
  }
  if (E.statsWeekly) {
    const weekly = weeklyHistoryRows(save);
    if (!weekly.length) {
      E.statsWeekly.innerHTML = `<p class="empty-note">${lang() === 'en' ? 'No weekly challenge runs yet.' : 'Brak rozegranych wyzwań tygodnia.'}</p>`;
    } else {
      E.statsWeekly.innerHTML = weekly
        .map((entry) => {
          const medalLabel = entry.medal
            ? tr(`weekly.medal.${entry.medal}`, entry.medal.toUpperCase())
            : '';
          const medalChip = entry.medal
            ? `<span class="weekly-medal is-${escapeAttr(entry.medal)}">${escapeHtml(medalLabel)}</span>`
            : '';
          return `<div class="stats-row"><div class="stats-row-main"><strong>${escapeHtml(entry.week)} • ${formatNumber(entry.score)} pkt ${medalChip}</strong><span>Fala ${entry.level} • ${formatTime(entry.time || 0)}</span></div><div class="stats-row-side"><span>×${entry.runs}</span></div></div>`;
        })
        .join('');
    }
  }
  if (E.statsCodex) {
    const mastery = getCapsuleMasteryCount(save);
    const codexSum = getCodexSummary(save, {
      augments: Object.values(UPGRADES).filter((u) => u.rarity !== 'evolution' && u.rarity !== 'overdrive').length,
      evolutions: EVOLUTION_LIST.length,
      synergies: SYNERGIES.length,
      bosses: 4,
      curses: CURSES.length + ELITE_CURSES.length,
    });
    const rows = codexSummaryRows(codexSum, lang());
    const bossDefs = ['overlord', 'harbinger', 'ashlord', 'architect'].map((id) => GHOST_DEFS[id]).filter(Boolean);
    const bossGrid = codexGridItems(save, bossDefs, 'bosses');
    const curseGrid = codexGridItems(save, [...CURSES, ...ELITE_CURSES], 'curses');
    const evoGrid = codexGridItems(save, EVOLUTION_LIST, 'evolutions');
    const renderGrid = (title, items) => `
      <div class="codex-grid-block">
        <div class="codex-grid-title">${escapeHtml(title)}</div>
        <div class="codex-grid">${items.map((it) => `<span class="codex-chip${it.discovered ? ' is-found' : ' is-hidden'}" title="${escapeAttr(it.discovered ? `${it.name}: ${it.desc}` : '???')}">${escapeHtml(it.name)}</span>`).join('')}</div>
      </div>`;
    E.statsCodex.innerHTML =
      `<div class="codex-overall"><strong>${codexSum.discovered} / ${codexSum.total}</strong><span>${escapeHtml(tr('stats.masteredCapsules', 'Zdobyte kapsuły'))}: ${mastery.mastered}/${mastery.total} • ${codexSum.pct}%</span></div>` +
      rows.map((r) => `
        <div class="codex-row">
          <span class="codex-row-label">${escapeHtml(r.label)}</span>
          <div class="codex-row-bar"><i style="width:${r.pct}%"></i></div>
          <span class="codex-row-val">${r.count}/${r.total}</span>
        </div>`).join('') +
      renderGrid(lang() === 'en' ? 'Bosses' : 'Bossy', bossGrid) +
      renderGrid(lang() === 'en' ? 'Curses' : 'Klątwy', curseGrid) +
      renderGrid(lang() === 'en' ? 'Evolutions' : 'Ewolucje', evoGrid);
  }

  // Per-mode and per-character usage breakdown (v1.2).
  const modeLabels = {};
  for (const id of MODE_STAT_IDS) modeLabels[id] = modeLabel(id);
  const charLabels = { none: lang() === 'en' ? 'No capsule' : 'Bez kapsuły' };
  for (const id of CHAR_STAT_IDS) {
    if (CHARACTERS[id]) charLabels[id] = CHARACTERS[id].name;
  }
  const renderUsage = (rows, emptyText) => {
    if (!rows.length) return `<p class="empty-note">${escapeHtml(emptyText)}</p>`;
    return rows
      .map(
        (row) => `<div class="usage-row">
          <div class="usage-row-head"><strong>${escapeHtml(row.label)}</strong><span>${escapeHtml(usageSummaryText(row, lang()))}</span></div>
          <div class="usage-row-meta"><span>${lang() === 'en' ? 'Bosses' : 'Bossy'}: ${formatNumber(row.bosses)}</span><span>${lang() === 'en' ? 'Tokens' : 'Żetony'}: ${formatNumber(row.totalTokens)}</span></div>
        </div>`,
      )
      .join('');
  };
  if (E.statsModes) {
    const rows = usageRows(save.modeStats, MODE_STAT_IDS, modeLabels);
    E.statsModes.innerHTML = renderUsage(
      rows,
      lang() === 'en' ? 'No finished runs by mode yet.' : 'Brak ukończonych biegów w podziale na tryby.',
    );
  }
  if (E.statsChars) {
    const rows = usageRows(save.charStats, CHAR_STAT_IDS, charLabels);
    E.statsChars.innerHTML = renderUsage(
      rows,
      lang() === 'en' ? 'No finished runs by capsule yet.' : 'Brak ukończonych biegów w podziale na kapsuły.',
    );
  }
}

function openStats() {
  renderStats();
  synth.ensure();
  synth.sfxUI();
  ui.settingsReturn = ui.overlay || 'menu';
  setOverlay('stats');
  announce(tr('stats.title', 'Statystyki i historia'));
}

// ---------------------------------------------------------------------------
// Neon Wardrobe cosmetics shop (v1.2)
// ---------------------------------------------------------------------------
function renderCosmetics() {
  if (!E.cosmeticsGrid) return;
  const code = lang();
  setText(E.cosmeticsTitle, code === 'en' ? 'NEON WARDROBE' : 'SZATA NEONÓW');
  setText(E.cosmeticsSparks, cosmeticSparksLine(save.sparks || 0, code));
  const clean = normalizeCosmetics(save.ownedCosmetics, save.equipped);
  const sparks = Math.max(0, Math.floor(Number(save.sparks) || 0));
  E.cosmeticsGrid.innerHTML = COSMETIC_CATEGORIES.map((cat) => {
    const catLabel = cosmeticCategoryLabel(cat.id, code === 'en' ? cat.id : cat.name, code);
    const items = cosmeticsByCategory(cat.id)
      .map((item) => {
        const owned = clean.owned.includes(item.id);
        const isEquipped = clean.equipped[item.category] === item.id;
        const act = cosmeticActionState(item, { lang: code, owned, equipped: isEquipped, sparks });
        const swatch = (item.swatch || ['#ffe14a'])
          .map((hex) => `<i class="cosmetic-swatch" style="--sw:${escapeAttr(hex)}"></i>`)
          .join('');
        const badge = isEquipped
          ? `<span class="cosmetic-badge is-equipped">${escapeHtml(cosmeticStateText('equipped', code))}</span>`
          : owned
            ? `<span class="cosmetic-badge is-owned">${escapeHtml(cosmeticStateText('owned', code))}</span>`
            : `<span class="cosmetic-badge is-locked">${escapeHtml(cosmeticStateText('locked', code))}</span>`;
        const action = act.action === 'none'
          ? `<span class="cosmetic-equipped-mark" aria-hidden="true">✓</span>`
          : `<button type="button" class="btn btn-sm cosmetic-action cosmetic-action-${act.action}${act.disabled ? ' is-disabled' : ''}"
              data-cosmetic-id="${escapeAttr(item.id)}" data-cosmetic-action="${escapeAttr(act.action)}"${act.disabled ? ' disabled' : ''}
              aria-label="${escapeAttr(`${item.name}: ${act.label}`)}">${escapeHtml(act.label)}</button>`;
        return `
          <article class="cosmetic-card${isEquipped ? ' is-equipped' : ''}${owned ? ' is-owned' : ' is-locked'}" data-cosmetic-card="${escapeAttr(item.id)}">
            <div class="cosmetic-preview cosmetic-preview-${escapeAttr(item.category)}">${swatch}</div>
            <div class="cosmetic-body">
              <div class="cosmetic-head"><strong class="cosmetic-name">${escapeHtml(item.name)}</strong>${badge}</div>
              <p class="cosmetic-desc">${escapeHtml(item.desc)}</p>
              <div class="cosmetic-foot">${action}</div>
            </div>
          </article>`;
      })
      .join('');
    return `
      <section class="cosmetics-group" aria-label="${escapeAttr(catLabel)}">
        <h3 class="cosmetics-group-title"><svg class="icon icon-xs" aria-hidden="true"><use href="#${cat.icon}"></use></svg> ${escapeHtml(catLabel)}</h3>
        <div class="cosmetics-items">${items}</div>
      </section>`;
  }).join('');
}

function openCosmetics() {
  renderCosmetics();
  synth.ensure();
  synth.sfxUI();
  ui.settingsReturn = ui.overlay || 'menu';
  setOverlay('cosmetics');
  announce(lang() === 'en' ? 'Neon Wardrobe.' : 'Szata Neonów.');
}

function closeCosmetics() {
  if (ui.overlay !== 'cosmetics') return;
  synth.ensure();
  synth.sfxUI();
  refreshMenu();
  setOverlay('menu');
}

function buyCosmeticFromUI(id) {
  synth.ensure();
  const res = buyCosmetic(save, id);
  if (!res.ok) {
    synth.sfxContractFail();
    if (res.reason === 'sparks') {
      announce(lang() === 'en' ? `Not enough sparks. ${res.missing} short.` : `Brakuje ${res.missing} iskier.`);
    } else {
      announce(lang() === 'en' ? 'Cannot buy this item.' : 'Nie można kupić tej rzeczy.');
    }
    return res;
  }
  persistSave();
  applyCosmetics();
  renderCosmetics();
  refreshMenu();
  synth.sfxBuy();
  announce(lang() === 'en' ? `Bought: ${res.item.name}.` : `Kupiono: ${res.item.name}.`);
  if (ui.overlay === 'cosmetics') focusOverlayPrimary();
  return res;
}

function equipCosmeticFromUI(id) {
  synth.ensure();
  const res = equipCosmetic(save, id);
  if (!res.ok) {
    synth.sfxContractFail();
    return res;
  }
  persistSave();
  applyCosmetics();
  renderCosmetics();
  refreshMenu();
  synth.sfxUI();
  announce(lang() === 'en' ? `Equipped: ${res.item.name}.` : `Założono: ${res.item.name}.`);
  return res;
}

function renderTutorial() {
  const at = tutorialStepAt(ui.tutorialIndex, lang());
  const steps = at.steps;
  const index = at.index;
  const step = at.step;
  setText(E.tutorialStep, `${index + 1} / ${steps.length}`);
  setText(E.tutorialTitle, step.title);
  setText(E.tutorialText, step.text);
  E.tutorialDots.innerHTML = steps
    .map((_, i) => `<span class="tutorial-dot${i === index ? ' is-active' : ''}${i < index ? ' is-done' : ''}"></span>`)
    .join('');
  setText(E.btnTutorialNext, index === steps.length - 1
    ? (lang() === 'en' ? 'FINISH' : 'ZAKOŃCZ')
    : tr('tutorial.next', 'DALEJ'));
  setText(E.btnTutorialSkip, tr('tutorial.skip', 'POMIŃ'));
}

function openTutorial(returnKey) {
  ui.tutorialReturn = returnKey || (ui.overlay === 'menu' ? 'menu' : ui.overlay) || 'menu';
  ui.tutorialIndex = 0;
  renderTutorial();
  synth.ensure();
  synth.sfxUI();
  setOverlay('tutorial');
  announce(lang() === 'en' ? 'Interactive tutorial.' : 'Interaktywny samouczek.');
}

function closeTutorial(markDone = true) {
  if (markDone) {
    save.tutorialDone = true;
    persistSave();
  }
  const back = ui.tutorialReturn || 'menu';
  if (back === 'pause' && game.paused) {
    fillPauseStats();
    setOverlay('pause');
  } else if (back === 'upgrade' && game.state === 'levelclear' && ui.draftInfo) {
    buildUpgradeCards(ui.draftInfo);
    setOverlay('upgrade');
  } else {
    refreshMenu();
    setOverlay('menu');
  }
}

function tutorialNext() {
  const steps = tutorialSteps(lang());
  synth.ensure();
  synth.sfxUI();
  if (ui.tutorialIndex >= steps.length - 1) {
    closeTutorial(true);
    return;
  }
  ui.tutorialIndex++;
  renderTutorial();
  focusElement(E.btnTutorialNext);
}

// ---------------------------------------------------------------------------
// Settings actions: audio sliders, export/import/reset, confirmation
// ---------------------------------------------------------------------------
function askConfirm({ title, text, yesLabel, onYes, returnOverlay }) {
  ui.confirmAction = typeof onYes === 'function' ? onYes : null;
  ui.confirmReturn = returnOverlay || ui.overlay || 'menu';
  setText(E.confirmTitle, title || '');
  setText(E.confirmText, text || '');
  setText(E.btnConfirmYes, yesLabel || (lang() === 'en' ? 'YES' : 'TAK'));
  setText(E.btnConfirmCancel, lang() === 'en' ? 'CANCEL' : 'ANULUJ');
  synth.ensure();
  synth.sfxUI();
  setOverlay('confirm');
}

function closeConfirm(confirmed) {
  const action = confirmed ? ui.confirmAction : null;
  const back = ui.confirmReturn || ui.overlay || 'menu';
  ui.confirmAction = null;
  if (action) {
    // The action decides where we land (usually settings or pause).
    action();
    return;
  }
  if (back === 'settings') {
    openSettingsPanel(ui.settingsReturn || 'menu');
    return;
  }
  if (back === 'pause' && game.paused) {
    fillPauseStats();
    setOverlay('pause');
    return;
  }
  if (back === 'upgrade' && game.state === 'levelclear' && ui.draftInfo) {
    buildUpgradeCards(ui.draftInfo);
    setOverlay('upgrade');
    return;
  }
  if (back === 'gameover') setOverlay('gameover');
  else if (back === 'menu') setOverlay('menu');
  else setOverlay(null);
}

function resetSaveWithConfirm() {
  Object.assign(save, defaultSave());
  refreshUnlockedCharacters(save);
  ui.mode = 'roguelite';
  ui.character = save.character || 'classic';
  ui.ascension = 0;
  ui.remapAction = null;
  ui.remapMessage = '';
  if (E.seedInput) E.seedInput.value = '';
  applySettings();
  refreshMenu();
  persistSave();
  openSettingsPanel('menu');
  if (E.settingsNote) {
    E.settingsNote.textContent = lang() === 'en'
      ? 'Save has been reset to defaults.'
      : 'Zapis został zresetowany do ustawień domyślnych.';
  }
  announce(lang() === 'en' ? 'Save reset.' : 'Zapis zresetowany.');
}

function exportSaveFile() {
  const text = exportSave(save);
  downloadBlob(new Blob([text], { type: 'application/json' }), 'neon-chomp-save.json');
  if (E.settingsNote) {
    E.settingsNote.textContent = lang() === 'en'
      ? 'Save exported as neon-chomp-save.json.'
      : 'Zapis wyeksportowany jako neon-chomp-save.json.';
  }
  synth.ensure();
  synth.sfxUI();
  announce(lang() === 'en' ? 'Save exported.' : 'Zapis wyeksportowany.');
}

async function importSaveFromFile(file) {
  if (!file) return;
  try {
    const text = await file.text();
    const result = importSave(text);
    if (!result || !result.ok || !result.save) {
      if (E.settingsNote) E.settingsNote.textContent = result?.error || 'Nie udało się zaimportować zapisu.';
      synth.sfxContractFail();
      announce(result?.error || 'Nie udało się zaimportować zapisu.');
      return;
    }
    Object.assign(save, result.save);
    refreshUnlockedCharacters(save);
    ui.mode = normalizeMode(ui.mode);
    ui.character = save.unlockedCharacters.includes(save.character) ? save.character : 'classic';
    applySettings();
    refreshMenu();
    persistSave();
    openSettingsPanel(ui.settingsReturn || 'menu');
    if (E.settingsNote) {
      E.settingsNote.textContent = lang() === 'en'
        ? 'Save imported successfully.'
        : 'Zapis zaimportowany pomyślnie.';
    }
    synth.sfxUpgrade();
    announce(lang() === 'en' ? 'Save imported.' : 'Zapis zaimportowany.');
  } catch {
    if (E.settingsNote) E.settingsNote.textContent = 'Nie udało się odczytać pliku.';
    announce('Nie udało się odczytać pliku.');
  } finally {
    if (E.importFile) E.importFile.value = '';
  }
}

function applySettingChange(patch, opts = {}) {
  Object.assign(save.settings, patch);
  applySettings();
  persistSave();
  if (opts.sfx) {
    synth.ensure();
    synth.sfxUI();
  }
}

// ---------------------------------------------------------------------------
// Music selection + ability chips
// ---------------------------------------------------------------------------
function musicTrackForGame() {
  if (game.mode === 'bossrush') return 'boss';
  const info = game.getBossInfo ? game.getBossInfo() : null;
  if (info && info.kind === 'boss') return 'boss';
  return game.getBiome().id;
}

function isBeginnerWave1() {
  return game && game.mode === 'roguelite' && game.level === 1 && (game.ascension || 0) === 0;
}

function showWaveTip(text, duration = 4.5) {
  if (!E.uiWaveTip || !text) return;
  E.uiWaveTip.textContent = text;
  E.uiWaveTip.hidden = false;
  ui.waveTipTimer = Math.max(1.5, Number(duration) || 4.5);
}

function hideWaveTip() {
  ui.waveTipTimer = 0;
  if (E.uiWaveTip) E.uiWaveTip.hidden = true;
}

function abilityShortName(id) {
  const def = abilityDef(id);
  if (!def) return String(id || '').toUpperCase();
  if (lang() === 'en') return def.shortEn || def.nameEn || def.name || id.toUpperCase();
  return def.short || def.name || id.toUpperCase();
}

function abilityRomanLevel(level) {
  return level >= 3 ? 'III' : level === 2 ? 'II' : 'I';
}

function abilityKeyLabel(idOrSlot) {
  const keys = (save.settings && save.settings.keys) || DEFAULT_KEYS;
  if (idOrSlot === 0) return formatKeyCode(keys.dash || DEFAULT_KEYS.dash || 'KeyQ');
  if (idOrSlot === 1) return formatKeyCode(keys.bomb || DEFAULT_KEYS.bomb || 'KeyE');
  return formatKeyCode(keys[idOrSlot] || DEFAULT_KEYS[idOrSlot] || '');
}

function abilityKeyHint(idOrSlot) {
  if (idOrSlot === 0 || idOrSlot === 'dash') return `${abilityKeyLabel(0)}/⇧`;
  if (idOrSlot === 1 || idOrSlot === 'bomb') return `${abilityKeyLabel(1)}/2`;
  return abilityKeyLabel(idOrSlot);
}

function buildAbilityChips() {
  if (!E.abilityRow) return;
  const equipped = Array.isArray(game.equippedAbilities) ? game.equippedAbilities.slice(0, 2) : [];
  const equippedKey = equipped.map((s) => `${s.id}:${s.level || 1}`).join('|');
  ui._equippedKey = equippedKey;
  const nodes = [];
  const slotHtml = [0, 1].map((slotIdx) => {
    const slot = equipped[slotIdx];
    const hint = abilityKeyHint(slotIdx);
    if (!slot) {
      const emptyTitle = tr('power.slotEmpty', 'SLOT {slot} · PUSTY').replace('{slot}', String(slotIdx + 1));
      const emptySub = tr('power.emptyHint', 'Wybierz w drafcie');
      return `
        <button type="button" class="ability-chip is-empty" data-slot="${slotIdx}" aria-label="${escapeAttr(`${emptyTitle} — ${emptySub}`)}" disabled>
          <span class="ability-ico ability-ico-empty"><svg class="icon" aria-hidden="true"><use href="#i-spark"></use></svg></span>
          <span class="ability-info">
            <span class="ability-top">
              <strong class="ability-name">${escapeHtml(emptyTitle)}</strong>
              <kbd class="ability-key" data-role="key">${escapeHtml(hint)}</kbd>
            </span>
            <span class="ability-empty-sub">${escapeHtml(emptySub)}</span>
          </span>
        </button>`;
    }
    const def = abilityDef(slot.id) || ABILITY_DEFS.dash;
    const shortName = abilityShortName(slot.id);
    const lv = abilityRomanLevel(slot.level || 1);
    return `
      <button type="button" class="ability-chip" data-ability="${escapeAttr(slot.id)}" data-slot="${slotIdx}" style="--ab-color:${def.color};--ab-rgb:${hexToRgb(def.color)}" aria-label="${escapeAttr(def.name)}" disabled>
        <span class="ability-ico"><svg class="icon" aria-hidden="true"><use href="#${def.icon}"></use></svg></span>
        <span class="ability-info">
          <span class="ability-top">
            <strong class="ability-name">${escapeHtml(shortName)} <em class="ability-lv">${lv}</em></strong>
            <kbd class="ability-key" data-role="key">${escapeHtml(hint)}</kbd>
          </span>
          <span class="ability-bar"><i class="ability-fill" data-role="fill"></i></span>
          <span class="ability-meta"><b data-role="pct">0%</b></span>
        </span>
      </button>`;
  }).join('');
  E.abilityRow.innerHTML = slotHtml;
  const touchFrag = document.createDocumentFragment();
  for (const btn of E.abilityRow.querySelectorAll('.ability-chip:not(.is-empty)')) {
    const id = btn.dataset.ability;
    const slotIdx = Number(btn.dataset.slot) || 0;
    const slot = equipped[slotIdx] || { id, level: 1, charge: 0 };
    const def = abilityDef(id) || ABILITY_DEFS.dash;
    btn.addEventListener('click', () => {
      useAbilityFromUI(slotIdx);
      btn.blur();
    });
    nodes.push({
      id,
      slotIdx,
      def,
      btn,
      fill: btn.querySelector('[data-role="fill"]'),
      pct: btn.querySelector('[data-role="pct"]'),
      key: btn.querySelector('[data-role="key"]'),
      touchBtn: null,
      touchPct: null,
    });
    const tbtn = document.createElement('button');
    tbtn.type = 'button';
    tbtn.className = 'touch-ability';
    tbtn.dataset.ability = id;
    tbtn.dataset.slot = String(slotIdx);
    tbtn.style.setProperty('--ab-color', def.color);
    tbtn.setAttribute('aria-label', def.name);
    tbtn.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#${def.icon}"></use></svg><b>${Math.floor(slot.charge || 0)}%</b>`;
    tbtn.addEventListener('click', () => {
      useAbilityFromUI(slotIdx);
      tbtn.blur();
    });
    touchFrag.appendChild(tbtn);
    const node = nodes[nodes.length - 1];
    node.touchBtn = tbtn;
    node.touchPct = tbtn.querySelector('b');
  }
  if (E.touchAbilities) {
    E.touchAbilities.innerHTML = '';
    E.touchAbilities.appendChild(touchFrag);
  }
  ui.abilityNodes = nodes;
  ui.abilitiesSig = '';
}

function syncAbilityChips(playingState) {
  const equipped = Array.isArray(game.equippedAbilities) ? game.equippedAbilities.slice(0, 2) : [];
  const equippedKey = equipped.map((s) => `${s.id}:${s.level || 1}`).join('|');
  if (ui._equippedKey !== equippedKey || ui._abilityBuildLang !== lang()) {
    ui._abilityBuildLang = lang();
    buildAbilityChips();
  }
  if (!ui.abilityNodes) return;
  const classic = game.mode === 'classic';
  const blocked = classic || !playingState || game.paused || !!ui.overlay || ui.helpOpen || ui.replay.active;
  const resetCache = ui.abilitiesSig === '';
  if (E.abilitiesCard && E.abilitiesCard.classList.contains('is-disabled') !== classic) {
    E.abilitiesCard.classList.toggle('is-disabled', classic);
  }
  if (E.uiPowerCombo && typeof findPowerCombo === 'function') {
    const combo = classic ? null : findPowerCombo(equipped);
    const comboKey = combo ? `${combo.id}:${lang()}` : '';
    if (ui._powerComboKey !== comboKey) {
      ui._powerComboKey = comboKey;
      E.uiPowerCombo.hidden = !combo;
      if (combo) {
        const cname = lang() === 'en' ? (combo.nameEn || combo.name) : combo.name;
        const cdesc = lang() === 'en' ? (combo.descEn || combo.desc) : combo.desc;
        E.uiPowerCombo.textContent = `⚡ ${tr('power.comboHud', 'KOMBO MOCY: {name}').replace('{name}', cname)}`;
        E.uiPowerCombo.title = cdesc || '';
      } else {
        E.uiPowerCombo.textContent = '';
      }
    }
  }
  const keyHintsDirty = ui._abilityLang !== lang();
  if (keyHintsDirty) ui._abilityLang = lang();
  for (const node of ui.abilityNodes) {
    const slot = equipped[node.slotIdx];
    const charge = Math.max(0, Math.min(100, Number(slot && slot.charge) || 0));
    const pctInt = Math.floor(charge);
    const ready = charge >= 100;
    const active = !!(slot && slot.activeTimer > 0) || (node.id === 'dash' && game.dashTimer > 0) || (node.id === 'freeze' && game.freezeTimer > 0);
    const usable = ready && !blocked;
    const sig = `${pctInt}:${ready ? 1 : 0}:${active ? 1 : 0}:${usable ? 1 : 0}:${classic ? 1 : 0}`;
    if (!resetCache && !keyHintsDirty && node._lastSig === sig) continue;
    node._lastSig = sig;
    const pctLabel = ready && !classic ? tr('ability.ready', 'GOTOWE!') : `${pctInt}%`;
    const touchLabel = `${pctInt}%`;
    const scale = Math.round((charge / 100) * 200) / 200;
    setText(node.pct, pctLabel);
    if (node.touchPct) setText(node.touchPct, touchLabel);
    if (node.fill && node.fill._lastScaleX !== scale) {
      node.fill._lastScaleX = scale;
      node.fill.style.transform = `scaleX(${scale})`;
    }
    const hint = abilityKeyHint(node.slotIdx);
    if (node.key && node._lastKey !== hint) {
      node._lastKey = hint;
      setText(node.key, hint);
    }
    const showReady = ready && !classic;
    if (node.btn.classList.contains('is-ready') !== showReady) node.btn.classList.toggle('is-ready', showReady);
    if (node.btn.classList.contains('is-active') !== active) node.btn.classList.toggle('is-active', active);
    if (node.btn.disabled !== !usable) node.btn.disabled = !usable;
    const aria = `${node.def.name} (${hint}) — ${touchLabel}`;
    if (node._lastAria !== aria) {
      node._lastAria = aria;
      node.btn.setAttribute('aria-label', aria);
    }
    const title = `${node.def.name} — ${node.def.desc}`;
    if (node._lastTitle !== title) {
      node._lastTitle = title;
      node.btn.title = title;
    }
    if (node.touchBtn) {
      if (node.touchBtn.disabled !== !usable) node.touchBtn.disabled = !usable;
      if (node.touchBtn.classList.contains('is-ready') !== showReady) node.touchBtn.classList.toggle('is-ready', showReady);
      if (node.touchBtn.classList.contains('is-active') !== active) node.touchBtn.classList.toggle('is-active', active);
    }
  }
  ui.abilitiesSig = 'ok';
}

// ---------------------------------------------------------------------------
// Per-frame HUD sync (writes only when a value actually changed)
// ---------------------------------------------------------------------------
function renderLives(lives) {
  const maxLives = Math.max(1, game.getMaxLives ? game.getMaxLives() : 5);
  const count = Math.max(0, Math.min(maxLives, Math.floor(lives)));
  if (count === 0) {
    E.uiLives.innerHTML = '<span class="lives-empty">BRAK</span>';
  } else {
    E.uiLives.innerHTML = '<span class="life-dot"></span>'.repeat(count);
  }
  E.uiLives.setAttribute('aria-label', `Życia: ${count} z ${maxLives}`);
  ui.livesCache = count;
}

function renderContractHUD(force) {
  const c = game.contract;
  const show = !!c && game.isRogueliteLike() && ['ready', 'playing', 'dying', 'levelclear'].includes(game.state);
  if (E.contractCard.hidden === show) E.contractCard.hidden = !show;
  if (!show) return;
  const timedLeft = c.id === 'timed' ? Math.max(0, c.timeLimit - c.elapsed) : null;
  const progressText = c.status === 'active' && c.id === 'timed'
    ? `${Math.ceil(timedLeft)} s`
    : contractProgressLabel(c);
  let ratio;
  if (c.status === 'done') ratio = 1;
  else if (c.status === 'failed') ratio = 0;
  else if (c.id === 'timed') ratio = clamp01(c.timeLimit > 0 ? timedLeft / c.timeLimit : 0);
  else if (c.id === 'ghostChain') ratio = clamp01((c.progress || 0) / Math.max(1, c.target || 1));
  else ratio = (c.progress || 0) > 0 ? 1 : 0;
  const sig = `${c.id}:${c.status}:${c.progress}:${c.target}:${progressText}:${c.rewardTokens}:${c.rewardPoints}`;
  if (!force && sig === ui.contractSig) return;
  ui.contractSig = sig;
  setText(E.uiContractReward, `+${c.rewardTokens || 2} ŻETONÓW • +${formatNumber(c.rewardPoints || 0)} PKT`);
  if (E.uiContractIconUse) E.uiContractIconUse.setAttribute('href', `#${c.icon || 'i-spark'}`);
  if (E.uiContractIcon) E.uiContractIcon.style.setProperty('--contract-color', c.color || '#3ff2ff');
  setText(E.uiContractName, c.name);
  setText(E.uiContractDesc, c.desc);
  setText(E.uiContractProgress, progressText);
  setWidth(E.uiContractFill, ratio * 100);
  E.contractCard.classList.toggle('is-done', c.status === 'done');
  E.contractCard.classList.toggle('is-failed', c.status === 'failed');
  E.uiContractProgress.classList.toggle('is-done', c.status === 'done');
  E.uiContractProgress.classList.toggle('is-failed', c.status === 'failed');
}

function renderCursesHUD(force) {
  const list = Array.isArray(game.curses) ? game.curses : [];
  const show = list.length > 0 && game.isRogueliteLike();
  if (E.cursesCard.hidden === show) E.cursesCard.hidden = !show;
  if (!show) return;
  const sig = list.join('|');
  if (!force && sig === ui.cursesSig) return;
  ui.cursesSig = sig;
  setText(E.uiCurseCount, `×${list.length}`);
  E.uiCurses.innerHTML = list
    .map((id) => {
      const curse = getCurse(id);
      if (!curse) return '';
      return `<span class="curse-chip" title="${escapeAttr(curse.desc)}"><svg class="icon icon-xs" aria-hidden="true"><use href="#${curse.icon || 'i-flame'}"></use></svg><b>${escapeHtml(curse.name)}</b><em>${escapeHtml(curse.desc)}</em></span>`;
    })
    .join('');
}

function updateHUD(force = false) {
  const biome = game.getBiome();
  const state = game.state;
  if (!force && state === 'menu' && ui.lastHudState === 'menu' && ui.biomeId === biome.id) return;
  ui.lastHudState = state;
  applyBiome(biome);

  const playingState = state === 'playing';
  const activeRun = ['ready', 'playing', 'dying'].includes(state);
  const frenzyActive = game.frenzyTimer > 0;
  const powerActive = game.powerTimer > 0;
  const edibleActive = game.isPowerActive();
  const timeLeft = game.getEdibleTimeLeft();
  const flashing = edibleActive && game.isPowerFlashing();

  // --- Top bar -------------------------------------------------------------
  setText(E.uiScore, formatNumber(game.score));
  const shownBest = Math.max(save.bestScore, isRunLive() ? game.score : 0);
  setText(E.uiBest, formatNumber(shownBest));
  setText(E.uiMenuBest, formatNumber(save.bestScore));
  if (ui.livesCache !== game.lives || force) renderLives(game.lives);
  setText(E.uiFrenzyKey, formatKeyCode((save.settings.keys && save.settings.keys.frenzy) || 'Space'));
  setText(E.uiTokens, formatNumber(game.tokens || 0));

  // --- Frenzy dial ---------------------------------------------------------
  const maxMeter = game.getMaxFrenzyMeter ? game.getMaxFrenzyMeter() : 100;
  const maxCharges = Math.max(1, Math.round(maxMeter / 100));
  const rawMeter = Math.max(0, Math.min(maxMeter, game.frenzyMeter));
  const meterPct = Math.min(100, rawMeter);
  const frenzyReady = !frenzyActive && rawMeter >= 100 && activeRun;
  const frenzyDuration = Math.max(0.1, game.getFrenzyDuration ? game.getFrenzyDuration() : game.stats.frenzyDuration);
  let ringOffset;
  let dialPct;
  let dialSub;
  let frenzyHint;
  if (frenzyActive) {
    ringOffset = 100 - clamp01(game.frenzyTimer / frenzyDuration) * 100;
    dialPct = `${Math.max(0, game.frenzyTimer).toFixed(1)}s`;
    dialSub = 'SZAŁ!';
    frenzyHint = `Duchy są jadalne, a punkty liczą się ×${formatMult(game.getGlobalScoreMult())}!`;
  } else if (frenzyReady) {
    ringOffset = 0;
    dialPct = maxCharges > 1 ? `${Math.floor(rawMeter)}%` : '100%';
    dialSub = maxCharges > 1 ? `SZAŁ ×${Math.ceil(rawMeter / 100)}` : 'GOTOWY!';
    frenzyHint = maxCharges > 1
      ? `Puls płonie! Wciśnij SPACJĘ — masz ${Math.floor(rawMeter / 100)} pełne ładunki (każde 100% to jeden Szał).`
      : 'Puls płonie! Wciśnij SPACJĘ, aby wywołać Neonowy Szał.';
  } else {
    ringOffset = rawMeter >= 100 ? 0 : 100 - meterPct;
    dialPct = `${Math.floor(rawMeter)}%`;
    dialSub = 'ŁADUJ';
    frenzyHint =
      state === 'menu' || state === 'gameover'
        ? 'Zbieraj kropki, duchy i kryształy, aby naładować Puls Szału.'
        : 'Zbieraj kropki, duchy i kryształy, aby naładować Puls.';
  }
  const ringValue = String(Math.round(Math.max(0, Math.min(100, ringOffset)) * 2) / 2);
  if (ui.ringOffset !== ringValue) {
    ui.ringOffset = ringValue;
    E.uiFrenzyRing.style.strokeDashoffset = ringValue;
  }
  setText(E.uiFrenzyPct, dialPct);
  setText(E.uiFrenzySub, dialSub);
  setText(E.uiFrenzyHint, frenzyHint);
  setText(E.uiFrenzyMult, `×${formatMult(game.getGlobalScoreMult())}`);
  setText(
    E.uiFrenzyCharges,
    maxCharges > 1
      ? `ładunki: ${Math.floor(rawMeter / 100)} / ${maxCharges}${frenzyActive ? ' + aktywny' : ''}`
      : tr('frenzy.idleHint', 'aktywuj przy 100% Pulsu'),
  );
  E.frenzyCard.classList.toggle('is-ready', frenzyReady);
  E.frenzyCard.classList.toggle('is-active', frenzyActive);

  const canFrenzy = frenzyReady && playingState && !game.paused && !ui.overlay && !ui.helpOpen && !ui.replay.active;
  if (E.frenzyButton.disabled !== !canFrenzy) E.frenzyButton.disabled = !canFrenzy;
  if (E.btnTouchFrenzy.disabled !== !canFrenzy) E.btnTouchFrenzy.disabled = !canFrenzy;
  const touchPct = frenzyActive ? `${Math.max(0, game.frenzyTimer).toFixed(1)}s` : `${Math.floor(meterPct)}%`;
  setText(E.touchFrenzyPct, touchPct);
  const frenzyAria = frenzyActive
    ? `Neonowy Szał aktywny, pozostało ${Math.max(0, game.frenzyTimer).toFixed(1)} sekundy`
    : frenzyReady
      ? 'Aktywuj Neonowy Szał (Spacja)'
      : `Puls Szału: ${Math.floor(meterPct)} procent`;
  if (ui.frenzyAria !== frenzyAria) {
    ui.frenzyAria = frenzyAria;
    E.frenzyButton.setAttribute('aria-label', frenzyAria);
  }

  // --- Ability chips -------------------------------------------------------
  syncAbilityChips(playingState);

  // --- Ghost combo + power meter ------------------------------------------
  const ghostCombo = game.ghostCombo;
  const nextMult = game.getComboMultiplier();
  const globalMult = game.getGlobalScoreMult();
  const nextGhostPoints = Math.round(200 * nextMult * game.stats.ghostValueMult * globalMult);
  setText(E.uiCombo, `×${formatMult(nextMult)}`);
  E.uiCombo.classList.toggle('is-hot', ghostCombo > 0);
  const pipKey = String(ghostCombo);
  if (ui.comboPipKey !== pipKey) {
    ui.comboPipKey = pipKey;
    const pips = E.uiComboPips.children;
    for (let i = 0; i < pips.length; i++) pips[i].classList.toggle('on', i < Math.min(pips.length, ghostCombo));
  }

  let powerState = 'idle';
  let powerLabel = 'MOC NIEAKTYWNA';
  let powerTimeText = '—';
  let powerRatio = 0;
  if (powerActive) {
    powerTimeText = `${timeLeft.toFixed(1)} s`;
    if (frenzyActive) {
      powerState = 'frenzy';
      powerLabel = flashing ? 'SZAŁ WYGASA' : 'NEONOWY SZAŁ';
      const total = Math.max(frenzyDuration, timeLeft, 0.1);
      powerRatio = clamp01(timeLeft / total);
    } else {
      powerState = 'power';
      powerLabel = flashing ? 'MOC WYGASA' : 'MOC AKTYWNA';
      const total = Math.max(game.getPowerDuration(), timeLeft, 0.1);
      powerRatio = clamp01(timeLeft / total);
    }
  }
  setText(E.uiPowerLabel, powerLabel);
  setText(E.uiPowerTime, powerTimeText);
  if (E.uiPowerBar.dataset.state !== powerState) E.uiPowerBar.dataset.state = powerState;
  E.uiPowerBar.classList.toggle('is-flashing', powerActive && flashing);
  setWidth(E.uiPowerFill, powerRatio * 100);

  let comboHint;
  if (ghostCombo > 0) {
    comboHint = `Łańcuch ×${formatMult(nextMult)} aktywny! Następny duch: ${formatNumber(nextGhostPoints)} pkt.`;
  } else if (edibleActive) {
    comboHint = `Duchy są jadalne! Pierwszy z nich da ${formatNumber(nextGhostPoints)} pkt.`;
  } else {
    comboHint = 'Zjedz kulkę energii i ścigaj duchy: 200 → 400 → 800 → 1600 pkt.';
  }
  setText(E.uiComboHint, comboHint);

  // --- Active effects ------------------------------------------------------
  const effects = [];
  if (frenzyActive) effects.push({ label: 'SZAŁ', value: `${timeLeft.toFixed(1)} s`, color: '#ffe14a' });
  else if (powerActive) effects.push({ label: 'MOC', value: `${timeLeft.toFixed(1)} s`, color: '#5ce1ff' });
  if (game.freezeTimer > 0) effects.push({ label: 'ZAMROŻENIE', value: `${game.freezeTimer.toFixed(1)} s`, color: '#9ff7ff' });
  if (game.dashTimer > 0) effects.push({ label: 'DASH', value: `${game.dashTimer.toFixed(1)} s`, color: '#3ff2ff' });
  if (game.shield > 0) effects.push({ label: 'TARCZA', value: `×${game.shield}`, color: '#4fe9ff' });
  if (game.invulnTimer > 0) effects.push({ label: 'NIETYKALNY', value: `${game.invulnTimer.toFixed(1)} s`, color: '#9ff7ff' });
  if (game.feverTimer > 0) effects.push({ label: 'GOLD FEVER', value: `×${formatMult(1.5 + game.stats.crystalFeverBonus)} • ${game.feverTimer.toFixed(1)} s`, color: '#ffd23f' });
  if (game.hasteTimer > 0) effects.push({ label: 'PRZYSPIESZENIE', value: `${game.hasteTimer.toFixed(1)} s`, color: '#7dfcff' });
  if (game.magnetTimer > 0) effects.push({ label: 'MAGNES', value: `${game.magnetTimer.toFixed(1)} s`, color: '#b69bff' });
  if (game.slowTimer > 0) effects.push({ label: 'BAŃKA CZASU', value: `${game.slowTimer.toFixed(1)} s`, color: '#9fefff' });
  if ((game.lastBiteTimer || 0) > 0) effects.push({ label: tr('fx.lastBiteChip', 'OSTATNI KĘS'), value: `${game.lastBiteTimer.toFixed(1)} s`, color: '#ff7a3d' });
  if ((game.spiritLoanDebt || 0) > 0) {
    effects.push({
      label: tr('fx.debt', 'DŁUG U DUCHA'),
      value: tr('fx.debtValue', '−1 ×{count}').replace('{count}', String(game.spiritLoanDebt)),
      color: '#c79bff',
    });
  }
  if (game.stats.bankPulse) {
    effects.push({
      label: tr('fx.bank', 'BANK PULSU'),
      value: tr('fx.bankValue', '{count}/25').replace('{count}', String(Math.floor(game.bankPulseRemainder || 0))),
      color: '#ffe14a',
    });
  }
  if (game.stats.vendingContract) {
    effects.push({
      label: tr('fx.vending', 'UMOWA'),
      value: game.vendingContractUsed ? tr('fx.vendingUsed', 'wykorzystana') : tr('fx.vendingReady', '1 darmowy zakup'),
      color: '#5ce1e6',
    });
  }
  if (game.stats.tokenInterest && game.isRogueliteLike && game.isRogueliteLike()) {
    const interestPreview = ((game.shopSpentThisWave || 0) === 0 ? 1 : 0) + ((game.tokensAtWaveStart || 0) >= 6 ? 2 : 0);
    effects.push({
      label: tr('fx.interest', 'ODSETKI'),
      value: `${interestPreview > 0 ? '+' : ''}${interestPreview} ${tr('fx.tokensShort', 'ż.')}`,
      color: '#ffd45c',
    });
  }
  if (game.stats.mirrorReward && game.mutator && game.mutator.id === 'mirror') {
    effects.push({
      label: tr('fx.mirror', 'LUSTRO'),
      value: game.dashUsedThisWave ? tr('fx.mirrorNone', 'Dash użyty') : tr('fx.mirrorValue', '+25% • +1 ż.'),
      color: '#ff7be8',
    });
  }
  if ((game.pendingCombo || 0) > 0) effects.push({ label: 'COMBO W REZERWIE', value: `×${formatMult(Math.pow(game.stats.comboStep, game.pendingCombo))}`, color: '#ff8a3d' });
  if (game.stats.clutch && game.lives === 1) effects.push({ label: 'ADRENALINA', value: `×${formatMult(game.stats.clutchMult)}`, color: '#ff8a3d' });
  if (game.stats.critChance > 0) effects.push({ label: 'KRYT', value: `${Math.round(game.stats.critChance * 100)}%`, color: '#ffd45c' });
  if (game.stats.goldenDotChance > 0) effects.push({ label: 'ZŁOTE KROPKI', value: `${Math.round(Math.min(0.85, game.stats.goldenDotChance) * 100)}%`, color: '#ffe14a' });
  if (game.stats.magnetRadius > 0) effects.push({ label: 'MAGNES', value: game.stats.magnetRadius.toFixed(1), color: '#5ce1e6' });
  if (game.stats.chainExtend > 0) effects.push({ label: 'ŁAŃCUCH', value: `+${game.stats.chainExtend.toFixed(1)} s`, color: '#b69bff' });
  if (game.stats.speedMult > 1.001) effects.push({ label: 'TEMPO', value: `+${Math.round((game.stats.speedMult - 1) * 100)}%`, color: '#ff6fdc' });
  if (game.stats.reviveCharges > 0) effects.push({ label: 'DRUGA SZANSA', value: `×${Math.max(0, game.stats.reviveCharges - (game.runStats.revives || 0))}`, color: '#6dffb0' });
  if (game.mode !== 'classic' && game.abilities) {
    const readyAbilities = ABILITY_IDS.filter((id) => (game.abilities[id] || 0) >= 100);
    if (readyAbilities.length) effects.push({ label: 'ZDOLNOŚCI', value: readyAbilities.map((id) => abilityDef(id).name).join(', '), color: '#3ff2ff' });
  }

  const effectsLayoutSig = effects.map((item) => `${item.label}:${item.color}`).join('|');
  if (force || effectsLayoutSig !== ui.effectsLayoutSig) {
    ui.effectsLayoutSig = effectsLayoutSig;
    ui.effectsSig = effects.map((item) => `${item.label}:${item.value}`).join('|');
    if (!effects.length) {
      E.uiEffects.innerHTML = '<p class="empty-note">Brak aktywnych efektów. Sięgnij po kulkę energii albo kryształ.</p>';
      ui.effectValueNodes = [];
    } else {
      E.uiEffects.innerHTML = effects
        .map(
          (item) =>
            `<span class="effect-chip" style="--fx-color:${item.color};--fx-rgb:${hexToRgb(item.color)}">${escapeHtml(item.label)} <b>${escapeHtml(item.value)}</b></span>`,
        )
        .join('');
      ui.effectValueNodes = Array.from(E.uiEffects.querySelectorAll('b'));
    }
  } else if (effects.length && ui.effectValueNodes && ui.effectValueNodes.length === effects.length) {
    for (let i = 0; i < effects.length; i++) {
      const node = ui.effectValueNodes[i];
      if (node.textContent !== effects[i].value) node.textContent = effects[i].value;
    }
  }

  // --- Pause buttons -------------------------------------------------------
  const pausable = canPauseNow();
  if (E.btnPause.disabled !== !pausable) E.btnPause.disabled = !pausable;
  if (E.btnTouchPause.disabled !== !pausable) E.btnTouchPause.disabled = !pausable;
  const pauseIcon = game.paused ? '#i-play' : '#i-pause';
  if (E.pauseIconUse && E.pauseIconUse.getAttribute('href') !== pauseIcon) E.pauseIconUse.setAttribute('href', pauseIcon);
  E.btnPause.classList.toggle('is-active', game.paused);
  const pauseLabel = game.paused ? 'Wznów grę' : 'Pauza';
  if (E.btnPause.getAttribute('aria-label') !== pauseLabel) E.btnPause.setAttribute('aria-label', pauseLabel);

  // --- Wave card -----------------------------------------------------------
  const cycleNow = game.cycle || getCycle(game.level);
  const ringCount = getMazeRings(game.level);
  const bossInfo = game.getBossInfo ? game.getBossInfo() : null;
  const hazardTypes = game.hazards && Array.isArray(game.hazards.types) ? game.hazards.types : [];
  setText(E.uiWave, String(game.level).padStart(2, '0'));
  setText(E.uiBiome, biome.name);
  setText(E.uiBiomeTag, biome.tagline);
  setText(E.uiCycle, game.mode === 'bossrush' ? `BOSS RUSH ${game.bossrushStage || 1}` : `CYKL ${cycleNow}`);
  const mazeBits = [`${game.maze.cols}×${game.maze.rowCount}`, `${game.ghosts.length} duchów`];
  if (bossInfo) mazeBits.push(bossInfo.kind === 'miniboss' ? 'MINI-BOSS' : 'BOSS');
  if (hazardTypes.length) mazeBits.push(`${hazardTypes.length} haz.`);
  if (ringCount > 0) mazeBits.push(`+${ringCount} rozmiar`);
  setText(E.uiMazeInfo, mazeBits.join(' • '));
  const seedLabel = game.seed ? displaySeed(game.seed) : '—';
  if (ui.seedCache !== seedLabel) {
    ui.seedCache = seedLabel;
    setText(E.uiSeed, `SEED: ${seedLabel}`);
  }
  const mutator = game.mutator;
  if (E.uiMutator) {
    const mutatorHidden = !mutator;
    if (ui.mutatorHidden !== mutatorHidden) {
      ui.mutatorHidden = mutatorHidden;
      E.uiMutator.hidden = mutatorHidden;
    }
    if (mutator && ui.mutatorId !== mutator.id) {
      ui.mutatorId = mutator.id;
      setText(E.uiMutatorName, mutator.name);
      setText(E.uiMutatorDesc, mutator.desc);
    }
  }
  const totalPellets = game.maze.totalPellets;
  const eaten = Math.max(0, totalPellets - game.pelletsRemaining);
  setText(E.uiDots, `${eaten} / ${totalPellets}`);
  setWidth(E.uiWaveFill, game.getLevelProgress() * 100);

  // --- Contract + curses ---------------------------------------------------
  renderContractHUD(force);
  renderCursesHUD(force);

  // --- Fruit card ----------------------------------------------------------
  const tierIndex = game.getFruitTierIndex();
  const tier = FRUIT_TIERS[Math.min(FRUIT_TIERS.length - 1, tierIndex)] || FRUIT_TIERS[0];
  if (ui.fruitTierCache !== tierIndex) {
    ui.fruitTierCache = tierIndex;
    setVar(E.uiFruitCard, '--gem-color', tier.color);
    setVar(E.uiFruitCard, '--gem-color2', tier.color2);
  }
  setText(E.uiFruitName, tier.name);
  setText(E.uiFruitValue, `+${formatNumber(game.getFruitValue())} PKT`);
  setText(E.uiFruitEffect, `${tier.effectName}: ${tier.effectText}`);

  const fruit = game.fruit || { active: false, timer: 0, spawned: 0, nextThreshold: 1 };
  const fruitCount = game.stats.fruitCount;
  const mutatorMods = game.mutator ? game.mutator.mods : {};
  const fruitMaxTimer = Math.max(
    1.5,
    FRUIT_DURATION + game.stats.fruitDurationBonus + (mutatorMods.crystalDuration || 0),
  );
  let fruitActive = false;
  let fruitDone = false;
  let fruitStatus = 'UKRYTY';
  let fruitHint;
  let fruitFill = 0;
  if (fruit.active) {
    fruitActive = true;
    const secs = Math.max(0, fruit.timer).toFixed(1);
    fruitStatus = `ZNIKA ${secs} s`;
    fruitHint = `Zjedz kryształ, zanim zniknie! Zostało ${secs} s.`;
    fruitFill = clamp01(fruit.timer / Math.max(0.1, fruitMaxTimer)) * 100;
  } else if (fruit.spawned >= fruitCount) {
    fruitDone = true;
    fruitStatus = ui.fruitOutcome === 'collected' ? 'ZEBRANY' : 'PRZEPADŁ';
    fruitHint =
      ui.fruitOutcome === 'collected'
        ? 'Kryształ tej fali jest Twój. Kolejny pojawi się w następnej fali.'
        : 'Kryształ zniknął. Następny pojawi się w kolejnej fali.';
    fruitFill = 0;
  } else {
    fruitStatus = fruit.spawned > 0 ? 'NASTĘPNY' : 'UKRYTY';
    const threshold = Math.max(1, fruit.nextThreshold);
    const remaining = Math.max(0, threshold - game.dotsEatenLevel);
    fruitHint =
      fruit.spawned > 0
        ? `Drugi kryształ pojawi się po ${threshold} kropkach (zostało ${remaining}).`
        : `Pojawi się po zjedzeniu ${threshold} kropek (zostało ${remaining}).`;
    fruitFill = clamp01(game.dotsEatenLevel / threshold) * 100;
  }
  setText(E.uiFruitStatus, fruitStatus);
  setText(E.uiFruitHint, fruitHint);
  setWidth(E.uiFruitFill, fruitFill);
  E.uiFruitStatus.classList.toggle('is-live', fruitActive);
  E.uiFruitStatus.classList.toggle('is-done', fruitDone);
  E.uiFruitCard.classList.toggle('is-active', fruitActive);
  E.uiFruitCard.classList.toggle('is-done', fruitDone);

  // --- Owned augments + active synergies -----------------------------------
  const owned = Object.entries(game.upgradeCounts || {}).filter(([, count]) => count > 0);
  const activeSyn = activeSynergies(game.upgradeCounts || {});
  const augSig = `${owned.map(([id, count]) => `${id}:${count}`).join(',')}|syn:${activeSyn.map((s) => s.id).join(',')}`;
  if (force || augSig !== ui.augSig) {
    ui.augSig = augSig;
    setText(E.uiSynCount, `${activeSyn.length} / ${SYNERGIES.length}`);
    if (!activeSyn.length) {
      E.uiSynergies.innerHTML =
        '<p class="empty-note">Brak aktywnych synergii. Karty z partnerami są oznaczone w wyborze augmentu.</p>';
    } else {
      E.uiSynergies.innerHTML = activeSyn
        .map((s) => {
          const names = s.requires.map((id) => UPGRADES[id]?.name || id).join(' + ');
          return `<span class="synergy-chip ${s.trio ? 'is-trio' : ''}" style="--syn-color:${s.trio ? '#ffd45c' : '#8dffdc'}" title="${escapeAttr(`${s.desc} (${names})`)}"><svg class="icon icon-xs" aria-hidden="true"><use href="#i-spark"></use></svg><b>${escapeHtml(s.name)}</b>${s.trio ? '<i>TRIO</i>' : ''}</span>`;
        })
        .join('');
    }
    if (!owned.length) {
      E.uiAugments.innerHTML = '<p class="empty-note">Ukończ falę, aby wybrać pierwszy augment.</p>';
    } else {
      E.uiAugments.innerHTML = owned
        .map(([id, count]) => {
          const upgrade = UPGRADES[id];
          if (!upgrade) return '';
          return `
            <div class="augment-item" style="--aug-color:${upgrade.color}" title="${escapeAttr(`${upgrade.desc} — ${upgrade.flavor || ''}`)}">
              <span class="augment-ico"><svg class="icon" aria-hidden="true"><use href="#${upgrade.icon}"></use></svg></span>
              <div class="augment-txt"><strong>${escapeHtml(upgrade.name)}</strong><span>${escapeHtml(upgrade.desc)}</span></div>
              <span class="augment-count">×${count}</span>
            </div>`;
        })
        .join('');
    }
    setText(E.uiAugCount, `${owned.length} rodz. / ${owned.reduce((sum, [, count]) => sum + count, 0)} szt.`);
  }

  // --- Boss HUD (supports paired mini-bosses) ------------------------------
  const bosses = (game.ghosts || []).filter(
    (ghost) => ghost.boss && activeRun && ghost.state !== 'eaten' && ghost.state !== 'entering' && ghost.state !== 'house',
  );
  const bossVisible = bosses.length > 0 && activeRun;
  const bossKicker = game.mode === 'bossrush'
    ? `BOSS RUSH • ETAP ${game.bossrushStage || 1}`
    : bossInfo && bossInfo.kind === 'miniboss'
      ? 'MINI-BOSS FALI'
      : 'BOSS FALI';
  const bossNames = [];
  for (const b of bosses) {
    const n = b.name || (bossInfo && bossInfo.name) || 'BOSS';
    if (!bossNames.includes(n)) bossNames.push(n);
  }
  const bossSig = bossVisible
    ? `${bossKicker}|${bossNames.join('+')}|${bosses.map((b) => `${b.id}:${b.armor}/${b.maxArmor}:${b.phase || 1}`).join(',')}`
    : 'off';
  if (force || bossSig !== ui.bossSig) {
    ui.bossSig = bossSig;
    E.uiBossHud.hidden = !bossVisible;
    if (bossVisible) {
      setText(E.uiBossKicker, bossKicker);
      setText(E.uiBossName, bossNames.join(' + ') || (bossInfo ? bossInfo.name : 'BOSS'));
      E.uiBossPips.innerHTML = bosses
        .map(
          (boss) =>
            `<span class="boss-group">${Array.from({ length: Math.max(1, boss.maxArmor || 1) }, (_, i) => `<span class="boss-pip ${i < (boss.armor || 0) ? 'on' : ''}"></span>`).join('')}</span>`,
        )
        .join('<i class="boss-sep" aria-hidden="true"></i>');
    }
  }

  // --- Mobile strip --------------------------------------------------------
  setText(E.mWave, String(game.level));
  setText(E.mFrenzy, frenzyActive ? `${Math.max(0, game.frenzyTimer).toFixed(1)}s` : `${Math.floor(meterPct)}%`);
  setText(E.mCombo, `×${formatMult(nextMult)}`);
  if (ui.mFrenzyChip === undefined) {
    ui.mFrenzyChip = E.mFrenzy.closest('.m-chip');
    ui.mComboChip = E.mCombo.closest('.m-chip');
  }
  if (ui.mFrenzyChip) ui.mFrenzyChip.classList.toggle('is-hot', frenzyReady || frenzyActive);
  if (ui.mComboChip) ui.mComboChip.classList.toggle('is-hot', ghostCombo > 0);

  // --- Frenzy body class (safety net) -------------------------------------
  if (E.app.classList.contains('frenzy-active') !== frenzyActive) E.app.classList.toggle('frenzy-active', frenzyActive);
}

// ---------------------------------------------------------------------------
// Engine events → FX / audio / UI
// ---------------------------------------------------------------------------
const CRYSTAL_SFX = {
  surge: 'sfxFever',
  power: 'sfxPower',
  fever: 'sfxFever',
  shield: 'sfxShield',
  life: 'sfxExtraLife',
  magnet: 'sfxFever',
  timebubble: 'sfxTimeBubble',
  core: 'sfxFrenzyStart',
};

function processEvents(events) {
  for (const e of events) {
    const biome = game.getBiome();
    const replaying = ui.replay.active;
    const reduced = ui.reduceFx;
    switch (e.type) {
      case 'runStart': {
        fx.clear();
        synth.ensure();
        synth.setFrenzy(false);
        synth.setPaused(false);
        synth.setTrack(musicTrackForGame(), true);
        if (!synth.musicOn) synth.startMusic(musicTrackForGame());
        setFrenzyVisual(false);
        if (replaying) break;
        ui.recording = ui.recording || makeRecordingFor(game);
        ui.picking = false;
        ui.pendingUpgradeAt = 0;
        ui.draftInfo = null;
        ui.fruitOutcome = null;
        ui.recycleMode = false;
        ui.contractSig = '';
        ui.cursesSig = '';
        ui.seedCache = '';
        ui.bossSig = '';
        ui.mutatorHidden = null;
        setOverlay(null);
        announce('Nowa gra. Fala pierwsza.');
        break;
      }

      case 'ascensionStart': {
        synth.sfxAscend();
        fx.setFlash('#ff8a3d', reduced ? 0.05 : 0.14, 3.4);
        const mods = Array.isArray(e.mods) ? e.mods.join(', ') : '';
        announce(`Ascension ${e.level}${mods ? `: ${mods}` : ''}.`);
        break;
      }

      case 'levelStart': {
        ui.fruitOutcome = null;
        ui.contractSig = '';
        ui.cursesSig = '';
        if (isBeginnerWave1()) {
          ui.waveTipShown = { start: false, frenzy: false };
        } else {
          hideWaveTip();
        }
        applyBiome(game.getBiome());
        synth.setTrack(musicTrackForGame(), true);
        const nextBiome = game.getBiome();
        const bits = [`Fala ${e.level}: ${nextBiome.name}`, `cykl ${game.cycle || getCycle(e.level)}`];
        if (e.mutator && game.mutator) bits.push(`zakłócenie: ${game.mutator.name}`);
        if (e.boss && e.bossName) bits.push(`boss: ${e.bossName}`);
        else if (e.miniboss && e.bossName) bits.push(`mini-boss: ${e.bossName}`);
        if (e.hazards && e.hazards.length) bits.push(`hazardy: ${e.hazards.length}`);
        if (e.rings > 0) bits.push(`labirynt ${e.cols} na ${e.rowCount}`);
        if (e.mode === 'bossrush') bits.push(`etap ${e.bossrushStage}`);
        if (!replaying) announce(`${bits.join('. ')}.`);
        break;
      }

      case 'mazeGrow': {
        const center = toS(e.cols / 2 - 0.5, e.rowCount / 2 - 0.5);
        fx.ring(center.x, center.y, { color: '#3ff2ff', radius: 340, life: 0.9, width: 4 });
        fx.ring(center.x, center.y, { color: '#ffd45c', radius: 230, life: 0.8, width: 3, delay: 0.1 });
        if (!reduced) fx.setFlash('#8ff4ff', 0.16, 3);
        synth.sfxMazeGrow();
        announce(`Labirynt rośnie do rozmiaru ${e.cols} na ${e.rowCount}.`);
        break;
      }

      case 'cycleStart': {
        synth.sfxCycle();
        announce(`Nowy cykl ${e.cycle}. Świat przyspiesza, premie rosną.`);
        break;
      }

      case 'cycleClear': {
        announce(`Cykl ${e.cycle} ukończony! Premia ${formatNumber(e.bonus)} punktów.`);
        break;
      }

      case 'ready': {
        synth.setFrenzy(false);
        setFrenzyVisual(false);
        synth.sfxReady();
        if (!replaying) {
          ui.picking = false;
          setOverlay(null);
          if (e.respawn) announce('Powrót na planszę.');
          else if (isBeginnerWave1() && !ui.waveTipShown.start) {
            ui.waveTipShown.start = true;
            showWaveTip(tr('tip.wave1Start', 'Zbieraj kropki! Duża kulka pozwala zjadać duchy.'), 4.5);
          }
        }
        break;
      }

      case 'go': {
        synth.sfxGo();
        if (!replaying) {
          setOverlay(null);
          blurActive();
        }
        announce('Start!');
        break;
      }

      case 'pause': {
        synth.setPaused(true);
        if (!replaying) {
          fillPauseStats();
          setOverlay('pause');
          saveActiveRun();
        }
        announce('Pauza.');
        break;
      }

      case 'resume': {
        synth.setPaused(false);
        if (!replaying && ui.overlay === 'pause') setOverlay(null);
        announce('Wznowiono grę.');
        break;
      }

      case 'pellet': {
        const p = toS(e.x, e.y);
        if (e.power) {
          fx.ring(p.x, p.y, { color: biome.power, radius: 70, life: 0.5, width: 3.6 });
          fx.burst(p.x, p.y, {
            count: 15,
            colors: [biome.power, '#ffffff', biome.accent],
            speed: [40, 160],
            size: [1.8, 4.2],
            life: [0.3, 0.62],
            drag: 2.8,
          });
          synth.sfxChomp(true);
        } else {
          if (e.golden) {
            fx.burst(p.x, p.y, {
              count: 14,
              colors: ['#ffd23f', '#fff7c2', '#ffef8a', '#ff9f2e'],
              speed: [50, 190],
              size: [2, 4.6],
              life: [0.32, 0.66],
              drag: 2.6,
            });
            fx.ring(p.x, p.y, { color: '#ffd23f', radius: 38, life: 0.4, width: 2.4 });
            fx.text(p.x, p.y - 11, `ZŁOTO +${formatNumber(e.points)}`, { color: '#ffe14a', size: 15, life: 0.95 });
            synth.sfxCrit();
          } else if (e.crit) {
            fx.burst(p.x, p.y, {
              count: 11,
              colors: ['#ffe14a', '#fff7c2', '#ff9f2e'],
              speed: [45, 165],
              size: [2, 4.2],
              life: [0.3, 0.62],
              drag: 2.9,
            });
            fx.ring(p.x, p.y, { color: '#ffe14a', radius: 32, life: 0.34, width: 2.2 });
            fx.text(p.x, p.y - 11, `KRYT +${formatNumber(e.points)}`, { color: '#ffe14a', size: 15, life: 0.9 });
            synth.sfxCrit();
          } else {
            if (!reduced) {
              fx.burst(p.x, p.y, {
                count: e.magnet ? 4 : 3,
                color: biome.pellet,
                speed: [12, 58],
                size: [1.2, 2.5],
                life: [0.18, 0.38],
                drag: 3.2,
              });
            }
          }
          if (e.magnet) {
            const pacPos = toS(game.pac.x, game.pac.y);
            fx.tracer(pacPos.x, pacPos.y, p.x, p.y, { color: biome.accent, life: 0.2, size: 2.4, width: 1.6 });
          }
          synth.sfxChomp(false);
        }
        break;
      }

      case 'powerStart': {
        const p = toS(e.x, e.y);
        fx.ring(p.x, p.y, { color: biome.power, radius: 155, life: 0.62, width: 3.4 });
        fx.ring(p.x, p.y, { color: '#ffffff', radius: 86, life: 0.42, width: 2, delay: 0.06 });
        if (!reduced) fx.setFlash(biome.power, 0.16, 3.8);
        synth.setFrenzy(game.frenzyTimer > 0);
        synth.sfxPower();
        announce(`Moc aktywna przez ${e.duration.toFixed(1)} sekundy. Duchy są jadalne.`);
        break;
      }

      case 'eventResolved': {
        const p = toS(game.pac.x, game.pac.y);
        fx.ring(p.x, p.y, { color: '#ffd45c', radius: 120, life: 0.6, width: 3 });
        fx.burst(p.x, p.y, {
          count: reduced ? 10 : 22,
          colors: ['#ffd45c', '#ff4fd8', '#3ff2ff', '#ffffff'],
          speed: [50, 220],
          size: [1.8, 4.4],
          life: [0.35, 0.7],
          drag: 2.4,
        });
        fx.text(p.x, Math.max(36, p.y - 30), eventResolutionTag(e, lang()), {
          color: '#ffe14a',
          size: 13.5,
          life: 1.5,
          vy: -18,
        });
        if (!reduced) fx.setFlash('#ffd45c', 0.1, 3);
        synth.sfxToken();
        if (e.curse) {
          fx.text(p.x, Math.max(20, p.y - 52), 'KLĄTWA', { color: '#ff5d6c', size: 12, life: 1.4, vy: -14 });
          synth.sfxCurse();
        }
        vibrate(15, save.settings.vibration);
        announce(eventResolutionText(e, lang()));
        break;
      }

      case 'comboCashout': {
        const p = toS(e.x, e.y);
        fx.ring(p.x, p.y, { color: '#8dffdc', radius: 70, life: 0.5, width: 2.6 });
        fx.text(p.x, p.y - 22, `KOMBO ×${e.combo} +${formatNumber(e.points)}`, {
          color: '#8dffdc',
          size: 13,
          life: 1.15,
          vy: -18,
        });
        fx.sparkle(p.x, p.y, '#8dffdc', 10);
        synth.sfxToken();
        announce(`Wypłata kombinacji: ${formatNumber(e.points)} punktów.`);
        break;
      }

      case 'milestone': {
        const p = toS(e.x, e.y);
        fx.ring(p.x, p.y, { color: '#ffd45c', radius: 56, life: 0.45, width: 2.4 });
        fx.text(p.x, p.y - 18, `${e.dots} KROPEK +${formatNumber(e.points)}`, {
          color: '#ffd45c',
          size: 12.5,
          life: 1.1,
          vy: -16,
        });
        synth.sfxCrit();
        break;
      }

      case 'powerExtend': {
        const p = toS(game.pac.x, game.pac.y);
        fx.text(p.x, Math.max(28, p.y - 30), `MOC +${Number(e.seconds || 0).toFixed(1)} s`, {
          color: '#8dffdc',
          size: 12,
          life: 1.0,
          vy: -16,
        });
        if (e.points > 0) {
          fx.text(p.x, Math.max(14, p.y - 46), `+${formatNumber(e.points)}`, {
            color: '#ffe14a',
            size: 11,
            life: 0.95,
            vy: -14,
          });
        }
        synth.sfxCrit();
        break;
      }

      case 'powerEnd':
      case 'goldFeverEnd':
      case 'magnetEnd':
      case 'timeBubbleEnd':
      case 'guardExpire':
      case 'ghostDespawn':
      case 'mimikHide':
      case 'dashEnd':
      case 'freezeEnd':
      case 'fakeShadowEnd':
        break;

      case 'fakeShadow': {
        const p = toS(e.x, e.y);
        fx.ring(p.x, p.y, { color: '#9ff7ff', radius: 64, life: 0.55, width: 3 });
        fx.burst(p.x, p.y, {
          count: reduced ? 8 : 16,
          colors: ['#9ff7ff', '#e9feff', '#3ff2ff'],
          speed: [30, 140],
          size: [1.8, 4],
          life: [0.3, 0.6],
          drag: 2.6,
        });
        fx.text(p.x, p.y - 26, tr('fx.fakeShadow', 'FAŁSZYWY CIEŃ'), { color: '#9ff7ff', size: 12.5, life: 1.1, vy: -14 });
        synth.sfxTeleport();
        announce(tr('announce.fakeShadow', 'Fałszywy cień przyciąga dwa najbliższe duchy.'));
        break;
      }

      case 'crystalCascade': {
        const p = toS(e.x, e.y);
        fx.ring(p.x, p.y, { color: '#ff7be8', radius: 58, life: 0.45, width: 3 });
        fx.sparkle(p.x, p.y, '#ff7be8', 10);
        fx.text(
          p.x,
          p.y - 26,
          tr('fx.cascade', 'KASKADA ×{count}').replace('{count}', String(e.count || 0)),
          { color: '#ff7be8', size: 12.5, life: 1.1, vy: -14 },
        );
        synth.sfxCrit();
        announce(tr('announce.crystalCascade', 'Kaskada kryształów: {count} kropek zamieniono w Puls.').replace('{count}', String(e.count || 0)));
        break;
      }

      case 'lastBite': {
        const p = toS(e.x, e.y);
        fx.ring(p.x, p.y, { color: '#ff7a3d', radius: 130, life: 0.6, width: 3.5 });
        fx.ring(p.x, p.y, { color: '#ffe14a', radius: 80, life: 0.44, width: 2.4, delay: 0.05 });
        if (!reduced) fx.setFlash('#ff9f4a', 0.12, 3.2);
        fx.text(p.x, Math.max(30, p.y - 34), tr('fx.lastBite', 'OSTATNI KĘS +150 PULSU'), { color: '#ff9f4a', size: 13.5, life: 1.35, vy: -16 });
        synth.sfxCrit();
        vibrate(20, save.settings.vibration);
        announce(tr('announce.lastBite', 'Ostatni Kęs: +150 Pulsu i 2 sekundy nietykalności. Fala kończy się po 3 sekundach.'));
        break;
      }

      case 'spiritLoan': {
        const p = toS(game.pac.x, game.pac.y);
        fx.ring(p.x, p.y, { color: '#c79bff', radius: 110, life: 0.6, width: 3 });
        fx.text(p.x, p.y - 28, tr('fx.loan', 'KREDYT +2 ŻETONY'), { color: '#c79bff', size: 13.5, life: 1.25, vy: -16 });
        synth.sfxToken();
        announce(tr('announce.spiritLoan', 'Kredyt u Ducha: +2 żetony. Duch zabierze po 1 żetonie przez 3 kolejne fale.'));
        if (!replaying && ui.overlay === 'shop') renderShop();
        break;
      }

      case 'tokenDebt': {
        const amount = Number(e.amount) || 0;
        if (amount > 0) {
          const p = toS(game.pac.x, game.pac.y);
          fx.text(p.x, Math.max(24, p.y - 32), tr('fx.debtPaid', '−1 ŻETON (DŁUG)'), { color: '#ff8a8a', size: 12.5, life: 1.15, vy: -14 });
          synth.sfxToken();
        }
        ui.tokensCache = -1;
        break;
      }

      case 'frenzyReady': {
        const p = toS(game.pac.x, game.pac.y);
        fx.ring(p.x, p.y, { color: '#ffe14a', radius: 66, life: 0.6, width: 3 });
        fx.ring(p.x, p.y, { color: '#ff4fd8', radius: 96, life: 0.72, width: 2, delay: 0.07 });
        fx.sparkle(p.x, p.y, '#ffe14a', 10);
        fx.text(p.x, p.y - 28, 'SZAŁ GOTOWY!', { color: '#ffe14a', size: 14, life: 1.2 });
        synth.sfxCrit();
        announce('Puls Szału gotowy. Wciśnij spację.');
        if (isBeginnerWave1() && !ui.waveTipShown.frenzy) {
          ui.waveTipShown.frenzy = true;
          showWaveTip(tr('tip.wave1Frenzy', 'SZAŁ gotowy! Wciśnij SPACJĘ!'), 4.5);
        }
        break;
      }

      case 'frenzyStart': {
        const p = toS(e.x, e.y);
        const colors = ['#ffe14a', '#ff9f2e', '#ff4fd8', '#3ff2ff', '#ffffff'];
        fx.ring(p.x, p.y, { color: '#ffe14a', radius: 160, life: 0.66, width: 4 });
        if (!reduced) {
          fx.ring(p.x, p.y, { color: '#ff4fd8', radius: 255, life: 0.82, width: 3, delay: 0.08 });
          fx.ring(p.x, p.y, { color: '#3ff2ff', radius: 350, life: 0.98, width: 2, delay: 0.16 });
        }
        fx.burst(p.x, p.y, { count: reduced ? 18 : 44, colors, speed: [60, 330], size: [2, 5.5], life: [0.45, 0.95], drag: 2 });
        if (!reduced) fx.setFlash('#ffd76a', 0.3, 3.2);
        fx.addShake(reduced ? 3 : 10);
        fx.text(p.x, p.y - 36, 'NEONOWY SZAŁ!', { color: '#ffe14a', size: 18, life: 1.3, vy: -20 });
        if (e.blast) fx.text(p.x, p.y - 56, 'PRZYCIĄGNIĘCIE!', { color: '#ff9f2e', size: 11.5, life: 1.1, vy: -16 });
        setFrenzyVisual(true);
        synth.ensure();
        synth.setFrenzy(true);
        synth.sfxFrenzyStart();
        vibrate(20, save.settings.vibration);
        announce(
          `Neonowy Szał na ${e.duration.toFixed(1)} sekundy.${e.charges > 1 ? ` Pozostałe ładunki: ${e.charges - 1}.` : ''}`,
        );
        break;
      }

      case 'frenzyEnd': {
        synth.setFrenzy(false);
        setFrenzyVisual(false);
        synth.sfxFrenzyEnd();
        if (!e.interrupted) announce('Neonowy Szał dobiegł końca.');
        break;
      }

      case 'ghostEaten': {
        const p = toS(e.x, e.y);
        const ghost = game.getGhost(e.id);
        const color = ghost ? ghost.color : '#ff7be8';
        const tierColor = e.multiplier >= 8 ? '#ff8a3d' : e.multiplier >= 4 ? '#ff5fd0' : '#ffe14a';
        fx.ring(p.x, p.y, { color, radius: 46 + Math.min(48, e.combo * 8), life: 0.48, width: 3 });
        fx.burst(p.x, p.y, {
          count: 16 + e.combo * 4,
          colors: [color, '#ffe14a', '#ffffff'],
          speed: [55, 240],
          size: [2, 5],
          life: [0.35, 0.72],
          drag: 2.6,
        });
        fx.text(p.x, p.y - 16, `+${formatNumber(e.points)}`, {
          color: tierColor,
          size: 16 + Math.min(10, e.combo * 2),
          life: 1.05,
        });
        if (e.multiplier >= 4) {
          fx.text(p.x, p.y + 15, `KOMBO ×${formatMult(e.multiplier)}`, { color: '#ffffff', size: 11.5, life: 1.05, vy: -16 });
        }
        if (e.extended) {
          fx.text(p.x, p.y + 33, '+0.8 s MOCY', { color: '#8dffdc', size: 11, life: 0.95, vy: -14 });
        }
        fx.addShake(reduced ? 1.5 : Math.min(9, 3 + e.combo * 1.5));
        synth.sfxGhost(e.multiplier);
        vibrate(18, save.settings.vibration);
        announce(`Zjedzono ducha: ${formatNumber(e.points)} punktów.`);
        break;
      }

      case 'ghostExit': {
        const exit = game.maze.houseExit;
        const p = toS(exit.x, exit.y);
        const ghost = game.getGhost(e.id);
        fx.ring(p.x, p.y, { color: ghost ? (ghost.boss ? '#ffcf3f' : ghost.color) : '#ffffff', radius: ghost?.boss ? 46 : 28, life: 0.36, width: 2 });
        synth.sfxGhostExit();
        break;
      }

      case 'modeChange': {
        synth.sfxModeShift();
        announce(e.mode === 'chase' ? 'Duchy przechodzą do pościgu.' : 'Duchy się rozpraszają.');
        break;
      }

      case 'fruitSpawn': {
        const p = toS(e.x, e.y);
        const tier = FRUIT_TIERS[Math.min(FRUIT_TIERS.length - 1, Math.max(0, e.tier))];
        fx.ring(p.x, p.y, { color: tier.color, radius: 84, life: 0.62, width: 3 });
        fx.sparkle(p.x, p.y, tier.color, 14);
        fx.text(p.x, p.y - 26, 'KRYSZTAŁ!', { color: tier.color, size: 15, life: 1.15 });
        ui.fruitOutcome = null;
        synth.sfxUI();
        synth.sfxReady();
        announce(`Pojawił się ${tier.name}: ${e.effectName || tier.effectName} — ${tier.effectText}. Wart ${formatNumber(e.value)} punktów.`);
        break;
      }

      case 'fruitCollect': {
        const p = toS(e.x, e.y);
        const tier = FRUIT_TIERS[Math.min(FRUIT_TIERS.length - 1, Math.max(0, e.tier))];
        ui.fruitOutcome = 'collected';
        fx.ring(p.x, p.y, { color: tier.color, radius: 190, life: 0.68, width: 4 });
        fx.ring(p.x, p.y, { color: '#ffffff', radius: 110, life: 0.46, width: 2, delay: 0.05 });
        fx.burst(p.x, p.y, {
          count: reduced ? 20 : 42,
          colors: [tier.color, tier.color2, '#ffffff', '#ffe14a'],
          speed: [60, 310],
          size: [2, 5.5],
          life: [0.4, 0.9],
          drag: 2.1,
        });
        fx.text(p.x, p.y - 16, `+${formatNumber(e.points)}`, { color: tier.color, size: 22, life: 1.25 });
        fx.text(p.x, p.y + 16, `${tier.name.toUpperCase()}${e.doubled ? ' ×2!' : ''}`, { color: '#ffffff', size: 11.5, life: 1.15, vy: -16 });
        if (e.effectName) {
          fx.text(p.x, p.y + 34, `${e.effectName.toUpperCase()}${e.doubled ? ' PODWÓJNIE' : ''}`, {
            color: tier.color2,
            size: 11,
            life: 1.2,
            vy: -14,
          });
        }
        if (!reduced) fx.setFlash(tier.color, 0.17, 4);
        fx.addShake(reduced ? 2 : 6);
        synth.sfxFruit();
        announce(`Zdobyto ${tier.name}: ${formatNumber(e.points)} punktów. Efekt: ${e.effectName || tier.effectName}${e.doubled ? ' podwójnie' : ''}.`);
        break;
      }

      case 'crystalEffect': {
        const p = toS(e.x, e.y);
        const fn = CRYSTAL_SFX[e.effect] || 'sfxUpgrade';
        if (typeof synth[fn] === 'function') synth[fn]();
        fx.ring(p.x, p.y, { color: '#ffe14a', radius: 110, life: 0.55, width: 3 });
        fx.sparkle(p.x, p.y, '#ffe14a', 10);
        const label = e.effect === 'timebubble'
          ? 'BAŃKA CZASU'
          : e.effect === 'fever'
            ? 'GOLD FEVER ×1.5'
            : e.effect === 'shield'
              ? 'TARCZA +'
              : e.effect === 'core'
                ? 'RDZEŃ!'
                : (e.effectName || 'KRYYSZTAŁ').toUpperCase();
        fx.text(p.x, p.y - 30, label, { color: '#ffe14a', size: 14, life: 1.2, vy: -18 });
        announce(`Kryształ: ${e.effectName || e.effect}${e.doubled ? ' podwójnie' : ''}.`);
        break;
      }

      case 'goldFever': {
        if (!reduced) fx.setFlash('#ffd23f', 0.14, 4);
        synth.sfxFever();
        fx.text(toS(game.pac.x, game.pac.y).x, toS(game.pac.x, game.pac.y).y - 30, 'GOLD FEVER', { color: '#ffd23f', size: 15, life: 1.2, vy: -18 });
        announce(`Gold Fever: wszystkie punkty razy ${(1.5 + game.stats.crystalFeverBonus).toFixed(2)} przez ${Math.round(e.duration)} sekundy.`);
        break;
      }

      case 'timeBubble': {
        if (!reduced) fx.setFlash('#8fefff', 0.1, 4);
        const p = toS(game.pac.x, game.pac.y);
        fx.ring(p.x, p.y, { color: '#9fefff', radius: 170, life: 0.7, width: 3 });
        fx.text(p.x, p.y - 30, 'BAŃKA CZASU', { color: '#9fefff', size: 14, life: 1.2, vy: -18 });
        synth.sfxTimeBubble();
        announce(`Bańka czasu: duchy zwolniły o ${Math.round(e.slow * 100)}% na ${Math.round(e.duration)} sekundy.`);
        break;
      }

      case 'frenzyBlast': {
        const p = toS(game.pac.x, game.pac.y);
        fx.ring(p.x, p.y, { color: '#ff8a3d', radius: 120, life: 0.5, width: 3.5 });
        fx.text(p.x, p.y - 30, 'FALA UDERZENIOWA!', { color: '#ff9f2e', size: 13, life: 1.0, vy: -16 });
        synth.sfxBlast();
        break;
      }

      case 'ghostArmor': {
        const p = toS(e.x, e.y);
        fx.ring(p.x, p.y, { color: '#5cecff', radius: 48, life: 0.4, width: 2.6 });
        fx.burst(p.x, p.y, {
          count: 14,
          colors: ['#5cecff', '#c8f6ff', '#ffffff'],
          speed: [40, 160],
          size: [1.6, 4],
          life: [0.28, 0.56],
          drag: 2.8,
        });
        fx.text(p.x, p.y - 16, e.armorBroken ? `PANCERZ ZNISZCZONY! +${formatNumber(e.points)}` : `PANCERZ −${e.broken} +${formatNumber(e.points)}`, {
          color: '#9df2ff',
          size: 12,
          life: 1.05,
        });
        fx.addShake(reduced ? 1 : 4);
        synth.sfxArmor();
        announce(e.armorBroken ? 'Pancerz zniszczony — teraz duch jest jadalny.' : `Trafiasz w pancerz: zostało ${e.armor}.`);
        break;
      }

      case 'ghostDash': {
        const p = toS(e.x, e.y);
        fx.ring(p.x, p.y, { color: '#ffb347', radius: 40, life: 0.34, width: 2 });
        synth.sfxDash();
        break;
      }

      case 'ghostTeleport': {
        const from = toS(e.fromX, e.fromY);
        const to = toS(e.x, e.y);
        fx.ring(from.x, from.y, { color: '#c9a6ff', radius: 36, life: 0.42, width: 2.2 });
        fx.ring(to.x, to.y, { color: '#c9a6ff', radius: 44, life: 0.46, width: 2.5 });
        fx.tracer(from.x, from.y, to.x, to.y, { color: '#c9a6ff', life: 0.22, size: 3, width: 2 });
        synth.sfxTeleport();
        break;
      }

      case 'portalUse': {
        const from = toS(e.fromX, e.fromY);
        const to = toS(e.x, e.y);
        fx.ring(from.x, from.y, { color: '#c79bff', radius: 42, life: 0.42, width: 2.4 });
        fx.ring(to.x, to.y, { color: '#c79bff', radius: 52, life: 0.46, width: 2.6 });
        fx.tracer(from.x, from.y, to.x, to.y, { color: '#c79bff', life: 0.24, size: 3, width: 2 });
        synth.sfxTeleport();
        break;
      }

      case 'bossPhase': {
        const p = toS(e.x ?? game.pac.x, e.y ?? game.pac.y);
        fx.ring(p.x, p.y, { color: '#ff5f7a', radius: 170, life: 0.6, width: 4 });
        fx.addShake(reduced ? 2 : 8);
        synth.sfxModeShift();
        fx.text(p.x, p.y - 30, `${e.name || 'BOSS'}: FAZA ${e.phase}`, { color: '#ff8a3d', size: 14, life: 1.25, vy: -16 });
        announce(`${e.name || 'Boss'} wchodzi w fazę ${e.phase}.`);
        break;
      }

      case 'bossDefeated': {
        const p = toS(e.x, e.y);
        const info = game.getBossInfo ? game.getBossInfo() : null;
        const mini = info && info.kind === 'miniboss';
        fx.ring(p.x, p.y, { color: '#ffcf3f', radius: 220, life: 0.8, width: 5 });
        fx.ring(p.x, p.y, { color: '#ff5f7a', radius: 320, life: 1.0, width: 3.5, delay: 0.08 });
        fx.burst(p.x, p.y, {
          count: reduced ? 24 : 56,
          colors: ['#ffcf3f', '#ff7a3d', '#ff5fd8', '#ffffff', '#3ff2ff'],
          speed: [70, 360],
          size: [2, 5.5],
          life: [0.5, 1.0],
          drag: 2.1,
        });
        if (!reduced) fx.setFlash('#ffd76a', 0.22, 3);
        if (!reduced) ui.hitstopTimer = Math.max(ui.hitstopTimer, 0.085);
        fx.addShake(reduced ? 3 : 12);
        const label = mini ? 'MINI-BOSS POKONANY!' : 'BOSS POKONANY!';
        fx.text(p.x, p.y - 34, label, { color: '#ffcf3f', size: 18, life: 1.4, vy: -18 });
        fx.text(p.x, p.y - 12, (e.name || 'BOSS').toUpperCase(), { color: '#ffffff', size: 12, life: 1.3, vy: -12 });
        synth.sfxBossDefeated();
        vibrate(60, save.settings.vibration);
        announce(`${e.name || 'Boss'} pokonany! +${formatNumber(e.points || 0)} punktów.`);
        break;
      }

      case 'revive': {
        const p = toS(game.pac.x, game.pac.y);
        fx.ring(p.x, p.y, { color: '#6dffb0', radius: 190, life: 0.8, width: 4 });
        fx.ring(p.x, p.y, { color: '#ffffff', radius: 110, life: 0.55, width: 2, delay: 0.05 });
        fx.burst(p.x, p.y, {
          count: 36,
          colors: ['#6dffb0', '#ffe14a', '#ffffff'],
          speed: [60, 280],
          size: [2, 5],
          life: [0.4, 0.85],
          drag: 2.2,
        });
        if (!reduced) fx.setFlash('#b6ffd8', 0.16, 3.4);
        fx.text(p.x, p.y - 32, 'DRUGA SZANSA!', { color: '#6dffb0', size: 17, life: 1.3, vy: -18 });
        synth.sfxExtraLife();
        announce('Druga szansa! Wracasz do gry z chwilową nietykalnością.');
        break;
      }

      case 'comboKept': {
        const p = toS(game.pac.x, game.pac.y);
        fx.text(p.x, p.y - 28, `KOMBO ×${formatMult(game.getComboMultiplier())} UTRZYMANE`, {
          color: '#b69bff',
          size: 12,
          life: 1.05,
          vy: -14,
        });
        break;
      }

      case 'shieldGain': {
        const p = toS(game.pac.x, game.pac.y);
        if (e.source !== 'frenzy') {
          fx.ring(p.x, p.y, { color: '#5cecff', radius: 52, life: 0.42, width: 2.4 });
          fx.text(p.x, p.y - 26, `TARCZA ×${e.shield}`, { color: '#5cecff', size: 12, life: 0.95, vy: -14 });
        }
        if (e.source === 'combo' || e.source === 'crystal') synth.sfxShield();
        break;
      }

      case 'shieldRegen': {
        const p = toS(game.pac.x, game.pac.y);
        fx.sparkle(p.x, p.y, '#5cecff', 5);
        break;
      }

      case 'fruitExpire': {
        ui.fruitOutcome = 'expired';
        const p = toS(game.fruit.x, game.fruit.y);
        fx.text(p.x, p.y - 14, 'Kryształ przepadł', { color: '#9aa6d6', size: 11, life: 1.05, vy: -18 });
        announce('Kryształ zniknął z planszy.');
        break;
      }

      case 'shieldBreak': {
        const p = toS(e.x, e.y);
        fx.ring(p.x, p.y, { color: '#4fe9ff', radius: 160, life: 0.6, width: 4 });
        fx.ring(p.x, p.y, { color: '#ffffff', radius: 90, life: 0.42, width: 2, delay: 0.04 });
        fx.burst(p.x, p.y, {
          count: 28,
          colors: ['#4fe9ff', '#9ff7ff', '#ffffff', '#7b6bff'],
          speed: [50, 250],
          size: [2, 5],
          life: [0.35, 0.75],
          drag: 2.5,
        });
        fx.text(p.x, p.y - 28, 'TARCZA!', { color: '#5cecff', size: 16, life: 1.1 });
        if (!reduced) fx.setFlash('#5cecff', 0.2, 3.6);
        if (!reduced) ui.hitstopTimer = Math.max(ui.hitstopTimer, 0.055);
        fx.addShake(reduced ? 2 : 7);
        synth.sfxShield();
        vibrate(35, save.settings.vibration);
        announce('Tarcza pochłonęła zderzenie. Chwilowa nietykalność.');
        break;
      }

      case 'pacDeath': {
        const p = toS(e.x, e.y);
        fx.ring(p.x, p.y, { color: '#ff4d7a', radius: 180, life: 0.72, width: 4 });
        fx.burst(p.x, p.y, {
          count: 38,
          colors: ['#ffe14a', '#ff9f2e', '#ff4d7a', '#ffffff'],
          speed: [50, 280],
          size: [2, 5.5],
          life: [0.4, 0.9],
          drag: 2.2,
        });
        if (!reduced) fx.setFlash('#ff3d71', 0.26, 2.8);
        if (!reduced) ui.hitstopTimer = Math.max(ui.hitstopTimer, 0.075);
        fx.addShake(reduced ? 4 : 15);
        synth.setFrenzy(false);
        synth.sfxDeath();
        setFrenzyVisual(false);
        vibrate(90, save.settings.vibration);
        if (!replaying) setOverlay(null);
        announce(e.lives > 0 ? `Straciłeś życie. Pozostało żyć: ${e.lives}.` : 'Straciłeś ostatnie życie.');
        break;
      }

      case 'extraLife': {
        const p = toS(game.pac.x, game.pac.y);
        if (e.reason === 'doublePick') {
          fx.ring(p.x, p.y, { color: '#ffe14a', radius: 90, life: 0.5, width: 3 });
          fx.text(p.x, p.y - 30, '−1 ŻYCIE • PODWÓJNY WYBÓR', { color: '#ffe14a', size: 12.5, life: 1.15, vy: -14 });
          synth.sfxUI();
          announce('Podwójny wybór opłacony życiem.');
        } else {
          fx.ring(p.x, p.y, { color: '#6dffb0', radius: 125, life: 0.68, width: 3 });
          fx.sparkle(p.x, p.y, '#6dffb0', 14);
          fx.text(p.x, p.y - 30, '+1 ŻYCIE', { color: '#6dffb0', size: 16, life: 1.25 });
          synth.sfxExtraLife();
          announce('Dodatkowe życie!');
        }
        break;
      }

      case 'tokenGain': {
        const amount = Number(e.amount) || 0;
        if (amount > 0) {
          const p = toS(game.pac.x, game.pac.y);
          fx.ring(p.x, p.y, { color: '#3ff2ff', radius: 60, life: 0.42, width: 2.4 });
          fx.text(p.x, p.y - 26, `+${amount} ŻETON${amount > 1 ? 'Y' : ''}`, { color: '#3ff2ff', size: 14, life: 1.1, vy: -16 });
          synth.sfxToken();
          if (e.source === 'boss' || e.source === 'contract') announce(`+${amount} żetonów.`);
        }
        ui.tokensCache = -1;
        break;
      }

      case 'shopPurchase': {
        synth.sfxBuy();
        const p = toS(game.pac.x, game.pac.y);
        let msg = 'Zakup w automacie.';
        if (e.item === 'reroll') msg = 'Przerzut: nowe karty w drafcie.';
        else if (e.item === 'discard') msg = 'Wyrzuć kartę: kliknij ofertę do usunięcia.';
        else if (e.item === 'life') msg = 'Dodatkowe życie kupione.';
        else if (e.item === 'stack') {
          const card = UPGRADES[e.augmentId];
          msg = `Ulepszono augment: ${card ? card.name : e.augmentId} (×${e.stacks}).`;
          fx.text(p.x, p.y - 30, `${(card ? card.name : 'AUGMENT').toUpperCase()} ×${e.stacks}`, { color: card ? card.color : '#c79bff', size: 13, life: 1.2, vy: -16 });
        } else if (e.item === 'crystal') msg = `Kryształ z automatu: ${e.effectName || e.effect}.`;
        if (e.free) {
          msg = tr('announce.shopFree', 'Darmowy zakup z Umowy z Automatem. Następny pakt będzie groźniejszy.');
          fx.text(p.x, p.y - 16, tr('fx.freeBuy', 'GRATIS!'), { color: '#8dffdc', size: 15, life: 1.15, vy: -16 });
        } else {
          fx.text(p.x, p.y - 16, `−${e.cost} ŻETONÓW`, { color: '#ff8a3d', size: 12.5, life: 1.0, vy: -14 });
        }
        announce(msg);
        syncDraftFromGame();
        if (!replaying) {
          if (ui.draftInfo) buildUpgradeCards(ui.draftInfo);
          if (ui.overlay === 'shop') renderShop();
        }
        break;
      }

      case 'contractComplete': {
        const p = toS(game.pac.x, game.pac.y);
        fx.ring(p.x, p.y, { color: '#8dffdc', radius: 140, life: 0.65, width: 3.5 });
        fx.sparkle(p.x, p.y, '#8dffdc', 12);
        fx.text(p.x, p.y - 34, `KONTRAKT: +${e.tokens} ŻETONÓW`, { color: '#8dffdc', size: 14, life: 1.35, vy: -16 });
        synth.sfxContract();
        announce(`Kontrakt ukończony: ${e.name}. +${e.tokens} żetonów i ${formatNumber(e.points)} punktów.`);
        break;
      }

      case 'contractFailed': {
        const p = toS(game.pac.x, game.pac.y);
        fx.text(p.x, p.y - 34, 'KONTRAKT NIEUDANY', { color: '#ff5f7a', size: 13.5, life: 1.25, vy: -14 });
        synth.sfxContractFail();
        announce(`Kontrakt nieudany: ${e.name}.`);
        break;
      }

      case 'contractProgress': {
        if (E.contractCard && !E.contractCard.hidden) {
          if (e.id === 'ghostChain') {
            setText(E.uiContractProgress, `${Math.min(e.target, e.progress)} / ${e.target}`);
            setWidth(E.uiContractFill, clamp01((e.progress || 0) / Math.max(1, e.target || 1)) * 100);
            ui.contractSig = '';
          }
        }
        break;
      }

      case 'curseGain': {
        const p = toS(game.pac.x, game.pac.y);
        fx.ring(p.x, p.y, { color: '#ff4f6d', radius: 180, life: 0.7, width: 4 });
        fx.text(p.x, p.y - 34, `KLĄTWA: ${(e.name || '').toUpperCase()}`, { color: '#ff5f7a', size: 14, life: 1.6, vy: -14 });
        if (!reduced) fx.setFlash('#ff3d71', 0.14, 3);
        fx.addShake(reduced ? 2 : 7);
        synth.sfxCurse();
        announce(`Klątwa: ${e.name}. ${e.desc || ''}`);
        ui.cursesSig = '';
        break;
      }

      case 'pactTaken': {
        const p = toS(game.pac.x, game.pac.y);
        fx.ring(p.x, p.y, { color: '#c79bff', radius: 200, life: 0.8, width: 4 });
        fx.burst(p.x, p.y, { count: 30, colors: ['#c79bff', '#ff4f6d', '#ffe14a', '#ffffff'], speed: [60, 260], size: [2, 5], life: [0.4, 0.9], drag: 2.2 });
        fx.text(p.x, p.y - 48, `PAKT: ${(e.augmentName || '').toUpperCase()}`, { color: '#c79bff', size: 15, life: 1.5, vy: -16 });
        synth.sfxPact();
        announce(`Pakt zawarty: ${e.augmentName} za klątwę ${e.curseName}.`);
        break;
      }

      case 'pactDeclined': {
        synth.sfxUI();
        announce('Pakt odrzucony.');
        break;
      }

      case 'upgradeDiscarded': {
        synth.sfxUI();
        syncDraftFromGame();
        if (!replaying && ui.draftInfo) buildUpgradeCards(ui.draftInfo);
        const card = UPGRADES[e.id];
        announce(`Wyrzucono kartę: ${card ? card.name : e.id}.`);
        break;
      }

      case 'draftReroll': {
        synth.sfxUI();
        syncDraftFromGame();
        if (!replaying && ui.draftInfo) buildUpgradeCards(ui.draftInfo);
        announce(e.free ? 'Darmowy przerzut kart.' : 'Przerzut kart.');
        break;
      }

      case 'draftRecycle': {
        synth.sfxUI();
        syncDraftFromGame();
        if (!replaying && ui.draftInfo) buildUpgradeCards(ui.draftInfo);
        const card = UPGRADES[e.removed];
        announce(`Recykling: usunięto ${card ? card.name : e.removed}.`);
        break;
      }

      case 'draftDouble': {
        synth.sfxUI();
        syncDraftFromGame();
        if (!replaying && ui.draftInfo) buildUpgradeCards(ui.draftInfo);
        announce(e.paid === 'tokens' ? 'Podwójny wybór opłacony 3 żetonami. Wybierz drugą kartę.' : 'Podwójny wybór opłacony życiem. Wybierz drugą kartę.');
        break;
      }

      case 'abilityUsed': {
        const p = toS(e.x, e.y);
        if (e.id === 'dash') {
          fx.ring(p.x, p.y, { color: '#3ff2ff', radius: 70, life: 0.4, width: 3 });
          fx.tracer(p.x, p.y, p.x, p.y, { color: '#3ff2ff', life: 0.18, size: 2, width: 2 });
          fx.text(p.x, p.y - 26, 'DASH!', { color: '#3ff2ff', size: 14, life: 0.85, vy: -14 });
          synth.sfxAbility('dash');
          vibrate(15, save.settings.vibration);
        } else if (e.id === 'bomb') {
          fx.ring(p.x, p.y, { color: '#ff8a3d', radius: 210, life: 0.62, width: 4.5 });
          fx.ring(p.x, p.y, { color: '#ffe14a', radius: 130, life: 0.48, width: 3, delay: 0.04 });
          fx.burst(p.x, p.y, { count: reduced ? 18 : 40, colors: ['#ff8a3d', '#ffe14a', '#ffffff', '#ff4fd8'], speed: [60, 300], size: [2, 5.5], life: [0.35, 0.8], drag: 2.4 });
          if (!reduced) fx.setFlash('#ffb347', 0.2, 3.2);
          fx.addShake(reduced ? 3 : 11);
          fx.text(p.x, p.y - 32, 'BOMBA!', { color: '#ff8a3d', size: 17, life: 1.1, vy: -16 });
          synth.sfxAbility('bomb');
          vibrate(45, save.settings.vibration);
          announce(`Bomba: trafiono ${e.hit ? e.hit.length : 0} duchów.`);
        } else if (e.id === 'freeze') {
          const dur = Number(e.duration) || 3;
          fx.ring(p.x, p.y, { color: '#9ff7ff', radius: 190, life: 0.7, width: 4 });
          fx.ring(p.x, p.y, { color: '#ffffff', radius: 110, life: 0.5, width: 2, delay: 0.05 });
          fx.burst(p.x, p.y, { count: 26, colors: ['#9ff7ff', '#ffffff', '#3ff2ff'], speed: [40, 200], size: [1.8, 4.5], life: [0.35, 0.75], drag: 2.6 });
          if (!reduced) fx.setFlash('#9ff7ff', 0.16, 3.4);
          fx.text(p.x, p.y - 32, `ZAMROŻENIE ${dur.toFixed(1)} s`, { color: '#9ff7ff', size: 15, life: 1.2, vy: -16 });
          synth.sfxFreeze();
          synth.sfxAbility('freeze');
          announce(`Zamrożenie na ${dur.toFixed(1)} sekundy.`);
        } else {
          const def = abilityDef(e.id);
          const col = (def && def.color) || '#3ff2ff';
          fx.ring(p.x, p.y, { color: col, radius: 110, life: 0.5, width: 3 });
          fx.sparkle(p.x, p.y, col, reduced ? 6 : 12);
          fx.text(p.x, p.y - 28, `${abilityShortName(e.id)}!`, { color: col, size: 14, life: 1.0, vy: -16 });
          synth.sfxAbility(e.id === 'beam' || e.id === 'fury' ? 'bomb' : 'dash');
        }
        break;
      }

      case 'powerEquipped': {
        const p = toS(game.pac.x, game.pac.y);
        const def = abilityDef(e.id);
        fx.ring(p.x, p.y, { color: (def && def.color) || '#3ff2ff', radius: 120, life: 0.6, width: 3.5 });
        fx.text(p.x, p.y - 32, tr('fx.powerEquipped', 'NOWA MOC: {name}!').replace('{name}', abilityShortName(e.id)), {
          color: (def && def.color) || '#3ff2ff',
          size: 14,
          life: 1.4,
        });
        synth.sfxEvolution();
        break;
      }

      case 'powerUpgraded': {
        const p = toS(game.pac.x, game.pac.y);
        const def = abilityDef(e.id);
        fx.ring(p.x, p.y, { color: '#ffd45c', radius: 140, life: 0.65, width: 3.8 });
        fx.text(
          p.x,
          p.y - 32,
          tr('fx.powerUpgraded', '{name} POZ. {lv}!').replace('{name}', abilityShortName(e.id)).replace('{lv}', abilityRomanLevel(e.level || 2)),
          { color: '#ffd45c', size: 15, life: 1.45 },
        );
        synth.sfxEvolution();
        break;
      }

      case 'powerCombo': {
        const p = toS(e.x ?? game.pac.x, e.y ?? game.pac.y);
        fx.ring(p.x, p.y, { color: '#ffd45c', radius: 135, life: 0.6, width: 3.6 });
        fx.sparkle(p.x, p.y, '#ffd45c', reduced ? 6 : 14);
        fx.text(p.x, p.y - 36, tr('fx.powerCombo', 'KOMBO: {name}!').replace('{name}', (e.name || '').toUpperCase()), {
          color: '#ffd45c',
          size: 14,
          life: 1.35,
          vy: -20,
        });
        synth.sfxEvolution();
        break;
      }

      case 'courierSpawn': {
        const p = toS(e.x ?? game.pac.x, e.y ?? game.pac.y);
        fx.ring(p.x, p.y, { color: '#ffd45c', radius: 90, life: 0.55, width: 3 });
        fx.text(p.x, p.y - 24, tr('fx.courierSpawn', 'ZŁOTY KURIER!'), { color: '#ffd45c', size: 13, life: 1.3 });
        synth.sfxToken();
        break;
      }

      case 'courierCaught': {
        const p = toS(e.x ?? game.pac.x, e.y ?? game.pac.y);
        fx.ring(p.x, p.y, { color: '#ffd45c', radius: 130, life: 0.6, width: 3.5 });
        fx.sparkle(p.x, p.y, '#ffd45c', reduced ? 6 : 16);
        fx.text(p.x, p.y - 28, tr('fx.courierCaught', 'ZŁOTY KURIER! +2 Ż.'), { color: '#ffd45c', size: 14, life: 1.4 });
        synth.sfxEvolution();
        break;
      }

      case 'overchargeZoneStart': {
        const p = toS(e.cx ?? game.pac.x, e.cy ?? game.pac.y);
        fx.ring(p.x, p.y, { color: '#ffd45c', radius: 150, life: 0.65, width: 3.5 });
        fx.text(p.x, p.y - 28, tr('fx.overchargeStart', 'STREFA 2×!'), { color: '#ffd45c', size: 15, life: 1.35 });
        synth.sfxCrit();
        break;
      }

      case 'bossTelegraph': {
        const p = toS(e.x ?? game.pac.x, e.y ?? game.pac.y);
        fx.ring(p.x, p.y, { color: '#ff4f6d', radius: 140, life: 0.7, width: 4 });
        fx.text(p.x, p.y - 34, tr('fx.bossTelegraph', 'FAZA 2!'), { color: '#ff4f6d', size: 15, life: 1.2 });
        synth.sfxBossPhase();
        break;
      }

      case 'zenBump': {
        const p = toS(e.x ?? game.pac.x, e.y ?? game.pac.y);
        fx.ring(p.x, p.y, { color: '#8dffdc', radius: 85, life: 0.45, width: 2.6 });
        fx.text(p.x, p.y - 24, tr('fx.zenBump', 'ODBICIE ZEN'), {
          color: '#8dffdc',
          size: 12,
          life: 1.0,
          vy: -16,
        });
        synth.sfxShield();
        break;
      }

      case 'powerBeam':
      case 'powerBlink':
      case 'powerRecall':
      case 'powerVacuum':
      case 'powerMidas': {
        const p = toS(e.x ?? game.pac.x, e.y ?? game.pac.y);
        const colMap = { powerBeam: '#ff6b3d', powerBlink: '#b58cff', powerRecall: '#8dffdc', powerVacuum: '#3ff2ff', powerMidas: '#ffd45c' };
        const col = colMap[e.type] || '#3ff2ff';
        fx.ring(p.x, p.y, { color: col, radius: e.type === 'powerVacuum' ? 160 : 90, life: 0.5, width: 3 });
        fx.sparkle(p.x, p.y, col, reduced ? 4 : 10);
        if (e.type === 'powerBeam' || e.type === 'powerVacuum') fx.addShake(reduced ? 2 : 6);
        break;
      }

      case 'abilityCharged': {
        const p = toS(game.pac.x, game.pac.y);
        const abColor = abilityDef(e.id)?.color || '#3ff2ff';
        const eq = Array.isArray(game.equippedAbilities) ? game.equippedAbilities : [];
        const slotIdx = eq.findIndex((s) => s && s.id === e.id);
        fx.ring(p.x, p.y, { color: abColor, radius: 54, life: 0.4, width: 2.2 });
        fx.text(p.x, p.y - 26, `${abilityShortName(e.id)}${slotIdx >= 0 ? ` [${abilityKeyHint(slotIdx)}]` : ''}!`, {
          color: abColor,
          size: 11.5,
          life: 1.15,
          vy: -18,
        });
        synth.sfxToken();
        break;
      }

      case 'ghostSplit': {
        const p = toS(e.x, e.y);
        fx.ring(p.x, p.y, { color: '#8dffdc', radius: 64, life: 0.46, width: 3 });
        fx.burst(p.x, p.y, { count: 18, colors: ['#8dffdc', '#ffffff', '#3ff2ff'], speed: [40, 190], size: [1.8, 4.4], life: [0.3, 0.65], drag: 2.6 });
        fx.text(p.x, p.y - 22, `PĘKA NA ${e.count}!`, { color: '#8dffdc', size: 12.5, life: 1.05, vy: -14 });
        synth.sfxSplit();
        announce('Splitter pękł na dwa duchy.');
        break;
      }

      case 'ghostSummon': {
        const p = toS(e.x, e.y);
        fx.ring(p.x, p.y, { color: '#ffb347', radius: 54, life: 0.46, width: 2.6 });
        synth.sfxTeleport();
        break;
      }

      case 'mimikReveal': {
        const p = toS(e.x, e.y);
        fx.ring(p.x, p.y, { color: '#ff7be8', radius: 58, life: 0.45, width: 3 });
        fx.burst(p.x, p.y, { count: 16, colors: ['#ff7be8', '#ffffff', '#ff4fd8'], speed: [40, 180], size: [1.8, 4.2], life: [0.3, 0.6], drag: 2.8 });
        fx.text(p.x, p.y - 22, 'MIMIK!', { color: '#ff7be8', size: 13, life: 1.0, vy: -14 });
        synth.sfxModeShift();
        break;
      }

      case 'guardBlock': {
        const p = toS(e.x, e.y);
        fx.ring(p.x, p.y, { color: '#4dffc8', radius: 30, life: 0.34, width: 2.2 });
        synth.sfxShield();
        break;
      }

      case 'turnCharge': {
        const p = toS(e.x, e.y);
        fx.sparkle(p.x, p.y, '#ffe14a', 6);
        break;
      }

      case 'evolutionGained': {
        const p = toS(game.pac.x, game.pac.y);
        fx.ring(p.x, p.y, { color: e.color || '#8dffdc', radius: 190, life: 0.75, width: 4 });
        fx.ring(p.x, p.y, { color: '#ffffff', radius: 120, life: 0.5, width: 2, delay: 0.05 });
        fx.burst(p.x, p.y, { count: reduced ? 20 : 38, colors: [e.color || '#8dffdc', '#ffffff', '#ffe14a'], speed: [60, 280], size: [2, 5.2], life: [0.4, 0.85], drag: 2.2 });
        if (!reduced) fx.setFlash(e.color || '#8dffdc', 0.16, 3.4);
        if (!reduced) ui.hitstopTimer = Math.max(ui.hitstopTimer, 0.045);
        fx.text(p.x, p.y - 40, `EWOLUCJA: ${(e.name || '').toUpperCase()}`, { color: e.color || '#8dffdc', size: 16, life: 1.6, vy: -16 });
        synth.sfxEvolution();
        announce(`Ewolucja augmentu: ${e.name}!`);
        break;
      }

      case 'upgradeChosen': {
        const upgrade = UPGRADES[e.id];
        ui.picking = false;
        const p = toS(game.pac.x, game.pac.y);
        fx.ring(p.x, p.y, { color: upgrade ? upgrade.color : '#7fe9ff', radius: 150, life: 0.7, width: 3.5 });
        fx.text(p.x, p.y - 34, `${upgrade ? upgrade.name : 'AUGMENT'} ×${e.stacks}`, {
          color: upgrade ? upgrade.color : '#ffffff',
          size: 14,
          life: 1.35,
        });
        if (!replaying) {
          synth.sfxUpgrade();
          if (e.double) {
            ui.pendingUpgradeAt = 0;
            syncDraftFromGame();
            if (ui.draftInfo) buildUpgradeCards(ui.draftInfo);
            announce(`Wybrano augment: ${upgrade ? upgrade.name : e.id}. Wybierz drugą kartę.`);
          } else {
            ui.pendingUpgradeAt = 0;
            ui.draftInfo = null;
            ui.recycleMode = false;
            setOverlay(null);
            synth.setFrenzy(false);
            synth.setPaused(false);
            setFrenzyVisual(false);
            announce(`Wybrano augment: ${upgrade ? upgrade.name : e.id}.`);
          }
        }
        break;
      }

      case 'levelClear': {
        ui.fruitOutcome = null;
        ui.picking = false;
        if (replaying) {
          synth.sfxLevelClear();
          break;
        }
        const rogue = game.isRogueliteLike();
        synth.setFrenzy(false);
        synth.setPaused(false);
        setFrenzyVisual(false);
        if (rogue) {
          ui.draftInfo = {
            level: e.level,
            bonus: e.bonus,
            baseBonus: e.baseBonus || 0,
            score: e.score,
            cycleBonus: e.cycleBonus || 0,
            cycle: e.cycle || game.cycle || getCycle(e.level),
            offers: [...e.offers],
            nextLevel: e.nextLevel || e.level + 1,
            mode: e.mode || game.mode,
            tokens: e.tokens || 0,
            currentTokens: e.currentTokens ?? game.tokens,
            contract: e.contract || null,
            pactOffer: game.pactOffer || null,
            event: game.eventOffer || e.event || null,
            interestTokens: e.interestTokens || 0,
            mirrorTokens: e.mirrorTokens || 0,
            loanPaid: e.loanPaid || 0,
            bonusTokens: e.bonusTokens || 0,
            frenzyFinishBonus: e.frenzyFinishBonus || 0,
          };
          ui.pendingUpgradeAt = performance.now() + (reduced ? 320 : 850);
        } else {
          ui.draftInfo = null;
          ui.pendingUpgradeAt = 0;
        }
        setOverlay(null);
        synth.sfxLevelClear();
        commitRecords();
        if (e.cycleBonus > 0) synth.sfxCycle();

        const clearedCycle = rogue && e.level % 6 === 0;
        if (clearedCycle) {
          ui.cycleClearedThisRun = true;
          if (game.ascension > (save.bestAscension || 0)) save.bestAscension = game.ascension;
        }
        evaluateRunAchievements({
          cycleCleared: !!ui.cycleClearedThisRun,
          finishedDaily: false,
        });

        const p = toS(game.pac.x, game.pac.y);
        fx.ring(p.x, p.y, { color: '#ffe14a', radius: 210, life: 0.72, width: 4 });
        fx.ring(p.x, p.y, { color: '#ff4fd8', radius: 310, life: 0.92, width: 3, delay: 0.1 });
        fx.burst(p.x, p.y, {
          count: reduced ? 22 : 48,
          colors: ['#ffe14a', '#ff9f2e', '#ff4fd8', '#3ff2ff', '#ffffff'],
          speed: [70, 340],
          size: [2, 5.5],
          life: [0.5, 1.0],
          drag: 2.1,
        });
        if (!reduced) fx.setFlash('#ffe9a6', 0.2, 3);
        const tail = rogue
          ? 'Wybierz augment.'
          : e.mode === 'bossrush'
            ? `Etap ${e.bossrushStage} ukończony. Następny boss!`
            : 'Następna fala!';
        const levelTokenNotes = [];
        if (e.interestTokens > 0) levelTokenNotes.push(tr('draft.interest', 'odsetki +{n} ż.').replace('{n}', String(e.interestTokens)));
        if (e.mirrorTokens > 0) levelTokenNotes.push(tr('draft.mirror', 'lustro +{n} ż.').replace('{n}', String(e.mirrorTokens)));
        if (e.loanPaid > 0) levelTokenNotes.push(tr('draft.loanPaid', 'dług −{n} ż.').replace('{n}', String(e.loanPaid)));
        const levelTokenSuffix = levelTokenNotes.length ? ` (${levelTokenNotes.join(', ')})` : '';
        announce(
          `Fala ${e.level} ukończona. Bonus ${formatNumber(e.bonus)} punktów${e.cycleBonus > 0 ? ` i premia cyklu ${formatNumber(e.cycleBonus)}` : ''}.${levelTokenSuffix} ${tail}`,
        );
        break;
      }

      case 'victory': {
        if (replaying) break;
        const unlock = { newLevel: null, maxed: false, dailyBlocked: false };
        if (game.mode === 'roguelite') {
          const cap = ascensionUnlockedCap();
          const target = nextAscensionUnlock(e.ascension);
          if (target > cap) {
            save.ascensionUnlocked = target;
            unlock.newLevel = target;
            ui.ascension = target;
            persistSave();
            refreshMenu();
          } else if (cap >= ASCENSION_MAX) {
            unlock.maxed = true;
          }
        } else if (game.mode === 'daily') {
          unlock.dailyBlocked = true;
        }
        ui.victoryInfo = { ...e, unlock };
        ui.pendingUpgradeAt = 0;
        fillVictory(e, unlock);
        setOverlay('victory');
        synth.sfxAscend();
        fx.setFlash('#ffd45c', reduced ? 0.06 : 0.18, 3.4);
        let unlockLine = '';
        if (unlock.newLevel !== null) {
          unlockLine = ` ${tr('victory.unlocked', 'Odblokowano Ascension {level}: {name}')
            .replace('{level}', String(unlock.newLevel))
            .replace('{name}', getAscension(unlock.newLevel).name)}`;
        }
        announce(`${tr('victory.title', 'ZWYCIĘSTWO!')}!${unlockLine}`);
        break;
      }

      case 'gameOver': {
        if (replaying) {
          ui.replay.finished = true;
          announce('Powtórka zakończona.');
          break;
        }
        synth.setFrenzy(false);
        synth.setPaused(false);
        synth.setTrack('menu');
        setFrenzyVisual(false);
        synth.sfxGameOver();
        ui.picking = false;
        ui.pendingUpgradeAt = 0;
        ui.draftInfo = null;
        ui.victoryInfo = null;
        ui.recycleMode = false;
        setOverlay(null);
        const isNewRecord = e.score > ui.recordAtRunStart && e.score > 0;
        const result = finalizeRunOnGameOver(e) || { prevBest: 0, fresh: [], sparksEarned: 0, codexAdded: 0, bountiesCompleted: [] };
        fillGameover(e, isNewRecord, result.fresh, result.sparksEarned || 0, result.prevBest || 0, result.codexAdded || 0, result.bountiesCompleted || []);
        setOverlay('gameover');
        announce(
          e.victory
            ? `Zwycięstwo! Wynik ${formatNumber(e.score)}${isNewRecord ? '. Nowy rekord!' : '.'}`
            : `Koniec gry. Wynik ${formatNumber(e.score)}${isNewRecord ? '. Nowy rekord!' : '.'}`,
        );
        if (result.fresh && result.fresh.length) announceAchievements(result.fresh);
        break;
      }

      case 'nearMiss': {
        const p = toS(e.x ?? game.pac.x, e.y ?? game.pac.y);
        fx.sparkle(p.x, p.y, '#9ff7ff', reduced ? 3 : 6);
        fx.text(p.x, p.y - 24, tr('fx.nearMiss', 'BLISKO! +{bonus}').replace('{bonus}', String(e.bonus || 25)), {
          color: '#9ff7ff',
          size: 11,
          life: 0.75,
          vy: -22,
        });
        synth.sfxUI();
        break;
      }

      case 'cursePurged': {
        const p = toS(game.pac.x, game.pac.y);
        fx.ring(p.x, p.y, { color: '#8dffdc', radius: 110, life: 0.55, width: 3 });
        fx.text(p.x, p.y - 30, tr('fx.cursePurged', 'KLĄTWA ZDJĘTA'), { color: '#8dffdc', size: 13, life: 1.25 });
        synth.sfxShield();
        break;
      }

      case 'synergyActivated': {
        const list = Array.isArray(e.synergies) ? e.synergies : [];
        const p = toS(game.pac.x, game.pac.y);
        for (const syn of list) {
          const isTrio = syn.tier === 'trio' || !!syn.trio;
          const label = (isTrio ? tr('fx.trioActivated', 'TRIO: {name}!') : tr('fx.synergyActivated', 'SYNERGIA: {name}!'))
            .replace('{name}', (syn.name || '').toUpperCase());
          fx.ring(p.x, p.y, { color: isTrio ? '#ff7be8' : '#ffd45c', radius: isTrio ? 150 : 120, life: 0.65, width: 3.5 });
          fx.sparkle(p.x, p.y, isTrio ? '#ff7be8' : '#ffd45c', reduced ? 6 : 14);
          fx.text(p.x, p.y - 34, label, { color: isTrio ? '#ff7be8' : '#ffd45c', size: isTrio ? 15 : 13.5, life: 1.5, vy: -18 });
          announce(label);
        }
        if (list.length) synth.sfxEvolution();
        break;
      }

      case 'augmentTempered': {
        const p = toS(game.pac.x, game.pac.y);
        const upg = UPGRADES[e.id];
        fx.sparkle(p.x, p.y, (upg && upg.color) || '#ffd45c', reduced ? 5 : 10);
        fx.text(p.x, p.y - 30, `${tr('fx.tempered', 'WZMOCNIONO')}: ${upg ? upg.name : e.id} ×${e.stacks || 1}`, {
          color: (upg && upg.color) || '#ffd45c',
          size: 12,
          life: 1.3,
        });
        synth.sfxEvolution();
        break;
      }

      default:
        break;
    }
  }
}

// ---------------------------------------------------------------------------
// Replay recording + deterministic playback
// ---------------------------------------------------------------------------
function recordInput(type, data = {}) {
  if (!ui.recording || ui.replay.active) return;
  if (ui.recording.inputs.length >= REPLAY_MAX_INPUTS) return;
  const clean = sanitizeInput({ t: (game.runStats && game.runStats.time) || 0, type, ...data });
  if (clean) ui.recording.inputs.push(clean);
}

function applyReplayInput(inp) {
  if (!inp) return;
  try {
    switch (inp.type) {
      case 'dir':
        if (!game.paused && (game.state === 'ready' || game.state === 'playing')) game.setDirection(inp.dir);
        break;
      case 'frenzy':
        if (!game.paused && game.state === 'playing') game.activateFrenzy();
        break;
      case 'ability':
        if (!game.paused) game.useAbility(inp.ability);
        break;
      case 'upgrade':
        if (game.state === 'levelclear') {
          if (inp.id && game.offers.includes(inp.id)) game.chooseUpgrade(inp.id);
          else game.chooseUpgrade(inp.id || inp.index);
        }
        break;
      case 'pact':
        if (game.state === 'levelclear') game.takePact();
        break;
      case 'declinePact':
        game.declinePact();
        break;
      case 'shop':
        if (game.state === 'levelclear') {
          const item = inp.item || (SHOP_ITEMS[inp.index || 0] && SHOP_ITEMS[inp.index || 0].id);
          if (item === 'loan') game.takeSpiritLoan();
          else if (item) game.buyShopItem(item);
        }
        break;
      case 'draftMod':
        if (game.state === 'levelclear') {
          if (inp.mod === 'freeReroll') game.rerollDraft(true);
          else if (inp.mod === 'recycle') game.recycleOffer(inp.index || 0);
          else if (inp.mod === 'doublePick') game.doublePickDraft(Number(inp.index) === 1);
        }
        break;
      case 'event':
        if (game.state === 'levelclear' && inp.choiceId) game.resolveEvent(inp.choiceId);
        break;
      default:
        break;
    }
  } catch {
    // A malformed replay input must never break the frame loop.
  }
}

function applyDueReplayInputs() {
  const r = ui.replay;
  if (!r.active || r.finished || !r.rec) return;
  const inputs = r.rec.inputs || [];
  let steps = 0;
  while (r.index < inputs.length && inputs[r.index].t <= r.time + 1e-6 && steps < 120) {
    applyReplayInput(inputs[r.index]);
    r.index++;
    steps++;
  }
  if (steps > 0) {
    const events = game.drainEvents();
    if (events.length) processEvents(events);
  }
}

function startReplay() {
  const rec = normalizeReplay(save.lastReplay);
  if (!rec) {
    announce(lang() === 'en' ? 'No saved replay.' : 'Brak zapisanej powtórki.');
    refreshMenu();
    return false;
  }
  if (ui.helpOpen) closeHelp();
  synth.ensure();
  synth.sfxUI();
  ui.recording = null;
  ui.draftInfo = null;
  ui.pendingUpgradeAt = 0;
  ui.picking = false;
  ui.recycleMode = false;
  fx.clear();
  synth.setFrenzy(false);
  synth.setPaused(false);
  setFrenzyVisual(false);
  game = new Game({
    seed: rec.mode === 'classic' ? null : rec.seed,
    mode: rec.mode,
    ascension: rec.ascension,
    character: rec.character,
  });
  ui.replay = {
    active: true,
    rec,
    index: 0,
    time: 0,
    speed: 1,
    finished: false,
  };
  // Hide all modal overlays; the replay bar lives outside the overlay stack.
  setOverlay(null);
  game.startRun();
  processEvents(game.drainEvents());
  E.replayOverlay.hidden = false;
  E.btnReplaySpeed.disabled = false;
  setText(E.replayTitle, tr('replay.title', 'POWTÓRKA'));
  setText(E.replayInfo, replaySummary(rec));
  setText(E.replaySpeedLabel, '1×');
  applyBiome(game.getBiome(), true);
  updateHUD(true);
  announce(`${tr('replay.title', 'Powtórka')}: ${replaySummary(rec)}`);
  lastFrame = performance.now();
  return true;
}

function exitReplay(silent = false) {
  if (!ui.replay.active) return;
  ui.replay = { active: false, rec: null, index: 0, speed: 1, time: 0, finished: false };
  E.replayOverlay.hidden = true;
  if (E.btnReplaySpeed) E.btnReplaySpeed.disabled = false;
  if (silent) return;
  goToMenu();
  announce(lang() === 'en' ? 'Replay closed. Main menu.' : 'Powtórka zakończona. Menu główne.');
}

function toggleReplaySpeed() {
  if (!ui.replay.active) return;
  const speeds = [1, 2, 4];
  const idx = speeds.indexOf(ui.replay.speed);
  ui.replay.speed = speeds[(idx + 1) % speeds.length];
  setText(E.replaySpeedLabel, `${ui.replay.speed}×`);
  synth.ensure();
  synth.sfxUI();
  announce(`${lang() === 'en' ? 'Replay speed' : 'Prędkość powtórki'}: ${ui.replay.speed}×`);
}

// ---------------------------------------------------------------------------
// Input: keyboard, d-pad, swipe and gamepad
// ---------------------------------------------------------------------------
function isEditableTarget(target) {
  if (!target || !(target instanceof Element)) return false;
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (target.getAttribute('type') || 'text').toLowerCase();
    return !['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'file'].includes(type);
  }
  return !!target.isContentEditable;
}

function applyPlayerDirection(dir, record = true) {
  if (ui.replay.active || game.paused || ui.overlay || ui.helpOpen) return false;
  if (game.state !== 'ready' && game.state !== 'playing') return false;
  // "Lustrzany Labirynt" mirrors the drawn scene; swap left/right for the
  // engine so the player's controls stay screen-relative (left = left).
  const mirror = !!(game.mutator && game.mutator.mods && game.mutator.mods.mirrorBoard);
  let engineDir = dir;
  if (mirror) {
    if (dir === 'left') engineDir = 'right';
    else if (dir === 'right') engineDir = 'left';
  }
  game.setDirection(engineDir);
  if (record) recordInput('dir', { dir: engineDir });
  pulseDpad(dir);
  return true;
}

function handleKeydown(e) {
  if (e.defaultPrevented) return;
  const key = e.key;
  const lower = typeof key === 'string' ? key.toLowerCase() : '';
  const code = e.code || '';

  // Key remapping captures the very next key press.
  if (ui.remapAction && ui.overlay === 'settings') {
    e.preventDefault();
    if (e.repeat) return;
    const nextCode = code || (key && key.length === 1 ? `Key${key.toUpperCase()}` : key === ' ' ? 'Space' : key);
    const actionId = ui.remapAction;
    const t = KEY_REMAP_TEXT[lang()] || KEY_REMAP_TEXT.pl;
    if (!nextCode) return;
    if (nextCode === 'Escape') {
      ui.remapAction = null;
      ui.remapMessage = '';
      renderKeyRemap();
      synth.sfxUI();
      announce(t.cancel);
      return;
    }
    const keys = save.settings.keys;
    const duplicate = KEY_ACTIONS.find((a) => a.id !== actionId && keys[a.id] === nextCode);
    if (duplicate) {
      ui.remapMessage = `${t.duplicate}: ${keyActionLabel(duplicate)}.`;
      renderKeyRemap();
      synth.ensure();
      synth.sfxContractFail();
      announce(ui.remapMessage);
      return;
    }
    keys[actionId] = nextCode;
    ui.remapAction = null;
    ui.remapMessage = '';
    persistSave();
    renderKeyRemap();
    buildAbilityChips();
    updateHUD(true);
    synth.ensure();
    synth.sfxUI();
    announce(`${t.saved} ${keyActionLabel(KEY_ACTIONS.find((a) => a.id === actionId) || { id: actionId, label: actionId })}: ${formatKeyCode(nextCode)}.`);
    return;
  }

  if (ui.helpOpen) {
    if (key === 'Escape' || lower === 'h' || key === '?') {
      e.preventDefault();
      closeHelp();
    }
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;

  const editable = isEditableTarget(e.target);
  if (editable && code !== 'Escape' && key !== 'Escape') return;

  // Replay mode: only global toggles and exit.
  if (ui.replay.active) {
    if (lower === 'm') {
      e.preventDefault();
      toggleSound();
    } else if (lower === 'f') {
      e.preventDefault();
      toggleFullscreen();
    } else if (key === 'Escape') {
      e.preventDefault();
      exitReplay(false);
    }
    return;
  }

  if (lower === 'm') {
    e.preventDefault();
    toggleSound();
    return;
  }
  if (lower === 'f') {
    e.preventDefault();
    toggleFullscreen();
    return;
  }
  if (lower === 'h' || key === '?') {
    if (!ui.overlay || ui.overlay === 'menu' || ui.overlay === 'pause') {
      e.preventDefault();
      if (!e.repeat) openHelp();
    }
    return;
  }

  const ov = ui.overlay;
  if (ov === 'confirm') {
    if (key === 'Escape') {
      e.preventDefault();
      closeConfirm(false);
    }
    return;
  }
  if (ov === 'settings') {
    if (key === 'Escape') {
      e.preventDefault();
      closeSettingsPanel();
    }
    return;
  }
  if (ov === 'achievements' || ov === 'stats') {
    if (key === 'Escape') {
      e.preventDefault();
      returnFromInfoPanel();
    }
    return;
  }
  if (ov === 'tutorial') {
    if (key === 'Escape') {
      e.preventDefault();
      closeTutorial(true);
    } else if (key === 'ArrowRight' || key === 'Enter') {
      if (key === 'Enter' && document.activeElement instanceof HTMLButtonElement) return;
      e.preventDefault();
      tutorialNext();
    } else if (key === 'ArrowLeft' && ui.tutorialIndex > 0) {
      e.preventDefault();
      ui.tutorialIndex--;
      renderTutorial();
    }
    return;
  }
  if (ov === 'shop') {
    if (key === 'Escape') {
      e.preventDefault();
      closeShop();
    }
    return;
  }
  if (ov === 'event') {
    const offer = game.eventOffer;
    if (/^[1-9]$/.test(key) && offer && Array.isArray(offer.choices)) {
      const choice = offer.choices[Number(key) - 1];
      if (choice) {
        e.preventDefault();
        resolveEventChoice(choice.id);
      }
    } else if (key === 'Escape' && offer && Array.isArray(offer.choices) && offer.choices.some((c) => c.id === 'leave')) {
      e.preventDefault();
      resolveEventChoice('leave');
    }
    return;
  }
  if (ov === 'cosmetics') {
    if (key === 'Escape') {
      e.preventDefault();
      closeCosmetics();
    }
    return;
  }
  if (ov === 'menu') {
    if (key === 'Escape' && editable && e.target && typeof e.target.blur === 'function') e.target.blur();
    return;
  }
  if (ov === 'gameover') return;
  if (ov === 'victory') {
    if (key === 'Escape') {
      e.preventDefault();
      if (!e.repeat) continueAfterVictory();
    }
    return;
  }

  // Upgrade draft: 1..9 picks a card. Focused card also responds to Enter.
  if (game.state === 'levelclear') {
    if (ov === 'upgrade') {
      if (/^[1-9]$/.test(key)) {
        const index = Number(key) - 1;
        if (index >= 0 && index < game.offers.length) {
          e.preventDefault();
          pickUpgrade(index);
        }
      } else if (key === 'Escape' && ui.recycleMode) {
        e.preventDefault();
        ui.recycleMode = false;
        synth.sfxUI();
        if (ui.draftInfo) buildUpgradeCards(ui.draftInfo);
      }
    }
    return;
  }

  if (ov === 'pause') {
    if (key === 'Escape' || lower === 'p') {
      e.preventDefault();
      if (!e.repeat) resumeGame();
    }
    return;
  }
  if (ov) return;
  if (game.state === 'menu' || game.state === 'gameover') return;

  const keys = (save.settings && save.settings.keys) || DEFAULT_KEYS;
  const dirByCode = {
    [keys.up]: 'up',
    [keys.down]: 'down',
    [keys.left]: 'left',
    [keys.right]: 'right',
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
    KeyW: 'up',
    KeyS: 'down',
    KeyA: 'left',
    KeyD: 'right',
  };
  const dir = dirByCode[code];
  if (dir) {
    if (!game.paused) {
      e.preventDefault();
      applyPlayerDirection(dir);
    }
    return;
  }

  if (code === keys.frenzy || code === 'Space' || key === ' ' || key === 'Spacebar') {
    if (!game.paused && (game.state === 'playing' || game.state === 'ready')) {
      e.preventDefault();
      if (!e.repeat) triggerFrenzy();
    }
    return;
  }

  if (code && code === keys.dash) {
    e.preventDefault();
    if (!e.repeat) useAbilityFromUI(0);
    return;
  }
  if (code && code === keys.bomb) {
    e.preventDefault();
    if (!e.repeat) useAbilityFromUI(1);
    return;
  }

  // Ergonomic secondary shortcuts during active gameplay (no overlay open).
  if (!game.paused && game.state === 'playing' && !ui.overlay && !ui.helpOpen) {
    if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'Digit1') {
      e.preventDefault();
      if (!e.repeat) useAbilityFromUI(0);
      return;
    }
    if (code === 'Digit2') {
      e.preventDefault();
      if (!e.repeat) useAbilityFromUI(1);
      return;
    }
  }

  if (key === 'Escape' || lower === 'p') {
    if (e.repeat) return;
    e.preventDefault();
    togglePause();
    return;
  }

  if (key === 'Enter' && !(document.activeElement instanceof HTMLButtonElement) && !isEditableTarget(document.activeElement)) {
    if (game.state === 'playing' || game.state === 'ready') {
      e.preventDefault();
      triggerFrenzy();
    }
  }
}

function pulseDpad(dir) {
  const btn = document.querySelector(`.dpad-btn[data-dir="${dir}"]`);
  if (!btn) return;
  btn.classList.add('is-pressed');
  window.setTimeout(() => btn.classList.remove('is-pressed'), 110);
}

function pollGamepad(now) {
  if (!navigator.getGamepads) return;
  let pads;
  try {
    pads = Array.from(navigator.getGamepads());
  } catch {
    return;
  }
  const pad = pickActivePad(pads);
  if (!pad) return;
  const snap = snapshotPad(pad);
  if (!snap) return;
  const actions = edgePadActions(snap, ui.padState, now);
  if (!actions || !actions.length) return;
  const modalOpen = !!ui.overlay || ui.helpOpen;
  for (const action of actions) {
    if (action.type === 'dir') {
      if (!modalOpen) applyPlayerDirection(action.dir);
    } else if (action.type === 'frenzy') {
      if (!modalOpen) triggerFrenzy();
    } else if (action.type === 'ability') {
      if (!modalOpen) useAbilityFromUI(action.ability);
    } else if (action.type === 'pause') {
      if (!ui.overlay && !ui.helpOpen) togglePause();
      else if (ui.overlay === 'pause') resumeGame();
      else if (ui.overlay === 'victory') continueAfterVictory();
      else if (ui.overlay === 'shop') closeShop();
      else if (ui.overlay === 'cosmetics') closeCosmetics();
      else if (ui.overlay === 'event' && game.eventOffer && Array.isArray(game.eventOffer.choices) && game.eventOffer.choices.some((c) => c.id === 'leave')) {
        resolveEventChoice('leave');
      }
    } else if (action.type === 'help') {
      if (!ui.overlay) openHelp();
    }
  }
}

function returnFromInfoPanel() {
  synth.ensure();
  synth.sfxUI();
  refreshMenu();
  setOverlay('menu');
  focusOverlayPrimary();
}

// ---------------------------------------------------------------------------
// Event binding
// ---------------------------------------------------------------------------
function bindEvents() {
  // First user gesture: unlock Web Audio and start the menu theme.
  const unlockAudio = () => {
    window.removeEventListener('pointerdown', unlockAudio, true);
    window.removeEventListener('keydown', unlockAudio, true);
    synth.ensure();
    if (!synth.muted && (game.state === 'menu' || game.state === 'gameover') && !synth.musicOn && save.settings.musicOn) {
      const track = game.state === 'menu' ? 'menu' : 'menu';
      synth.setTrack(track, true);
      synth.startMusic(track);
    }
  };
  window.addEventListener('pointerdown', unlockAudio, true);
  window.addEventListener('keydown', unlockAudio, true);

  // --- Top bar -------------------------------------------------------------
  E.btnSound.addEventListener('click', () => {
    toggleSound();
    E.btnSound.blur();
  });
  E.btnHelp.addEventListener('click', () => openHelp());
  E.btnPause.addEventListener('click', () => {
    togglePause();
    E.btnPause.blur();
  });
  E.btnFullscreen.addEventListener('click', () => {
    toggleFullscreen();
    E.btnFullscreen.blur();
  });
  document.addEventListener('fullscreenchange', applyFullscreenUI);

  // --- Menu ----------------------------------------------------------------
  E.btnStart.addEventListener('click', () => startRun({ fromMenu: true }));
  E.btnContinue.addEventListener('click', () => resumeSavedRun());
  E.btnCosmetics.addEventListener('click', () => openCosmetics());
  E.btnHow.addEventListener('click', () => openHelp());
  E.btnCloseHelp.addEventListener('click', () => closeHelp());
  E.btnTutorial.addEventListener('click', () => openTutorial('menu'));
  E.btnAchievements.addEventListener('click', () => openAchievements());
  E.btnStats.addEventListener('click', () => openStats());
  E.btnSettings.addEventListener('click', () => openSettingsPanel('menu'));
  E.btnReplay.addEventListener('click', () => startReplay());
  E.btnSeedRandom.addEventListener('click', () => {
    E.seedInput.value = randomSeedCode();
    setMenuMessage('');
    synth.ensure();
    synth.sfxUI();
    announce(lang() === 'en' ? 'Random seed drawn.' : 'Wylosowano seed.');
    E.btnSeedRandom.blur();
  });
  E.btnWeekly.addEventListener('click', () => {
    setMode('roguelite', { keepMessage: true });
    const wk = weeklySeed();
    E.seedInput.value = wk;
    const preset = typeof getWeeklyChallenge === 'function' ? getWeeklyChallenge(wk) : null;
    const presetText = preset && preset.capsule
      ? (lang() === 'en' ? ` • capsule: ${CHARACTERS[preset.capsule]?.name || preset.capsule}` : ` • kapsuła: ${CHARACTERS[preset.capsule]?.name || preset.capsule}`)
      : '';
    setMenuMessage(
      lang() === 'en'
        ? `Weekly challenge seed: ${wk}${presetText}`
        : `Seed wyzwania tygodnia: ${wk}${presetText}`,
    );
    refreshMenu();
    synth.ensure();
    synth.sfxUI();
    announce(lang() === 'en' ? `Weekly seed ${wk}.` : `Seed tygodnia: ${wk}.`);
  });
  E.seedInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      startRun({ fromMenu: true });
    }
  });
  // Ascension chips handle their own clicks/hover/focus in buildMenuUI.

  // --- Pause ---------------------------------------------------------------
  E.btnResume.addEventListener('click', () => resumeGame());
  E.btnHelpPause.addEventListener('click', () => openHelp());
  E.btnSettingsPause.addEventListener('click', () => openSettingsPanel('pause'));
  E.btnRestartPause.addEventListener('click', () => startRun());
  E.btnMenuPause.addEventListener('click', () => goToMenu());

  // --- Draft / shop / pact -------------------------------------------------
  E.btnPactAccept.addEventListener('click', () => acceptPact());
  E.btnPactDecline.addEventListener('click', () => declinePact());
  E.btnShop.addEventListener('click', () => openShop());
  E.btnFreeReroll.addEventListener('click', () => draftFreeReroll());
  E.btnRecycle.addEventListener('click', () => toggleRecycleMode());
  E.btnDoublePickLife.addEventListener('click', () => draftDoublePick(false));
  E.btnDoublePickTokens.addEventListener('click', () => draftDoublePick(true));
  E.shopClose.addEventListener('click', () => closeShop());
  E.shopLoan.addEventListener('click', () => takeShopLoan());
  E.shopItems.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const items = Array.from(E.shopItems.querySelectorAll('.shop-item:not(:disabled)'));
    if (!items.length) return;
    event.preventDefault();
    const idx = items.indexOf(document.activeElement);
    const next = event.key === 'ArrowDown' ? (idx + 1) % items.length : (idx - 1 + items.length) % items.length;
    focusElement(items[next]);
  });

  // --- Game over / victory -------------------------------------------------
  E.btnVictoryContinue.addEventListener('click', () => continueAfterVictory());
  E.btnVictoryEnd.addEventListener('click', () => finishRunFromVictory());
  E.btnPlayAgain.addEventListener('click', () => startRun());
  if (E.btnRetrySeed) {
    E.btnRetrySeed.addEventListener('click', () => {
      if (game && game.seed && game.mode === 'roguelite') {
        startRun({ setup: { ...ui.currentSetup, mode: 'roguelite', seed: game.seed, seedRandom: false } });
      } else {
        startRun();
      }
    });
  }
  E.btnShareCard.addEventListener('click', () => downloadShareCard());
  E.btnSaveReplay.addEventListener('click', () => downloadReplayFile());
  E.btnMenuGameover.addEventListener('click', () => goToMenu());

  // --- Settings ------------------------------------------------------------
  E.btnCloseSettings.addEventListener('click', () => closeSettingsPanel());
  E.btnCloseSettingsBottom.addEventListener('click', () => closeSettingsPanel());
  E.setMusicVol.addEventListener('input', () => {
    save.settings.musicVol = Math.max(0, Math.min(1, Number(E.setMusicVol.value) || 0));
    synth.setVolumes({ music: save.settings.musicVol, sfx: save.settings.sfxVol });
    setText(E.setMusicVolVal, `${Math.round(save.settings.musicVol * 100)}%`);
    persistSave();
  });
  E.setMusicVol.addEventListener('change', () => {
    synth.ensure();
    synth.sfxUI();
  });
  E.setSfxVol.addEventListener('input', () => {
    save.settings.sfxVol = Math.max(0, Math.min(1, Number(E.setSfxVol.value) || 0));
    synth.setVolumes({ music: save.settings.musicVol, sfx: save.settings.sfxVol });
    setText(E.setSfxVolVal, `${Math.round(save.settings.sfxVol * 100)}%`);
    persistSave();
  });
  E.setSfxVol.addEventListener('change', () => {
    synth.ensure();
    synth.sfxUI();
  });
  E.setMusicOn.addEventListener('change', () => {
    save.settings.musicOn = !!E.setMusicOn.checked;
    applySettings();
    persistSave();
    synth.ensure();
    if (save.settings.musicOn) {
      if (!synth.musicOn) synth.startMusic(game.state === 'menu' || game.state === 'gameover' ? 'menu' : musicTrackForGame());
    } else {
      synth.stopMusic();
    }
    synth.sfxUI();
  });
  E.setReduceFx.addEventListener('change', () => {
    applySettingChange({ reduceFx: !!E.setReduceFx.checked });
    synth.ensure();
    synth.sfxUI();
  });
  E.setHighContrast.addEventListener('change', () => {
    applySettingChange({ highContrast: !!E.setHighContrast.checked }, { sfx: true });
  });
  E.setBigHud.addEventListener('change', () => {
    applySettingChange({ bigHud: !!E.setBigHud.checked }, { sfx: true });
  });
  if (E.setColorblind) {
    E.setColorblind.addEventListener('change', () => {
      applySettingChange({ colorblind: E.setColorblind.value }, { sfx: true });
    });
  }
  if (E.setUiScale) {
    E.setUiScale.addEventListener('change', () => {
      applySettingChange({ uiScale: Number(E.setUiScale.value) || 100 }, { sfx: true });
    });
  }
  E.setVibration.addEventListener('change', () => {
    applySettingChange({ vibration: !!E.setVibration.checked }, { sfx: true });
    if (save.settings.vibration) vibrate(25, true);
  });
  E.setTouchSwap.addEventListener('change', () => {
    applySettingChange({ touchSwap: !!E.setTouchSwap.checked }, { sfx: true });
  });
  E.setLang.addEventListener('change', () => {
    save.settings.lang = normalizeLang(E.setLang.value);
    persistSave();
    applySettings();
    refreshMenu();
    if (ui.overlay === 'settings') setText(E.settingsTitle, tr('settings.title', 'USTAWIENIA'));
    synth.ensure();
    synth.sfxUI();
    announce(save.settings.lang === 'en' ? 'Language set to English.' : 'Język ustawiony na polski.');
  });
  E.btnExportSave.addEventListener('click', () => exportSaveFile());
  E.btnImportSave.addEventListener('click', () => E.importFile.click());
  E.importFile.addEventListener('change', () => {
    const file = E.importFile.files && E.importFile.files[0];
    if (file) importSaveFromFile(file);
  });
  E.btnResetSave.addEventListener('click', () => {
    askConfirm({
      title: lang() === 'en' ? 'RESET SAVE?' : 'ZRESETOWAĆ ZAPIS?',
      text: lang() === 'en'
        ? 'This removes records, achievements, capsules, settings and run history. This cannot be undone.'
        : 'Usunie rekordy, osiągnięcia, kapsuły, ustawienia i historię biegów. Tej operacji nie można cofnąć.',
      yesLabel: lang() === 'en' ? 'RESET' : 'RESETUJ',
      onYes: resetSaveWithConfirm,
      returnOverlay: 'settings',
    });
  });

  // --- Cosmetics wardrobe / events ------------------------------------------
  E.btnCloseCosmetics.addEventListener('click', () => closeCosmetics());
  E.cosmeticsGrid.addEventListener('click', (event) => {
    const btn = event.target instanceof Element ? event.target.closest('button[data-cosmetic-id]') : null;
    if (!btn || btn.disabled) return;
    const id = btn.dataset.cosmeticId;
    if (btn.dataset.cosmeticAction === 'buy') buyCosmeticFromUI(id);
    else if (btn.dataset.cosmeticAction === 'equip') equipCosmeticFromUI(id);
  });

  // --- Info panels / tutorial / confirm / replay ---------------------------
  E.btnCloseAchievements.addEventListener('click', () => returnFromInfoPanel());
  E.btnCloseStats.addEventListener('click', () => returnFromInfoPanel());
  E.btnTutorialNext.addEventListener('click', () => tutorialNext());
  E.btnTutorialSkip.addEventListener('click', () => closeTutorial(true));
  E.btnConfirmYes.addEventListener('click', () => closeConfirm(true));
  E.btnConfirmCancel.addEventListener('click', () => closeConfirm(false));
  E.btnReplaySpeed.addEventListener('click', () => toggleReplaySpeed());
  E.btnReplayExit.addEventListener('click', () => exitReplay(false));

  // --- Frenzy buttons ------------------------------------------------------
  E.frenzyButton.addEventListener('click', () => {
    triggerFrenzy();
    E.frenzyButton.blur();
  });
  E.btnTouchFrenzy.addEventListener('click', () => {
    triggerFrenzy();
    E.btnTouchFrenzy.blur();
  });
  E.btnTouchPause.addEventListener('click', () => {
    togglePause();
    E.btnTouchPause.blur();
  });

  // --- D-pad ---------------------------------------------------------------
  document.querySelectorAll('.dpad-btn').forEach((btn) => {
    const dir = btn.dataset.dir;
    const canSteer = () => !game.paused && !ui.helpOpen && !ui.replay.active && !ui.overlay && (game.state === 'ready' || game.state === 'playing');
    const press = (event) => {
      event.preventDefault();
      btn.classList.add('is-pressed');
      if (event.pointerId !== undefined) {
        try {
          btn.setPointerCapture(event.pointerId);
        } catch {
          // Pointer capture is best-effort.
        }
      }
      if (canSteer()) applyPlayerDirection(dir);
    };
    const release = () => btn.classList.remove('is-pressed');
    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
    btn.addEventListener('click', (event) => {
      // Keyboard activation (Enter/Space) fires a click with detail === 0.
      if (event.detail === 0 && canSteer()) applyPlayerDirection(dir);
    });
    btn.addEventListener('contextmenu', (event) => event.preventDefault());
  });

  // --- Swipe / drag directly on the board ----------------------------------
  let swipe = null;
  const canSwipe = () => !game.paused && !ui.helpOpen && !ui.replay.active && !ui.overlay && (game.state === 'ready' || game.state === 'playing');
  E.canvas.addEventListener('pointerdown', (event) => {
    if (!canSwipe()) return;
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY, t: performance.now() };
    try {
      E.canvas.setPointerCapture(event.pointerId);
    } catch {
      // ignore
    }
  });
  E.canvas.addEventListener('pointerup', (event) => {
    if (!swipe || swipe.id !== event.pointerId) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    const elapsed = performance.now() - swipe.t;
    swipe = null;
    if (elapsed > 900) return;
    const adx = Math.abs(dx);
    const ady = Math.abs(dy);
    if (Math.max(adx, ady) < 18) return;
    const dir = adx >= ady ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    if (canSwipe()) applyPlayerDirection(dir);
  });
  E.canvas.addEventListener('pointercancel', () => {
    swipe = null;
  });
  E.canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  // --- Keyboard / visibility ----------------------------------------------
  window.addEventListener('keydown', handleKeydown);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (!ui.replay.active && !game.paused && canPauseNow() && !ui.helpOpen) pauseInternal();
      if (isRunLive() && !ui.replay.active) {
        commitRecords();
        saveActiveRun();
      }
    } else {
      lastFrame = performance.now();
    }
  });
  window.addEventListener('pagehide', () => {
    if (isRunLive() && !ui.replay.active) {
      commitRecords();
      saveActiveRun();
    }
  });

  // --- DPR changes ---------------------------------------------------------
  window.addEventListener('resize', () => {
    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, renderer.dprCap));
    if (Math.abs(dpr - renderer.dpr) > 0.01) renderer.resize();
  });
}

// ---------------------------------------------------------------------------
// Adaptive quality: if a slow GPU can't hold a fluid frame rate for a couple
// of seconds, step the canvas backing resolution down (2 → 1.5 → 1). The
// poster UI stays vector-sharp; only the game canvas re-renders at a lower DPR.
// ---------------------------------------------------------------------------
const perf = { acc: 0, frames: 0, cooldown: 800 };
function monitorPerformance(rawMs) {
  if (document.hidden) return;
  if (perf.cooldown > 0) {
    perf.cooldown -= rawMs;
    return;
  }
  if (!Number.isFinite(rawMs) || rawMs <= 0 || rawMs > 200) return;
  perf.acc += rawMs;
  perf.frames++;
  if (perf.frames < 45) return;
  const avg = perf.acc / perf.frames;
  perf.acc = 0;
  perf.frames = 0;
  if (avg > 17 && renderer.dprCap > 1) {
    renderer.setDprCap(renderer.dprCap > 1.25 ? 1.0 : 1);
    perf.cooldown = 1500;
  }
}

// ---------------------------------------------------------------------------
// Main loop + boot
// ---------------------------------------------------------------------------
function stepReplay(dt) {
  const r = ui.replay;
  if (!r.active || !r.rec) return;
  if (r.finished) {
    fx.update(dt);
    return;
  }
  const speed = r.speed || 1;
  let remaining = dt * speed;
  let guard = 0;
  while (remaining > 1e-6 && guard++ < 40) {
    const step = Math.min(remaining, 0.05);
    remaining -= step;
    r.time = (game.runStats && game.runStats.time) || r.time;
    applyDueReplayInputs();
    if (game.paused) break;
    game.update(step);
    const events = game.drainEvents();
    if (events.length) processEvents(events);
    if (ui.replay.finished || !ui.replay.active) break;
  }
  fx.update(dt);
  if (ui.replay.finished && !r.endShown) {
    r.endShown = true;
    setText(E.replayInfo, `${replaySummary(r.rec)} • ${lang() === 'en' ? 'FINISHED' : 'KONIEC'} • ${formatNumber(r.rec.score)} PKT`);
  }
}

function frame(now) {
  const rawMs = now - lastFrame;
  lastFrame = now;
  const dt = Math.max(0, Math.min(0.1, Number.isFinite(rawMs) ? rawMs / 1000 : 0));
  monitorPerformance(rawMs);

  if (ui.waveTipTimer > 0) {
    ui.waveTipTimer = Math.max(0, ui.waveTipTimer - dt);
    if (ui.waveTipTimer <= 0 && E.uiWaveTip) E.uiWaveTip.hidden = true;
  }

  if (ui.replay.active) {
    stepReplay(dt);
  } else {
    pollGamepad(now);
    if (!game.paused) {
      if (ui.hitstopTimer > 0) {
        ui.hitstopTimer = Math.max(0, ui.hitstopTimer - dt);
        fx.update(dt * 0.45);
      } else {
        let remaining = dt;
        let guard = 0;
        while (remaining > 1e-6 && guard++ < 8) {
          const step = Math.min(remaining, 0.05);
          game.update(step);
          remaining -= step;
          if (game.state === 'levelclear' || game.state === 'gameover') break;
        }
        fx.update(dt);
      }
    } else {
      fx.update(dt);
    }
    const events = game.drainEvents();
    if (events.length) processEvents(events);

    // Present the inter-wave event first, then the augment draft a beat after the fanfare.
    if (game.state === 'levelclear' && ui.draftInfo && !ui.picking && ui.overlay !== 'upgrade' && ui.overlay !== 'victory' && ui.overlay !== 'shop' && ui.overlay !== 'event' && !ui.helpOpen) {
      if (!ui.pendingUpgradeAt || now >= ui.pendingUpgradeAt) {
        ui.pendingUpgradeAt = 0;
        if (ui.draftInfo.event && game.eventOffer) showEventOverlay();
        else showUpgradeOverlay();
      }
    }
  }

  const coveredByOverlay = !!(ui.overlay || ui.helpOpen);
  if (!coveredByOverlay || now - (ui._lastIdleRenderAt || 0) >= 100) {
    ui._lastIdleRenderAt = now;
    renderer.render(game, fx, game.paused || ui.replay.active ? (ui.replay.active && !ui.replay.finished ? dt * (ui.replay.speed || 1) : 0) : dt);
  }
  const hudKey = `${game.state}|${game.paused ? 1 : 0}|${game.score}|${game.lives}|${game.pelletsRemaining}|${game.frenzyTimer > 0 ? 1 : 0}|${game.powerTimer > 0 ? 1 : 0}|${game.frenzyMeter >= 100 ? 1 : 0}|${game.ghostCombo}`;
  if (hudKey !== ui._lastHudKey || now - (ui._lastHudAt || 0) >= 100) {
    ui._lastHudKey = hudKey;
    ui._lastHudAt = now;
    updateHUD();
  }
  window.requestAnimationFrame(frame);
}

function init() {
  buildMenuUI();
  buildAbilityChips();
  applySettings();
  applyFullscreenUI();
  if (!document.documentElement.requestFullscreen) E.btnFullscreen.hidden = true;
  applyBiome(game.getBiome(), true);
  bindEvents();
  refreshMenu();
  setOverlay('menu');
  updateHUD(true);
  if (document.fonts && document.fonts.load) {
    document.fonts.load('400 28px Bungee').catch(() => {});
    document.fonts.load('700 14px "Saira Condensed"').catch(() => {});
    document.fonts.load('700 11px "Space Mono"').catch(() => {});
  }
  // PWA extras are strictly additive: manifest links and the service worker
  // are only installed when served over http(s); file:// stays self-contained.
  installPwaHead({ doc: document, loc: window.location });
  if (canRegisterServiceWorker(window.location, navigator)) {
    registerServiceWorker({ loc: window.location, nav: navigator, url: './sw.js', onError: () => {} });
  }
  window.requestAnimationFrame((t) => {
    lastFrame = t;
    window.requestAnimationFrame(frame);
  });
}

init();

// Optional inspection hook for manual QA / automated browser checks:
// open http://localhost:4173/?debug=1 and use window.__NEON_CHOMP__.
if (new URLSearchParams(window.location.search).has('debug')) {
  window.__NEON_CHOMP__ = {
    get game() {
      return game;
    },
    renderer,
    fx,
    synth,
    save,
    ui,
    toS: (x, y) => renderer.w2s(x, y),
    processEvents,
    showUpgradeOverlay,
    buildUpgradeCards,
    refreshDraftUI,
    pickUpgrade,
    openShop,
    closeShop,
    buyShopItem,
    takeShopLoan,
    acceptPact,
    declinePact,
    draftFreeReroll,
    draftDoublePick,
    toggleRecycleMode,
    startRun,
    goToMenu,
    setMode,
    startReplay,
    exitReplay,
    toggleReplaySpeed,
    openSettingsPanel,
    closeSettingsPanel,
    openAchievements,
    openStats,
    openTutorial,
    renderAchievements,
    renderStats,
    renderShop,
    renderTutorial,
    applySettings,
    applyLanguage,
    refreshMenu,
    updateHUD,
    downloadShareCard,
    downloadReplayFile,
    fillPauseStats,
    commitRecords,
    saveActiveRun,
    resumeSavedRun,
    renderEventOverlay,
    showEventOverlay,
    resolveEventChoice,
    openCosmetics,
    closeCosmetics,
    renderCosmetics,
    buyCosmeticFromUI,
    equipCosmeticFromUI,
    applyCosmetics,
    computeRunSparks,
    continueAfterVictory,
    finishRunFromVictory,
    fillVictory,
    selectAscension,
  };
}
