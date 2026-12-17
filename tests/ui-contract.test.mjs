// Static contract checks between index.html, main.js, styles.css and the
// upgrade catalogue — catches typos in element IDs and SVG icon references
// without needing a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { UPGRADE_LIST } from '../src/upgrades.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

const html = read('index.html');
const main = read('src/main.js');
const css = read('src/styles.css');

const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));

test('every element fetched in main.js exists in index.html', () => {
  const lookups = [...main.matchAll(/\$\('([^']+)'\)/g)].map((m) => m[1]);
  assert.ok(lookups.length > 40, 'main.js should look up the HUD nodes');
  const missing = lookups.filter((id) => !htmlIds.has(id));
  assert.deepEqual(missing, []);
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
