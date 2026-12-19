import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Game } from '../src/engine.js';
import { CHARACTER_IDS, CHARACTERS, characterLookFor } from '../src/meta.js';
import { COSMETIC_PALETTE_COLORS } from '../src/cosmetics.js';
import { SHOP_BY_ID, shopCost } from '../src/shop.js';
import { createMazeForLevel } from '../src/maze.js';
import { rollContract } from '../src/contracts.js';
import { getMutator } from '../src/mutators.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

test('v1.7.1 looks: 6 capsules have distinct colors and motifs; classic follows palette', () => {
  assert.equal(CHARACTER_IDS.length, 6);
  const pacs = new Set();
  const motifs = new Set();
  for (const id of CHARACTER_IDS) {
    const def = CHARACTERS[id];
    const look = def.look;
    assert.ok(look, `${id} has look data`);
    for (const key of ['hi', 'pac', 'deep', 'rim', 'glow', 'trail', 'accent']) {
      assert.match(look[key], /^#[0-9a-f]{6}$/i, `${id}.look.${key}`);
    }
    assert.equal(typeof look.motif, 'string');
    assert.equal(typeof look.paletteAware, 'boolean');
    assert.equal(Object.prototype.hasOwnProperty.call(def, 'descEn'), false, `${id} has no descEn`);
    pacs.add(look.pac.toLowerCase());
    motifs.add(look.motif);
  }
  assert.equal(pacs.size, 6, 'each capsule has its own Pac-Man body color');
  assert.equal(motifs.size, 6, 'each capsule has its own motif');

  // Classic with the default palette keeps the classic yellow body and cyan accent.
  const defPalette = COSMETIC_PALETTE_COLORS.default;
  const classicDefault = characterLookFor('classic', defPalette);
  assert.equal(classicDefault.motif, 'classic');
  assert.equal(classicDefault.pac, '#ffe64f');
  assert.equal(classicDefault.glow, '#ff9f2e');
  assert.equal(classicDefault.trail, '#ffe14a');
  assert.equal(classicDefault.accent, '#3ff2ff');

  // A non-default cosmetic palette recolors the Classic capsule only.
  const ember = COSMETIC_PALETTE_COLORS.ember;
  const classicEmber = characterLookFor('classic', ember);
  assert.equal(classicEmber.motif, 'classic');
  assert.equal(classicEmber.pac, ember.pac);
  assert.equal(classicEmber.deep, ember.trail);
  assert.equal(classicEmber.rim, ember.pacGlow);
  assert.equal(classicEmber.glow, ember.pacGlow);
  assert.equal(classicEmber.trail, ember.trail);
  assert.equal(classicEmber.accent, ember.accent);

  for (const id of CHARACTER_IDS.filter((c) => c !== 'classic')) {
    assert.equal(CHARACTERS[id].look.paletteAware, false, `${id} keeps own colors`);
    assert.equal(characterLookFor(id, ember), CHARACTERS[id].look);
    assert.equal(characterLookFor(id, defPalette), CHARACTERS[id].look);
  }

  // Unknown capsule falls back to Classic.
  assert.equal(characterLookFor('nope', defPalette), classicDefault);
  assert.equal(characterLookFor(null, ember).pac, ember.pac);

  // Classic capsule description mentions the Precision compensation.
  assert.match(CHARACTERS.classic.desc, /Precyzji/);
  assert.match(CHARACTERS.classic.desc, /0,8 s/);
});

test('v1.7.1 modes: precision/zen accept capsules; precision accepts ascension; classic/bossrush ignore both', () => {
  const classic = new Game({ seed: 'CL1', mode: 'classic', character: 'engineer', ascension: 4 });
  assert.equal(classic.character, null);
  assert.equal(classic.ascension, 0);

  const bossrush = new Game({ seed: 'BR1', mode: 'bossrush', character: 'wraith', ascension: 3 });
  assert.equal(bossrush.character, null);
  assert.equal(bossrush.ascension, 0);

  const prec = new Game({ seed: 'PREC-ENG', mode: 'precision', character: 'engineer', ascension: 4 });
  assert.equal(prec.character, 'engineer');
  assert.equal(prec.ascension, 4);
  prec.startRun();
  const precEvents = prec.drainEvents();
  assert.ok(precEvents.some((e) => e.type === 'ascensionStart' && e.level === 4), 'precision emits ascensionStart');
  assert.ok(precEvents.some((e) => e.type === 'runStart' && e.character === 'engineer'));
  assert.equal(prec.lives, 1);
  assert.equal(prec.tokens, 1, 'engineer starts with +1 token');
  assert.equal(prec.equippedAbilities.length, 1, 'engineer starts with one random ability');
  assert.equal(prec.shield, 0);

  // Classic capsule converts its shield into +0.8 s wave-start invulnerability in Precision.
  const precClassic = new Game({ seed: 'PREC-CLS', mode: 'precision', character: 'classic' });
  precClassic.startRun();
  assert.equal(precClassic.shield, 0);
  assert.equal(precClassic.stats.startShieldBonus, 0);
  assert.equal(precClassic.stats.invulnBonus, 0);
  assert.ok(Math.abs(precClassic.stats.startInvuln - 0.8) < 1e-9);
  assert.ok(Math.abs(precClassic.invulnTimer - 0.8) < 1e-9, 'start invulnerability active at wave start');

  // In roguelite the Classic capsule still grants the shield + break invulnerability.
  const rogueClassic = new Game({ seed: 'ROG-CLS', mode: 'roguelite', character: 'classic' });
  rogueClassic.startRun();
  assert.equal(rogueClassic.shield, 1);
  assert.equal(rogueClassic.stats.startShieldBonus, 1);
  assert.ok(Math.abs(rogueClassic.stats.invulnBonus - 0.3) < 1e-9);
  assert.equal(rogueClassic.stats.startInvuln, 0);

  // Zen accepts capsules but never ascension; Collector keeps its 4-card draft and periodic reroll.
  const zen = new Game({ seed: 'ZEN-COL', mode: 'zen', character: 'collector', ascension: 5 });
  assert.equal(zen.character, 'collector');
  assert.equal(zen.ascension, 0);
  zen.startRun();
  assert.equal(zen.lives, 3);
  assert.equal(zen.getDraftOfferCount(), 4);
  zen.state = 'playing';
  zen.level = 3;
  zen.completeLevel();
  assert.equal(zen.state, 'levelclear');
  assert.equal(zen.offers.length, 4);
  assert.equal(zen.draftFreeReroll, 1);
});

test('v1.7.1 precision: no noShieldBreak contracts and shields stay disabled', () => {
  const prec = new Game({ seed: 'PREC-CON', mode: 'precision', character: 'classic' });
  prec.startRun();
  assert.equal(prec.shield, 0);
  // Even with shield-granting stats, Precision keeps shields at zero and hides shield contracts.
  prec.stats.shieldMax = 2;
  for (let lv = 2; lv <= 12; lv++) {
    prec.level = lv;
    prec.contract = null;
    prec.prepareLevel();
    assert.equal(prec.shield, 0, `wave ${lv} shield stays 0`);
    assert.notEqual(prec.contract && prec.contract.id, 'noShieldBreak', `wave ${lv} contract`);
  }
  assert.equal(rollContract(2, { hasShield: true, seed: 'PREC-CON' }).id, 'noShieldBreak');
  assert.notEqual(rollContract(2, { hasShield: false, seed: 'PREC-CON' }).id, 'noShieldBreak');
});

test('v1.7.1 snapshots: precision and zen restore capsule, ascension and seeded maze', () => {
  for (const cfg of [
    { mode: 'precision', character: 'wraith', ascension: 3, seed: 'SNAPPREC' },
    { mode: 'zen', character: 'alchemist', ascension: 4, seed: 'SNAPZEN' },
  ]) {
    const game = new Game({ seed: cfg.seed, mode: cfg.mode, character: cfg.character, ascension: cfg.ascension });
    game.startRun();
    game.level = 5;
    game.prepareLevel();
    game.state = 'playing';
    const snap = JSON.parse(JSON.stringify(game.serialize()));
    assert.equal(snap.mode, cfg.mode);
    assert.equal(snap.character, cfg.character);
    const restored = new Game({ seed: 'OTHER', mode: 'classic' });
    assert.equal(restored.loadSnapshot(snap), true, `${cfg.mode} snapshot loads`);
    assert.equal(restored.mode, cfg.mode);
    const expectedAscension = cfg.mode === 'precision' ? cfg.ascension : 0;
    assert.equal(game.ascension, expectedAscension, `${cfg.mode} normalizes ascension`);
    assert.equal(restored.character, cfg.character);
    assert.equal(restored.ascension, expectedAscension, `${cfg.mode} restores ascension`);
    assert.equal(restored.seed, cfg.seed);
    assert.equal(restored.level, 5);
    const expected = createMazeForLevel(5, cfg.seed);
    assert.deepEqual(restored.maze.rows, expected.rows, 'seeded maze matches the original seed');
    assert.equal(restored.maze.totalPellets, expected.totalPellets);
  }
});

test('v1.7.1 collector: periodic free reroll survives a spent regular free reroll', () => {
  const game = new Game({ seed: 'COL-REROLL', mode: 'roguelite', character: 'collector' });
  game.startRun();
  game.state = 'playing';
  game.level = 3;
  game.completeLevel();
  assert.equal(game.state, 'levelclear');
  assert.equal(game.offers.length, 4);
  assert.equal(game.draftFreeReroll, 1);

  // Regular free reroll is spent, periodic reroll is still available.
  game.freeRerollUsed = true;
  const rerolled = game.rerollDraft(true);
  assert.ok(Array.isArray(rerolled) && rerolled.length === 4, 'periodic reroll works after freeRerollUsed');
  assert.equal(game.draftFreeReroll, 0);
  assert.equal(game.freeRerollUsed, true);
  assert.equal(game.rerollDraft(true), null, 'no free rerolls left');

  // Full sequence: periodic reroll first, then the regular free reroll.
  const seq = new Game({ seed: 'COL-REROLL-2', mode: 'roguelite', character: 'collector' });
  seq.startRun();
  seq.state = 'playing';
  seq.level = 3;
  seq.completeLevel();
  assert.ok(Array.isArray(seq.rerollDraft(true)));
  assert.equal(seq.draftFreeReroll, 0);
  assert.equal(seq.freeRerollUsed, false);
  assert.ok(Array.isArray(seq.rerollDraft(true)));
  assert.equal(seq.freeRerollUsed, true);
  assert.equal(seq.rerollDraft(true), null);
});

test('v1.7.1 shop: discounted prices floor to whole tokens and never drop below 1', () => {
  assert.equal(shopCost({ cost: 4 }, 0.25), 3);
  assert.equal(shopCost({ cost: 2 }, 0.25), 1);
  assert.equal(shopCost({ cost: 1 }, 0.5), 1);
  assert.equal(shopCost({ cost: 2 }, 0.6), 1);
  assert.equal(shopCost({ cost: 4 }, 0), 4);
  assert.equal(SHOP_BY_ID.life.cost, 4);
  const eng = new Game({ seed: 'ENG-SHOP', mode: 'roguelite', character: 'engineer' });
  eng.startRun();
  assert.equal(eng.getShopCost('life'), 3);
  assert.equal(eng.getShopCost('stack'), 2);
  assert.equal(eng.getShopCost('reroll'), 1);
  assert.equal(eng.getShopCost('crystal'), 1);
  assert.equal(eng.getShopCost('charge'), 1);
  assert.equal(eng.getShopCost('discard'), 1);
});

test('v1.7.1 wraith: frenzyStorm duration penalty is halved while its rate bonus stays intact', () => {
  assert.equal(getMutator(2).id, 'frenzyStorm');
  const wraith = new Game({ seed: 'WR-FRENZY', mode: 'roguelite', character: 'wraith' });
  wraith.startRun();
  const plain = new Game({ seed: 'WR-FRENZY', mode: 'roguelite', character: 'classic' });
  plain.startRun();
  wraith.level = 2;
  wraith.prepareLevel();
  plain.level = 2;
  plain.prepareLevel();
  assert.equal(wraith.mutator.id, 'frenzyStorm');
  assert.equal(plain.mutator.id, 'frenzyStorm');
  assert.ok(Math.abs(wraith.mutator.mods.frenzyRate - 0.3) < 1e-9, 'rate bonus untouched');
  assert.ok(Math.abs(wraith.mutator.mods.frenzyDurationMult + 0.075) < 1e-9, 'duration penalty halved');
  assert.ok(Math.abs(plain.mutator.mods.frenzyDurationMult + 0.15) < 1e-9);
  assert.ok(wraith.getFrenzyDuration() > plain.getFrenzyDuration(), 'wraith keeps more frenzy time');
});

test('v1.7.1 UI/renderer wiring: motifs, look colors, settings version badge and reroll guard', () => {
  const renderer = read('src/renderer.js');
  const main = read('src/main.js');
  const html = read('index.html');
  const css = read('src/styles.css');
  const pkg = JSON.parse(read('package.json'));

  assert.match(renderer, /import\s*\{[^}]*characterLookFor[^}]*\}\s*from '\.\/meta\.js'/);
  assert.ok(renderer.includes('characterLookFor(game.character, pal)'));
  assert.ok(renderer.includes('drawPacMotif('));
  for (const motif of ['chomp', 'antenna', 'wisp', 'orbit', 'prism']) {
    assert.ok(renderer.includes(`'${motif}'`), `renderer handles ${motif} motif`);
  }
  const motifStart = renderer.indexOf('drawPacMotif(ctx, look, x, y, R, angle, t, k) {');
  const motifEnd = renderer.indexOf('updateTrail(dt, game, fx) {', motifStart);
  assert.ok(motifStart > 0 && motifEnd > motifStart, 'motif helper exists');
  assert.ok(!renderer.slice(motifStart, motifEnd).includes('shadowBlur'), 'motifs use flat shapes only');

  const versionPattern = new RegExp(`<p class="settings-version">NEON CHOMP <span id="settingsVersion">v${pkg.version.replace(/\./g, '\\.')}</span></p>`);
  assert.match(html, versionPattern, 'settings footer carries the current version');
  assert.ok(
    main.includes("E.settingsVersion.textContent = `v${PWA_CACHE_NAME.replace('neon-chomp-v', '')}`"),
    'settings badge reads the version from the PWA cache name',
  );
  assert.match(css, /\.settings-version\s*\{/);

  assert.ok(main.includes('E.btnFreeReroll.disabled = !((game.draftFreeReroll || 0) > 0 || !game.freeRerollUsed)'));
  assert.ok(main.includes('if (((game.draftFreeReroll || 0) <= 0 && game.freeRerollUsed)'));
  assert.ok(main.includes("const ascension = mode === 'roguelite' || mode === 'precision'"));
  assert.ok(main.includes("mode === 'roguelite' || mode === 'daily' || mode === 'precision' || mode === 'zen'"));
});
