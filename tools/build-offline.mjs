// NEON CHOMP — builds a single self-contained HTML file (`neon-chomp-offline.html`)
// that runs straight from file:// (double-click, USB stick, e-mail or messenger
// attachment on a phone) with no web server, no Node.js and no other files.
//
// Zero dependencies: bundles the ES modules into one classic IIFE, inlines the
// CSS, fonts and favicon as data: URIs. Usage:
//   node tools/build-offline.mjs   (or: npm run offline)
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const OFFLINE_FILENAME = 'neon-chomp-offline.html';

const MIME = Object.freeze({
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
});

function dataUri(root, relative) {
  const ext = path.extname(relative).toLowerCase();
  const mime = MIME[ext];
  if (!mime) throw new Error(`Brak typu MIME dla ${relative}`);
  const bytes = readFileSync(path.join(root, relative));
  return `data:${mime};base64,${bytes.toString('base64')}`;
}

/**
 * Bundle the ES module graph (named imports/exports only, no cycles) into one
 * classic script. Every module becomes a factory registered in `__mods` and
 * `src/main.js` is required at the end.
 */
function bundleModules(root) {
  const modules = new Map();
  const order = [];

  function load(id) {
    if (modules.has(id)) return;
    const source = readFileSync(path.join(root, id), 'utf8').replace(/^\uFEFF/, '');
    const dir = path.posix.dirname(id);
    const imports = [];

    // Strip `import { a, b } from './x.js';` and remember what to require.
    let body = source.replace(
      /^import\s*\{([\s\S]*?)\}\s*from\s*['"]([^'"]+)['"];?[ \t]*$/gm,
      (_match, names, spec) => {
        if (!spec.startsWith('.')) throw new Error(`${id}: nieobsługiwany import "${spec}"`);
        const target = path.posix.normalize(path.posix.join(dir, spec));
        const cleaned = names
          .split(',')
          .map((name) => name.trim())
          .filter(Boolean);
        for (const name of cleaned) {
          if (!/^[A-Za-z_$][\w$]*$/.test(name)) {
            throw new Error(`${id}: nieobsługiwany specyfikator importu "${name}" (obsługiwane są tylko nazwane importy)`);
          }
        }
        imports.push({ target, names: cleaned });
        return '';
      },
    );

    // Strip the `export` keyword from declarations and collect their names.
    const exported = [];
    body = body.replace(
      /^export\s+(async\s+function|const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm,
      (_match, kind, name) => {
        exported.push(name);
        return `${kind} ${name}`;
      },
    );
    if (/^\s*(import|export)\b/m.test(body)) {
      throw new Error(`${id}: nieobsługiwana składnia import/export`);
    }
    if (/<\/script/i.test(body)) {
      throw new Error(`${id}: źródło zawiera sekwencję "</script"`);
    }

    for (const dep of imports) load(dep.target);

    const lines = [`__mods[${JSON.stringify(id)}] = function (__m, __e, __require) {`];
    for (const dep of imports) {
      lines.push(`  const { ${dep.names.join(', ')} } = __require(${JSON.stringify(dep.target)});`);
    }
    lines.push(body.trim());
    for (const name of exported) lines.push(`  __e.${name} = ${name};`);
    lines.push('};');

    modules.set(id, lines.join('\n'));
    order.push(id);
  }

  load('src/main.js');

  const script = [
    '(function () {',
    "  'use strict';",
    '  var __mods = Object.create(null);',
    '  var __cache = Object.create(null);',
    '  function __require(id) {',
    '    var cached = __cache[id];',
    '    if (cached) return cached.exports;',
    '    var record = (__cache[id] = { exports: {} });',
    '    var factory = __mods[id];',
    "    if (!factory) throw new Error('Brak modułu: ' + id);",
    '    factory(record, record.exports, __require);',
    '    return record.exports;',
    '  }',
    order.map((id) => modules.get(id)).join('\n\n'),
    "  __require('src/main.js');",
    '})();',
  ].join('\n');

  // Fail fast on syntax errors in the generated bundle.
  // eslint-disable-next-line no-new-func
  new Function(script);
  return { script, count: order.length };
}

function inlineCss(root, css) {
  const inlined = css.replace(/url\(\s*(['"]?)(\.\.\/assets\/[^)'"]+)\1\s*\)/g, (_match, _quote, relative) => {
    const assetPath = path.posix.normalize(path.posix.join('src', relative));
    if (!assetPath.startsWith('assets/')) throw new Error(`Nieoczekiwana ścieżka zasobu w CSS: ${relative}`);
    return `url("${dataUri(root, assetPath)}")`;
  });
  if (inlined.includes('../assets/')) throw new Error('W CSS została nieosadzona ścieżka do assets/');
  if (/<\/style/i.test(inlined)) throw new Error('CSS zawiera sekwencję "</style"');
  return inlined;
}

/** Build the standalone HTML document from the project sources in `root`. */
export function buildOfflineHtml(root = ROOT) {
  const htmlIn = readFileSync(path.join(root, 'index.html'), 'utf8');
  const css = readFileSync(path.join(root, 'src', 'styles.css'), 'utf8');
  const { script, count } = bundleModules(root);

  let html = htmlIn;
  const replaceOnce = (pattern, replacement, label) => {
    if (!pattern.test(html)) throw new Error(`Nie znaleziono w index.html: ${label}`);
    html = html.replace(pattern, () => replacement);
  };

  replaceOnce(
    /<link\s+rel="icon"\s+type="image\/svg\+xml"\s+href="assets\/favicon\.svg"\s*\/?>/,
    `<link rel="icon" type="image/svg+xml" href="${dataUri(root, 'assets/favicon.svg')}" />`,
    'favicon',
  );
  replaceOnce(
    /<link\s+rel="stylesheet"\s+href="src\/styles\.css"\s*\/?>/,
    `<style>\n${inlineCss(root, css)}\n</style>`,
    'stylesheet',
  );
  replaceOnce(
    /<script\s+type="module"\s+src="src\/main\.js"><\/script>/,
    `<script>\n${script}\n</script>`,
    'main script',
  );

  // Comment right after the doctype (a comment before it could trigger quirks mode).
  html = html.replace(
    /^(<!doctype html>)/i,
    '$1\n<!-- NEON CHOMP — samodzielna wersja offline. Wygenerowano przez tools/build-offline.mjs; nie edytuj ręcznie. -->',
  );

  // The result must not depend on any sibling file.
  if (/<script[^>]*\bsrc=/i.test(html)) throw new Error('Wynik nadal zawiera zewnętrzny <script src>');
  if (/<link[^>]*rel="stylesheet"/i.test(html)) throw new Error('Wynik nadal zawiera zewnętrzny arkusz stylów');
  if (html.includes('../assets/')) throw new Error('Wynik nadal odwołuje się do ../assets/');

  return { html, modules: count, bytes: Buffer.byteLength(html, 'utf8') };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const { html, modules, bytes } = buildOfflineHtml(ROOT);
  const target = path.join(ROOT, OFFLINE_FILENAME);
  writeFileSync(target, html, 'utf8');
  console.log(
    `Zapisano ${OFFLINE_FILENAME} (${(bytes / 1024).toFixed(0)} KB, ${modules} modułów) — otwórz dwuklikiem, działa bez serwera i internetu.`,
  );
}
