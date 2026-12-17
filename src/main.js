// NEON CHOMP — presentation layer: wires the deterministic engine to the
// canvas renderer, synthesiser, HUD, overlays, input and persistent records.
import { Game } from './engine.js';
import { Renderer } from './renderer.js';
import { FX } from './fx.js';
import { Synth } from './audio.js';
import {
  UPGRADES,
  RARITIES,
  activeSynergies,
  synergyHints,
  SYNERGIES,
} from './upgrades.js';
import { FRUIT_TIERS, getBiome, getCycle } from './biomes.js';
import { getMutator } from './mutators.js';
import { getMazeRings } from './maze.js';
import { FRUIT_DURATION } from './constants.js';

const $ = (id) => document.getElementById(id);

const E = {
  app: $('app'),
  canvas: $('gameCanvas'),
  menuOverlay: $('menuOverlay'),
  pauseOverlay: $('pauseOverlay'),
  upgradeOverlay: $('upgradeOverlay'),
  gameoverOverlay: $('gameoverOverlay'),
  helpOverlay: $('helpOverlay'),
  srAnnouncer: $('srAnnouncer'),

  uiScore: $('uiScore'),
  uiBest: $('uiBest'),
  uiLives: $('uiLives'),
  uiMenuBest: $('uiMenuBest'),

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
  uiFrenzyCharges: $('uiFrenzyCharges'),

  uiComboPips: $('uiComboPips'),
  uiCombo: $('uiCombo'),
  uiPowerLabel: $('uiPowerLabel'),
  uiPowerTime: $('uiPowerTime'),
  uiPowerBar: $('uiPowerBar'),
  uiPowerFill: $('uiPowerFill'),
  uiComboHint: $('uiComboHint'),
  uiEffects: $('uiEffects'),

  mWave: $('mWave'),
  mFrenzy: $('mFrenzy'),
  mCombo: $('mCombo'),
  btnTouchFrenzy: $('btnTouchFrenzy'),
  touchFrenzyPct: $('touchFrenzyPct'),
  btnTouchPause: $('btnTouchPause'),

  btnStart: $('btnStart'),
  btnHow: $('btnHow'),
  btnResume: $('btnResume'),
  btnHelpPause: $('btnHelpPause'),
  btnRestartPause: $('btnRestartPause'),
  btnMenuPause: $('btnMenuPause'),
  btnPlayAgain: $('btnPlayAgain'),
  btnMenuGameover: $('btnMenuGameover'),
  btnCloseHelp: $('btnCloseHelp'),

  pauseWave: $('pauseWave'),
  pauseScore: $('pauseScore'),
  pauseFrenzy: $('pauseFrenzy'),

  upgradeKicker: $('upgradeKicker'),
  upgradeTitle: $('upgradeTitle'),
  upgradeSub: $('upgradeSub'),
  upgradeBonus: $('upgradeBonus'),
  upgradeCards: $('upgradeCards'),

  gameoverKicker: $('gameoverKicker'),
  gameoverBadge: $('gameoverBadge'),
  gameoverScore: $('gameoverScore'),
  gameoverRecord: $('gameoverRecord'),
  gameoverGrid: $('gameoverGrid'),
  gameoverAugments: $('gameoverAugments'),

  uiCycle: $('uiCycle'),
  uiWave: $('uiWave'),
  uiBiome: $('uiBiome'),
  uiBiomeTag: $('uiBiomeTag'),
  uiDots: $('uiDots'),
  uiWaveFill: $('uiWaveFill'),

  uiFruitCard: $('uiFruitCard'),
  uiFruitStatus: $('uiFruitStatus'),
  uiFruitName: $('uiFruitName'),
  uiFruitValue: $('uiFruitValue'),
  uiFruitFill: $('uiFruitFill'),
  uiFruitHint: $('uiFruitHint'),

  uiAugCount: $('uiAugCount'),
  uiAugments: $('uiAugments'),
  uiSynCount: $('uiSynCount'),
  uiSynergies: $('uiSynergies'),

  uiMazeInfo: $('uiMazeInfo'),
  uiMutator: $('uiMutator'),
  uiMutatorName: $('uiMutatorName'),
  uiMutatorDesc: $('uiMutatorDesc'),
  uiFruitEffect: $('uiFruitEffect'),
  uiBossHud: $('uiBossHud'),
  uiBossPips: $('uiBossPips'),
};

// ---------------------------------------------------------------------------
// Persistent records
// ---------------------------------------------------------------------------
const SAVE_KEY = 'neon-chomp-save-v1';

function loadSave() {
  const base = { bestScore: 0, bestWave: 1, runs: 0, muted: false };
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      const bestScore = Number(raw.bestScore);
      const bestWave = Number(raw.bestWave);
      const runs = Number(raw.runs);
      base.bestScore = Number.isFinite(bestScore) ? Math.max(0, Math.floor(bestScore)) : 0;
      base.bestWave = Number.isFinite(bestWave) ? Math.max(1, Math.floor(bestWave)) : 1;
      base.runs = Number.isFinite(runs) ? Math.max(0, Math.floor(runs)) : 0;
      base.muted = !!raw.muted;
    }
  } catch {
    // Storage can be blocked (private mode, file://) — defaults are fine.
  }
  return base;
}

const save = loadSave();

function persistSave() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Ignore quota / disabled storage.
  }
}

function commitRecords() {
  let changed = false;
  if (game.score > save.bestScore) {
    save.bestScore = game.score;
    changed = true;
  }
  if (['ready', 'playing', 'dying', 'levelclear'].includes(game.state) && game.level > save.bestWave) {
    save.bestWave = game.level;
    changed = true;
  }
  if (changed) persistSave();
}

// ---------------------------------------------------------------------------
// Core objects + UI state
// ---------------------------------------------------------------------------
const game = new Game();
const renderer = new Renderer(E.canvas);
const fx = new FX();
const synth = new Synth();
synth.setMuted(save.muted);

const reduceMotion = !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
};

function toS(x, y) {
  return renderer.w2s(x, y);
}

const OVERLAY_KEYS = ['menu', 'pause', 'upgrade', 'gameover'];
const overlayEls = {
  menu: E.menuOverlay,
  pause: E.pauseOverlay,
  upgrade: E.upgradeOverlay,
  gameover: E.gameoverOverlay,
};
const overlayPrimary = {
  menu: E.btnStart,
  pause: E.btnResume,
  upgrade: null,
  gameover: E.btnPlayAgain,
};

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------
const clamp01 = (v) => Math.max(0, Math.min(1, v));

function formatNumber(value) {
  const n = Math.round(Number(value) || 0);
  try {
    return n.toLocaleString('pl-PL');
  } catch {
    return String(n);
  }
}

function formatMult(value) {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function setText(node, value) {
  if (node && node.textContent !== value) node.textContent = value;
}

function setWidth(node, pct) {
  if (!node) return;
  const value = `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`;
  if (node.style.width !== value) node.style.width = value;
}

function setVar(node, name, value) {
  if (!node) return;
  if (node.style.getPropertyValue(name) !== value) node.style.setProperty(name, value);
}

function hexToRgb(hex) {
  let h = String(hex || '#ffffff').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const num = parseInt(h, 16);
  if (Number.isNaN(num)) return '255,255,255';
  return `${(num >> 16) & 255},${(num >> 8) & 255},${num & 255}`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/'/g, '&#39;');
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
  return ['ready', 'playing', 'dying'].includes(game.state);
}

function isRunLive() {
  return ['ready', 'playing', 'dying', 'levelclear'].includes(game.state);
}

// ---------------------------------------------------------------------------
// Biome theming, sound, fullscreen
// ---------------------------------------------------------------------------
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
  E.soundIconUse.setAttribute('href', save.muted ? '#i-mute' : '#i-sound');
  E.btnSound.setAttribute('aria-label', save.muted ? 'Włącz dźwięk' : 'Wycisz dźwięk');
  E.btnSound.setAttribute('aria-pressed', String(save.muted));
  E.btnSound.title = save.muted ? 'Dźwięk wyłączony (M)' : 'Dźwięk włączony (M)';
  E.btnSound.classList.toggle('is-muted', save.muted);
}

function toggleSound() {
  synth.ensure();
  save.muted = synth.toggleMuted();
  applySoundUI();
  persistSave();
  if (!save.muted) synth.sfxUI();
  announce(save.muted ? 'Dźwięk wyciszony.' : 'Dźwięk włączony.');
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
// Overlays, pause and help
// ---------------------------------------------------------------------------
function setOverlay(name) {
  const next = name || null;
  ui.overlay = next;
  for (const key of OVERLAY_KEYS) {
    const node = overlayEls[key];
    const on = key === next;
    node.hidden = !on;
    node.setAttribute('aria-modal', on ? 'true' : 'false');
  }
  if (!next) {
    blurActive();
    return;
  }
  if (ui.helpOpen) return;
  let target = overlayPrimary[next];
  if (next === 'upgrade') target = E.upgradeCards.querySelector('.upgrade-card');
  if (!target) return;
  window.setTimeout(() => {
    if (!ui.helpOpen && ui.overlay === next) focusElement(target);
  }, 45);
}

function focusOverlayPrimary() {
  const next = ui.overlay;
  if (!next) return;
  const target = next === 'upgrade' ? E.upgradeCards.querySelector('.upgrade-card') : overlayPrimary[next];
  focusElement(target);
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
  if (ui.helpOpen) return;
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
  if (!canPauseNow()) return;
  if (game.paused) resumeGame();
  else attemptPause();
}

function openHelp() {
  if (ui.helpOpen) return;
  ui.helpReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const shouldPause = canPauseNow() && !game.paused;
  let pausedByUs = false;
  if (shouldPause) {
    ui.helpOpen = true; // keeps pause-overlay focus scheduling from stealing focus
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
    resumeGame();
    return;
  }
  if (previous && document.contains(previous) && !previous.closest('[hidden]')) {
    focusElement(previous);
  } else {
    focusOverlayPrimary();
  }
}

// ---------------------------------------------------------------------------
// Run lifecycle actions
// ---------------------------------------------------------------------------
function startRun() {
  if (ui.helpOpen) closeHelp();
  synth.ensure();
  if (isRunLive() && game.score > save.bestScore) {
    save.bestScore = game.score;
    if (game.level > save.bestWave) save.bestWave = game.level;
    persistSave();
  }
  ui.recordAtRunStart = save.bestScore;
  ui.picking = false;
  ui.pendingUpgradeAt = 0;
  ui.draftInfo = null;
  ui.fruitOutcome = null;
  ui.recordDirty = true;
  save.runs += 1;
  persistSave();
  fx.clear();
  game.startRun();
  processEvents(game.drainEvents());
  blurActive();
}

function goToMenu() {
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
  synth.setFrenzy(false);
  synth.setPaused(false);
  synth.setTrack('menu', true);
  E.app.classList.remove('frenzy-active');
  applyBiome(game.getBiome());
  setOverlay('menu');
  updateHUD(true);
  if (!synth.muted) {
    synth.ensure();
    if (!synth.musicOn) synth.startMusic('menu');
  }
  announce('Menu główne.');
}

function triggerFrenzy() {
  if (game.state !== 'playing' || game.paused || ui.overlay) return false;
  synth.ensure();
  const fired = game.activateFrenzy();
  if (fired) {
    processEvents(game.drainEvents());
    updateHUD();
    blurActive();
  }
  return fired;
}

function pickUpgrade(index) {
  if (ui.picking || game.state !== 'levelclear' || !game.offers[index]) return;
  ui.picking = true;
  ui.pendingUpgradeAt = 0;
  synth.ensure();
  const chosen = game.chooseUpgrade(index);
  if (!chosen) {
    ui.picking = false;
    return;
  }
  processEvents(game.drainEvents());
  blurActive();
}

// ---------------------------------------------------------------------------
// Overlay content builders
// ---------------------------------------------------------------------------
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
  const isOverdrive = upgrade.rarity === 'overdrive';
  const stackText = isOverdrive
    ? owned > 0
      ? `PRZECIĄŻENIE • POSIADASZ ×${owned} • ∞`
      : 'PRZECIĄŻENIE • ∞'
    : owned > 0
      ? `POSIADASZ ×${owned} / ${upgrade.maxStacks}`
      : `NOWY • MAKS. ${upgrade.maxStacks}`;
  const hints = synergyHints(id, game.upgradeCounts);
  const comboCards = hints.filter((hint) => hint.activeIfPicked).length;
  const synergyHtml = hints.length
    ? `<span class="card-synergies">${hints.slice(0, 3).map(renderSynergyHint).join('')}</span>`
    : '';
  const aria = `${upgrade.name}, ${rarity.label}: ${upgrade.desc}${hints.length ? ' Synergie: ' + hints.map((h) => `${h.name}${h.activeIfPicked ? ' (aktywuje się)' : ''}`).join(', ') + '.' : ''} Wybierz klawiszem ${index + 1}.`;
  const classes = [
    'upgrade-card',
    `rarity-${upgrade.rarity}`,
    hints.length ? 'has-synergy' : '',
    comboCards > 0 ? 'is-combo' : '',
    hints.some((h) => h.progress) ? 'is-progress' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return `
    <button type="button" class="${classes}" data-upgrade-index="${index}" data-upgrade-id="${escapeAttr(id)}"
      style="--card-color:${upgrade.color};--rarity-color:${rarity.color};--card-delay:${index}" aria-label="${escapeAttr(aria)}">
      <span class="upgrade-top">
        <span class="upgrade-icon"><svg class="icon" aria-hidden="true"><use href="#${upgrade.icon}"></use></svg></span>
        <span class="upgrade-rarity">${escapeHtml(rarity.label)}</span>
      </span>
      <span class="upgrade-name">${escapeHtml(upgrade.name)}</span>
      <span class="upgrade-desc">${escapeHtml(upgrade.desc)}</span>
      ${synergyHtml}
      <span class="upgrade-flavor">„${escapeHtml(upgrade.flavor || (isOverdrive ? 'Moc nie zna granic.' : ''))}”</span>
      <span class="upgrade-foot"><span class="stack">${escapeHtml(stackText)}</span><kbd>${index + 1}</kbd></span>
    </button>`;
}

function buildUpgradeCards(info) {
  if (!info) return;
  const nextLevel = info.level + 1;
  const nextBiome = getBiome(nextLevel);
  const nextMutator = getMutator(nextLevel);
  const grows = getMazeRings(nextLevel) > getMazeRings(info.level);
  const boss = nextLevel % 4 === 0;
  const active = activeSynergies(game.upgradeCounts).length;
  setText(E.upgradeKicker, `FALA ${info.level} UKOŃCZONA`);
  setText(E.upgradeTitle, 'WYBIERZ AUGMENT');
  const tags = [`Fala ${nextLevel}: ${nextBiome.name}`];
  if (nextMutator) tags.push(`zakłócenie „${nextMutator.name}”`);
  if (grows) tags.push('labirynt rośnie!');
  if (boss) tags.push('BOSS Overlord');
  tags.push(active > 0 ? `aktywne synergie: ${active}` : '108 augmentów, 34 synergie');
  setText(E.upgradeSub, tags.join(' • '));
  setText(
    E.upgradeBonus,
    `+${formatNumber(info.bonus)} PKT${info.cycleBonus > 0 ? ` • CYKL +${formatNumber(info.cycleBonus)}` : ''} • WYNIK ${formatNumber(info.score)}`,
  );
  E.upgradeCards.innerHTML = info.offers.map((id, i) => renderUpgradeCard(id, i)).join('');
  E.upgradeCards.querySelectorAll('.upgrade-card').forEach((card) => {
    card.addEventListener('click', () => {
      pickUpgrade(Number(card.dataset.upgradeIndex));
    });
  });
}

function showUpgradeOverlay() {
  if (!ui.draftInfo || game.state !== 'levelclear') return;
  buildUpgradeCards(ui.draftInfo);
  setOverlay('upgrade');
}

function fillGameover(e, isNewRecord) {
  const stats = e.stats || {};
  const biome = game.getBiome();
  setText(E.gameoverKicker, `${biome.name} • FALA ${e.level}`);
  E.gameoverBadge.hidden = !isNewRecord;
  setText(E.gameoverScore, formatNumber(e.score));
  setText(E.gameoverRecord, `REKORD: ${formatNumber(save.bestScore)} • BIEGÓW: ${save.runs}`);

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
    ['KRYTY', formatNumber(stats.crits || 0), ''],
  ];
  E.gameoverGrid.innerHTML = cells
    .map(([label, value, cls]) => `<div class="result-cell ${cls}"><span>${label}</span><strong>${value}</strong></div>`)
    .join('');

  const owned = Object.entries(game.upgradeCounts).filter(([, count]) => count > 0);
  const activeSyn = activeSynergies(game.upgradeCounts);
  const synergyHtml = activeSyn
    .map(
      (s) => `<span class="recap-chip recap-synergy" style="--aug-color:#ffd45c" title="${escapeAttr(s.desc)}"><svg class="icon" aria-hidden="true"><use href="#i-spark"></use></svg>${escapeHtml(s.name)}${s.trio ? ' <b>TRIO</b>' : ''}</span>`,
    )
    .join('');
  if (!owned.length) {
    E.gameoverAugments.innerHTML = '<span class="empty-note">Bez augmentów — następnym razem zbuduj swoją kombinację.</span>';
  } else {
    E.gameoverAugments.innerHTML =
      synergyHtml +
      owned
        .map(([id, count]) => {
          const u = UPGRADES[id];
          if (!u) return '';
          return `<span class="recap-chip" style="--aug-color:${u.color}" title="${escapeAttr(u.desc)}"><svg class="icon" aria-hidden="true"><use href="#${u.icon}"></use></svg>${escapeHtml(u.name)}${count > 1 ? ` <b>×${count}</b>` : ''}</span>`;
        })
        .join('');
  }
}

function fillPauseStats() {
  setText(E.pauseWave, String(game.level));
  setText(E.pauseScore, formatNumber(game.score));
  setText(E.pauseFrenzy, game.frenzyTimer > 0 ? `${game.frenzyTimer.toFixed(1)} s` : `${Math.floor(game.frenzyMeter)}%`);
}

function setFrenzyVisual(active) {
  E.app.classList.toggle('frenzy-active', !!active);
}

// ---------------------------------------------------------------------------
function musicTrackForGame() {
  if (game.mode === 'bossrush') return 'boss';
  const lvl = game.level || 1;
  return lvl % 4 === 0 ? 'boss' : game.getBiome().id;
}

// Engine events → FX / audio / UI
// ---------------------------------------------------------------------------
function processEvents(events) {
  for (const e of events) {
    const biome = game.getBiome();
    switch (e.type) {
      case 'runStart': {
        fx.clear();
        synth.ensure();
        synth.setFrenzy(false);
        synth.setPaused(false);
        synth.setTrack(musicTrackForGame(), true);
        if (!synth.musicOn) synth.startMusic(musicTrackForGame());
        setFrenzyVisual(false);
        ui.picking = false;
        ui.pendingUpgradeAt = 0;
        ui.draftInfo = null;
        ui.fruitOutcome = null;
        setOverlay(null);
        announce('Nowa gra. Fala pierwsza.');
        break;
      }

      case 'levelStart': {
        ui.fruitOutcome = null;
        applyBiome(game.getBiome());
        synth.setTrack(musicTrackForGame(), true);
        const nextBiome = game.getBiome();
        const bits = [`Fala ${e.level}: ${nextBiome.name}`, `cykl ${game.cycle || getCycle(e.level)}`];
        if (e.mutator && game.mutator) bits.push(`zakłócenie: ${game.mutator.name}`);
        if (e.boss) bits.push('boss Overlord');
        if (e.rings > 0) bits.push(`labirynt ${e.cols} na ${e.rowCount}`);
        announce(`${bits.join('. ')}.`);
        break;
      }

      case 'mazeGrow': {
        const center = toS(e.cols / 2 - 0.5, e.rowCount / 2 - 0.5);
        fx.ring(center.x, center.y, { color: '#3ff2ff', radius: 340, life: 0.9, width: 4 });
        fx.ring(center.x, center.y, { color: '#ffd45c', radius: 230, life: 0.8, width: 3, delay: 0.1 });
        fx.setFlash('#8ff4ff', reduceMotion ? 0.06 : 0.16, 3);
        synth.sfxMazeGrow();
        announce(`Labirynt rośnie do rozmiaru ${e.cols} na ${e.rowCount}.`);
        break;
      }

      case 'cycleStart': {
        synth.sfxCycle();
        announce(`Nowy cykl ${e.cycle}. Świat przyspiesza, premie rosną.`);
        break;
      }

      case 'ready': {
        synth.setFrenzy(false);
        setFrenzyVisual(false);
        synth.sfxReady();
        ui.picking = false;
        setOverlay(null);
        if (e.respawn) announce('Powrót na planszę.');
        break;
      }

      case 'go': {
        synth.sfxGo();
        setOverlay(null);
        blurActive();
        announce('Start!');
        break;
      }

      case 'pause': {
        synth.setPaused(true);
        fillPauseStats();
        setOverlay('pause');
        announce('Pauza.');
        break;
      }

      case 'resume': {
        synth.setPaused(false);
        if (ui.overlay === 'pause') setOverlay(null);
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
            fx.burst(p.x, p.y, {
              count: e.magnet ? 4 : 3,
              color: biome.pellet,
              speed: [12, 58],
              size: [1.2, 2.5],
              life: [0.18, 0.38],
              drag: 3.2,
            });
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
        fx.setFlash(biome.power, reduceMotion ? 0.08 : 0.16, 3.8);
        synth.setFrenzy(game.frenzyTimer > 0);
        synth.sfxPower();
        announce(`Moc aktywna przez ${e.duration.toFixed(1)} sekundy. Duchy są jadalne.`);
        break;
      }

      case 'powerEnd': {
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
        break;
      }

      case 'frenzyStart': {
        const p = toS(e.x, e.y);
        const colors = ['#ffe14a', '#ff9f2e', '#ff4fd8', '#3ff2ff', '#ffffff'];
        fx.ring(p.x, p.y, { color: '#ffe14a', radius: 160, life: 0.66, width: 4 });
        fx.ring(p.x, p.y, { color: '#ff4fd8', radius: 255, life: 0.82, width: 3, delay: 0.08 });
        fx.ring(p.x, p.y, { color: '#3ff2ff', radius: 350, life: 0.98, width: 2, delay: 0.16 });
        fx.burst(p.x, p.y, { count: 44, colors, speed: [60, 330], size: [2, 5.5], life: [0.45, 0.95], drag: 2 });
        fx.setFlash('#ffd76a', reduceMotion ? 0.1 : 0.3, 3.2);
        fx.addShake(reduceMotion ? 3 : 10);
        fx.text(p.x, p.y - 36, 'NEONOWY SZAŁ!', { color: '#ffe14a', size: 18, life: 1.3, vy: -20 });
        if (e.blast) fx.text(p.x, p.y - 56, 'PRZYCIĄGNIĘCIE!', { color: '#ff9f2e', size: 11.5, life: 1.1, vy: -16 });
        setFrenzyVisual(true);
        synth.ensure();
        synth.setFrenzy(true);
        synth.sfxFrenzyStart();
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
        fx.addShake(reduceMotion ? 1.5 : Math.min(9, 3 + e.combo * 1.5));
        synth.sfxGhost(e.multiplier);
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
          count: 42,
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
        fx.setFlash(tier.color, reduceMotion ? 0.08 : 0.17, 4);
        fx.addShake(reduceMotion ? 2 : 6);
        synth.sfxFruit();
        announce(`Zdobyto ${tier.name}: ${formatNumber(e.points)} punktów. Efekt: ${e.effectName || tier.effectName}${e.doubled ? ' podwójnie' : ''}.`);
        break;
      }

      case 'crystalEffect': {
        const p = toS(e.x, e.y);
        const tier = FRUIT_TIERS[Math.min(FRUIT_TIERS.length - 1, Math.max(0, e.tier))];
        const effectSfx = {
          surge: 'sfxFever',
          power: 'sfxPower',
          fever: 'sfxFever',
          shield: 'sfxShield',
          life: 'sfxExtraLife',
          magnet: 'sfxFever',
          timebubble: 'sfxTimeBubble',
          core: 'sfxFrenzyStart',
        };
        const fn = effectSfx[e.effect] || 'sfxUpgrade';
        if (typeof synth[fn] === 'function') synth[fn]();
        if (e.effect === 'timebubble') {
          fx.ring(p.x, p.y, { color: '#9fefff', radius: 170, life: 0.7, width: 3 });
          fx.text(p.x, p.y - 30, 'BAŃKA CZASU', { color: '#9fefff', size: 14, life: 1.2, vy: -18 });
        } else if (e.effect === 'fever') {
          fx.text(p.x, p.y - 30, 'GOLD FEVER ×1.5', { color: '#ffd23f', size: 14, life: 1.2, vy: -18 });
        } else if (e.effect === 'shield') {
          fx.text(p.x, p.y - 30, 'TARCZA +', { color: '#5cecff', size: 14, life: 1.1, vy: -18 });
        } else if (e.effect === 'centered') {
          // no-op placeholder to keep switch shape predictable
        } else if (e.effect === 'core') {
          fx.ring(p.x, p.y, { color: '#ffe14a', radius: 230, life: 0.8, width: 4 });
          fx.text(p.x, p.y - 32, 'RDZEŃ!', { color: '#ffe14a', size: 17, life: 1.3, vy: -18 });
        }
        break;
      }

      case 'goldFever': {
        fx.setFlash('#ffd23f', reduceMotion ? 0.06 : 0.14, 4);
        synth.sfxFever();
        announce(`Gold Fever: wszystkie punkty razy ${(1.5 + game.stats.crystalFeverBonus).toFixed(2)} przez ${Math.round(e.duration)} sekundy.`);
        break;
      }

      case 'timeBubble': {
        fx.setFlash('#8fefff', reduceMotion ? 0.05 : 0.1, 4);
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
        fx.addShake(reduceMotion ? 1 : 4);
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

      case 'bossDefeated': {
        const p = toS(e.x, e.y);
        fx.ring(p.x, p.y, { color: '#ffcf3f', radius: 220, life: 0.8, width: 5 });
        fx.ring(p.x, p.y, { color: '#ff5f7a', radius: 320, life: 1.0, width: 3.5, delay: 0.08 });
        fx.burst(p.x, p.y, {
          count: 56,
          colors: ['#ffcf3f', '#ff7a3d', '#ff5fd8', '#ffffff', '#3ff2ff'],
          speed: [70, 360],
          size: [2, 5.5],
          life: [0.5, 1.0],
          drag: 2.1,
        });
        fx.setFlash('#ffd76a', reduceMotion ? 0.08 : 0.22, 3);
        fx.addShake(reduceMotion ? 3 : 12);
        fx.text(p.x, p.y - 34, 'BOSS POKONANY!', { color: '#ffcf3f', size: 18, life: 1.4, vy: -18 });
        synth.sfxBossDefeated();
        announce('Overlord pokonany!');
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
        fx.setFlash('#b6ffd8', reduceMotion ? 0.06 : 0.16, 3.4);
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
        fx.setFlash('#5cecff', reduceMotion ? 0.08 : 0.2, 3.6);
        fx.addShake(reduceMotion ? 2 : 7);
        synth.sfxShield();
        announce('Tarcza pochłonęła zderzenie. Chwilowa nietykalność.');
        break;
      }

      case 'pacDeath': {
        const p = toS(e.x, e.y);
        ui.fruitOutcome = ui.fruitOutcome || null;
        fx.ring(p.x, p.y, { color: '#ff4d7a', radius: 180, life: 0.72, width: 4 });
        fx.burst(p.x, p.y, {
          count: 38,
          colors: ['#ffe14a', '#ff9f2e', '#ff4d7a', '#ffffff'],
          speed: [50, 280],
          size: [2, 5.5],
          life: [0.4, 0.9],
          drag: 2.2,
        });
        fx.setFlash('#ff3d71', reduceMotion ? 0.1 : 0.26, 2.8);
        fx.addShake(reduceMotion ? 4 : 15);
        synth.setFrenzy(false);
        synth.sfxDeath();
        setFrenzyVisual(false);
        setOverlay(null);
        announce(e.lives > 0 ? `Straciłeś życie. Pozostało żyć: ${e.lives}.` : 'Straciłeś ostatnie życie.');
        break;
      }

      case 'extraLife': {
        const p = toS(game.pac.x, game.pac.y);
        fx.ring(p.x, p.y, { color: '#6dffb0', radius: 125, life: 0.68, width: 3 });
        fx.sparkle(p.x, p.y, '#6dffb0', 14);
        fx.text(p.x, p.y - 30, '+1 ŻYCIE', { color: '#6dffb0', size: 16, life: 1.25 });
        synth.sfxExtraLife();
        announce('Dodatkowe życie!');
        break;
      }

      case 'upgradeChosen': {
        const upgrade = UPGRADES[e.id];
        ui.picking = false;
        ui.pendingUpgradeAt = 0;
        ui.draftInfo = null;
        setOverlay(null);
        synth.sfxUpgrade();
        synth.setFrenzy(false);
        synth.setPaused(false);
        setFrenzyVisual(false);
        const p = toS(game.pac.x, game.pac.y);
        fx.ring(p.x, p.y, { color: upgrade ? upgrade.color : '#7fe9ff', radius: 150, life: 0.7, width: 3.5 });
        fx.text(p.x, p.y - 34, `${upgrade ? upgrade.name : 'AUGMENT'} ×${e.stacks}`, {
          color: upgrade ? upgrade.color : '#ffffff',
          size: 14,
          life: 1.35,
        });
        announce(`Wybrano augment: ${upgrade ? upgrade.name : e.id}.`);
        break;
      }

      case 'levelClear': {
        ui.fruitOutcome = null;
        ui.picking = false;
        ui.draftInfo = {
          level: e.level,
          bonus: e.bonus,
          score: e.score,
          cycleBonus: e.cycleBonus || 0,
          cycle: e.cycle || game.cycle || getCycle(e.level),
          offers: [...e.offers],
        };
        ui.pendingUpgradeAt = performance.now() + (reduceMotion ? 320 : 850);
        synth.setFrenzy(false);
        synth.setPaused(false);
        setFrenzyVisual(false);
        setOverlay(null);
        synth.sfxLevelClear();
        commitRecords();

        const p = toS(game.pac.x, game.pac.y);
        fx.ring(p.x, p.y, { color: '#ffe14a', radius: 210, life: 0.72, width: 4 });
        fx.ring(p.x, p.y, { color: '#ff4fd8', radius: 310, life: 0.92, width: 3, delay: 0.1 });
        fx.burst(p.x, p.y, {
          count: 48,
          colors: ['#ffe14a', '#ff9f2e', '#ff4fd8', '#3ff2ff', '#ffffff'],
          speed: [70, 340],
          size: [2, 5.5],
          life: [0.5, 1.0],
          drag: 2.1,
        });
        // The celebration banner is drawn by the renderer; no extra floating
        // text here (it would clip when Pac-Man is near the canvas edge).
        fx.setFlash('#ffe9a6', reduceMotion ? 0.08 : 0.2, 3);
        if (e.cycleBonus > 0) synth.sfxCycle();
        announce(
          `Fala ${e.level} ukończona. Bonus ${formatNumber(e.bonus)} punktów${e.cycleBonus > 0 ? ` i premia cyklu ${formatNumber(e.cycleBonus)}` : ''}. Wybierz augment.`,
        );
        break;
      }

      case 'gameOver': {
        synth.setFrenzy(false);
        synth.setPaused(false);
        synth.setTrack('menu');
        setFrenzyVisual(false);
        synth.sfxGameOver();
        ui.picking = false;
        ui.pendingUpgradeAt = 0;
        ui.draftInfo = null;
        const isNewRecord = e.score > ui.recordAtRunStart && e.score > 0;
        if (e.score > save.bestScore) save.bestScore = e.score;
        if (e.level > save.bestWave) save.bestWave = e.level;
        persistSave();
        fillGameover(e, isNewRecord);
        setOverlay('gameover');
        announce(`Koniec gry. Wynik ${formatNumber(e.score)}${isNewRecord ? '. Nowy rekord!' : '.'}`);
        break;
      }

      default:
        break;
    }
  }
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

function updateHUD(force = false) {
  const biome = game.getBiome();
  applyBiome(biome);

  const state = game.state;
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
  const ringValue = String(Math.max(0, Math.min(100, ringOffset)));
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
      : 'aktywuj, gdy dial płonie',
  );
  E.frenzyCard.classList.toggle('is-ready', frenzyReady);
  E.frenzyCard.classList.toggle('is-active', frenzyActive);

  const canFrenzy = frenzyReady && playingState && !game.paused && !ui.overlay && !ui.helpOpen;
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
    comboHint = `Zjedz kulkę energii i ścigaj duchy: 200 → 400 → 800 → 1600 pkt.`;
  }
  setText(E.uiComboHint, comboHint);

  // --- Active effects ------------------------------------------------------
  const effects = [];
  if (frenzyActive) effects.push({ label: 'SZAŁ', value: `${timeLeft.toFixed(1)} s`, color: '#ffe14a' });
  else if (powerActive) effects.push({ label: 'MOC', value: `${timeLeft.toFixed(1)} s`, color: '#5ce1ff' });
  if (game.shield > 0) effects.push({ label: 'TARCZA', value: `×${game.shield}`, color: '#4fe9ff' });
  if (game.invulnTimer > 0) effects.push({ label: 'NIETYKALNY', value: `${game.invulnTimer.toFixed(1)} s`, color: '#9ff7ff' });
  if (game.feverTimer > 0) effects.push({ label: 'GOLD FEVER', value: `×${formatMult(1.5 + game.stats.crystalFeverBonus)} • ${game.feverTimer.toFixed(1)} s`, color: '#ffd23f' });
  if (game.hasteTimer > 0) effects.push({ label: 'PRZYSPIESZENIE', value: `${game.hasteTimer.toFixed(1)} s`, color: '#7dfcff' });
  if (game.magnetTimer > 0) effects.push({ label: 'MAGNES', value: `${game.magnetTimer.toFixed(1)} s`, color: '#b69bff' });
  if (game.slowTimer > 0) effects.push({ label: 'BAŃKA CZASU', value: `${game.slowTimer.toFixed(1)} s`, color: '#9fefff' });
  if ((game.pendingCombo || 0) > 0) effects.push({ label: 'COMBO W REZERWIE', value: `×${formatMult(Math.pow(game.stats.comboStep, game.pendingCombo))}`, color: '#ff8a3d' });
  if (game.stats.clutch && game.lives === 1) effects.push({ label: 'ADRENALINA', value: `×${formatMult(game.stats.clutchMult)}`, color: '#ff8a3d' });
  if (game.stats.critChance > 0) effects.push({ label: 'KRYT', value: `${Math.round(game.stats.critChance * 100)}%`, color: '#ffd45c' });
  if (game.stats.goldenDotChance > 0) effects.push({ label: 'ZŁOTE KROPKI', value: `${Math.round(Math.min(0.85, game.stats.goldenDotChance) * 100)}%`, color: '#ffe14a' });
  if (game.stats.magnetRadius > 0) effects.push({ label: 'MAGNES', value: game.stats.magnetRadius.toFixed(1), color: '#5ce1e6' });
  if (game.stats.chainExtend > 0) effects.push({ label: 'ŁAŃCUCH', value: `+${game.stats.chainExtend.toFixed(1)} s`, color: '#b69bff' });
  if (game.stats.speedMult > 1.001) effects.push({ label: 'TEMPO', value: `+${Math.round((game.stats.speedMult - 1) * 100)}%`, color: '#ff6fdc' });
  if (game.stats.reviveCharges > 0) effects.push({ label: 'DRUGA SZANSA', value: `×${Math.max(0, game.stats.reviveCharges - (game.runStats.revives || 0))}`, color: '#6dffb0' });

  const effectsSig = effects.map((item) => `${item.label}:${item.value}`).join('|');
  if (force || effectsSig !== ui.effectsSig) {
    ui.effectsSig = effectsSig;
    if (!effects.length) {
      E.uiEffects.innerHTML = '<p class="empty-note">Brak aktywnych efektów. Sięgnij po kulkę energii albo kryształ.</p>';
    } else {
      E.uiEffects.innerHTML = effects
        .map(
          (item) =>
            `<span class="effect-chip" style="--fx-color:${item.color};--fx-rgb:${hexToRgb(item.color)}">${item.label} <b>${item.value}</b></span>`,
        )
        .join('');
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
  const bossWave = game.level % 4 === 0;
  setText(E.uiWave, String(game.level).padStart(2, '0'));
  setText(E.uiBiome, biome.name);
  setText(E.uiBiomeTag, biome.tagline);
  setText(E.uiCycle, `CYKL ${cycleNow}`);
  setText(
    E.uiMazeInfo,
    `${game.maze.cols}×${game.maze.rowCount} • ${game.ghosts.length} duchów${bossWave ? ' • BOSS' : ''} • rozmiar ${ringCount + 1}/3`,
  );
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
  const owned = Object.entries(game.upgradeCounts).filter(([, count]) => count > 0);
  const activeSyn = activeSynergies(game.upgradeCounts);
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

  // --- Boss HUD ------------------------------------------------------------
  const boss = game.ghosts.find((ghost) => ghost.boss);
  const bossVisible =
    !!boss &&
    ['ready', 'playing', 'dying'].includes(state) &&
    boss.state !== 'eaten' &&
    boss.state !== 'entering';
  const bossSig = bossVisible ? `${boss.armor}/${boss.maxArmor}` : 'off';
  if (force || bossSig !== ui.bossSig) {
    ui.bossSig = bossSig;
    E.uiBossHud.hidden = !bossVisible;
    if (bossVisible) {
      E.uiBossPips.innerHTML = Array.from({ length: boss.maxArmor }, (_, i) =>
        `<span class="boss-pip ${i < boss.armor ? 'on' : ''}"></span>`,
      ).join('');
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
// Input: keyboard, buttons, d-pad, swipe
// ---------------------------------------------------------------------------
function handleKeydown(e) {
  if (e.defaultPrevented) return;
  const key = e.key;
  const lower = typeof key === 'string' ? key.toLowerCase() : '';

  if (ui.helpOpen) {
    if (key === 'Escape' || lower === 'h') {
      e.preventDefault();
      closeHelp();
    }
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;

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
  if (lower === 'h') {
    e.preventDefault();
    if (!e.repeat) openHelp();
    return;
  }

  // Upgrade draft: 1..9 picks a card. Focused card also responds to Enter.
  if (game.state === 'levelclear') {
    if (ui.overlay === 'upgrade' && /^[1-9]$/.test(key)) {
      const index = Number(key) - 1;
      if (index >= 0 && index < game.offers.length) {
        e.preventDefault();
        pickUpgrade(index);
      }
    }
    return;
  }

  // Menu / game over overlays rely on focused buttons + native Enter/Space.
  if (game.state === 'menu' || game.state === 'gameover') return;

  const dirMap = {
    arrowup: 'up',
    arrowdown: 'down',
    arrowleft: 'left',
    arrowright: 'right',
    w: 'up',
    s: 'down',
    a: 'left',
    d: 'right',
  };
  if (dirMap[lower]) {
    if (!game.paused) {
      e.preventDefault();
      if (game.state === 'ready' || game.state === 'playing') game.setDirection(dirMap[lower]);
      pulseDpad(dirMap[lower]);
    }
    return;
  }

  if (key === ' ' || key === 'Spacebar' || e.code === 'Space') {
    if (!game.paused && (game.state === 'playing' || game.state === 'ready')) {
      e.preventDefault();
      if (!e.repeat) triggerFrenzy();
    }
    return;
  }

  if (key === 'Escape' || lower === 'p') {
    if (e.repeat) return;
    e.preventDefault();
    togglePause();
    return;
  }

  if (key === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) {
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

function bindEvents() {
  // First user gesture: unlock Web Audio and start the menu theme.
  const unlockAudio = () => {
    window.removeEventListener('pointerdown', unlockAudio, true);
    window.removeEventListener('keydown', unlockAudio, true);
    synth.ensure();
    if (!synth.muted && !synth.musicOn && (game.state === 'menu' || game.state === 'gameover')) {
      synth.setTrack('menu', true);
      synth.startMusic('menu');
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
  E.btnPause.addEventListener('click', () => togglePause());
  E.btnFullscreen.addEventListener('click', () => {
    toggleFullscreen();
    E.btnFullscreen.blur();
  });
  document.addEventListener('fullscreenchange', applyFullscreenUI);

  // --- Menu / dialogs ------------------------------------------------------
  E.btnStart.addEventListener('click', () => startRun());
  E.btnHow.addEventListener('click', () => openHelp());
  E.btnCloseHelp.addEventListener('click', () => closeHelp());
  E.btnResume.addEventListener('click', () => resumeGame());
  E.btnHelpPause.addEventListener('click', () => openHelp());
  E.btnRestartPause.addEventListener('click', () => startRun());
  E.btnMenuPause.addEventListener('click', () => goToMenu());
  E.btnPlayAgain.addEventListener('click', () => startRun());
  E.btnMenuGameover.addEventListener('click', () => goToMenu());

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
      if (!game.paused && !ui.helpOpen && (game.state === 'ready' || game.state === 'playing')) {
        game.setDirection(dir);
      }
    };
    const release = () => btn.classList.remove('is-pressed');
    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
    btn.addEventListener('click', (event) => {
      // Keyboard activation (Enter/Space) fires a click with detail === 0.
      if (event.detail === 0 && !game.paused && !ui.helpOpen && (game.state === 'ready' || game.state === 'playing')) {
        game.setDirection(dir);
      }
    });
    btn.addEventListener('contextmenu', (event) => event.preventDefault());
  });

  // --- Swipe / drag directly on the board ----------------------------------
  let swipe = null;
  E.canvas.addEventListener('pointerdown', (event) => {
    if (game.paused || ui.helpOpen || !(game.state === 'ready' || game.state === 'playing')) return;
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
    if (!game.paused && !ui.helpOpen) game.setDirection(dir);
  });
  E.canvas.addEventListener('pointercancel', () => {
    swipe = null;
  });
  E.canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  // --- Keyboard / visibility ----------------------------------------------
  window.addEventListener('keydown', handleKeydown);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (!game.paused && canPauseNow() && !ui.helpOpen) pauseInternal();
      if (isRunLive()) commitRecords();
    } else {
      lastFrame = performance.now();
    }
  });
  window.addEventListener('pagehide', () => {
    if (isRunLive()) commitRecords();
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
const perf = { acc: 0, frames: 0, cooldown: 1800 };
function monitorPerformance(rawMs) {
  if (document.hidden) return;
  if (perf.cooldown > 0) {
    perf.cooldown -= rawMs;
    return;
  }
  if (!Number.isFinite(rawMs) || rawMs <= 0 || rawMs > 200) return;
  perf.acc += rawMs;
  perf.frames++;
  if (perf.frames < 75) return;
  const avg = perf.acc / perf.frames;
  perf.acc = 0;
  perf.frames = 0;
  if (avg > 24 && renderer.dprCap > 1) {
    renderer.setDprCap(renderer.dprCap > 1.5 ? 1.5 : 1);
    perf.cooldown = 2200;
  }
}

// ---------------------------------------------------------------------------
// Main loop + boot
// ---------------------------------------------------------------------------
function frame(now) {
  const rawMs = now - lastFrame;
  lastFrame = now;
  const dt = Math.max(0, Math.min(0.1, Number.isFinite(rawMs) ? rawMs / 1000 : 0));
  monitorPerformance(rawMs);

  if (!game.paused) {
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

  const events = game.drainEvents();
  if (events.length) processEvents(events);

  // Present the augment draft a beat after the level-clear fanfare.
  if (game.state === 'levelclear' && ui.draftInfo && !ui.picking && ui.overlay !== 'upgrade' && !ui.helpOpen) {
    if (!ui.pendingUpgradeAt || now >= ui.pendingUpgradeAt) {
      ui.pendingUpgradeAt = 0;
      showUpgradeOverlay();
    }
  }

  renderer.render(game, fx, game.paused ? 0 : dt);
  updateHUD();
  window.requestAnimationFrame(frame);
}

function init() {
  applySoundUI();
  applyFullscreenUI();
  if (!document.documentElement.requestFullscreen) E.btnFullscreen.hidden = true;
  applyBiome(game.getBiome(), true);
  bindEvents();
  setOverlay('menu');
  updateHUD(true);
  if (document.fonts && document.fonts.load) {
    document.fonts.load('400 28px Bungee').catch(() => {});
    document.fonts.load('700 14px "Saira Condensed"').catch(() => {});
    document.fonts.load('700 11px "Space Mono"').catch(() => {});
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
    game,
    renderer,
    fx,
    synth,
    save,
    ui,
    toS: (x, y) => renderer.w2s(x, y),
    processEvents,
    showUpgradeOverlay,
  };
}


