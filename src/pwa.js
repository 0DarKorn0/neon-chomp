// Progressive Web App helpers: manifest constants + a guarded service-worker
// registration that never throws on file:// or unsupported browsers.

export const PWA_CACHE_NAME = 'neon-chomp-v1.1.0';

export const PWA_ASSETS = Object.freeze([
  './',
  './index.html',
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
  './manifest.webmanifest',
  './assets/favicon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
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

/** Can the service worker be registered in this environment? */
export function canRegisterServiceWorker(loc = typeof location !== 'undefined' ? location : null, nav = typeof navigator !== 'undefined' ? navigator : null) {
  if (!loc || !nav) return false;
  if (loc.protocol !== 'http:' && loc.protocol !== 'https:') return false;
  if (!('serviceWorker' in nav)) return false;
  // The single-file offline build must stay self-contained: no registration.
  if (typeof loc.pathname === 'string' && /neon-chomp-offline\.html$/i.test(loc.pathname)) return false;
  return true;
}

/** Register sw.js when allowed; resolves to the registration or null. */
export async function registerServiceWorker({ loc, nav, url = './sw.js', onError } = {}) {
  const locationObj = loc || (typeof location !== 'undefined' ? location : null);
  const navObj = nav || (typeof navigator !== 'undefined' ? navigator : null);
  if (!canRegisterServiceWorker(locationObj, navObj)) return null;
  try {
    const reg = await navObj.serviceWorker.register(url, { scope: './' });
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
