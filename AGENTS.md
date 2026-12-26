# NEON CHOMP — zasady projektu dla agentów

Ten plik jest **stałą instrukcją** dla każdego agenta pracującego nad projektem (także po kompakcji kontekstu).
Najpierw przeczytaj `AGENTS.md`, potem `ROADMAP.md` (aktualny plan i status), a dopiero potem kod.

## 1. Czym jest projekt

- **NEON CHOMP** — kompletna gra roguelite inspirowana Pac-Manem: canvas 2D, vanilla JS (ES modules), Web Audio, zero zależności runtime, zero build-stepu.
- Katalog projektu: `neon-chomp/` (to jest katalog repozytorium git).
- Repozytorium: `https://github.com/0DarKorn0/neon-chomp` (branch `main`).
- Wersja `1.0.0` jest zamrożona tagiem `v1.0.0` i wydaniem GitHub Releases. **Nie przepisujemy historii v1.0.0.**
- Wersja `1.1.0` (wszystkie 29 funkcji + wymagania dodatkowe) jest na `main`, tag `v1.1.0` i release GitHub.
- Wersja `1.1.1` (8 poprawek UI/UX z feedbacku, zamiana stron sterowania dotykowego, skalowanie UI na dużych monitorach) jest na `main`, tag `v1.1.1` i release GitHub.
- Wersja `1.2.0` („Neonowe kombinacje”: zapis/wznowienie biegu, 24 augmenty, 4 ewolucje, 6. świat Reaktor z laserami, wydarzenia między falami, 3 nowe klątwy, Iskry + Szata Neonów, statystyki per tryb/kapsuła, moduły `src/ui/*.js`, testy wizualne CDP, per-plikowy cache SW, offline 38 modułów) jest na `main`, tag `v1.2.0` i release GitHub.
- Wersja `1.3.0` („Fala Rozwoju”: progresywny Ascension 0–10 + ekran zwycięstwa i kontynuacja bez końca, proceduralne labirynty z seeda, remont 34 płaskich augmentów, 8 nowych augmentów z `src/augments/v13.js`, 12 nowych par i 6 nowych triów synergii, 12 nowych ewolucji, 3 elitarne klątwy, offline 39 modułów) jest na `main`, tag `v1.3.0` i release GitHub.
- Wersja `1.4.0` („Oprawa dźwiękowa”: 6 stylów muzycznych A–F, nowy kompilator utworów `SongBuilder` z pętlami 12–16 taktów i sekcjami A/B, barwy EP/dzwonków/smyczków/dęciaków/rogów i basów, mikser z kompresorem per utwór, trimem, pumpem, konwolucyjnym reverbem, podwójnym delayem i limiterem, warstwa Szału, 41 SFX bez zmian, offline 39 modułów) jest na `main`, tag `v1.4.0` i release GitHub.
- Wersja `1.4.1` (poprawka generatora labiryntów proceduralnych: tunele jednoklatkowe bez bloków 2×2 i „pomieszczeń”, cała sieć korytarzy osiągalna z startu, budżety peletów per rozmiar planszy 270–365 / 400–530 / 555–735, dokładnie jeden tunel teleportujący, limit ślepych zaułków, ścisły `validateProceduralMaze` z ponawianiem budowy, mniejsze aureole sprite'ów w rendererze i poprawny cache warstw ścian per plansza) jest na `main`, tag `v1.4.1` i release GitHub.
- Wersja `1.5.0` („Mistrz Labiryntu”: generator labiryntów Polyomino z kolumnami 2–3-kratkowymi i `maxSlab = 10`, startowa arena 24×25 na Fali 1, panel 3 mocy pod Szałem ze skrótami `Shift`/`1`–`3`, czyste suche audio, optymalizacja renderera/DOM/FX, inteligentny draft z Build-Focus Slot, 29 ewolucji, 78 synergii, cap Ascension 6–10, 7 wydarzeń, 9 kontraktów, 6 pozycji automatu, 6 kapsuł startowych z mistrzostwem, 24 osiągnięcia / 640 Iskier + 3 rotujące misje, 18 kosmetyków ze Śladami Pac-Mana w rendererze, interaktywny Kodeks, passa dzienna, historia tygodniowa, hitstop, `nearMiss`, `src/ui/retention-view.js`, poprawka `rngState` w `loadSnapshot`, układ 3×2 kapsuł, 14 draftowalnych mocy w 2 slotach, offline 40 modułów, commity `165eb1a`/`b67f6af`).
- Wersja `1.6.0` („Synergie Mocy i Nowe Tryby”: poprawka 1-shotowania bossów `hitCooldown = 0.85`, 10 podwójnych kombosów mocy `POWER_COMBOS`, 2 nowe tryby `precision` i `zen` w siatce 3×2, medale wyzwań tygodniowych `WEEKLY_MEDALS`, balans 14 mocy i 6 kapsuł, commit `80bbf84`).
- Wersja `1.7.0` („Żywy Labirynt i Dostępność”: Złoty Kurier, Strefa Przeciążenia 2×, telegraf fazy 2 bossa + pipsy pancerza, tryb daltonizmu + skala UI 90/100/115%, akcenty architektoniczne biomów w `staticLayer`, 1-rzędowy pasek 6 trybów, `KONTYNUUJ`+`START` obok siebie, `.character-detail` 84px, cache PWA `neon-chomp-v1.7.0`, offline 40 modułów / 1795 KB, 264 testy w 16 plikach), commit `8efe198`.
- Wersja `1.7.1` („Kapsuły w Nowych Realiach”: znacznik wersji `#settingsVersion` w ustawieniach czytany z `PWA_CACHE_NAME`, kapsuły w trybach `precision`/`zen`, Ascension w `precision`, kompensata Klasyka w Precyzji (+0,8 s startowej nietykalności zamiast tarczy, bez kontraktu `noShieldBreak`), darmowy przerzut Kolekcjonera (`draftFreeReroll`), podłoga cen w automacie (`Math.floor`), Widmo z połowioną karą `frenzyStorm` do czasu Szału, własne kolory i motywy 6 kapsuł (`characterLookFor`, `drawPacMotif`), cache PWA `neon-chomp-v1.7.1`, offline 40 modułów / 1802 KB, 272 testy w 17 plikach) jest na `main`, tag `v1.7.1` i release GitHub.
- Wersja `1.7.2` („Phase Dash + pełne PL/EN”: Dash w stylu Phase Dash — 2 ładunki, zryw 0,24 s ×2,5, nietykalność 0,38 s, ładowanie po 11 kropkach, taran ogłuszający duchy na 1,5 s za +150 pkt; pełna lokalizacja PL/EN treści, HUD, banerów i nakładek; skrócony angielski `README.md`; cache PWA `neon-chomp-v1.7.2`, offline 41 modułów / 1925 KB, 278 testów w 18 plikach) jest na `main`, tag `v1.7.2` i release GitHub.
- Wersja `1.7.3` (poprawki po 1.7.2: domyślny angielski z migracją starych zapisów i opcjonalnym polskim w ustawieniach, przetłumaczone rzadkości kart; cache PWA `neon-chomp-v1.7.3`, offline 41 modułów, 278 testów w 18 plikach) jest na `main`, tag `v1.7.3` i release GitHub.
- Wersja `1.7.4` (menu wróciło do arcade'owej ramki — overlay znów wewnątrz `.cabinet-inner` na desktopie, stałe wysokości slotów opisów bez ruchu menu, brak dynamicznego skalowania; statyczny kompakt na niższych desktopach i stała skala per viewport na niskich laptopach; cache PWA `neon-chomp-v1.7.4`, offline 41 modułów, 278 testów w 18 plikach) jest na `main`, tag `v1.7.4` i release GitHub. Kolejne zmiany planuj jako `1.8.0` (najpierw zaktualizuj `ROADMAP.md`).

## 2. Komendy

Wszystkie komendy uruchamiaj z katalogu `neon-chomp/`:

```bash
npm start              # serwer lokalny http://localhost:4173 (domyślnie 127.0.0.1)
npm run lan            # serwer dla telefonu / LAN (0.0.0.0 + wypisane adresy IP)
npm run offline        # przebudowuje neon-chomp-offline.html ze źródeł
npm run pwa-versions   # przelicza i wpisuje PWA_ASSET_VERSIONS (hash per plik do SW)
npm test               # node --test (wszystkie testy muszą przechodzić)
npm run e2e            # 15 kroków e2e w Chromium (tools/e2e.mjs, zero zależności)
npm run visual         # testy wizualne CDP na 6 viewportach 1024–2560 (tools/visual.mjs)
```

- Stan v1.7.4: **278 testów** w 18 plikach `tests/*.test.mjs` + `helpers.mjs`; `npm run e2e` = 15/15; `npm run visual` = 6/6 viewportów.
- Po zmianie plików w `src/`, `index.html` lub `assets/` odpal `npm run pwa-versions` (aktualizuje `PWA_ASSET_VERSIONS` w `src/pwa.js`), potem `npm run offline` i testy. `npm test` pilnuje spójności wersji z treścią plików.
- Node 18+ (w praktyce testowane na Node 24), PowerShell na Windows.
- **Po każdej zmianie w `src/`, `index.html`, `assets/` lub `index.html`-zależnych plikach: `npm run offline`**, inaczej test `offline.test.mjs` słusznie padnie.
- Testy w `tests/*.test.mjs` pisz w `node:test` + `node:assert/strict`; silnik testuj bez DOM.
- Testy uruchamiane w przeglądarce/QA trzymaj **poza repozytorium** w `%TEMP%\opencode\neon-cdp\` (skrypty CDP, zrzuty ekranu). Nigdy nie wrzucaj zrzutów ani skryptów QA do repo.

## 3. Twarde zasady (nie łam ich)

1. **Zero zależności runtime.** Żadnych `dependencies` w `package.json`, żadnych CDN, Google Fonts, zewnętrznych API. Fonty tylko z `assets/fonts/` (z licencjami OFL). Ikony jako inline SVG / data URI.
2. **Gra musi działać z `file://` poprzez `neon-chomp-offline.html`.** Nie dodawaj `fetch()`, service workera jako wymogu, ani absolutnych ścieżek (`/src/...`). Wszystkie ścieżki w HTML/CSS są względne. PWA (manifest + service worker) jest progresywnym dodatkiem: rejestracja tylko gdy `protocol` to `http:`/`https:`, z cichym fallbackiem przy błędzie.
3. **Determinizm silnika.** `src/engine.js` nie dotyka DOM ani `Date.now()`/`Math.random()` w logice gry — losowość przez wstrzyknięte `rng`, czas przez `dt`, komunikacja przez `emit()` / `drainEvents()`. Dzięki temu działają testy, daily seed i powtórki.
4. **`build-offline.mjs` obsługuje tylko:** nazwane importy `import { a, b } from './x.js';`, deklaracje `export const/let/var/function/class`, brak cykli, brak `export default`, brak `import *`, brak dynamicznych importów, brak `</script` w źródłach JS. Nowe moduły trzymaj w tej konwencji. Jeśli dodasz nowy plik JS, sprawdź też twardą liczbę modułów w `tests/offline.test.mjs`.
5. **CSS:** bez `backdrop-filter` / `mix-blend-mode` na dużych powierzchniach; zero animowanych `filter`/`box-shadow` na pełny ekran. Nie dodawaj `transform`/`filter`/`backdrop-filter` do `.cabinet`, `.cabinet-bezel`, `.cabinet-inner` (psuje pozycjonowanie nakładek i `toS()`).
6. **Wydajność renderera:** w pętli gry zero `shadowBlur`; poświaty z cache'owanych sprite'ów (`getGlowSprite`, `drawGlow`); tło, ściany, kropki cache'owane offscreen. Nowe efekty rysuj płaskimi kształtami lub z cache. Adaptacyjny DPR w `main.js` (2 → 1.5 → 1) musi zostać.
7. **Dźwięk:** wyłącznie `src/audio.js` (Web Audio, bez plików audio). Nowe dźwięki dodawaj jako metody `sfx*` w `Synth` i wywołuj przez `synth.sfx*()` z `main.js`; muzyka przez scheduler. Nie blokuj wątku głównego, nie twórz nowego `AudioContext` poza `ensure()`. Szczegóły jakości audio w sekcji 6.
8. **Zapis:** `localStorage` pod kluczem `neon-chomp-save-v1` (schemat `SAVE_VERSION = 2`, migracja pól przez `loadSave()`). Wszystkie nowe pola save muszą mieć bezpieczne wartości domyślne i walidację (uszkodzony JSON / stary zapis nie może wywalić gry). Zapisany bieg (`save.activeRun`) przechodzi przez `sanitizeActiveRun`, a `Game.loadSnapshot()` waliduje i czyści wszystkie pod-obiekty (zły snapshot → `false` i powrót do menu).
9. **Dostępność:** nowe przyciski to `<button type="button">` z tekstem lub `aria-label`; overlaye mają `role="dialog"` + `aria-label` + atrybut `hidden` (wyjątek: menu), `confirmOverlay` ma `role="alertdialog"`, `replayOverlay` ma `role="status"`; `btnPause` jest wyłączony w menu. Nowe skróty klawiaturowe nie mogą kolidować z ruchem (`WASD`, strzałki), Szałem (`Space`), pauzą (`P`/`Esc`), pomocą (`H`/`?`), wyciszeniem (`M`), pełnym ekranem (`F`), wyborem kart (`1`–`4`). Domyślne klawisze zdolności: `KeyQ`/`KeyE`/`KeyR` (`DEFAULT_KEYS` w `src/meta.js`, 8 unikalnych akcji w `KEY_ACTIONS`).
10. **Język:** cały interfejs gry, README, komentarze w nowych plikach dokumentacyjnych i odpowiedzi dla użytkownika po **polsku**. Nazwy kodowe (ID, funkcje, stałe) po angielsku. Nowe teksty UI dodawaj przez `tr(key, fallback)`/`lang()` i utrzymuj identyczne zbiory kluczy w `STRINGS.pl` i `STRINGS.en` (`src/i18n.js`); atrybuty `data-i18n`/`data-i18n-ph` w `index.html` muszą mieć pokrycie w obu słownikach (pilnuje `ui-contract.test.mjs`).
11. **Bezpieczeństwo HTML:** dane z zapisu/seedów/rekordów wstawiane do DOM tylko przez `escapeHtml`/`escapeAttr` lub `textContent`. W `main.js` pojedyncze cudzysłowy w `$('id')`; każdy `$('...')` musi mieć odpowiednie `id="..."` w `index.html` i odwrotnie (wyjątki: statyczne ID symboli SVG, `brandPac`, `dialGrad`, `dialGradActive`, `cabinet`).
12. **Nie usuwaj cudzej pracy.** Nie ma `git reset --hard` na commity spoza swojej sesji; przed edycją przeczytaj aktualny stan pliku. Nie commituj `node_modules`, logów, zrzutów ekranu (`e2e-shots/` jest gitignored).
13. **Nowe moduły i ikony:** każdy nowy moduł JS musi być zgodny z ograniczeniami `build-offline.mjs` (punkt 4) i dopisany do `PWA_ASSETS` w `src/pwa.js` oraz do listy modułów/`offline.test.mjs`. W `UPGRADE_LIST` i statycznym HTML wolno używać tylko ikon z listy `i-sound i-mute i-help i-pause i-play i-fullscreen i-close i-restart i-home i-speed i-clock i-magnet i-frenzy i-overclock i-chain i-gem i-double i-crit i-shield i-heart i-ghost i-battery i-clutch i-up i-down i-left i-right i-trophy i-spark i-bolt i-burst i-crown i-diamond i-dice i-eye i-flame i-loop i-orbit i-rocket i-snow i-star i-sword i-wave`.
14. **Fonty:** tylko Bungee, Saira Condensed i Space Mono (pliki OFL w `assets/fonts/`); w repo zostają też historyczne Orbitron i Rajdhani z licencjami — nie dodawaj nowych rodzin bez pliku OFL.
15. **PWA:** `manifest.webmanifest` i `PWA_ASSETS` (68 pozycji) są generowane z `src/pwa.js` (test `pwa.test.mjs` pilnuje zgodności); nie dodawaj statycznych linków manifestu / apple-touch-icon w `index.html` — wstrzykuje je `installPwaHead` wyłącznie na `http:`/`https:`. Service worker to module worker (`type: 'module'`). Cache jest wersjonowany **per plik**: `PWA_ASSET_VERSIONS` w `src/pwa.js` (68 kluczy, 10-znakowe hashe treści) aktualizuje `npm run pwa-versions`; `sw.js` trzyma wersjonowane URL-e (`path?v=<hash>`) w osobnym cache `${PWA_CACHE_NAME}-files` (67 pozycji) i sprząta stare. Nie edytuj `PWA_ASSET_VERSIONS` ręcznie — odpal narzędzie.

## 4. Mapa architektury

```
index.html              szkielet UI, wszystkie overlaye, sprite SVG (ikony), skrypty
neon-chomp-offline.html GENEROWANY: cała gra w jednym pliku (npm run offline, 39 modułów, w tym 5 src/ui/*.js)
manifest.webmanifest    GENEROWANY z MANIFEST w src/pwa.js (ikony 192/512, standalone)
sw.js                   service worker (module worker; importuje PWA_CACHE_NAME, PWA_ASSETS i PWA_ASSET_VERSIONS z ./src/pwa.js)
server.mjs              serwer statyczny (--lan, --port, --host); eksportuje createStaticServer, lanUrls, parseCliArgs
tools/build-offline.mjs skleja moduły ES + CSS + fonty + favicon + ikonę w jeden HTML
tools/pwa-versions.mjs  liczy hashe treści i wpisuje PWA_ASSET_VERSIONS w src/pwa.js (idempotentny)
tools/e2e.mjs           e2e w Chromium: własny serwer + klient CDP na WebSocket, 15 kroków, zrzuty do e2e-shots/
tools/visual.mjs        testy wizualne CDP: 6 viewportów 1024×768–2560×1440, overflow/konsola, zrzuty do e2e-shots/
.github/workflows/ci.yml CI: Node 20/22, npm test, offline diff, npm run e2e, npm run visual, artefakty
assets/                 favicon.svg, icon-192.png, icon-512.png, fonts/ (Bungee, Saira Condensed, Space Mono + OFL)
src/constants.js        stałe, tuning, 18 duchów (GHOST_ROSTER), bossy co 4. fala (getBossVariant rotuje co falę bossową), mini-bossy, harmonogram
src/maze.js             plansze 28×31 / 34×37 / 40×43, proceduralny generator z seeda (createProceduralMaze) o ścisłych zasadach (validateProceduralMaze: tunele 1-klatkowe bez bloków 2×2, jeden tunel wrap, budżety peletów PROCEDURAL_PELLET_RANGES, pełna osiągalność, limit ślepych zaułków), pellet grid, walidacja, getMazeRings, rysowanie siatki
src/maze-geometry.js    pętle ścian dla renderera
src/biomes.js           6 światów (harbor, sunset, toxic, void, cathedral, reactor) + 8 tierów kryształów
src/mutators.js         16 Zakłóceń (getMutator, MUTATORS); bez inwersji sterowania (mirror = tylko lustro planszy)
src/upgrades.js         katalog: 140 augmentów + 22 ewolucje + 8 Przeciążeń (UPGRADES 170), 56 synergii (44 pary + 12 trio), computeStats, draft
src/augments/*.js       karty pogrupowane tematycznie (9 plików, w tym v12.js i v13.js; importowane tylko przez upgrades.js)
src/abilities.js        definicje zdolności Dash / Bomba / Zamrożenie (ABILITY_IDS, ABILITY_DEFS)
src/shop.js             automat między falami: SHOP_ITEMS (5 pozycji), ceny
src/contracts.js        7 kontraktów fal (CONTRACTS, losowanie i postęp)
src/pacts.js            9 klątw bazowych + 3 elitarne (CURSES, ELITE_CURSES, CURSE_BY_ID = 12), logika paktu (pickWorseCurse)
src/hazards.js          hazardy planszy: taśmy, lodowisko, portale, drzwi + bramy laserowe (laser od 9. fali)
src/events.js           wydarzenia między falami (EVENT_INTERVAL=3, EVENTS, rollEventOffer, buildEventOffer, choiceAvailability) — czyste
src/cosmetics.js        Iskry (cosmeticSparksForRun), COSMETICS (14), buyCosmetic, equipCosmetic, normalizeCosmetics — czyste
src/modes.js            tryby (roguelite/classic/daily/bossrush), dailySeed/weeklySeed, ascension 0–10 (getAscensionMods, progresywne odblokowywanie: ascensionUnlocked), RNG z seeda
src/meta.js             save v2 (normalizeSave, sanitizeActiveRun, exportSave, importSave), ustawienia, 20 osiągnięć, 4 kapsuły, statystyki (modeStats/charStats), ascensionUnlocked
src/replay.js           format i sanityzacja powtórek, podsumowanie
src/gamepad.js          Gamepad API + wibracje (czyste funkcje: snapshotPad, readPadActions, edgePadActions)
src/sharecard.js        dane i rysowanie karty wyniku PNG 1200×1600 (buildShareCardData, drawShareCard)
src/i18n.js             słowniki PL/EN (STRINGS), selektory tłumaczeń UI_TEXT_SELECTORS
src/pwa.js              MANIFEST, PWA_ASSETS (67), PWA_ASSET_VERSIONS (67), canUsePwa, installPwaHead, rejestracja SW tylko http(s)
src/engine.js           deterministyczny silnik Game (tryby, fale, pakt, sklep, kontrakty, hazardy, zdolności, eventy, serialize/loadSnapshot)
src/renderer.js         Renderer (cache warstw, świat/duchy/Pac-Man/hazardy/lasery/mgła/fałszywe cienie, w2s, toS)
src/fx.js               cząstki, pierścienie, teksty, wstrząsy
src/audio.js            Synth — kompilator 8 utworów (SongBuilder, style A–F: harbor/sunset/toxic/void/cathedral/reactor/boss/menu) + mikser (kompresor, trim, pump, reverb, delay, limiter) + 41 SFX (Web Audio)
src/ui/*.js             czyste moduły bez DOM: format.js, tutorial.js, event-view.js, cosmetics-view.js, stats-view.js
src/main.js             HUD, overlaye (draft/sklep/pakt/wydarzenie/kosmetyki/ustawienia/osiągnięcia/statystyki/samouczek/pomoc/replay), input, zapis/wznowienie, PWA, pętla, debug window.__NEON_CHOMP__
src/styles.css          cały styl (riso-arcade poster, responsive, a11y)
tests/*.test.mjs        testy node:test: 230 testów w 13 plikach (silnik, v11, v12, v13, moduły, overhaul, maze, upgrades, audio, UI, PWA, serwer, offline)
AGENTS.md               ten plik
ROADMAP.md              plan, checklista v1.2 i decyzje techniczne
```

### Przepływ danych

- `main.js` tworzy `game = new Game()`, `renderer`, `fx`, `synth`.
- W pętli: `game.update(dt)` → `processEvents(game.drainEvents())` (dźwięki, FX, HUD, overlaye) → `renderer.render(game, fx, dt)` → `fx.update(dt)` → `updateHUD()`.
- `game.emit(type, data)` kolejkuje eventy; nowe eventy obsługuj w `processEvents()` w `main.js` (dodaj `case`).
- `renderer.w2s(x, y)` mapuje współrzędne świata (kratki) na piksele canvasu w logicznych jednostkach `VIEW_W × VIEW_H`; `toS` w `main.js` deleguje do renderera. Nie zmieniaj sygnatury.
- Geometria canvasu: `VIEW_W = 652`, `VIEW_H = 718` (28×31); większe labirynty mają własne `maze.cols/rows` i renderer liczy `tile`, `padX`, `padY`.
- `?debug=1` udostępnia `window.__NEON_CHOMP__` = `{ game, renderer, fx, synth, save, ui, toS, processEvents, showUpgradeOverlay, ... }` (utrzymuj to wstecznie kompatybilne; nowe moduły eksportuj dodatkowo).

### Konwencje kodu

- ES modules, 2 spacje, średniki, pojedyncze cudzysłowy w JS, komentarze po angielsku lub polsku (spójnie lokalnie).
- ID w DOM: `ui*` dla HUD, `btn*` dla przycisków, `*Overlay` dla nakładek. Każde nowe ID w `index.html` musi być używane w `main.js` i odwrotnie (pilnuje tego `ui-contract.test.mjs`).
- Nowe funkcje czyste (logika seedów, osiągnięcia, sklep, pakiety, replay) wydzielaj do osobnych modułów bez DOM, żeby dały się testować w Node.
- Testy dopisuj do istniejących plików lub nowych `tests/<temat>.test.mjs`. W README aktualizuj liczbę testów i plików.

## 5. Zasady UI / czytelności (lekcja z 1.1)

- **Karty augmentów:** opisy muszą być czytelne (min. ~15–16 px na desktopie, kontrast co najmniej 7:1 na papierze `#f4ecd8`). Nie używaj jasnoszarego tekstu na papierze. Opis efektu jest najważniejszy — wyróżnij go ciemnym atramentem, a flavor/cytat może być mniejszy i przygaszony. Ramka karty, ikona, nazwa, rzadkość, opis, synergie, stack — czytelne bez zoomu.
- **Boss:** Overlord musi być rozpoznawalny zawsze, także jako wystraszony/jadalny (korona, własna paleta, aureola, rozmiar, oznaczenie). Nie ukrywaj ozdób bossa w stanie `edible`.
- **Fonty:** Bungee (tytuły), Saira Condensed (UI/etykiety), Space Mono (techniczne detale). Nie dodawaj nowych rodzin bez plików OFL.
- **Paleta:** atrament `#0b0a1f`/`#14102e`, papier `#f4ecd8`, akcenty: żółć `#ffe14a`, czerwień `#ff4f6d`, cyjan `#3ff2ff`, magenta `#ff4fd8`, zieleń `#8dffdc`.
- **Responsywność:** testuj 1440×900, 390×844, 844×390 oraz progi 1280×720, 1366×768, 1024×768, 1600×900, 1920×1080 i 2560×1440. Nakładki muszą mieścić się bez przycinania; `.help-close` przyklejony na mobile. Progi CSS: baza (<1200), gęstość desktop (`min-width: 1200px`), kompakcja niskich laptopów (`min-width: 1200px and max-height: 840px`), kompaktowe menu tabletu (`761–1199px` i wysokość `501–800px`), large (`min-width: 1600px and min-height: 900px`), ultra (`min-width: 2200px and min-height: 1200px`). Menu jest wyrównane do góry i ma stałą wysokość pola konfiguracji na desktopie (Start nie skacze między trybami). Nowe ustawienie `touchSwap` (D-pad po prawej) działa przez `body.touch-swap .touch-controls { flex-direction: row-reverse }`.

## 6. Audio — standard jakości (wymóg użytkownika)

„Synth jest zbyt generyczny i boli w uszy” — audio ma być **porządne**, nie typowe piszczące bleepy:

- **Miks:** master z limiterem/kompresorem, osobne szyny muzyki i SFX, ostrożne poziomy (muzyka ~0.38–0.45, SFX ~0.75), unikanie częstotliwości 2–5 kHz na wysokich gainach, łagodne filtry dolnoprzepustowe na wszystkich ostrych falach.
- **Łańcuch miksera (od 1.4.0):** instrumenty i wysyłki → `musicMix` → `musicComp` (próg/proporcja per utwór) → `musicTrim` (`TRACK_TRIM`, kompensacja głośności) → `musicPump` (sidechain, podłoga `AUDIO_LIMITS.pumpFloor`) → `musicGain` → `master` → `limiter` → wyjście; SFX: `sfxBus` → `sfxGain` → `master`. Reverb to konwolucyjny impuls per utwór (`reverbIRs`, `_reverbFor`), delay to dwie linie (3 i 4,5 szesnastki) z filtrem LP i panem; oba można stroić w `track.mix`.
- **Muzyka (od 1.4.0):** 6 kierunków A–F i aranżacje budowane w `SongBuilder` (`kick/snare/clap/hat/shaker/rim/tom/metal/epiano/bell/bass/pad/pluck/lead/stab/drone/swell/duck/crackle/air`), kompilowane do pętli 12–16 taktów z eventami per krok (16. nuta, `at` = offset w sekundach, swing i humanizacja z `hash01`). Mapowanie: `harbor` A, `sunset` B, `toxic` D, `void` E, `cathedral` B (świetlista), `reactor` D (napięta), `boss` F, `menu` C. Każdy utwór ma unikalne BPM, progresję, voicingi i sekcje A/B.
- **Nowe utwory/barwy:** dodając instrument lub głos, rozszerz `EVENT_KINDS`/`EVENT_GAIN_CAPS`/listy `*_VOICES`, `SongBuilder` (metoda), `Synth._playEvent` i walidację `validateTracks`; trzymaj limity gainów z `EVENT_GAIN_CAPS` i `AUDIO_LIMITS`.
- **Szał:** `setFrenzy(true)` nakłada warstwę energii na dowolny utwór (`_frenzyLayer`: haty, ghost clap/snare, oktawowe echa lead/bell/pluck, bas oktawowy, mocniejszy pump, boost feedback/wet delayów) — nie zmienia aranżacji ani BPM.
- **SFX:** warstwowe, krótkie, miękkie ataki, bez bolesnych sinusoid 1,5–4 kHz solo. Chomp to rytmiczne „waka” (formant/bandpass), nie pisk. Kryształy = dzwonki FM/dzwonki rurowe, boss = niski ryk, itd.
- Nie używaj zewnętrznych plików audio ani bibliotek; wszystko proceduralnie w `src/audio.js`.
- `tests/audio.test.mjs` (15 testów) pilnuje struktur utworów, walidacji, kompilacji, limitów gainów, głosów, sekcji A/B, determinizmu, braku `Math.random`/`fetch`/URL-i, pojedynczego `new AC()`, grafu miksera, 41 SFX i Node-safe `Synth`.

## 7. QA w przeglądarce (poza repo)

W `%TEMP%\opencode\neon-cdp\` jest pomocnik `cdp.mjs` (launchBrowser, setViewport, clickSelector, pressKey, evaluate, screenshot, getProblems). Serwer testowy zwykle działa na `http://localhost:4173` (jeśli nie — `npm start` w tle). Przed oddaniem większej zmiany:

1. `npm test` — wszystko zielone (230/230).
2. `npm run offline` — aktualny plik offline; `git diff --exit-code -- neon-chomp-offline.html` musi być czysty.
3. `npm run e2e` — 15/15 kroków w Chromium (PWA z cache per plik, zapis/wznowienie po reloadzie, wydarzenie + draft, Szata Neonów, offline `file://` bez requestów, mobile 390×844, zrzuty w `e2e-shots/`).
4. `npm run visual` — 6/6 viewportów (1024×768–2560×1440, zero overflow i błędów konsoli) + ręczny test nowych funkcji na Desktopie (1440×900, 1920×1080, 2560×1440) i mobile (390×844, 844×390) ze zrzutem; sprawdź `browser.getProblems()`.
5. Zaktualizuj `ROADMAP.md` (checkboxy + krótkie notatki) i README.

## 8. Protokół przekazania (dla następnego agenta)

- Stan na końcu każdej sesji: `git status`, `git log --oneline -5`, `npm test`, `ROADMAP.md`.
- Jeśli funkcja jest tylko częściowo zrobiona: **napisz to w `ROADMAP.md`** (sekcja „Stan bieżący” u góry) — co działa, czego brakuje, gdzie są testy.
- Jeśli zmieniasz format zapisu lub eventy, dopisz notkę w `ROADMAP.md` → „Decyzje i kontrakty”.
- Nie zostawiaj zakomentowanego kodu ani połówek funkcji na `main`; commituj w działających krokach.
- Push przez HTTPS wymaga tokenu z Windows Credential Manager (obiekt `GitHub - https://api.github.com/0DarKorn0`) — nie zapisuj tokenu w repo ani w plikach trwałych.
