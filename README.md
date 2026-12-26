# NEON CHOMP

**A neon Pac-Man roguelite in plain JavaScript — no dependencies, no build step.**

Eat dots, outsmart ghosts, chain Neon Frenzy combos and build a run-defining deck of augments. The game has no final wave: distance and score are what count.

![version](https://img.shields.io/badge/version-1.7.3-ffe14a) ![tests](https://img.shields.io/badge/tests-278%2F278-3ff2ff) ![license](https://img.shields.io/badge/license-MIT-ff4f6d)

## Play now

- **Single-file offline version (recommended):** [neon-chomp-offline.html](https://github.com/0DarKorn0/neon-chomp/blob/main/neon-chomp-offline.html) — download it and open it in any modern browser. It works from `file://`, with no server and no internet connection.
- **Raw download:** [neon-chomp-offline.html (raw)](https://raw.githubusercontent.com/0DarKorn0/neon-chomp/main/neon-chomp-offline.html)
- **Repository:** https://github.com/0DarKorn0/neon-chomp
- **Latest release:** https://github.com/0DarKorn0/neon-chomp/releases/latest

The `index.html` entry point requires a local HTTP server (browsers block ES modules on `file://`):

```bash
npm start          # http://localhost:4173
npm run lan        # same Wi-Fi: phone / another computer (prints LAN URLs)
```

On Windows you can also double-click `start.cmd` (local) or `start-lan.cmd` (LAN). No `npm install` is needed.

## Features

- **6 game modes:** Roguelite, Classic Arcade, Daily Run, Boss Rush, Precision and Zen.
- **191 cards:** 140 augments, 29 evolutions, 8 Overdrives and 14 active powers.
- **Powers:** 2 slots, 14 draftable abilities and 10 dual-power combos.
- **Dash (Phase Dash style):** 2 charges, a short 0.24 s burst at ×2.5 speed, 0.38 s invulnerability, dot-based recharge (11 dots per charge) and a ram that stuns ghosts for 1.5 s for +150 pts.
- **Synergies:** 78 (66 pairs + 12 trios).
- **Worlds & ghosts:** 6 biomes, 18 ghosts (including 4 bosses and 2 mini-bosses) and board hazards.
- **Roguelite systems:** procedural seeded mazes, 16 mutators, 7 inter-wave events, 9 wave contracts, a 6-item shop, pacts (curse for a legendary augment), run save/resume, replays and a PNG score card.
- **Progression:** Ascension 0–10 with a victory screen after wave 12 (then endless), 24 achievements + 3 rotating missions, Sparks and 18 cosmetics, 6 starter capsules with mastery, per-mode stats and a Codex.
- **PL / EN:** full English and Polish interface and content. English is the default; switch to Polish in Settings.
- **PWA-ready:** installable with per-file cache versioning when served over `http(s)`.

Everything runs on **Canvas 2D + Web Audio + ES modules** with zero runtime dependencies. Visual style: a riso-arcade poster on a CRT cabinet, using the Bungee, Saira Condensed and Space Mono fonts (bundled with OFL licenses).

## Controls

| Action | Keys |
| --- | --- |
| Move | Arrow keys / WASD / D-pad / swipe / gamepad |
| Dash | `Q` / `Shift` |
| Second power | `E` / `2` |
| Frenzy | `Space` |
| Pause | `P` / `Esc` |
| Help | `H` / `?` |
| Mute | `M` |
| Fullscreen | `F` |
| Pick a card | `1`–`4` |

## Development

Requires Node.js 18+ (tested on Node 24).

```bash
npm test              # 278 unit/contract tests (18 files)
npm run e2e           # 15 browser e2e checks in Chromium
npm run visual        # 6 viewports (1024–2560 px)
npm run offline       # rebuild neon-chomp-offline.html (41 modules)
npm run pwa-versions  # refresh per-file cache hashes in src/pwa.js
```

After changing anything in `src/`, `index.html` or `assets/`, run `npm run pwa-versions`, then `npm run offline`, then the tests. `npm test` verifies that the offline file matches the sources.

### Project layout

```
index.html              app shell, overlays, inline SVG icons
neon-chomp-offline.html generated single-file build
src/
  engine.js             deterministic game engine (no DOM)
  renderer.js           canvas renderer (cached layers, no shadowBlur in loop)
  main.js               HUD, overlays, input, save/resume, PWA, main loop
  abilities.js          Dash / Blink / Recall / ... power definitions
  upgrades.js           augments, evolutions, overdrives, synergies
  augments/*.js         thematic augment cards
  maze.js, biomes.js, mutators.js, hazards.js, events.js, contracts.js,
  shop.js, pacts.js, modes.js, meta.js, replay.js, i18n.js, i18n-content.js,
  audio.js, fx.js, gamepad.js, sharecard.js, pwa.js, ui/*.js, styles.css
assets/                 favicon, PWA icons, OFL fonts
tests/                  node:test suites (including tests/dash.test.mjs)
tools/                  offline builder, PWA hashes, e2e and visual checks
```

### Notes

- **Deterministic engine:** `src/engine.js` never touches the DOM, `Date.now()` or `Math.random()` directly; randomness comes from seeded RNG and time from `dt`.
- **Saves:** `localStorage` key `neon-chomp-save-v1`; active runs are validated and migrated on load.
- **Offline builder:** supports named imports, `export const/let/var/function/class`, no cycles and no `export default`.
- **PWA:** `manifest.webmanifest` and `PWA_ASSET_VERSIONS` are generated from `src/pwa.js`; the service worker is only registered on `http:`/`https:`.

## License

MIT. Fonts are licensed under the SIL Open Font License (see `assets/fonts/`).
