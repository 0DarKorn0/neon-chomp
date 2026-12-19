# NEON CHOMP

Neonowy roguelite inspirowany klasycznym Pac-Manem — w wersji **1.7.1** („Kapsuły w Nowych Realiach” — **znacznik wersji w ustawieniach**, **własny kolor i wygląd każdej z 6 kapsuł**, kapsuły w trybach Precyzja i Zen, Ascension w Precyzji, kompensata Klasyka, darmowy przerzut Kolekcjonera, podłoga cen w automacie i kara Widma): **6 trybów gry** (Roguelite, Klasyczny Arcade, Dzienny Bieg, Boss Rush, Precyzja, Zen), **191 kart w katalogu** (140 augmentów + 29 ewolucji + 8 Przeciążeń + 14 mocy aktywnych), **78 synergii** (66 par + 12 trio), **proceduralne labirynty** w biegach z seedem, **6 światów** (w tym Stopiony Reaktor z bramami laserowymi), **16 Zakłóceń**, **18 duchów** (w tym 4 bossy i 2 mini-bossy), **hazardy planszy**, **wydarzenia między falami**, **automat między falami** (6 pozycji), **pakt klątwa za legendę** (9 klątw + 3 elitarne), **14 draftowalnych mocy w 2 slotach + 10 kombosów**, **9 kontraktów fal**, **zapis i wznowienie biegu w środku fali**, **progresywny Ascension 0–10** z ekranem zwycięstwa po 12. fali, **24 osiągnięcia + 3 rotujące misje**, **Iskry i Szata Neonów** (18 kosmetyków), **6 kapsuł startowych z mistrzostwem**, **statystyki per tryb i kapsuła + Kodeks**, **samouczek**, **powtórki**, **karta wyniku PNG**, **PWA** i pełne **PL/EN**. Gra nie ma ostatniej fali.

Całość działa w czystym JavaScripcie (ES modules + Canvas 2D + Web Audio), **bez żadnych zależności runtime** i bez build-stepu. Oprawa to autorski styl **riso-arcade'owego plakatu na CRT-owym automacie**: atramentowe tło z półtonami i ziarnem, kremowe karty z twardym cieniem, jaskrawe plamy czerwieni, cyjanu, żółci i magenty oraz fonty Bungee / Saira Condensed / Space Mono.

## Uruchomienie

### Najprościej: jeden plik offline (bez serwera, Node i internetu)

**`neon-chomp-offline.html`** (ok. 1,5 MB) to cała gra w jednym pliku — skrypty, style, fonty i ikona są w nim osadzone. Skopiuj go na pendrive, wyślij mailem / przez komunikator albo wrzuć do chmury i otwórz dwuklikiem w przeglądarce (na komputerze lub Androidzie). Działa z `file://`, bez serwera, instalacji programów i połączenia z siecią — bez żadnych requestów sieciowych. Na iPhone lokalne pliki HTML bywają uciążliwe — tam najpewniejszy jest hosting z sekcji niżej (albo `neon-chomp-offline.html` wrzucony na dowolny darmowy hosting).

Po zmianach w kodzie odświeżysz plik poleceniem `npm run offline` (`node tools/build-offline.mjs`).

### Ze źródeł: serwer lokalny, LAN lub hosting

Wymagania: Node.js 18+ (serwer statyczny i testy) oraz nowoczesna przeglądarka. Gra nie wymaga `npm install` ani build-stepu.

```bash
cd neon-chomp
npm start
# otwórz http://localhost:4173
```

Alternatywnie na Windows: kliknij dwukrotnie `start.cmd`. Inny port: `npm start -- --port 8080` (lub `PORT=8080 npm start`; w PowerShell: `$env:PORT=8080; npm start`). Serwer `server.mjs` to mały, bezpieczny serwer plików statycznych bez zależności.

### Telefon lub inny komputer

- **Jeden plik offline:** skopiuj `neon-chomp-offline.html` na telefon / inny komputer i otwórz w przeglądarce (patrz wyżej) — bez żadnych serwerów i programów.
- **Ta sama sieć Wi-Fi:** na komputerze uruchom `npm run lan` (na Windows możesz też kliknąć dwukrotnie `start-lan.cmd`). Serwer wypisze adresy w stylu `http://192.168.1.42:4173` — wpisz taki adres w przeglądarce telefonu lub drugiego komputera. Oba urządzenia muszą być w tej samej sieci Wi-Fi, a przy pierwszym uruchomieniu zezwól Node.js w zaporze systemowej (sieć prywatna). Komputer z serwerem musi pozostać włączony.
- **Kopia na innym komputerze:** skopiuj cały folder `neon-chomp`. Na miejscu odpal `npm start` / `start.cmd` (z Node 18+) albo bez Node: `python -m http.server 4173` (Python 3) i otwórz `http://localhost:4173`. Do samej gry wystarczą `index.html`, `src/`, `assets/`, `sw.js` i `manifest.webmanifest`; `server.mjs`, `package.json`, `start*.cmd` ułatwiają start, a `tests/` i `tools/` można pominąć.
- **Publiczny link (telefon poza domem, każdy komputer):** gra to zwykłe pliki statyczne — wrzuć folder na darmowy hosting: Netlify Drop (przeciągnij folder `neon-chomp` na https://app.netlify.com/drop), Cloudflare Pages, GitHub Pages lub itch.io (ZIP z `index.html` w środku, opcja „This file will be played in the browser”). Dostajesz adres HTTPS działający wszędzie; rekordy zapisują się osobno w każdej przeglądarce (`localStorage`). Na `http://localhost` / `https://` gra jest też **PWA**: rejestruje service worker, cache'uje powłokę (68 pozycji: 67 plików wersjonowanych per-plik + nawigacja) i pozwala dodać ją do ekranu głównego.

> Nie otwieraj `index.html` dwuklikiem (`file://`) — przeglądarki blokują wtedy zewnętrzne moduły ES i fonty. Do otwierania z dysku służy `neon-chomp-offline.html`; `index.html` wymaga `http://` lub `https://`. PWA (manifest, ikony dotykowe, service worker) ładuje się wyłącznie na `http:`/`https:` — plik offline pozostaje w 100% samowystarczalny i nie wykonuje żadnych żądań sieciowych.

## Co nowego w wersji 1.7.1

Wydanie „Kapsuły w Nowych Realiach”: znacznik aktualnej wersji w ustawieniach, dostosowanie 6 kapsuł startowych do trybów Precyzja/Zen, Ascension i systemów z 1.6.0/1.7.0 oraz indywidualny wygląd i kolor każdej kapsuły.

1. **Znacznik wersji w ustawieniach** — stopka panelu ustawień (`#settingsVersion`) pokazuje numer wersji gry czytany wprost z `PWA_CACHE_NAME` (obecnie `v1.7.1`), więc zawsze zgadza się z wydaniem.
2. **Kapsuły w Precyzji i Zen + Ascension w Precyzji** — kapsuły startowe działają w trybach `roguelite`, `daily`, `precision` i `zen` (nadal są ignorowane w Klasycznym Arcade i Boss Rush); tryb Precyzja obsługuje progresywny Ascension 0–10, a snapshoty przywracają kapsułę, Ascension i planszę z seeda.
3. **Kompensata Klasyka w Precyzji** — w Precyzji (gdzie tarcze są wyłączone) kapsuła Klasyk daje **+0,8 s nietykalności na starcie fali** zamiast startowej tarczy; kontrakty `noShieldBreak` nie są tam oferowane.
4. **Poprawki kapsuł i automatu** — Kolekcjoner może użyć okresowego darmowego przerzutu (`draftFreeReroll`) także po wykorzystaniu zwykłego darmowego przerzutu (przycisk nie jest błędnie wyłączany), ceny w automacie są zaokrąglane w dół z podłogą 1 żetonu (`Math.floor`), a Widmo połowi karę do czasu trwania Szału w Zakłóceniu `frenzyStorm` (−0,15 → −0,075), zachowując pełny bonus +0,3 do ładowania Szału.
5. **Własny wygląd i kolory 6 kapsuł** — każda kapsuła ma odrębną paletę (`look`) i płaski motyw rysowany na Pac-Manie (zero `shadowBlur`): Klasyk (żółć, podąża za paletą kosmetyczną), Głodny (pomarańcz, szersza paszcza), Inżynier (cyjan, antena z żółtą żarówką), Widmo (fiolet, półprzezroczyste ciało i duszki), Kolekcjoner (róż, krążące romby), Alchemik (mięta, krążące trójkąty). Kolory kapsuły wpływają też na poświatę, gradient ciała i ślad.

Stan wydania: **272 testy** (`npm test`) w 17 plikach, **15/15 e2e**, **6/6 viewportów** w `npm run visual`, offline `neon-chomp-offline.html` z 40 modułami (1802 KB), cache PWA `neon-chomp-v1.7.1`.

## Co nowego w wersji 1.7.0

Wydanie „Żywy Labirynt i Dostępność”: zdarzenia śród-falowe (`Złoty Kurier`, `Strefa Przeciążenia 2×`), telegraf fazy 2 bossa z podpisowym twistem, paski pancerza nad bossem, tryb daltonizmu (`Okabe-Ito` + znaczniki kształtów), skala UI (`90% / 100% / 115%`), pre-baked akcenty architektoniczne biomów w `staticLayer`, pasek 6 trybów w jednym rzędzie oraz przyciski `KONTYNUUJ` + `ROZPOCZNIJ GRĘ` obok siebie.

Stan wydania: **264 testy** (`npm test`) w 16 plikach, **15/15 e2e**, **6/6 viewportów** w `npm run visual`, offline `neon-chomp-offline.html` z 40 modułami (1795 KB), cache PWA `neon-chomp-v1.7.0`.

## Co nowego w wersji 1.6.0

Wydanie „Synergie Mocy i Nowe Tryby”: poprawka błędu pancerza bossów, 10 podwójnych kombosów mocy, 2 nowe tryby gry (`Precyzja` i `Zen`), medale wyzwań tygodniowych oraz dopieszczony balans 14 mocy i 6 kapsuł.

1. **Poprawka błędu 1-shotowania bossów** — po zbiciu płyty pancerza boss zyskuje krótką nietykalność (`hitCooldown = 0.85 s`) i odskok, więc każda płyta wymaga osobnego trafienia i fazy 2–3 przebiegają zgodnie z planem.
2. **10 podwójnych kombosów mocy (`POWER_COMBOS`)** — konkretne pary mocy w 2 slotach odpalają bonusowe efekty (`baitTrap`, `prismVortex`, `shadowStrike`, `rammingGuard`, `shatterBlast`, `gildedVacuum`, `mirageRecall`, `cycloneSprint`, `overdriveFury`, `photonDash`), widoczne w HUD (`#uiPowerCombo`) i jako podgląd `KOMBO MOCY` w drafcie.
3. **2 nowe tryby gry (razem 6, siatka 3×2)** — **Precyzja** (1 życie, zero tarcz, bez dodatkowych żyć, +10% prędkości, Iskry ×1,35) oraz **Zen** (bez śmierci — dotknięcie ducha odsyła go do domu i daje 1,2 s spokoju, Iskry ×0,5).
4. **Medale wyzwań tygodniowych i balans** — progi `5k` (Brąz) / `15k` (Srebro) / `30k` (Złoto) zapisywane w `save.weekly` i widoczne w statystykach, podpowiedź presetu na `TYDZIEŃ`, szybsze cooldowny mocy taktycznych (16–20 s), limity anty-nadużyciom (`surge`, `vacuum`, `midas`) oraz wzmocnione kapsuły `Klasyk` i `Głodny`.

Stan wydania: **15/15 e2e** (`npm run e2e`), **6/6 viewportów** w testach wizualnych (`npm run visual`), offline `neon-chomp-offline.html` z 40 modułami (1775 KB), cache PWA `neon-chomp-v1.6.0`.

## Co nowego w wersji 1.5.0

Wydanie „Mistrz Labiryntu”: przebudowa generatora labiryntów proceduralnych na styl **Polyomino** (Shaun LeBron), pogłębienie synergii i wydarzeń roguelite, rozbudowana retencja z Kodeksem i kosmetykami w grze oraz poprawki stabilności i układu menu.

1. **Generator labiryntów Polyomino (`src/maze.js`)** — zamiast szerokich prostokątnych pasm, generator łączy wielokąty (L/J/T/S/Z/U) z wąskich kolumn 2–3-kratkowych (4/5/6 kolumn na połowę planszy), zachowując limit litych bloków ścian (`maxSlab = 10`), wnęki boczne tunelu i wybór Best-of-5 dla 5 archetypów. Na 150 sprawdzonych planszach (50 seedów × 3 rozmiary): 0 błędów, 0 ślepych zaułków, 0 pojedynczych filarów 1×1, 0 cienkich pasków 1-kratkowych, `8,29 ms/planszę`.
2. **Głębia roguelite (`src/upgrades.js`, `src/events.js`, `src/contracts.js`, `src/shop.js`)** — inteligentniejsze wagi draftu (3,4× za domknięcie pary/tria, 1,7× za postęp tria, 1,3× za top-2 tagi), podpięte wszystkie 6 statystyk zdolności, **7 nowych ewolucji** (22 → **29**, pełne pokrycie 12 triów), **8 nowych par synergii** (56 → **64**), **4 nowe wydarzenia** (3 → **7**: Kuźnia Neonów, Kasyno Widm, Szczelina Czasu, Wędrowny Handlarz), **2 nowe kontrakty** (7 → **9**: `abilityMaster`, `goldenRush`, deterministyczne z seeda), nowa pozycja w automacie (*Doładowanie*, 5 → **6**) i zdarzenie `nearMiss` (+25 pkt, +4 Pulsu).
3. **Retencja, kapsuły, Kodeks i kosmetyki (`src/meta.js`, `src/cosmetics.js`, `src/renderer.js`, `src/ui/retention-view.js`)** — passa dzienna (`computeDailyStreak`), historia tygodniowa (`save.weekly`), `bestTime` w statystykach, **Kodeks** (`save.codex`), **2 nowe kapsuły startowe** (4 → **6**: Kolekcjoner i Alchemik), **4 nowe osiągnięcia** (20 → **24**, **640 Iskier**) z paskami postępu, **Ślady Pac-Mana** i palety renderowane na planszy (4 kategorie / **18 kosmetyków**), hitstop, cele po biegu i przycisk powtórzenia seeda (`#btnRetrySeed`).
4. **Determinizm i layout** — naprawiono przywracanie numerycznego `rngState` w `Game.loadSnapshot()`, dopasowano układ 3×2 kapsuł w menu (`src/styles.css`) dla wszystkich 6 desktopowych viewportów (1024×768–2560×1440).
5. **Szlify po feedbacku graczy** — krótsze, czyste pogłosy i delay wyrównany do siatki w `src/audio.js` (IR −77% długości, suche bębny/bas, usunięty szum w tle), optymalizacja wydajności w `src/renderer.js`/`src/fx.js`/`src/main.js`/`src/styles.css` (Layout −60…−87%, 0 klatek >20 ms na Fali 1), przyjazna startowa arena **24×25** na Fali 1 (Roguelite Asc 0 z seedem: 3 duchy, wolniejsze tempo, gotowy Dash) oraz panel **3 mocy pod wskaźnikiem Szału** na PC ze skrótami `Shift`/`1`–`3` i podpowiedziami na Fali 1.
6. **Balans, synergie i retencja** — **78 synergii** (66 par + 12 triów, mniej sierot: 54 → 26), **Build-Focus Slot** w drafcie, podgląd synergii/ewolucji na kartach (`getCardSynergyPreview`) i świętowanie `synergyActivated`, miękki limit prędkości duchów (`<= 10.8`) i podłoga Mocy (`>= 2.8 s`) na Ascension 6–10, **3 rotujące misje biegowe** (`BOUNTY_DEFS`, 25–40✦), mistrzostwo kapsuł (`★`/`A{n}`), interaktywna siatka Kodeksu (Bossy/Klątwy/Ewolucje z sylwetkami `???`) oraz dodatkowe Iskry w trybie Endless (`lv ≥ 16/20/24`).

7. **System 14 aktywnych mocy w 2 slotach z draftu (`src/abilities.js`, `src/upgrades.js`, `src/engine.js`, `src/renderer.js`)** — wbudowany Szał (`Space`) bez zmian; zamiast 3 stałych zdolności masz **2 otwarte sloty mocy** (start `0/2` dla łagodnej Fali 1; Inżynier i Boss Rush startują z 1 losową mocą) oraz **14 draftowalnych kart mocy** (`dash`, `blink`, `recall`, `sprint`, `bomb`, `freeze`, `decoy`, `aegis`, `fury`, `beam`, `gravity`, `vacuum`, `midas`, `surge`), ulepszanych w biegu (`I → II → III`) i podmienianych przy pełnych slotach `2/2`, z gwarancją karty mocy w drafcie Fali 1 oraz nowymi efektami graficznymi (`decoy`, `gravity`, `beam`, `aegis`).

Stan wydania: **254 testy** (`npm test`) w 15 plikach, **15/15 e2e** (`npm run e2e`), **6/6 viewportów** w testach wizualnych (`npm run visual`), offline `neon-chomp-offline.html` z 40 modułami (1758 KB), cache PWA `neon-chomp-v1.5.0`.

## Co nowego w wersji 1.4.1

> Sekcja historyczna — liczby (230 testów, `neon-chomp-v1.4.1`) dotyczą wydania 1.4.1.

Poprawka generatora labiryntów proceduralnych (`src/maze.js`): poprzednia wersja robiła tunele szersze niż jedna kratka i „pomieszczenia”, a przy okazji miała martwe dolne rzędy planszy. Nowy generator pracuje według twardych, egzekwowanych zasad (walidator `validateProceduralMaze`, ponawianie budowy z solonym seedem do skutku). Przy okazji naprawiono renderer: cache warstw ścian nie uwzględniał konkretnej planszy (klucz tylko biome+rozmiar), więc ściany statycznej planszy z menu rysowały się pod peletami i hitboxami planszy proceduralnej — wszystko wyglądało na „rozjechane” i Pac-Man z duchami sprawiali wrażenie chodzenia w murze.

1. **Tunele mają dokładnie jedną kratkę szerokości** — linie korytarzy są zawsze co najmniej 2 kratki od siebie, więc nie powstaje żaden blok 2×2 otwarty poza wnętrzem domu duchów; nie ma już „plazów” ani szerokich łączników przy domu.
2. **Do każdego peletu da się dojść** — cała sieć korytarzy (poza wnętrzem domu duchów, do którego duchy wchodzą skryptowo) jest jednym spójnym obszarem osiągalnym ze startu Pac-Mana; wyjście domu i miejsce owocu też są osiągalne. Środek Pac-Mana i duchów nigdy nie wchodzi w komórkę ściany (ruch na sztywno sprawdza docelową kratkę).
3. **Budżet peletów zależy od wielkości planszy** (łącznie z 4 kulkami energii): 28×31 → 270–365, 34×37 → 400–530, 40×43 → 555–735. Zakresy się nie nakładają, więc większa plansza ma zawsze więcej peletów niż mniejsza. Pelety wypełniają każdy korytarz do pełna (jak na planszach ręcznych) — budżet steruje długością korytarzy, nie pustymi dziurami w tunelach.
4. **Dokładnie jeden tunel teleportujący** — rząd tunelu przebija obie boczne granice (wejście z lewej wyrzuca po prawej); pozostałe granice są pełnymi murami.
5. **Wysoka grywalność** — symetria lustrzana, wymuszona pętla obwodowa i dodatkowe pętle (braid), naprawa ślepych zaułków (limit 10/14/18 zależnie od rozmiaru), cztery symetryczne kulki energii w zewnętrznych pasach oraz brak wielkich litych bloków muru (każda komórka ściany leży w odległości ≤2 kratek od jakiegoś korytarza); plansza jest deterministyczna dla pary (seed, fala).

Stan wydania: **230 testów** (`npm test`) w 13 plikach, **15/15 e2e** (`npm run e2e`), **6/6 viewportów** w testach wizualnych (`npm run visual`), offline `neon-chomp-offline.html` z 39 modułami, cache PWA `neon-chomp-v1.4.1`.

## Co nowego w wersji 1.4.0

> Sekcja historyczna — liczby (228 testów, `neon-chomp-v1.4.0`) dotyczą wydania 1.4.0.

Wydanie „Oprawa dźwiękowa”: wszystkie 8 utworów i 41 SFX zostały przebudowane w `src/audio.js` (nadal zero plików audio, zero zależności, wszystko proceduralnie w Web Audio) tak, by muzyka miała wyrazisty charakter każdego biomu i nie męczyła po dłuższym słuchaniu.

1. **Sześć autorskich kierunków muzycznych zamiast jednego szablonu** — **A. Neon Noir Groove** (`harbor`, 92 BPM, swing 0,16; EP/Rhodes, finger bas, smyczki, róg), **B. Italo Synth-Funk** (`sunset`, 114 BPM, swing 0,04; dzwonki FM, dęciaki, dyskotekowy bas) oraz w świetlistej wersji `cathedral` (110 BPM; dzwonki, szkło, plucki), **C. Lo-fi Arcade Chillhop** (`menu`, 88 BPM, swing 0,22; EP, wibrafon, finger bas, winylowy crackle), **D. Deep Electro Warehouse** (`toxic`, 122 BPM, swing 0,03; stalowy bas, acidowe stabs) oraz w napiętszej odmianie `reactor` (126 BPM; stalowy bas, dęciaki w sekcji B), **E. Dark Cinematic Synth** (`void`, 80 BPM, 12 taktów; dron, dzwony, róg, smyczki, air), **F. Boss Breakbeat Funk** (`boss`, 128 BPM, swing 0,02; synkopowany bas, pluck, brass lead, tomy). Każdy utwór ma unikalne tempo, progresję, własne voicingi i sekcje A/B.
2. **Nowy kompilator utworów i bogatsze barwy** — aranżacje buduje `SongBuilder` (`kick`, `snare`, `clap`, `hat`, `shaker`, `rim`, `tom`, `metal`, `epiano`, `bell`, `bass`, `pad`, `pluck`, `lead`, `stab`, `drone`, `swell`, `duck`, `crackle`, `air`) i kompiluje do 12–16-taktowych pętli z eventami per krok (`{ kind, at, ... }`, 16. nuta, humanizacja i swing deterministyczne przez `hash01`). Nowe głosy: EP/Rhodes FM, wibrafon i dzwony FM, smyczki z chorusem, dęciaki, róg, basy `finger`/`octave`/`pulse`/`acid`/`sub`/`funk`/`round` z glide, leady `noir`/`horn`/`soft`/`saw`/`brass`/`flute`/`chip`/`glow`. Nowe jakości akordów (`dom9`, `min11`, `sus2`, `add9`, `min6`, `dom7b9`, `min7b5`, `dom7s11`, `six`, `maj7s11`, `dim`) i `voicing()`.
3. **Mikser z prawdziwym miksem** — instrumenty i wysyłki wchodzą do `musicMix` → kompresor per utwór (`musicComp`, własne progi i proporcje) → kompensacja głośności (`musicTrim`, `TRACK_TRIM`) → sidechain pump (`musicPump`, podłoga 0,58) → `musicGain` → `master` → limiter → wyjście; SFX mają osobną szynę `sfxBus` → `sfxGain` → `master`. Reverb to konwolucyjny impuls generowany proceduralnie i cache'owany per utwór (`reverbIRs`), delay to dwie sprzężone linie (3 i 4,5 szesnastki, feedback 0,34/0,28, dolnoprzepustowe filtry, panorama L/R); zmiana utworu podmienia impuls, czasy, filtry i poziomy. 41 SFX-ów zachowuje dotychczasowe API i miękkie warstwowe brzmienie.
4. **Warstwa Szału** — `setFrenzy(true)` dokłada na dowolny utwór ciche haty co krok, otwarte haty, ghost clap/snare, mocniejszy pump, oktawowe echa leadów/dzwonków/plucków, offtowowy bas oktawowy i podbija feedback oraz wet obu linii delay.
5. **Kontrakty i testy** — `TRACK_IDS`, `validateTracks`, `AUDIO_LIMITS`, `DEFAULT_VOLUMES` i pojedyncze `new AudioContext()` w `ensure()` bez zmian; `tests/audio.test.mjs` rozszerzono do 15 testów (formy 12/16 taktów, zdarzenia per krok i offsety, głosy, limity gainów, sekcje A/B, wypełnienia, tekstury, ducki, determinizm, mikser, Node-safe, 41 SFX). QA w Chromium: wszystkie 8 utworów (także Szał i przełączanie w locie) bez błędów konsoli, RMS po limiterze ok. −15,3…−13,5 dB, szczyty poniżej −2,2 dB (bez clippingu).

Stan wydania: **228 testów** (`npm test`) w 13 plikach, **15/15 e2e** (`npm run e2e`), **6/6 viewportów** w testach wizualnych (`npm run visual`), offline `neon-chomp-offline.html` z 39 modułami, cache PWA `neon-chomp-v1.4.0`.

## Co nowego w wersji 1.3.0

> Sekcja historyczna — liczby (226 testów, `neon-chomp-v1.3.0`) dotyczą wydania 1.3.0.

Wydanie „Fala Rozwoju”: proceduralne labirynty, progresywny Ascension z ekranem zwycięstwa, remont płaskich augmentów oraz nowe synergie, ewolucje i 8 autorskich augmentów.

1. **Progresywny Ascension 0–10 i ekran zwycięstwa** — po ukończeniu 12. fali (2 pełne cykle, finał z Władcą Popiołu) pojawia się ekran zwycięstwa ze statystykami biegu i wyborem: **Kontynuuj bez końca** (bieg trwa dalej, kolejne fale i cykle) albo **Zakończ bieg** (wynik z oznaczeniem zwycięstwa). Wygrana w Roguelite odblokowuje następny poziom Ascension (`ascensionUnlocked` w save, 0–10, migracja ze `bestAscension`), a wybór poziomu w menu to teraz zestaw 11 przycisków (`role="radiogroup"`) z podglądem szczegółów po najechaniu, fokusie lub dotknięciu (nawigacja strzałkami; zablokowane poziomy pokazują wymaganie). Daily, Classic i Boss Rush grają na Ascension 0.
2. **Proceduralne labirynty oparte na regułach** — w Roguelite i Daily każda fala buduje deterministyczny labirynt z seeda biegu i numeru fali: symetryczny szkielet, dom duchów, tunel, start Pac-Mana, kulki energii i wariantowe pierścienie zewnętrzne na większych planszach, w pełni zgodne z hazardami, mutatorami i rendererem. Klasyczna plansza i Boss Rush pozostają bez zmian.
3. **Remont 34 płaskich augmentów** — nudne „+X%” dostały wyzwalacze i nowe efekty (np. kryty dają przyspieszenie, magnes, Ładowanie zdolności i przedłużenie Szału, Puls z kamieni milowych, koniec Mocy ładuje Szał, łańcuch duchów daje punkty, a zabicie ducha w Szału zamraża pozostałe), z zachowaniem ID, ikon, rzadkości i zgodności zapisu; opisy PL/EN przepisane.
4. **Synergie i ewolucje** — 12 nowych par synergii i 6 nowych triów (razem **56 synergii**: 44 pary + 12 trio, w 75 augmentach) oraz **12 nowych ewolucji** odblokowywanych synergią (razem **22 ewolucje**): Osobliwość Nadmiaru, Władca Cieni, Złota Księga, Tron Długu, Ostatnia Wieczerza, Pryzmatyczna Supernowa, Lustrzany Monarcha, Sieć Mroku, Kaskadowy Rdzeń, Skarbiec Egidy, Korona z Krwi i Burza Żetonów.
5. **8 nowych augmentów (`src/augments/v13.js`)** — **Bank Pulsu** (nadmiar Pulsu ponad 100 zamienia się w tarcze: 1 za każde 25 Pulsu; Szał tylko ręcznie), **Fałszywy Cień** (co 3. Dash zostawia na 2 s nieruchomy cień przyciągający 2 najbliższe duchy), **Odsetki od Żetonów** (+1 żeton na koniec fali bez zakupów w automacie i +2, gdy falę zaczynałeś z co najmniej 6 żetonami), **Kredyt u Ducha** (raz na bieg pożyczasz w automacie 2 żetony; dług zabiera po 1 żetonie przez 3 kolejne fale), **Ostatni Kęs** (ostatnia kropka daje +150 Pulsu i 2 s nietykalności, a fala kończy się po 3 s), **Kaskada Kryształów** (kryształ zjedzony w trakcie Mocy zjada sąsiednie kropki w promieniu 1 kratki za sam Puls, bez punktów), **Umowa z Automatem** (raz na bieg dowolny zakup w automacie jest darmowy, ale następny pakt proponuje klątwę o poziom gorszą) i **Lustrzana Nagroda** (w Lustrzanym Labiryncie +25% punktów i +1 żeton za falę bez użycia Dasha). Katalog roguelite to teraz **170 kart**: 140 augmentów (44 zwykłe, 66 rzadkich, 24 epickie, 6 legendarnych) + 22 ewolucje + 8 Przeciążeń.
6. **Klątwy, balans i porządki** — 9 bazowych klątw paktu i 3 elitarne (**Żarłoczne Cienie**, **Zgaszona Moc**, **Pusty Szał**) proponowane tylko przez Umowę z Automatem (gdy wszystkie elitarne są już posiadane, pakt wraca do puli bazowej); nowe elementy sklepu (darmowy zakup, pożyczka, podsumowanie odsetek/długu w automatyczne), HUD i nakładki PL/EN, a także pełna sanitacja nowych pól snapshotu (bank Pulsu, cienie, dług, flagi umowy i nagród). `neon-chomp-offline.html` ma teraz **39 modułów** (ok. 1,5 MB), a cache PWA `neon-chomp-v1.3.0` — 67 pozycji (66 plików wersjonowanych per-plik).

Stan wydania: **226 testów** (`npm test`) w 13 plikach, **15/15 e2e** (`npm run e2e`), **6/6 viewportów** w testach wizualnych (`npm run visual`), offline `neon-chomp-offline.html` z 39 modułami, cache PWA `neon-chomp-v1.3.0`.

## Co nowego w wersji 1.2.0

> Sekcja historyczna — liczby (198 testów, 150 kart, 38 synergii, 38 modułów, `neon-chomp-v1.2.0`) dotyczą wydania 1.2.0. Aktualne wartości znajdziesz w sekcji 1.4.0 oraz w dalszej części README.

Wydanie „Neonowe kombinacje”: zapis biegu w środku fali, nowa treść roguelite, meta-progresja z Iskrami oraz porządki techniczne.

1. **Zapis i wznowienie biegu w środku fali** — pełny stan biegu (czas, wynik, fala, kapsuła, RNG, plansza, kropki, Pac-Man, duchy, hazardy, zdolności, stosy augmentów, klątwy, pakt, oferta wydarzenia, kontrakt, Zakłócenie, statystyki biegu) zapisuje się automatycznie w `localStorage` (`save.activeRun`) przy pauzie, wyjściu do menu i ukryciu karty przeglądarki. Po powrocie (nawet po zamknięciu i ponownym otwarciu karty) menu pokazuje **KONTYNUUJ** z trybem, falą, kapsułą i wynikiem; wznowienie przywraca dokładnie ten sam układ i zegar dzięki deterministycznemu `Game.serialize()` / `Game.loadSnapshot()`. Snapshot jest walidowany i czyszczony (uszkodzone lub nieznane pola nie wywalają gry), a nowy bieg albo game over go czyści. Za pierwsze wznowienie czeka osiągnięcie **Powrót do Gry** (+15 Iskier).
2. **24 nowe augmenty (`src/augments/v12.js`)** — oparte na wyzwalaczach i warunkach zamiast płaskich procentów: Bateria Kinetyczna, Smuga Magnesu, Deflektor, Dziesięcina Duchów, Procent Łańcucha, Lustrzany Lęk, Kryształowa Konserwa, Fasetowany Pęd, Pryzmatyczna Bateria, Fasetowany Nadmiar, Ostatnia Linia, Duchowa Tarcza, Echo Zdolności, Iskra Szału, Zryw, Zapasowy Zryw, Powtórka Mocy, Krytyczny Kondensator, Złota Pieczęć, Kamienie Milowe, Uczta na Bossie, Lojalność Automatu, Ciężka Obecność i Słodka Zemsta. Katalog roguelite to teraz **150 kart**: 132 augmenty (44 zwykłe, 62 rzadkie, 21 epickich, 5 legendarnych) + 10 ewolucji + 8 Przeciążeń.
3. **4 nowe ewolucje i 4 nowe synergie par** — Pętla Kinetyczna (Bateria Kinetyczna + Pryzmatyczna Bateria) odblokowuje **Silnik Wieczny**, Szklana Wola (Ostatnia Linia + Słodka Zemsta) → **Nieugięta Wola**, Mroźny Skarbiec (Kryształowa Konserwa + Pryzmatyczna Bateria) → **Wieczny Kryształ**, Łowiecki Instynkt (Ciężka Obecność + Procent Łańcucha) → **Szczytowy Drapieżnik**. Razem **10 ewolucji** i **38 synergii** (32 pary + 6 trio), w synergiach bierze udział 58 augmentów.
4. **6. świat: Stopiony Reaktor (`reactor`)** — nowy biom od 6. fali z własną paletą, ścianami, muzyką i nowym hazardem: **bramy laserowe** (`laser`, cykl 3,6 s: 2,0 s aktywne i 1,6 s bezpieczne z ostrzeżeniem przed odpaleniem). Laser pojawia się od 9. fali (po dwa typy hazardów naraz), a rotacja hazardów wygląda tak: 5. taśmy, 6. lód, 7. portale, 8. drzwi, 9. laser + taśmy, 10. taśmy + lód, 12. portale + drzwi. Pełny cykl to teraz **6 fal** (bonus cyklu `1000 + 250 × cykl` na 6., 12., 18. fali), a bossy z co 4. fali rotują po kolei przez wszystkie cztery warianty.
5. **3 nowe klątwy paktu** — **Puste Kieszenie** (żetony z nagród i kontraktów o połowę mniejsze, zaokrąglane w górę), **Tępe Krawędzie** (zdolności ładują się o 25% wolniej) i **Kruche Kryształy** (kryształy zostają na planszy o 1,5 s krócej); razem **9 klątw**.
6. **Wydarzenia między falami** — po każdej 3. ukończonej fali (3, 6, 9…) **przed** draftem otwiera się nakładka wydarzenia z 3 opcjami:
   - **Ołtarz Przekleństw** — *Dotknij ołtarza*: losowa klątwa, ale +3 żetony i +250 pkt; *Złóż 2 żetony*: +700 pkt, +25% ładunku zdolności i +15 Pulsu; *Odwróć się*: +100 pkt.
   - **Zakład o Życie** — *Postaw życie*: 50% +1 życie (do limitu) i +600 pkt, 50% −1 życie (nigdy ostatnie); *Postaw 2 żetony*: +1 tarcza, +20 Pulsu i +300 pkt; *Nie ryzykuj*: +100 pkt.
   - **Kapliczka** — *Pomodl się*: +1 tarcza i +15 Pulsu; *Medytuj*: pełny ładunek wszystkich zdolności i +200 pkt; *Złóż dziesięcinę*: −1 życie (nigdy ostatnie) za +3 żetony i +300 pkt.

   Opcje z kosztem są nieaktywne, gdy brakuje żetonów albo zostałoby 0 żyć; wybór działa kliknięciem lub klawiszami `1`–`3` (`Esc` = bezpieczne wyjście, gdy jest dostępne). Po wyborze gra wraca do normalnego draftu augmentów. Wydarzenia mają własne osiągnięcie **Trzy Znaki** i są częścią zapisu biegu.
7. **Szata Neonów (sklep kosmetyczny) za Iskry** — nowa waluta **Iskry**: za ukończony bieg (`wynik / 500 + fala + 4 × bossy + 5 × ascension`, mnożniki: Daily ×1,25, Boss Rush ×1,1, Classic ×0,75) oraz jednorazowo za osiągnięcia (20 trofeów = 500 Iskier). W menu **SZATA NEONÓW** (14 pozycji): 6 palet (Klasyczny Neon, Żar Popiołu, Miętowy Prąd, Orchidea, Burza Słoneczna, Głębia), 4 ramki planszy (Standardowa, Złocona, Obwód, Pustka) i 4 motywy gabinetu (Nocny Posterunek, Zachód, Szklarnia, Reaktor); 11 płatnych pozycji kosztuje łącznie 1145 Iskier. Kupno i zakładanie jednym kliknięciem, podgląd kolorów, blokada przy braku Iskier (`BRAKUJE N ✦`), zapis w `save.ownedCosmetics` / `save.equipped`, motyw działa natychmiast przez zmienne CSS.
8. **20 osiągnięć i statystyki per tryb oraz per kapsuła** — nowe trofea: **Powrót do Gry** (wznowienie zapisu), **Serce Reaktora** (dotarcie do 6. fali), **Trzy Znaki** (3 wydarzenia w jednym biegu), **Piąty Krąg** (pełny cykl na Ascension ≥ 5), **Wyniesiony** (pełny cykl na Ascension ≥ 1) i zaktualizowane **Podróżnik Sześciu Światów** oraz **Zdobywca Pętli** (cykl = 6 fal). Każde osiągnięcie wypłaca Iskry (łącznie 500). Dziennik statystyk pokazuje dodatkowo osobną tabelę dla każdego trybu (`modeStats`) i każdej kapsuły (`charStats`): biegi, najlepszy wynik, najlepsza fala, średni wynik, czas, bossy i żetony.
9. **Porządki techniczne** — `main.js` odchudzony o 5 czystych modułów `src/ui/*.js` (`format.js`, `tutorial.js`, `event-view.js`, `cosmetics-view.js`, `stats-view.js`, bez DOM, testowane w Node); **per-plikowe wersjonowanie cache** w service workerze (`PWA_ASSET_VERSIONS` w `src/pwa.js`, 65 plików z hashem `?v=…` w osobnym cache `neon-chomp-v1.2.0-files`, narzędzie `npm run pwa-versions`); nowy zestaw **testów wizualnych CDP** `tools/visual.mjs` (`npm run visual`, 6 viewportów od 1024×768 do 2560×1440, sprawdza menu, nakładki, wydarzenie i HUD pod kątem overflow i błędów konsoli) uruchamiany w CI; e2e rozszerzone do **15 kroków** (zapis/wznowienie po pełnym reloadzie, wydarzenie + draft, zakupy i trwałość kosmetyków, wersjonowany cache SW); offline `neon-chomp-offline.html` ma teraz 38 modułów (ok. 1,4 MB).

10. **Balans i ekonomia (przegląd 1.2.0)** — cykl światów ujednolicony do 6 fal (bonus `1000 + 250 × cykl` na 6., 12., 18. fali; wcześniej renderer liczył go co 4 fale), bossy rotują z każdą falą bossową zamiast „po jednym na cykl” (stara formuła oparta na 5-światowym cyklu rozjeżdżała się z falami bossów co 4: na 16. i 20. fali pojawiał się pod rząd Architekt; teraz 4. Overlord, 8. Harbinger, 12. Władca Popiołu, 16. Architekt, 20. znów Overlord…). Po przeglądzie liczb: **Dziesięcina Duchów** wypłaca żeton tylko za pierwszą dwójkę duchów w jednej Mocy (wcześniej za każdą parę — przy 4–6 duchach dawało to 2–3 żetony z jednej Mocy), **Złota Pieczęć** sama zwiększa szansę na złote kropki o 8% (bez tego legendarny efekt był martwy bez innych kart złota), **Krytyczny Kondensator** sam daje +5% szansy na kryt na stos (wcześniej był martwą epiczną kartą bez innych kart krytyków), **Ciężka Obecność** spowalnia o 12% na stos (2 stosy = 24%, więc opisany limit 25% jest osiągalny z ewolucją), **Kamienie Milowe** dają +6 Pulsu i +40 pkt za stos co 50 kropek (poprzednie +8/+50 biło inne commony łączące Szał i punkty), **Złóż dziesięcinę** w kapliczce daje 3 żetony za życie (cena życia w automacie to 4 żetony, więc 2 żetony byłyby nieopłacalne), a klątwa **Puste Kieszenie** zmniejsza żetony o połowę zamiast o 25% (żeby realnie bolała wobec wartości legendy z paktu). Iskry za bieg rosną z ascension (`+5 × poziom`), więc wyższe poziomy trudności są opłacalne także w meta-progresji.

Stan wydania 1.2.0 (historyczny): **198 testów** (`npm test`) w 12 plikach, **15/15 e2e** (`npm run e2e`), **6/6 viewportów** w testach wizualnych (`npm run visual`), offline `neon-chomp-offline.html` z 38 modułami, cache PWA `neon-chomp-v1.2.0`.

## Co nowego w wersji 1.1.1

> Sekcja historyczna — liczby (174 testy, 12 kroków e2e, 30 modułów, `neon-chomp-v1.1.1`) dotyczą wydania 1.1.1. Aktualne wartości znajdziesz w sekcji 1.2.0 oraz w dalszej części README.

Wydanie porządkowe po feedbacku z ekranów v1.1.0 —— 8 poprawek UI/UX + nowa opcja mobilna:

1. **Tabliczka „WSTAW MONETĘ” / „INSERT COIN”** na panelu sterowania automatu jest tłumaczona (PL/EN) i mieści się w ramce na każdej szerokości.
2. **Wyrównanie obudowy automatu** — marquee, bezel, panel sterowania, wewnętrzna ramka i canvas mają wspólną oś również na węższych i większych ekranach.
3. **Menu nie skacze przy zmianie trybu** — na desktopie (≥1200 px) pole konfiguracji ma stałą wysokość (276 px), a przyciski Start i akcje zostają w miejscu dla wszystkich 4 trybów; w trybie klasycznym i Boss Rush w tym miejscu pojawiają się chipsy z faktami (`menu.brief.*`). Menu jest wyrównane do góry na każdej szerokości, a na 1024×768 mieści się bez przewijania.
4. **Przycisk „ODTWÓRZ BIEG” / „LAST REPLAY”** mieści się w rzędzie przycisków pomocniczych (1440–2560 px, PL/EN).
5. **Posiadane augmenty w drafcie** — nowy panel „POSIADANE AUGMENTY” (chipsy z ikoną, nazwą i stackiem) oraz linia aktywnych synergii między paktem a kartami do wyboru; draft z paktem na fali 4/8/… nadal mieści się na 1440×900 i 1280×720.
6. **Kapsuły startowe z podglądem szczegółów** — zablokowane kapsuły nie pokazują już natywnych tooltipów; najechanie lub dotknięcie pokazuje ich opis, efekt i wymagane trofeum w panelu szczegółów pod listą.
7. **Zamiana stron sterowania dotykowego** — nowa opcja w Ustawieniach („Zamień strony sterowania dotykowego (D-pad po prawej)”) zamienia miejscami D-pad i przyciski akcji na telefonie/tablecie (PL/EN, zapis w `save.settings.touchSwap`, domyślnie wyłączona).
8. **Skalowanie UI na dużych monitorach** — nowe progi gęstości: ≥1600×900 (czytelniejszy HUD, większy automat, szersze menu i nakładki), ≥2200×1200 (2560×1440: automat 1040 px, stage do 2120 px, większe fonty i dialogi), kompaktowy układ dla niskich laptopów (1280×720, 1366×768) oraz dla tabletu 1024×768. Nakładki (ustawienia, osiągnięcia, statystyki, samouczek, pomoc, sklep, pauza, draft) mieszczą się bez przycinania na 1280–2560 px.

Stan wydania 1.1.1 (historyczny): **174 testy** (`npm test`) i **12/12 e2e** (`npm run e2e`), offline `neon-chomp-offline.html` z 30 modułami, cache PWA `neon-chomp-v1.1.1`.

## Co nowego w wersji 1.1.0

Wszystkie 29 funkcji z planu v1.1 (+ wymagania dodatkowe: czytelne karty augmentów, wystraszony boss nadal rozpoznawalny, duży remont audio, dokumentacja dla agentów):

1. **Automat między falami** — sklep za **żetony** (zdobywane z bossów +2, z kontraktów i kryształów): Przerzut, Wyrzuć kartę, Dodatkowe życie, Ulepsz augment (+1 stack), Losowy kryształ. Żetony żyją tylko w biegu; przycisk **AUTOMAT** siedzi w nakładce draftu.
2. **Pakt: klątwa za legendę** — po falach bossowych (4, 8, …) draft proponuje pakt: legendarny augment + trwała klątwa biegowa (Szybkie Cienie, Krótka Moc, Kruchy Szał, Szklane Życie, Złamane Tarcze, Pancerny Boss). Klątwy widać w HUD, można pakt odrzucić.
3. **Aktywne zdolności** — `Q` **Dash** (zryw z nietykalnością), `E` **Bomba** (fala energii odsyła duchy i uszkadza pancerz bossów), `R` **Zamrożenie** (spowalnia duchy). Ładują się czasem, kryształami i augmentami; mają przyciski na mobile i wsparcie pada.
4. **Kontrakty fal** — losowy cel na falę (np. Łańcuch w Mocy, Kryształowy Łup, Czysta Energia, Bez Rysy, Bez Skazy, Na Czas, Kres Nadzorcy) z żetonami i punktami; postęp w HUD, komunikaty o wyniku.
5. **Więcej bossów i mini-bossów** — 4 warianty bossa rotujące z cyklem (Overlord, Harbinger, Władca Popiołu, Architekt Pustki) z własnymi wzorcami i pancerzem oraz mini-bossy na późnych nieparzystych falach (Strażnik Wrót, Bliźniaki).
6. **Nowe archetypy duchów** — **Mimik** (udaje kropkę i atakuje z zasadzki), **Splitter** (po zjedzeniu w Mocy dzieli się na dwa mniejsze duchy), **Blinker** (miga i teleportuje się), **Strażnik** (stawia na chwilę ścianę w korytarzu); wchodzą od fal 9 / 11 / 13 / 15.
7. **16 Zakłóceń** — nowe: **Lustrzany Labirynt** (lustro planszy — sterowanie zostaje ekranowo naturalne), **Gęsta Mgła** (widoczność tylko wokół Pac-Mana), **Śliskie Korytarze** (poślizg o kratkę), **Godziny Szczytu**, **Rozrzedzone Powietrze**, **Kruchy Luz**, **Krwawy Księżyc**, **Złoty Pościg**. **Uwaga:** „Odwrócone Sterowanie” zostało świadomie zastąpione przez „Godziny Szczytu” — odwracanie sterowania graczowi jest zakazane, nawet chwilowo; „Lustrzany Labirynt” odbija tylko obraz planszy, a wejścia gracza są tłumaczone na kierunki silnika.
8. **Hazardy planszy + 5. świat** — od 5. fali na planszy pojawiają się taśmy przesuwające, lodowisko, portale i drzwi jednokierunkowe; piąty świat **PRISM CATHEDRAL** (Kryształowa Katedra) ma własną paletę, ściany, muzykę i hazardy.
9. **Ewolucje augmentów** — 6 legendarnych form (Słoneczna Dynastia, Nadświetlny Tuning, Pryzmatyczne Przeciążenie, Serce Tytana, Nieskończony Łańcuch, Rdzeń Przeciążenia) odblokowywanych maksymalnym stackiem lub synergią; karty `evolution` w drafcie.
10. **8 kart Przeciążenia + narzędzia draftu** — Mnożnik, Silnik, Ładowanie, Życie, Tarcza, Kryształ, Magnes, Pogromca; w drafcie: **Darmowy Przerzut**, **Recykling** (usuń kartę raz na falę), **Podwójny Wybór** (za życie albo 3 żetony).
11. **Dzienny Bieg** — seed z daty UTC (`DYYYYMMDD`), jedna próba na dzień (zapis w `save.daily`), wspólny dla wszystkich, wynik w historii i statystykach.
12. **Kody seedów i wyzwanie tygodniowe** — pole **KOD SEEDA** (wpisanie kodu, losowanie, przycisk **TYDZIEŃ** z seedem `W…`), seed widoczny w HUD i pauzie, deterministyczny RNG z kodu.
13. **Klasyczny tryb arcade** — bez augmentów i Zakłóceń: plansza 28×31, 3 życia, 4 klasyczne duchy, top 10 wyników w save.
14. **Powtórki** — zapis seeda, trybu, postaci i wszystkich wejść z timestampami; odtwarzanie z paskiem powtórki (1×/2×/4×, wyjście), ostatnia powtórka w save, eksport JSON.
15. **Boss Rush** — Same walki z bossami (etap 1: Overlord, 2: Harbinger, 3: Władca Popiołu, 4: Architekt Pustki, …), licznik czasu, wynik i własny ekran wyniku.
16. **Ascension 0–10** — Normalny, Rykoszet, Nerwy, Pancerna Gra, Głód, Krótki Lont, Szklane Życie, Tempo, Ciemność, Piekło, Ostatni Krąg; wybór w menu, zapis najwyższego poziomu.
17. **16 osiągnięć** — m.in. Pierwszy Kęs, Kwartet Krzyku, Pogromca Nadzorcy, Łowca Bossów, Głęboki Oddech, Podróżnik Pięciu Światów, Majster Automatu, Kolekcjoner, Nowa Forma, Handlarz Dusz, Bez Tarczy, Czysta Energia, Zdobywca Pętli, Wyniesiony, Codzienny Rytuał, Arcade'owy Mistrz; panel w menu, kosmetyczne odblokowania kapsuł.
18. **4 kapsuły startowe** — Klasyk (+1 tarcza na start fali), Głodny (+15% ładowania Szału, +10% na start), Inżynier (−25% cen w automacie, +25% ładowania zdolności na start — wymaga trofeum), Widmo (krótsze Zakłócenia i klątwy, +100% ładunku na start — wymaga Łowcy Bossów); wybór i zapis w menu.
19. **Statystyki i historia biegów** — panel z podsumowaniem (biegi, najlepszy i średni wynik, średnia fala, czas, kropki, duchy, bossy, żetony, osiągnięcia, ascension, ulubione augmenty), listą ostatnich biegów, top 10 arcade i historią dzienną.
20. **Interaktywny samouczek** — 6 kroków (ruch → kropka → kulka energii → duch → Szał → augment) z podświetleniem i możliwością pominięcia; uruchamiany z menu.
21. **Ustawienia** — suwaki muzyki i SFX, przełącznik muzyki (tylko SFX), ograniczenie efektów, wysoki kontrast, większy HUD, wibracje, język PL/EN, remap 8 akcji (ruch, Szał, Dash, Bomba, Zamrożenie) z blokadą duplikatów, eksport/import/reset zapisu.
22. **Pad + wibracje** — gałka / D-pad, A = Szał, B = Dash, X = Bomba, Y = Zamrożenie, Start = pauza, Select = pomoc; opcjonalne wibracje `navigator.vibrate` na telefonie.
23. **Karta wyniku PNG** — plakat 1200×1600 z wynikiem, trybem, seedem, statystykami i listą augmentów (zawijanie długich list), pobierany przyciskiem „KARTA WYNIKU PNG”.
24. **PWA** — `manifest.webmanifest`, ikony 192/512, service worker (module worker) cache'ujący 58 pozycji powłoki (`neon-chomp-v1.1.1`), rejestrowany tylko na `http:`/`https:` z cichym fallbackiem.
25. **Dostępność** — wysoki kontrast, większy HUD, ograniczenie ruchu/fleszy (`prefers-reduced-motion` + opcja), focus trap w nakładkach, `aria-label`/live region, role dialogów, pełna obsługa klawiatury.
26. **Remont audio** — 7 autorskich utworów (harbor / sunset / toxic / void / cathedral / boss / menu) z sekcjami A/B, harmonią, swingiem, humanizacją, sidechainem, pogłosem i limiterem oraz 38 miękkich, warstwowych SFX-ów (nowe: sklep, pakt, klątwa, zdolności, ewolucja, hazardy, boss, osiągnięcia itd.).
27. **CI (GitHub Actions)** — `.github/workflows/ci.yml`: Node 20/22, `npm test`, kontrola aktualności offline (`git diff --exit-code`), e2e w Chromium ze zrzutami, artefakt `neon-chomp-offline.html`.
28. **Eksport/import zapisu JSON** — pobranie pliku `neon-chomp-save.json`, wczytanie z walidacją (zły JSON / obcy plik są odrzucane bez zmian), reset z potwierdzeniem.
29. **Testy e2e w przeglądarce** — `tools/e2e.mjs` (zero zależności: własny serwer statyczny + klient CDP na WebSocket): 12 kroków (start, PWA, menu, nakładki, bieg z seedem, zdolności, pauza, draft, sklep, offline `file://`, mobile 390×844, brak błędów konsoli) i zrzuty w `e2e-shots/`.

## Co jest nowego względem klasyka

- **Puls Szału (Neonowy Szał)** — wskaźnik rośnie za kropki, kulki energii, zjadane duchy i kryształy. Przy 100% wciśnij `SPACJĘ` (lub przycisk na mobile), aby na kilka sekund wejść w szał: **×2 punkty**, szybszy Pac-Man, spowolnione i jadalne duchy, fioletowo-złota aura oraz mocniejsza muzyka. Augmenty potrafią zmagazynować drugi ładunek (do 200%).
- **Roguelite: 170 kart i draft po każdej fali** — wybierasz 1 kartę z 3 (albo 4 z augmentem **Szeroki Wybór**): 44 zwykłe, 66 rzadkich, 24 epickie, 6 legendarnych + 22 ewolucje + 8 Przeciążeń. Stacki sumują się (od 1 do 6 kopii), a karty zmieniają sposób gry: ekonomia, ryzyko, tarcze, magnes, obrażenia bossów, kryształy, łańcuchy, zdolności, wyzwalacze (koniec Mocy, wygaśnięcie kryształu, utrata tarczy, kamienie milowe, bank Pulsu, fałszywe cienie, dług u Ducha) i wiele więcej. Od 1.2.0 katalog uzupełniają 24 augmenty z `src/augments/v12.js`, a od 1.3.0 — 8 augmentów z `src/augments/v13.js`.
- **56 synergii (44 pary + 12 trio) i 22 ewolucje** — łączenie konkretnych augmentów daje premie wykraczające poza zwykłe sumowanie stacków. Karty dopełniające synergię są **2,4× częściej** losowane w drafcie, mają złotą ramkę i podpowiedź, czego brakuje. 75 augmentów bierze udział w synergiach, a 12 nowych ewolucji (od 1.3.0) odblokowuje się samą aktywną synergią.
- **6 światów i hazardy planszy** — NEON HARBOR, SUNSET GRID, TOXIC GARDEN, VOID ROYALE, PRISM CATHEDRAL i **STOPIONY REAKTOR** (od 6. fali). Każdy ma własną paletę, tło, ściany, kryształy i muzykę. Od 5. fali dochodzą taśmy, lodowisko, portale i drzwi jednokierunkowe, a od 9. fali **bramy laserowe** (cykl 3,6 s: 2,0 s aktywne + 1,6 s bezpieczne z ostrzeżeniem; od 9. fali po dwa typy hazardów naraz).
- **Wydarzenia między falami** — po każdej 3. ukończonej fali (3, 6, 9…) **przed** draftem wybierasz jedną z 3 opcji wydarzenia: **Ołtarz Przekleństw** (losowa klątwa za +3 żetony i +250 pkt, opłata 2 żetonów za +700 pkt +25% ładunku zdolności +15 Pulsu albo odwrót za +100 pkt), **Zakład o Życie** (50% szans na +1 życie i +600 pkt, 50% na −1 życie nigdy ostatnie; 2 żetony za +1 tarczę +20 Pulsu +300 pkt; odwrót +100 pkt) i **Kapliczka** (modlitwa: +1 tarcza +15 Pulsu; medytacja: pełny ładunek zdolności +200 pkt; dziesięcina: −1 życie nigdy ostatnie za +3 żetony +300 pkt). Opcje z kosztem blokują się przy braku żetonów lub ostatnim życiu; wybór klawiszami `1`–`3` lub kliknięciem, `Esc` = bezpieczny odwrót. Wydarzenia nie zastępują draftu — po wyborze normalnie dobierasz kartę.
- **Powtórki, seedy i tryby** — 4 tryby: **Roguelite** (pełny draft i meta), **Klasyczny Arcade** (bez augmentów i Zakłóceń, top 10), **Dzienny Bieg** (seed z daty UTC, jedna próba na dzień) i **Boss Rush** (same walki z bossami: Overlord → Harbinger → Władca Popiołu → Architekt Pustki, …). Roguelite i Daily budują proceduralne labirynty z seeda biegu i fali (od 1.3.0). Do tego kod seeda, wyzwanie tygodniowe, **progresywny Ascension 0–10** (kolejny poziom odblokowuje wygrana na 12. fali; ekran zwycięstwa pozwala kontynuować bez końca albo zakończyć bieg) i powtórki z eksportem JSON.
- **8 kryształów z prawdziwymi efektami** — od Cyjanowego Kryształu do Rdzenia Nieskończoności (100 → 3000 pkt): Zryw (Puls + przyspieszenie), Moc, Gorączka Złota (×1,5 pkt), tarcza, życie, magnes, bańka czasu (spowolnienie duchów + nietykalność) i Rdzeń (Puls + Moc + Gorączka + tarcza). Pojawiają się po zjedzeniu ~30% kropek i znikają po 9,5 s.
- **18 duchów** — 4 klasyczne (Blinky, Pinky, Inky, Clyde), 4 archetypy z 1.0 (Shade, Warden, Dasher, Wraith), 4 nowe z 1.1 (Mimik, Splitter, Blinker, Strażnik), 4 bossy (Overlord, Harbinger, Władca Popiołu, Architekt Pustki), 2 mini-bossy (Strażnik Wrót, Bliźniaki) i Sługa przywoływany przez Architekta. Co 4. falę jest boss (warianty rotują po kolei co falę bossową: 4. Overlord, 8. Harbinger, 12. Władca Popiołu, 16. Architekt, 20. znów Overlord…), a od 9. fali na nieparzystych falach mini-boss; od 4. fali jeden z duchów jest elitarny (Furia, Złocony, Okuty).
- **16 Zakłóceń** — od 2. fali każda fala ma inną zasadę ze stałą premią i ceną (m.in. Lustrzany Labirynt, Gęsta Mgła, Śliskie Korytarze, Godziny Szczytu); rotacja bez powtórzeń w cyklu.
- **Rosnący i proceduralny labirynt** — plansza startuje jako 28×31, na 9. fali rośnie o pierścień do **34×37** (392 kulek), a na 17. fali do **40×43**. W biegach z seedem (Roguelite, Daily) każda fala ma deterministyczny, proceduralny układ z symetrycznym szkieletem, domem duchów, tunelem i wariantowymi pierścieniami zewnętrznymi; nowe korytarze, kryształy i hazardy przesuwają się razem z planszą. Klasyczny Arcade i Boss Rush korzystają z ustalonej planszy 28×31.
- **Krytyczne kęsy, combo i adrenalina** — kryty dają +75 pkt, łańcuch zjadanych duchów to 200 → 400 → 800 → 1600 pkt (×2 w Szału), a przy ostatnim życiu augmenty adrenaliny podbijają tempo i punkty.
- **Tarcze, Druga Szansa, bossowie i ewolucje** — tarcze kumulują się do 5 i każda pochłania jedno zderzenie; **Druga Szansa** odradza na ostatnim życiu; pancerz (Warden, boss, elita Okuty, klątwa Pancerny Boss) wymaga kilku ugryzień w Mocy lub Szału, chyba że wzmocnisz obrażenia augmentami. Ewolucje zamieniają dopalone karty (maksymalny stack lub aktywna synergia) w nowe legendy. Po 12. fali (2 pełne cykle) wygrywasz bieg: ekran zwycięstwa pozwala kontynuować bez końca albo zakończyć bieg i odblokować kolejny poziom Ascension.
- **Oprawa** — plakatowa oprawa UI (karty z papieru, twarde cienie, taska z marquee, bezel i panel sterowania automatu), na płótnie sitodrukowe ściany z półtonami i przesuniętymi płytami CMYK, kropki jak nadruki, cząstki, wstrząsy, flesze, smugi, scanline'y CRT oraz w pełni syntezowana muzyka (8 utworów w 6 stylach: `harbor` neo-noir, `sunset` italo, `toxic` electro, `void` dark cinematic, `cathedral` italo/glass, `reactor` electro/industrial, `boss` breakbeat funk, `menu` lo-fi chillhop — kompilator per krok, sekcje A/B, reverb, delay, sidechain, warstwa Szału) i 41 efektów dźwiękowych (Web Audio, bez plików audio).
- **Iskry i Szata Neonów** — meta-progresja kosmetyczna: Iskry zdobywasz za osiągnięcia (20 trofeów = 500 Iskier) i ukończone biegi (`wynik / 500 + fala + 4 × bossy + 5 × ascension`, min. 1; mnożniki: Daily ×1,25, Boss Rush ×1,1, Classic ×0,75, Roguelite ×1). W menu **SZATA NEONÓW** kupujesz i zakładasz 14 kosmetyków (6 palet, 4 ramki planszy, 4 motywy gabinetu; 3 startowe darmowe, 11 płatnych łącznie za 1145 Iskier). Motyw działa natychmiast przez zmienne CSS; zakupy i wybór zapisują się w `save.ownedCosmetics` / `save.equipped`. Dziennik statystyk pokazuje osobne tabele dla każdego trybu (`modeStats`) i każdej kapsuły (`charStats`).
- **Zapis i wznowienie biegu** — w pauzie, przy wyjściu do menu i po ukryciu karty bieg trafia do `save.activeRun` (schemat zapisu v2). Po powrocie menu pokazuje **KONTYNUUJ** (tryb, fala, kapsuła, wynik); `Game.loadSnapshot()` odtwarza deterministycznie planszę, duchy, hazardy, RNG, draft, wydarzenie i pakt. Nowy bieg lub game over czyści zapis.
- **Dostępność i responsywność** — układ 3-kolumnowy na desktopie, kompaktowy HUD + D-pad i przycisk Szału na telefonie, osobny układ poziomy, obsługa klawiatury, pada, swipe'ów i czytników ekranu (`aria-live`), tryb ograniczonego ruchu, wysokiego kontrastu i większego HUD, pomoc (`?`) z przyklejonym przyciskiem zamykania.

## Sterowanie

| Akcja | Klawisze / gesty |
| --- | --- |
| Ruch | `↑ ↓ ← →` lub `W A S D`, D-pad na ekranie, swipe po planszy, gałka / D-pad pada |
| Neonowy Szał | `SPACJA` (gdy Puls = 100%), przycisk „SZAŁ”, przycisk `A` na padzie |
| Dash / Bomba / Zamrożenie | `Q` / `E` / `R` (do remapu w ustawieniach), przyciski w panelu ZDOLNOŚCI, `B` / `X` / `Y` na padzie |
| Pauza / wznów | `P` lub `Esc`, przycisk pauzy, `Start` na padzie |
| Wybór augmentu | kliknięcie karty lub `1` `2` `3` `4` |
| Jak grać | `H` lub przycisk `?` (zamknięcie: `Esc`, `H` lub X), `Select` na padzie |
| Wycisz dźwięk | `M` lub przycisk głośnika |
| Pełny ekran | `F` |
| Start / ponowna gra | `Enter` na podświetlonym przycisku lub kliknięcie |

Domyślne klawisze (`DEFAULT_KEYS` w `src/meta.js`): ruch — strzałki, Szał — `Space`, Dash — `KeyQ`, Bomba — `KeyE`, Zamrożenie — `KeyR`. W ustawieniach można je zmienić (Esc anuluje, duplikat jest odrzucany). Gra automatycznie pauzuje się po ukryciu karty przeglądarki i zapisuje wtedy bieg do wznowienia. Rekord, najlepsza fala, liczba biegów, wyciszenie, ustawienia, osiągnięcia, kapsuły, historia, top 10 arcade, dziennik dnia, samouczek, ostatnia powtórka, Iskry, kosmetyki, statystyki per tryb/kapsuła, odblokowane Ascension (`ascensionUnlocked`) oraz aktywny bieg zapisują się w `localStorage` (`neon-chomp-save-v1`). W wydarzeniach między falami klawisze `1`–`3` wybierają opcję, a `Esc` oznacza bezpieczny odwrót (gdy jest dostępny).

## Zasady w skrócie

- Kropka = 10 pkt, kulka energii = 50 pkt i Moc na 7,2 s (malejąco o 0,3 s na falę, min. 3,4 s; augmenty mogą wydłużać).
- Duch w Mocy lub Szału = 200 / 400 / 800 / 1600 pkt zależnie od łańcucha; koniec mocy zeruje combo (chyba że augment je chroni).
- Pancerz: każde ugryzienie w Mocy/Szału zdejmuje 1 punkt (więcej z augmentami obrażeń); dopiero po przebiciu pancerza bossa można go zjeść — daje wtedy bonusowe punkty i event `bossDefeated`.
- Kryształ = wartość tieru (100 → 3000 pkt) × mnożniki, plus efekt tieru (niektóre augmenty mogą go podwoić).
- Zdolności: ładują się automatycznie (Dash ~5,5%/s, Bomba ~3,4%/s, Zamrożenie ~4,0%/s), startują z 45% ładunku, a kryształy i augmenty przyspieszają ładowanie. Dash daje chwilową nietykalność, Bomba odsyła zwykłe duchy do domu i zdejmuje pancerz bossom, Zamrożenie spowalnia wszystkie duchy.
- Żetony: +2 za każdą falę bossową, +2 (lub więcej z augmentami) za wykonany kontrakt, z kryształów i wybranych kart; w automacie: Przerzut 2, Wyrzuć kartę 1, Dodatkowe życie 4, Ulepsz augment 3, Losowy kryształ 2 (ceny modyfikuje Inżynier i augmenty). Żetony nie przechodzą do save — są tylko w biegu.
- Pakt po bossie: legendarny augment od razu + jedna trwała klątwa z 9 bazowych (Szybkie Cienie, Krótka Moc, Kruchy Szał, Szklane Życie, Złamane Tarcze, Pancerny Boss, Puste Kieszenie, Tępe Krawędzie, Kruche Kryształy); Umowa z Automatu sprawia, że następny pakt proponuje jedną z 3 elitarnych klątw (Żarłoczne Cienie, Zgaszona Moc, Pusty Szał). Można odmówić i wybrać zwykłą kartę.
- Startujesz z 3 życiami; limit to 5, a legendarne **Powiększone Serce** podnosi go do 6 (i od razu daje +1 życie). Co 10 000 pkt (lub częściej z augmentami) dostajesz dodatkowe życie.
- Tarcze: maks. 5 na raz; każda chroni przed jednym zderzeniem i daje chwilę nietykalności.
- Ukończenie fali = bonus `500 + 150 × numer fali` (bez mnożników) + wybór augmentu; pełny cykl to 6 fal, więc co 6. fala (6., 12., 18.…) dodatkowo `1000 + 250 × cykl`.
- Śmierć = utrata życia; po stracie ostatniego kończy się bieg i pojawia się podsumowanie statystyk (z przyciskami: Zagraj ponownie, Karta wyniku PNG, Zapisz powtórkę, Menu).

## Struktura projektu

```
neon-chomp/
├─ index.html               # szkielet UI, sprite SVG, wszystkie overlaye (papierowe dialogi)
├─ neon-chomp-offline.html  # cała gra w jednym pliku (offline, bez serwera) — wynik npm run offline
├─ manifest.webmanifest     # manifest PWA (ikony 192/512, theme-color, display standalone)
├─ sw.js                    # service worker (module worker; PWA_ASSETS + per-plikowy PWA_ASSET_VERSIONS z src/pwa.js)
├─ server.mjs               # serwer statyczny (zero zależności, tryb lokalny i --lan, MIME .webmanifest)
├─ start.cmd                # szybki start na Windows (tylko ten komputer)
├─ start-lan.cmd            # szybki start dla telefonu / LAN na Windows
├─ package.json             # skrypty npm start / dev / lan / offline / pwa-versions / test / e2e / visual; zero zależności
├─ .github/workflows/ci.yml # CI: Node 20/22, testy, offline diff, e2e, testy wizualne, artefakty
├─ tools/
│  ├─ build-offline.mjs     # skleja moduły ES, CSS i fonty w jeden plik HTML (zero zależności)
│  ├─ pwa-versions.mjs      # wylicza i wpisuje hashe PWA_ASSET_VERSIONS (per-plikowy cache SW)
│  ├─ e2e.mjs               # testy e2e w Chromium: serwer statyczny + klient CDP na WebSocket (15 kroków)
│  └─ visual.mjs            # testy wizualne CDP: 6 viewportów 1024×768–2560×1440, overflow i błędy konsoli
├─ assets/
│  ├─ favicon.svg
│  ├─ icon-192.png, icon-512.png  # ikony PWA
│  └─ fonts/                # Bungee, Saira Condensed, Space Mono (woff2) + licencje OFL
├─ src/
│  ├─ constants.js          # stałe, tuning, definicje 18 duchów, bossy (rotacja co falę bossową), mini-bossy, harmonogram
│  ├─ maze.js               # plansze 28×31 + pierścienie (34×37, 40×43), pellet grid, walidacja
│  ├─ maze-geometry.js      # wyznaczanie pętli ścian dla renderera
│  ├─ biomes.js             # 6 światów (harbor, sunset, toxic, void, cathedral, reactor) + 8 tierów kryształów
│  ├─ mutators.js           # 16 Zakłóceń i ich rotacja
│  ├─ upgrades.js           # katalog (140 + 22 ewolucje + 8 Przeciążenia = 170), 56 synergii, statystyki, draft
│  ├─ augments/             # karty pogrupowane tematycznie (9 plików, w tym v12.js i v13.js; importowane tylko przez upgrades.js)
│  ├─ abilities.js          # definicje zdolności Dash / Bomba / Zamrożenie
│  ├─ contracts.js          # 7 kontraktów fal
│  ├─ pacts.js              # 9 klątw bazowych + 3 elitarne (12 w rejestrze) i logika paktu
│  ├─ shop.js               # 5 pozycji automatu
│  ├─ hazards.js            # taśmy, lodowisko, portale, drzwi, bramy laserowe (od 5. fali; laser od 9.)
│  ├─ events.js             # wydarzenia między falami (ołtarz, zakład o życie, kapliczka) — czysta logika
│  ├─ cosmetics.js          # Iskry, kosmetyki (palety/ramki/motywy), ceny, zakup i ekwipunek — czysta logika
│  ├─ modes.js              # tryby, seedy (daily/weekly), ascension 0–10 (getAscensionMods, odblokowywanie), RNG
│  ├─ meta.js               # save v2 (normalizeSave, exportSave, importSave), ustawienia, 20 osiągnięć, 4 kapsuły, statystyki
│  ├─ replay.js             # format powtórek, sanityzacja i podsumowanie
│  ├─ gamepad.js            # Gamepad API + wibracje (czyste funkcje)
│  ├─ sharecard.js          # dane i rysowanie karty wyniku PNG 1200×1600
│  ├─ i18n.js               # słowniki PL/EN, selektory tłumaczeń
│  ├─ pwa.js                # manifest, PWA_ASSETS (67), PWA_ASSET_VERSIONS (67), instalacja linków i rejestracja SW
│  ├─ engine.js             # deterministyczny silnik gry (czysty JS, bez DOM; serialize/loadSnapshot)
│  ├─ renderer.js           # Canvas 2D w stylu sitodruku: świat, duchy, Pac-Man, hazardy, lasery, mgła, banery
│  ├─ fx.js                 # cząstki, pierścienie, smugi, wstrząsy, flesze
│  ├─ audio.js              # syntezator: kompilator 8 utworów (SongBuilder) + mikser + 41 SFX (Web Audio)
│  ├─ main.js               # warstwa prezentacji: HUD, overlaye, wejście, zapis/wznowienie, kosmetyki, PWA
│  ├─ ui/                   # czyste moduły bez DOM: format.js, tutorial.js, event-view.js, cosmetics-view.js, stats-view.js
│  └─ styles.css            # cały styl: plakatowy interfejs, responsive, a11y
└─ tests/                   # testy node:test (13 plików + helpers.mjs)
```

Silnik (`engine.js`) nie dotyka DOM ani `Math.random` w sposób niekontrolowany — losowość wstrzykuje się przez `new Game({ rng, seed, mode, ascension, character })`, a cała komunikacja ze światem zewnętrznym idzie przez kolejkę zdarzeń `drainEvents()`. Dzięki temu logika jest w pełni testowalna w Node, działają seedy, daily i powtórki. Pod `?debug=1` gra udostępnia `window.__NEON_CHOMP__` (między innymi `game`, `renderer`, `fx`, `synth`, `save`, `ui`, `processEvents`, `showUpgradeOverlay`, `startRun`, `startReplay`) do diagnostyki i testów w przeglądarce.

### Zapis i eksport

- Klucz `localStorage`: `neon-chomp-save-v1` (schemat `SAVE_VERSION = 2`); `loadSave()` normalizuje typy i dokłada brakujące pola (`normalizeSave` w `src/meta.js`), a starsze zapisy v1 dostają domyślne wartości nowych pól.
- Pola: `bestScore`, `bestWave`, `runs`, `muted`, `settings` (muzyka/SFX, `musicOn`, `reduceFx`, `lang`, `vibration`, `touchSwap`, `highContrast`, `bigHud`, `keys`), `achievements`, `unlockedCharacters`, `character`, `bestAscension`, `ascensionUnlocked` (od 1.3.0: najwyższy odblokowany poziom Ascension 0–10, migrowany z `bestAscension`), `daily`, `history`, `classicTop`, `tutorialDone`, `lastReplay`, `stats` (w tym `totalEvents`), a od 1.2.0: `sparks` (waluta Iskier), `ownedCosmetics`, `equipped` (paleta/ramka/motyw), `modeStats`, `charStats`, `activeRun` (zapisany bieg w środku fali lub `null`).
- `activeRun` przechodzi przez `sanitizeActiveRun`: wymaga `v === 1`, poprawnego trybu, stanu `ready`/`playing`, seeda 1–64 znaków i rozmiaru JSON ≤ 160 000 znaków; uszkodzony snapshot jest odrzucany, a `Game.loadSnapshot()` dodatkowo czyści wszystkie pod-obiekty (nieznane augmenty/duchy są pomijane, wartości są ograniczane do dozwolonych zakresów). Od 1.3.0 snapshot zapisuje też plan proceduralny (wynikający z seeda i fali), bank Pulsu, fałszywe cienie, dług u Ducha, flagi Umowy z Automatem i Lustrzanej Nagrody oraz `victoryShown`.
- Ustawienia → Zapisz: **EKSPORTUJ ZAPIS (JSON)** pobiera `neon-chomp-save.json` (`{ app: 'neon-chomp', version, save }`), **IMPORTUJ ZAPIS** waliduje plik i odrzuca śmieci bez zmiany save, **RESETUJ ZAPIS** pyta o potwierdzenie.

### Iskry i kosmetyki

- `cosmeticSparksForRun({ mode, score, level, bosses, ascension })` w `src/cosmetics.js`: `max(1, floor(score / 500) + level + bosses × 4 + ascension × 5)` z mnożnikiem trybu (Daily ×1,25, Boss Rush ×1,1, Classic ×0,75, Roguelite ×1). Iskry za osiągnięcia wypłaca `evaluateAchievements` jednorazowo (`def.sparks`, łącznie 500 za 20 trofeów).
- `COSMETICS` (14 pozycji, 3 kategorie w `COSMETIC_CATEGORIES`): 6 palet (1 darmowa „Klasyczny Neon” + 5 płatnych: Żar Popiołu 60, Miętowy Prąd 75, Orchidea 90, Burza Słoneczna 110, Głębia 130), 4 ramki planszy (Standardowa darmowa + Złocona 80, Obwód 100, Pustka 140) i 4 motywy gabinetu (Nocny Posterunek darmowy + Zachód 90, Szklarnia 110, Reaktor 160). Łącznie 11 płatnych pozycji za 1145 Iskier.
- Zakup i ekwipunek: `buyCosmetic(save, id)` / `equipCosmetic(save, id)` (czyste funkcje); UI w `main.js` + `src/ui/cosmetics-view.js` (`article.cosmetic-card`, `button[data-cosmetic-id][data-cosmetic-action]`), motyw przez zmienne CSS na `document.documentElement` (`--cosmetic-accent` itd.).

### PWA

- `manifest.webmanifest` jest generowany z `MANIFEST` w `src/pwa.js` (test `tests/pwa.test.mjs` pilnuje zgodności), a `PWA_ASSETS` (67 pozycji: 66 wersjonowanych plików — wszystkie 39 modułów, style, fonty, ikony, manifest, favicon, `index.html` — oraz `./`) to jedyne źródło listy precache. `PWA_ASSET_VERSIONS` (67 kluczy) trzyma 10-znakowe hashe treści generowane przez `npm run pwa-versions`.
- `sw.js` to **module worker** importujący `PWA_CACHE_NAME`, `PWA_ASSETS` i `PWA_ASSET_VERSIONS` z `./src/pwa.js`; nawigacje obsługuje network-first z fallbackiem do cache, a wersjonowane pliki (`path?v=<hash>`) trafiają do osobnego cache `neon-chomp-v1.4.0-files` i są serwowane cache-first. Zmiana jednego pliku zmienia tylko jego URL w cache, więc stare i nowe wersje nie kolidują; stare cache są usuwane przy aktywacji.
- `main.js` woła `installPwaHead({ doc, loc })` (dodaje link manifestu i apple-touch-icon tylko na `http:`/`https:`) oraz rejestruje SW z `{ scope: './', type: 'module' }`. Na `file://` (w tym `neon-chomp-offline.html`) nic się nie rejestruje i nie ma żadnych linków PWA.

### Wydajność

- **Cache warstw w `renderer.js`** — tło świata (gradient, półtony, znaki cięcia, gwiazdy), ściany labiryntu, kropki (jedna warstwa offscreen czyszczona punktowo po zjedzeniu) i sprite'y poświaty są renderowane raz i wklejane jednym `drawImage` na klatkę.
- **Zero `shadowBlur` w pętli gry** — poświaty, aure, duchy, Pac-Man i efekty cząsteczkowe korzystają z gotowych sprite'ów i płaskich konturów; jedyne użycie `shadowBlur` (22 → 0) jest w cache'owanym `getOrbSprite`, a `render()` startuje z `shadowBlur = 0` (pilnuje tego `tests/ui-contract.test.mjs`).
- **Lekki HUD** — `updateHUD()` zapisuje do DOM tylko zmienione wartości (sygnatury kontraktu, klątw, seeda, mutatora), a `.m-chip` są cache'owane.
- **Bez blura i blendowania na pełnym ekranie** — nakładki i pasek górny nie używają `backdrop-filter`, a ziarno tła nie wymusza mieszania kompozytora każdej klatki.
- **Adaptacyjna rozdzielczość** — jeśli przez ~2 s średni czas klatki przekracza 24 ms, `main.js` schodzi z DPR canvasu 2 → 1.5 → 1 (UI pozostaje ostre).

## Testy

```bash
npm test         # 272 testy node:test w 17 plikach
npm run e2e      # 15 kroków e2e w Chromium (headless, zero zależności) + zrzuty w e2e-shots/
npm run visual   # testy wizualne CDP na 6 viewportach (1024×768–2560×1440) + zrzuty w e2e-shots/
```

Testy jednostkowe i kontraktowe (`node --test`, **272 testy w 17 plikach** + `helpers.mjs`):

- `engine.test.mjs` (37) — start, pauza, kropki, kryty, kulki energii, Moc, Szał, combo, tarcze, śmierć, kryształy, życia, magnes, powrót duchów do bazy i augmenty,
- `upgrades.test.mjs` (16) — katalog 140 + 8 Przeciążeń (170 kart), 56 synergii z realnym efektem, `computeStats`, limit kryta i magnesu, losowanie i ważenie ofert, boost kart dopełniających synergię, puste pule, `Szeroki Wybór`, limit `extraLife`,
- `overhaul.test.mjs` (20) — rosnący labirynt (28×31 → 34×37 → 40×43), Zakłócenia, archetypy duchów (Shade, Dasher, Wraith), boss i elity (rotacja wariantów co falę bossową), pancerz, wszystkie 8 efektów kryształów, Druga Szansa, wielokrotne tarcze z regeneracją, złote kropki, aktywacja synergii w drafcie i karty Przeciążenia,
- `maze.test.mjs` (9) — geometria i walidacja plansz, rotacja 6 światów i cykli, proceduralny generator labiryntów (determinizm, symetria, spójność, różnorodność),
- `audio.test.mjs` (15) — 6 stylów i mapowanie 8 utworów, walidacja `validateTracks`, unikalne tempa/progresje/swingi, kompilacja 12–16 taktów z eventami per krok (`at` w zakresie, humanizacja/swing), głosy instrumentów i limity gainów (`EVENT_GAIN_CAPS`), sekcje A/B z melodią, harmonią, basem, perkusją, wypełnieniami, teksturami i duckami, determinizm kompilacji, brak `Math.random`/`fetch`/URL-i i pojedyncze `new AC()`, 41 metod `sfx*` + metody transportu, graf miksera (limiter, kompresor, trim, pump, podwójny delay, konwolucyjny reverb, osobne szyny muzyki i SFX), Node-safe,
- `v11-engine.test.mjs` (23) — tryby (classic/daily/bossrush/roguelite), seedy i ascension, kapsuły, 16 Zakłóceń (w tym brak inwersji sterowania), 4 nowe archetypy, 4 bossy i mini-bossy, hazardy, pakt i klątwy, kontrakty, sklep i żetony, zdolności, ewolucje, narzędzia draftu (reroll/recycle/double pick), eventy, powtórki i determinizm,
- `v11-modules.test.mjs` (20) — `modes.js`, `meta.js` (save/export/import/osiągnięcia/statystyki), `pacts.js`, `contracts.js`, `shop.js`, `hazards.js`, `replay.js`, `abilities.js`, `gamepad.js`, `sharecard.js`, `i18n.js`, `pwa.js`,
- `v12.test.mjs` (18) — zapis/wznowienie (`serialize`/`loadSnapshot`, odrzucanie uszkodzonych snapshotów, determinizm), wydarzenia między falami (`EVENTS`, `rollEventOffer`, dostępność opcji, `resolveEvent`), 24 nowe augmenty i 4 ewolucje, 6. świat i lasery, 9 klątw, Iskry i kosmetyki (`cosmeticSparksForRun`, zakup/ekwipunek/normalizacja), osiągnięcia i statystyki per tryb/kapsuła, czyste moduły `src/ui/*.js`, schemat zapisu v2,
- `v13.test.mjs` (26) — progresywny Ascension (odblokowywanie po wygranej, migracja i walidacja `ascensionUnlocked`), ekran zwycięstwa i kontynuacja bez końca, `victory` w silniku i `retireRun`, proceduralne plansze z seeda i ich zapis w snapshocie, katalog v1.3 (8 augmentów, 56 synergii, 12 nowych ewolucji, zmiany statystyk 34 wyremontowanych kart), mechaniki wszystkich 8 nowych augmentów (Bank Pulsu, Fałszywy Cień, Odsetki od Żetonów, Kredyt u Ducha, Ostatni Kęs, Kaskada Kryształów, Umowa z Automatu, Lustrzana Nagroda), 3 elitarne klątwy, wyzwalacze wyremontowanych kart w silniku i sanitacja nowych pól snapshotu,
- `ui-contract.test.mjs` (28) — spójność ID między `index.html` i `main.js`, semantyka nakładek (dialog/alertdialog/status, `hidden`), ikony SVG, klucze i18n PL/EN, brak inwersji sterowania, klasy CSS, czytelność kart augmentów (≥16 px, ciemny atrament), zero `shadowBlur` poza sprite'em, brak transform/filter na obudowie automatu, klawisze domyślne, fonty i licencje, zbilansowane nawiasy CSS, chipsy trybów, panel posiadanych augmentów w drafcie, podgląd zablokowanych kapsuł, `touchSwap`, progi desktopowe 1600/2200 px, a od 1.2.0: nakładki wydarzenia i Szaty Neonów, przycisk Kontynuuj i elementy kosmetyków,
- `pwa.test.mjs` (10) — manifest zgodny z `MANIFEST`, ikony PNG 192/512, kompletność i unikalność `PWA_ASSETS` (67) i `PWA_ASSET_VERSIONS`, spójność `PWA_CACHE_NAME` z wersją `package.json`, kontrakt `sw.js` (w tym cache per plik), wstrzykiwanie linków tylko na http(s), workflow CI (testy, offline diff, e2e, visual), kontrakt harnessu e2e i narzędzia `pwa-versions`,
- `server.test.mjs` (4) — typy MIME, ochrona przed path traversal, 404/405, adresy LAN i parsowanie opcji `--lan` / `--port` / `--host`,
- `offline.test.mjs` (2) — samodzielny plik `neon-chomp-offline.html` (40 modułów, w tym 6 `src/ui/*.js`): brak zewnętrznych odwołań, fonty i ikona w data URI, poprawna składnia skryptu, zgodność pliku ze źródłami,
- `v17.test.mjs` (3) — Złoty Kurier, Strefa Przeciążenia, telegraf fazy 2 bossa z podpisowym twistem,
- `v171.test.mjs` (8) — wygląd i kolory 6 kapsuł (`characterLookFor`, paleta Klasyka, brak `descEn`), kapsuły i Ascension w Precyzji/Zen, brak `noShieldBreak` w Precyzji, snapshoty z seedem planszy, darmowy przerzut Kolekcjonera, podłoga cen automatu, połowiona kara `frenzyStorm` Widma oraz kontrakty UI/renderera (motywy, znacznik wersji w ustawieniach).

### Testy e2e w przeglądarce

`npm run e2e` (`node tools/e2e.mjs`) nie wymaga żadnych paczek npm ani Playwrighta: sam szuka Chrome/Edge (`CHROME_PATH` ma priorytet), uruchamia go headless z losowym profilem, podnosi `createStaticServer()` na efemerycznym porcie `127.0.0.1` i steruje stroną przez CDP (własny, minimalny klient WebSocket na `node:net`). 15 kroków:

1. start po `http://` w menu, linki PWA, mieszczenie się menu na 1440×900, zrzut `e2e-01-menu.png`,
2. rejestracja service workera, cache powłoki `neon-chomp-v1.7.1` (≥50 pozycji, `index.html`) i osobny cache plików wersjonowanych (`?v=`),
3. tryby w menu, normalizacja seeda, ascension, zablokowane kapsuły,
4. nakładki: ustawienia (suwaki, checkboxy, remap 8 akcji, język, znacznik wersji w stopce), osiągnięcia (20 kart), statystyki (także per tryb/kapsuła), samouczek, pomoc,
5. start biegu roguelite z seeda `E2E42`, zrzut `e2e-02-run.png`,
6. zdolności Dash/Bomba/Zamrożenie z klawiatury (`Q`/`E`/`R`) i licznik użyć,
7. pauza `P` i powrót przyciskiem Wznów,
8. draft po ukończeniu fali: 3 karty, opis ≥16 px, darmowy przerzut, zrzut `e2e-03-draft.png`,
9. automat: 5 pozycji, zakup Przerzutu, powrót do draftu, wybór karty → fala 2,
10. zapis w środku fali: wyjście do menu, pełny reload strony (`Page.navigate`), przycisk **KONTYNUUJ**, wznowienie z tym samym wynikiem/falą i osiągnięcie `resumeRun`, zrzuty `e2e-04-continue-menu.png`, `e2e-04-resumed.png`,
11. wydarzenie między falami na fali 3: nakładka z 3 opcjami → wybór → draft → fala 4, zrzuty `e2e-05-event.png`, `e2e-05-draft-after-event.png`,
12. Szata Neonów: 3 grupy/14 kart, zakup i założenie kosmetyku, trwałość po reloadzie, blokada przy braku Iskier (`BRAKUJE N ✦`, nieudany zakup nie zmienia salda ani własności), zrzuty `e2e-06-cosmetics.png`, `e2e-06-cosmetics-equipped.png`,
13. offline `file://…/neon-chomp-offline.html?debug=1`: brak linków PWA i SW, zero zewnętrznych requestów, start biegu, zrzut `e2e-04-offline-run.png`,
14. widok mobilny 390×844 (DPR 2): brak poziomego przewijania, czytelne przyciski i canvas, zrzuty `e2e-05-mobile-menu.png`, `e2e-06-mobile-run.png`,
15. brak błędów konsoli, wyjątków i wpisów `Log` poziomu error.

Zrzuty trafiają do `e2e-shots/` (gitignored); przy błędzie skrypt zapisuje `failure-NN.png` i kończy się kodem 1. W CI (`.github/workflows/ci.yml`) ten sam zestaw kroków działa na Node 20 i 22, a zrzuty są uploadowane jako artefakt.

### Testy wizualne

`npm run visual` (`node tools/visual.mjs`, zero zależności, ten sam mechanizm CDP co e2e) otwiera grę na **6 viewportach**: 1024×768, 1280×720, 1440×900, 1600×900, 1920×1080 i 2560×1440. Dla każdego sprawdza menu, nakładki (osiągnięcia, statystyki, Szata Neonów, wydarzenie), HUD oraz brak poziomego overflow i błędów konsoli, zapisując zrzuty do `e2e-shots/` (lub `VISUAL_OUT`). Zmienne: `CHROME_PATH`, `VISUAL_HEADFUL=1`, `VISUAL_VIEWPORTS=1024x768,1920x1080`, `VISUAL_OUT`. W CI działa na obu wersjach Node i uploaduje zrzuty jako artefakt `visual-screenshots-node-*`.

## Licencje

- Kod gry: MIT.
- Fonty w `assets/fonts/` (SIL Open Font License 1.1):
  - **Bungee** — David Jonathan Ross (`OFL-Bungee.txt`),
  - **Saira Condensed** — Omnibus-Type (`OFL-SairaCondensed.txt`),
  - **Space Mono** — Colophon Foundry (`OFL-SpaceMono.txt`).
  - W katalogu pozostają też pliki i licencje wcześniejszych fontów **Orbitron** (`OFL-Orbitron.txt`) i **Rajdhani** (`OFL-Rajdhani.txt`).

Miłego szału! 🟡👾
