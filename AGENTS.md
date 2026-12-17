# NEON CHOMP — zasady projektu dla agentów

Ten plik jest **stałą instrukcją** dla każdego agenta pracującego nad projektem (także po kompakcji kontekstu).
Najpierw przeczytaj `AGENTS.md`, potem `ROADMAP.md` (aktualny plan i status), a dopiero potem kod.

## 1. Czym jest projekt

- **NEON CHOMP** — kompletna gra roguelite inspirowana Pac-Manem: canvas 2D, vanilla JS (ES modules), Web Audio, zero zależności runtime, zero build-stepu.
- Katalog projektu: `neon-chomp/` (to jest katalog repozytorium git).
- Repozytorium: `https://github.com/0DarKorn0/neon-chomp` (branch `main`).
- Wersja `1.0.0` jest zamrożona tagiem `v1.0.0` i wydaniem GitHub Releases. **Nie przepisujemy historii v1.0.0.**
- Pracujemy nad `1.1.0` na `main` (commity po tagu `v1.0.0`, na końcu tag `v1.1.0` i release).

## 2. Komendy

Wszystkie komendy uruchamiaj z katalogu `neon-chomp/`:

```bash
npm start              # serwer lokalny http://localhost:4173 (domyślnie 127.0.0.1)
npm run lan            # serwer dla telefonu / LAN (0.0.0.0 + wypisane adresy IP)
npm run offline        # przebudowuje neon-chomp-offline.html ze źródeł
npm test               # node --test (wszystkie testy muszą przechodzić)
```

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
8. **Zapis:** `localStorage` pod kluczem `neon-chomp-save-v1` (z migracją pól przez `loadSave()`). Wszystkie nowe pola save muszą mieć bezpieczne wartości domyślne i walidację (uszkodzony JSON / stary zapis nie może wywalić gry).
9. **Dostępność:** nowe przyciski to `<button type="button">` z tekstem lub `aria-label`; overlaye mają `role="dialog"` i sensowne nagłówki; nowe skróty klawiaturowe nie mogą kolidować z ruchem (`WASD`, strzałki), Szaułem (`Space`), pauzą (`P`/`Esc`), pomocą (`H`/`?`), wyciszeniem (`M`), pełnym ekranem (`F`), wyborem kart (`1`–`4`).
10. **Język:** cały interfejs gry, README, komentarze w nowych plikach dokumentacyjnych i odpowiedzi dla użytkownika po **polsku**. Nazwy kodowe (ID, funkcje, stałe) po angielsku.
11. **Bezpieczeństwo HTML:** dane z zapisu/seedów/rekordów wstawiane do DOM tylko przez `escapeHtml`/`escapeAttr` lub `textContent`.
12. **Nie usuwaj cudzej pracy.** Nie ma `git reset --hard` na commity spoza swojej sesji; przed edycją przeczytaj aktualny stan pliku. Nie commituj `node_modules`, logów, zrzutów ekranu.

## 4. Mapa architektury

```
index.html              szkielet UI, wszystkie overlaye, sprite SVG (ikony), skrypty
neon-chomp-offline.html GENEROWANY: cała gra w jednym pliku (npm run offline)
server.mjs              serwer statyczny (--lan, --port, --host); eksportuje createStaticServer, lanUrls, parseCliArgs
tools/build-offline.mjs skleja moduły ES + CSS + fonty + favicon w jeden HTML
src/constants.js        stałe, tuning, definicje duchów, harmonogram, rosters
src/maze.js             plansze 28×31 / 34×37 / 40×43, pellet grid, walidacja, getMazeRings, rysowanie siatki
src/maze-geometry.js    pętle ścian dla renderera
src/biomes.js           4 światy + 8 tierów kryształów (FRUIT_TIERS, getBiome, getCycle)
src/mutators.js         8 Zakłóceń (getMutator, MUTATORS)
src/upgrades.js         katalog (UPGRADE_LIST, OVERDRIVE_LIST, UPGRADES), synergie, computeStats, draft
src/augments/*.js       karty pogrupowane tematycznie (importowane tylko przez upgrades.js)
src/engine.js           deterministyczny silnik Game (stan, update, kolizje, eventy)
src/renderer.js         Renderer (cache warstw, rysowanie świata/duchów/Pac-Mana/banerów, w2s, toS)
src/fx.js               cząstki, pierścienie, teksty, wstrząsy
src/audio.js            Synth — muzyka + SFX (Web Audio)
src/main.js             HUD, overlaye, input, zapis, pętla, debug window.__NEON_CHOMP__
src/styles.css          cały styl (riso-arcade poster, responsive, a11y)
tests/*.test.mjs        testy node:test (silnik, overhaul, labirynt, augmenty, UI, serwer, offline + nowe)
AGENTS.md               ten plik
ROADMAP.md              plan i checklista v1.1 (aktualizuj po każdym ukończonym punkcie!)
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
- **Responsywność:** testuj 1440×900, 390×844, 844×390. Nakładki muszą mieścić się bez przycinania; `.help-close` przyklejony na mobile.

## 6. Audio — standard jakości (wymóg użytkownika)

„Synth jest zbyt generyczny i boli w uszy” — audio ma być **porządne**, nie typowe piszczące bleepy:

- **Miks:** master z limiterem/kompresorem, osobne szyny muzyki i SFX, ostrożne poziomy (muzyka ~0.38–0.45, SFX ~0.75), unikanie częstotliwości 2–5 kHz na wysokich gainach, łagodne filtry dolnoprzepustowe na wszystkich ostrych falach.
- **Muzyka:** prawdziwe utwory z harmonią, melodią, basem, perkusją, teksturami i zmiennością — inne dla każdego biomu (harbor = neo-noir funk / synthwave, sunset = italo/disco, toxic = acid/electro, void = dark ambient/industrial), osobny motyw bossa, stan Szału (warstwa energii, nie tylko szybsze arpy), menu/pauza. Sekcje A/B, wypełnienia, humanizacja, delay/reverb, sidechain.
- **SFX:** warstwowe, krótkie, miękkie ataki, bez bolesnych sinusoid 1,5–4 kHz solo. Chomp to rytmiczne „waka” (formant/bandpass), nie pisk. Kryształy = dzwonki FM/dzwonki rurowe, boss = niski ryk, itd.
- Nie używaj zewnętrznych plików audio ani bibliotek; wszystko proceduralnie w `src/audio.js`.
- Dodaj `tests/audio.test.mjs` (min. testy struktur danych utworów, ścieżek, limitów gainów, braku wywołań `Math.random` w schedulerze jeśli to możliwe).

## 7. QA w przeglądarce (poza repo)

W `%TEMP%\opencode\neon-cdp\` jest pomocnik `cdp.mjs` (launchBrowser, setViewport, clickSelector, pressKey, evaluate, screenshot, getProblems). Serwer testowy zwykle działa na `http://localhost:4173` (jeśli nie — `npm start` w tle). Przed oddaniem większej zmiany:

1. `npm test` — wszystko zielone.
2. `npm run offline` — aktualny plik offline.
3. Test `file://.../neon-chomp-offline.html?debug=1` — brak błędów konsoli, brak requestów sieciowych.
4. Test w przeglądarce nowych funkcji i zrzut ekranu; sprawdź `browser.getProblems()`.
5. Zaktualizuj `ROADMAP.md` (checkboxy + krótkie notatki) i README.

## 8. Protokół przekazania (dla następnego agenta)

- Stan na końcu każdej sesji: `git status`, `git log --oneline -5`, `npm test`, `ROADMAP.md`.
- Jeśli funkcja jest tylko częściowo zrobiona: **napisz to w `ROADMAP.md`** (sekcja „Stan bieżący” u góry) — co działa, czego brakuje, gdzie są testy.
- Jeśli zmieniasz format zapisu lub eventy, dopisz notkę w `ROADMAP.md` → „Decyzje i kontrakty”.
- Nie zostawiaj zakomentowanego kodu ani połówek funkcji na `main`; commituj w działających krokach.
- Push przez HTTPS wymaga tokenu z Windows Credential Manager (obiekt `GitHub - https://api.github.com/0DarKorn0`) — nie zapisuj tokenu w repo ani w plikach trwałych.
