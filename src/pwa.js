// Progressive Web App helpers: manifest constants + a guarded service-worker
// registration that never throws on file:// or unsupported browsers.

export const PWA_CACHE_NAME = 'neon-chomp-v1.1.1';

export const PWA_ASSETS = Object.freeze([
  './',
  './index.html',
  './manifest.webmanifest',
  './src/main.js',
  './src/styles.css',
  './src/engine.js',
  './src/renderer.js',
  './src/audio.js',
  './src/fx.js',
  './src/constants.js',
  './src/maze.js',
  './src/maze-geometry.js',
  './src/biomes.js',
  './src/mutators.js',
  './src/upgrades.js',
  './src/augments/legacy.js',
  './src/augments/dots.js',
  './src/augments/frenzy.js',
  './src/augments/ghosts.js',
  './src/augments/crystals.js',
  './src/augments/defense.js',
  './src/augments/utility.js',
  './src/modes.js',
  './src/meta.js',
  './src/pacts.js',
  './src/contracts.js',
  './src/shop.js',
  './src/hazards.js',
  './src/replay.js',
  './src/i18n.js',
  './src/gamepad.js',
  './src/sharecard.js',
  './src/pwa.js',
  './src/abilities.js',
  './assets/favicon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/fonts/orbitron-latin.woff2',
  './assets/fonts/rajdhani-500-latin.woff2',
  './assets/fonts/rajdhani-500-latin-ext.woff2',
  './assets/fonts/rajdhani-600-latin.woff2',
  './assets/fonts/rajdhani-600-latin-ext.woff2',
  './assets/fonts/rajdhani-700-latin.woff2',
  './assets/fonts/rajdhani-700-latin-ext.woff2',
  './assets/fonts/bungee-latin-ext.woff2',
  './assets/fonts/bungee-latin.woff2',
  './assets/fonts/saira-condensed-500-latin-ext.woff2',
  './assets/fonts/saira-condensed-500-latin.woff2',
  './assets/fonts/saira-condensed-600-latin-ext.woff2',
  './assets/fonts/saira-condensed-600-latin.woff2',
  './assets/fonts/saira-condensed-700-latin-ext.woff2',
  './assets/fonts/saira-condensed-700-latin.woff2',
  './assets/fonts/saira-condensed-800-latin-ext.woff2',
  './assets/fonts/saira-condensed-800-latin.woff2',
  './assets/fonts/space-mono-400-latin-ext.woff2',
  './assets/fonts/space-mono-400-latin.woff2',
  './assets/fonts/space-mono-700-latin-ext.woff2',
  './assets/fonts/space-mono-700-latin.woff2',
]);

export const MANIFEST = Object.freeze({
  name: 'NEON CHOMP',
  short_name: 'NEON CHOMP',
  description: 'Neonowy roguelite inspirowany Pac-Manem: Puls Szału, augmenty, kryształy i bossy.',
  start_url: './index.html',
  scope: './',
  display: 'standalone',
  orientation: 'any',
  background_color: '#0b0a1f',
  theme_color: '#05030f',
  lang: 'pl',
  icons: [
    { src: './assets/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: './assets/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
    { src: './assets/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
  ],
});

/** Is this document allowed to use PWA extras (manifest + service worker)? */
export function canUsePwa(loc = typeof location !== 'undefined' ? location : null) {
  if (!loc) return false;
  if (loc.protocol !== 'http:' && loc.protocol !== 'https:') return false;
  // The single-file offline build must stay self-contained: no PWA extras.
  if (typeof loc.pathname === 'string' && /neon-chomp-offline\.html$/i.test(loc.pathname)) return false;
  return true;
}

/**
 * Inject the manifest + apple-touch-icon links only when the page is served
 * over http(s). Keeps file:// launches (and the offline bundle) free of
 * network requests / CORS errors.
 */
export function installPwaHead({ doc = typeof document !== 'undefined' ? document : null, loc = typeof location !== 'undefined' ? location : null } = {}) {
  try {
    if (!doc || !doc.head || !canUsePwa(loc)) return false;
    if (!doc.querySelector('link[rel="manifest"]')) {
      const manifest = doc.createElement('link');
      manifest.rel = 'manifest';
      manifest.href = './manifest.webmanifest';
      doc.head.appendChild(manifest);
    }
    if (!doc.querySelector('link[rel="apple-touch-icon"]')) {
      const touch = doc.createElement('link');
      touch.rel = 'apple-touch-icon';
      touch.href = './assets/icon-192.png';
      doc.head.appendChild(touch);
    }
    return true;
  } catch {
    return false;
  }
}

/** Can the service worker be registered in this environment? */
export function canRegisterServiceWorker(loc = typeof location !== 'undefined' ? location : null, nav = typeof navigator !== 'undefined' ? navigator : null) {
  if (!loc || !nav) return false;
  if (!canUsePwa(loc)) return false;
  if (!('serviceWorker' in nav)) return false;
  return true;
}

/** Register sw.js when allowed; resolves to the registration or null. */
export async function registerServiceWorker({ loc, nav, url = './sw.js', onError } = {}) {
  const locationObj = loc || (typeof location !== 'undefined' ? location : null);
  const navObj = nav || (typeof navigator !== 'undefined' ? navigator : null);
  if (!canRegisterServiceWorker(locationObj, navObj)) return null;
  try {
    // Module worker: sw.js imports the cache name + asset list from pwa.js so
    // the manifest, worker and registration share one source of truth.
    const reg = await navObj.serviceWorker.register(url, { scope: './', type: 'module' });
    return reg || null;
  } catch (err) {
    if (typeof onError === 'function') {
      try {
        onError(err);
      } catch {
        // ignore
      }
    }
    return null;
  }
}

/** Is the app running as an installed standalone PWA? */
export function isStandalone(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return false;
  try {
    if (typeof win.matchMedia === 'function' && win.matchMedia('(display-mode: standalone)').matches) return true;
    return !!win.navigator && win.navigator.standalone === true;
  } catch {
    return false;
  }
}
