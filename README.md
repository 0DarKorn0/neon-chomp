# NEON CHOMP

Neonowy roguelite inspirowany klasycznym Pac-Manem: **Puls Szału**, **108 augmentów**, **34 synergie**, **4 karty Przeciążenia**, **8 kryształów z realnymi efektami**, **9 duchów** (w tym boss i elity), **8 Zakłóceń**, **rosnący labirynt** i cztery światy zmieniające się z każdą falą. Gra nie ma ostatniej fali.

Całość działa w czystym JavaScripcie (ES modules + Canvas 2D + Web Audio), **bez żadnych zależności runtime** i bez build-stepu. Oprawa to autorski styl **riso-arcade'owego plakatu na CRT-owym automacie**: atramentowe tło z półtonami i ziarnem, kremowe karty z twardym cieniem, jaskrawe plamy czerwieni, cyjanu, żółci i magenty oraz fonty Bungee / Saira Condensed / Space Mono.

## Uruchomienie

### Najprościej: jeden plik offline (bez serwera, Node i internetu)

**`neon-chomp-offline.html`** (ok. 0,9 MB) to cała gra w jednym pliku — skrypty, style, fonty i ikona są w nim osadzone. Skopiuj go na pendrive, wyślij mailem / przez komunikator albo wrzuć do chmury i otwórz dwuklikiem w przeglądarce (na komputerze lub Androidzie). Działa z `file://`, bez serwera, instalacji programów i połączenia z siecią. Na iPhone lokalne pliki HTML bywają uciążliwe — tam najpewniejszy jest hosting z sekcji niżej (albo `neon-chomp-offline.html` wrzucony na dowolny darmowy hosting).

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
- **Kopia na innym komputerze:** skopiuj cały folder `neon-chomp` (0,9 MB). Na miejscu odpal `npm start` / `start.cmd` (z Node 18+) albo bez Node: `python -m http.server 4173` (Python 3) i otwórz `http://localhost:4173`. Do samej gry wystarczą `index.html`, `src/` i `assets/`; `server.mjs`, `package.json`, `start*.cmd` ułatwiają start, a `tests/` można pominąć.
- **Publiczny link (telefon poza domem, każdy komputer):** gra to zwykłe pliki statyczne — wrzuć folder na darmowy hosting: Netlify Drop (przeciągnij folder `neon-chomp` na https://app.netlify.com/drop), Cloudflare Pages, GitHub Pages lub itch.io (ZIP z `index.html` w środku, opcja „This file will be played in the browser”). Dostajesz adres HTTPS działający wszędzie; rekordy zapisują się osobno w każdej przeglądarce (`localStorage`).

> Nie otwieraj `index.html` dwuklikiem (`file://`) — przeglądarki blokują wtedy zewnętrzne moduły ES i fonty. Do otwierania z dysku służy `neon-chomp-offline.html`; `index.html` wymaga `http://` lub `https://`.

## Co jest nowego względem klasyka

- **Puls Szału (Neonowy Szał)** — wskaźnik rośnie za kropki, kulki energii, zjadane duchy i kryształy. Przy 100% wciśnij `SPACJĘ` (lub przycisk na mobile), aby na kilka sekund wejść w szał: **×2 punkty**, szybszy Pac-Man, spowolnione i jadalne duchy, fioletowo-złota aura oraz mocniejsza muzyka. Augmenty potrafią zmagazynować drugi ładunek (do 200%).
- **Roguelite: 108 augmentów + draft po każdej fali** — wybierasz 1 kartę z 3 (albo 4 z augmentem **Szeroki Wybór**) o różnej rzadkości: 39 zwykłych, 53 rzadkie, 12 epickich i 4 legendarne. Stacki sumują się (od 1 do 6 kopii), a karty zmieniają sposób gry: ekonomia, ryzyko, tarcze, magnes, obrażenia bossów, kryształy, łańcuchy i wiele więcej.
- **34 synergie (28 par + 6 trio)** — łączenie konkretnych augmentów daje premie wykraczające poza zwykłe sumowanie stacków. Karty dopełniające synergię są **2,4× częściej** losowane w drafcie, mają złotą ramkę i podpowiedź, czego brakuje. 51 augmentów bierze udział w synergiach.
- **4 karty Przeciążenia** — po wyczerpaniu zwykłej puli (lub gdy nic innego nie pasuje) draft uzupełniają karty **Przeciążenia**: Mnożnik (+10% punktów), Silnik (+2% prędkości), Ładowanie (+15% tempa Pulsu) i Życie (+1 życie albo +750 pkt przy limicie). Można je brać bez końca.
- **8 kryształów z prawdziwymi efektami** — od Cyjanowego Kryształu do Rdzenia Nieskończoności (100 → 3000 pkt): Zryw (Puls + przyspieszenie), Moc, Gorączka Złota (×1,5 pkt), tarcza, życie, magnes, bańka czasu (spowolnienie duchów + nietykalność) i Rdzeń (Puls + Moc + Gorączka + tarcza). Pojawiają się po zjedzeniu ~30% kropek i znikają po 9,5 s.
- **9 duchów: 4 klasyczne + 4 nowe archetypy + boss** — Blinky, Pinky, Inky i Clyde, a od kolejnych fal: **Shade** (fala 2, depcze po Twoim śladzie), **Warden** (fala 3, 1 pancerza), **Dasher** (fala 5, szarże +45% prędkości), **Wraith** (fala 7, teleportuje się 3–8 krat od Ciebie). Co 4. falę pojawia się boss **Overlord** z 3 punktami pancerza, a od 4. fali jeden z duchów jest elitarny: **Furia** (+7% prędkości), **Złocony** (+50% punktów) lub **Okuty** (+1 pancerza).
- **8 Zakłóceń (mutatorów)** — od 2. fali każda fala ma inną zasadę ze stałą premią i ceną: Burza Szału, Szklane Kropki, Kryształowy Rozkwit, Polowanie, Rój, Podwójne Ryzyko, Złota Godzina i Ciemny Tunel. Rotacja powtarza się co 8 fal.
- **Rosnący labirynt** — plansza startuje jako 28×31, na 9. fali rośnie o pierścień do **34×37** (392 kulek), a na 17. fali do **40×43**. Nowe korytarze, dom duchów, tunel i kryształy przesuwają się razem z planszą.
- **Cztery światy zmieniające się z każdą falą** — NEON HARBOR, SUNSET GRID, TOXIC GARDEN i VOID ROYALE. Każdy ma własną paletę (interfejs zmienia akcenty), tło, wygląd ścian, kryształy i aranżację muzyki. Co 4 fale zamyka się pełny cykl (z dodatkowym bonusem), a duchy i tempo rosną w nieskończoność (po 50. fali dodatkowy mnożnik tempa).
- **Krytyczne kęsy, combo i adrenalina** — kryty dają +75 pkt, łańcuch zjadanych duchów to 200 → 400 → 800 → 1600 pkt (×2 w Szału), a przy ostatnim życiu augmenty adrenaliny podbijają tempo i punkty.
- **Tarcze, Druga Szansa i bossowie** — tarcze kumulują się do 5 i każda pochłania jedno zderzenie; **Druga Szansa** odradza na ostatnim życiu; pancerz (Warden, boss, elita Okuty) wymaga kilku ugryzień w Mocy lub Szału, chyba że wzmocnisz obrażenia augmentami.
- **Oprawa** — plakatowa oprawa UI (karty z papieru, twarde cienie, taska z marquee, bezel i panel sterowania automatu), na płótnie sitodrukowe ściany z półtonami i przesuniętymi płytami CMYK, kropki jak nadruki, cząstki, wstrząsy, flesze, smugi, scanline'y CRT oraz w pełni syntezowana muzyka i dziesiątki efektów dźwiękowych (Web Audio, bez plików audio).
- **Dostępność i responsywność** — układ 3-kolumnowy na desktopie, kompaktowy HUD + D-pad i przycisk Szału na telefonie, osobny układ poziomy, obsługa klawiatury, swipe'ów i czytników ekranu (`aria-live`), tryb ograniczonego ruchu, pomoc (`?`) z przyklejonym przyciskiem zamykania.

## Sterowanie

| Akcja | Klawisze / gesty |
| --- | --- |
| Ruch | `↑ ↓ ← →` lub `W A S D`, D-pad na ekranie, swipe po planszy |
| Neonowy Szał | `SPACJA` (gdy Puls = 100%), przycisk „SZAŁ” |
| Pauza / wznów | `P` lub `Esc`, przycisk pauzy |
| Wybór augmentu | kliknięcie karty lub `1` `2` `3` `4` |
| Jak grać | `H` lub przycisk `?` (zamknięcie: `Esc`, `H` lub X) |
| Wycisz dźwięk | `M` lub przycisk głośnika |
| Pełny ekran | `F` |
| Start / ponowna gra | `Enter` na podświetlonym przycisku lub kliknięcie |

Gra automatycznie pauzuje się po ukryciu karty przeglądarki. Rekord, najlepsza fala, liczba biegów i stan wyciszenia zapisują się w `localStorage`.

## Zasady w skrócie

- Kropka = 10 pkt, kulka energii = 50 pkt i Moc na 7,2 s (malejąco o 0,3 s na falę, min. 3,4 s; augmenty mogą wydłużać).
- Duch w Mocy lub Szału = 200 / 400 / 800 / 1600 pkt zależnie od łańcucha; koniec mocy zeruje combo (chyba że augment je chroni).
- Pancerz: każde ugryzienie w Mocy/Szału zdejmuje 1 punkt (więcej z augmentami obrażeń); dopiero po przebiciu pancerza bossa można go zjeść — daje wtedy bonusowe punkty i event `bossDefeated`.
- Kryształ = wartość tieru (100 → 3000 pkt) × mnożniki, plus efekt tieru (niektóre augmenty mogą go podwoić).
- Startujesz z 3 życiami; limit to 5, a legendarne **Powiększone Serce** podnosi go do 6 (i od razu daje +1 życie). Co 10 000 pkt (lub częściej z augmentami) dostajesz dodatkowe życie.
- Tarcze: maks. 5 na raz; każda chroni przed jednym zderzeniem i daje chwilę nietykalności.
- Ukończenie fali = bonus `500 + 150 × numer fali` (bez mnożników) + wybór augmentu; co 4. fala dodatkowo `1000 + 250 × cykl`.
- Śmierć = utrata życia; po stracie ostatniego kończy się bieg i pojawia się podsumowanie statystyk.

## Struktura projektu

```
neon-chomp/
├─ index.html            # szkielet UI, sprite SVG, wszystkie overlaye (papierowe dialogi)
├─ neon-chomp-offline.html # cała gra w jednym pliku (offline, bez serwera) — wynik npm run offline
├─ server.mjs            # serwer statyczny (zero zależności, tryb lokalny i --lan)
├─ start.cmd             # szybki start na Windows (tylko ten komputer)
├─ start-lan.cmd         # szybki start dla telefonu / LAN na Windows
├─ package.json          # skrypty npm start / lan / offline / test
├─ tools/
│  └─ build-offline.mjs  # skleja moduły ES, CSS i fonty w jeden plik HTML (zero zależności)
├─ assets/
│  ├─ favicon.svg
│  └─ fonts/             # Bungee, Saira Condensed, Space Mono (woff2) + licencje OFL
├─ src/
│  ├─ constants.js       # stałe, tuning, definicje duchów, harmonogram trybów
│  ├─ maze.js            # plansza 28×31 + pierścienie (34×37, 40×43), pellet grid, walidacja
│  ├─ maze-geometry.js   # wyznaczanie pętli ścian dla renderera
│  ├─ biomes.js          # 4 światy (zmiana co falę) + 8 tierów kryształów
│  ├─ mutators.js        # 8 Zakłóceń i ich rotacja
│  ├─ upgrades.js        # katalog augmentów, synergie, statystyki pochodne, losowanie ofert
│  ├─ augments/          # karty pogrupowane tematycznie (dots, frenzy, ghosts, defense, crystals, …)
│  ├─ engine.js          # deterministyczny silnik gry (czysty JS, bez DOM)
│  ├─ renderer.js        # Canvas 2D w stylu sitodruku: świat, duchy, Pac-Man, półtony, banery
│  ├─ fx.js              # cząstki, pierścienie, smugi, wstrząsy, flesze
│  ├─ audio.js           # syntezator muzyki i SFX (Web Audio)
│  ├─ main.js            # warstwa prezentacji: HUD, overlaye, wejście, zapis
│  └─ styles.css         # cały styl: plakatowy interfejs, responsive, a11y
└─ tests/                # testy node:test (silnik, overhaul, labirynt, augmenty, UI, serwer, offline)
```

Silnik (`engine.js`) nie dotyka DOM ani `Math.random` w sposób niekontrolowany — losowość wstrzykuje się przez `new Game({ rng })`, a cała komunikacja ze światem zewnętrznym idzie przez kolejkę zdarzeń `drainEvents()`. Dzięki temu logika jest w pełni testowalna w Node. Pod `?debug=1` gra udostępnia `window.__NEON_CHOMP__` (między innymi `game`, `renderer`, `fx`, `synth`, `save`, `ui`) do diagnostyki i testów w przeglądarce.

### Wydajność

- **Cache warstw w `renderer.js`** — tło świata (gradient, półtony, znaki cięcia, gwiazdy), ściany labiryntu, kropki (jedna warstwa offscreen czyszczona punktowo po zjedzeniu) i sprite'y poświaty są renderowane raz i wklejane jednym `drawImage` na klatkę.
- **Zero `shadowBlur` w pętli gry** — poświaty, aure, duchy, Pac-Man i efekty cząsteczkowe korzystają z gotowych sprite'ów i płaskich konturów; gradienty dynamiczne powstają tylko tam, gdzie są rzadkie (baner, kryształ).
- **Lekki HUD** — `updateHUD()` zapisuje do DOM tylko zmienione wartości, a `.m-chip` są cache'owane.
- **Bez blura i blendowania na pełnym ekranie** — nakładki i pasek górny nie używają `backdrop-filter`, a ziarno tła nie wymusza mieszania kompozytora każdej klatki.
- **Adaptacyjna rozdzielczość** — jeśli przez ~2 s średni czas klatki przekracza 24 ms, `main.js` schodzi z DPR canvasu 2 → 1.5 → 1 (UI pozostaje ostre).

## Testy

```bash
npm test
```

Testy (`node --test`, 95 testów w 7 plikach):

- `engine.test.mjs` (37) — start, pauza, kropki, kryty, kulki energii, Moc, Szał, combo, tarcze, śmierć, kryształy, życia, magnes, powrót duchów do bazy i augmenty,
- `upgrades.test.mjs` (16) — katalog 108 + 4 Przeciążenia, 34 synergie z realnym efektem, `computeStats`, limit kryta i magnesu, losowanie i ważenie ofert, boost kart dopełniających synergię, puste pule, `Szeroki Wybór`, limit `extraLife`,
- `overhaul.test.mjs` (20) — rosnący labirynt (28×31 → 34×37 → 40×43), Zakłócenia, nowe archetypy duchów (Shade, Dasher, Wraith), boss i elity, pancerz, wszystkie 8 efektów kryształów, Druga Szansa, wielokrotne tarcze z regeneracją, złote kropki, aktywacja synergii w drafcie i karty Przeciążenia,
- `maze.test.mjs` (7) — geometria i walidacja plansz, rotacja światów i cykli,
- `ui-contract.test.mjs` (9) — spójność ID między `index.html` i `main.js`, ikony SVG, pliki fontów i licencje, zbilansowane nawiasy CSS, szerokość sceny na szerokich ekranach,
- `server.test.mjs` (4) — typy MIME, ochrona przed path traversal, 404/405, adresy LAN i parsowanie opcji `--lan` / `--port` / `--host`,
- `offline.test.mjs` (2) — samodzielny plik `neon-chomp-offline.html`: brak zewnętrznych odwołań, fonty i ikona w data URI, poprawna składnia skryptu, zgodność pliku ze źródłami.

## Licencje

- Kod gry: MIT.
- Fonty w `assets/fonts/` (SIL Open Font License 1.1):
  - **Bungee** — David Jonathan Ross (`OFL-Bungee.txt`),
  - **Saira Condensed** — Omnibus-Type (`OFL-SairaCondensed.txt`),
  - **Space Mono** — Colophon Foundry (`OFL-SpaceMono.txt`).
  - W katalogu pozostają też pliki i licencje wcześniejszych fontów **Orbitron** (`OFL-Orbitron.txt`) i **Rajdhani** (`OFL-Rajdhani.txt`).

Miłego szału! 🟡👾
