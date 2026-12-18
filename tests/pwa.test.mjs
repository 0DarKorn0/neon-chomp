// PWA + shipping deliverables contract: manifest, icons, module service worker,
// CI workflow and the browser e2e harness stay in sync with src/pwa.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  MANIFEST,
  PWA_ASSETS,
  PWA_CACHE_NAME,
  canRegisterServiceWorker,
  canUsePwa,
  installPwaHead,
} from '../src/pwa.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const stripDot = (p) => p.replace(/^\.\//, '');

const html = read('index.html');
const main = read('src/main.js');
const css = read('src/styles.css');
const sw = read('sw.js');

function walkJs(dir) {
  const out = [];
  for (const entry of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    if (entry.isDirectory()) out.push(...walkJs(path.join(dir, entry.name)));
    else if (entry.name.endsWith('.js')) out.push(path.join(dir, entry.name).replace(/\\/g, '/'));
  }
  return out;
}

test('manifest.webmanifest is valid JSON identical to MANIFEST in pwa.js', () => {
  const file = path.join(ROOT, 'manifest.webmanifest');
  assert.ok(existsSync(file), 'manifest.webmanifest exists');
  const parsed = JSON.parse(read('manifest.webmanifest'));
  assert.deepEqual(parsed, JSON.parse(JSON.stringify(MANIFEST)));
  assert.equal(parsed.start_url, './index.html');
  assert.equal(parsed.scope, './');
  assert.equal(parsed.display, 'standalone');
  assert.equal(parsed.theme_color, '#05030f');
  assert.equal(parsed.background_color, '#0b0a1f');
  for (const rel of ['src', 'sizes', 'type']) {
    for (const icon of parsed.icons) assert.ok(icon[rel], `manifest icon has ${rel}`);
  }
});

test('PWA icons exist with real PNG headers and advertised dimensions', () => {
  for (const size of [192, 512]) {
    const file = path.join(ROOT, 'assets', `icon-${size}.png`);
    assert.ok(existsSync(file), `icon-${size}.png exists`);
    const buf = readFileSync(file);
    assert.deepEqual([...buf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'PNG signature');
    assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR');
    assert.equal(buf.readUInt32BE(16), size, 'icon width');
    assert.equal(buf.readUInt32BE(20), size, 'icon height');
    assert.ok(buf.length > 5000, 'icon is not a placeholder');
  }
});

test('PWA precache list covers every module, stylesheet, font, manifest and icon on disk', () => {
  const listed = new Set(PWA_ASSETS.map(stripDot));
  for (const asset of PWA_ASSETS) {
    assert.ok(asset.startsWith('./'), `${asset} is a relative ./ path`);
    if (asset === './') continue;
    assert.ok(existsSync(path.join(ROOT, stripDot(asset))), `${asset} exists on disk`);
  }
  const modules = walkJs('src');
  assert.ok(modules.length >= 30, `expected 30+ modules, found ${modules.length}`);
  for (const mod of modules) assert.ok(listed.has(mod), `${mod} is precached`);
  assert.ok(listed.has('index.html'));
  assert.ok(listed.has('manifest.webmanifest'));
  assert.ok(listed.has('assets/favicon.svg'));
  assert.ok(listed.has('assets/icon-192.png'));
  assert.ok(listed.has('assets/icon-512.png'));
  const fontRefs = [...new Set([...css.matchAll(/url\('\.\.\/assets\/fonts\/([^']+)'\)/g)].map((m) => m[1]))];
  assert.ok(fontRefs.length >= 10, 'CSS references self-hosted fonts');
  for (const font of fontRefs) {
    assert.ok(listed.has(`assets/fonts/${font}`), `font assets/fonts/${font} is precached`);
  }
  assert.equal(listed.size, PWA_ASSETS.length, 'no duplicate precache entries');
});

test('PWA cache name is versioned together with package.json', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(PWA_CACHE_NAME, `neon-chomp-v${pkg.version}`, 'bump both package.json and PWA_CACHE_NAME');
});

test('module service worker shares PWA_CACHE_NAME / PWA_ASSETS and handles offline fetches', () => {
  assert.match(sw, /import\s*\{\s*PWA_CACHE_NAME,\s*PWA_ASSETS\s*\}\s*from\s*'\.\/src\/pwa\.js'/);
  assert.match(sw, /addEventListener\('install'/);
  assert.match(sw, /addEventListener\('activate'/);
  assert.match(sw, /addEventListener\('fetch'/);
  assert.match(sw, /self\.skipWaiting\(\)/);
  assert.match(sw, /self\.clients\.claim\(\)/);
  assert.match(sw, /cache\.addAll\(PWA_ASSETS\)/);
  assert.match(sw, /caches\.match\(/);
  assert.match(sw, /request\.mode === 'navigate'/);
  assert.ok(!/https?:\/\//.test(sw.replace(/\/\/.*$/gm, '')), 'service worker has no external URLs');
  assert.match(read('src/pwa.js'), /register\(url,\s*\{\s*scope:\s*'\.\/',\s*type:\s*'module'\s*\}\)/);
});

test('manifest + touch links are injected only over http(s), never in static HTML', () => {
  // The file:// offline bundle must not request manifest.webmanifest (CORS noise).
  assert.ok(!/<link[^>]+rel="manifest"/.test(html), 'index.html does not hard-code a manifest link');
  assert.ok(!/<link[^>]+rel="apple-touch-icon"/.test(html), 'index.html does not hard-code an apple-touch-icon link');
  const mainIdx = main.indexOf('installPwaHead({ doc: document, loc: window.location })');
  const regIdx = main.indexOf('registerServiceWorker({ loc: window.location');
  assert.ok(mainIdx > 0 && regIdx > mainIdx, 'installPwaHead runs before service-worker registration');
  assert.match(main, /from '\.\/pwa\.js'/);
  // Pure behaviour with a tiny DOM stub.
  const fakeDoc = () => ({
    head: {
      children: [],
      appendChild(el) {
        this.children.push(el);
      },
    },
    querySelector() {
      return null;
    },
    createElement(tag) {
      return { tag };
    },
  });
  const httpLoc = { protocol: 'http:', pathname: '/index.html' };
  const fileLoc = { protocol: 'file:', pathname: '/C:/x/neon-chomp-offline.html' };
  const offlineLoc = { protocol: 'http:', pathname: '/neon-chomp-offline.html' };
  assert.equal(canUsePwa(fileLoc), false);
  assert.equal(canUsePwa(offlineLoc), false);
  assert.equal(canUsePwa(httpLoc), true);
  const doc1 = fakeDoc();
  assert.equal(installPwaHead({ doc: doc1, loc: httpLoc }), true);
  assert.deepEqual(doc1.head.children.map((n) => [n.tag, n.rel]), [
    ['link', 'manifest'],
    ['link', 'apple-touch-icon'],
  ]);
  assert.equal(doc1.head.children[0].href, './manifest.webmanifest');
  const doc2 = fakeDoc();
  assert.equal(installPwaHead({ doc: doc2, loc: fileLoc }), false);
  assert.equal(doc2.head.children.length, 0);
  assert.equal(installPwaHead({ doc: null, loc: httpLoc }), false);
  assert.equal(canRegisterServiceWorker(offlineLoc, { serviceWorker: {} }), false);
  assert.equal(canRegisterServiceWorker({ protocol: 'https:', pathname: '/app/' }, { serviceWorker: {} }), true);
});

test('CI workflow: tests + offline build check on Node 20/22 + e2e', () => {
  const ciPath = path.join(ROOT, '.github', 'workflows', 'ci.yml');
  assert.ok(existsSync(ciPath), '.github/workflows/ci.yml exists');
  const ci = read('.github/workflows/ci.yml');
  assert.match(ci, /actions\/checkout@v4/);
  assert.match(ci, /actions\/setup-node@v4/);
  assert.match(ci, /node-version:\s*\[20,\s*22\]/);
  assert.match(ci, /npm test/);
  assert.match(ci, /npm run offline/);
  assert.match(ci, /git diff --exit-code -- neon-chomp-offline\.html/);
  assert.match(ci, /npm run e2e/);
  assert.match(ci, /actions\/upload-artifact@v4/);
});

test('browser e2e harness is zero-dependency and wired into package.json', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.dependencies, undefined, 'zero runtime dependencies');
  assert.equal(pkg.devDependencies, undefined, 'zero dev dependencies');
  assert.equal(pkg.scripts.e2e, 'node tools/e2e.mjs');
  assert.equal(pkg.scripts.test, 'node --test');
  assert.equal(pkg.scripts.offline, 'node tools/build-offline.mjs');
  const e2ePath = path.join(ROOT, 'tools', 'e2e.mjs');
  assert.ok(existsSync(e2ePath), 'tools/e2e.mjs exists');
  const e2e = read('tools/e2e.mjs');
  assert.ok(statSync(e2ePath).size > 3000, 'e2e harness is a real suite');
  // Only Node built-ins are imported.
  const imports = [...e2e.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]);
  assert.ok(imports.length > 0);
  for (const spec of imports) {
    assert.ok(spec.startsWith('node:') || spec.startsWith('./') || spec.startsWith('../'), `builtin/local import: ${spec}`);
  }
  assert.match(e2e, /createStaticServer/);
  assert.match(e2e, /neon-chomp-offline\.html/);
  assert.match(e2e, /__NEON_CHOMP__/);
});
