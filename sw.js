// NEON CHOMP service worker (module worker).
// Cache name and precache list come from src/pwa.js so manifest.webmanifest,
// sw.js and the registration in main.js can never drift apart.
import { PWA_CACHE_NAME, PWA_ASSETS } from './src/pwa.js';
import { PWA_ASSET_VERSIONS } from './src/pwa.js';

const OFFLINE_FALLBACK = './index.html';
const FILES_CACHE_NAME = `${PWA_CACHE_NAME}-files`;

// Absolute versioned URL (`path?v=<content-hash>`) for a precached asset.
function absoluteVersioned(asset) {
  const tag = PWA_ASSET_VERSIONS[asset];
  if (!tag || asset === './') return null;
  return new URL(`${asset}?v=${tag}`, self.location.href).href;
}

function versionedAssetMap() {
  const map = new Map();
  for (const asset of PWA_ASSETS) {
    const absolute = absoluteVersioned(asset);
    if (absolute) map.set(asset, absolute);
  }
  return map;
}

function currentVersionedUrls() {
  const urls = [];
  for (const asset of PWA_ASSETS) {
    const absolute = absoluteVersioned(asset);
    if (absolute) urls.push(absolute);
  }
  return urls;
}

// Map a same-origin request URL back to its `./asset` key from PWA_ASSETS.
function assetKeyForUrl(url, scopeUrl) {
  if (url.origin !== scopeUrl.origin) return null;
  if (!url.pathname.startsWith(scopeUrl.pathname)) return null;
  const rel = url.pathname.slice(scopeUrl.pathname.length);
  return rel ? `./${rel}` : './';
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(PWA_CACHE_NAME)
      .then((cache) => cache.addAll(PWA_ASSETS))
      .then(() => caches.open(FILES_CACHE_NAME))
      .then((cache) => cache.addAll(currentVersionedUrls()))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .open(FILES_CACHE_NAME)
      .then((files) => {
        const keep = new Set(currentVersionedUrls());
        // Carry unchanged files (same content-hash tag) over from older caches
        // before pruning stale versioned entries and deleting old caches.
        return caches
          .keys()
          .then((keys) => {
            const stale = keys.filter((key) => key !== PWA_CACHE_NAME && key !== FILES_CACHE_NAME);
            return Promise.all(
              stale.map((key) =>
                caches.open(key).then((old) =>
                  old.keys().then((requests) =>
                    Promise.all(
                      requests.map((request) => {
                        if (!keep.has(request.url)) return null;
                        return files.match(request.url).then((hit) => {
                          if (hit) return null;
                          return old.match(request).then((response) => (response ? files.put(request.url, response) : null));
                        });
                      }),
                    ),
                  ),
                ),
              ),
            );
          })
          .then(() => files.keys())
          .then((requests) =>
            Promise.all(requests.map((request) => (keep.has(request.url) ? null : files.delete(request)))),
          )
          .then(() => caches.keys())
          .then((keys) =>
            Promise.all(
              keys
                .filter((key) => key !== PWA_CACHE_NAME && key !== FILES_CACHE_NAME)
                .map((key) => caches.delete(key)),
            ),
          );
      })
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;

  // Navigations: network-first so a freshly deployed build shows up online,
  // cached shell as the offline fallback.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(PWA_CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() =>
          caches
            .match(request)
            .then((cached) => cached || caches.match(OFFLINE_FALLBACK))
            .then((cached) => cached || caches.match('./')),
        ),
    );
    return;
  }

  // Versioned precached assets: content-hash URLs are immutable, so a hit in
  // the versioned files cache is served straight from cache.
  const asset = assetKeyForUrl(url, new URL(self.registration.scope));
  const versioned = asset && versionedAssetMap().get(asset);
  if (versioned) {
    event.respondWith(
      caches.open(FILES_CACHE_NAME).then((files) =>
        files.match(versioned).then((cached) => {
          if (cached) return cached;
          return caches.match(request).then((legacy) => {
            if (legacy) return legacy;
            return fetch(request).then((response) => {
              if (response && response.ok) {
                const copy = response.clone();
                files.put(versioned, copy).catch(() => {});
              }
              return response;
            });
          });
        }),
      ),
    );
    return;
  }

  // Everything else: cache-first with a quiet background refresh.
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(PWA_CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
