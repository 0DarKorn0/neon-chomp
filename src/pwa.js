// Progressive Web App helpers: manifest constants + a guarded service-worker
// registration that never throws on file:// or unsupported browsers.

export const PWA_CACHE_NAME = 'neon-chomp-v1.7.1';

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
  './src/augments/v12.js',
  './src/augments/v13.js',
  './src/modes.js',
  './src/meta.js',
  './src/pacts.js',
  './src/contracts.js',
  './src/events.js',
  './src/cosmetics.js',
  './src/shop.js',
  './src/hazards.js',
  './src/replay.js',
  './src/i18n.js',
  './src/i18n-content.js',
  './src/gamepad.js',
  './src/sharecard.js',
  './src/pwa.js',
  './src/abilities.js',
  './src/ui/format.js',
  './src/ui/tutorial.js',
  './src/ui/event-view.js',
  './src/ui/cosmetics-view.js',
  './src/ui/stats-view.js',
  './src/ui/retention-view.js',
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

export const PWA_ASSET_VERSIONS = Object.freeze({
  './': '078baf5b1d',
  './index.html': '078baf5b1d',
  './manifest.webmanifest': 'b3156bf23f',
  './src/main.js': '621e01c52f',
  './src/styles.css': '86be883e62',
  './src/engine.js': 'c2ab9c811e',
  './src/renderer.js': '774bbb3c6a',
  './src/audio.js': '2a49198b76',
  './src/fx.js': 'aa9e4dfb44',
  './src/constants.js': '5749a2464c',
  './src/maze.js': '976bb528b1',
  './src/maze-geometry.js': '1ade74366e',
  './src/biomes.js': '211339e8d3',
  './src/mutators.js': 'a42ea54e39',
  './src/upgrades.js': 'b1881cbe9c',
  './src/augments/legacy.js': 'b497b9c5a3',
  './src/augments/dots.js': '54f59a755c',
  './src/augments/frenzy.js': 'b9eb282afd',
  './src/augments/ghosts.js': '7081ed3810',
  './src/augments/crystals.js': '4731704ed1',
  './src/augments/defense.js': 'b9b9cf6fec',
  './src/augments/utility.js': '4877b7c672',
  './src/augments/v12.js': 'd75232df25',
  './src/augments/v13.js': '24803af0e7',
  './src/modes.js': '3a8a60ba73',
  './src/meta.js': 'b2002b2193',
  './src/pacts.js': '204351b735',
  './src/contracts.js': '680dede148',
  './src/events.js': '9e3431211f',
  './src/cosmetics.js': '8c2874190c',
  './src/shop.js': 'a15af970cc',
  './src/hazards.js': '9555ded068',
  './src/replay.js': '415c935a54',
  './src/i18n.js': '739797f7f8',
  './src/i18n-content.js': 'b7e0807f8c',
  './src/gamepad.js': '5f0b1c4d0a',
  './src/sharecard.js': 'b29cf496d1',
  './src/pwa.js': 'b0f6bede41',
  './src/abilities.js': '1fbd989e2f',
  './src/ui/format.js': '79b4d840c5',
  './src/ui/tutorial.js': '75632785ec',
  './src/ui/event-view.js': '8b86b79234',
  './src/ui/cosmetics-view.js': '5e5b20e5e9',
  './src/ui/stats-view.js': '57a93dce63',
  './src/ui/retention-view.js': 'ba97c715f5',
  './assets/favicon.svg': '7429ed55fa',
  './assets/icon-192.png': 'ad11e6125e',
  './assets/icon-512.png': '72afb2b8a0',
  './assets/fonts/orbitron-latin.woff2': 'c25a9f9da5',
  './assets/fonts/rajdhani-500-latin.woff2': '23afdb9b5b',
  './assets/fonts/rajdhani-500-latin-ext.woff2': '16fd373954',
  './assets/fonts/rajdhani-600-latin.woff2': '433a7007e4',
  './assets/fonts/rajdhani-600-latin-ext.woff2': 'f57c2b379b',
  './assets/fonts/rajdhani-700-latin.woff2': '5b7e4a6f97',
  './assets/fonts/rajdhani-700-latin-ext.woff2': 'c6b9df5874',
  './assets/fonts/bungee-latin-ext.woff2': 'dff060f6e0',
  './assets/fonts/bungee-latin.woff2': '126eec706b',
  './assets/fonts/saira-condensed-500-latin-ext.woff2': 'da5cf8e6bb',
  './assets/fonts/saira-condensed-500-latin.woff2': '22c6c5bf5a',
  './assets/fonts/saira-condensed-600-latin-ext.woff2': '0bf20d8abc',
  './assets/fonts/saira-condensed-600-latin.woff2': 'd20f5b8d2d',
  './assets/fonts/saira-condensed-700-latin-ext.woff2': 'f15c9a22d2',
  './assets/fonts/saira-condensed-700-latin.woff2': 'eb1cf59a1f',
  './assets/fonts/saira-condensed-800-latin-ext.woff2': '645272c3bc',
  './assets/fonts/saira-condensed-800-latin.woff2': '5afa98eefc',
  './assets/fonts/space-mono-400-latin-ext.woff2': '44ad50c760',
  './assets/fonts/space-mono-400-latin.woff2': 'fb4a81a2d0',
  './assets/fonts/space-mono-700-latin-ext.woff2': '52edd9a895',
  './assets/fonts/space-mono-700-latin.woff2': '2d46bd159b',
});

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
