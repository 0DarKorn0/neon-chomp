// Content-hash version stamps for the service-worker precache list.
// Every PWA_ASSETS entry gets a short sha256 tag in PWA_ASSET_VERSIONS
// (src/pwa.js); sw.js requests `path?v=<tag>` into the versioned files cache
// so unchanged files survive a cache-name bump while changed files refresh.
//
// Run `node tools/pwa-versions.mjs` (or `npm run pwa-versions`) after editing
// any precached file. tests/pwa.test.mjs fails when a tag is stale.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PWA_ASSETS } from '../src/pwa.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Short content hash (sha256, first 10 hex chars) of one precached asset. */
export function hashAsset(asset, root = ROOT) {
  const rel = String(asset).replace(/^\.\//, '');
  const target = rel === '' ? 'index.html' : rel;
  let bytes = readFileSync(path.join(root, target));
  // src/pwa.js carries the version map itself, so hash it without that block.
  if (target === 'src/pwa.js') {
    const stripped = bytes
      .toString('utf8')
      .replace(/\n?export const PWA_ASSET_VERSIONS = Object\.freeze\(\{[\s\S]*?\}\);\n?/, '\n');
    bytes = Buffer.from(stripped, 'utf8');
  }
  return createHash('sha256').update(bytes).digest('hex').slice(0, 10);
}

/** Build the full `{ './asset': 'tag' }` map from the files currently on disk. */
export function computeAssetVersions(root = ROOT) {
  const out = {};
  for (const asset of PWA_ASSETS) out[asset] = hashAsset(asset, root);
  return out;
}

/** Format the PWA_ASSET_VERSIONS declaration block. */
export function formatAssetVersions(versions) {
  const lines = Object.entries(versions)
    .map(([asset, tag]) => `  '${asset}': '${tag}',`)
    .join('\n');
  return `export const PWA_ASSET_VERSIONS = Object.freeze({\n${lines}\n});`;
}

/** Rewrite PWA_ASSET_VERSIONS in src/pwa.js from the current file contents. */
export function stampPwaVersions(root = ROOT) {
  const file = path.join(root, 'src', 'pwa.js');
  const src = readFileSync(file, 'utf8');
  const block = formatAssetVersions(computeAssetVersions(root));
  const existing = /export const PWA_ASSET_VERSIONS = Object\.freeze\(\{[\s\S]*?\}\);/;
  let next;
  if (existing.test(src)) {
    next = src.replace(existing, block);
  } else {
    const marker = /(export const PWA_ASSETS = Object\.freeze\(\[[\s\S]*?\]\);\n)/;
    if (!marker.test(src)) throw new Error('PWA_ASSETS declaration not found in src/pwa.js');
    next = src.replace(marker, `$1\n${block}\n`);
  }
  if (next !== src) writeFileSync(file, next, 'utf8');
  return { changed: next !== src, versions: computeAssetVersions(root) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { changed, versions } = stampPwaVersions();
  console.log(`PWA_ASSET_VERSIONS ${changed ? 'updated' : 'already current'} (${Object.keys(versions).length} assets)`);
}
