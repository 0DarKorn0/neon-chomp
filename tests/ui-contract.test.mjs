// Static contract checks between index.html, main.js, styles.css and the
// upgrade catalogue — catches typos in element IDs and SVG icon references
// without needing a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { UPGRADE_LIST } from '../src/upgrades.js';
import { STRINGS, UI_TEXT_SELECTORS } from '../src/i18n.js';
import { MODE_IDS, MODE_DEFS } from '../src/modes.js';
import { CHARACTER_IDS, CHARACTERS, KEY_ACTIONS } from '../src/meta.js';
import { ABILITY_IDS } from '../src/abilities.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

const html = read('index.html');
const main = read('src/main.js');
const css = read('src/styles.css');
const uiDir = path.join(ROOT, 'src/ui');
const uiModules = readdirSync(uiDir).filter((f) => f.endsWith('.js')).sort();
const uiSources = uiModules.map((f) => read(`src/ui/${f}`));

const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));

test('every element fetched in main.js exists in index.html', () => {
  const sources = [main, ...uiSources];
  const lookups = sources.flatMap((src) => [...src.matchAll(/\$\('([^']+)'\)/g)].map((m) => m[1]));
  assert.ok(lookups.length > 190, 'main.js and src/ui/*.js should look up the HUD nodes');
  const missing = lookups.filter((id) => !htmlIds.has(id));
  assert.deepEqual(missing, []);
});

test('v1.2 src/ui view modules stay pure (DOM-free) and are real ES modules', () => {
  assert.ok(uiModules.length >= 5, `expected at least 5 pure UI modules, got ${uiModules.length}`);
  for (const [i, src] of uiSources.entries()) {
    const name = uiModules[i];
    assert.ok(/\bexport\s+(?:function|const)\b/.test(src), `${name} has named exports`);
    assert.ok(!/\bdocument\b/.test(src), `${name} does not touch document`);
    assert.ok(!/\bwindow\b/.test(src), `${name} does not touch window`);
    assert.ok(!/\$\s*\(/.test(src), `${name} does not use DOM helpers`);
    assert.ok(!/\bquerySelector\b/.test(src), `${name} does not query the DOM`);
  }
});

test('every SVG icon used by upgrades exists in the inline sprite', () => {
  for (const upgrade of UPGRADE_LIST) {
    assert.ok(htmlIds.has(upgrade.icon), `missing SVG symbol ${upgrade.icon} for ${upgrade.id}`);
  }
});

test('static SVG <use> references in index.html resolve to sprite symbols', () => {
  const refs = [...html.matchAll(/<use[^>]*\bhref="#([^"]+)"/g)].map((m) => m[1]);
  assert.ok(refs.length > 5);
  const missing = refs.filter((id) => !htmlIds.has(id));
  assert.deepEqual(missing, []);
});

test('overlays exist with the expected hidden state', () => {
  for (const id of ['menuOverlay', 'pauseOverlay', 'upgradeOverlay', 'gameoverOverlay', 'helpOverlay']) {
    assert.ok(html.includes(`id="${id}"`), `overlay ${id} present`);
  }
  // Only the menu and help overlays are visible before JS runs (help is toggled by JS).
  assert.match(html, /id="menuOverlay"[^>]*>/);
  for (const id of ['pauseOverlay', 'upgradeOverlay', 'gameoverOverlay', 'helpOverlay']) {
    assert.match(html, new RegExp(`id="${id}"[^>]*\\bhidden\\b|\\bhidden\\b[^>]*id="${id}"`), `${id} starts hidden`);
  }
});

test('local stylesheet, script and asset references exist', () => {
  const files = [
    'assets/favicon.svg',
    'src/main.js',
    'src/styles.css',
    'src/engine.js',
    'src/renderer.js',
    'src/audio.js',
    'src/fx.js',
    'src/biomes.js',
    'src/upgrades.js',
    'src/maze.js',
    'src/maze-geometry.js',
    'src/constants.js',
  ];
  for (const file of files) assert.ok(existsSync(path.join(ROOT, file)), `${file} exists`);
  assert.ok(html.includes('src="src/main.js"'));
  assert.ok(html.includes('href="src/styles.css"'));
  assert.ok(html.includes('href="assets/favicon.svg"'));
});

test('font files referenced from CSS exist and have license files', () => {
  const fontRefs = [...css.matchAll(/url\('\.\.\/assets\/fonts\/([^']+)'\)/g)].map((m) => m[1]);
  assert.ok(fontRefs.length >= 5);
  for (const file of fontRefs) {
    assert.ok(existsSync(path.join(ROOT, 'assets/fonts', file)), `font ${file} exists`);
  }
  const fontsDir = path.join(ROOT, 'assets/fonts');
  for (const license of ['OFL-Bungee.txt', 'OFL-SairaCondensed.txt', 'OFL-SpaceMono.txt']) {
    assert.ok(existsSync(path.join(fontsDir, license)), `${license} license present`);
  }
  // The poster skin references the self-hosted Bungee / Saira Condensed / Space Mono set.
  for (const family of ['Bungee', 'Saira Condensed', 'Space Mono']) {
    assert.ok(css.includes(`font-family: '${family}'`), `${family} @font-face declared`);
  }
  assert.ok(fontRefs.some((f) => f.startsWith('bungee-')), 'Bungee woff2 referenced');
  assert.ok(fontRefs.some((f) => f.startsWith('saira-condensed-')), 'Saira Condensed woff2 referenced');
  assert.ok(fontRefs.some((f) => f.startsWith('space-mono-')), 'Space Mono woff2 referenced');
  for (const license of ['OFL-Orbitron.txt', 'OFL-Rajdhani.txt']) {
    assert.ok(existsSync(path.join(fontsDir, license)), `${license} license present`);
  }
});

test('CSS has no unfinished chunk markers and balanced braces', () => {
  assert.equal(/\/\*\s*PART\d+\s*\*\//.test(css), false, 'unfinished PART marker left in styles.css');
  let depth = 0;
  let inComment = false;
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    const next = css[i + 1];
    if (!inComment && ch === '/' && next === '*') {
      inComment = true;
      i++;
      continue;
    }
    if (inComment && ch === '*' && next === '/') {
      inComment = false;
      i++;
      continue;
    }
    if (inComment) continue;
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    assert.ok(depth >= 0, 'unexpected } in CSS');
  }
  assert.equal(inComment, false, 'unterminated CSS comment');
  assert.equal(depth, 0, 'unbalanced CSS braces');
});

test('main.js HTML templates only use known status/class hooks', () => {
  // Class names toggled from JS should exist somewhere in the stylesheet.
  const classes = [
    'frenzy-active',
    'is-ready',
    'is-active',
    'is-flashing',
    'is-done',
    'is-live',
    'is-pressed',
    'is-hot',
    'is-muted',
    'upgrade-card',
    'result-cell',
    'recap-chip',
    'life-dot',
    'lives-empty',
    'effect-chip',
    'augment-item',
    'augment-ico',
    'augment-txt',
    'augment-count',
  ];
  for (const cls of classes) {
    assert.ok(css.includes(`.${cls}`), `styles.css defines .${cls}`);
  }
});

test('poster stage keeps plain horizontal gutters (no viewport-based padding that squeezes wide screens)', () => {
  // Regression: the legacy `.stage` rule uses `max(16px, calc((100vw - 1392px) / 2))`
  // as side padding inside a 1440px max-width box. On ~1900px+ viewports that padding
  // ate the grid content width and collapsed the cabinet column to a sliver.
  const posterStart = css.indexOf('RISO ARCADE POSTER SKIN');
  assert.ok(posterStart > 0, 'poster skin section exists');
  const poster = css.slice(posterStart).replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!poster.includes('100vw - 1392px'), 'poster skin must not reuse the viewport-based stage padding');
  const stageRule = poster.match(/\.stage\s*\{[^}]*\}/);
  assert.ok(stageRule, 'poster skin overrides .stage');
  const body = stageRule[0];
  assert.match(body, /padding\s*:\s*[^;]*clamp\([^;]*\)\s+[^;]*;/, 'poster .stage sets its own horizontal padding');
  assert.ok(!/padding\s*:[^;]*100vw/.test(body), 'poster .stage padding is not derived from 100vw');
});

// ===========================================================================
// v1.1 UI contract
// ===========================================================================

const openTag = (id) => {
  const m = html.match(new RegExp(`<[a-z][^>]*\\bid="${id}"[^>]*>`));
  return m ? m[0] : '';
};

test('v1.1 overlays start hidden and declare dialog semantics', () => {
  const dialogs = [
    'pauseOverlay',
    'upgradeOverlay',
    'shopOverlay',
    'gameoverOverlay',
    'settingsOverlay',
    'achievementsOverlay',
    'statsOverlay',
    'tutorialOverlay',
    'helpOverlay',
    'eventOverlay',
    'cosmeticsOverlay',
  ];
  for (const id of dialogs) {
    const tag = openTag(id);
    assert.ok(tag, `${id} exists`);
    assert.match(tag, /\brole="dialog"/, `${id} is a dialog`);
    assert.match(tag, /\baria-label="[^"]+"/, `${id} has an aria-label`);
    assert.match(tag, /\bhidden\b/, `${id} starts hidden`);
  }
  const confirm = openTag('confirmOverlay');
  assert.match(confirm, /\brole="alertdialog"/);
  assert.match(confirm, /\baria-label="[^"]+"/);
  assert.match(confirm, /\bhidden\b/);
  const replay = openTag('replayOverlay');
  assert.match(replay, /\brole="status"/);
  assert.match(replay, /\bhidden\b/);
  // Menu is the only overlay visible before JS boots (and offers no close button).
  const menu = openTag('menuOverlay');
  assert.match(menu, /\brole="dialog"/);
  assert.ok(!/\bhidden\b/.test(menu), 'menuOverlay is visible in markup');
});

test('every HTML ID is wired: only sprite symbols and static SVG/cabinet IDs are HTML-only', () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'HTML IDs are unique');
  const lookups = new Set([...main.matchAll(/\$\('([^']+)'\)/g)].map((m) => m[1]));
  assert.equal(/\$\("/.test(main), false, 'main.js uses single quotes in $() lookups');
  const symbolIds = new Set([...html.matchAll(/<symbol\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1]));
  assert.ok(symbolIds.size >= 43, 'inline icon sprite is present');
  const staticOnly = new Set([...symbolIds, 'brandPac', 'dialGrad', 'dialGradActive', 'cabinet']);
  const unwired = ids.filter((id) => !lookups.has(id) && !staticOnly.has(id));
  assert.deepEqual(unwired, [], 'HTML IDs not looked up from main.js');
  const dangling = [...lookups].filter((id) => !ids.includes(id));
  assert.deepEqual(dangling, [], 'main.js lookups missing from index.html');
  assert.ok(lookups.size >= 190, `expected a broad HUD wiring, got ${lookups.size} lookups`);
});

test('i18n selectors resolve to the expected DOM hooks', () => {
  const labelButtons = Object.entries(UI_TEXT_SELECTORS).filter(([sel]) => sel.endsWith('.btn-label'));
  const titleSelectors = Object.entries(UI_TEXT_SELECTORS).filter(([sel]) => !sel.endsWith('.btn-label'));
  assert.equal(labelButtons.length, 7);
  assert.equal(titleSelectors.length, 6);
  for (const [selector] of labelButtons) {
    const id = selector.match(/^#([A-Za-z0-9_-]+) \.btn-label$/)[1];
    const tag = openTag(id);
    assert.ok(tag, `${id} button exists`);
    const start = html.indexOf(tag);
    const end = html.indexOf('</button>', start);
    const inner = html.slice(start, end);
    assert.match(inner, /class="btn-label"/, `${id} wraps its label in span.btn-label`);
  }
  for (const [selector] of titleSelectors) {
    const id = selector.slice(1);
    assert.ok(openTag(id), `${id} exists for ${selector}`);
  }
  // Every UI_TEXT_SELECTORS key exists in both language tables.
  for (const [selector, key] of Object.entries(UI_TEXT_SELECTORS)) {
    assert.ok(key in STRINGS.pl, `PL string for ${selector}`);
    assert.ok(key in STRINGS.en, `EN string for ${selector}`);
  }
});

test('data-i18n attributes reference keys present in both PL and EN tables', () => {
  const plKeys = Object.keys(STRINGS.pl).sort();
  const enKeys = Object.keys(STRINGS.en).sort();
  assert.deepEqual(enKeys, plKeys, 'PL and EN string tables have identical key sets');
  const used = new Set();
  for (const m of html.matchAll(/\bdata-i18n(?:-ph)?="([^"]+)"/g)) used.add(m[1]);
  assert.ok(used.size >= 38, `expected a localised UI surface, got ${used.size} keys`);
  const missing = [...used].filter((key) => !(key in STRINGS.pl) || !(key in STRINGS.en));
  assert.deepEqual(missing, [], 'data-i18n keys missing from STRINGS');
});

test('mode tabs, starter capsules, abilities and key remap expose sprite icons', () => {
  assert.deepEqual([...MODE_IDS], ['roguelite', 'classic', 'daily', 'bossrush', 'precision', 'zen']);
  for (const id of MODE_IDS) {
    assert.ok(htmlIds.has(MODE_DEFS[id].icon), `mode ${id} icon ${MODE_DEFS[id].icon} exists in sprite`);
  }
  assert.equal(CHARACTER_IDS.length, 6);
  for (const id of CHARACTER_IDS) {
    assert.ok(htmlIds.has(CHARACTERS[id].icon), `character ${id} icon ${CHARACTERS[id].icon} exists in sprite`);
  }
  assert.equal(ABILITY_IDS.length, 14);
  assert.equal(KEY_ACTIONS.length, 8);
  // Static sprite symbols used by the new HUD panels and menu chips resolve.
  for (const id of ['i-dice', 'i-clock', 'i-wave', 'i-snow', 'i-burst', 'i-speed', 'i-gem', 'i-crown']) {
    assert.ok(htmlIds.has(id), `sprite symbol ${id} present`);
  }
});

test('v1.1 module ban: no player-control inversion anywhere in src/', () => {
  const dir = path.join(ROOT, 'src');
  const offenders = [];
  const scan = (folder) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) scan(full);
      else if (entry.name.endsWith('.js')) {
        const text = readFileSync(full, 'utf8');
        if (/invertControls/.test(text) || /\binvert\w*Controls\b/.test(text)) offenders.push(path.relative(ROOT, full));
      }
    }
  };
  scan(dir);
  assert.deepEqual(offenders, [], 'control inversion must never come back');
});

test('v1.1 HUD, menu, panel and accessibility class hooks exist in styles.css', () => {
  const classes = [
    'menu-content-v11',
    'menu-setup',
    'segmented',
    'mode-tab',
    'seed-row',
    'seed-input',
    'character-list',
    'character-card',
    'char-lock',
    'menu-progress',
    'ability-row',
    'ability-chip',
    'ability-ico',
    'ability-fill',
    'token-pill',
    'contract-card',
    'contract-row',
    'contract-progress',
    'curses-card',
    'curse-chip',
    'boss-group',
    'boss-sep',
    'card-special',
    'pact-panel',
    'pact-grid',
    'pact-blessing',
    'pact-curse',
    'pact-actions',
    'draft-tools',
    'draft-tool-row',
    'draft-token-pill',
    'btn-chip',
    'overlay-panel',
    'panel-card',
    'panel-head',
    'wide-card',
    'token-bank',
    'shop-card',
    'shop-items',
    'shop-item',
    'shop-body',
    'shop-cost',
    'shop-ico',
    'settings-card',
    'settings-grid',
    'setting-row',
    'setting-check',
    'key-remap',
    'key-remap-row',
    'key-remap-btn',
    'achievements-list',
    'achievement-card',
    'achievement-ico',
    'achievement-body',
    'achievement-reward',
    'stats-columns',
    'stats-summary',
    'stats-list',
    'stat-card',
    'tutorial-card',
    'tutorial-step',
    'tutorial-dot',
    'replay-bar',
    'replay-dot',
    'replay-info',
    'upgrade-name',
    'upgrade-desc',
    'upgrade-flavor',
    'gameover-meta',
    'recap-achievement',
    'confirm-card',
    'is-discard-mode',
    'is-recycle-mode',
    'is-listening',
    'is-locked',
    'is-selected',
    'is-disabled',
    'character-slot',
    'character-detail',
    'character-detail-ico',
    'character-detail-head',
    'character-detail-flavor',
    'character-detail-lock',
    'menu-mode-note',
    'menu-mode-facts',
    'owned-augments',
    'owned-head',
    'owned-title',
    'owned-synergies',
    'owned-list',
    'owned-empty',
    'augment-chip',
    'augment-chip-ico',
    'augment-chip-name',
    'augment-chip-count',
    'has-pact',
    'touch-swap',
    'high-contrast',
    'big-hud',
    'reduce-fx',
  ];
  for (const cls of classes) {
    assert.ok(css.includes(`.${cls}`), `styles.css defines .${cls}`);
  }
});

test('v1.1 readability: augment card description stays large and dark on paper', () => {
  const ruleBodies = (sel) => [...css.matchAll(new RegExp(`\\${sel}\\s*\\{([^}]*)\\}`, 'g'))].map((m) => m[1]);
  const pxSizes = (bodies) =>
    bodies.map((b) => Number((b.match(/font-size\s*:\s*([\d.]+)px/) || [0, 0])[1])).filter((n) => n > 0);
  const descRules = ruleBodies('.upgrade-desc');
  assert.ok(descRules.length >= 1, '.upgrade-desc rule exists');
  assert.ok(Math.max(...pxSizes(descRules)) >= 16, 'upgrade description reaches at least 16px');
  assert.ok(descRules.some((b) => /font-size\s*:\s*(1[6-9]|2\d)px/.test(b) && /color\s*:\s*#1[0-9a-f]{5}/i.test(b)), 'large description uses dark ink on paper');
  const nameRules = ruleBodies('.upgrade-name');
  assert.ok(nameRules.length >= 1 && Math.max(...pxSizes(nameRules)) >= 18, 'upgrade name is at least 18px');
  const flavorRules = ruleBodies('.upgrade-flavor');
  assert.ok(flavorRules.some((b) => /color\s*:\s*#(?:3|4|5)[0-9a-f]{5}/i.test(b)), 'flavor text stays dark enough on paper');
});

test('renderer keeps shadowBlur out of the per-frame path', () => {
  const renderer = read('src/renderer.js');
  // render() is the last method in the class: everything after it runs per frame.
  const start = renderer.indexOf('  render(game, fx, dt = 0) {');
  assert.ok(start > 0, 'render() found');
  const frame = renderer.slice(start);
  const assigns = [...frame.matchAll(/\.shadowBlur\s*=\s*([^;]+);/g)].map((m) => m[1].trim());
  assert.deepEqual(assigns, ['0'], 'render loop may only reset shadowBlur to 0');
  // The only bloom shadow lives in cached offscreen sprites (glow orb / wall layer).
  const orbStart = renderer.indexOf('  getOrbSprite(');
  const orbEnd = renderer.indexOf('  getDotSprite(', orbStart);
  assert.ok(orbStart > 0 && orbEnd > orbStart, 'orb sprite cache found');
  const orb = renderer.slice(orbStart, orbEnd);
  assert.match(orb, /shadowBlur\s*=\s*22/, 'cached orb sprite uses soft shadow');
  assert.match(orb, /shadowBlur\s*=\s*0/, 'shadowBlur reset after cached sprite');
  const outside = renderer.slice(0, orbStart) + renderer.slice(orbEnd);
  const other = [...outside.matchAll(/\.shadowBlur\s*=\s*([^;]+);/g)]
    .map((m) => m[1].trim())
    .filter((v) => v !== '0');
  assert.deepEqual(other, [], 'no per-entity shadowBlur outside cached sprites');
  // Wall-layer cache must be keyed to the exact maze rows, otherwise a stale
  // board's walls render under the current maze's pellets and actors.
  const wallStart = renderer.indexOf('  getWallLayer(');
  const wallEnd = renderer.indexOf('  getDotSprite(', wallStart);
  assert.ok(wallStart > 0 && wallEnd > wallStart, 'wall layer cache found');
  const wall = renderer.slice(wallStart, wallEnd);
  assert.match(wall, /cached\.rows === mazeRows/, 'wall cache validates maze rows identity');
  assert.match(wall, /\{ rows: mazeRows, canvas: layer \}/, 'wall cache stores maze rows reference');
});

test('v1.1 never puts transform/filter/backdrop-filter on the cabinet shell', () => {
  const offenders = [];
  const ruleRe = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = ruleRe.exec(css))) {
    const selector = m[1].replace(/\/\*[\s\S]*?\*\//g, '').trim();
    const body = m[2];
    if (!/\.cabinet(?:\b|-bezels|-inner|-bezel|-inner)/.test(selector)) continue;
    if (/\.cabinet-(?:marquee|deck|bulbs|neon)/.test(selector)) continue;
    if (/(?:^|;|\s)(?:transform|filter|-webkit-backdrop-filter|backdrop-filter)\s*:/.test(body)) {
      offenders.push(selector.split('\n').pop().trim());
    }
  }
  assert.deepEqual(offenders, [], 'cabinet positioning relies on an untransformed shell');
});

test('new shortcuts do not collide with movement / frenzy / system keys', () => {
  // Ability keys are remappable but default to KeyQ / KeyE / KeyR.
  const keysSrc = read('src/meta.js');
  const block = keysSrc.match(/DEFAULT_KEYS\s*=\s*Object\.freeze\(\{([\s\S]*?)\}\)/);
  assert.ok(block, 'DEFAULT_KEYS exists');
  const defaults = Object.fromEntries([...block[1].matchAll(/(\w+)\s*:\s*'([^']+)'/g)].map((m) => [m[1], m[2]]));
  assert.equal(defaults.up, 'ArrowUp');
  assert.equal(defaults.down, 'ArrowDown');
  assert.equal(defaults.left, 'ArrowLeft');
  assert.equal(defaults.right, 'ArrowRight');
  assert.equal(defaults.frenzy, 'Space');
  for (const a of ABILITY_IDS) {
    assert.ok(!['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyP', 'Escape', 'KeyH', 'KeyM', 'KeyF'].includes(defaults[a]), `${a} default does not collide`);
  }
  assert.equal(new Set(Object.values(defaults)).size, Object.keys(defaults).length, 'default key bindings are unique');
});

// ===========================================================================
// v1.1.1 UI feedback fixes
// ===========================================================================

test('v1.1.1: mode briefs, coin plate and localised draft/owned labels are wired', () => {
  const note = openTag('menuModeNote');
  assert.match(note, /class="menu-mode-note"/);
  assert.match(note, /\bhidden\b/);
  for (const key of [
    'menu.brief.classic',
    'menu.brief.bossrush',
    'deck.coin',
    'draft.owned',
    'draft.ownedEmpty',
    'draft.synergies',
    'settings.touchSwap',
  ]) {
    assert.ok(STRINGS.pl[key] && STRINGS.en[key], `${key} present in PL and EN`);
  }
  for (const key of ['menu.brief.classic', 'menu.brief.bossrush']) {
    assert.ok(STRINGS.pl[key].includes('•'), `${key} PL splits into bullet fact chips`);
    assert.ok(STRINGS.en[key].includes('•'), `${key} EN splits into bullet fact chips`);
  }
  assert.ok(main.includes("'menu.brief.classic'") && main.includes("'menu.brief.bossrush'"), 'refreshMenu reads the mode briefs');
  assert.ok(main.includes('menu-mode-facts') && main.includes('E.menuModeNote.hidden'), 'mode note renders fact chips and toggles visibility');
  assert.match(css, /\.menu-mode-note\[hidden\]\s*\{\s*display:\s*none\s*!important/);
  assert.match(html, /class="deck-plate deck-plate-right" data-i18n="deck\.coin"/, 'coin plate is localised');
});

test('v1.1.1: draft shows owned augments between the pact offer and the cards', () => {
  const pactIdx = html.indexOf('id="pactPanel"');
  const ownedIdx = html.indexOf('class="owned-augments"');
  const cardsIdx = html.indexOf('id="upgradeCards"');
  assert.ok(pactIdx > 0 && ownedIdx > pactIdx && cardsIdx > ownedIdx, 'owned augments sit between pact and cards');
  assert.match(html, /id="ownedSynergies" class="owned-synergies"/);
  assert.match(html, /id="ownedList" class="owned-list"/);
  assert.ok(main.includes('function renderOwnedAugments') && main.includes('augment-chip-count'), 'draft renders owned augment chips');
  assert.ok(main.includes("classList.toggle('has-pact'"), 'pact drafts flag the draft content for compact styling');
  assert.match(css, /\.upgrade-content:where\(\.has-pact\)\s+\.upgrade-head/);
});

test('v1.1.1: locked capsules preview in the detail panel instead of native tooltips', () => {
  const start = main.indexOf('E.characterList.innerHTML = CHARACTER_IDS.map');
  const end = main.indexOf('const showCardDetail', start);
  const template = main.slice(start, end);
  assert.ok(template.length > 100, 'character template found');
  assert.ok(!/\btitle=/.test(template), 'capsule buttons carry no native title tooltip');
  assert.match(template, /class="character-slot\$\{isUnlocked \? '' : ' is-locked'\}"/);
  assert.match(template, /class="char-lock"/);
  assert.match(main, /slot\.addEventListener\('pointerenter'/, 'hover previews the capsule');
  assert.match(main, /slot\.addEventListener\('click', \(\) => showCardDetail\(cid\)\)/, 'tap previews locked capsules');
  assert.match(main, /function renderCharacterDetail/);
  assert.match(html, /<div id="characterDetail" class="character-detail" aria-live="polite"><\/div>/);
  // Locked buttons are truly disabled and ignore pointer events so the slot handles the click.
  assert.match(css, /\.character-card:disabled\s*\{[^}]*pointer-events:\s*none/, 'disabled capsule buttons ignore pointer events');
  assert.match(css, /\.character-slot\.is-locked\s*\{[^}]*cursor:\s*not-allowed/, 'locked slot flags its state');
  assert.match(css, /\.character-text em\s*\{\s*display:\s*none/);
});

test('v1.1.1: touch layout swap setting, CSS order and desktop layout tiers', () => {
  assert.match(html, /<input id="setTouchSwap" type="checkbox" \/>/);
  assert.ok(main.includes("classList.toggle('touch-swap'"), 'applySettings toggles body.touch-swap');
  assert.match(css, /body\.touch-swap\s+\.touch-controls\s*\{\s*flex-direction:\s*row-reverse/);
  // 1440 desktop reserves a stable setup height so Start stays put across modes.
  assert.match(css, /\.menu-setup\s*\{[^}]*min-height:\s*276px/);
  assert.match(css, /\.menu-mode-note\s*\{[^}]*margin:\s*auto\s+0/);
  // Wide desktop tier (1600px+) and ultra tier (2200px+).
  const largeAt = css.indexOf('@media (min-width: 1600px) and (min-height: 900px)');
  assert.ok(largeAt > 0, '1600px desktop tier exists');
  const large = css.slice(largeAt, css.indexOf('@media (min-width: 2200px) and (min-height: 1200px)'));
  assert.match(large, /\.cabinet\s*\{[^}]*width:\s*min\(100%,\s*820px/);
  assert.match(large, /\.menu-content\.menu-content-v11\s*\{\s*max-width:\s*620px/);
  assert.match(large, /\.settings-card\s*\{\s*width:\s*min\(100%,\s*860px\)/);
  assert.match(large, /\.upgrade-content\s*\{\s*max-width:\s*1240px/);
  const ultraAt = css.indexOf('@media (min-width: 2200px) and (min-height: 1200px)');
  assert.ok(ultraAt > largeAt, '2200px ultra tier follows the 1600px tier');
  const ultra = css.slice(ultraAt);
  assert.match(ultra, /\.stage\s*\{[^}]*max-width:\s*2120px/);
  assert.match(ultra, /\.cabinet\s*\{[^}]*width:\s*min\(100%,\s*1040px/);
  assert.match(ultra, /\.menu-content\.menu-content-v11\s*\{\s*max-width:\s*720px/);
  assert.match(ultra, /\.settings-card\s*\{\s*width:\s*min\(100%,\s*1020px\)/);
  // Compacting draft rules exist for short laptops (1280x720).
  assert.match(css, /@media \(min-width: 1200px\) and \(max-height: 840px\)\s*\{[\s\S]*?\.overlay-upgrade\s+\.upgrade-head/);
});

// ===========================================================================
// v1.2 UI contract: save/resume, events, wardrobe, stats
// ===========================================================================

test('v1.2: continue button, sparks, event and cosmetics overlays are wired', () => {
  for (const id of ['btnContinue', 'btnCosmetics', 'btnCloseCosmetics', 'uiMenuSparks', 'gameoverSparks', 'achievementsSparks', 'statsModes', 'statsChars', 'cosmeticsTitle', 'cosmeticsSparks', 'cosmeticsGrid', 'eventKicker', 'eventTitle', 'eventDesc', 'eventIconUse', 'eventChoices']) {
    assert.ok(lookupsIn(main).has(id), `main.js looks up ${id}`);
    assert.ok(openTag(id), `${id} exists in index.html`);
  }
  assert.match(openTag('btnContinue'), /\btype="button"/);
  assert.match(openTag('btnContinue'), /\bhidden\b/, 'continue button starts hidden until a run is saved');
  assert.match(openTag('btnContinue'), /\bdisabled\b/);
  for (const cls of [
    'btn-continue',
    'btn-continue-meta',
    'menu-sparks',
    'event-card',
    'event-head',
    'event-icon',
    'event-choice',
    'event-choice-key',
    'event-choice-body',
    'event-choice-label',
    'event-choice-desc',
    'event-choice-hint',
    'event-foot',
    'cosmetics-card',
    'cosmetics-hint',
    'cosmetics-grid',
    'cosmetics-group-title',
    'cosmetics-items',
    'cosmetic-card',
    'cosmetic-preview',
    'cosmetic-swatch',
    'cosmetic-body',
    'cosmetic-badge',
    'cosmetic-desc',
    'cosmetic-foot',
    'cosmetic-action',
    'cosmetic-equipped-mark',
    'token-bank-sparks',
    'achievement-sparks',
    'gameover-sparks',
    'stats-usage',
    'usage-row',
    'usage-row-head',
    'usage-row-meta',
  ]) {
    assert.ok(css.includes(`.${cls}`), `styles.css defines .${cls}`);
  }
  for (const hook of ['overlay-event', 'overlay-panel', 'cosmeticsOverlay', 'eventOverlay']) {
    assert.ok(html.includes(hook) || css.includes(hook), `${hook} present`);
  }
});

test('v1.2: main.js wires resume, events, wardrobe, stats and pure UI helpers', () => {
  for (const literal of [
    "from './ui/format.js'",
    "from './ui/tutorial.js'",
    "from './ui/event-view.js'",
    "from './ui/cosmetics-view.js'",
    "from './ui/stats-view.js'",
    "from './cosmetics.js'",
    "from './events.js'",
    'function saveActiveRun',
    'function resumeSavedRun',
    'function renderEventOverlay',
    'function resolveEventChoice',
    'function renderCosmetics',
    'function buyCosmeticFromUI',
    'function equipCosmeticFromUI',
    'function applyCosmetics',
    "recordInput('event'",
    "case 'event':",
    "case 'eventResolved':",
    'loadSnapshot(',
    'serialize()',
    'recordRunStats(',
    'computeRunSparks(',
    'usageRows(',
    'usageSummaryText(',
    'eventChoiceViews(',
    'eventKickerText(',
    'eventResolutionText(',
    'cosmeticActionState(',
    'cosmeticSparksLine(',
    'tutorialStepAt(',
  ]) {
    assert.ok(main.includes(literal), `main.js includes ${literal}`);
  }
  assert.ok(!main.includes('const TUTORIAL_STEPS'), 'tutorial copy lives in src/ui/tutorial.js only');
  assert.ok(!main.includes("case 'eventResolved':\n      default:"), 'eventResolved is handled in processEvents');
  assert.ok(html.includes('id="statsModes"') && main.includes('E.statsModes'), 'per-mode stats section wired');
  assert.ok(html.includes('id="statsChars"') && main.includes('E.statsChars'), 'per-character stats section wired');
  assert.ok(main.includes("data-i18n=\"cosmetics.close\"") === false && html.includes('data-i18n="cosmetics.close"'), 'close button is localised via data-i18n');
  assert.ok(STRINGS.pl['cosmetics.close'] && STRINGS.en['cosmetics.close'], 'cosmetics.close localised');
  assert.ok(STRINGS.pl['menu.cosmetics'] && STRINGS.en['menu.cosmetics'], 'menu.cosmetics localised');
  assert.ok(STRINGS.pl['menu.sparks'] && STRINGS.en['menu.sparks'], 'menu.sparks localised');
});

test('v1.2: cosmetic palette/frame/theme CSS keeps the cabinet shell transform-free and readable', () => {
  assert.match(css, /body\[data-cosmetic-palette\]:not\(\[data-cosmetic-palette='default'\]\)\s+\.menu-content-v11\s+\.logo-bottom/);
  assert.match(css, /body\[data-cosmetic-frame='frame-gold'\]\s+\.cabinet-bezel\s*\{[^}]*box-shadow/);
  assert.match(css, /body\[data-cosmetic-theme='theme-sunset'\]\s+\.page-atmosphere/);
  // Achievements panel hosts a sparks balance chip.
  assert.match(html, /class="token-bank token-bank-sparks"[^>]*>[\s\S]{0,220}?id="achievementsSparks"/);
  assert.match(openTag('gameoverSparks'), /gameover-sparks/);
});

function lookupsIn(src) {
  return new Set([...src.matchAll(/\$\('([^']+)'\)/g)].map((m) => m[1]));
}

