# NEON CHOMP — ROADMAP i checklista v1.1

> Ten plik jest żywym planem. Po każdym ukończonym punkcie zmień `[ ]` na `[x]` i dopisz jedno zdanie notatki.
> Zasady pracy: `AGENTS.md`. Wersja 1.0.0 = tag `v1.0.0` (bez zmian). Wszystko poniżej trafia do `v1.1.0`.

## Stan bieżący (aktualizuj na końcu sesji)

- Faza: **1.1.0 — w trakcie implementacji**.
- v1.0.0: commit `0973cac`, tag `v1.0.0`, release na GitHubie.
- Repo: https://github.com/0DarKorn0/neon-chomp
- Testy na starcie 1.1: 95/95; po fundamentach + audio: 108/108 (7 plików + `tests/audio.test.mjs`).
- Zrobione w 1.1: fundamenty (AGENTS/ROADMAP, czytelne karty, wystraszony boss), audio overhaul (7 utworów + 38 SFX, przełączanie utworów w `main.js`).
- Ostatnia aktualizacja: audio overhaul zakończony, QA w Chrome OK.

## Dodatkowe wymagania zgłoszone przez użytkownika (poza listą 29)

- [ ] **Czytelność opisów augmentów** — na zrzucie z draftu opis efektu jest za mały i zbyt blady. Powiększyć, zwiększyć kontrast, poprawić hierarchię karty (nazwa → efekt → synergie → flavor → stack). Sprawdzić na desktopie i mobile.
- [ ] **Boss wystraszony = nadal boss** — Overlord w stanie jadalnym (Moc/Szał, także flashing) ma być natychmiast rozpoznawalny: korona, własna paleta, aureola, rozmiar, oznaczenie. Nie chować ozdób bossa gdy `edible`.
- [x] **Audio „porządne”** — użytkownika boli generyczny synth. Przeprojektować muzykę i SFX zgodnie z sekcją 6 `AGENTS.md` (osobne utwory na biom/bossa/menu, miks, warstwy, miękkie SFX-y, testy audio). *(Nowy `src/audio.js`: 7 utworów — harbor/sunset/toxic/void/cathedral/boss/menu, sekcje A/B, swing, humanizacja, sidechain-pump, reverb+delay, limiter; 38 miękkich SFX-ów warstwowych; `tests/audio.test.mjs` 13 testów; QA w Chrome bez błędów. Przełączniki głośności/tylko SFX w punkcie 21.)*
- [x] **Dokumentacja dla agentów** — `AGENTS.md` (zasady) + `ROADMAP.md` (ten plik).

## Checklista 29 funkcji v1.1

Legenda: `(S)` mały, `(M)` średni, `(L)` duży koszt. Każdy punkt = działająca funkcja + testy + wpis w README + QA w przeglądarce (tam gdzie widać UI).

### Rozgrywka i roguelite

- [ ] **1. Automat między falami (sklep) (M)** — waluta: żetony (z bossów, kryształów, osiągnięć za bieg; start ~0). Po fali (opcjonalnie, przycisk „AUTOMAT” w drafcie lub przed nim) zakupy: przerzut draftu, wyrzucenie karty, dodatkowe życie, ulepszenie posiadanego augmentu (np. +1 stack), losowy kryształ. Żetony zapisują się w stanie biegu (`game.tokens`), nie w save meta.
- [ ] **2. Pakt: klątwa za legendę (M)** — po bossie (fala 4, 8, …) w drafcie dodatkowa karta „Pakt”: wybór potężnego augmentu (legendarny/epicki) + trwała klątwa biegowa (np. szybsze duchy, krótsza Moc, mniej żyć / brak tarcz na starcie fali, +1 pancerz bossa). Klątwy w `game.curses`, wpływ w `computeStats`/silniku, widoczne w HUD.
- [ ] **3. Aktywne zdolności (L)** — 3 zdolności na klawiszach `E`/`Q` (i przyciski na mobile): **Dash** (krótki zryw z nietykalnością), **Bomba** (fala energii niszcząca/odpychająca duchy), **Zamrożenie** (spowolnienie duchów). Ładowane kryształami/czasem; augmenty mogą je wzmacniać. Osobny moduł/stan w silniku, eventy, HUD, testy.
- [ ] **4. Cele fali / kontrakty (S/M)** — losowy kontrakt na falę (z seeda): np. „zjedz 3 duchy w jednym Szału”, „bez Mocy”, „bez tarcz”, „zdąż przed czasem”, „zjedz kryształ”. Bonus żetonów/punktów. Postęp w HUD, event `contractComplete`/`contractFailed`. Rotacja zależna od fali.
- [ ] **5. Więcej bossów i mini-bossów (L)** — warianty Overlorda co cykl (np. Overlord: Harbinger, Władca Popiołu, Architekt Pustki — inne kolory, pancerz, wzorce: teleport, szarże, przywoływanie) + mini-bossy na falach nieparzystych późnych (np. Strażnik Wrót, Bliźniaki). Nowe definicje w `constants.js`, zachowanie w silniku, portrety/ozdoby w rendererze, HUD nazwy bossa, testy.
- [ ] **6. Nowe archetypy duchów na późne fale (10+) (M/L)** — np. **Mimik** (udaje kropkę/kryształ, atakuje z zasadzki), **Splitter** (po zjedzeniu w Mocy dzieli się na 2 mniejsze duchy), **Blinker** (miga i teleportuje się na krótkie dystanse), **Strażnik** (blokuje korytarz / stawia ścianę na chwilę). Minimum 3–4 nowe archetypy z własnym AI, roster od 9./11./13./15. fali, ozdoby, opisy w pomocy, testy.
- [ ] **7. Więcej Zakłóceń (8 → 12–16) (M)** — dodać min. 4 nowe: **Lustrzany labirynt** (symetria/odbicie kierunków? — realne, ale fair), **Mgła** (ograniczona widoczność planszy poza okręgiem wokół Pac-Mana), **Śliskie korytarze** (pojazd się ślizga o kratkę), **Odwrócone sterowanie** (uwaga: tylko z wyraźnym oznaczeniem). Rotacja bez powtarzania w cyklu, wpływ na `game`, HUD, testy.
- [ ] **8. Hazardy planszy + 5. świat (L)** — 5. biom (np. **Kryształowa Katedra** / „Prism Cathedral”) z własną paletą, ścianami, muzyką; hazardy na planszy (taśmy przesuwające, portale, drzwi jednokierunkowe, lodowisko). Hazardu używane przez silnik (ruch Pac-Mana/duchów), rysowane w rendererze, rotacja co falę/cykl, testy.
- [ ] **9. Ewolucje augmentów (M)** — maksymalny stack dwóch konkretnych kart (lub aktywowana synergie) tworzy nową legendarną formę (np. `goldenFever` → „Słoneczna Dynastia”, `warpSpeed` → „Nadświetlny Tuning”). Ewolucje jako karty `evolution` w katalogu/`UPGRADES`, widoczne w drafcie, działające w `computeStats`, testy.
- [ ] **10. Więcej kart Przeciążenia i modyfikatorów draftu (S)** — min. 4 nowe karty Przeciążenia (np. Tarcza, Kryształ, Magnet, Obrażenia bossa) + modyfikatory draftu: darmowy przerzut, recykling karty (wyrzucenie), podwójny wybór za cenę życia (albo żetonów). Przyciski w nakładce draftu, logika w silniku, testy.

### Tryby gry i powtarzalność

- [ ] **11. Dzienny bieg (Daily) (S/M)** — stały seed z daty (UTC), jedna próba na dzień (zapis w save), lokalna historia wyników dziennych, przycisk w menu, wynik dodawany do historii.
- [ ] **12. Kod seeda / wyzwania tygodniowe (S)** — pole „SEED” w menu (wpisanie kodu), wyświetlanie seeda w HUD/pauzie, kopiowanie kodu po biegu; deterministyczny `rng` z stringa (hash → mulberry32), cotygodniowy seed.
- [ ] **13. Klasyczny tryb arcade (S)** — bez augmentów, stała plansza 28×31, 3 życia, klasyczne 4 duchy, ranking top 10 w save; przycisk w menu i wynik.
- [ ] **14. Powtórki (replay) (M)** — zapis seeda + wejść gracza (kierunki, Szał, zdolności) z timestampami; odtwarzanie w przeglądarce (tryb REPLAY, sterowanie odtwarzaniem, wyjście), zapis ostatniego replaya w localStorage (opcjonalnie), testy determinizmu.
- [ ] **15. Boss Rush / Szał na czas (M)** — oddzielny tryb: kolejne walki z bossami bez pełnych fal (skrócone plansze lub fale z samymi bossami), licznik czasu, wynik; przycisk w menu, własny ekran wyniku.
- [ ] **16. Poziomy trudności (ascension) (M)** — po ukończeniu cyklu (lub odblokowane w menu) poziomy 0–10 z dodatkowymi modyfikatorami (szybsze duchy, mocniejsi bossowie, mniej życzeń itd.), zapis najwyższego poziomu; wybór w menu.

### Progresja i meta

- [ ] **17. Osiągnięcia / trofea (M)** — min. 12 osiągnięć (np. „4 duchy w jednym Szału”, „20 fal bez tarczy”, „Bieg bez Mocy”, „Wszystkie światy”), definicje w module, sprawdzanie po eventach, zapis w save, panel w menu, kosmetyczne odblokowania (np. warianty Pac-Mana / motywy).
- [ ] **18. Startowe warianty Pac-Mana / kapsuły (M)** — min. 4 postacie z jednym passywem startowym (np. „Klasyk” +1 tarcza, „Głodny” +10% Pulsu, „Inżynier” taniej w automacie, „Widmo” krótsze Zakłócenia), odblokowywane osiągnięciami, wybór w menu, zapis.
- [ ] **19. Dziennik statystyk i historia biegów (S/M)** — top 10 biegów, wykresy/statystyki (ulubione augmenty, przyczyna śmierci, średnia fala), historia dzienna; panel w menu.
- [ ] **20. Interaktywny samouczek (S/M)** — krótkie prowadzenie krok po kroku (ruch → zjedz kropkę → kulka energii → zjedz ducha → Szał → wybór augmentu), pomijalny, uruchamiany z menu/pierwszego startu, nakładka z podświetleniem.

### UX, oprawa, dostępność

- [ ] **21. Ustawienia (M)** — panel: osobne suwaki muzyki i SFX, ograniczenie efektów (reduce motion/flashes), wybór języka PL/EN (pełne tłumaczenie UI lub co najmniej kluczowych tekstów — decyzja niżej), remap klawiszy (ruch, Szał, zdolności), zapis w save.
- [ ] **22. Wsparcie pada (Gamepad API) + wibracje (S/M)** — czytanie gałki/krzyżaka, przyciski A/B/X/Y, start; wibracje `navigator.vibrate` na telefonie (opcja w ustawieniach).
- [ ] **23. Karta wyniku PNG (S)** — generowanie plakatu z wynikiem, falą, augmentami i seedem na offscreen canvas + pobranie (`a.download`).
- [ ] **24. PWA (S/M)** — `manifest.webmanifest`, ikony PNG/SVG, service worker cache'ujący statyczne pliki (rejestrowany tylko na http/https, offline fallback), meta theme-color; musi działać na GitHub Pages i nie psuć offline HTML.
- [ ] **25. Dostępność (M)** — wysoki kontrast (klasa/opcja), większa czcionka HUD, pełna obsługa klawiatury (focus trap w overlayach), lepsze `aria-label`/live region, respekcja `prefers-reduced-motion` i opcji z ustawień.
- [ ] **26. Bogatsze audio (S/M)** — motyw bossa, muzyka zależna od zagrożenia/biomu, opcja „tylko SFX” (muzyka ON/OFF), balans głośności; to część dużego audio-overhaul (sekcja 6 AGENTS.md). **PRIORYTET użytkownika.**

### Techniczne / porządkowe

- [ ] **27. CI (GitHub Actions) (S)** — workflow `.github/workflows/ci.yml`: Node 20/22, `npm test`, kontrola aktualności offline (build w pamięci lub `npm run offline` + `git diff --exit-code`), upload artefaktu.
- [ ] **28. Eksport/import zapisu i ustawień (JSON) (S)** — pobranie pliku JSON, wczytanie z walidacją, reset; w ustawieniach.
- [ ] **29. Testy e2e w przeglądarce (M)** — skrypt e2e (CDP, zero zależności lub opcjonalny) w `tools/e2e.mjs` z własnym serwerem testowym, sprawdzający start, draft, sklep, pauzę, ustawienia, PWA/offline; udokumentowany w README; uruchamialny lokalnie (i w CI jeśli przeglądarka dostępna).

## Decyzje i kontrakty (dopisz po wdrożeniu)

- **Tryby gry:** `game.mode` = `'roguelite' | 'classic' | 'daily' | 'bossrush'`; seed w `game.seed`; `new Game({ rng, seed, mode, ascension, character })`. Domyślne wartości muszą zachować 100% zgodności z testami v1.0 (tryb roguelite, brak seeda).
- **Zapis (localStorage `neon-chomp-save-v1`):** nowe pola dodawane z domyślnymi wartościami; `loadSave()` normalizuje typy. Planowane: `settings`, `achievements`, `bestAscension`, `daily`, `history`, `classicTop`, `tutorialDone`, `character`, `unlockedCharacters`, `lastReplay`.
- **Eventy silnika (dopisywać):** planowane `shopPurchase`, `tokenGain`, `contractComplete`, `contractFailed`, `curseGain`, `pactTaken`, `abilityUsed`, `abilityCharged`, `bossPhase`, `ghostSplit`, `evolutionGained`, `ascensionStart`, `replayEnd` itd. — każdy nowy event obsłuż w `processEvents()`.
- **Nowe moduły (plan):** `src/meta.js` (osiągnięcia, postacie, sklep — czyste funkcje), `src/modes.js` (seed/hash, daily, ascension, klasyk, boss rush), `src/replay.js`, `src/contracts.js`, `src/hazards.js`, `src/shop.js`, `src/i18n.js`, `src/gamepad.js`, `src/sharecard.js`, `src/pwa.js`. Łączna liczba modułów w bundlu offline musi być aktualizowana w `tests/offline.test.mjs`.

## Kolejność prac (rekomendowana)

1. **Fundamenty 1.1:** `AGENTS.md`/`ROADMAP.md`, Git, wersja 1.1.0 w `package.json`, readability kart + boss frightened (szybkie, widoczne).
2. **Audio overhaul** (priorytet użytkownika; osobny duży krok, testy audio).
3. **Rdzeń silnika:** tryby/seedy/ascension/postacie/klątwy/kontrakty/sklep/umiejętności/nowe duchy/bossy/mutatory/hazardy/ewolucje (moduły + engine + testy).
4. **Warstwa UI:** menu trybów, ustawienia, sklep, pakt, osiągnięcia, statystyki, samouczek, gamepad, karta PNG, eksport/import.
5. **PWA + CI + e2e**, README, `npm run offline`, wersja 1.1.0, tag + release.

## Ryzyka / uwagi

- Rozmiar `main.js` i `engine.js` jest już spory — nową logikę trzymaj w osobnych modułach i tylko wpinaj w istniejące punkty.
- `tests/ui-contract.test.mjs` sprawdza m.in. zgodność ID w `index.html` ↔ `main.js`, ikony, fonty, nawiasy CSS. Każda nowa sekcja HTML wymaga wpisu w `E` w `main.js` lub odpowiedniego dostosowania testu.
- `tests/offline.test.mjs` ma zaszyte `modules === 18` — zaktualizuj przy dodawaniu modułów.
- `neon-chomp-offline.html` rośnie z każdym nowym kodem; nie wstawiaj go ręcznie — generuj `npm run offline`.
- Nie dodawaj zależności; GitHub Actions ma tylko `actions/checkout` i `actions/setup-node`.
- Token GitHub jest w Windows Credential Manager; do pushy użyj skryptu z `%TEMP%` (nie zapisuj tokenu w repo).
