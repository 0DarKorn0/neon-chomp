// NEON CHOMP — deterministic game engine. No DOM, no timers, no rendering:
// feed it dt + directions and drain semantic events for audio/FX/UI.
//
// The engine drives the whole roguelite loop: a growing maze, ghost archetypes
// (including elites and a boss), crystal tiers with real gameplay effects,
// named augment synergies, wave mutators ("Zakłócenia") and endless scaling
// with "Przeciążenie" fallback cards.
import {
  UP,
  LEFT,
  RIGHT,
  DIR_LIST,
  DIR_BY_NAME,
  dirEquals,
  isReverse,
  START_LIVES,
  MAX_LIVES,
  HARD_MAX_LIVES,
  PAC_BASE_SPEED,
  GHOST_BASE_SPEED,
  GHOST_LEVEL_SPEED,
  GHOST_MAX_SPEED,
  FRIGHTENED_SPEED_MULT,
  FRENZY_GHOST_SPEED_MULT,
  EATEN_GHOST_SPEED,
  TUNNEL_SPEED_MULT,
  FRENZY_PAC_SPEED_MULT,
  FRUIT_DURATION,
  FRUIT_VALUES,
  EXTRA_LIFE_EVERY,
  FRENZY_CHARGE,
  COLLISION_DIST,
  FRUIT_COLLISION_DIST,
  READY_TIME,
  DYING_TIME,
  INVULN_AFTER_SHIELD,
  SHIELD_HARD_CAP,
  ELROY_RATIO_1,
  ELROY_BOOST_1,
  ELROY_RATIO_2,
  ELROY_BOOST_2,
  GHOST_DEFS,
  GHOST_ORDER,
  VICTORY_LEVEL,
  getGhostRoster,
  isBossLevel,
  isMiniBossLevel,
  getBossVariant,
  getMiniBossVariant,
  buildModeSchedule,
} from './constants.js';
import {
  createMazeForLevel,
  createProceduralMaze,
  isPacWalkable,
  isGhostWalkable,
  isTunnel,
  wrapCol,
  ghostHomeFor,
} from './maze.js';
import {
  UPGRADES,
  UPGRADE_LIST,
  activeSynergies,
  computeStats,
  rollUpgradeOffers,
} from './upgrades.js';
import { getBiome, getCycle, FRUIT_TIERS } from './biomes.js';
import { getMutator } from './mutators.js';
import {
  normalizeMode,
  normalizeSeed,
  makeRng,
  clampAscension,
  getAscensionMods,
  hash01,
} from './modes.js';
import { CHARACTERS } from './meta.js';
import { curseAppliers, pickCurse, pickWorseCurse, getCurse, isPactWave } from './pacts.js';
import { rollContract } from './contracts.js';
import { getShopItem, shopCost } from './shop.js';
import {
  generateHazards,
  buildHazardField,
  isLaserActive,
  BELT_SPEED,
  HAZARD_START_LEVEL,
} from './hazards.js';
import {
  shouldOfferEvent,
  rollEventOffer,
  refreshEventOffer,
  getEvent,
  choiceAvailability,
} from './events.js';
import {
  ABILITY_IDS,
  ABILITY_MAX_CHARGE,
  ABILITY_START_CHARGE,
  MAX_ABILITY_SLOTS,
  MAX_ABILITY_LEVEL,
  blankAbilityState,
  isAbilityId,
  isPowerCard,
  abilityDef,
  getAbilityParams,
  findPowerCombo,
} from './abilities.js';

const EPS = 1e-7;
const CLASSIC_ROSTER = Object.freeze(['blinky', 'pinky', 'inky', 'clyde']);
const MUTATOR_PENALTY_KEYS = Object.freeze([
  'ghostSpeed',
  'powerBonus',
  'dotFrenzy',
  'crystalDuration',
  'frenzyDurationMult',
]);
// How many seconds the Mimik stays disguised before looking for a new spot.
const MIMIK_HIDE_AFTER = 4.6;
const MIMIK_AMBUSH_RADIUS = 2.6;

// Elite variants rotate deterministically with the wave number.
const ELITE_TYPES = Object.freeze([
  { id: 'swift', name: 'Furia', color: '#ff8a3d', desc: '+7% prędkości', speed: 0.07, points: 1 },
  { id: 'gilded', name: 'Złocony', color: '#ffd45c', desc: '+50% punktów', speed: 0, points: 1.5 },
  { id: 'armored', name: 'Okuty', color: '#7dffb2', desc: '+1 pancerza', armor: 1, points: 1 },
]);

// Release schedule for ghosts waiting in the house (seconds, dots eaten).
const RELEASE_RULES = Object.freeze({
  pinky: { time: 1.1, dots: 4 },
  inky: { time: 6.0, dots: 18 },
  clyde: { time: 12.0, dots: 42 },
  shade: { time: 3.0, dots: 8 },
  warden: { time: 5.0, dots: 14 },
  dasher: { time: 9.0, dots: 28 },
  wraith: { time: 14.0, dots: 50 },
  overlord: { time: 2.4, dots: 0 },
  mimik: { time: 11.0, dots: 36 },
  splitter: { time: 13.0, dots: 46 },
  blinker: { time: 15.0, dots: 56 },
  guardian: { time: 17.0, dots: 66 },
  harbinger: { time: 2.4, dots: 0 },
  ashlord: { time: 2.4, dots: 0 },
  architect: { time: 2.4, dots: 0 },
  gatekeeper: { time: 2.4, dots: 0 },
  twins: { time: 2.4, dots: 0 },
});

function blankRunStats() {
  return {
    dots: 0,
    ghosts: 0,
    fruits: 0,
    crits: 0,
    goldenDots: 0,
    time: 0,
    bestCombo: 1,
    frenzies: 0,
    deaths: 0,
    shieldBlocks: 0,
    levelsCleared: 0,
    armorBreaks: 0,
    bossKills: 0,
    revives: 0,
    // v1.1 run-level counters (used by pacts, contracts, achievements & history)
    tokens: 0,
    tokensSpent: 0,
    evolutions: 0,
    pacts: 0,
    powerFreeWaves: 0,
    contractDone: 0,
    contractFailed: 0,
    abilitiesUsed: 0,
    eventsResolved: 0,
    nearMisses: 0,
    bossIds: [],
  };
}

function cloneDir(dir) {
  return { x: dir.x, y: dir.y };
}

function plainClone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function numOr(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function dirOr(value, fallback = LEFT) {
  if (
    value &&
    Number.isFinite(value.x) &&
    Number.isFinite(value.y) &&
    Math.abs(value.x) + Math.abs(value.y) === 1
  ) {
    return { x: Math.sign(value.x), y: Math.sign(value.y) };
  }
  return { x: fallback.x, y: fallback.y };
}

export class Game {
  constructor({ rng, seed, mode, ascension, character } = {}) {
    this.mode = normalizeMode(mode);
    this.seed = normalizeSeed(seed);
    // Daily runs are deterministic even without an explicit seed: the UI passes
    // today's dailySeed(), the constant fallback keeps engine tests clock-free.
    if (this.mode === 'daily' && this.seed === null) this.seed = 'D19700101';
    this.rng =
      this.seed !== null ? makeRng(this.seed) : typeof rng === 'function' ? rng : Math.random;
    this.ascension =
      this.mode === 'roguelite' || this.mode === 'precision'
        ? clampAscension(ascension)
        : 0;
    this.character =
      this.isRogueliteLike() &&
      typeof character === 'string' &&
      Object.prototype.hasOwnProperty.call(CHARACTERS, character)
        ? character
        : null;
    this.time = 0;
    this.events = [];
    this.state = 'menu';
    this.toMenu();
  }

  isRogueliteLike() {
    return (
      this.mode === 'roguelite' ||
      this.mode === 'daily' ||
      this.mode === 'precision' ||
      this.mode === 'zen'
    );
  }

  // -------------------------------------------------------------------------
  // Events
  // -------------------------------------------------------------------------
  emit(type, data = {}) {
    this.events.push({ type, ...data });
  }

  drainEvents() {
    const drained = this.events;
    this.events = [];
    return drained;
  }

  // -------------------------------------------------------------------------
  // Stats with run-level modifiers (character, curses, ascension)
  // -------------------------------------------------------------------------
  getExtraAppliers() {
    const appliers = [];
    if (this.character && CHARACTERS[this.character]) {
      const def = CHARACTERS[this.character];
      const mode = this.mode;
      appliers.push((stats) => def.apply(stats, { mode }));
    }
    for (const apply of curseAppliers(this.curses || [])) appliers.push(apply);
    if (this.ascension > 0 && this.mode !== 'classic') {
      const mods = this.ascensionMods || getAscensionMods(this.ascension);
      appliers.push((stats) => {
        stats.ghostSpeed = (stats.ghostSpeed || 0) + mods.ghostSpeed;
        stats.powerBonus += mods.powerBonus;
        stats.frenzyDurationMult += mods.frenzyDurationMult;
        stats.scoreMult *= mods.scoreMult;
        stats.tokensMult *= mods.tokensMult;
        stats.startLivesBonus += mods.startLives;
        stats.bossArmorBonus += mods.bossArmor;
      });
    }
    return appliers;
  }

  recomputeStats() {
    this.stats = computeStats(this.upgradeCounts, this.getExtraAppliers());
    return this.stats;
  }

  // -------------------------------------------------------------------------
  // Lifecycle
  // -------------------------------------------------------------------------
  resetRun() {
    this.score = 0;
    this.level = this.mode === 'bossrush' ? 4 : 1;
    this.bossrushStage = 1;
    this.upgradeCounts = {};
    this.curses = [];
    this.pact = null;
    this.pactOffer = null;
    this.contract = null;
    this.lastContractId = null;
    this.eventOffer = null;
    this.lastEventId = null;
    this.goldenShieldCooldown = 0;
    this.nearMissCooldown = 0;
    this.draftFreeReroll = 0;
    this.powerPelletsThisWave = 0;
    this.ascensionMods = getAscensionMods(this.mode === 'classic' ? 0 : this.ascension);
    this.recomputeStats();
    this.lives =
      this.mode === 'classic'
        ? START_LIVES
        : this.mode === 'precision'
          ? 1
          : Math.max(1, START_LIVES + Math.floor(this.stats.startLivesBonus || 0));
    this.tokens = Math.max(0, Math.floor(this.stats.startTokens || 0));
    this.runStats = blankRunStats();
    this.nextExtraLife = this.getExtraLifeGap();
    this.frenzyMeter = 0;
    this.shield = 0;
    this.offers = [];
    this.paused = false;
    this.ghostCombo = 0;
    this.pendingCombo = 0;
    this.powerTimer = 0;
    this.powerId = 0;
    this.frenzyTimer = 0;
    this.invulnTimer = 0;
    this.feverTimer = 0;
    this.hasteTimer = 0;
    this.hasteBoost = 1;
    this.magnetTimer = 0;
    this.slowTimer = 0;
    this.slowFactor = 0.45;
    this.afterFrenzyTimer = 0;
    this.turnCooldown = 0;
    this.shieldRegenTimer = 0;
    this.powerGhostsEaten = 0;
    this.pacTrail = [];
    this.readyTimer = 0;
    this.deathTimer = 0;
    this.playTime = 0;
    this.dotsLife = 0;
    this.fruit = null;
    this.mutator = null;
    this.mutatorMods = {};
    this.ghosts = [];
    this.pendingGhosts = [];
    this.walls = [];
    this.maze = this.isStarterWave()
      ? createProceduralMaze(1, this.seed, { starter: true })
      : createMazeForLevel(1, this.isRogueliteLike() ? this.seed : null);
    this.cycle = 1;
    // 14-power 2-slot active ability deck (Wave 1 starts EMPTY 0/2; Engineer & Boss Rush start with 1 seeded power).
    this.equippedAbilities = [];
    this.abilities = {};
    this.pacHistory = [];
    this.pacHistoryTimer = 0;
    this.powerZones = [];
    this.activeBeam = null;
    this.goldCourier = null;
    this.courierSpawnedThisWave = false;
    this.overchargeZone = null;
    this.overchargeSpawnedThisWave = false;
    this.aegisTimer = 0;
    this.sprintTimer = 0;
    this.sprintBoost = 0;
    this.sprintMagnet = 0;
    if (this.mode !== 'classic') {
      if (this.character === 'engineer') {
        const pick = ABILITY_IDS[Math.floor(this.rng() * ABILITY_IDS.length) % ABILITY_IDS.length];
        this.equippedAbilities.push(this.makePowerSlot(pick, 1, ABILITY_START_CHARGE));
      } else if (this.mode === 'bossrush') {
        const pick = ABILITY_IDS[Math.floor(this.rng() * ABILITY_IDS.length) % ABILITY_IDS.length];
        this.equippedAbilities.push(this.makePowerSlot(pick, 1, ABILITY_MAX_CHARGE));
      }
    }
    this.syncAbilitiesMap();
    this.dashTimer = 0;
    this.dashSpeed = 2.5;
    this.dashSeq = 0;
    this.freezeTimer = 0;
    this.freezeFactor = 0.42;
    this.slideLock = 0;
    this.slidePending = false;
    this.portalCooldown = 0;
    this.beltPushed = false;
    this.guardBlocks = [];
    // Draft modifiers
    this.doublePickRemaining = 0;
    this.freeRerollUsed = false;
    this.recycleUsed = false;
    this.discardPending = false;
    // Modes
    this.pendingBossRushClear = false;
    // v1.3: victory at VICTORY_LEVEL (once per run, then endless continuation)
    this.victoryShown = false;
    // v1.3: state for the approved augments and reworked trigger cards
    this.bankPulseRemainder = 0;
    this.dashCounter = 0;
    this.fakeShadows = [];
    this.nextShadowId = 1;
    this.tokensAtWaveStart = this.tokens;
    this.shopSpentThisWave = 0;
    this.spiritLoanDebt = 0;
    this.spiritLoanUsed = false;
    this.lastBiteTimer = 0;
    this.lastBiteTriggered = false;
    this.vendingContractUsed = false;
    this.vendingWorsePactPending = false;
    this.dashUsedThisWave = false;
    this.waveScore = 0;
  }

  toMenu() {
    this.resetRun();
    this.prepareLevel();
    this.state = 'menu';
    this.readyTimer = 0;
    this.paused = false;
    this.events = [];
  }

  startRun() {
    this.resetRun();
    this.prepareLevel();
    this.state = 'ready';
    this.readyTimer = READY_TIME;
    this.paused = false;
    this.events = [];
    this.maybeStartWavePower();
    this.emit('runStart', {
      mode: this.mode,
      seed: this.seed,
      ascension: this.ascension,
      character: this.character || 'classic',
    });
    if (this.ascension > 0) {
      this.emit('ascensionStart', { level: this.ascension, mods: { ...this.ascensionMods } });
    }
    this.emit('levelStart', this.getLevelMeta());
    this.emit('ready', { level: this.level, intro: true });
    return this.state;
  }

  getBossrushBoss() {
    const rotation = ['overlord', 'harbinger', 'ashlord', 'architect'];
    const idx = (Math.max(1, this.bossrushStage) - 1) % rotation.length;
    return GHOST_DEFS[rotation[idx]] || GHOST_DEFS.overlord;
  }

  getBossInfo() {
    if (this.mode === 'bossrush') {
      return { ...this.getBossrushBoss(), kind: 'boss' };
    }
    if (this.mode === 'classic') return null;
    if (isBossLevel(this.level)) {
      const def = getBossVariant(this.level);
      return { ...def, kind: 'boss' };
    }
    if (isMiniBossLevel(this.level)) {
      const def = getMiniBossVariant(this.level);
      return { ...def, kind: 'miniboss' };
    }
    return null;
  }

  getLevelMeta() {
    const bossInfo = this.getBossInfo();
    return {
      level: this.level,
      rings: this.maze.rings,
      cols: this.maze.cols,
      rowCount: this.maze.rowCount,
      boss: this.mode === 'bossrush' ? true : this.mode === 'classic' ? false : isBossLevel(this.level),
      miniboss: this.isRogueliteLike() ? isMiniBossLevel(this.level) : false,
      bossName: bossInfo ? bossInfo.name : null,
      bossTitle: bossInfo ? bossInfo.title : null,
      bossKind: bossInfo ? bossInfo.kind : null,
      bossId: bossInfo ? bossInfo.id : null,
      cycle: this.cycle,
      mutator: this.mutator ? this.mutator.id : null,
      mode: this.mode,
      hazards: this.hazards && this.hazards.types ? [...this.hazards.types] : [],
      contract: this.contract && this.contract.id ? this.contract.id : null,
      bossrushStage: this.mode === 'bossrush' ? this.bossrushStage : null,
    };
  }

  getActiveMutator(level) {
    if (this.mode === 'classic' || this.mode === 'bossrush') return null;
    const m = getMutator(level);
    if (!m) return null;
    const resist = Math.max(0, Math.min(0.9, Number(this.stats.mutatorResist) || 0));
    if (resist <= 0) return m;
    // Widmo capsule: special twists (mirror/fog/slippery) only work on even
    // waves; penalties of the remaining twists are reduced.
    if (m.special) return level % 2 === 0 ? m : null;
    const mods = { ...m.mods };
    for (const key of MUTATOR_PENALTY_KEYS) {
      if (!(key in mods)) continue;
      const value = mods[key];
      const isPenalty = key === 'ghostSpeed' ? value > 0 : value < 0;
      if (isPenalty) mods[key] = value * (1 - resist);
    }
    return { ...m, mods };
  }

  prepareLevel() {
    this.maze = this.mode === 'classic'
      ? createMazeForLevel(1)
      : this.mode === 'bossrush'
        ? createMazeForLevel(this.level)
        : this.isStarterWave()
          ? createProceduralMaze(1, this.seed, { starter: true })
          : createMazeForLevel(this.level, this.seed);
    this.mutator = this.getActiveMutator(this.level);
    this.mutatorMods = this.mutator ? this.mutator.mods : {};
    this.cycle = getCycle(this.mode === 'classic' ? 1 : this.level);
    this.pelletsRemaining = this.maze.totalPellets;
    this.dotsEatenLevel = 0;
    this.powerPelletsThisWave = 0;
    this.dashUsedThisWave = false;
    this.waveScore = 0;
    this.lastBiteTriggered = false;
    this.lastBiteTimer = 0;
    this.fakeShadows = [];
    this.tokensAtWaveStart = this.tokens;
    this.walls = [];

    // Deterministic board hazards (roguelite/daily, from wave 5).
    if (this.isRogueliteLike() && this.level >= HAZARD_START_LEVEL) {
      this.hazards = generateHazards(this.maze, this.level);
    } else {
      this.hazards = {
        level: this.level,
        types: [],
        belts: [],
        ices: [],
        portals: [],
        doors: [],
        lasers: [],
      };
    }
    this.hazardField = buildHazardField(this.hazards);

    // Seeded wave contract (never on wave 1 / classic / boss rush). Re-preparing
    // the same wave (tests, debug tools) keeps the contract already rolled.
    if (this.isRogueliteLike()) {
      if (!this.contract || this.contract.level !== this.level) {
        const boss = isBossLevel(this.level);
        const mutStartShield = (this.mutatorMods && this.mutatorMods.startShield) || 0;
        const hasShield =
          this.mode !== 'precision' &&
          !this.stats.noStartShield &&
          (this.stats.shieldMax || 0) +
            (this.stats.startShieldBonus || 0) +
            mutStartShield >
            0;
        const contract = rollContract(this.level, {
          boss,
          hasShield,
          hasAbilities: this.equippedAbilities.length > 0,
          prevId: this.lastContractId,
          baseSeconds: Math.round(this.maze.totalPellets * 0.5),
          seed: this.seed,
        });
        this.contract = contract;
        if (contract) this.lastContractId = contract.id;
      }
    } else {
      this.contract = null;
    }

    this.fruit = {
      active: false,
      timer: 0,
      spawned: 0,
      nextThreshold: this.getFruitThreshold(0),
      x: this.maze.fruitSpot.x,
      y: this.maze.fruitSpot.y,
    };
    const mut = this.mutatorMods || {};
    this.shield =
      this.stats.noStartShield || this.mode === 'precision'
        ? 0
        : Math.min(
          SHIELD_HARD_CAP,
          Math.max(0, this.stats.shieldMax + this.stats.startShieldBonus + (mut.startShield || 0)),
        );
    const maxMeter = this.getMaxFrenzyMeter();
    const startRaw = Math.max(0, this.frenzyMeter) + this.stats.startCharge * 100;
    if (this.stats.bankPulse) {
      const excess = Math.max(0, startRaw - 100);
      this.frenzyMeter = Math.min(100, startRaw);
      // Bank overflow must run after the base start shield is assigned so the
      // earned shields are added on top instead of being overwritten.
      if (excess > 0) this.applyBankOverflow(excess);
    } else {
      this.frenzyMeter = Math.min(maxMeter, Math.round(startRaw * 1e6) / 1e6);
    }
    if ((this.stats.abilityStartChargeBonus || 0) > 0 && this.mode !== 'classic') {
      this.addAbilityCharge(this.stats.abilityStartChargeBonus, 'wave', { silent: true });
    }
    this.resetActorPositions({ full: true });
    if (this.frenzyMeter >= 100) this.emit('frenzyReady');
  }

  /** "Zapasowy Zryw": chance to open a wave already inside a short Power. */
  maybeStartWavePower() {
    const chance = Math.min(1, this.stats.wavePowerChance || 0);
    if (chance <= 0 || this.mode === 'classic' || this.state !== 'ready') return false;
    if (this.rng() >= chance) return false;
    this.startPower(2.5, { source: 'augment' });
    return true;
  }

  getFruitThreshold(spawned) {
    const mut = this.mutatorMods || {};
    const mult = Math.max(
      0.2,
      this.stats.fruitSpawnThresholdMult * (mut.crystalThreshold || 1),
    );
    const total = this.maze.totalPellets;
    const first = Math.ceil(total * 0.3 * mult);
    if (spawned <= 0) return Math.max(1, first);
    const later = Math.ceil(total * 0.32 * mult);
    return Math.max(1, first + spawned * later);
  }

  createGhost(id, index, def, overrides = {}) {
    const maze = this.maze;
    const home = ghostHomeFor(def, maze);
    const startingOutside =
      overrides.startingOutside !== undefined ? overrides.startingOutside : !!def.startsOutside;
    const scatter = {
      x: def.scatter.x >= 14 ? maze.cols - 2 : 1,
      y: def.scatter.y < 0 ? -2 : def.scatter.y > 20 ? maze.rowCount + 1 : 1,
    };
    return {
      id,
      name: def.name,
      title: def.title,
      color: def.color,
      color2: def.color2,
      glow: def.glow,
      ai: def.ai || 'chaser',
      boss: !!def.boss,
      miniboss: !!def.miniboss,
      bossStyle: def.bossStyle || null,
      armor: 0,
      maxArmor: 0,
      elite: null,
      speedMult: 1,
      pointsMult: 1,
      scatter,
      home,
      x: startingOutside ? maze.houseExit.x : home.x,
      y: startingOutside ? maze.houseExit.y : home.y,
      dir: startingOutside ? cloneDir(LEFT) : cloneDir(UP),
      state: startingOutside ? 'normal' : 'house',
      waypoints: [],
      bobPhase: index * 1.7 + 0.6,
      releaseOverride: null,
      immunityPowerId: -1,
      shadowTarget: null,
      startedOutside: startingOutside,
      index,
      dashTimer: 2.2 + index * 0.35,
      dashing: 0,
      stunTimer: 0,
      lastRamDash: -1,
      wraithTimer: 2.8 + index * 0.3,
      // v1.1 behaviours
      phase: 1,
      bossTimer: 2.6 + index * 0.4,
      charging: 0,
      guarding: 0,
      blinkTimer: 2.6 + index * 0.35,
      blinkFlash: 0,
      guardTimer: 3.8 + index * 0.35,
      disguised: false,
      ambushTimer: 0,
      mimikTimer: 0,
      isSplitling: false,
      ...overrides,
    };
  }

  resetActorPositions() {
    const maze = this.maze;
    const start = maze.pacStart;
    this.pac = {
      x: start.x,
      y: start.y,
      dir: cloneDir(LEFT),
      nextDir: cloneDir(LEFT),
      moving: false,
    };

    this.powerId++;
    this.powerTimer = 0;
    this.frenzyTimer = 0;
    this.feverTimer = 0;
    this.hasteTimer = 0;
    this.hasteBoost = 1;
    this.magnetTimer = 0;
    this.slowTimer = 0;
    this.slowFactor = 0.45;
    this.afterFrenzyTimer = 0;
    this.turnCooldown = 0;
    this.shieldRegenTimer = 0;
    this.invulnTimer = this.stats.startInvuln || 0;
    this.ghostCombo = 0;
    this.pendingCombo = 0;
    this.powerGhostsEaten = 0;
    this.playTime = 0;
    this.dotsLife = 0;
    this.deathTimer = 0;
    this.pacTrail = [{ x: Math.round(start.x), y: start.y }];
    this.walls = [];
    this.pendingGhosts = [];
    this.dashTimer = 0;
    this.dashSeq = 0;
    this.freezeTimer = 0;
    this.freezeFactor = 0.42;
    this.slideLock = 0;
    this.slidePending = false;
    this.portalCooldown = 0;
    this.beltPushed = false;
    this.guardBlocks = [];
    this.dashSpeed = 2.5;
    this.fakeShadows = [];
    this.powerZones = [];
    this.activeBeam = null;
    this.goldCourier = null;
    this.courierSpawnedThisWave = false;
    this.overchargeZone = null;
    this.overchargeSpawnedThisWave = false;
    this.aegisTimer = 0;
    this.sprintTimer = 0;
    this.sprintBoost = 0;
    this.sprintMagnet = 0;
    this.pacHistory = [];
    this.pacHistoryTimer = 0;

    const roster =
      this.mode === 'classic'
        ? [...CLASSIC_ROSTER]
        : this.mode === 'bossrush'
          ? [this.getBossrushBoss().id]
          : this.isStarterWave()
            ? ['blinky', 'pinky', 'inky']
            : getGhostRoster(this.level);

    let eliteIndex = -1;
    if (this.level >= 4 && this.mode !== 'classic' && this.mode !== 'bossrush') {
      eliteIndex = this.level % roster.length;
      let hops = 0;
      while (hops++ < roster.length && GHOST_DEFS[roster[eliteIndex]].boss) {
        eliteIndex = (eliteIndex + 1) % roster.length;
      }
      if (hops > roster.length) eliteIndex = -1;
    }
    const eliteDef =
      eliteIndex >= 0 ? ELITE_TYPES[(this.level + eliteIndex) % ELITE_TYPES.length] : null;

    const ghosts = [];
    let slot = 0;
    const addGhost = (id) => {
      const def = GHOST_DEFS[id];
      if (!def) return;
      const index = slot++;
      const isElite = index === eliteIndex && !def.boss && !!eliteDef;
      const baseArmor = (def.armor || 0) + (isElite && eliteDef.armor ? eliteDef.armor : 0);
      const rushBonus =
        this.mode === 'bossrush' && def.boss ? Math.floor((this.bossrushStage - 1) / 4) : 0;
      const bossArmorBonus = def.boss
        ? Math.max(0, Math.floor(this.stats.bossArmorBonus || 0)) + rushBonus
        : 0;
      const armor = baseArmor + bossArmorBonus;
      const bossRushOutside = this.mode === 'bossrush' && def.boss;
      const ghost = this.createGhost(id, index, def, {
        ...(bossRushOutside ? { startingOutside: true } : {}),
        speedMult: (def.speed || 1) + (isElite ? eliteDef.speed || 0 : 0),
        pointsMult: isElite ? eliteDef.points || 1 : 1,
        elite: isElite
          ? { id: eliteDef.id, name: eliteDef.name, color: eliteDef.color, desc: eliteDef.desc }
          : null,
      });
      ghost.armor = armor;
      ghost.maxArmor = armor;
      ghosts.push(ghost);
    };
    for (const id of roster) {
      const def = GHOST_DEFS[id];
      addGhost(id);
      if (def && def.pair) addGhost(id);
    }
    this.ghosts = ghosts;

    this.modeSchedule = buildModeSchedule(this.level);
    this.ghostModeIndex = 0;
    this.ghostMode = this.modeSchedule[0].mode;
    this.ghostModeTimer = this.modeSchedule[0].time;
  }

  // -------------------------------------------------------------------------
  // Public controls
  // -------------------------------------------------------------------------
  pause() {
    if (this.paused) return false;
    if (this.state === 'menu' || this.state === 'levelclear' || this.state === 'gameover') return false;
    this.paused = true;
    this.emit('pause');
    return true;
  }

  resume() {
    if (!this.paused) return false;
    this.paused = false;
    this.emit('resume');
    return true;
  }

  setDirection(input) {
    if (this.state !== 'ready' && this.state !== 'playing') return false;
    let dir = null;
    if (typeof input === 'string') {
      dir = DIR_BY_NAME[input.toLowerCase()] || null;
    } else if (
      input &&
      typeof input.x === 'number' &&
      typeof input.y === 'number' &&
      Math.abs(input.x) + Math.abs(input.y) === 1
    ) {
      dir = { x: Math.sign(input.x), y: Math.sign(input.y) };
    }
    if (!dir) return false;
    this.pac.nextDir = { x: dir.x, y: dir.y };
    return true;
  }

  activateFrenzy() {
    if (this.state !== 'playing' || this.paused) return false;
    if (this.frenzyMeter < 100 || this.frenzyTimer > 0) return false;
    this.addFrenzyMeter(-100);
    this.addFrenzyMeter(this.stats.frenzyMeterKeep * 100);
    let duration = this.getFrenzyDuration();
    if ((this.stats.frenzyReverseExtend || 0) > 0) {
      const reversed = this.ghosts.filter((g) => g.state === 'normal').length;
      const ext = Math.min(1.5, reversed * this.stats.frenzyReverseExtend);
      if (ext > 0) duration = Math.round((duration + ext) * 100) / 100;
    }
    this.frenzyTimer = duration;
    this.powerTimer = Math.max(this.powerTimer, duration);
    this.powerId++;
    this.ghostCombo = Math.max(Math.round(this.stats.comboStart || 0), this.pendingCombo || 0);
    this.pendingCombo = 0;
    this.powerGhostsEaten = 0;
    this.runStats.frenzies++;
    this.reverseNormalGhosts();
    if ((this.stats.frenzyStartAbilityCharge || 0) > 0) {
      this.addAbilityCharge(this.stats.frenzyStartAbilityCharge, 'frenzy');
    }

    if (this.stats.frenzyShield > 0) {
      this.addShield(Math.round(this.stats.frenzyShield), 'frenzy');
    }
    if (this.stats.frenzyInvuln > 0) {
      this.invulnTimer = Math.max(this.invulnTimer, this.stats.frenzyInvuln);
    }

    let pulled = [];
    if (this.stats.frenzyBlast > 0) pulled = this.applyFrenzyBlast(this.stats.frenzyBlast);
    if ((this.stats.frenzyStartHaste || 0) > 0) {
      this.applyHaste(this.stats.frenzyStartHaste, 1.15);
    }

    this.emit('frenzyStart', {
      duration,
      x: this.pac.x,
      y: this.pac.y,
      charges: Math.floor(this.frenzyMeter / 100),
      blast: pulled,
    });
    return true;
  }

  applyFrenzyBlast(radius) {
    const maze = this.maze;
    const px = Math.round(this.pac.x);
    const py = Math.round(this.pac.y);
    const spots = DIR_LIST.map((d) => ({ x: px + d.x, y: py + d.y })).filter((p) =>
      isGhostWalkable(maze.rows, p.x, p.y),
    );
    if (spots.length === 0) return [];
    const pulled = [];
    let slot = 0;
    for (const ghost of this.ghosts) {
      if (ghost.state === 'house' || ghost.state === 'eaten' || ghost.state === 'entering') continue;
      const dist = Math.hypot(ghost.x - this.pac.x, ghost.y - this.pac.y);
      if (dist > radius) continue;
      const spot = spots[slot % spots.length];
      slot++;
      ghost.state = 'normal';
      ghost.x = spot.x;
      ghost.y = spot.y;
      ghost.waypoints = [];
      ghost.immunityPowerId = -1;
      ghost.dashing = 0;
      pulled.push(ghost.id);
    }
    if (pulled.length > 0) {
      this.emit('frenzyBlast', { x: this.pac.x, y: this.pac.y, radius, pulled });
    }
    return pulled;
  }

  chooseUpgrade(indexOrId, opts = {}) {
    if (this.state !== 'levelclear' || !this.isRogueliteLike()) return null;
    const offerIndex =
      typeof indexOrId === 'number' ? indexOrId : this.offers.indexOf(indexOrId);
    const id = this.offers[offerIndex];
    if (!id) return null;

    // Shop "Wyrzuć kartę": the next card click discards that offer instead of picking it.
    if (this.discardPending) {
      if (this.offers.length <= 1) return null;
      this.offers.splice(offerIndex, 1);
      this.discardPending = false;
      this.emit('upgradeDiscarded', { id, offers: [...this.offers] });
      return null;
    }

    const upgrade = UPGRADES[id];
    if (!upgrade) return null;

    if (isPowerCard(upgrade)) {
      const powerId = upgrade.powerId;
      const existingIdx = this.equippedAbilities.findIndex((s) => s.id === powerId);
      if (existingIdx >= 0) {
        const slot = this.equippedAbilities[existingIdx];
        if (slot.level >= MAX_ABILITY_LEVEL) return null;
        slot.level = Math.min(MAX_ABILITY_LEVEL, slot.level + 1);
        if (powerId === 'dash') {
          slot.charges = this.getDashMaxCharges();
          slot.charge = ABILITY_MAX_CHARGE;
        } else {
          slot.charge = ABILITY_MAX_CHARGE;
        }
        this.emit('powerUpgraded', { id: powerId, level: slot.level, slot: existingIdx });
      } else if (this.equippedAbilities.length < MAX_ABILITY_SLOTS) {
        this.equippedAbilities.push(this.makePowerSlot(powerId, 1, ABILITY_MAX_CHARGE));
        this.emit('powerEquipped', {
          id: powerId,
          level: 1,
          slot: this.equippedAbilities.length - 1,
        });
      } else {
        const slotIdx = opts && opts.replaceSlot === 1 ? 1 : 0;
        const replacedId = this.equippedAbilities[slotIdx]
          ? this.equippedAbilities[slotIdx].id
          : null;
        this.equippedAbilities[slotIdx] = this.makePowerSlot(powerId, 1, ABILITY_MAX_CHARGE);
        this.emit('powerEquipped', { id: powerId, level: 1, slot: slotIdx, replacedId });
      }
      this.syncAbilitiesMap();
      if (this.doublePickRemaining > 0 && this.offers.length > 1) {
        this.doublePickRemaining--;
        this.offers.splice(offerIndex, 1);
        this.emit('upgradeChosen', { id, stacks: 1, level: this.level, double: true });
        return upgrade;
      }
      this.doublePickRemaining = 0;
      this.pactOffer = null;
      this.eventOffer = null;
      this.discardPending = false;
      const prevRings = this.maze.rings;
      const prevCycle = getCycle(this.level);
      this.offers = [];
      this.level++;
      this.emit('upgradeChosen', { id, stacks: 1, level: this.level });
      this.prepareLevel();
      this.state = 'ready';
      this.readyTimer = READY_TIME;
      this.paused = false;
      this.maybeStartWavePower();
      this.emit('levelStart', this.getLevelMeta());
      if (this.maze.rings > prevRings) {
        this.emit('mazeGrow', {
          rings: this.maze.rings,
          cols: this.maze.cols,
          rowCount: this.maze.rowCount,
        });
      }
      if (this.cycle > prevCycle) this.emit('cycleStart', { cycle: this.cycle });
      this.emit('ready', { level: this.level, intro: true });
      return upgrade;
    }

    const owned = this.upgradeCounts[id] || 0;
    if (owned >= upgrade.maxStacks) return null;

    const prevSynergies = new Set(activeSynergies(this.upgradeCounts).map((s) => s.id));
    this.upgradeCounts[id] = owned + 1;
    this.recomputeStats();
    const newSynergies = activeSynergies(this.upgradeCounts)
      .filter((s) => !prevSynergies.has(s.id))
      .map((s) => ({
        id: s.id,
        name: s.name,
        tier: s.trio ? 'trio' : 'pair',
        desc: s.desc,
      }));
    if (newSynergies.length > 0) {
      this.emit('synergyActivated', { synergies: newSynergies });
    }
    if (id === 'extraLife') {
      this.lives = Math.min(this.getMaxLives(), this.lives + 1);
      this.emit('extraLife', { lives: this.lives, reason: 'augment' });
    }
    if (upgrade.evolution) {
      this.runStats.evolutions++;
      this.emit('evolutionGained', {
        id,
        name: upgrade.name,
        color: upgrade.color,
        icon: upgrade.icon,
      });
    }
    if (typeof upgrade.onPick === 'function') upgrade.onPick(this);
    const gap = this.getExtraLifeGap();
    if (this.nextExtraLife > this.score + gap) this.nextExtraLife = this.score + gap;

    // Double pick draft modifier: keep the draft open for one more choice.
    if (this.doublePickRemaining > 0 && this.offers.length > 1) {
      this.doublePickRemaining--;
      this.offers.splice(offerIndex, 1);
      this.emit('upgradeChosen', {
        id,
        stacks: this.upgradeCounts[id],
        level: this.level,
        double: true,
      });
      return upgrade;
    }

    this.doublePickRemaining = 0;
    this.pactOffer = null;
    this.eventOffer = null;
    this.discardPending = false;
    const prevRings = this.maze.rings;
    const prevCycle = getCycle(this.level);
    this.offers = [];
    this.level++;
    this.emit('upgradeChosen', { id, stacks: this.upgradeCounts[id], level: this.level });
    this.prepareLevel();
    this.state = 'ready';
    this.readyTimer = READY_TIME;
    this.paused = false;
    this.maybeStartWavePower();
    this.emit('levelStart', this.getLevelMeta());
    if (this.maze.rings > prevRings) {
      this.emit('mazeGrow', {
        rings: this.maze.rings,
        cols: this.maze.cols,
        rowCount: this.maze.rowCount,
      });
    }
    if (this.cycle > prevCycle) this.emit('cycleStart', { cycle: this.cycle });
    this.emit('ready', { level: this.level, intro: true });
    return upgrade;
  }

  // -------------------------------------------------------------------------
  // Draft modifiers (free reroll, recycle, double pick)
  // -------------------------------------------------------------------------
  getDraftOfferCount() {
    return 3 + Math.max(0, Math.floor(this.stats.draftOptionsBonus || 0));
  }

  rollDraftOffers() {
    return rollUpgradeOffers(this.upgradeCounts, this.lives, this.rng, this.getDraftOfferCount(), {
      equippedPowers: this.equippedAbilities,
      wave: this.level,
    }).map((u) => u.id);
  }

  rerollDraft(free = true) {
    if (this.state !== 'levelclear' || !this.isRogueliteLike()) return null;
    if (free) {
      if ((this.draftFreeReroll || 0) > 0) {
        this.draftFreeReroll--;
      } else if (!this.freeRerollUsed) {
        this.freeRerollUsed = true;
      } else {
        return null;
      }
    }
    this.offers = this.rollDraftOffers();
    this.discardPending = false;
    const payload = { offers: [...this.offers], free: !!free };
    this.emit('draftReroll', payload);
    return [...this.offers];
  }

  recycleOffer(index) {
    if (this.state !== 'levelclear' || !this.isRogueliteLike()) return false;
    if (this.recycleUsed) return false;
    if (!Number.isInteger(index) || index < 0 || index >= this.offers.length) return false;
    if (this.offers.length <= 1) return false;
    const [removed] = this.offers.splice(index, 1);
    this.recycleUsed = true;
    this.discardPending = false;
    this.emit('draftRecycle', { removed, offers: [...this.offers] });
    return true;
  }

  doublePickDraft(payWithTokens = false) {
    if (this.state !== 'levelclear' || !this.isRogueliteLike()) return false;
    if (this.doublePickRemaining > 0) return false;
    if (!this.isRogueliteLike()) return false;
    if (payWithTokens) {
      const cost = 3;
      if (this.tokens < cost) return false;
      this.tokens -= cost;
      this.runStats.tokensSpent += cost;
      this.shopSpentThisWave = (this.shopSpentThisWave || 0) + cost;
    } else {
      if (this.lives <= 1) return false;
      this.lives -= 1;
      this.emit('extraLife', { lives: this.lives, reason: 'doublePick' });
    }
    this.doublePickRemaining = 1;
    this.emit('draftDouble', {
      lives: this.lives,
      tokens: this.tokens,
      paid: payWithTokens ? 'tokens' : 'life',
    });
    return true;
  }

  // -------------------------------------------------------------------------
  // Shop ("AUTOMAT"): spend run tokens between waves
  // -------------------------------------------------------------------------
  getShopCost(id) {
    return shopCost(id, this.stats.shopDiscount || 0);
  }

  canUseShop() {
    return this.state === 'levelclear' && this.isRogueliteLike();
  }

  /** Can the next shop purchase use the once-per-run free item from Umowa z Automatem? */
  canUseVendingFree() {
    return !!this.stats.vendingContract && !this.vendingContractUsed;
  }

  /** Whether a shop item would be accepted right now (ignoring token cost). */
  isShopItemUsable(id) {
    const item = getShopItem(id);
    if (!item) return false;
    if (id === 'life' && this.lives >= this.getMaxLives()) return false;
    if (id === 'stack') {
      const candidates = Object.keys(this.upgradeCounts).filter((uid) => {
        const card = UPGRADES[uid];
        return (
          card &&
          !card.evolution &&
          (this.upgradeCounts[uid] || 0) > 0 &&
          this.upgradeCounts[uid] < card.maxStacks
        );
      });
      if (!candidates.length) return false;
    }
    if (id === 'discard' && this.offers.length <= 1) return false;
    return true;
  }

  /** Kredyt u Ducha: borrow 2 tokens once per run, repay 1 token for 3 waves. */
  canTakeSpiritLoan() {
    return this.canUseShop() && !!this.stats.spiritLoan && !this.spiritLoanUsed;
  }

  takeSpiritLoan() {
    if (!this.canTakeSpiritLoan()) return null;
    this.spiritLoanUsed = true;
    this.spiritLoanDebt = (this.spiritLoanDebt || 0) + 3;
    this.tokens += 2;
    this.runStats.tokens += 2;
    const payload = { amount: 2, debt: this.spiritLoanDebt, tokens: this.tokens };
    this.emit('tokenGain', { amount: 2, total: this.tokens, source: 'loan' });
    this.emit('spiritLoan', payload);
    return payload;
  }

  buyShopItem(id) {
    if (!this.canUseShop()) return null;
    const item = getShopItem(id);
    if (!item) return null;
    const listedCost = this.getShopCost(id);
    if (id === 'life' && this.lives >= this.getMaxLives()) return null;
    if (id === 'stack') {
      const candidates = Object.keys(this.upgradeCounts).filter((uid) => {
        const card = UPGRADES[uid];
        return (
          card &&
          !card.evolution &&
          (this.upgradeCounts[uid] || 0) > 0 &&
          this.upgradeCounts[uid] < card.maxStacks
        );
      });
      if (!candidates.length) return null;
    }
    if (id === 'discard' && this.offers.length <= 1) return null;

    const free = this.canUseVendingFree();
    if (!free && this.tokens < listedCost) return null;
    const cost = free ? 0 : listedCost;
    if (free) this.vendingContractUsed = true;
    if (cost > 0) {
      this.tokens -= cost;
      this.runStats.tokensSpent += cost;
      this.shopSpentThisWave = (this.shopSpentThisWave || 0) + cost;
    }
    const result = { item: id, cost, listedCost, tokens: this.tokens, free };

    if (id === 'reroll') {
      this.offers = this.rollDraftOffers();
      this.discardPending = false;
      result.offers = [...this.offers];
    } else if (id === 'discard') {
      this.discardPending = true;
    } else if (id === 'life') {
      this.lives = Math.min(this.getMaxLives(), this.lives + 1);
      result.lives = this.lives;
      this.emit('extraLife', { lives: this.lives, reason: 'shop' });
    } else if (id === 'stack') {
      const candidates = Object.keys(this.upgradeCounts).filter((uid) => {
        const card = UPGRADES[uid];
        return (
          card &&
          !card.evolution &&
          (this.upgradeCounts[uid] || 0) > 0 &&
          this.upgradeCounts[uid] < card.maxStacks
        );
      });
      const pick = candidates[Math.floor(this.rng() * candidates.length) % candidates.length];
      const card = UPGRADES[pick];
      this.upgradeCounts[pick] = (this.upgradeCounts[pick] || 0) + 1;
      this.recomputeStats();
      if (pick === 'extraLife') {
        this.lives = Math.min(this.getMaxLives(), this.lives + 1);
        this.emit('extraLife', { lives: this.lives, reason: 'shop' });
      }
      if (typeof card.onPick === 'function') card.onPick(this);
      const gap = this.getExtraLifeGap();
      if (this.nextExtraLife > this.score + gap) this.nextExtraLife = this.score + gap;
      result.augmentId = pick;
      result.stacks = this.upgradeCounts[pick];
    } else if (id === 'crystal') {
      const maxTier = Math.max(0, this.getFruitTierIndex());
      const tier = Math.floor(this.rng() * (maxTier + 1)) % (maxTier + 1);
      const info = FRUIT_TIERS[tier] || FRUIT_TIERS[0];
      const summary = this.applyCrystalEffect(tier, { x: this.pac.x, y: this.pac.y });
      result.tier = tier;
      result.effect = info.effect;
      result.effectName = info.effectName;
      result.gains = summary.gains;
    } else if (id === 'charge') {
      if (this.mode !== 'classic' && this.equippedAbilities.length > 0) {
        this.addAbilityCharge(50, 'shop');
        this.addFrenzy(15);
        result.abilityCharge = 50;
        result.frenzy = 15;
      } else {
        this.addFrenzy(35);
        result.abilityCharge = 0;
        result.frenzy = 35;
      }
    }

    if ((this.stats.shopFrenzy || 0) > 0) {
      this.addFrenzy(this.stats.shopFrenzy);
      result.frenzy = this.stats.shopFrenzy;
    }
    this.emit('shopPurchase', result);
    return result;
  }

  // -------------------------------------------------------------------------
  // Blood pacts: augment + permanent run curse after every boss wave
  // -------------------------------------------------------------------------
  rollPactOffer() {
    const pool = UPGRADE_LIST.filter((upgrade) => {
      if ((this.upgradeCounts[upgrade.id] || 0) >= upgrade.maxStacks) return false;
      return upgrade.rarity === 'legendary' || upgrade.rarity === 'epic';
    });
    if (!pool.length) return null;
    const legendary = pool.filter((u) => u.rarity === 'legendary');
    const source = legendary.length ? legendary : pool;
    const augment = source[Math.floor(this.rng() * source.length) % source.length];
    const salt = Math.floor(this.rng() * 100000);
    let curse = null;
    if (this.vendingWorsePactPending) {
      curse = pickWorseCurse(this.curses, salt) || pickCurse(this.curses, salt);
      this.vendingWorsePactPending = false;
    } else {
      curse = pickCurse(this.curses, salt);
    }
    if (!curse) return null;
    return { augmentId: augment.id, augment, curse };
  }

  takePact() {
    if (this.state !== 'levelclear' || !this.isRogueliteLike()) return null;
    const offer = this.pactOffer;
    if (!offer) return null;
    const upgrade = UPGRADES[offer.augmentId];
    const curse = offer.curse;
    if (!upgrade || !curse) return null;
    const owned = this.upgradeCounts[upgrade.id] || 0;
    if (owned >= upgrade.maxStacks) return null;

    this.pactOffer = null;
    this.upgradeCounts[upgrade.id] = owned + 1;
    this.curses.push(curse.id);
    this.recomputeStats();
    this.runStats.pacts++;
    if (upgrade.id === 'extraLife') {
      this.lives = Math.min(this.getMaxLives(), this.lives + 1);
      this.emit('extraLife', { lives: this.lives, reason: 'pact' });
    }
    if (upgrade.evolution) {
      this.runStats.evolutions++;
      this.emit('evolutionGained', {
        id: upgrade.id,
        name: upgrade.name,
        color: upgrade.color,
        icon: upgrade.icon,
      });
    }
    if (curse.id === 'fragile') {
      this.lives = Math.max(1, Math.min(this.getMaxLives(), this.lives));
    }
    if (typeof upgrade.onPick === 'function') upgrade.onPick(this);
    this.pact = { augmentId: upgrade.id, curseId: curse.id };
    this.emit('curseGain', {
      id: curse.id,
      name: curse.name,
      desc: curse.desc,
      icon: curse.icon,
      curses: [...this.curses],
    });
    const payload = {
      augmentId: upgrade.id,
      augmentName: upgrade.name,
      curseId: curse.id,
      curseName: curse.name,
      curses: [...this.curses],
    };
    this.emit('pactTaken', payload);
    return payload;
  }

  declinePact() {
    if (!this.pactOffer) return false;
    this.pactOffer = null;
    this.emit('pactDeclined', { level: this.level });
    return true;
  }

  // -------------------------------------------------------------------------
  // Inter-wave events ("Wydarzenia między falami")
  // -------------------------------------------------------------------------
  getEventResources(prevEventId = this.lastEventId) {
    const upgradableAugments = Object.keys(this.upgradeCounts || {}).filter((uid) => {
      const card = UPGRADES[uid];
      return (
        card &&
        !card.evolution &&
        (this.upgradeCounts[uid] || 0) > 0 &&
        this.upgradeCounts[uid] < card.maxStacks
      );
    }).length;
    return {
      tokens: this.tokens,
      lives: this.lives,
      shield: this.shield,
      curses: this.curses.length,
      upgradableAugments,
      prevEventId,
    };
  }

  resolveEvent(choiceId) {
    if (this.state !== 'levelclear' || !this.isRogueliteLike()) return null;
    const offer = this.eventOffer;
    if (!offer) return null;
    const def = getEvent(offer.id);
    const choice = def ? def.choices.find((c) => c.id === choiceId) : null;
    if (!def || !choice) return null;
    const avail = choiceAvailability(choice, this.getEventResources());
    if (avail.disabled) return null;
    const effect = choice.effect || {};
    const result = {
      eventId: def.id,
      eventName: def.name,
      choiceId: choice.id,
      choiceLabel: choice.label,
      tokens: 0,
      score: 0,
      frenzy: 0,
      shield: 0,
      life: 0,
      abilityCharge: 0,
      curse: null,
      cursePurged: null,
      tempered: null,
      freeReroll: 0,
      gamble: null,
      offers: [...this.offers],
    };
    if (choice.cost) {
      if (choice.cost.tokens) {
        const paid = Math.min(this.tokens, choice.cost.tokens);
        this.tokens -= paid;
        this.runStats.tokensSpent += paid;
        result.tokens -= paid;
      }
      if (choice.cost.life) {
        const before = this.lives;
        this.lives = Math.max(1, this.lives - choice.cost.life);
        result.life -= before - this.lives;
        this.emit('extraLife', { lives: this.lives, reason: 'event' });
      }
      if (choice.cost.shield) {
        const paid = Math.min(this.shield, choice.cost.shield);
        this.shield = Math.max(0, this.shield - paid);
        result.shield -= paid;
      }
    }
    if (effect.curse) {
      const curse = pickCurse(this.curses, Math.floor(this.rng() * 100000));
      if (curse) {
        this.curses.push(curse.id);
        this.recomputeStats();
        if (curse.id === 'fragile') {
          this.lives = Math.max(1, Math.min(this.getMaxLives(), this.lives));
        }
        result.curse = {
          id: curse.id,
          name: curse.name,
          desc: curse.desc,
          icon: curse.icon,
          color: curse.color,
        };
        this.emit('curseGain', {
          id: curse.id,
          name: curse.name,
          desc: curse.desc,
          icon: curse.icon,
          curses: [...this.curses],
          source: 'event',
        });
      }
    }
    if (effect.purgeCurse && this.curses.length > 0) {
      const idx = Math.floor(this.rng() * this.curses.length) % this.curses.length;
      const [curseId] = this.curses.splice(idx, 1);
      this.recomputeStats();
      result.cursePurged = curseId;
      this.emit('cursePurged', { curseId, curses: [...this.curses] });
    }
    if (effect.temper) {
      const candidates = Object.keys(this.upgradeCounts || {}).filter((uid) => {
        const card = UPGRADES[uid];
        return (
          card &&
          !card.evolution &&
          (this.upgradeCounts[uid] || 0) > 0 &&
          this.upgradeCounts[uid] < card.maxStacks
        );
      });
      if (candidates.length > 0) {
        const pick = candidates[Math.floor(this.rng() * candidates.length) % candidates.length];
        const card = UPGRADES[pick];
        this.upgradeCounts[pick] = (this.upgradeCounts[pick] || 0) + 1;
        this.recomputeStats();
        if (pick === 'extraLife') {
          this.lives = Math.min(this.getMaxLives(), this.lives + 1);
          this.emit('extraLife', { lives: this.lives, reason: 'event' });
        }
        if (typeof card.onPick === 'function') card.onPick(this);
        result.tempered = { id: pick, stacks: this.upgradeCounts[pick] };
        this.emit('augmentTempered', { id: pick, stacks: this.upgradeCounts[pick] });
      }
    }
    if (effect.gamble === 'life') {
      const win = this.rng() < 0.5;
      if (win) {
        if (this.lives < this.getMaxLives()) {
          this.lives++;
          result.life += 1;
        }
        result.score += this.addScore(600, { raw: true });
        result.gamble = 'win';
      } else {
        if (this.lives > 1) {
          this.lives -= 1;
          result.life -= 1;
        }
        result.gamble = 'lose';
      }
      this.emit('extraLife', { lives: this.lives, reason: 'event' });
    } else if (effect.gamble === 'tokens') {
      const win = this.rng() < 0.55;
      if (win) {
        result.tokens += this.addTokens(5, 'event');
        result.score += this.addScore(400, { raw: true });
        result.gamble = 'win';
      } else {
        result.gamble = 'lose';
      }
    }
    if (effect.tokens) result.tokens += this.addTokens(effect.tokens, 'event');
    if (effect.score) result.score += this.addScore(effect.score, { raw: true });
    if (effect.frenzy) {
      this.addFrenzy(effect.frenzy);
      result.frenzy = effect.frenzy;
    }
    if (effect.shield) result.shield += this.addShield(effect.shield, 'event');
    if (effect.abilityCharge) {
      this.addAbilityCharge(effect.abilityCharge, 'event');
      result.abilityCharge = effect.abilityCharge;
    }
    if (effect.freeReroll) {
      const bonus = typeof effect.freeReroll === 'number' ? effect.freeReroll : 1;
      this.draftFreeReroll = (this.draftFreeReroll || 0) + bonus;
      result.freeReroll = bonus;
    }
    this.runStats.eventsResolved++;
    this.eventOffer = null;
    this.emit('eventResolved', plainClone(result));
    return result;
  }

  // -------------------------------------------------------------------------
  // Mid-run save / resume snapshot
  // -------------------------------------------------------------------------
  serialize() {
    const rngState = typeof this.rng.getState === 'function' ? this.rng.getState() : null;
    const eaten = [];
    for (const p of this.maze.pellets) if (p.eaten) eaten.push(`${p.c},${p.r}`);
    return {
      v: 1,
      mode: this.mode,
      seed: this.seed,
      ascension: this.ascension,
      character: this.character,
      time: this.time,
      state: this.state,
      rngState,
      level: this.level,
      bossrushStage: this.bossrushStage,
      score: this.score,
      lives: this.lives,
      tokens: this.tokens,
      upgradeCounts: { ...this.upgradeCounts },
      curses: [...this.curses],
      pact: this.pact ? { ...this.pact } : null,
      pactOffer: this.pactOffer
        ? {
            augmentId: this.pactOffer.augmentId,
            curseId: this.pactOffer.curse ? this.pactOffer.curse.id : null,
          }
        : null,
      eventOffer: this.eventOffer ? plainClone(this.eventOffer) : null,
      lastEventId: this.lastEventId,
      lastContractId: this.lastContractId,
      contract: this.contract ? plainClone(this.contract) : null,
      mutatorId: this.mutator ? this.mutator.id : null,
      cycle: this.cycle,
      runStats: {
        ...this.runStats,
        bossIds: Array.isArray(this.runStats.bossIds) ? [...this.runStats.bossIds] : [],
      },
      nextExtraLife: this.nextExtraLife,
      frenzyMeter: this.frenzyMeter,
      shield: this.shield,
      offers: [...this.offers],
      freeRerollUsed: this.freeRerollUsed,
      draftFreeReroll: this.draftFreeReroll || 0,
      recycleUsed: this.recycleUsed,
      discardPending: this.discardPending,
      doublePickRemaining: this.doublePickRemaining,
      pendingBossRushClear: this.pendingBossRushClear,
      ghostCombo: this.ghostCombo,
      pendingCombo: this.pendingCombo,
      powerTimer: this.powerTimer,
      powerId: this.powerId,
      frenzyTimer: this.frenzyTimer,
      invulnTimer: this.invulnTimer,
      feverTimer: this.feverTimer,
      hasteTimer: this.hasteTimer,
      hasteBoost: this.hasteBoost,
      magnetTimer: this.magnetTimer,
      slowTimer: this.slowTimer,
      slowFactor: this.slowFactor,
      afterFrenzyTimer: this.afterFrenzyTimer,
      turnCooldown: this.turnCooldown,
      shieldRegenTimer: this.shieldRegenTimer,
      powerGhostsEaten: this.powerGhostsEaten,
      goldenShieldCooldown: this.goldenShieldCooldown,
      nearMissCooldown: this.nearMissCooldown || 0,
      playTime: this.playTime,
      dotsLife: this.dotsLife,
      dotsEatenLevel: this.dotsEatenLevel,
      powerPelletsThisWave: this.powerPelletsThisWave,
      pelletsRemaining: this.pelletsRemaining,
      readyTimer: this.readyTimer,
      deathTimer: this.deathTimer,
      fruit: this.fruit ? { ...this.fruit } : null,
      eatenPellets: eaten,
      hazards: this.hazards ? plainClone(this.hazards) : null,
      pac: plainClone(this.pac),
      ghosts: plainClone(this.ghosts),
      pendingGhosts: plainClone(this.pendingGhosts || []),
      pacTrail: plainClone(this.pacTrail || []),
      guardBlocks: plainClone(this.guardBlocks || []),
      abilities: this.abilities ? { ...this.abilities } : null,
      equippedAbilities: Array.isArray(this.equippedAbilities)
        ? this.equippedAbilities.map((s) => {
            const slot = {
              id: s.id,
              level: s.level,
              charge: s.charge,
              activeTimer: s.activeTimer || 0,
            };
            if (s.charges !== undefined) slot.charges = s.charges;
            return slot;
          })
        : [],
      pacHistory: Array.isArray(this.pacHistory) ? this.pacHistory.map((p) => ({ x: p.x, y: p.y })) : [],
      powerZones: Array.isArray(this.powerZones) ? plainClone(this.powerZones) : [],
      activeBeam: this.activeBeam ? { ...this.activeBeam } : null,
      goldCourier: this.goldCourier ? { ...this.goldCourier, dir: { ...this.goldCourier.dir } } : null,
      courierSpawnedThisWave: !!this.courierSpawnedThisWave,
      overchargeZone: this.overchargeZone ? { ...this.overchargeZone } : null,
      overchargeSpawnedThisWave: !!this.overchargeSpawnedThisWave,
      aegisTimer: this.aegisTimer || 0,
      sprintTimer: this.sprintTimer || 0,
      sprintBoost: this.sprintBoost || 0,
      sprintMagnet: this.sprintMagnet || 0,
      dashTimer: this.dashTimer,
      dashSpeed: this.dashSpeed,
      dashSeq: this.dashSeq || 0,
      freezeTimer: this.freezeTimer,
      freezeFactor: this.freezeFactor,
      slideLock: this.slideLock,
      slidePending: this.slidePending,
      portalCooldown: this.portalCooldown,
      beltPushed: this.beltPushed,
      ghostMode: this.ghostMode,
      ghostModeIndex: this.ghostModeIndex,
      ghostModeTimer: Number.isFinite(this.ghostModeTimer) ? this.ghostModeTimer : null,
      victoryShown: !!this.victoryShown,
      // v1.3 augment state
      bankPulseRemainder: this.bankPulseRemainder || 0,
      dashCounter: this.dashCounter || 0,
      fakeShadows: plainClone(this.fakeShadows || []),
      nextShadowId: this.nextShadowId || 1,
      tokensAtWaveStart: this.tokensAtWaveStart,
      shopSpentThisWave: this.shopSpentThisWave || 0,
      spiritLoanDebt: this.spiritLoanDebt || 0,
      spiritLoanUsed: !!this.spiritLoanUsed,
      lastBiteTimer: this.lastBiteTimer || 0,
      lastBiteTriggered: !!this.lastBiteTriggered,
      vendingContractUsed: !!this.vendingContractUsed,
      vendingWorsePactPending: !!this.vendingWorsePactPending,
      dashUsedThisWave: !!this.dashUsedThisWave,
      waveScore: this.waveScore || 0,
    };
  }

  /**
   * Restore a mid-run snapshot (from save.activeRun). Defensive: on any invalid
   * or corrupted data returns false and leaves the menu state untouched.
   */
  loadSnapshot(snapshot) {
    try {
      if (!snapshot || typeof snapshot !== 'object' || snapshot.v !== 1) return false;
      if (!['ready', 'playing'].includes(snapshot.state)) return false;
      if (!['roguelite', 'classic', 'daily', 'bossrush', 'precision', 'zen'].includes(snapshot.mode)) return false;
      const mode = snapshot.mode;
      const level = Math.max(1, Math.floor(numOr(snapshot.level, 1)));
      const seed = typeof snapshot.seed === 'string' && snapshot.seed.length > 0 ? snapshot.seed : null;
      if (seed === null && snapshot.seed !== null) return false;

      this.mode = mode;
      this.seed = seed === null ? 'SNAPSHOT' : seed;
      this.ascension =
        mode === 'roguelite' || mode === 'precision'
          ? clampAscension(snapshot.ascension)
          : 0;
      this.character =
        this.isRogueliteLike() &&
        typeof snapshot.character === 'string' &&
        Object.prototype.hasOwnProperty.call(CHARACTERS, snapshot.character)
          ? snapshot.character
          : null;
      this.rng = makeRng(this.seed);
      if (
        typeof this.rng.setState === 'function' &&
        (Number.isFinite(snapshot.rngState) ||
          (snapshot.rngState !== null && typeof snapshot.rngState === 'object'))
      ) {
        this.rng.setState(snapshot.rngState);
      }
      this.time = Math.max(0, numOr(snapshot.time, 0));
      this.events = [];
      this.level = level;
      this.bossrushStage = Math.max(1, Math.floor(numOr(snapshot.bossrushStage, 1)));
      this.ascensionMods = getAscensionMods(this.ascension);

      const counts = {};
      if (snapshot.upgradeCounts && typeof snapshot.upgradeCounts === 'object') {
        for (const [id, value] of Object.entries(snapshot.upgradeCounts)) {
          const card = UPGRADES[id];
          if (!card) continue;
          const n = Math.max(0, Math.min(99, Math.floor(numOr(value, 0))));
          if (n > 0) counts[id] = Math.min(n, card.maxStacks || 99);
        }
      }
      this.upgradeCounts = counts;
      const curses = [];
      if (Array.isArray(snapshot.curses)) {
        for (const id of snapshot.curses) {
          if (getCurse(id) && !curses.includes(id)) curses.push(id);
        }
      }
      this.curses = curses;
      this.recomputeStats();

      this.score = Math.max(0, Math.floor(numOr(snapshot.score, 0)));
      this.lives = Math.max(1, Math.floor(numOr(snapshot.lives, START_LIVES)));
      this.tokens = Math.max(0, Math.floor(numOr(snapshot.tokens, 0)));
      this.runStats = blankRunStats();
      if (snapshot.runStats && typeof snapshot.runStats === 'object') {
        for (const key of Object.keys(this.runStats)) {
          if (key === 'bossIds') continue;
          if (Number.isFinite(Number(snapshot.runStats[key]))) {
            this.runStats[key] = Number(snapshot.runStats[key]);
          }
        }
        if (Array.isArray(snapshot.runStats.bossIds)) {
          const seen = new Set();
          this.runStats.bossIds = snapshot.runStats.bossIds
            .filter((id) => typeof id === 'string' && id.length > 0 && id.length <= 40)
            .filter((id) => (seen.has(id) ? false : (seen.add(id), true)))
            .slice(0, 64);
        }
      }
      this.nextExtraLife = Math.max(1, numOr(snapshot.nextExtraLife, 2500));
      this.frenzyMeter = Math.max(0, numOr(snapshot.frenzyMeter, 0));
      this.shield = Math.max(0, Math.floor(numOr(snapshot.shield, 0)));
      this.offers = Array.isArray(snapshot.offers)
        ? snapshot.offers.filter((id) => typeof id === 'string' && UPGRADES[id])
        : [];
      this.freeRerollUsed = !!snapshot.freeRerollUsed;
      this.draftFreeReroll = Math.max(0, Math.floor(numOr(snapshot.draftFreeReroll, 0)));
      this.recycleUsed = !!snapshot.recycleUsed;
      this.discardPending = !!snapshot.discardPending;
      this.doublePickRemaining = Math.max(0, Math.floor(numOr(snapshot.doublePickRemaining, 0)));
      this.pendingBossRushClear = !!snapshot.pendingBossRushClear;
      this.victoryShown = !!snapshot.victoryShown;
      this.bankPulseRemainder = Math.max(0, Math.min(25, numOr(snapshot.bankPulseRemainder, 0)));
      this.dashCounter = Math.max(0, Math.floor(numOr(snapshot.dashCounter, 0)));
      this.maze =
        mode === 'roguelite' && level === 1 && this.ascension === 0 && seed !== null && seed !== ''
          ? createProceduralMaze(1, seed, { starter: true })
          : createMazeForLevel(
              mode === 'classic' ? 1 : level,
              this.isRogueliteLike() ? seed : null,
            );
      this.nextShadowId = Math.max(1, Math.floor(numOr(snapshot.nextShadowId, 1)));
      this.fakeShadows = [];
      const rawShadows = Array.isArray(snapshot.fakeShadows) ? snapshot.fakeShadows : [];
      for (const raw of rawShadows) {
        if (!raw || typeof raw !== 'object') continue;
        const id = Math.floor(numOr(raw.id, 0));
        if (id <= 0 || this.fakeShadows.some((s) => s.id === id)) continue;
        const duration = Math.max(0.1, numOr(raw.duration, 2));
        const timer = Math.min(duration, Math.max(0, numOr(raw.timer, 0)));
        if (timer <= 0) continue;
        this.fakeShadows.push({
          id,
          x: numOr(raw.x, this.maze.pacStart.x),
          y: numOr(raw.y, this.maze.pacStart.y),
          timer,
          duration,
          targets: [],
        });
      }
      if (this.fakeShadows.length > 0) {
        const maxId = Math.max(...this.fakeShadows.map((s) => s.id));
        if (this.nextShadowId <= maxId) this.nextShadowId = maxId + 1;
      }
      this.tokensAtWaveStart = Math.max(0, Math.floor(numOr(snapshot.tokensAtWaveStart, this.tokens)));
      this.shopSpentThisWave = Math.max(0, Math.floor(numOr(snapshot.shopSpentThisWave, 0)));
      this.spiritLoanDebt = Math.max(0, Math.floor(numOr(snapshot.spiritLoanDebt, 0)));
      this.spiritLoanUsed = !!snapshot.spiritLoanUsed;
      this.lastBiteTimer = Math.max(0, Math.min(3, numOr(snapshot.lastBiteTimer, 0)));
      this.lastBiteTriggered = !!snapshot.lastBiteTriggered;
      this.vendingContractUsed = !!snapshot.vendingContractUsed;
      this.vendingWorsePactPending = !!snapshot.vendingWorsePactPending;
      this.dashUsedThisWave = !!snapshot.dashUsedThisWave;
      this.waveScore = Math.max(0, Math.floor(numOr(snapshot.waveScore, 0)));
      const eatenSet = new Set(
        Array.isArray(snapshot.eatenPellets)
          ? snapshot.eatenPellets.filter((key) => typeof key === 'string')
          : [],
      );
      let eatenCount = 0;
      for (const p of this.maze.pellets) {
        if (eatenSet.has(`${p.c},${p.r}`)) {
          p.eaten = true;
          eatenCount++;
        }
      }
      for (const row of this.maze.pelletGrid) {
        if (!row) continue;
        for (const p of row) {
          if (p && eatenSet.has(`${p.c},${p.r}`)) p.eaten = true;
        }
      }
      this.pelletsRemaining = Math.max(0, this.maze.totalPellets - eatenCount);
      this.cycle = getCycle(mode === 'classic' ? 1 : level);
      this.dotsEatenLevel = Math.max(0, Math.floor(numOr(snapshot.dotsEatenLevel, 0)));
      this.powerPelletsThisWave = Math.max(0, Math.floor(numOr(snapshot.powerPelletsThisWave, 0)));
      this.walls = [];

      this.mutator = null;
      this.mutatorMods = {};
      if (mode !== 'classic' && mode !== 'bossrush' && snapshot.mutatorId) {
        const active = this.getActiveMutator(level);
        if (active && active.id === snapshot.mutatorId) {
          this.mutator = active;
          this.mutatorMods = active.mods;
        }
      }

      const rawHazards = snapshot.hazards && typeof snapshot.hazards === 'object'
        ? plainClone(snapshot.hazards)
        : null;
      if (rawHazards) {
        for (const key of ['types', 'belts', 'ices', 'portals', 'doors', 'lasers']) {
          if (!Array.isArray(rawHazards[key])) rawHazards[key] = [];
        }
        rawHazards.level = level;
      }
      this.hazards = rawHazards || {
        level,
        types: [],
        belts: [],
        ices: [],
        portals: [],
        doors: [],
        lasers: [],
      };
      this.hazardField = buildHazardField(this.hazards);

      const rawFruit = snapshot.fruit && typeof snapshot.fruit === 'object' ? snapshot.fruit : {};
      this.fruit = {
        active: !!rawFruit.active,
        timer: Math.max(0, numOr(rawFruit.timer, 0)),
        spawned: Math.max(0, Math.floor(numOr(rawFruit.spawned, 0))),
        nextThreshold: Math.max(1, Math.floor(numOr(rawFruit.nextThreshold, 1))),
        x: numOr(rawFruit.x, this.maze.fruitSpot.x),
        y: numOr(rawFruit.y, this.maze.fruitSpot.y),
      };

      this.contract =
        snapshot.contract && typeof snapshot.contract === 'object'
          ? plainClone(snapshot.contract)
          : null;
      this.lastContractId =
        typeof snapshot.lastContractId === 'string' ? snapshot.lastContractId : null;
      this.pact = snapshot.pact && typeof snapshot.pact === 'object' ? plainClone(snapshot.pact) : null;
      this.pactOffer = null;
      if (snapshot.pactOffer && typeof snapshot.pactOffer === 'object') {
        const aug = UPGRADES[snapshot.pactOffer.augmentId];
        const curse = getCurse(snapshot.pactOffer.curseId);
        if (aug && curse && (this.upgradeCounts[aug.id] || 0) < aug.maxStacks) {
          this.pactOffer = { augmentId: aug.id, augment: aug, curse };
        }
      }
      this.eventOffer = null;
      if (snapshot.eventOffer && typeof snapshot.eventOffer === 'object' && this.isRogueliteLike()) {
        this.eventOffer = refreshEventOffer(snapshot.eventOffer, this.getEventResources());
      }
      this.lastEventId = typeof snapshot.lastEventId === 'string' ? snapshot.lastEventId : null;

      this.ghostCombo = Math.max(0, Math.floor(numOr(snapshot.ghostCombo, 0)));
      this.pendingCombo = Math.max(0, Math.floor(numOr(snapshot.pendingCombo, 0)));
      this.powerTimer = Math.max(0, numOr(snapshot.powerTimer, 0));
      this.powerId = Math.max(0, Math.floor(numOr(snapshot.powerId, 0)));
      this.frenzyTimer = Math.max(0, numOr(snapshot.frenzyTimer, 0));
      this.invulnTimer = Math.max(0, numOr(snapshot.invulnTimer, 0));
      this.feverTimer = Math.max(0, numOr(snapshot.feverTimer, 0));
      this.hasteTimer = Math.max(0, numOr(snapshot.hasteTimer, 0));
      this.hasteBoost = Math.max(1, numOr(snapshot.hasteBoost, 1));
      this.magnetTimer = Math.max(0, numOr(snapshot.magnetTimer, 0));
      this.slowTimer = Math.max(0, numOr(snapshot.slowTimer, 0));
      this.slowFactor = Math.max(0.05, Math.min(1, numOr(snapshot.slowFactor, 0.45)));
      this.afterFrenzyTimer = Math.max(0, numOr(snapshot.afterFrenzyTimer, 0));
      this.turnCooldown = Math.max(0, numOr(snapshot.turnCooldown, 0));
      this.shieldRegenTimer = Math.max(0, numOr(snapshot.shieldRegenTimer, 0));
      this.powerGhostsEaten = Math.max(0, Math.floor(numOr(snapshot.powerGhostsEaten, 0)));
      this.goldenShieldCooldown = Math.max(0, numOr(snapshot.goldenShieldCooldown, 0));
      this.nearMissCooldown = Math.max(0, numOr(snapshot.nearMissCooldown, 0));
      this.playTime = Math.max(0, numOr(snapshot.playTime, 0));
      this.dotsLife = Math.max(0, Math.floor(numOr(snapshot.dotsLife, 0)));
      this.readyTimer = Math.max(0, numOr(snapshot.readyTimer, 0));
      this.deathTimer = 0;

      this.equippedAbilities = [];
      if (mode !== 'classic') {
        if (Array.isArray(snapshot.equippedAbilities)) {
          for (const raw of snapshot.equippedAbilities) {
            if (this.equippedAbilities.length >= MAX_ABILITY_SLOTS) break;
            if (!raw || typeof raw !== 'object' || !isAbilityId(raw.id)) continue;
            if (this.equippedAbilities.some((s) => s.id === raw.id)) continue;
            const charge = Math.max(0, Math.min(ABILITY_MAX_CHARGE, numOr(raw.charge, 0)));
            const slot = {
              id: raw.id,
              level: Math.max(1, Math.min(MAX_ABILITY_LEVEL, Math.floor(numOr(raw.level, 1)))),
              charge,
              activeTimer: Math.max(0, numOr(raw.activeTimer, 0)),
            };
            if (raw.id === 'dash') {
              const maxCharges = this.getDashMaxCharges();
              if (raw.charges !== undefined && Number.isFinite(Number(raw.charges))) {
                slot.charges = Math.max(0, Math.min(maxCharges, Math.floor(Number(raw.charges))));
                slot.charge =
                  slot.charges >= maxCharges
                    ? ABILITY_MAX_CHARGE
                    : Math.min(ABILITY_MAX_CHARGE - 0.001, charge);
              } else {
                // Migrate old single-charge saves: a full bar becomes a full 2-charge stock,
                // a partial bar becomes recharge progress toward the first charge.
                slot.charges = charge >= ABILITY_MAX_CHARGE ? maxCharges : 0;
                slot.charge = slot.charges >= maxCharges ? ABILITY_MAX_CHARGE : charge;
              }
            }
            this.equippedAbilities.push(slot);
          }
        }
      }
      this.syncAbilitiesMap();
      this.pacHistory = Array.isArray(snapshot.pacHistory)
        ? snapshot.pacHistory
            .filter((p) => p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)))
            .slice(-12)
            .map((p) => ({ x: Number(p.x), y: Number(p.y) }))
        : [];
      this.pacHistoryTimer = 0;
      this.powerZones = Array.isArray(snapshot.powerZones)
        ? snapshot.powerZones
            .filter((z) => z && (z.kind === 'decoy' || z.kind === 'gravity') && numOr(z.timer, 0) > 0)
            .map((z) => ({
              kind: z.kind,
              x: numOr(z.x, this.maze.pacStart.x),
              y: numOr(z.y, this.maze.pacStart.y),
              r: Math.max(0.5, numOr(z.r, 1.5)),
              timer: Math.max(0, numOr(z.timer, 0)),
              maxTimer: Math.max(0.1, numOr(z.maxTimer, 4)),
            }))
        : [];
      this.activeBeam =
        snapshot.activeBeam && typeof snapshot.activeBeam === 'object' && numOr(snapshot.activeBeam.timer, 0) > 0
          ? {
              x0: numOr(snapshot.activeBeam.x0, this.maze.pacStart.x),
              y0: numOr(snapshot.activeBeam.y0, this.maze.pacStart.y),
              x1: numOr(snapshot.activeBeam.x1, this.maze.pacStart.x),
              y1: numOr(snapshot.activeBeam.y1, this.maze.pacStart.y),
              timer: Math.max(0, numOr(snapshot.activeBeam.timer, 0)),
              maxTimer: Math.max(0.05, numOr(snapshot.activeBeam.maxTimer, 0.45)),
              color: typeof snapshot.activeBeam.color === 'string' ? snapshot.activeBeam.color : '#ff4fd8',
            }
          : null;
      this.aegisTimer = Math.max(0, numOr(snapshot.aegisTimer, 0));
      this.sprintTimer = Math.max(0, numOr(snapshot.sprintTimer, 0));
      this.sprintBoost = Math.max(0, numOr(snapshot.sprintBoost, 0));
      this.sprintMagnet = Math.max(0, numOr(snapshot.sprintMagnet, 0));
      this.courierSpawnedThisWave = !!snapshot.courierSpawnedThisWave;
      this.overchargeSpawnedThisWave = !!snapshot.overchargeSpawnedThisWave;
      this.goldCourier =
        snapshot.goldCourier &&
        typeof snapshot.goldCourier === 'object' &&
        numOr(snapshot.goldCourier.timer, 0) > 0
          ? {
              x: numOr(snapshot.goldCourier.x, this.maze.pacStart.x),
              y: numOr(snapshot.goldCourier.y, this.maze.pacStart.y),
              dir:
                snapshot.goldCourier.dir && typeof snapshot.goldCourier.dir === 'object'
                  ? {
                      x: numOr(snapshot.goldCourier.dir.x, 1),
                      y: numOr(snapshot.goldCourier.dir.y, 0),
                    }
                  : { x: 1, y: 0 },
              speed: Math.max(2, Math.min(10, numOr(snapshot.goldCourier.speed, 6.2))),
              timer: Math.max(0, numOr(snapshot.goldCourier.timer, 12)),
              maxTimer: Math.max(1, numOr(snapshot.goldCourier.maxTimer, 12)),
            }
          : null;
      this.overchargeZone =
        snapshot.overchargeZone &&
        typeof snapshot.overchargeZone === 'object' &&
        numOr(snapshot.overchargeZone.timer, 0) > 0
          ? {
              cx: numOr(snapshot.overchargeZone.cx, this.maze.pacStart.x),
              cy: numOr(snapshot.overchargeZone.cy, this.maze.pacStart.y),
              r: Math.max(1, Math.min(8, numOr(snapshot.overchargeZone.r, 3.5))),
              timer: Math.max(0, numOr(snapshot.overchargeZone.timer, 10)),
              maxTimer: Math.max(1, numOr(snapshot.overchargeZone.maxTimer, 10)),
            }
          : null;
      this.dashTimer = Math.max(0, numOr(snapshot.dashTimer, 0));
      this.dashSpeed = Math.max(0.5, numOr(snapshot.dashSpeed, 2.5));
      this.dashSeq = Math.max(0, Math.floor(numOr(snapshot.dashSeq, 0)));
      this.freezeTimer = Math.max(0, numOr(snapshot.freezeTimer, 0));
      this.freezeFactor = Math.max(0.05, Math.min(1, numOr(snapshot.freezeFactor, 0.42)));
      this.slideLock = Math.max(0, numOr(snapshot.slideLock, 0));
      this.slidePending = !!snapshot.slidePending;
      this.portalCooldown = Math.max(0, numOr(snapshot.portalCooldown, 0));
      this.beltPushed = !!snapshot.beltPushed;

      const start = this.maze.pacStart;
      const rawPac = snapshot.pac && typeof snapshot.pac === 'object' ? snapshot.pac : {};
      this.pac = {
        x: numOr(rawPac.x, start.x),
        y: numOr(rawPac.y, start.y),
        dir: dirOr(rawPac.dir, LEFT),
        nextDir: dirOr(rawPac.nextDir, LEFT),
        moving: !!rawPac.moving,
      };
      this.pacTrail = Array.isArray(snapshot.pacTrail)
        ? snapshot.pacTrail
            .filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y))
            .map((p) => ({ x: p.x, y: p.y }))
        : [];
      this.guardBlocks = Array.isArray(snapshot.guardBlocks)
        ? snapshot.guardBlocks
            .filter(
              (b) =>
                b &&
                typeof b.key === 'string' &&
                Number.isFinite(Number(b.ttl)) &&
                Number.isFinite(Number(b.c)) &&
                Number.isFinite(Number(b.r)),
            )
            .map((b) => ({
              key: b.key,
              c: Number(b.c),
              r: Number(b.r),
              ttl: Math.max(0, Number(b.ttl)),
              ghostId: typeof b.ghostId === 'string' ? b.ghostId : '',
            }))
        : [];

      const sanitizeGhost = (g, index) => {
        if (!g || typeof g !== 'object' || typeof g.id !== 'string') return null;
        const def = GHOST_DEFS[g.id];
        if (!def) return null;
        const home = ghostHomeFor(def, this.maze);
        const ghost = {
          ...this.createGhost(g.id, index, def, {}),
          ...plainClone(g),
          index,
        };
        ghost.home = g.home && typeof g.home === 'object' ? { ...g.home } : home;
        ghost.scatter = g.scatter && typeof g.scatter === 'object' ? { ...g.scatter } : { x: home.x, y: home.y };
        ghost.dir = dirOr(g.dir, LEFT);
        ghost.waypoints = Array.isArray(g.waypoints)
          ? g.waypoints
              .filter((w) => w && Number.isFinite(w.x) && Number.isFinite(w.y))
              .map((w) => ({ x: w.x, y: w.y }))
          : [];
        ghost.x = numOr(g.x, this.maze.houseExit.x);
        ghost.y = numOr(g.y, this.maze.houseExit.y);
        ghost.stunTimer = Math.max(0, Math.min(6, numOr(g.stunTimer, 0)));
        ghost.lastRamDash = Number.isFinite(Number(g.lastRamDash)) ? Number(g.lastRamDash) : -1;
        ghost.guardBlock = g.guardBlock && typeof g.guardBlock === 'object' ? { ...g.guardBlock } : null;
        return ghost;
      };
      const rawGhosts = Array.isArray(snapshot.ghosts) ? snapshot.ghosts : [];
      this.ghosts = rawGhosts.map((g, i) => sanitizeGhost(g, i)).filter(Boolean);
      const rawPending = Array.isArray(snapshot.pendingGhosts) ? snapshot.pendingGhosts : [];
      this.pendingGhosts = rawPending.map((g, i) => sanitizeGhost(g, i)).filter(Boolean);
      const shadowIds = new Set(this.fakeShadows.map((s) => s.id));
      for (const ghost of [...this.ghosts, ...this.pendingGhosts]) {
        if (!shadowIds.has(ghost.shadowTarget)) ghost.shadowTarget = null;
      }
      for (const shadow of this.fakeShadows) {
        shadow.targets = this.ghosts
          .filter((ghost) => ghost.shadowTarget === shadow.id)
          .map((ghost) => ghost.index)
          .slice(0, 2);
        for (const ghost of this.ghosts) {
          if (ghost.shadowTarget === shadow.id && !shadow.targets.includes(ghost.index)) {
            ghost.shadowTarget = null;
          }
        }
      }

      this.modeSchedule = buildModeSchedule(level);
      this.ghostModeIndex = Math.max(
        0,
        Math.min(this.modeSchedule.length - 1, Math.floor(numOr(snapshot.ghostModeIndex, 0))),
      );
      this.ghostMode =
        snapshot.ghostMode === 'chase' || snapshot.ghostMode === 'scatter'
          ? snapshot.ghostMode
          : this.modeSchedule[this.ghostModeIndex].mode;
      this.ghostModeTimer =
        snapshot.ghostModeTimer === null || snapshot.ghostModeTimer === undefined
          ? Infinity
          : Math.max(0, numOr(snapshot.ghostModeTimer, 0));

      this.paused = false;
      this.state = snapshot.state;
      if (this.state === 'ready' && this.readyTimer <= 0) this.readyTimer = 0.4;
      return true;
    } catch (err) {
      this.toMenu();
      return false;
    }
  }

  // -------------------------------------------------------------------------
  // Queries
  // -------------------------------------------------------------------------
  getBiome() {
    return getBiome(this.mode === 'classic' ? 1 : this.level);
  }

  getMaxLives() {
    if (this.mode === 'precision') return 1;
    return Math.min(HARD_MAX_LIVES, MAX_LIVES + Math.floor(this.stats.maxLivesBonus || 0));
  }

  getExtraLifeGap() {
    return Math.max(
      2500,
      Math.round(EXTRA_LIFE_EVERY * Math.max(0.3, 1 - (this.stats.extraLifeDiscount || 0))),
    );
  }

  getMaxFrenzyMeter() {
    // Bank Pulsu converts every point above 100 into shields, so the meter
    // itself never stores a second charge while the augment is active.
    if (this.stats && this.stats.bankPulse) return 100;
    return 100 * Math.max(1, Math.floor(this.stats.frenzyCharges || 1));
  }

  isPowerActive() {
    return this.powerTimer > 0 || this.frenzyTimer > 0;
  }

  isFrenzyActive() {
    return this.frenzyTimer > 0;
  }

  getEdibleTimeLeft() {
    return Math.max(this.powerTimer, this.frenzyTimer);
  }

  isPowerFlashing() {
    return this.isPowerActive() && this.getEdibleTimeLeft() <= 2.1;
  }

  isGhostEdible(ghost) {
    if (!ghost) return false;
    if (ghost.state === 'eaten' || ghost.state === 'entering' || ghost.state === 'house') return false;
    if (!this.isPowerActive()) return false;
    return ghost.immunityPowerId !== this.powerId;
  }

  isGhostDangerous(ghost) {
    return (
      (ghost.state === 'normal' || ghost.state === 'leaving') &&
      !this.isGhostEdible(ghost)
    );
  }

  getGhost(id) {
    return this.ghosts.find((ghost) => ghost.id === id) || null;
  }

  isPacInOverchargeZone() {
    const z = this.overchargeZone;
    if (!z || z.timer <= 0) return false;
    return Math.hypot(this.pac.x - z.cx, this.pac.y - z.cy) <= z.r;
  }

  getGlobalScoreMult() {
    let mult = this.stats.scoreMult;
    if (this.frenzyTimer > 0) mult *= this.stats.frenzyScoreMult;
    if (this.feverTimer > 0) mult *= 1.5 + this.stats.crystalFeverBonus;
    if (this.stats.clutch && this.lives === 1) mult *= this.stats.clutchMult;
    mult *= this.stats.riskScoreMult;
    if (this.isPacInOverchargeZone()) mult *= 2;
    if (this.stats.mirrorReward && this.mutator) {
      if (this.mutator.id === 'mirror') mult *= 1.25;
      else if (
        this.mutator.id === 'fog' ||
        this.mutator.id === 'slippery' ||
        this.mutator.id === 'darkTunnel'
      ) {
        mult *= 1.12;
      }
    }
    return mult;
  }

  /** Unique discoveries collected during this run for the Meta Codex. */
  getCodexDiscovery() {
    const ownedKeys = Object.keys(this.upgradeCounts || {}).filter(
      (id) => (this.upgradeCounts[id] || 0) > 0,
    );
    const augments = ownedKeys.filter(
      (id) => UPGRADES[id] && !UPGRADES[id].evolution && !UPGRADES[id].overdrive,
    );
    const evolutions = ownedKeys.filter((id) => UPGRADES[id] && UPGRADES[id].evolution);
    const synergies = activeSynergies(this.upgradeCounts || {}).map((s) => s.id);
    const bosses = [...new Set(Array.isArray(this.runStats.bossIds) ? this.runStats.bossIds : [])];
    const curses = [...new Set(Array.isArray(this.curses) ? this.curses : [])];
    return { augments, evolutions, synergies, bosses, curses };
  }

  getMagnetRadius() {
    let radius = this.stats.magnetRadius;
    if (this.magnetTimer > 0) {
      radius = Math.max(radius, 3.5 * Math.max(0.5, this.stats.fruitEffectMult));
    }
    if (this.sprintTimer > 0 && this.sprintMagnet > 0) {
      radius = Math.max(radius, this.sprintMagnet);
    }
    return radius;
  }

  getPacSpeed() {
    const stats = this.stats;
    let speed = PAC_BASE_SPEED * stats.speedMult * (this.mode === 'precision' ? 1.1 : 1);
    if (this.frenzyTimer > 0) {
      speed *= FRENZY_PAC_SPEED_MULT * (1 + stats.frenzySpeedBonus);
    } else if (this.powerTimer > 0) {
      speed *= 1 + stats.powerPacSpeed;
    }
    if (stats.clutch && this.lives === 1) speed *= 1 + stats.clutchSpeed;
    if ((stats.lastStandSpeed || 0) > 0 && this.lives === 1) speed *= 1 + stats.lastStandSpeed;
    if ((stats.waveStartSpeed || 0) > 0 && this.playTime < 3) speed *= 1 + stats.waveStartSpeed;
    if (this.hasteTimer > 0) speed *= this.hasteBoost || 1;
    if (this.sprintTimer > 0 && this.sprintBoost > 0) speed *= 1 + this.sprintBoost;
    if (this.dashTimer > 0) speed *= this.dashSpeed || 1.6;
    const c = wrapCol(Math.round(this.pac.x), this.maze.cols);
    const r = Math.round(this.pac.y);
    if (isTunnel(c, r, this.maze.cols, this.maze.tunnelRow)) {
      const mutTunnel = this.mutator ? this.mutator.mods.tunnelSpeed || 0 : 0;
      speed *= 1 + stats.tunnelSpeed + mutTunnel;
    }
    return speed;
  }

  isStarterWave() {
    return (
      this.mode === 'roguelite' &&
      this.level === 1 &&
      this.ascension === 0 &&
      this.seed !== null &&
      this.seed !== undefined &&
      this.seed !== ''
    );
  }

  getGhostBaseSpeed() {
    const base = Math.min(GHOST_MAX_SPEED, GHOST_BASE_SPEED + (this.level - 1) * GHOST_LEVEL_SPEED);
    const paced = this.isStarterWave() ? base * 0.88 : base;
    return this.mode === 'precision' ? paced * 1.1 : paced;
  }

  getPowerDuration() {
    const base = Math.max(3.4, 7.2 - (this.level - 1) * 0.3);
    const mutPenalty = this.mutator ? this.mutator.mods.powerBonus || 0 : 0;
    const starterBonus = this.isStarterWave() ? 1.8 : 0;
    const floor = this.ascension > 0 ? 2.8 : 1.2;
    return Math.max(floor, base + starterBonus + this.stats.powerBonus + mutPenalty);
  }

  getFrenzyDuration() {
    const mut = this.mutator ? this.mutator.mods.frenzyDurationMult || 0 : 0;
    const dur = this.stats.frenzyDuration * Math.max(0.25, this.stats.frenzyDurationMult + mut);
    return Math.max(0.5, Math.round(dur * 100) / 100);
  }

  getFruitTierIndex() {
    return Math.min(FRUIT_VALUES.length - 1, Math.max(0, this.level - 1));
  }

  getFruitValue() {
    return Math.round(FRUIT_VALUES[this.getFruitTierIndex()] * this.stats.fruitValueMult);
  }

  getComboMultiplier() {
    return Math.pow(this.stats.comboStep, this.ghostCombo);
  }

  getLevelProgress() {
    if (!this.maze || this.maze.totalPellets === 0) return 0;
    return 1 - this.pelletsRemaining / this.maze.totalPellets;
  }

  getDeathElapsed() {
    return Math.max(0, DYING_TIME - this.deathTimer);
  }

  // -------------------------------------------------------------------------
  // Tokens
  // -------------------------------------------------------------------------
  addTokens(base, source = 'reward') {
    if (!this.isRogueliteLike()) return 0;
    const mut = this.mutator ? this.mutator.mods : {};
    const mult = Math.max(0, (this.stats.tokensMult || 1) * (1 + (mut.tokenGain || 0)));
    const amount = Math.max(0, Math.round(base * mult));
    if (amount <= 0) return 0;
    this.tokens += amount;
    this.runStats.tokens += amount;
    this.emit('tokenGain', { amount, total: this.tokens, source });
    return amount;
  }

  // -------------------------------------------------------------------------
  // Active abilities: 14 draftable powers in 2 equippable slots
  // -------------------------------------------------------------------------
  getDashMaxCharges() {
    const def = abilityDef('dash');
    return Math.max(1, Math.floor((def && def.charges) || 2));
  }

  getDashSlot() {
    return (this.equippedAbilities || []).find((slot) => slot && slot.id === 'dash') || null;
  }

  makePowerSlot(id, level = 1, charge = ABILITY_MAX_CHARGE) {
    const slot = { id, level, charge, activeTimer: 0 };
    if (id === 'dash') {
      // Dash uses a stock of charges (reference: Phase Dash), recharged by eating dots.
      slot.charges = this.getDashMaxCharges();
      slot.charge = ABILITY_MAX_CHARGE;
    }
    return slot;
  }

  canStartDash() {
    const pac = this.pac;
    if (!pac || !this.maze) return false;
    const cx = Math.round(pac.x);
    const cy = Math.round(pac.y);
    const atCenter = Math.abs(pac.x - cx) < EPS && Math.abs(pac.y - cy) < EPS;
    if (!atCenter) return true;
    if (this.canPacEnter(cx, cy, pac.dir)) return true;
    return !!(pac.nextDir && this.canPacEnter(cx, cy, pac.nextDir));
  }

  syncAbilitiesMap() {
    const map = {};
    for (const slot of this.equippedAbilities || []) {
      if (slot.id === 'dash' && slot.charges !== undefined) {
        const ready = Math.floor(slot.charges) > 0;
        map[slot.id] = ready
          ? ABILITY_MAX_CHARGE
          : Math.min(ABILITY_MAX_CHARGE - 1, Math.max(0, numOr(slot.charge, 0)));
      } else {
        map[slot.id] = slot.charge;
      }
    }
    this.abilities = map;
    return map;
  }

  updateAbilities(dt) {
    if (this.mode === 'classic' || !Array.isArray(this.equippedAbilities)) return;
    const mut = this.mutator ? this.mutator.mods : {};
    const mutRate = Math.max(0.25, 1 + (mut.abilityRate || 0));
    for (let i = 0; i < this.equippedAbilities.length; i++) {
      const slot = this.equippedAbilities[i];
      if (slot.activeTimer > 0) slot.activeTimer = Math.max(0, slot.activeTimer - dt);
      // Dash charges refill from eaten dots (handleDotRecharge), not from time.
      if (slot.id === 'dash' && slot.charges !== undefined) continue;
      const before = slot.charge || 0;
      if (before >= ABILITY_MAX_CHARGE) continue;
      const params = getAbilityParams(slot.id, this.stats, slot.level);
      if (!params) continue;
      const next = Math.min(ABILITY_MAX_CHARGE, before + params.chargePerSec * mutRate * dt);
      slot.charge = next;
      if (before < ABILITY_MAX_CHARGE && next >= ABILITY_MAX_CHARGE) {
        const def = abilityDef(slot.id);
        this.emit('abilityCharged', { id: slot.id, name: def ? def.name : slot.id, slot: i });
      }
    }
    this.syncAbilitiesMap();
  }

  /**
   * Add charge % to one slot. Regular slots fill a 100% bar; Dash converts
   * progress into extra stock charges (max 2 by default).
   */
  addSlotCharge(slot, slotIndex, amount, source = 'effect') {
    if (!slot || !(amount > 0)) return false;
    const max = ABILITY_MAX_CHARGE;
    const def = abilityDef(slot.id);
    if (slot.id === 'dash' && slot.charges !== undefined) {
      const maxCharges = this.getDashMaxCharges();
      slot.charges = Math.max(0, Math.min(maxCharges, Math.floor(numOr(slot.charges, 0))));
      if (slot.charges >= maxCharges) {
        slot.charge = max;
        return false;
      }
      let next = Math.max(0, Math.min(max, numOr(slot.charge, 0))) + amount;
      let gained = 0;
      while (next >= max - 1e-9 && slot.charges < maxCharges) {
        slot.charges++;
        gained++;
        next -= max;
      }
      slot.charge = slot.charges >= maxCharges ? max : Math.max(0, Math.min(max - 1e-6, next));
      if (gained > 0) {
        this.emit('abilityCharged', {
          id: slot.id,
          name: def ? def.name : slot.id,
          slot: slotIndex,
          source,
          charges: slot.charges,
          maxCharges,
        });
        return true;
      }
      return false;
    }
    const before = slot.charge || 0;
    if (before >= max) return false;
    const next = Math.min(max, before + amount);
    slot.charge = next;
    if (before < max && next >= max) {
      this.emit('abilityCharged', {
        id: slot.id,
        name: def ? def.name : slot.id,
        slot: slotIndex,
        source,
      });
      return true;
    }
    return false;
  }

  addAbilityCharge(amount, source = 'effect') {
    if (this.mode === 'classic' || !Array.isArray(this.equippedAbilities) || amount <= 0) return;
    for (let i = 0; i < this.equippedAbilities.length; i++) {
      this.addSlotCharge(this.equippedAbilities[i], i, amount, source);
    }
    this.syncAbilitiesMap();
  }

  /** Reference-style dash stock: each eaten pellet advances recharge by 1/N dots. */
  handleDashDotRecharge() {
    if (this.mode === 'classic' || !Array.isArray(this.equippedAbilities)) return;
    const slotIdx = this.equippedAbilities.findIndex((s) => s && s.id === 'dash');
    if (slotIdx < 0) return;
    const slot = this.equippedAbilities[slotIdx];
    if (slot.charges === undefined) return;
    const maxCharges = this.getDashMaxCharges();
    slot.charges = Math.max(0, Math.min(maxCharges, Math.floor(numOr(slot.charges, 0))));
    if (slot.charges >= maxCharges) {
      slot.charge = ABILITY_MAX_CHARGE;
      return;
    }
    const params = getAbilityParams('dash', this.stats, slot.level);
    const dotsNeeded = Math.max(1, Math.floor((params && params.rechargeDots) || 11));
    let next = Math.max(0, Math.min(ABILITY_MAX_CHARGE, numOr(slot.charge, 0))) + ABILITY_MAX_CHARGE / dotsNeeded;
    const beforeCharges = slot.charges;
    while (next >= ABILITY_MAX_CHARGE - 1e-9 && slot.charges < maxCharges) {
      slot.charges++;
      next -= ABILITY_MAX_CHARGE;
    }
    slot.charge = slot.charges >= maxCharges ? ABILITY_MAX_CHARGE : Math.max(0, Math.min(ABILITY_MAX_CHARGE - 1e-6, next));
    if (slot.charges > beforeCharges) {
      this.syncAbilitiesMap();
      this.emit('dashRecharged', {
        id: 'dash',
        slot: slotIdx,
        charges: slot.charges,
        maxCharges,
        x: this.pac.x,
        y: this.pac.y,
      });
    }
  }

  useAbilitySlot(slotIndex) {
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= this.equippedAbilities.length) {
      return false;
    }
    return this.useAbility(this.equippedAbilities[slotIndex].id);
  }

  useAbility(idOrSlot) {
    if (typeof idOrSlot === 'number') return this.useAbilitySlot(idOrSlot);
    const id = idOrSlot;
    if (!isAbilityId(id)) return false;
    if (this.state !== 'playing' || this.paused) return false;
    if (this.mode === 'classic' || !Array.isArray(this.equippedAbilities)) return false;
    const slotIdx = this.equippedAbilities.findIndex((s) => s.id === id);
    if (slotIdx < 0) return false;
    const slot = this.equippedAbilities[slotIdx];
    if (id === 'dash') {
      // Phase Dash: no chaining while a dash is already running.
      if (this.dashTimer > 0) return false;
      if (slot.charges !== undefined) {
        if (Math.floor(numOr(slot.charges, 0)) <= 0) return false;
        if (!this.canStartDash()) return false;
      } else if ((slot.charge || 0) < ABILITY_MAX_CHARGE) {
        return false;
      }
    } else if ((slot.charge || 0) < ABILITY_MAX_CHARGE) {
      return false;
    }

    const def = abilityDef(id);
    const params = getAbilityParams(id, this.stats, slot.level);
    if (id === 'dash' && slot.charges !== undefined) {
      const maxCharges = this.getDashMaxCharges();
      slot.charges = Math.max(0, Math.floor(numOr(slot.charges, 1)) - 1);
      if (slot.charges < maxCharges && (slot.charge || 0) >= ABILITY_MAX_CHARGE - 1e-9) {
        slot.charge = 0;
      }
      if (slot.charges >= maxCharges) slot.charge = ABILITY_MAX_CHARGE;
    } else {
      slot.charge = 0;
    }
    slot.activeTimer = params.duration || 0;
    this.syncAbilitiesMap();
    this.runStats.abilitiesUsed++;
    const payload = { id, name: def.name, level: slot.level, slot: slotIdx, x: this.pac.x, y: this.pac.y };

    if (id === 'dash') {
      this.dashTimer = Math.max(this.dashTimer, params.duration);
      this.dashSpeed = params.speedMult;
      this.invulnTimer = Math.max(this.invulnTimer, params.invuln);
      this.dashSeq = (this.dashSeq || 0) + 1;
      this.dashUsedThisWave = true;
      if ((this.stats.dashMagnet || 0) > 0) {
        this.magnetTimer = Math.max(this.magnetTimer, this.stats.dashMagnet);
        payload.magnet = this.stats.dashMagnet;
      }
      if (this.stats.fakeShadow) {
        this.dashCounter = (this.dashCounter || 0) + 1;
        if (this.dashCounter % 3 === 0) {
          const shadow = this.spawnFakeShadow();
          payload.shadow = shadow.id;
        }
      }
      payload.duration = params.duration;
      payload.invuln = params.invuln;
      payload.speedMult = params.speedMult;
      payload.stun = params.ramStun;
      if (slot.charges !== undefined) {
        payload.charges = slot.charges;
        payload.maxCharges = this.getDashMaxCharges();
      }
    } else if (id === 'blink') {
      const dir = this.pac.dir && (this.pac.dir.x || this.pac.dir.y) ? this.pac.dir : { x: 1, y: 0 };
      let tx = Math.round(this.pac.x);
      let ty = Math.round(this.pac.y);
      let found = null;
      // Prefer phasing across a wall ahead; fallback to forward 3-tile open warp.
      for (let step = 2; step <= params.distance + 1; step++) {
        const cx = wrapCol(tx + dir.x * step, this.maze.cols);
        const cy = ty + dir.y * step;
        if (cy < 0 || cy >= this.maze.rowCount) break;
        if (isPacWalkable(this.maze.rows, cx, cy)) {
          const midX = wrapCol(tx + dir.x * (step - 1), this.maze.cols);
          const midY = ty + dir.y * (step - 1);
          if (!isPacWalkable(this.maze.rows, midX, midY)) {
            found = { x: cx, y: cy };
            break;
          }
          if (!found || step <= params.distance) found = { x: cx, y: cy };
        }
      }
      if (found) {
        this.pac.x = found.x;
        this.pac.y = found.y;
      }
      this.invulnTimer = Math.max(this.invulnTimer, params.invuln);
      this.emit('powerBlink', { x: this.pac.x, y: this.pac.y, fromX: payload.x, fromY: payload.y });
      payload.invuln = params.invuln;
    } else if (id === 'recall') {
      const hist = Array.isArray(this.pacHistory) ? this.pacHistory : [];
      const back = hist.length >= 10 ? hist[0] : hist[0] || { x: this.maze.pacStart.x, y: this.maze.pacStart.y };
      const fromX = this.pac.x;
      const fromY = this.pac.y;
      this.pac.x = back.x;
      this.pac.y = back.y;
      this.invulnTimer = Math.max(this.invulnTimer, params.invuln);
      for (const ghost of this.ghosts) {
        if (ghost.state === 'normal' && !ghost.boss && Math.hypot(ghost.x - this.pac.x, ghost.y - this.pac.y) <= params.radius) {
          ghost.dir = cloneDir({ x: -(ghost.dir.x || 1), y: -(ghost.dir.y || 0) });
        }
      }
      this.emit('powerRecall', { fromX, fromY, x: this.pac.x, y: this.pac.y });
      payload.invuln = params.invuln;
    } else if (id === 'sprint') {
      this.sprintTimer = Math.max(this.sprintTimer, params.duration);
      this.sprintBoost = Math.max(this.sprintBoost, params.speedBoost);
      this.sprintMagnet = Math.max(this.sprintMagnet, params.magnetRadius);
      payload.duration = params.duration;
    } else if (id === 'bomb') {
      const hit = this.applyBomb(params.radius, params.armorDamage);
      payload.radius = params.radius;
      payload.armorDamage = params.armorDamage;
      payload.hit = hit;
      this.reverseNormalGhosts();
    } else if (id === 'freeze') {
      this.freezeTimer = Math.max(this.freezeTimer, params.duration);
      this.freezeFactor = params.slow;
      if (this.powerTimer > 0) this.powerTimer += params.powerExtend;
      if (this.frenzyTimer > 0) this.frenzyTimer += params.powerExtend;
      payload.duration = params.duration;
      payload.slow = params.slow;
    } else if (id === 'decoy') {
      this.powerZones.push({
        kind: 'decoy',
        x: this.pac.x,
        y: this.pac.y,
        r: params.radius,
        timer: params.duration,
        maxTimer: params.duration,
      });
      payload.duration = params.duration;
    } else if (id === 'aegis') {
      this.aegisTimer = Math.max(this.aegisTimer, params.duration);
      payload.duration = params.duration;
    } else if (id === 'fury') {
      this.startPower(params.duration, { x: this.pac.x, y: this.pac.y, source: 'fury' });
      payload.duration = params.duration;
    } else if (id === 'beam') {
      const dir = this.pac.dir && (this.pac.dir.x || this.pac.dir.y) ? this.pac.dir : { x: 1, y: 0 };
      const x0 = Math.round(this.pac.x);
      const y0 = Math.round(this.pac.y);
      let x1 = x0;
      let y1 = y0;
      let dotsEaten = 0;
      for (let step = 1; step < this.maze.cols + this.maze.rowCount; step++) {
        const cx = x0 + dir.x * step;
        const cy = y0 + dir.y * step;
        if (cx < 0 || cx >= this.maze.cols || cy < 0 || cy >= this.maze.rowCount) break;
        if (!isPacWalkable(this.maze.rows, cx, cy)) break;
        x1 = cx;
        y1 = cy;
        const p = this.maze.pelletGrid[cy]?.[cx];
        if (p && !p.eaten && p.type === 'dot') {
          this.consumeAt(cx, cy, { magnet: true });
          dotsEaten++;
        }
        for (const ghost of this.ghosts) {
          if (ghost.state === 'normal' && Math.hypot(ghost.x - cx, ghost.y - cy) <= 0.85) {
            if (ghost.boss && ghost.armor > 0) {
              ghost.armor = Math.max(0, ghost.armor - params.armorDamage);
              this.runStats.armorBreaks++;
            } else {
              ghost.state = 'eaten';
              ghost.waypoints = [];
            }
          }
        }
      }
      this.activeBeam = { x0, y0, x1, y1, timer: 0.45, maxTimer: 0.45, color: def.color };
      this.emit('powerBeam', { x0, y0, x1, y1, dotsEaten, color: def.color });
      payload.dotsEaten = dotsEaten;
    } else if (id === 'gravity') {
      this.powerZones.push({
        kind: 'gravity',
        x: this.pac.x,
        y: this.pac.y,
        r: params.radius,
        timer: params.duration,
        maxTimer: params.duration,
      });
      payload.duration = params.duration;
      payload.radius = params.radius;
    } else if (id === 'vacuum') {
      let dotsEaten = 0;
      const rSq = params.radius * params.radius;
      for (const p of this.maze.pellets) {
        if (p.eaten || p.type !== 'dot') continue;
        const dx = p.c - this.pac.x;
        const dy = p.r - this.pac.y;
        if (dx * dx + dy * dy <= rSq) {
          this.consumeAt(p.c, p.r, { magnet: true });
          dotsEaten++;
        }
      }
      if (this.fruit && this.fruit.active && Math.hypot(this.fruit.x - this.pac.x, this.fruit.y - this.pac.y) <= params.radius) {
        this.collectFruit();
      }
      this.emit('powerVacuum', { x: this.pac.x, y: this.pac.y, radius: params.radius, dotsEaten });
      payload.dotsEaten = dotsEaten;
    } else if (id === 'midas') {
      const candidates = this.maze.pellets
        .filter((p) => !p.eaten && p.type === 'dot')
        .map((p) => ({ p, d: Math.hypot(p.c - this.pac.x, p.r - this.pac.y) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, params.count);
      for (const { p } of candidates) p.golden = true;
      if (this.fruit && !this.fruit.active && this.fruit.spawned < (this.stats.fruitCount || 1) + 1) {
        this.fruit.active = true;
        this.fruit.spawned++;
        this.fruit.timer = FRUIT_DURATION + (this.stats.fruitDurationBonus || 0);
      }
      this.emit('powerMidas', { x: this.pac.x, y: this.pac.y, count: candidates.length });
      payload.count = candidates.length;
    } else if (id === 'surge') {
      this.addFrenzy(params.frenzyGain);
      for (let i = 0; i < this.equippedAbilities.length; i++) {
        if (i === slotIdx) continue;
        this.addSlotCharge(this.equippedAbilities[i], i, params.otherCharge, 'surge');
      }
      this.syncAbilitiesMap();
      payload.frenzy = params.frenzyGain;
    }

    // Kinetic Battery: every ability use feeds the frenzy meter. Prism Dash adds extra on Dash.
    const abilityFrenzyGain =
      (this.stats.abilityFrenzyGain || 0) + (id === 'dash' ? this.stats.dashFrenzyGain || 0 : 0);
    if (abilityFrenzyGain > 0) {
      this.addFrenzy(abilityFrenzyGain);
      payload.frenzy = (payload.frenzy || 0) + abilityFrenzyGain;
    }
    // Ability Echo: recharges the other equipped slot.
    if ((this.stats.abilityEchoCharge || 0) > 0) {
      for (let i = 0; i < this.equippedAbilities.length; i++) {
        if (i === slotIdx) continue;
        this.addSlotCharge(this.equippedAbilities[i], i, this.stats.abilityEchoCharge, 'echo');
      }
      this.syncAbilitiesMap();
    }
    // 10 Dual-Power Combos: check if both equipped slots form a combo pair.
    const activeCombo = findPowerCombo(this.equippedAbilities);
    if (activeCombo) {
      if (activeCombo.id === 'baitTrap' && id === 'bomb') {
        for (const z of this.powerZones || []) {
          if (z.kind !== 'decoy') continue;
          for (const g of this.ghosts) {
            if (g.state === 'normal' && !g.boss && Math.hypot(g.x - z.x, g.y - z.y) <= 4.0) {
              g.state = 'eaten';
              g.waypoints = [];
            }
          }
        }
        this.emit('powerCombo', { id: activeCombo.id, name: activeCombo.name, x: this.pac.x, y: this.pac.y });
      } else if (activeCombo.id === 'prismVortex' && id === 'beam' && this.activeBeam) {
        const bx = this.activeBeam.x1;
        const by = this.activeBeam.y1;
        let pulled = 0;
        for (const p of this.maze.pellets) {
          if (p.eaten || p.type !== 'dot' || pulled >= 6) continue;
          if (Math.hypot(p.c - bx, p.r - by) <= 2.5) {
            this.consumeAt(p.c, p.r, { magnet: true });
            pulled++;
          }
        }
        this.emit('powerCombo', { id: activeCombo.id, name: activeCombo.name, x: bx, y: by });
      } else if (activeCombo.id === 'shadowStrike' && id === 'blink') {
        this.startPower(1.5, { x: this.pac.x, y: this.pac.y, source: 'combo' });
        this.emit('powerCombo', { id: activeCombo.id, name: activeCombo.name, x: this.pac.x, y: this.pac.y });
      } else if (activeCombo.id === 'rammingGuard' && id === 'dash') {
        this.aegisTimer = Math.max(this.aegisTimer || 0, 1.2);
        this.emit('powerCombo', { id: activeCombo.id, name: activeCombo.name, x: this.pac.x, y: this.pac.y });
      } else if (activeCombo.id === 'shatterBlast' && id === 'bomb' && this.freezeTimer > 0) {
        for (const g of this.ghosts) {
          if (g.boss && g.armor > 0) {
            g.armor = Math.max(0, g.armor - 1);
            this.runStats.armorBreaks++;
          }
        }
        this.addScore(150, { raw: true });
        this.emit('powerCombo', { id: activeCombo.id, name: activeCombo.name, x: this.pac.x, y: this.pac.y });
      } else if (activeCombo.id === 'gildedVacuum' && id === 'vacuum') {
        const bonus = Math.floor((payload.dotsEaten || 0) / 3) * 20;
        if (bonus > 0) this.addScore(bonus, { raw: true });
        this.emit('powerCombo', { id: activeCombo.id, name: activeCombo.name, x: this.pac.x, y: this.pac.y });
      } else if (activeCombo.id === 'mirageRecall' && id === 'recall') {
        this.powerZones.push({
          kind: 'decoy',
          x: payload.x,
          y: payload.y,
          r: 1.4,
          timer: 2.5,
          maxTimer: 2.5,
        });
        this.emit('powerCombo', { id: activeCombo.id, name: activeCombo.name, x: payload.x, y: payload.y });
      } else if (activeCombo.id === 'cycloneSprint' && id === 'vacuum') {
        this.sprintTimer = Math.max(this.sprintTimer || 0, 1.5);
        this.sprintBoost = Math.max(this.sprintBoost || 0, 0.3);
        this.emit('powerCombo', { id: activeCombo.id, name: activeCombo.name, x: this.pac.x, y: this.pac.y });
      } else if (activeCombo.id === 'overdriveFury' && (id === 'fury' || id === 'surge')) {
        if (id === 'fury') this.addFrenzy(15);
        if (id === 'surge') this.startPower(1.2, { x: this.pac.x, y: this.pac.y, source: 'combo' });
        this.emit('powerCombo', { id: activeCombo.id, name: activeCombo.name, x: this.pac.x, y: this.pac.y });
      } else if (activeCombo.id === 'photonDash' && id === 'dash') {
        this.addScore(60, { raw: true });
        this.addFrenzy(8);
        this.emit('powerCombo', { id: activeCombo.id, name: activeCombo.name, x: this.pac.x, y: this.pac.y });
      }
    }

    this.emit('abilityUsed', payload);
    if (this.contract && this.contract.id === 'abilityMaster') this.contractProgress(1);
    return true;
  }

  spawnFakeShadow() {
    const x = this.pac.x;
    const y = this.pac.y;
    const id = this.nextShadowId || 1;
    this.nextShadowId = id + 1;
    const timer = 2 + Math.max(0, this.stats.shadowDurationBonus || 0);
    const shadow = { id, x, y, timer, duration: timer, targets: [] };
    const candidates = this.ghosts
      .filter((g) => g && (g.state === 'normal' || g.state === 'leaving') && !g.boss)
      .map((g) => ({ index: g.index, dist: Math.hypot(g.x - x, g.y - y) }))
      .sort((a, b) => a.dist - b.dist || a.index - b.index)
      .slice(0, 2);
    shadow.targets = candidates.map((c) => c.index);
    if (!this.fakeShadows) this.fakeShadows = [];
    this.fakeShadows.push(shadow);
    for (const ghost of this.ghosts) {
      if (shadow.targets.includes(ghost.index)) ghost.shadowTarget = shadow.id;
    }
    this.emit('fakeShadow', { id, x, y, timer, targets: [...shadow.targets] });
    return shadow;
  }

  getFakeShadowTarget(ghost) {
    if (!ghost || !this.fakeShadows || this.fakeShadows.length === 0) return null;
    for (const shadow of this.fakeShadows) {
      if (shadow.timer > 0 && ghost.shadowTarget === shadow.id) {
        return { x: shadow.x, y: shadow.y };
      }
    }
    return null;
  }

  /** Extend an active Frenzy (and the shared Power timer) by a number of seconds. */
  extendFrenzy(seconds) {
    if (!(seconds > 0) || this.frenzyTimer <= 0) return 0;
    this.frenzyTimer = Math.round((this.frenzyTimer + seconds) * 100) / 100;
    this.powerTimer = Math.max(this.powerTimer + seconds, this.frenzyTimer);
    return seconds;
  }

  /**
   * Last Bite ("Ostatni Kęs"): the final pellet pays +150 Puls and 2 s of
   * invulnerability, then the wave ends after a 3 s grace window.
   */
  triggerLastBite() {
    if (!this.stats.lastBite || this.lastBiteTriggered) return false;
    this.lastBiteTriggered = true;
    this.lastBiteTimer = 3;
    this.invulnTimer = Math.max(this.invulnTimer, 2);
    const before = this.frenzyMeter;
    this.addFrenzyMeter(150);
    if (before < 100 && this.frenzyMeter >= 100) this.emit('frenzyReady');
    this.emit('lastBite', {
      x: this.pac.x,
      y: this.pac.y,
      timer: 3,
      invuln: 2,
      pulse: 150,
    });
    return true;
  }

  /** True once the board is empty and any Last Bite countdown has elapsed. */
  waveReadyToComplete() {
    if (this.pelletsRemaining > 0) return false;
    if (this.stats.lastBite && !this.lastBiteTriggered) {
      this.triggerLastBite();
      return false;
    }
    if (this.lastBiteTimer > 0) return false;
    return true;
  }

  /** Crystals eaten in Power ("Kaskada Kryształów"): radius-1 Puls-only sweep. */
  applyCrystalCascade(cx, cy) {
    const centerC = wrapCol(Math.round(cx), this.maze.cols);
    const centerR = Math.round(cy);
    const rows = this.maze.rowCount;
    const eaten = [];
    let pulse = 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dc === 0 && dr === 0) continue;
        const r = centerR + dr;
        if (r < 0 || r >= rows) continue;
        const c = wrapCol(centerC + dc, this.maze.cols);
        const pellet = this.maze.pelletGrid[r]?.[c];
        if (!pellet || pellet.eaten || pellet.type !== 'dot') continue;
        pellet.eaten = true;
        this.pelletsRemaining--;
        this.dotsEatenLevel++;
        this.dotsLife++;
        this.runStats.dots++;
        const charge = FRENZY_CHARGE.dot * this.stats.dotFrenzyMult;
        this.addFrenzy(charge);
        pulse += charge;
        eaten.push({ c, r });
      }
    }
    if (eaten.length > 0) {
      this.emit('crystalCascade', {
        x: centerC,
        y: centerR,
        count: eaten.length,
        pulse,
        eaten,
      });
    }
    return { count: eaten.length, pulse, eaten };
  }

  /** Boss Feast: breaking boss armor pays out and recharges abilities. */
  onArmorBroken(ghost, broken) {
    if (!ghost || !ghost.boss || broken <= 0) return;
    const bonus = Math.round((this.stats.bossArmorBreakScore || 0) * broken);
    if (bonus > 0) this.addScore(bonus, { raw: true });
    if ((this.stats.bossArmorBreakAbility || 0) > 0) {
      this.addAbilityCharge(this.stats.bossArmorBreakAbility, 'armor');
    }
  }

  applyBomb(radius, armorDamage = 1) {
    const hit = [];
    for (const ghost of this.ghosts) {
      if (ghost.state !== 'normal' && ghost.state !== 'leaving') continue;
      if (ghost.disguised) this.revealMimik(ghost);
      const dist = Math.hypot(ghost.x - this.pac.x, ghost.y - this.pac.y);
      if (dist > radius) continue;
      if ((ghost.armor || 0) > 0) {
        const before = ghost.armor;
        ghost.armor = Math.max(0, ghost.armor - Math.max(1, Math.round(armorDamage)));
        const broken = before - ghost.armor;
        this.runStats.armorBreaks += broken;
        const points = this.addScore(
          (ghost.boss ? 250 : 120) * broken * this.stats.ghostValueMult * (ghost.pointsMult || 1),
        );
        this.onArmorBroken(ghost, broken);
        this.emit('ghostArmor', {
          id: ghost.id,
          x: ghost.x,
          y: ghost.y,
          armor: ghost.armor,
          maxArmor: ghost.maxArmor,
          broken,
          points,
          boss: ghost.boss,
          armorBroken: ghost.armor <= 0,
          source: 'bomb',
        });
        hit.push({ id: ghost.id, kind: 'armor', broken, armor: ghost.armor });
      } else if (!ghost.boss) {
        // Unarmoured regular ghosts are blown back home (no score, no combo).
        ghost.state = 'eaten';
        ghost.immunityPowerId = this.powerId;
        ghost.waypoints = [];
        ghost.dashing = 0;
        ghost.charging = 0;
        ghost.x = Math.round(ghost.x);
        ghost.y = Math.round(ghost.y);
        hit.push({ id: ghost.id, kind: 'banished' });
      }
    }
    return hit;
  }

  // -------------------------------------------------------------------------
  // Wave contracts
  // -------------------------------------------------------------------------
  contractProgress(amount = 1) {
    const c = this.contract;
    if (!c || c.status !== 'active') return;
    c.progress = Math.min(c.target, c.progress + amount);
    this.emit('contractProgress', {
      id: c.id,
      progress: c.progress,
      target: c.target,
      level: this.level,
    });
    if (c.progress >= c.target && c.id !== 'timed') {
      c.status = 'done';
    }
  }

  contractFail(reason = 'failed') {
    const c = this.contract;
    if (!c || c.status !== 'active') return false;
    c.status = 'failed';
    c.failReason = reason;
    this.emit('contractFailed', {
      id: c.id,
      name: c.name,
      reason,
      level: this.level,
    });
    return true;
  }

  resolveContract() {
    const c = this.contract;
    if (!c) return null;
    const alreadyFailed = c.status === 'failed';
    if (c.status === 'active') {
      if (c.id === 'timed') {
        if (c.elapsed <= c.timeLimit) {
          c.progress = c.target;
          c.status = 'done';
        } else {
          c.status = 'failed';
          c.failReason = 'time';
        }
      } else if (c.id === 'noPower' || c.id === 'noShieldBreak' || c.id === 'flawless') {
        c.progress = c.target;
        c.status = 'done';
      } else if (c.progress >= c.target) {
        c.status = 'done';
      }
    }
    if (c.status === 'done') {
      this.runStats.contractDone++;
      let tokens = this.addTokens(c.rewardTokens, 'contract');
      if ((this.stats.contractTokenBonus || 0) > 0) {
        tokens += this.addTokens(this.stats.contractTokenBonus, 'augment');
      }
      const points = this.addScore(c.rewardPoints, { raw: true });
      this.emit('contractComplete', {
        id: c.id,
        name: c.name,
        level: this.level,
        tokens,
        points,
        rewards: { tokens: c.rewardTokens + (this.stats.contractTokenBonus || 0), points: c.rewardPoints },
      });
    } else {
      c.status = 'failed';
      this.runStats.contractFailed++;
      if (!alreadyFailed) {
        this.emit('contractFailed', {
          id: c.id,
          name: c.name,
          reason: c.failReason || 'incomplete',
          level: this.level,
        });
      }
    }
    return c;
  }

  // -------------------------------------------------------------------------
  // Hazards / special tiles
  // -------------------------------------------------------------------------
  shouldSlideTurn(cx, cy) {
    if ((this.mutatorMods && this.mutatorMods.iceSlide) || 0) return true;
    const f = this.hazardField;
    if (!f || !f.ice || f.ice.size === 0) return false;
    const cols = this.maze.cols;
    return f.ice.has(`${wrapCol(cx, cols)},${cy}`);
  }

  beltDirAt(cx, cy) {
    const f = this.hazardField;
    if (!f || !f.belt || f.belt.size === 0) return null;
    return f.belt.get(`${wrapCol(cx, this.maze.cols)},${cy}`) || null;
  }

  canPacEnter(cx, cy, dir) {
    const maze = this.maze;
    const nx = cx + dir.x;
    const ny = cy + dir.y;
    if (!isPacWalkable(maze.rows, nx, ny)) return false;
    const cols = maze.cols;
    const f = this.hazardField;
    if (f && f.door && f.door.size > 0) {
      const from = `${wrapCol(cx, cols)},${cy}`;
      const to = `${wrapCol(nx, cols)},${ny}`;
      const fromDoor = f.door.get(from);
      if (fromDoor && (fromDoor.x !== dir.x || fromDoor.y !== dir.y)) return false;
      const toDoor = f.door.get(to);
      if (toDoor && (toDoor.x !== dir.x || toDoor.y !== dir.y)) return false;
    }
    if (this.guardBlocks && this.guardBlocks.length > 0) {
      const key = `${wrapCol(nx, cols)},${ny}`;
      for (const block of this.guardBlocks) {
        if (block.key === key && block.ttl > 0) return false;
      }
    }
    if (f && f.laser && f.laser.size > 0) {
      const laser = f.laser.get(`${wrapCol(nx, cols)},${ny}`);
      if (laser && isLaserActive(laser, this.time)) return false;
    }
    return true;
  }

  handlePortal(c, r) {
    const f = this.hazardField;
    if (!f || !f.portal || f.portal.size === 0 || this.portalCooldown > 0) return false;
    const cols = this.maze.cols;
    const dest = f.portal.get(`${wrapCol(c, cols)},${r}`);
    if (!dest) return false;
    const fromX = c;
    const fromY = r;
    this.pac.x = dest.c;
    this.pac.y = dest.r;
    this.portalCooldown = 0.9;
    this.recordPacTrail(dest.c, dest.r);
    this.consumeAt(dest.c, dest.r);
    this.emit('portalUse', {
      fromX,
      fromY,
      x: dest.c,
      y: dest.r,
      c: dest.c,
      r: dest.r,
    });
    return true;
  }
  // -------------------------------------------------------------------------
  // Main update
  // -------------------------------------------------------------------------
  update(dt) {
    if (this.paused) return;
    const step = Math.max(0, Math.min(Number.isFinite(dt) ? dt : 0, 0.05));
    this.time += step;

    switch (this.state) {
      case 'menu':
        this.updateMenuIdle(step);
        break;
      case 'ready':
        this.readyTimer -= step;
        if (this.readyTimer <= 0) {
          this.readyTimer = 0;
          this.state = 'playing';
          this.playTime = 0;
          this.emit('go');
        }
        break;
      case 'playing':
        this.updatePlaying(step);
        break;
      case 'dying':
        this.updateDying(step);
        break;
      default:
        break;
    }
  }

  updateMenuIdle(dt) {
    for (const ghost of this.ghosts) {
      if (ghost.state === 'house') {
        ghost.bobPhase += dt * 3.6;
        ghost.x = ghost.home.x;
        ghost.y = ghost.home.y + Math.sin(ghost.bobPhase) * 0.2;
      }
    }
    this.pac.moving = false;
  }

  updatePlaying(dt) {
    this.playTime += dt;
    this.runStats.time += dt;

    const hadPower = this.powerTimer > 0;
    const hadFrenzy = this.frenzyTimer > 0;
    if (this.powerTimer > 0) this.powerTimer = Math.max(0, this.powerTimer - dt);
    if (this.frenzyTimer > 0) this.frenzyTimer = Math.max(0, this.frenzyTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.updateEffects(dt);
    this.updateAbilities(dt);
    if (this.contract && this.contract.id === 'timed' && this.contract.status === 'active') {
      this.contract.elapsed += dt;
      if (this.contract.elapsed > this.contract.timeLimit) this.contractFail('time');
    }

    if (hadFrenzy && this.frenzyTimer <= 0) {
      this.emit('frenzyEnd');
      if (this.stats.frenzyEcho > 0) {
        const echo = this.stats.frenzyEcho;
        this.powerTimer = Math.max(this.powerTimer, echo);
        this.powerId++;
        this.powerGhostsEaten = 0;
        this.emit('powerStart', {
          x: this.pac.x,
          y: this.pac.y,
          duration: echo,
          source: 'echo',
        });
      }
      if (this.stats.afterFrenzyHaste > 0) this.applyHaste(this.stats.afterFrenzyHaste, 1.2);
      if (
        this.stats.autoFrenzy &&
        !this.stats.bankPulse &&
        this.state === 'playing' &&
        !this.paused &&
        this.frenzyMeter >= 100
      ) {
        this.activateFrenzy();
      }
    }

    if (hadPower && this.powerTimer <= 0 && this.frenzyTimer <= 0) {
      const comboAtEnd = this.ghostCombo;
      if (comboAtEnd > 0 && (this.stats.comboCashout || 0) > 0) {
        const cashout = this.addScore(comboAtEnd * this.stats.comboCashout, { raw: true });
        this.emit('comboCashout', {
          combo: comboAtEnd,
          points: cashout,
          x: this.pac.x,
          y: this.pac.y,
        });
      }
      this.emit('powerEnd');
      if ((this.stats.powerEndFrenzy || 0) > 0) this.addFrenzy(this.stats.powerEndFrenzy);
      if (this.ghostCombo > 0) {
        if (this.stats.comboKeep > 0 && this.rng() < this.stats.comboKeep) {
          this.emit('comboKept', { combo: this.ghostCombo });
        } else {
          this.ghostCombo = 0;
        }
      }
    }

    // Global scatter/chase clock pauses while ghosts are edible.
    if (!this.isPowerActive() && Number.isFinite(this.ghostModeTimer)) {
      this.ghostModeTimer -= dt;
      if (this.ghostModeTimer <= 0) this.advanceGhostMode();
    }

    // Tunnel generator: charge while Pac-Man is inside a wrap tunnel.
    if (this.stats.tunnelFrenzy > 0 && this.frenzyTimer <= 0) {
      const tc = wrapCol(Math.round(this.pac.x), this.maze.cols);
      if (isTunnel(tc, Math.round(this.pac.y), this.maze.cols, this.maze.tunnelRow)) {
        this.addFrenzy(this.stats.tunnelFrenzy * dt);
      }
    }

    this.movePac(dt);
    if (this.pelletsRemaining <= 0) {
      if (this.waveReadyToComplete()) {
        this.completeLevel();
        return;
      }
      if (this.state !== 'playing') return;
    }
    if (this.state !== 'playing') return;

    if (this.getMagnetRadius() > 0) this.collectMagnet();
    if (this.state !== 'playing') return;

    this.updateFruit(dt);
    if (this.state !== 'playing') return;

    for (const ghost of this.ghosts) {
      this.updateGhost(ghost, dt);
    }
    this.flushPendingGhosts();
    this.filterDespawnedGhosts();

    this.resolveCollisions();
    if (this.state !== 'playing') return;
    this.flushPendingGhosts();

    if (this.mode === 'bossrush' && this.pendingBossRushClear) {
      this.pendingBossRushClear = false;
      this.completeLevel();
      return;
    }

    if (this.pelletsRemaining <= 0 && this.waveReadyToComplete()) this.completeLevel();
  }

  flushPendingGhosts() {
    if (!this.pendingGhosts || this.pendingGhosts.length === 0) return;
    for (const ghost of this.pendingGhosts) {
      ghost.index = this.ghosts.length;
      this.ghosts.push(ghost);
    }
    this.pendingGhosts = [];
  }

  filterDespawnedGhosts() {
    if (!this.ghosts.some((ghost) => ghost.state === 'despawn')) return;
    this.ghosts = this.ghosts.filter((ghost) => ghost.state !== 'despawn');
    this.ghosts.forEach((ghost, index) => {
      ghost.index = index;
    });
  }

  updateEffects(dt) {
    if (this.feverTimer > 0) {
      this.feverTimer = Math.max(0, this.feverTimer - dt);
      if (this.feverTimer <= 0) this.emit('goldFeverEnd');
    }
    if (this.fakeShadows && this.fakeShadows.length > 0) {
      for (const shadow of this.fakeShadows) {
        if (shadow.timer > 0) shadow.timer = Math.max(0, shadow.timer - dt);
      }
      const expired = this.fakeShadows.filter((shadow) => shadow.timer <= 0);
      if (expired.length > 0) {
        this.fakeShadows = this.fakeShadows.filter((shadow) => shadow.timer > 0);
        for (const shadow of expired) {
          for (const ghost of this.ghosts) {
            if (ghost.shadowTarget === shadow.id) ghost.shadowTarget = null;
          }
          this.emit('fakeShadowEnd', { id: shadow.id, x: shadow.x, y: shadow.y });
        }
      }
    }
    if (this.lastBiteTimer > 0) this.lastBiteTimer = Math.max(0, this.lastBiteTimer - dt);
    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      if (this.dashTimer <= 0) this.emit('dashEnd');
    }
    if (this.freezeTimer > 0) {
      this.freezeTimer = Math.max(0, this.freezeTimer - dt);
      if (this.freezeTimer <= 0) this.emit('freezeEnd');
    }
    if (this.portalCooldown > 0) this.portalCooldown = Math.max(0, this.portalCooldown - dt);
    if (this.guardBlocks && this.guardBlocks.length > 0) {
      for (const block of this.guardBlocks) {
        if (block.ttl > 0) block.ttl = Math.max(0, block.ttl - dt);
      }
      const expired = this.guardBlocks.filter((block) => block.ttl <= 0);
      if (expired.length > 0) {
        this.guardBlocks = this.guardBlocks.filter((block) => block.ttl > 0);
        for (const ghost of this.ghosts) {
          if (ghost.guardBlock && ghost.guardBlock.ttl <= 0) ghost.guardBlock = null;
        }
        for (const block of expired) this.emit('guardExpire', { c: block.c, r: block.r });
      }
    }
    if (this.hasteTimer > 0) {
      this.hasteTimer = Math.max(0, this.hasteTimer - dt);
      if (this.hasteTimer <= 0) this.hasteBoost = 1;
    }
    if (this.magnetTimer > 0) {
      this.magnetTimer = Math.max(0, this.magnetTimer - dt);
      if (this.magnetTimer <= 0) this.emit('magnetEnd');
    }
    if (this.slowTimer > 0) {
      this.slowTimer = Math.max(0, this.slowTimer - dt);
      if (this.slowTimer <= 0) {
        this.slowFactor = 0.45;
        this.emit('timeBubbleEnd');
      }
    }
    if (this.turnCooldown > 0) this.turnCooldown = Math.max(0, this.turnCooldown - dt);
    if (this.goldenShieldCooldown > 0) {
      this.goldenShieldCooldown = Math.max(0, this.goldenShieldCooldown - dt);
    }
    if (this.nearMissCooldown > 0) {
      this.nearMissCooldown = Math.max(0, this.nearMissCooldown - dt);
    }
    if (this.aegisTimer > 0) {
      this.aegisTimer = Math.max(0, this.aegisTimer - dt);
    }
    if (this.sprintTimer > 0) {
      this.sprintTimer = Math.max(0, this.sprintTimer - dt);
      if (this.sprintTimer <= 0) {
        this.sprintBoost = 0;
        this.sprintMagnet = 0;
      }
    }
    if (this.activeBeam) {
      this.activeBeam.timer -= dt;
      if (this.activeBeam.timer <= 0) this.activeBeam = null;
    }
    this.updateMidWaveEncounters(dt);
    // Record deterministic Pac-Man path history for Recall (every 0.25s, up to 12 entries).
    this.pacHistoryTimer = (this.pacHistoryTimer || 0) + dt;
    if (this.pacHistoryTimer >= 0.25) {
      this.pacHistoryTimer -= 0.25;
      if (!Array.isArray(this.pacHistory)) this.pacHistory = [];
      this.pacHistory.push({ x: this.pac.x, y: this.pac.y });
      if (this.pacHistory.length > 12) this.pacHistory.shift();
    }
    // Active power zones (decoy / gravity).
    if (Array.isArray(this.powerZones) && this.powerZones.length > 0) {
      for (let i = this.powerZones.length - 1; i >= 0; i--) {
        const z = this.powerZones[i];
        z.timer -= dt;
        if (z.timer <= 0) {
          this.powerZones.splice(i, 1);
          continue;
        }
        if (z.kind === 'decoy') {
          for (const g of this.ghosts) {
            if (g.state === 'normal' && !g.boss && Math.hypot(g.x - z.x, g.y - z.y) <= z.r * 0.7) {
              g.state = 'eaten';
              g.waypoints = [];
            }
          }
        } else if (z.kind === 'gravity') {
          const rSq = z.r * z.r;
          for (const p of this.maze.pellets) {
            if (p.eaten || p.type !== 'dot') continue;
            const dx = p.c - z.x;
            const dy = p.r - z.y;
            if (dx * dx + dy * dy <= rSq) {
              this.consumeAt(p.c, p.r, { magnet: true });
              break; // Pull smoothly, 1 dot per tick
            }
          }
          if (this.fruit && this.fruit.active && Math.hypot(this.fruit.x - z.x, this.fruit.y - z.y) <= z.r) {
            this.collectFruit();
          }
        }
      }
    }
    if (this.stats.shieldRegen > 0 && this.shield < SHIELD_HARD_CAP) {
      this.shieldRegenTimer += dt;
      if (this.shieldRegenTimer >= this.stats.shieldRegen) {
        this.shieldRegenTimer = 0;
        this.addShield(1, 'regen');
      }
    } else if (this.shield >= SHIELD_HARD_CAP) {
      this.shieldRegenTimer = 0;
    }
  }

  updateDying(dt) {
    this.deathTimer -= dt;
    if (this.deathTimer > 0) return;
    this.deathTimer = 0;

    if (this.lives > 0) {
      this.resetActorPositions();
      const dashSlot = this.getDashSlot();
      if (dashSlot && dashSlot.charges !== undefined) {
        // Reference respawn: half the dash stock (rounded down, minimum 1), empty recharge progress.
        dashSlot.charges = Math.max(1, Math.floor(this.getDashMaxCharges() / 2));
        dashSlot.charge = 0;
        this.syncAbilitiesMap();
      }
      const respawnInvuln = Math.max(0, this.stats.respawnInvulnBonus || 0);
      if (respawnInvuln > 0) this.invulnTimer = Math.max(this.invulnTimer, respawnInvuln);
      this.state = 'ready';
      this.readyTimer = 1.55;
      this.emit('ready', { level: this.level, respawn: true, invuln: this.invulnTimer });
    } else {
      this.state = 'gameover';
      this.emit('gameOver', {
        score: this.score,
        level: this.level,
        mode: this.mode,
        seed: this.seed,
        ascension: this.ascension,
        character: this.character || 'classic',
        tokens: this.tokens,
        time: this.runStats.time,
        bossrushStage: this.mode === 'bossrush' ? this.bossrushStage : null,
        stats: { ...this.runStats },
      });
    }
  }

  /** Finish a run early from a non-death screen (e.g. "Zakończ bieg" after winning). */
  retireRun(cause = 'victory') {
    if (!['ready', 'playing', 'levelclear', 'dying'].includes(this.state)) return false;
    this.powerTimer = 0;
    this.frenzyTimer = 0;
    this.invulnTimer = 0;
    this.dashTimer = 0;
    this.freezeTimer = 0;
    this.slidePending = false;
    this.paused = false;
    this.state = 'gameover';
    this.emit('gameOver', {
      score: this.score,
      level: this.level,
      mode: this.mode,
      seed: this.seed,
      ascension: this.ascension,
      character: this.character || 'classic',
      tokens: this.tokens,
      time: this.runStats.time,
      bossrushStage: this.mode === 'bossrush' ? this.bossrushStage : null,
      stats: { ...this.runStats },
      cause: typeof cause === 'string' ? cause : 'victory',
      victory: cause === 'victory',
    });
    return true;
  }

  // -------------------------------------------------------------------------
  // Scoring / charge helpers
  // -------------------------------------------------------------------------
  addFrenzyMeter(delta) {
    if (this.stats.bankPulse) {
      const raw = this.frenzyMeter + delta;
      if (raw > 100) {
        this.frenzyMeter = 100;
        if (delta > 0) this.applyBankOverflow(raw - 100);
      } else {
        this.frenzyMeter = Math.max(0, raw);
      }
      return this.frenzyMeter;
    }
    const max = this.getMaxFrenzyMeter();
    this.frenzyMeter = Math.max(0, Math.min(max, this.frenzyMeter + delta));
    return this.frenzyMeter;
  }

  /**
   * Bank Pulsu: excess meter above 100 becomes shields, 1 shield per 25
   * excess points. A fractional remainder carries over between pickups.
   */
  applyBankOverflow(amount) {
    if (!this.stats.bankPulse) return 0;
    let excess = amount;
    if (excess === undefined) {
      excess = Math.max(0, this.frenzyMeter - 100);
      if (excess > 0) this.frenzyMeter = 100;
    }
    if (!(excess > 0)) return 0;
    this.bankPulseRemainder = (this.bankPulseRemainder || 0) + excess;
    let gained = 0;
    while (this.bankPulseRemainder >= 25) {
      this.bankPulseRemainder -= 25;
      gained += this.addShield(1, 'bankPulse');
    }
    if (this.bankPulseRemainder < 0) this.bankPulseRemainder = 0;
    return gained;
  }

  addScore(base, { raw = false } = {}) {
    const points = Math.round(raw ? base : base * this.getGlobalScoreMult());
    const beforeMilestone = Math.floor(Math.max(0, this.score) / 1000);
    this.score += points;
    if (points > 0) this.waveScore = (this.waveScore || 0) + points;
    let guard = 0;
    while (this.score >= this.nextExtraLife && guard++ < 1000) {
      const threshold = this.nextExtraLife;
      const gap = this.getExtraLifeGap();
      if (this.lives < this.getMaxLives()) {
        this.lives++;
        this.emit('extraLife', { lives: this.lives, reason: 'score' });
      }
      this.nextExtraLife = threshold + gap;
    }
    if ((this.stats.scoreMilestoneFrenzy || 0) > 0 && points > 0) {
      const crossed = Math.floor(this.score / 1000) - beforeMilestone;
      if (crossed > 0) this.addFrenzy(this.stats.scoreMilestoneFrenzy * crossed);
    }
    return points;
  }

  addFrenzy(amount) {
    if (amount <= 0) return;
    const isOverflowDuringFrenzy = this.frenzyTimer > 0;
    if (isOverflowDuringFrenzy && this.getMaxFrenzyMeter() <= 100) return;
    const mutRate = this.mutator ? 1 + (this.mutator.mods.frenzyRate || 0) : 1;
    const lastStandRate =
      this.lives === 1 ? 1 + Math.max(0, this.stats.lastStandFrenzy || 0) : 1;
    const overflowMult = isOverflowDuringFrenzy ? 0.5 : 1;
    const zoneMult = this.isPacInOverchargeZone() ? 1.5 : 1;
    const scaled =
      amount *
      this.stats.frenzyRateMult *
      lastStandRate *
      Math.max(0.2, mutRate) *
      overflowMult *
      zoneMult;
    const before = this.frenzyMeter;
    this.addFrenzyMeter(scaled);
    if (before < 100 && this.frenzyMeter >= 100) this.emit('frenzyReady');
    if (
      this.stats.autoFrenzy &&
      !this.stats.bankPulse &&
      this.state === 'playing' &&
      !this.paused &&
      this.frenzyTimer <= 0 &&
      this.frenzyMeter >= 100
    ) {
      this.activateFrenzy();
    }
  }

  addShield(amount, source = 'effect') {
    if (this.mode === 'precision') return 0;
    const before = this.shield;
    this.shield = Math.min(SHIELD_HARD_CAP, this.shield + Math.max(0, Math.round(amount)));
    const gained = this.shield - before;
    if (gained > 0) this.emit('shieldGain', { amount: gained, shield: this.shield, source });
    return gained;
  }

  applyHaste(duration, mult = 1.15) {
    if (duration <= 0) return;
    if (this.hasteTimer <= 0) this.hasteBoost = 1;
    this.hasteBoost = Math.max(this.hasteBoost || 1, mult);
    this.hasteTimer = Math.max(this.hasteTimer, duration);
  }

  recordTurn(cx, cy) {
    if (this.stats.turnFrenzy <= 0 || this.turnCooldown > 0) return;
    this.turnCooldown = 0.22;
    this.addFrenzy(this.stats.turnFrenzy);
    this.emit('turnCharge', { x: cx, y: cy, amount: this.stats.turnFrenzy });
  }

  recordPacTrail(cx, cy) {
    const last = this.pacTrail[this.pacTrail.length - 1];
    if (last && last.x === cx && last.y === cy) return;
    this.pacTrail.push({ x: cx, y: cy });
    if (this.pacTrail.length > 26) this.pacTrail.shift();
  }

  // -------------------------------------------------------------------------
  // Pac-Man movement
  // -------------------------------------------------------------------------
  movePac(dt) {
    const pac = this.pac;
    const maze = this.maze;
    let remaining = this.getPacSpeed() * dt;
    let guard = 0;
    let beltBonusUsed = false;
    pac.moving = false;

    while (remaining > 1e-9 && guard++ < 32 && this.state === 'playing') {
      // Reversing mid-corridor is instant and always allowed.
      if (pac.nextDir && isReverse(pac.dir, pac.nextDir)) {
        pac.dir = cloneDir(pac.nextDir);
      }

      // Forgiving cornering: snap to the upcoming center when a perpendicular
      // turn is queued and its target tile is open. On ice the turn waits.
      let cx = Math.round(pac.x);
      let cy = Math.round(pac.y);
      const offAxis = Math.hypot(cx - pac.x, cy - pac.y);
      const cornerLimit = 0.34 + (this.stats.cornerAssist || 0);
      if (
        offAxis > EPS &&
        pac.nextDir &&
        !dirEquals(pac.nextDir, pac.dir) &&
        !isReverse(pac.nextDir, pac.dir) &&
        offAxis <= cornerLimit &&
        !this.shouldSlideTurn(cx, cy) &&
        this.canPacEnter(cx, cy, pac.nextDir)
      ) {
        const old = cloneDir(pac.dir);
        pac.x = cx;
        pac.y = cy;
        pac.dir = cloneDir(pac.nextDir);
        if (!dirEquals(old, pac.dir)) this.recordTurn(cx, cy);
        this.recordPacTrail(cx, cy);
        this.consumeAt(cx, cy);
        this.handlePortal(cx, cy);
      }

      cx = Math.round(pac.x);
      cy = Math.round(pac.y);
      const atCenter = Math.abs(pac.x - cx) < EPS && Math.abs(pac.y - cy) < EPS;

      if (atCenter) {
        pac.x = cx;
        pac.y = cy;
        const onIce = this.shouldSlideTurn(cx, cy);
        if (this.slidePending) {
          // Finish the delayed slide turn on the next tile.
          this.slidePending = false;
          if (
            pac.nextDir &&
            !dirEquals(pac.nextDir, pac.dir) &&
            !isReverse(pac.nextDir, pac.dir) &&
            this.canPacEnter(cx, cy, pac.nextDir)
          ) {
            pac.dir = cloneDir(pac.nextDir);
            this.recordTurn(cx, cy);
          }
        } else if (pac.nextDir && this.canPacEnter(cx, cy, pac.nextDir)) {
          const old = cloneDir(pac.dir);
          const turning = !dirEquals(old, pac.nextDir);
          const perpendicular = turning && !isReverse(old, pac.nextDir);
          if (perpendicular && onIce && this.canPacEnter(cx, cy, pac.dir)) {
            // Ice: slide one more tile before the queued turn applies.
            this.slidePending = true;
          } else if (turning) {
            pac.dir = cloneDir(pac.nextDir);
            if (!isReverse(old, pac.dir)) this.recordTurn(cx, cy);
          }
        }

        // Conveyor belts shove Pac-Man along their arrow.
        const beltDir = this.beltDirAt(cx, cy);
        if (beltDir) {
          if (!dirEquals(beltDir, pac.dir) && this.canPacEnter(cx, cy, beltDir)) {
            pac.dir = cloneDir(beltDir);
          }
          if (!beltBonusUsed && dirEquals(beltDir, pac.dir)) {
            remaining += BELT_SPEED * dt;
            beltBonusUsed = true;
          }
        }

        if (!this.canPacEnter(cx, cy, pac.dir)) {
          break;
        }
        this.recordPacTrail(cx, cy);
      }

      let dist;
      if (atCenter) {
        dist = 1;
      } else if (pac.dir.x !== 0) {
        const targetX = pac.dir.x > 0 ? Math.floor(pac.x) + 1 : Math.ceil(pac.x) - 1;
        dist = Math.abs(targetX - pac.x);
      } else {
        const targetY = pac.dir.y > 0 ? Math.floor(pac.y) + 1 : Math.ceil(pac.y) - 1;
        dist = Math.abs(targetY - pac.y);
      }

      const step = Math.min(remaining, dist);
      pac.x += pac.dir.x * step;
      pac.y += pac.dir.y * step;
      remaining -= step;
      pac.moving = true;

      if (pac.x < -0.5) pac.x += maze.cols;
      else if (pac.x > maze.cols - 0.5) pac.x -= maze.cols;

      const nx = Math.round(pac.x);
      const ny = Math.round(pac.y);
      if (Math.abs(pac.x - nx) < EPS && Math.abs(pac.y - ny) < EPS) {
        pac.x = nx;
        pac.y = ny;
        this.recordPacTrail(nx, ny);
        this.consumeAt(nx, ny);
        this.handlePortal(nx, ny);
      }
    }
  }

  consumeAt(c, r, { magnet = false } = {}) {
    const rows = this.maze.rowCount;
    if (r < 0 || r >= rows) return false;
    c = wrapCol(c, this.maze.cols);
    const pellet = this.maze.pelletGrid[r]?.[c];
    if (!pellet || pellet.eaten) return false;
    if (this.state !== 'playing') return false;

    pellet.eaten = true;
    this.pelletsRemaining--;
    this.dotsEatenLevel++;
    this.dotsLife++;
    this.runStats.dots++;
    this.handleDashDotRecharge();
    const mut = this.mutator ? this.mutator.mods : {};

    if (pellet.type === 'dot') {
      let crit = false;
      let golden = false;
      let base = 10 * this.stats.dotValueMult * (1 + (mut.dotScore || 0));
      const critChance = this.stats.critChance + (this.frenzyTimer > 0 ? this.stats.frenzyCritChance : 0);
      if (critChance > 0 && this.rng() < critChance) {
        crit = true;
        base += this.stats.critValueBonus;
        this.runStats.crits++;
      }
      const goldenChance = Math.min(0.85, this.stats.goldenDotChance + (mut.goldenChance || 0));
      if (pellet.golden || (goldenChance > 0 && this.rng() < goldenChance)) {
        golden = true;
        base *= this.stats.goldenDotValue;
        this.runStats.goldenDots++;
      }
      if (this.stats.dotComboBonus > 0 && this.ghostCombo > 0) {
        base += this.ghostCombo * this.stats.dotComboBonus;
      }
      if (this.stats.streakEvery > 0 && this.dotsEatenLevel % this.stats.streakEvery === 0) {
        base += this.stats.streakBonus;
      }
      const points = this.addScore(base);
      let charge = FRENZY_CHARGE.dot * this.stats.dotFrenzyMult * (1 + (mut.dotFrenzy || 0));
      if (magnet) charge *= this.stats.magnetFrenzyMult;
      this.addFrenzy(charge);
      if (crit && this.stats.critFrenzy > 0) this.addFrenzy(this.stats.critFrenzy);
      if (golden) {
        this.addFrenzy(FRENZY_CHARGE.golden + (this.stats.goldenDotFrenzy || 0));
        if (this.contract && this.contract.id === 'goldenRush') this.contractProgress(1);
      }
      if ((this.stats.powerDotFrenzy || 0) > 0 && this.isPowerActive()) {
        this.addFrenzy(this.stats.powerDotFrenzy);
      }
      if (crit) {
        if ((this.stats.critHaste || 0) > 0) this.applyHaste(this.stats.critHaste, 1.15);
        if ((this.stats.critMagnet || 0) > 0) {
          this.magnetTimer = Math.max(this.magnetTimer, this.stats.critMagnet);
        }
        if ((this.stats.critFrenzyExtend || 0) > 0 && this.frenzyTimer > 0) {
          this.extendFrenzy(this.stats.critFrenzyExtend);
        }
      }
      if (crit && (this.stats.critAbilityCharge || 0) > 0 && this.mode !== 'classic') {
        this.addAbilityCharge(this.stats.critAbilityCharge, 'crit');
      }
      if (
        golden &&
        (this.stats.goldenDotShield || 0) > 0 &&
        !this.isPowerActive() &&
        this.goldenShieldCooldown <= 0
      ) {
        this.goldenShieldCooldown = 8;
        this.addShield(this.stats.goldenDotShield, 'golden');
      }
      if (
        this.dotsEatenLevel % 50 === 0 &&
        ((this.stats.milestoneFrenzy || 0) > 0 || (this.stats.milestoneScore || 0) > 0)
      ) {
        if ((this.stats.milestoneFrenzy || 0) > 0) this.addFrenzy(this.stats.milestoneFrenzy);
        const milestonePoints =
          (this.stats.milestoneScore || 0) > 0
            ? this.addScore(this.stats.milestoneScore, { raw: true })
            : 0;
        this.emit('milestone', {
          dots: this.dotsEatenLevel,
          points: milestonePoints,
          x: c,
          y: r,
        });
      }
      this.emit('pellet', {
        x: c,
        y: r,
        c,
        r,
        points,
        crit,
        golden,
        power: false,
        magnet,
        magnetized: magnet,
      });
    } else {
      this.powerPelletsThisWave++;
      if (this.contract && this.contract.id === 'noPower') this.contractFail('power');
      const wasPowered = this.isPowerActive();
      const points = this.addScore(50 * this.stats.powerPelletValueMult);
      this.addFrenzy(FRENZY_CHARGE.power * this.stats.powerFrenzyMult);
      this.emit('pellet', {
        x: c,
        y: r,
        c,
        r,
        points,
        crit: false,
        golden: false,
        power: true,
        magnet,
      });
      this.startPowerFromPellet(c, r);
      if ((this.stats.powerStackExtend || 0) > 0 && wasPowered) {
        const ext = this.stats.powerStackExtend;
        this.powerTimer = Math.round((this.powerTimer + ext) * 100) / 100;
        if (this.frenzyTimer > 0) {
          this.frenzyTimer = Math.round((this.frenzyTimer + ext) * 100) / 100;
          this.powerTimer = Math.max(this.powerTimer, this.frenzyTimer);
        }
        const bonus = this.addScore(100 * ext, { raw: true });
        this.emit('powerExtend', { seconds: ext, points: bonus, source: 'augment' });
      }
      if ((this.stats.powerPelletFrenzyExtend || 0) > 0 && wasPowered) {
        const ext = this.stats.powerPelletFrenzyExtend;
        this.powerTimer = Math.round((this.powerTimer + ext) * 100) / 100;
        if (this.frenzyTimer > 0) {
          this.frenzyTimer = Math.round((this.frenzyTimer + ext) * 100) / 100;
          this.powerTimer = Math.max(this.powerTimer, this.frenzyTimer);
        }
        this.emit('powerExtend', { seconds: ext, points: 0, source: 'powerFever', x: c, y: r });
      }
    }
    return true;
  }

  collectMagnet() {
    const radius = this.getMagnetRadius();
    if (radius <= 0) return;
    const pac = this.pac;
    const cols = this.maze.cols;
    const pellets = this.maze.pellets;
    for (let i = 0; i < pellets.length; i++) {
      const p = pellets[i];
      if (p.eaten) continue;
      if (this.state !== 'playing') break;
      let dx = p.c - pac.x;
      if (dx > cols / 2) dx -= cols;
      else if (dx < -cols / 2) dx += cols;
      const dy = p.r - pac.y;
      if (dx * dx + dy * dy <= radius * radius) {
        this.consumeAt(p.c, p.r, { magnet: true });
      }
    }
  }

  startPower(duration, { x = this.pac.x, y = this.pac.y, source = 'effect' } = {}) {
    this.powerId++;
    this.powerTimer = Math.max(this.powerTimer, duration, this.frenzyTimer);
    this.ghostCombo = Math.max(Math.round(this.stats.comboStart || 0), this.pendingCombo || 0);
    this.pendingCombo = 0;
    this.powerGhostsEaten = 0;
    this.reverseNormalGhosts();
    this.emit('powerStart', { x, y, duration, source });
  }

  startPowerFromPellet(c, r) {
    const duration = this.getPowerDuration();
    this.startPower(duration, { x: c, y: r, source: 'pellet' });
  }

  // -------------------------------------------------------------------------
  // Crystals (fruit gems with real gameplay effects)
  // -------------------------------------------------------------------------
  updateFruit(dt) {
    const fruit = this.fruit;
    if (!fruit) return;
    if (fruit.active) {
      fruit.timer -= dt;
      if (fruit.timer <= 0) {
        fruit.active = false;
        fruit.timer = 0;
        this.emit('fruitExpire');
        if ((this.stats.fruitExpireFrenzy || 0) > 0) {
          this.addFrenzy(this.stats.fruitExpireFrenzy);
        }
        return;
      }
    }

    if (
      !fruit.active &&
      fruit.spawned < this.stats.fruitCount &&
      this.dotsEatenLevel >= fruit.nextThreshold
    ) {
      const mut = this.mutator ? this.mutator.mods : {};
      fruit.active = true;
      fruit.spawned++;
      const durMult = Math.max(0.5, Number(this.stats.fruitDurationMult) || 1);
      fruit.timer = Math.max(
        1.5,
        (FRUIT_DURATION + this.stats.fruitDurationBonus + (mut.crystalDuration || 0)) * durMult,
      );
      fruit.nextThreshold = this.getFruitThreshold(fruit.spawned);
      const tier = this.getFruitTierIndex();
      const info = FRUIT_TIERS[tier] || FRUIT_TIERS[0];
      this.emit('fruitSpawn', {
        x: fruit.x,
        y: fruit.y,
        tier,
        value: this.getFruitValue(),
        effect: info.effect,
        effectName: info.effectName,
      });
    }

    if (fruit.active) {
      const cols = this.maze.cols;
      let dx = fruit.x - this.pac.x;
      if (dx > cols / 2) dx -= cols;
      else if (dx < -cols / 2) dx += cols;
      const dy = fruit.y - this.pac.y;
      const reach = Math.max(FRUIT_COLLISION_DIST, this.stats.crystalMagnetRadius || 0);
      if (Math.hypot(dx, dy) <= reach) this.collectFruit();
    }
  }

  collectFruit() {
    const fruit = this.fruit;
    if (!fruit || !fruit.active) return;
    const tier = this.getFruitTierIndex();
    const info = FRUIT_TIERS[tier] || FRUIT_TIERS[0];
    const base = this.getFruitValue();
    const powerActiveOnEat = this.isPowerActive();
    let points = this.addScore(base);
    if (
      (this.stats.crystalFrenzyScore || 0) > 0 &&
      (this.frenzyTimer > 0 || this.feverTimer > 0)
    ) {
      points += this.addScore(this.stats.crystalFrenzyScore, { raw: true });
    }
    this.addFrenzy(FRENZY_CHARGE.fruit + (this.stats.crystalFrenzyBonus || 0));
    if ((this.stats.crystalPulseGain || 0) > 0) this.addFrenzy(this.stats.crystalPulseGain);
    let frenzyExtend = 0;
    if ((this.stats.crystalFrenzyExtend || 0) > 0 && this.frenzyTimer > 0) {
      frenzyExtend = this.extendFrenzy(this.stats.crystalFrenzyExtend);
      if (frenzyExtend > 0) {
        this.emit('powerExtend', {
          seconds: frenzyExtend,
          points: 0,
          source: 'crystalFrenzy',
          x: fruit.x,
          y: fruit.y,
        });
      }
    }
    fruit.active = false;
    fruit.timer = 0;
    this.runStats.fruits++;
    if (this.contract && this.contract.id === 'crystal') this.contractProgress(1);
    const result = this.applyCrystalEffect(tier, { x: fruit.x, y: fruit.y });
    let cascade = null;
    if (this.stats.crystalCascade && powerActiveOnEat) {
      cascade = this.applyCrystalCascade(fruit.x, fruit.y);
    }
    this.emit('fruitCollect', {
      x: fruit.x,
      y: fruit.y,
      points,
      base,
      tier,
      effect: info.effect,
      effectName: info.effectName,
      doubled: result.doubled,
      frenzyExtend,
      cascade: cascade ? { count: cascade.count, pulse: cascade.pulse } : null,
    });
  }

  applyCrystalEffect(tier, { x = this.pac.x, y = this.pac.y } = {}) {
    const info = FRUIT_TIERS[tier] || FRUIT_TIERS[0];
    const stats = this.stats;
    const mult = Math.max(0.5, stats.fruitEffectMult || 1);
    const chance = Math.min(0.9, stats.crystalDoubleChance || 0);
    const doubled = chance > 0 && this.rng() < chance;
    const times = doubled ? 2 : 1;
    const summary = { effect: info.effect, effectName: info.effectName, doubled, tier, gains: {} };

    if (stats.crystalInvuln > 0) {
      this.invulnTimer = Math.max(
        this.invulnTimer,
        stats.crystalInvuln * mult + (stats.invulnBonus || 0),
      );
    }
    if (stats.crystalComboStart > 0) {
      const level = Math.round(stats.crystalComboStart);
      if (this.isPowerActive()) this.ghostCombo = Math.max(this.ghostCombo, level);
      else this.pendingCombo = Math.max(this.pendingCombo || 0, level);
    }

    for (let i = 0; i < times; i++) {
      this.applyCrystalEffectOnce(info.effect, mult, { x, y, summary });
    }
    // Crystals also recharge the active abilities a little.
    if (this.mode !== 'classic') {
      const bonusCharge = Math.max(0, Math.round(stats.crystalAbilityCharge || 0));
      this.addAbilityCharge(Math.round(12 * mult) + bonusCharge, 'crystal');
    }
    if ((stats.crystalHaste || 0) > 0) {
      this.applyHaste(stats.crystalHaste, 1.15);
    }
    this.emit('crystalEffect', {
      tier,
      x,
      y,
      effect: info.effect,
      effectName: info.effectName,
      doubled,
      gains: summary.gains,
    });
    return summary;
  }

  applyCrystalEffectOnce(effect, mult, { x, y, summary }) {
    const stats = this.stats;
    const gains = summary.gains;
    const add = (key, value) => {
      gains[key] = (gains[key] || 0) + value;
    };

    switch (effect) {
      case 'surge': {
        const charge = 20 * mult;
        this.addFrenzy(charge);
        const haste = 1.5 * mult + (stats.crystalDurationBonus || 0);
        this.applyHaste(haste, 1 + 0.15 * mult);
        add('charge', charge);
        gains.haste = haste;
        break;
      }
      case 'power': {
        const duration = Math.max(
          0.8,
          4 * mult + (stats.crystalPowerBonus || 0) + (stats.crystalDurationBonus || 0),
        );
        this.startPower(duration, { x, y, source: 'crystal' });
        gains.power = duration;
        break;
      }
      case 'fever': {
        const duration = Math.max(1, 6 * mult + (stats.crystalDurationBonus || 0));
        this.feverTimer = Math.max(this.feverTimer, duration);
        this.emit('goldFever', { duration });
        gains.fever = duration;
        if ((stats.crystalFeverFrenzy || 0) > 0) {
          const charge = stats.crystalFeverFrenzy;
          this.addFrenzy(charge);
          add('charge', charge);
        }
        break;
      }
      case 'shield': {
        const gain = this.addShield(
          Math.max(1, Math.round((1 + (stats.crystalShieldBonus || 0)) * mult)),
          'crystal',
        );
        add('shield', gain);
        break;
      }
      case 'life': {
        if (this.lives < this.getMaxLives()) {
          this.lives++;
          this.emit('extraLife', { lives: this.lives, reason: 'crystal' });
          add('life', 1);
        } else {
          add('points', this.addScore(750 * mult, { raw: true }));
        }
        const charge = 15 * mult;
        this.addFrenzy(charge);
        add('charge', charge);
        break;
      }
      case 'magnet': {
        const duration = Math.max(1, 7 * mult + (stats.crystalDurationBonus || 0));
        this.magnetTimer = Math.max(this.magnetTimer, duration);
        const haste = 2.5 * mult + (stats.crystalDurationBonus || 0);
        this.applyHaste(haste, 1 + 0.15 * mult);
        gains.magnet = duration;
        gains.haste = haste;
        break;
      }
      case 'timebubble': {
        const duration = Math.max(1, 5 * mult + (stats.crystalDurationBonus || 0));
        this.slowTimer = Math.max(this.slowTimer, duration);
        this.slowFactor = Math.min(0.72, 0.45 * mult);
        const invuln = 3 * mult + (stats.invulnBonus || 0);
        this.invulnTimer = Math.max(this.invulnTimer, invuln);
        this.emit('timeBubble', { duration, slow: this.slowFactor });
        gains.timebubble = duration;
        gains.slow = this.slowFactor;
        gains.invuln = invuln;
        break;
      }
      case 'core': {
        const charge = 30 * mult;
        this.addFrenzy(charge);
        const power = Math.max(
          0.8,
          3 * mult + (stats.crystalPowerBonus || 0) + (stats.crystalDurationBonus || 0),
        );
        this.startPower(power, { x, y, source: 'crystal' });
        const fever = Math.max(1, 4 * mult + (stats.crystalDurationBonus || 0));
        this.feverTimer = Math.max(this.feverTimer, fever);
        this.emit('goldFever', { duration: fever });
        if ((stats.crystalFeverFrenzy || 0) > 0) {
          const feverCharge = stats.crystalFeverFrenzy;
          this.addFrenzy(feverCharge);
          add('charge', feverCharge);
        }
        const shield = this.addShield(
          Math.max(1, Math.round((1 + (stats.crystalShieldBonus || 0)) * mult)),
          'crystal',
        );
        add('charge', charge);
        gains.power = power;
        gains.fever = fever;
        add('shield', shield);
        break;
      }
      default: {
        const charge = 15 * mult;
        this.addFrenzy(charge);
        add('charge', charge);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Ghosts: house, movement, special abilities
  // -------------------------------------------------------------------------
  shouldRelease(ghost) {
    const rule = RELEASE_RULES[ghost.id];
    if (!rule) return true;
    const grace = this.isStarterWave() ? 2.5 : 0;
    if (this.playTime >= rule.time + grace + (this.stats.ghostReleaseDelay || 0)) return true;
    return rule.dots > 0 && this.dotsLife >= rule.dots;
  }

  releaseGhost(ghost) {
    ghost.releaseOverride = null;
    ghost.state = 'leaving';
    ghost.waypoints = [];
    const center = this.maze.houseCenter;
    const exit = this.maze.houseExit;
    if (Math.abs(ghost.x - center.x) > EPS) {
      ghost.waypoints.push({ x: center.x, y: ghost.y });
    }
    ghost.waypoints.push({ x: center.x, y: exit.y });
    ghost.waypoints.push({ x: exit.x, y: exit.y });
    this.emit('ghostExit', { id: ghost.id, boss: ghost.boss });
  }

  beginEntering(ghost) {
    ghost.state = 'entering';
    ghost.x = this.maze.houseExit.x;
    ghost.y = this.maze.houseExit.y;
    ghost.waypoints = [
      { x: this.maze.houseCenter.x, y: this.maze.houseExit.y },
      { x: this.maze.houseCenter.x, y: this.maze.houseRow },
      { x: ghost.home.x, y: this.maze.houseRow },
    ];
  }

  updateGhost(ghost, dt) {
    if (ghost.isMinion) {
      ghost.ttl -= dt;
      if (ghost.ttl <= 0) {
        ghost.state = 'despawn';
        this.emit('ghostDespawn', { id: ghost.id, x: ghost.x, y: ghost.y });
        return;
      }
    }
    if (ghost.blinkFlash > 0) ghost.blinkFlash = Math.max(0, ghost.blinkFlash - dt);

    if (ghost.state === 'house') {
      ghost.bobPhase += dt * 4.3;
      ghost.x = ghost.home.x;
      ghost.y = ghost.home.y + Math.sin(ghost.bobPhase) * 0.2;
      const release =
        ghost.releaseOverride !== null
          ? this.playTime >= ghost.releaseOverride
          : this.shouldRelease(ghost);
      if (release) this.releaseGhost(ghost);
      return;
    }

    if (ghost.state === 'leaving' || ghost.state === 'entering') {
      this.moveScriptedGhost(ghost, dt);
      return;
    }

    if ((ghost.stunTimer || 0) > 0) {
      ghost.stunTimer = Math.max(0, ghost.stunTimer - dt);
      return;
    }

    if ((ghost.hitCooldown || 0) > 0) {
      ghost.hitCooldown = Math.max(0, ghost.hitCooldown - dt);
    }
    if ((ghost.telegraphTimer || 0) > 0) {
      ghost.telegraphTimer = Math.max(0, ghost.telegraphTimer - dt);
      if (ghost.telegraphTimer <= 0 && ghost.telegraphPending) {
        ghost.telegraphPending = false;
        this.triggerBossPhase2Twist(ghost);
      }
    }

    if (ghost.state !== 'normal') {
      ghost.dashing = 0;
      ghost.charging = 0;
      this.moveGridGhost(ghost, dt);
      return;
    }

    if (!this.isGhostEdible(ghost)) {
      if (ghost.ai === 'dasher') {
        if (ghost.dashing > 0) {
          ghost.dashing = Math.max(0, ghost.dashing - dt);
        } else {
          ghost.dashTimer -= dt;
          if (ghost.dashTimer <= 0) {
            ghost.dashing = 1.3;
            ghost.dashTimer = Math.max(3.4, 5.4 - this.level * 0.05);
            this.emit('ghostDash', { id: ghost.id, x: ghost.x, y: ghost.y });
          }
        }
      } else if (ghost.ai === 'wraith') {
        ghost.wraithTimer -= dt;
        if (ghost.wraithTimer <= 0) {
          if (this.wraithTeleport(ghost)) {
            ghost.wraithTimer = Math.max(3.6, 6.8 - this.level * 0.08);
          } else {
            ghost.wraithTimer = 1.2;
          }
        }
      }

      // --- v1.1 archetypes ------------------------------------------------
      if (ghost.ai === 'mimik') {
        if (ghost.disguised) {
          ghost.mimikTimer -= dt;
          const dist = Math.hypot(this.pac.x - ghost.x, this.pac.y - ghost.y);
          if (dist <= MIMIK_AMBUSH_RADIUS || ghost.mimikTimer <= 0) this.revealMimik(ghost);
          return;
        }
        if (ghost.ambushTimer > 0) {
          ghost.ambushTimer = Math.max(0, ghost.ambushTimer - dt);
        } else {
          ghost.mimikCooldown = Math.max(0, (ghost.mimikCooldown || 0) - dt);
          const cx = Math.round(ghost.x);
          const cy = Math.round(ghost.y);
          const atCenter =
            Math.abs(ghost.x - cx) < 0.05 && Math.abs(ghost.y - cy) < 0.05;
          const dist = Math.hypot(this.pac.x - cx, this.pac.y - cy);
          if (ghost.mimikCooldown <= 0 && dist > 5.5 && atCenter) {
            this.hideMimik(ghost, cx, cy);
          }
        }
      } else if (ghost.ai === 'blinker') {
        ghost.blinkTimer -= dt;
        if (ghost.blinkTimer <= 0) {
          if (this.blinkerTeleport(ghost)) {
            ghost.blinkTimer = Math.max(2.1, 4.4 - this.level * 0.04);
            ghost.blinkFlash = 0.4;
          } else {
            ghost.blinkTimer = 1.0;
          }
        }
      }

      if (ghost.ai === 'guardian' || ghost.bossStyle === 'gate') {
        ghost.guardTimer -= dt;
        if (ghost.guardTimer <= 0) {
          const count = ghost.bossStyle === 'gate' ? 2 : 1;
          if (this.placeGuardBlocks(ghost, count) > 0) {
            ghost.guardTimer =
              ghost.bossStyle === 'gate'
                ? Math.max(4.2, 6.2 - this.level * 0.03)
                : Math.max(4.6, 7.6 - this.level * 0.05);
          } else {
            ghost.guardTimer = 1.0;
          }
        }
      }

      // --- v1.1 boss / mini-boss patterns ---------------------------------
      if (ghost.bossStyle === 'teleport') {
        ghost.bossTimer -= dt;
        if (ghost.bossTimer <= 0) {
          if (
            this.teleportGhostNear(ghost, {
              minPac: 3,
              maxPac: 6,
              minGhost: 2,
              maxGhost: 12,
              extra: { boss: true },
            })
          ) {
            ghost.bossTimer = Math.max(2.6, 5.4 - ghost.phase * 0.8 - this.level * 0.03);
          } else {
            ghost.bossTimer = 1.0;
          }
        }
      } else if (ghost.bossStyle === 'charge') {
        if (ghost.charging > 0) {
          ghost.charging = Math.max(0, ghost.charging - dt);
          if (ghost.charging <= 0) ghost.bossTimer = Math.max(1.6, 3.0 - ghost.phase * 0.4);
        } else {
          ghost.bossTimer -= dt;
          if (ghost.bossTimer <= 0) {
            ghost.charging = 1.45 + ghost.phase * 0.15;
            this.emit('ghostDash', {
              id: ghost.id,
              boss: true,
              x: ghost.x,
              y: ghost.y,
              charging: ghost.charging,
            });
          }
        }
      } else if (ghost.bossStyle === 'summon') {
        ghost.bossTimer -= dt;
        if (ghost.bossTimer <= 0) {
          const summoned = this.summonMinions(ghost, 2);
          ghost.bossTimer = summoned > 0 ? Math.max(5.5, 8.5 - ghost.phase * 1.2) : 1.5;
        }
      } else if (ghost.bossStyle === 'twins') {
        if (ghost.charging > 0) {
          ghost.charging = Math.max(0, ghost.charging - dt);
        } else {
          ghost.bossTimer -= dt;
          if (ghost.bossTimer <= 0) {
            ghost.charging = 1.1;
            ghost.bossTimer = 3.4;
            this.emit('ghostDash', {
              id: ghost.id,
              boss: true,
              x: ghost.x,
              y: ghost.y,
              charging: ghost.charging,
            });
          }
        }
      }
    } else {
      ghost.dashing = 0;
      ghost.charging = 0;
      if (ghost.ai === 'mimik' && ghost.disguised) {
        ghost.disguised = false;
        ghost.ambushTimer = 0.8;
      }
    }

    this.moveGridGhost(ghost, dt);
  }

  teleportGhostNear(
    ghost,
    { minPac = 3, maxPac = 8, minGhost = 0, maxGhost = 99, event = 'ghostTeleport', extra = {} } = {},
  ) {
    const rows = this.maze.rows;
    const cols = this.maze.cols;
    const rowCount = this.maze.rowCount;
    const pc = Math.round(this.pac.x);
    const pr = Math.round(this.pac.y);
    const gc = Math.round(ghost.x);
    const gr = Math.round(ghost.y);
    const candidates = [];
    for (let r = 1; r < rowCount - 1; r++) {
      for (let c = 0; c < cols; c++) {
        const ch = rows[r][c];
        if (ch !== '.' && ch !== 'o' && ch !== ' ') continue;
        if (ch === ' ') {
          if (!isTunnel(c, r, cols, this.maze.tunnelRow)) continue;
        }
        const dxP = Math.abs(c - pc);
        const dPac = Math.min(dxP, cols - dxP) + Math.abs(r - pr);
        if (dPac < minPac || dPac > maxPac) continue;
        const dxG = Math.abs(c - gc);
        const dGhost = Math.min(dxG, cols - dxG) + Math.abs(r - gr);
        if (dGhost < minGhost || dGhost > maxGhost) continue;
        candidates.push({ c, r });
      }
    }
    if (candidates.length === 0) return false;
    const pick = candidates[Math.floor(this.rng() * candidates.length) % candidates.length];
    const fromX = ghost.x;
    const fromY = ghost.y;
    ghost.x = pick.c;
    ghost.y = pick.r;
    ghost.dashing = 0;
    ghost.charging = 0;
    ghost.waypoints = [];
    const options = DIR_LIST.filter((d) =>
      isGhostWalkable(rows, pick.c + d.x, pick.r + d.y),
    );
    ghost.dir = options.length
      ? cloneDir(options[Math.floor(this.rng() * options.length) % options.length])
      : cloneDir(LEFT);
    this.emit(event, {
      id: ghost.id,
      fromX,
      fromY,
      x: pick.c,
      y: pick.r,
      c: pick.c,
      r: pick.r,
      ...extra,
    });
    return true;
  }

  blinkerTeleport(ghost) {
    const gc = Math.round(ghost.x);
    const gr = Math.round(ghost.y);
    const pc = Math.round(this.pac.x);
    const pr = Math.round(this.pac.y);
    const cols = this.maze.cols;
    const dx = Math.abs(gc - pc);
    const current = Math.min(dx, cols - dx) + Math.abs(gr - pr);
    if (current <= 2) return false;
    return this.teleportGhostNear(ghost, {
      minPac: 2,
      maxPac: current - 1,
      minGhost: 2,
      maxGhost: 5,
      event: 'ghostBlink',
      extra: { blinker: true },
    });
  }

  revealMimik(ghost) {
    if (!ghost.disguised) return;
    ghost.disguised = false;
    ghost.ambushTimer = 1.6;
    ghost.mimikCooldown = 4.6;
    this.emit('mimikReveal', { id: ghost.id, x: ghost.x, y: ghost.y });
  }

  hideMimik(ghost, cx, cy) {
    ghost.disguised = true;
    ghost.x = cx;
    ghost.y = cy;
    ghost.mimikTimer = MIMIK_HIDE_AFTER;
    ghost.dir = cloneDir(LEFT);
    this.emit('mimikHide', { id: ghost.id, x: cx, y: cy });
  }

  placeGuardBlocks(ghost, count = 1) {
    const rows = this.maze.rows;
    const cols = this.maze.cols;
    const pc = Math.round(this.pac.x);
    const pr = Math.round(this.pac.y);
    const pd = this.pac.dir || LEFT;
    if (!this.guardBlocks) this.guardBlocks = [];
    const taken = (c, r) =>
      this.guardBlocks.some((b) => b.key === `${c},${r}` && b.ttl > 0) ||
      this.ghosts.some(
        (g) => g !== ghost && g.state !== 'despawn' && Math.round(g.x) === c && Math.round(g.y) === r,
      );
    const free = (c, r) => {
      if (!isPacWalkable(rows, c, r)) return false;
      if (isTunnel(c, r, cols, this.maze.tunnelRow)) return false;
      if (c === pc && r === pr) return false;
      if (c === Math.round(ghost.x) && r === Math.round(ghost.y)) return false;
      return !taken(c, r);
    };
    const spots = [];
    const push = (c, r) => {
      if (spots.length >= count) return;
      if (!free(c, r)) return;
      if (spots.some((s) => s.c === c && s.r === r)) return;
      spots.push({ c, r });
    };
    for (const step of [2, 3, 1]) {
      push(wrapCol(pc + pd.x * step, cols), pr + pd.y * step);
    }
    for (const d of DIR_LIST) push(wrapCol(pc + d.x, cols), pr + d.y);
    if (spots.length === 0) return 0;
    const ttl = ghost.bossStyle === 'gate' ? 3.4 : 3.0;
    for (const spot of spots) {
      const block = {
        key: `${spot.c},${spot.r}`,
        c: spot.c,
        r: spot.r,
        ttl,
        ghostId: ghost.id,
      };
      this.guardBlocks.push(block);
      ghost.guardBlock = { ...block };
      this.emit('guardBlock', {
        id: ghost.id,
        c: spot.c,
        r: spot.r,
        x: spot.c,
        y: spot.r,
        ttl,
      });
    }
    return spots.length;
  }

  summonMinions(ghost, count = 2) {
    const alive =
      this.ghosts.filter((g) => g.isMinion && g.state !== 'despawn').length +
      this.pendingGhosts.filter((g) => g.isMinion).length;
    const room = Math.max(0, 4 - alive);
    const n = Math.min(count, room);
    if (n <= 0) return 0;
    const exit = this.maze.houseExit;
    for (let i = 0; i < n; i++) {
      const idx = this.ghosts.length + this.pendingGhosts.length + i;
      const minion = this.createGhost('minion', idx, GHOST_DEFS.minion, {
        isMinion: true,
        ttl: 7.5,
        x: exit.x,
        y: exit.y,
        state: 'normal',
        startingOutside: true,
        dir: cloneDir(LEFT),
        speedMult: 1 + 0.04 * (ghost.phase - 1),
      });
      minion.armor = 0;
      minion.maxArmor = 0;
      this.pendingGhosts.push(minion);
    }
    this.emit('ghostSummon', { id: ghost.id, count: n, x: ghost.x, y: ghost.y });
    return n;
  }

  wraithTeleport(ghost) {
    const rows = this.maze.rows;
    const cols = this.maze.cols;
    const rowCount = this.maze.rowCount;
    const pc = Math.round(this.pac.x);
    const pr = Math.round(this.pac.y);
    const candidates = [];
    for (let r = 1; r < rowCount - 1; r++) {
      for (let c = 0; c < cols; c++) {
        const ch = rows[r][c];
        if (ch !== '.' && ch !== 'o' && ch !== ' ') continue;
        if (ch === ' ') {
          // Only tunnel mouths are valid open space for a teleport.
          if (!isTunnel(c, r, cols, this.maze.tunnelRow)) continue;
        }
        const dx = Math.abs(c - pc);
        const dy = Math.abs(r - pr);
        const dist = Math.min(dx, cols - dx) + dy;
        if (dist < 3 || dist > 8) continue;
        candidates.push({ c, r });
      }
    }
    if (candidates.length === 0) return false;
    const pick = candidates[Math.floor(this.rng() * candidates.length) % candidates.length];
    const fromX = ghost.x;
    const fromY = ghost.y;
    ghost.x = pick.c;
    ghost.y = pick.r;
    ghost.dashing = 0;
    const options = DIR_LIST.filter((d) =>
      isGhostWalkable(rows, pick.c + d.x, pick.r + d.y),
    );
    ghost.dir = options.length ? cloneDir(options[Math.floor(this.rng() * options.length) % options.length]) : cloneDir(LEFT);
    this.emit('ghostTeleport', {
      id: ghost.id,
      fromX,
      fromY,
      x: pick.c,
      y: pick.r,
      c: pick.c,
      r: pick.r,
    });
    return true;
  }

  moveScriptedGhost(ghost, dt) {
    const exit = this.maze.houseExit;
    const speed = ghost.state === 'leaving' ? 5.7 : 11.5;
    let remaining = speed * dt;
    let guard = 0;

    while (remaining > 1e-9 && ghost.waypoints.length && guard++ < 16) {
      const wp = ghost.waypoints[0];
      const dx = wp.x - ghost.x;
      const dy = wp.y - ghost.y;
      const dist = Math.hypot(dx, dy);
      if (dist < EPS) {
        ghost.waypoints.shift();
        continue;
      }
      if (Math.abs(dx) > Math.abs(dy)) {
        ghost.dir = { x: Math.sign(dx), y: 0 };
      } else {
        ghost.dir = { x: 0, y: Math.sign(dy) };
      }
      const step = Math.min(remaining, dist);
      ghost.x += (dx / dist) * step;
      ghost.y += (dy / dist) * step;
      remaining -= step;
      if (step >= dist - EPS) {
        ghost.x = wp.x;
        ghost.y = wp.y;
        ghost.waypoints.shift();
      }
    }

    if (ghost.waypoints.length === 0) {
      if (ghost.state === 'leaving') {
        ghost.x = exit.x;
        ghost.y = exit.y;
        ghost.dir = cloneDir(LEFT);
        ghost.state = 'normal';
        ghost.bobPhase = 0;
      } else if (ghost.state === 'entering') {
        ghost.x = ghost.home.x;
        ghost.y = ghost.home.y;
        ghost.state = 'house';
        ghost.bobPhase = 0;
        ghost.releaseOverride = this.playTime + 0.65;
      }
    }
  }

  getGhostSpeed(ghost) {
    const stats = this.stats;
    const mut = this.mutator ? this.mutator.mods : {};
    if ((ghost.stunTimer || 0) > 0) return 0;
    if (ghost.state === 'eaten') {
      let eatenSpeed = EATEN_GHOST_SPEED;
      if (this.slowTimer > 0) eatenSpeed *= Math.max(0.4, 1 - this.slowFactor * 0.6);
      return eatenSpeed;
    }
    let speed = this.getGhostBaseSpeed();
    if (this.isGhostEdible(ghost)) {
      if (this.frenzyTimer > 0) {
        speed *=
          FRENZY_GHOST_SPEED_MULT * (1 - Math.min(0.45, stats.frenzyGhostSlow || 0));
      } else {
        speed *= FRIGHTENED_SPEED_MULT;
      }
      speed *= ghost.speedMult || 1;
    } else {
      speed *= 1 + (stats.riskGhostSpeed || 0) + (stats.ghostSpeed || 0) + (mut.ghostSpeed || 0);
      speed *= 1 - Math.min(0.45, stats.ghostSlow || 0);
      speed *= ghost.speedMult || 1;
      // Past level 50 the base speed is capped, so uncapped scaling continues
      // through a gentle endless multiplier instead.
      if (this.level > 50) speed *= 1 + (this.level - 50) * 0.012;
      if (ghost.id === 'blinky' && ghost.state === 'normal' && !this.isPowerActive()) {
        // Cruise Elroy: Blinky gets faster as the board empties.
        const ratio = this.pelletsRemaining / Math.max(1, this.maze.totalPellets);
        if (ratio <= ELROY_RATIO_2) speed *= ELROY_BOOST_2;
        else if (ratio <= ELROY_RATIO_1) speed *= ELROY_BOOST_1;
      }
      if (ghost.ai === 'dasher' && ghost.dashing > 0) speed *= 1.45;
      if (ghost.charging > 0) speed *= 1.5;
      if (ghost.boss) speed *= 1.03;
      if (this.ascension > 0 && !(ghost.dashing > 0) && !(ghost.charging > 0)) {
        // Soft-cap Ascension 6-10 speed so high-ascension corridors stay fair.
        speed = Math.min(10.8, speed);
      }
    }
    if (
      isTunnel(
        Math.round(ghost.x),
        Math.round(ghost.y),
        this.maze.cols,
        this.maze.tunnelRow,
      )
    ) {
      speed *= TUNNEL_SPEED_MULT * (1 - Math.min(0.5, stats.tunnelGhostSlow || 0));
    }
    if (this.slowTimer > 0) speed *= Math.max(0.25, 1 - (this.slowFactor || 0.45));
    if (this.freezeTimer > 0) speed *= Math.max(0.15, this.freezeFactor || 0.42);
    if (Array.isArray(this.powerZones) && this.powerZones.length > 0 && ghost.state === 'normal') {
      for (const z of this.powerZones) {
        if (z.kind === 'gravity' && Math.hypot(ghost.x - z.x, ghost.y - z.y) <= z.r) {
          speed *= 0.35; // 65% slow inside gravity well
          break;
        }
      }
    }
    if ((stats.slowAura || 0) > 0 && ghost.state === 'normal' && !this.isGhostEdible(ghost)) {
      const dist = Math.hypot(ghost.x - this.pac.x, ghost.y - this.pac.y);
      if (dist <= 2.5) speed *= 1 - Math.min(0.25, stats.slowAura);
    }
    return speed;
  }

  moveGridGhost(ghost, dt) {
    const maze = this.maze;
    let remaining = this.getGhostSpeed(ghost) * dt;
    let guard = 0;

    while (remaining > 1e-9 && guard++ < 48) {
      let cx = Math.round(ghost.x);
      let cy = Math.round(ghost.y);
      const atCenter = Math.abs(ghost.x - cx) < EPS && Math.abs(ghost.y - cy) < EPS;

      if (atCenter) {
        ghost.x = cx;
        ghost.y = cy;
        if (
          ghost.state === 'eaten' &&
          cx === maze.houseExit.x &&
          cy === maze.houseExit.y
        ) {
          this.beginEntering(ghost);
          return;
        }
        const edible = this.isGhostEdible(ghost);
        const nextDir = this.chooseGhostDir(ghost, cx, cy, edible);
        if (nextDir) ghost.dir = nextDir;
        if (!isGhostWalkable(maze.rows, cx + ghost.dir.x, cy + ghost.dir.y)) {
          break;
        }
      }

      let dist;
      if (atCenter) {
        dist = 1;
      } else if (ghost.dir.x !== 0) {
        const targetX = ghost.dir.x > 0 ? Math.floor(ghost.x) + 1 : Math.ceil(ghost.x) - 1;
        dist = Math.abs(targetX - ghost.x);
      } else {
        const targetY = ghost.dir.y > 0 ? Math.floor(ghost.y) + 1 : Math.ceil(ghost.y) - 1;
        dist = Math.abs(targetY - ghost.y);
      }

      const step = Math.min(remaining, dist);
      ghost.x += ghost.dir.x * step;
      ghost.y += ghost.dir.y * step;
      remaining -= step;

      if (ghost.x < -0.5) ghost.x += maze.cols;
      else if (ghost.x > maze.cols - 0.5) ghost.x -= maze.cols;

      const nx = Math.round(ghost.x);
      const ny = Math.round(ghost.y);
      if (Math.abs(ghost.x - nx) < EPS && Math.abs(ghost.y - ny) < EPS) {
        ghost.x = nx;
        ghost.y = ny;
      }
    }
  }

  chooseGhostDir(ghost, cx, cy, edible) {
    const rows = this.maze.rows;
    const hasDir = ghost.dir && (ghost.dir.x !== 0 || ghost.dir.y !== 0);
    let candidates = DIR_LIST.filter(
      (d) =>
        !(hasDir && isReverse(d, ghost.dir)) &&
        isGhostWalkable(rows, cx + d.x, cy + d.y),
    );
    if (candidates.length === 0) {
      candidates = DIR_LIST.filter((d) => isGhostWalkable(rows, cx + d.x, cy + d.y));
      if (candidates.length === 0) return null;
    }

    if (ghost.state === 'eaten') {
      return this.pickClosest(candidates, cx, cy, this.maze.houseExit);
    }

    if (edible) {
      return candidates[Math.floor(this.rng() * candidates.length) % candidates.length];
    }

    const shadowSpot = this.getFakeShadowTarget(ghost);
    if (shadowSpot) {
      return this.pickClosest(candidates, cx, cy, {
        x: Math.round(shadowSpot.x),
        y: Math.round(shadowSpot.y),
      });
    }

    const dashing = ghost.ai === 'dasher' && ghost.dashing > 0;
    const charging = ghost.charging > 0;
    const useScatter = this.ghostMode === 'scatter' && !ghost.boss && !dashing && !charging;
    const target = useScatter ? ghost.scatter : this.getChaseTarget(ghost);
    return this.pickClosest(candidates, cx, cy, target);
  }

  pickClosest(candidates, cx, cy, target) {
    let best = candidates[0];
    let bestDist = Infinity;
    for (const dir of candidates) {
      const dx = cx + dir.x - target.x;
      const dy = cy + dir.y - target.y;
      const dist = dx * dx + dy * dy;
      if (dist < bestDist) {
        bestDist = dist;
        best = dir;
      }
    }
    return best;
  }

  getChaseTarget(ghost) {
    const pac = this.pac;
    const pc = { x: Math.round(pac.x), y: Math.round(pac.y) };
    const pd = pac.dir;
    switch (ghost.id) {
      case 'blinky':
        return pc;
      case 'pinky':
        return { x: pc.x + pd.x * 4, y: pc.y + pd.y * 4 };
      case 'inky': {
        const blinky = this.getGhost('blinky');
        const pivotX = pc.x + pd.x * 2;
        const pivotY = pc.y + pd.y * 2;
        return {
          x: pivotX * 2 - (blinky ? Math.round(blinky.x) : pc.x),
          y: pivotY * 2 - (blinky ? Math.round(blinky.y) : pc.y),
        };
      }
      case 'clyde': {
        const dist = Math.hypot(ghost.x - pac.x, ghost.y - pac.y);
        return dist > 8 ? pc : ghost.scatter;
      }
      case 'shade': {
        const trail = this.pacTrail || [];
        const idx = Math.max(0, trail.length - 1 - 7);
        return trail[idx] ? { x: trail[idx].x, y: trail[idx].y } : pc;
      }
      default:
        return pc;
    }
  }

  reverseNormalGhosts() {
    for (const ghost of this.ghosts) {
      if (ghost.ai === 'mimik' && ghost.disguised) {
        ghost.disguised = false;
        ghost.ambushTimer = 0.6;
        ghost.mimikCooldown = 4.6;
      }
      if (ghost.state === 'normal') {
        ghost.dir = { x: -ghost.dir.x, y: -ghost.dir.y };
      }
    }
  }

  advanceGhostMode() {
    const nextIndex = this.ghostModeIndex + 1;
    if (nextIndex >= this.modeSchedule.length) {
      this.ghostModeTimer = Infinity;
      return;
    }
    this.ghostModeIndex = nextIndex;
    this.ghostMode = this.modeSchedule[nextIndex].mode;
    this.ghostModeTimer = this.modeSchedule[nextIndex].time;
    this.reverseNormalGhosts();
    this.emit('modeChange', { mode: this.ghostMode });
  }

  // -------------------------------------------------------------------------
  // Collisions, armour, eating ghosts, shield, death
  // -------------------------------------------------------------------------
  stunGhost(ghost, seconds) {
    if (!ghost || !(seconds > 0)) return false;
    if (ghost.state !== 'normal' || ghost.disguised) return false;
    ghost.stunTimer = Math.max(ghost.stunTimer || 0, seconds);
    ghost.dashing = 0;
    ghost.charging = 0;
    ghost.telegraphTimer = 0;
    ghost.telegraphPending = false;
    ghost.waypoints = [];
    return true;
  }

  resolveCollisions() {
    const dashing = this.dashTimer > 0;
    if (this.invulnTimer > 0 && !dashing) return;
    const dashSlot = dashing ? this.getDashSlot() : null;
    const dashParams = dashing
      ? getAbilityParams('dash', this.stats, dashSlot ? dashSlot.level || 1 : 1)
      : null;
    for (const ghost of this.ghosts) {
      if (
        ghost.state === 'house' ||
        ghost.state === 'eaten' ||
        ghost.state === 'entering' ||
        ghost.state === 'despawn'
      ) {
        continue;
      }
      if ((ghost.stunTimer || 0) > 0) continue;
      const dx = ghost.x - this.pac.x;
      const dy = ghost.y - this.pac.y;
      const distSq = dx * dx + dy * dy;
      if (distSq > COLLISION_DIST * COLLISION_DIST) {
        if (
          !dashing &&
          !this.isGhostEdible(ghost) &&
          distSq <= 0.95 * 0.95 &&
          (this.nearMissCooldown || 0) <= 0
        ) {
          this.nearMissCooldown = 2.5;
          this.runStats.nearMisses = (this.runStats.nearMisses || 0) + 1;
          this.addScore(25, { raw: true });
          this.addFrenzy(4);
          this.emit('nearMiss', { x: this.pac.x, y: this.pac.y, bonus: 25, frenzy: 4 });
        }
        continue;
      }

      if (dashing) {
        // Phase Dash ram: each ghost can be stunned once per dash.
        if (ghost.lastRamDash !== this.dashSeq) {
          const stun = (dashParams && dashParams.ramStun) || 1.5;
          if (this.stunGhost(ghost, stun)) {
            ghost.lastRamDash = this.dashSeq;
            const points = this.addScore((dashParams && dashParams.ramPoints) || 150);
            this.emit('dashRam', {
              id: ghost.id,
              x: ghost.x,
              y: ghost.y,
              points,
              stun,
              boss: !!ghost.boss,
            });
          }
        }
        continue;
      }

      if (this.isGhostEdible(ghost)) {
        if ((ghost.hitCooldown || 0) > 0) continue;
        this.biteGhost(ghost);
        if (this.state !== 'playing') return;
      } else if (this.aegisTimer > 0) {
        ghost.state = 'eaten';
        ghost.waypoints = [];
        this.addFrenzy(15);
        this.emit('aegisBounce', { id: ghost.id, x: ghost.x, y: ghost.y });
      } else if (this.mode === 'zen') {
        ghost.state = 'eaten';
        ghost.waypoints = [];
        this.invulnTimer = Math.max(this.invulnTimer, 1.2);
        this.emit('zenBump', { id: ghost.id, x: this.pac.x, y: this.pac.y });
      } else if (this.shield > 0) {
        this.breakShield();
      } else {
        this.killPac();
        return;
      }
    }
  }

  biteGhost(ghost) {
    if (ghost.armor > 0) {
      const mut = this.mutator ? this.mutator.mods : {};
      const dmg = Math.max(
        1,
        Math.round((this.stats.bossDamage || 1) + (mut.bossDamageBonus || 0)),
      );
      const before = ghost.armor;
      ghost.armor = Math.max(0, ghost.armor - dmg);
      ghost.hitCooldown = 0.85;
      // Recoil boss/armored ghost away from Pac-Man so 1 touch cracks 1 plate.
      const rdx = ghost.x - this.pac.x;
      const rdy = ghost.y - this.pac.y;
      if (Math.abs(rdx) >= Math.abs(rdy)) {
        ghost.dir = cloneDir({ x: rdx >= 0 ? 1 : -1, y: 0 });
      } else {
        ghost.dir = cloneDir({ x: 0, y: rdy >= 0 ? 1 : -1 });
      }
      const broken = before - ghost.armor;
      this.runStats.armorBreaks += broken;
      const base = (ghost.boss ? 250 : 120) * broken * this.stats.ghostValueMult * (ghost.pointsMult || 1);
      const points = this.addScore(base);
      this.onArmorBroken(ghost, broken);
      this.emit('ghostArmor', {
        id: ghost.id,
        x: ghost.x,
        y: ghost.y,
        armor: ghost.armor,
        maxArmor: ghost.maxArmor,
        broken,
        points,
        boss: ghost.boss,
        armorBroken: ghost.armor <= 0,
      });
      if (ghost.boss) {
        const ratio = ghost.maxArmor > 0 ? ghost.armor / ghost.maxArmor : 0;
        const newPhase = ghost.armor <= 0 ? 3 : ratio <= 0.5 ? 2 : 1;
        if (newPhase > (ghost.phase || 1)) {
          ghost.phase = newPhase;
          this.emit('bossPhase', {
            id: ghost.id,
            name: ghost.name,
            phase: newPhase,
            armor: ghost.armor,
            maxArmor: ghost.maxArmor,
            x: ghost.x,
            y: ghost.y,
            boss: true,
          });
          if (newPhase === 2) {
            ghost.telegraphTimer = 0.9;
            ghost.telegraphPending = true;
            this.emit('bossTelegraph', {
              id: ghost.id,
              name: ghost.name,
              style: ghost.bossStyle || ghost.id,
              x: ghost.x,
              y: ghost.y,
            });
          }
        }
      }
      return;
    }
    this.eatGhost(ghost);
  }

  triggerBossPhase2Twist(ghost) {
    if (!ghost || !ghost.boss) return;
    const style = ghost.bossStyle || ghost.id;
    if (ghost.id === 'harbinger' || style === 'teleport') {
      this.wraithTeleport(ghost);
    } else if (ghost.id === 'ashlord' || style === 'charge') {
      ghost.dashing = 1.8;
    } else if (ghost.id === 'architect' || style === 'summon') {
      if (typeof this.placeGuardBlocks === 'function') {
        this.placeGuardBlocks(ghost, 1);
      } else {
        this.summonMinions(ghost, 1);
      }
    } else {
      this.summonMinions(ghost, 1);
    }
  }

  updateMidWaveEncounters(dt) {
    if (this.state !== 'playing' || !this.isRogueliteLike() || !this.maze) return;
    const total = Math.max(1, this.maze.totalPellets || 1);
    const ratio = this.pelletsRemaining / total;

    // 1) Złoty Kurier: non-boss waves >= 2, once per wave at ~45% remaining pellets.
    if (
      !this.courierSpawnedThisWave &&
      !this.goldCourier &&
      this.level >= 2 &&
      !isBossLevel(this.level) &&
      ratio <= 0.45
    ) {
      const candidates = [];
      for (let r = 1; r < this.maze.rowCount - 1; r++) {
        for (let c = 1; c < this.maze.cols - 1; c++) {
          if (!isPacWalkable(this.maze.rows, c, r)) continue;
          const d = Math.hypot(c - this.pac.x, r - this.pac.y);
          if (d >= 7) candidates.push({ x: c, y: r });
        }
      }
      if (candidates.length > 0) {
        const pick = candidates[Math.floor(this.rng() * candidates.length) % candidates.length];
        this.goldCourier = {
          x: pick.x,
          y: pick.y,
          dir: { x: 1, y: 0 },
          speed: 6.2,
          timer: 12,
          maxTimer: 12,
        };
        this.courierSpawnedThisWave = true;
        this.emit('courierSpawn', { x: pick.x, y: pick.y });
      }
    }

    if (this.goldCourier) {
      const c = this.goldCourier;
      c.timer -= dt;
      if (c.timer <= 0) {
        this.goldCourier = null;
      } else {
        // Greedy flee from Pac-Man along walkable tiles with deterministic rng tie-breaking.
        const step = c.speed * dt;
        const cx = Math.round(c.x);
        const cy = Math.round(c.y);
        if (Math.hypot(c.x - cx, c.y - cy) <= Math.max(0.08, step)) {
          let bestDist = -1;
          const options = [];
          for (const d of DIR_LIST) {
            const nx = wrapCol(cx + d.x, this.maze.cols);
            const ny = cy + d.y;
            if (ny < 0 || ny >= this.maze.rowCount) continue;
            if (!isPacWalkable(this.maze.rows, nx, ny)) continue;
            const dist = Math.hypot(nx - this.pac.x, ny - this.pac.y);
            if (dist > bestDist + 1e-6) {
              bestDist = dist;
              options.length = 0;
              options.push(d);
            } else if (Math.abs(dist - bestDist) <= 1e-6) {
              options.push(d);
            }
          }
          if (options.length > 0) {
            c.dir = cloneDir(options[Math.floor(this.rng() * options.length) % options.length]);
          }
        }
        const nx = c.x + (c.dir.x || 0) * step;
        const ny = c.y + (c.dir.y || 0) * step;
        const testC = wrapCol(Math.round(nx), this.maze.cols);
        const testR = Math.round(ny);
        if (
          testR >= 0 &&
          testR < this.maze.rowCount &&
          isPacWalkable(this.maze.rows, testC, testR)
        ) {
          c.x = nx < 0 ? nx + this.maze.cols : nx >= this.maze.cols ? nx - this.maze.cols : nx;
          c.y = ny;
        }
        if (Math.hypot(c.x - this.pac.x, c.y - this.pac.y) <= COLLISION_DIST) {
          const cxPos = c.x;
          const cyPos = c.y;
          this.goldCourier = null;
          this.addTokens(2, 'courier');
          this.addScore(600, { raw: true });
          this.addFrenzy(20);
          this.emit('courierCaught', { x: cxPos, y: cyPos, tokens: 2, score: 600 });
        }
      }
    }

    // 2) Strefa Przeciążenia: waves >= 3, once per wave at ~65% remaining pellets.
    if (
      !this.overchargeSpawnedThisWave &&
      !this.overchargeZone &&
      this.level >= 3 &&
      ratio <= 0.65
    ) {
      const uneaten = (this.maze.pellets || []).filter((p) => !p.eaten && p.type === 'dot');
      if (uneaten.length > 0) {
        const pick = uneaten[Math.floor(this.rng() * uneaten.length) % uneaten.length];
        this.overchargeZone = { cx: pick.c, cy: pick.r, r: 3.5, timer: 10, maxTimer: 10 };
        this.overchargeSpawnedThisWave = true;
        this.emit('overchargeZoneStart', { cx: pick.c, cy: pick.r, r: 3.5 });
      }
    }

    if (this.overchargeZone) {
      this.overchargeZone.timer -= dt;
      if (this.overchargeZone.timer <= 0) {
        this.overchargeZone = null;
        this.emit('overchargeZoneEnd', {});
      }
    }
  }

  eatGhost(ghost) {
    const mut = this.mutator ? this.mutator.mods : {};
    const multiplier = Math.pow(this.stats.comboStep, this.ghostCombo);
    const base =
      200 *
      multiplier *
      this.stats.ghostValueMult *
      (1 + (mut.ghostValue || 0)) *
      (ghost.pointsMult || 1);
    const points = this.addScore(base);
    this.ghostCombo++;
    let chainBonus = 0;
    if ((this.stats.ghostChainScore || 0) > 0) {
      chainBonus = this.addScore(this.stats.ghostChainScore * Math.max(1, this.ghostCombo), {
        raw: true,
      });
    }
    this.powerGhostsEaten++;
    this.runStats.ghosts++;
    this.runStats.bestCombo = Math.max(
      this.runStats.bestCombo,
      Math.pow(this.stats.comboStep, this.ghostCombo),
    );

    const charge =
      FRENZY_CHARGE.ghost +
      (this.stats.ghostFrenzyBonus || 0) +
      (mut.ghostFrenzy || 0);
    this.addFrenzy(charge);
    if (this.mode !== 'classic') this.addAbilityCharge(10, 'ghost');
    if ((this.stats.eatHaste || 0) > 0) this.applyHaste(this.stats.eatHaste, 1.25);

    if (this.contract) {
      if (this.contract.id === 'ghostChain') this.contractProgress(1);
      if (this.contract.id === 'bossBane' && ghost.boss) this.contractProgress(1);
    }

    let extended = false;
    if (this.stats.chainExtend > 0 && this.isPowerActive()) {
      extended = true;
      const ext = this.stats.chainExtend;
      if (this.frenzyTimer > 0) {
        this.frenzyTimer += ext;
        this.powerTimer = Math.max(this.powerTimer + ext, this.frenzyTimer);
      } else {
        this.powerTimer += ext;
      }
    }
    let frenzyExtended = 0;
    if ((this.stats.frenzyGhostExtend || 0) > 0 && this.frenzyTimer > 0) {
      frenzyExtended = this.extendFrenzy(this.stats.frenzyGhostExtend);
      if (frenzyExtended > 0) {
        extended = true;
        this.emit('powerExtend', {
          seconds: frenzyExtended,
          points: 0,
          source: 'frenzyFeast',
          x: ghost.x,
          y: ghost.y,
        });
      }
    }
    let frozen = 0;
    if ((this.stats.frenzyKillFreeze || 0) > 0 && this.frenzyTimer > 0) {
      frozen = this.stats.frenzyKillFreeze;
      this.slowTimer = Math.max(this.slowTimer, frozen);
      this.slowFactor = Math.max(this.slowFactor || 0.45, 0.5);
    }

    if (
      this.stats.comboShieldEvery > 0 &&
      this.powerGhostsEaten > 0 &&
      this.powerGhostsEaten % this.stats.comboShieldEvery === 0
    ) {
      this.addShield(1, 'combo');
    }
    if ((this.stats.ghostShieldOnEat || 0) > 0 && this.powerGhostsEaten === 1) {
      this.addShield(this.stats.ghostShieldOnEat, 'ghost');
    }
    if (
      (this.stats.ghostTokens || 0) > 0 &&
      this.powerGhostsEaten === 2
    ) {
      this.addTokens(this.stats.ghostTokens, 'ghost');
    }

    const wasBoss = !!ghost.boss;
    ghost.state = 'eaten';
    ghost.immunityPowerId = this.powerId;
    ghost.waypoints = [];
    ghost.dashing = 0;

    this.emit('ghostEaten', {
      id: ghost.id,
      x: ghost.x,
      y: ghost.y,
      points,
      chainBonus,
      multiplier,
      combo: this.ghostCombo,
      extended,
      frenzyExtended,
      frozen,
      armored: ghost.maxArmor > 0,
      boss: wasBoss,
      elite: !!ghost.elite,
    });

    if (wasBoss) {
      this.runStats.bossKills++;
      if (!Array.isArray(this.runStats.bossIds)) this.runStats.bossIds = [];
      if (ghost.id && !this.runStats.bossIds.includes(ghost.id)) {
        this.runStats.bossIds.push(ghost.id);
      }
      if (this.mode === 'bossrush') this.pendingBossRushClear = true;
      if (this.stats.bossLife > 0) {
        const before = this.lives;
        this.lives = Math.min(this.getMaxLives(), this.lives + Math.round(this.stats.bossLife));
        if (this.lives > before) {
          this.emit('extraLife', { lives: this.lives, reason: 'boss' });
        }
      }
      if (this.stats.bossFrenzyBonus > 0) {
        const before = this.frenzyMeter;
        this.addFrenzyMeter(this.stats.bossFrenzyBonus);
        if (before < 100 && this.frenzyMeter >= 100) this.emit('frenzyReady');
      }
      this.emit('bossDefeated', {
        id: ghost.id,
        name: ghost.name,
        x: ghost.x,
        y: ghost.y,
        points,
        score: this.score,
        level: this.level,
      });
    }
    // Splitter: eating one releases two smaller splitlings.
    if (ghost.ai === 'splitter' && !ghost.isSplitling) this.queueSplitlings(ghost);
  }

  queueSplitlings(ghost) {
    const def = GHOST_DEFS.splitter;
    let spot = { x: Math.round(ghost.x), y: Math.round(ghost.y) };
    for (const off of DIR_LIST) {
      const c = Math.round(ghost.x) + off.x;
      const r = Math.round(ghost.y) + off.y;
      if (isGhostWalkable(this.maze.rows, c, r)) {
        spot = { x: c, y: r };
        break;
      }
    }
    const count = 2;
    for (let i = 0; i < count; i++) {
      const idx = this.ghosts.length + this.pendingGhosts.length + i;
      const child = this.createGhost('splitling', idx, def, {
        name: 'Odłamek',
        title: 'Odłamek Splittera',
        isSplitling: true,
        startingOutside: true,
        x: spot.x,
        y: spot.y,
        state: 'normal',
        dir: cloneDir(i === 0 ? LEFT : RIGHT),
        immunityPowerId: -1,
        speedMult: 1.15,
        pointsMult: 0.5,
      });
      child.armor = 0;
      child.maxArmor = 0;
      child.elite = null;
      this.pendingGhosts.push(child);
    }
    this.emit('ghostSplit', { id: ghost.id, x: ghost.x, y: ghost.y, count });
  }

  breakShield() {
    this.shield = Math.max(0, this.shield - 1);
    this.invulnTimer =
      INVULN_AFTER_SHIELD + (this.stats.invulnBonus || 0) + (this.stats.shieldBreakInvuln || 0);
    this.runStats.shieldBlocks++;
    if (this.contract && this.contract.id === 'noShieldBreak') this.contractFail('shield');
    this.reverseNormalGhosts();
    let slowed = 0;
    if (this.stats.shieldBreakSlow > 0) {
      slowed = this.stats.shieldBreakSlow;
      this.slowTimer = Math.max(this.slowTimer, slowed);
      this.slowFactor = Math.max(this.slowFactor || 0.45, 0.45);
    }
    if (this.stats.shieldBreakFrenzy > 0) this.addFrenzy(this.stats.shieldBreakFrenzy);
    if ((this.stats.breakFrenzyGain || 0) > 0) this.addFrenzy(this.stats.breakFrenzyGain);
    if ((this.stats.shieldBreakAbilityCharge || 0) > 0 && this.mode !== 'classic') {
      this.addAbilityCharge(this.stats.shieldBreakAbilityCharge, 'shield');
    }
    this.emit('shieldBreak', { x: this.pac.x, y: this.pac.y, slow: slowed });
  }

  killPac() {
    if (this.mode === 'zen') {
      this.invulnTimer = Math.max(this.invulnTimer, 1.2);
      this.reverseNormalGhosts();
      this.emit('zenBump', { x: this.pac.x, y: this.pac.y });
      return;
    }
    // Druga Szansa: once per stack per run, revive at the last life.
    if (
      this.lives <= 1 &&
      (this.stats.reviveCharges || 0) > (this.runStats.revives || 0)
    ) {
      this.runStats.revives++;
      this.lives = 1;
      const respawnInvuln = 3 + Math.max(0, this.stats.respawnInvulnBonus || 0);
      this.invulnTimer = respawnInvuln;
      this.ghostCombo = 0;
      this.reverseNormalGhosts();
      this.emit('revive', { lives: this.lives, invuln: respawnInvuln });
      return;
    }

    this.lives = Math.max(0, this.lives - 1);
    this.runStats.deaths++;
    if (this.contract && this.contract.id === 'flawless') this.contractFail('death');
    const hadPower = this.powerTimer > 0;
    const hadFrenzy = this.frenzyTimer > 0;
    this.powerTimer = 0;
    this.frenzyTimer = 0;
    this.invulnTimer = 0;
    this.dashTimer = 0;
    this.freezeTimer = 0;
    this.slidePending = false;
    this.ghostCombo = 0;
    this.pendingCombo = 0;
    this.hasteTimer = 0;
    this.hasteBoost = 1;
    this.feverTimer = 0;
    this.magnetTimer = 0;
    this.slowTimer = 0;
    this.slowFactor = 0.45;
    this.afterFrenzyTimer = 0;
    this.fakeShadows = [];
    for (const ghost of this.ghosts) ghost.shadowTarget = null;
    if (hadFrenzy) this.emit('frenzyEnd', { interrupted: true });
    if (hadPower) this.emit('powerEnd', { interrupted: true });
    this.state = 'dying';
    this.deathTimer = DYING_TIME;
    if ((this.stats.breakFrenzyGain || 0) > 0) this.addFrenzy(this.stats.breakFrenzyGain);
    this.emit('pacDeath', {
      x: this.pac.x,
      y: this.pac.y,
      lives: this.lives,
      level: this.level,
    });
  }

  // -------------------------------------------------------------------------
  // Level clear / endless loop
  // -------------------------------------------------------------------------
  completeLevel() {
    const endedInFrenzy = this.frenzyTimer > 0;
    this.powerTimer = 0;
    this.frenzyTimer = 0;
    this.invulnTimer = 0;
    this.ghostCombo = 0;
    this.pendingCombo = 0;
    this.powerGhostsEaten = 0;
    this.hasteTimer = 0;
    this.hasteBoost = 1;
    this.feverTimer = 0;
    this.magnetTimer = 0;
    this.slowTimer = 0;
    this.slowFactor = 0.45;
    this.afterFrenzyTimer = 0;
    this.dashTimer = 0;
    this.freezeTimer = 0;
    this.slidePending = false;
    this.fakeShadows = [];
    this.lastBiteTimer = 0;
    this.lastBiteTriggered = false;
    this.runStats.levelsCleared++;

    const baseBonus = 500 + this.level * 150;
    const bonus = Math.round(baseBonus * (this.stats.levelBonusMult || 1));
    this.addScore(bonus, { raw: true });
    let frenzyFinishBonus = 0;
    if ((this.stats.fullFrenzyWaveScore || 0) > 0 && endedInFrenzy) {
      frenzyFinishBonus = this.addScore(this.stats.fullFrenzyWaveScore, { raw: true });
    }

    const cycle = this.cycle || getCycle(this.level);
    const isRogue = this.isRogueliteLike();
    // A full cycle is six waves (six biomes); boss loot still comes every fourth wave.
    const cycleBonus = isRogue && this.level % 6 === 0 ? 1000 + cycle * 250 : 0;
    if (cycleBonus > 0) this.addScore(cycleBonus, { raw: true });

    if (this.powerPelletsThisWave === 0) this.runStats.powerFreeWaves++;

    const contractResult = isRogue ? this.resolveContract() : null;
    let tokens = 0;
    if (isRogue && this.level % 4 === 0) tokens = this.addTokens(2, 'boss');

    // v1.3 wave-end economy: token interest, mirror dash bonus and spirit debt.
    let interestTokens = 0;
    let mirrorTokens = 0;
    let loanPaid = 0;
    if (isRogue) {
      if (this.stats.tokenInterest) {
        if ((this.shopSpentThisWave || 0) === 0) interestTokens += this.addTokens(1, 'interest');
        if ((this.tokensAtWaveStart || 0) >= 6) {
          interestTokens += this.addTokens(2, 'interestStash');
        }
      }
      // The next intermission shop starts a fresh "spent this wave" tally.
      this.shopSpentThisWave = 0;
      if (
        this.stats.mirrorReward &&
        this.mutator &&
        this.mutator.id === 'mirror' &&
        !this.dashUsedThisWave
      ) {
        mirrorTokens = this.addTokens(1, 'mirror');
      }
      if ((this.spiritLoanDebt || 0) > 0) {
        const owed = Math.min(1, this.tokens);
        this.tokens -= owed;
        loanPaid = owed;
        this.spiritLoanDebt = Math.max(0, this.spiritLoanDebt - 1);
        this.emit('tokenDebt', {
          amount: owed,
          debtLeft: this.spiritLoanDebt,
          tokens: this.tokens,
        });
      }
    }

    if (isRogue) {
      this.state = 'levelclear';
      if (this.stats.periodicFreeReroll > 0 && this.level % this.stats.periodicFreeReroll === 0) {
        this.draftFreeReroll = (this.draftFreeReroll || 0) + 1;
      }
      this.offers = this.rollDraftOffers();
      this.pactOffer = isPactWave(this.level) ? this.rollPactOffer() : null;
      this.eventOffer = null;
      if (shouldOfferEvent(this.level, this.mode)) {
        const resources = this.getEventResources();
        this.eventOffer = rollEventOffer(this.rng, resources);
        if (this.eventOffer) {
          this.eventOffer = refreshEventOffer(this.eventOffer, resources) || this.eventOffer;
          this.lastEventId = this.eventOffer.id;
        }
      }
      this.emit('levelClear', {
        level: this.level,
        bonus,
        baseBonus,
        cycle,
        cycleBonus,
        offers: [...this.offers],
        score: this.score,
        nextLevel: this.level + 1,
        mode: this.mode,
        tokens,
        currentTokens: this.tokens,
        interestTokens,
        mirrorTokens,
        loanPaid,
        bonusTokens: interestTokens + mirrorTokens,
        frenzyFinishBonus,
        contract:
          contractResult && contractResult.status === 'done'
            ? { id: contractResult.id, name: contractResult.name, status: contractResult.status }
            : null,
        pact: this.pactOffer
          ? {
              augmentId: this.pactOffer.augmentId,
              augmentName: this.pactOffer.augment.name,
              curse: { ...this.pactOffer.curse },
            }
          : null,
        event: this.eventOffer ? plainClone(this.eventOffer) : null,
      });
      if (cycleBonus > 0) {
        this.emit('cycleClear', { cycle, bonus: cycleBonus, score: this.score });
      }
      // Victory: clearing wave 12 (the second biome cycle / Władca Popiołu)
      // wins the run once. The draft still opens so the player can continue
      // endlessly, or main.js may retire the run from the victory screen.
      if (this.isRogueliteLike() && this.level === VICTORY_LEVEL && !this.victoryShown) {
        this.victoryShown = true;
        this.emit('victory', {
          level: this.level,
          mode: this.mode,
          ascension: this.ascension,
          character: this.character || 'classic',
          score: this.score,
          tokens: this.tokens,
          lives: this.lives,
          time: this.runStats.time,
          stats: { ...this.runStats },
        });
      }
      return;
    }

    // Classic arcade & Boss Rush: no draft — straight into the next wave.
    const prevLevel = this.level;
    const prevRings = this.maze.rings;
    const prevCycle = getCycle(this.level);
    if (this.mode === 'bossrush') {
      this.bossrushStage++;
      this.level = 4 * this.bossrushStage;
    } else {
      this.level++;
    }
    this.offers = [];
    this.pactOffer = null;
    this.eventOffer = null;
    this.doublePickRemaining = 0;
    this.discardPending = false;
    this.emit('levelClear', {
      level: prevLevel,
      bonus,
      baseBonus,
      cycle,
      cycleBonus,
      offers: [],
      score: this.score,
      nextLevel: this.level,
      mode: this.mode,
      tokens,
      currentTokens: this.tokens,
      time: this.runStats.time,
      bossrushStage: this.mode === 'bossrush' ? this.bossrushStage : null,
    });
    this.prepareLevel();
    this.state = 'ready';
    this.readyTimer = READY_TIME;
    this.paused = false;
    this.maybeStartWavePower();
    this.emit('levelStart', this.getLevelMeta());
    if (this.maze.rings > prevRings) {
      this.emit('mazeGrow', {
        rings: this.maze.rings,
        cols: this.maze.cols,
        rowCount: this.maze.rowCount,
      });
    }
    if (this.cycle > prevCycle) this.emit('cycleStart', { cycle: this.cycle });
    this.emit('ready', { level: this.level, intro: true });
  }
}
