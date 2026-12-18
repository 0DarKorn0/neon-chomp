import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildOfflineHtml, OFFLINE_FILENAME } from '../tools/build-offline.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('offline build is one self-contained HTML file with no external references', () => {
  const { html, modules } = buildOfflineHtml(ROOT);
  assert.equal(modules, 39);
  assert.match(html, /^<!doctype html>/i);
  assert.ok(html.includes('data:font/woff2;base64,'), 'fonts inlined as data URIs');
  assert.ok(html.includes('data:image/svg+xml;base64,'), 'favicon inlined');
  assert.ok(!/<script[^>]*\bsrc=/i.test(html), 'no external <script src>');
  assert.ok(!/<link[^>]*rel="stylesheet"/i.test(html), 'no external stylesheet');
  assert.ok(!/\.\.\/assets\//.test(html), 'no relative asset URLs');
  const markup = html.replace(/<script>[\s\S]*<\/script>/, '').replace(/<style>[\s\S]*<\/style>/, '');
  assert.ok(!/["'(]src\//.test(markup), 'markup does not reference src/ files');
  assert.ok(!/https?:\/\//.test(markup.replace(/xmlns="[^"]*"/g, '')), 'markup needs no network URLs');

  // The bundled script must parse as a classic (non-module) script.
  const script = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(script, 'inline script present');
  assert.ok(!/^\s*(import|export)\s/m.test(script[1]), 'no ES module syntax left in bundle');
  assert.doesNotThrow(() => new Function(script[1]));
});

test('offline HTML file in the project root is up to date', () => {
  const file = path.join(ROOT, OFFLINE_FILENAME);
  assert.ok(existsSync(file), `${OFFLINE_FILENAME} exists (run: npm run offline)`);
  const onDisk = readFileSync(file, 'utf8');
  const { html } = buildOfflineHtml(ROOT);
  assert.equal(onDisk, html, 'run `npm run offline` to rebuild the offline file');
});
