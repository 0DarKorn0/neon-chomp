# NEON CHOMP

Neonowy roguelite inspirowany klasycznym Pac-Manem — w wersji **1.1.1**: **4 tryby gry** (Roguelite, Klasyczny Arcade, Dzienny Bieg, Boss Rush), **122 karty** (108 augmentów + 6 ewolucji + 8 Przeciążenia), **34 synergie**, **5 światów**, **16 Zakłóceń**, **18 duchów** (w tym 4 bossy i 2 mini-bossy), **hazardy planszy**, **automat między falami**, **pakt klątwa za legendę**, **aktywne zdolności Dash / Bomba / Zamrożenie**, **kontrakty fal**, **ascension 0–10**, **16 osiągnięć**, **4 kapsuły startowe**, **samouczek**, **powtórki**, **karta wyniku PNG**, **PWA** i pełne **PL/EN**. Gra nie ma ostatniej fali.

Całość działa w czystym JavaScripcie (ES modules + Canvas 2D + Web Audio), **bez żadnych zależności runtime** i bez build-stepu. Oprawa to autorski styl **riso-arcade'owego plakatu na CRT-owym automacie**: atramentowe tło z półtonami i ziarnem, kremowe karty z twardym cieniem, jaskrawe plamy czerwieni, cyjanu, żółci i magenty oraz fonty Bungee / Saira Condensed / Space Mono.

## Uruchomienie

### Najprościej: jeden plik offline (bez serwera, Node i internetu)

**`neon-chomp-offline.html`** (ok. 1,3 MB) to cała gra w jednym pliku — skrypty, style, fonty i ikona są w nim osadzone. Skopiuj go na pendrive, wyślij mailem / przez komunikator albo wrzuć do chmury i otwórz dwuklikiem w przeglądarce (na komputerze lub Androidzie). Działa z `file://`, bez serwera, instalacji programów i połączenia z siecią — bez żadnych requestów sieciowych. Na iPhone lokalne pliki HTML bywają uciążliwe — tam najpewniejszy jest hosting z sekcji niżej (albo `neon-chomp-offline.html` wrzucony na dowolny darmowy hosting).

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
- **Publiczny link (telefon poza domem, każdy komputer):** gra to zwykłe pliki statyczne — wrzuć folder na darmowy hosting: Netlify Drop (przeciągnij folder `neon-chomp` na https://app.netlify.com/drop), Cloudflare Pages, GitHub Pages lub itch.io (ZIP z `index.html` w środku, opcja „This file will be played in the browser”). Dostajesz adres HTTPS działający wszędzie; rekordy zapisują się osobno w każdej przeglądarce (`localStorage`). Na `http://localhost` / `https://` gra jest też **PWA**: rejestruje service worker, cache'uje powłokę (58 pozycji) i pozwala dodać ją do ekranu głównego.

> Nie otwieraj `index.html` dwuklikiem (`file://`) — przeglądarki blokują wtedy zewnętrzne moduły ES i fonty. Do otwierania z dysku służy `neon-chomp-offline.html`; `index.html` wymaga `http://` lub `https://`. PWA (manifest, ikony dotykowe, service worker) ładuje się wyłącznie na `http:`/`https:` — plik offline pozostaje w 100% samowystarczalny i nie wykonuje żadnych żądań sieciowych.

## Co nowego w wersji 1.1.1

Wydanie porządkowe po feedbacku z ekranów v1.1.0 —— 8 poprawek UI/UX + nowa opcja mobilna:

1. **Tabliczka „WSTAW MONETĘ” / „INSERT COIN”** na panelu sterowania automatu jest tłumaczona (PL/EN) i mieści się w ramce na każdej szerokości.
2. **Wyrównanie obudowy automatu** — marquee, bezel, panel sterowania, wewnętrzna ramka i canvas mają wspólną oś również na węższych i większych ekranach.
3. **Menu nie skacze przy zmianie trybu** — na desktopie (≥1200 px) pole konfiguracji ma stałą wysokość (276 px), a przyciski Start i akcje zostają w miejscu dla wszystkich 4 trybów; w trybie klasycznym i Boss Rush w tym miejscu pojawiają się chipsy z faktami (`menu.brief.*`). Menu jest wyrównane do góry na każdej szerokości, a na 1024×768 mieści się bez przewijania.
4. **Przycisk „ODTWÓRZ BIEG” / „LAST REPLAY”** mieści się w rzędzie przycisków pomocniczych (1440–2560 px, PL/EN).
5. **Posiadane augmenty w drafcie** — nowy panel „POSIADANE AUGMENTY” (chipsy z ikoną, nazwą i stackiem) oraz linia aktywnych synergii między paktem a kartami do wyboru; draft z paktem na fali 4/8/… nadal mieści się na 1440×900 i 1280×720.
6. **Kapsuły startowe z podglądem szczegółów** — zablokowane kapsuły nie pokazują już natywnych tooltipów; najechanie lub dotknięcie pokazuje ich opis, efekt i wymagane trofeum w panelu szczegółów pod listą.
7. **Zamiana stron sterowania dotykowego** — nowa opcja w Ustawieniach („Zamień strony sterowania dotykowego (D-pad po prawej)”) zamienia miejscami D-pad i przyciski akcji na telefonie/tablecie (PL/EN, zapis w `save.settings.touchSwap`, domyślnie wyłączona).
8. **Skalowanie UI na dużych monitorach** — nowe progi gęstości: ≥1600×900 (czytelniejszy HUD, większy automat, szersze menu i nakładki), ≥2200×1200 (2560×1440: automat 1040 px, stage do 2120 px, większe fonty i dialogi), kompaktowy układ dla niskich laptopów (1280×720, 1366×768) oraz dla tabletu 1024×768. Nakładki (ustawienia, osiągnięcia, statystyki, samouczek, pomoc, sklep, pauza, draft) mieszczą się bez przycinania na 1280–2560 px.

Stan wydania: **174 testy** (`npm test`) i **12/12 e2e** (`npm run e2e`), offline `neon-chomp-offline.html` z 30 modułami, cache PWA `neon-chomp-v1.1.1`.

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
- **Roguelite: 122 karty i draft po każdej fali** — wybierasz 1 kartę z 3 (albo 4 z augmentem **Szeroki Wybór**): 39 zwykłych, 53 rzadkie, 12 epickich, 4 legendarne + 6 ewolucji + 8 Przeciążenia. Stacki sumują się (od 1 do 6 kopii), a karty zmieniają sposób gry: ekonomia, ryzyko, tarcze, magnes, obrażenia bossów, kryształy, łańcuchy, zdolności i wiele więcej.
- **34 synergie (28 par + 6 trio)** — łączenie konkretnych augmentów daje premie wykraczające poza zwykłe sumowanie stacków. Karty dopełniające synergię są **2,4× częściej** losowane w drafcie, mają złotą ramkę i podpowiedź, czego brakuje. 51 augmentów bierze udział w synergiach.
- **8 kryształów z prawdziwymi efektami** — od Cyjanowego Kryształu do Rdzenia Nieskończoności (100 → 3000 pkt): Zryw (Puls + przyspieszenie), Moc, Gorączka Złota (×1,5 pkt), tarcza, życie, magnes, bańka czasu (spowolnienie duchów + nietykalność) i Rdzeń (Puls + Moc + Gorączka + tarcza). Pojawiają się po zjedzeniu ~30% kropek i znikają po 9,5 s.
- **18 duchów** — 4 klasyczne (Blinky, Pinky, Inky, Clyde), 4 archetypy z 1.0 (Shade, Warden, Dasher, Wraith), 4 nowe z 1.1 (Mimik, Splitter, Blinker, Strażnik), 4 bossy (Overlord, Harbinger, Władca Popiołu, Architekt Pustki), 2 mini-bossy (Strażnik Wrót, Bliźniaki) i Sługa przywoływany przez Architekta. Co 4. falę jest boss, a od 9. fali na nieparzystych falach mini-boss; od 4. fali jeden z duchów jest elitarny (Furia, Złocony, Okuty).
- **16 Zakłóceń** — od 2. fali każda fala ma inną zasadę ze stałą premią i ceną (m.in. Lustrzany Labirynt, Gęsta Mgła, Śliskie Korytarze, Godziny Szczytu); rotacja bez powtórzeń w cyklu.
- **5 światów i hazardy planszy** — NEON HARBOR, SUNSET GRID, TOXIC GARDEN, VOID ROYALE i PRISM CATHEDRAL. Każdy ma własną paletę, tło, ściany, kryształy i muzykę. Od 5. fali dochodzą taśmy, lodowisko, portale i drzwi jednokierunkowe.
- **Rosnący labirynt** — plansza startuje jako 28×31, na 9. fali rośnie o pierścień do **34×37** (392 kulek), a na 17. fali do **40×43**. Nowe korytarze, dom duchów, tunel i kryształy przesuwają się razem z planszą.
- **Krytyczne kęsy, combo i adrenalina** — kryty dają +75 pkt, łańcuch zjadanych duchów to 200 → 400 → 800 → 1600 pkt (×2 w Szału), a przy ostatnim życiu augmenty adrenaliny podbijają tempo i punkty.
- **Tarcze, Druga Szansa, bossowie i ewolucje** — tarcze kumulują się do 5 i każda pochłania jedno zderzenie; **Druga Szansa** odradza na ostatnim życiu; pancerz (Warden, boss, elita Okuty, klątwa Pancerny Boss) wymaga kilku ugryzień w Mocy lub Szału, chyba że wzmocnisz obrażenia augmentami. Ewolucje zamieniają dopalone karty w nowe legendy.
- **Oprawa** — plakatowa oprawa UI (karty z papieru, twarde cienie, taska z marquee, bezel i panel sterowania automatu), na płótnie sitodrukowe ściany z półtonami i przesuniętymi płytami CMYK, kropki jak nadruki, cząstki, wstrząsy, flesze, smugi, scanline'y CRT oraz w pełni syntezowana muzyka (7 utworów) i 38 efektów dźwiękowych (Web Audio, bez plików audio).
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

Domyślne klawisze (`DEFAULT_KEYS` w `src/meta.js`): ruch — strzałki, Szał — `Space`, Dash — `KeyQ`, Bomba — `KeyE`, Zamrożenie — `KeyR`. W ustawieniach można je zmienić (Esc anuluje, duplikat jest odrzucany). Gra automatycznie pauzuje się po ukryciu karty przeglądarki. Rekord, najlepsza fala, liczba biegów, wyciszenie, ustawienia, osiągnięcia, kapsuły, historia, top 10 arcade, dziennik dnia, samouczek i ostatnia powtórka zapisują się w `localStorage` (`neon-chomp-save-v1`).

## Zasady w skrócie

- Kropka = 10 pkt, kulka energii = 50 pkt i Moc na 7,2 s (malejąco o 0,3 s na falę, min. 3,4 s; augmenty mogą wydłużać).
- Duch w Mocy lub Szału = 200 / 400 / 800 / 1600 pkt zależnie od łańcucha; koniec mocy zeruje combo (chyba że augment je chroni).
- Pancerz: każde ugryzienie w Mocy/Szału zdejmuje 1 punkt (więcej z augmentami obrażeń); dopiero po przebiciu pancerza bossa można go zjeść — daje wtedy bonusowe punkty i event `bossDefeated`.
- Kryształ = wartość tieru (100 → 3000 pkt) × mnożniki, plus efekt tieru (niektóre augmenty mogą go podwoić).
- Zdolności: ładują się automatycznie (Dash ~5,5%/s, Bomba ~3,4%/s, Zamrożenie ~4,0%/s), startują z 45% ładunku, a kryształy i augmenty przyspieszają ładowanie. Dash daje chwilową nietykalność, Bomba odsyła zwykłe duchy do domu i zdejmuje pancerz bossom, Zamrożenie spowalnia wszystkie duchy.
- Żetony: +2 za każdą falę bossową, +2 (lub więcej z augmentami) za wykonany kontrakt, z kryształów i wybranych kart; w automacie: Przerzut 2, Wyrzuć kartę 1, Dodatkowe życie 4, Ulepsz augment 3, Losowy kryształ 2 (ceny modyfikuje Inżynier i augmenty). Żetony nie przechodzą do save — są tylko w biegu.
- Pakt po bossie: legendarny augment od razu + jedna trwała klątwa (Szybkie Cienie, Krótka Moc, Kruchy Szał, Szklane Życie, Złamane Tarcze lub Pancerny Boss); można odmówić i wybrać zwykłą kartę.
- Startujesz z 3 życiami; limit to 5, a legendarne **Powiększone Serce** podnosi go do 6 (i od razu daje +1 życie). Co 10 000 pkt (lub częściej z augmentami) dostajesz dodatkowe życie.
- Tarcze: maks. 5 na raz; każda chroni przed jednym zderzeniem i daje chwilę nietykalności.
- Ukończenie fali = bonus `500 + 150 × numer fali` (bez mnożników) + wybór augmentu; co 4. fala dodatkowo `1000 + 250 × cykl`.
- Śmierć = utrata życia; po stracie ostatniego kończy się bieg i pojawia się podsumowanie statystyk (z przyciskami: Zagraj ponownie, Karta wyniku PNG, Zapisz powtórkę, Menu).

## Struktura projektu

```
neon-chomp/
├─ index.html               # szkielet UI, sprite SVG, wszystkie overlaye (papierowe dialogi)
├─ neon-chomp-offline.html  # cała gra w jednym pliku (offline, bez serwera) — wynik npm run offline
├─ manifest.webmanifest     # manifest PWA (ikony 192/512, theme-color, display standalone)
├─ sw.js                    # service worker (module worker; precache 58 pozycji z src/pwa.js)
├─ server.mjs               # serwer statyczny (zero zależności, tryb lokalny i --lan, MIME .webmanifest)
├─ start.cmd                # szybki start na Windows (tylko ten komputer)
├─ start-lan.cmd            # szybki start dla telefonu / LAN na Windows
├─ package.json             # skrypty npm start / dev / lan / offline / test / e2e; zero zależności
├─ .github/workflows/ci.yml # CI: Node 20/22, testy, offline diff, e2e, artefakty
├─ tools/
│  ├─ build-offline.mjs     # skleja moduły ES, CSS i fonty w jeden plik HTML (zero zależności)
│  └─ e2e.mjs               # testy e2e w Chromium: serwer statyczny + klient CDP na WebSocket
├─ assets/
│  ├─ favicon.svg
│  ├─ icon-192.png, icon-512.png  # ikony PWA
│  └─ fonts/                # Bungee, Saira Condensed, Space Mono (woff2) + licencje OFL
├─ src/
│  ├─ constants.js          # stałe, tuning, definicje 18 duchów, bossy, mini-bossy, harmonogram
│  ├─ maze.js               # plansze 28×31 + pierścienie (34×37, 40×43), pellet grid, walidacja
│  ├─ maze-geometry.js      # wyznaczanie pętli ścian dla renderera
│  ├─ biomes.js             # 5 światów + 8 tierów kryształów
│  ├─ mutators.js           # 16 Zakłóceń i ich rotacja
│  ├─ upgrades.js           # katalog (108 + 6 ewolucji + 8 Przeciążenia), synergie, statystyki, draft
│  ├─ augments/             # karty pogrupowane tematycznie (importowane tylko przez upgrades.js)
│  ├─ abilities.js          # definicje zdolności Dash / Bomba / Zamrożenie
│  ├─ contracts.js          # 7 kontraktów fal
│  ├─ pacts.js              # 6 klątw i logika paktu
│  ├─ shop.js               # 5 pozycji automatu
│  ├─ hazards.js            # taśmy, lodowisko, portale, drzwi (od 5. fali)
│  ├─ modes.js              # tryby, seedy (daily/weekly), ascension 0–10, RNG
│  ├─ meta.js               # save, ustawienia, osiągnięcia (16), kapsuły (4), eksport/import, statystyki
│  ├─ replay.js             # format powtórek, sanityzacja i podsumowanie
│  ├─ gamepad.js            # Gamepad API + wibracje (czyste funkcje)
│  ├─ sharecard.js          # dane i rysowanie karty wyniku PNG 1200×1600
│  ├─ i18n.js               # słowniki PL/EN, selektory tłumaczeń
│  ├─ pwa.js                # manifest, lista PWA_ASSETS, instalacja linków i rejestracja SW
│  ├─ engine.js             # deterministyczny silnik gry (czysty JS, bez DOM)
│  ├─ renderer.js           # Canvas 2D w stylu sitodruku: świat, duchy, Pac-Man, hazardy, mgła, banery
│  ├─ fx.js                 # cząstki, pierścienie, smugi, wstrząsy, flesze
│  ├─ audio.js              # syntezator: 7 utworów + 38 SFX (Web Audio)
│  ├─ main.js               # warstwa prezentacji: HUD, overlaye, wejście, zapis, PWA
│  └─ styles.css            # cały styl: plakatowy interfejs, responsive, a11y
└─ tests/                   # testy node:test (11 plików + helpers.mjs)
```

Silnik (`engine.js`) nie dotyka DOM ani `Math.random` w sposób niekontrolowany — losowość wstrzykuje się przez `new Game({ rng, seed, mode, ascension, character })`, a cała komunikacja ze światem zewnętrznym idzie przez kolejkę zdarzeń `drainEvents()`. Dzięki temu logika jest w pełni testowalna w Node, działają seedy, daily i powtórki. Pod `?debug=1` gra udostępnia `window.__NEON_CHOMP__` (między innymi `game`, `renderer`, `fx`, `synth`, `save`, `ui`, `processEvents`, `showUpgradeOverlay`, `startRun`, `startReplay`) do diagnostyki i testów w przeglądarce.

### Zapis i eksport

- Klucz `localStorage`: `neon-chomp-save-v1`; `loadSave()` normalizuje typy i dokłada brakujące pola (`normalizeSave` w `src/meta.js`).
- Pola: `bestScore`, `bestWave`, `runs`, `muted`, `settings` (muzyka/SFX, `musicOn`, `reduceFx`, `lang`, `vibration`, `touchSwap`, `highContrast`, `bigHud`, `keys`), `achievements`, `unlockedCharacters`, `character`, `bestAscension`, `daily`, `history`, `classicTop`, `tutorialDone`, `lastReplay`, `stats`.
- Ustawienia → Zapisz: **EKSPORTUJ ZAPIS (JSON)** pobiera `neon-chomp-save.json` (`{ app: 'neon-chomp', version, save }`), **IMPORTUJ ZAPIS** waliduje plik i odrzuca śmieci bez zmiany save, **RESETUJ ZAPIS** pyta o potwierdzenie.

### PWA

- `manifest.webmanifest` jest generowany z `MANIFEST` w `src/pwa.js` (test `tests/pwa.test.mjs` pilnuje zgodności), a `PWA_ASSETS` (58 pozycji: wszystkie 30 modułów, fonty, ikony, manifest, favicon, `./` i `./index.html`) to jedyne źródło listy precache.
- `sw.js` to **module worker** importujący `PWA_CACHE_NAME` i `PWA_ASSETS` z `./src/pwa.js`; nawigacje obsługuje network-first z fallbackiem do cache, zasoby cache-first z cichym odświeżaniem w tle. Stare cache są usuwane przy aktywacji.
- `main.js` woła `installPwaHead({ doc, loc })` (dodaje link manifestu i apple-touch-icon tylko na `http:`/`https:`) oraz rejestruje SW z `{ scope: './', type: 'module' }`. Na `file://` (w tym `neon-chomp-offline.html`) nic się nie rejestruje i nie ma żadnych linków PWA.

### Wydajność

- **Cache warstw w `renderer.js`** — tło świata (gradient, półtony, znaki cięcia, gwiazdy), ściany labiryntu, kropki (jedna warstwa offscreen czyszczona punktowo po zjedzeniu) i sprite'y poświaty są renderowane raz i wklejane jednym `drawImage` na klatkę.
- **Zero `shadowBlur` w pętli gry** — poświaty, aure, duchy, Pac-Man i efekty cząsteczkowe korzystają z gotowych sprite'ów i płaskich konturów; jedyne użycie `shadowBlur` (22 → 0) jest w cache'owanym `getOrbSprite`, a `render()` startuje z `shadowBlur = 0` (pilnuje tego `tests/ui-contract.test.mjs`).
- **Lekki HUD** — `updateHUD()` zapisuje do DOM tylko zmienione wartości (sygnatury kontraktu, klątw, seeda, mutatora), a `.m-chip` są cache'owane.
- **Bez blura i blendowania na pełnym ekranie** — nakładki i pasek górny nie używają `backdrop-filter`, a ziarno tła nie wymusza mieszania kompozytora każdej klatki.
- **Adaptacyjna rozdzielczość** — jeśli przez ~2 s średni czas klatki przekracza 24 ms, `main.js` schodzi z DPR canvasu 2 → 1.5 → 1 (UI pozostaje ostre).

## Testy

```bash
npm test        # 174 testy node:test w 11 plikach
npm run e2e     # 12 kroków e2e w Chromium (headless, zero zależności) + zrzuty w e2e-shots/
```

Testy jednostkowe i kontraktowe (`node --test`, **174 testy w 11 plikach** + `helpers.mjs`):

- `engine.test.mjs` (37) — start, pauza, kropki, kryty, kulki energii, Moc, Szał, combo, tarcze, śmierć, kryształy, życia, magnes, powrót duchów do bazy i augmenty,
- `upgrades.test.mjs` (16) — katalog 108 + 4 Przeciążenia, 34 synergie z realnym efektem, `computeStats`, limit kryta i magnesu, losowanie i ważenie ofert, boost kart dopełniających synergię, puste pule, `Szeroki Wybór`, limit `extraLife`,
- `overhaul.test.mjs` (20) — rosnący labirynt (28×31 → 34×37 → 40×43), Zakłócenia, archetypy duchów (Shade, Dasher, Wraith), boss i elity, pancerz, wszystkie 8 efektów kryształów, Druga Szansa, wielokrotne tarcze z regeneracją, złote kropki, aktywacja synergii w drafcie i karty Przeciążenia,
- `maze.test.mjs` (7) — geometria i walidacja plansz, rotacja światów i cykli,
- `audio.test.mjs` (13) — struktura 7 utworów, sekcje, warstwy, limity gainów, 38 metod `sfx*`, brak `Math.random` w schedulerze, miękkie krzywe,
- `v11-engine.test.mjs` (23) — tryby (classic/daily/bossrush/roguelite), seedy i ascension, kapsuły, 16 Zakłóceń (w tym brak inwersji sterowania), 4 nowe archetypy, 4 bossy i mini-bossy, hazardy, pakt i klątwy, kontrakty, sklep i żetony, zdolności, ewolucje, narzędzia draftu (reroll/recycle/double pick), eventy, powtórki i determinizm,
- `v11-modules.test.mjs` (20) — `modes.js`, `meta.js` (save/export/import/osiągnięcia/statystyki), `pacts.js`, `contracts.js`, `shop.js`, `hazards.js`, `replay.js`, `abilities.js`, `gamepad.js`, `sharecard.js`, `i18n.js`, `pwa.js`,
- `ui-contract.test.mjs` (24) — spójność ID między `index.html` i `main.js`, semantyka nakładek (dialog/alertdialog/status, `hidden`), ikony SVG, klucze i18n PL/EN, brak inwersji sterowania, klasy CSS, czytelność kart augmentów (≥16 px, ciemny atrament), zero `shadowBlur` poza sprite'em, brak transform/filter na obudowie automatu, klawisze domyślne, fonty i licencje, zbilansowane nawiasy CSS, a od 1.1.1: chipsy trybów, panel posiadanych augmentów w drafcie, podgląd zablokowanych kapsuł, `touchSwap` i progi desktopowe 1600/2200 px,
- `pwa.test.mjs` (8) — manifest zgodny z `MANIFEST`, ikony PNG 192/512, kompletność i unikalność `PWA_ASSETS` (58), spójność `PWA_CACHE_NAME` z wersją `package.json`, kontrakt `sw.js`, wstrzykiwanie linków tylko na http(s), workflow CI, kontrakt harnessu e2e,
- `server.test.mjs` (4) — typy MIME, ochrona przed path traversal, 404/405, adresy LAN i parsowanie opcji `--lan` / `--port` / `--host`,
- `offline.test.mjs` (2) — samodzielny plik `neon-chomp-offline.html` (30 modułów): brak zewnętrznych odwołań, fonty i ikona w data URI, poprawna składnia skryptu, zgodność pliku ze źródłami.

### Testy e2e w przeglądarce

`npm run e2e` (`node tools/e2e.mjs`) nie wymaga żadnych paczek npm ani Playwrighta: sam szuka Chrome/Edge (`CHROME_PATH` ma priorytet), uruchamia go headless z losowym profilem, podnosi `createStaticServer()` na efemerycznym porcie `127.0.0.1` i steruje stroną przez CDP (własny, minimalny klient WebSocket na `node:net`). Kroki:

1. start po `http://` w menu, linki PWA, mieszczenie się menu na 1440×900, zrzut `e2e-01-menu.png`,
2. rejestracja service workera, cache `neon-chomp-v1.1.1` z ≥50 pozycjami i `index.html`,
3. tryby w menu, normalizacja seeda, ascension, zablokowane kapsuły,
4. nakładki: ustawienia (suwaki, checkboxy, remap 8 akcji, język), osiągnięcia (16 kart), statystyki, samouczek, pomoc,
5. start biegu roguelite z seeda `E2E42`, zrzut `e2e-02-run.png`,
6. zdolności Dash/Bomba/Zamrożenie z klawiatury (`Q`/`E`/`R`) i licznik użyć,
7. pauza `P` i powrót przyciskiem Wznów,
8. draft po ukończeniu fali: 3 karty, opis ≥16 px, darmowy przerzut, zrzut `e2e-03-draft.png`,
9. automat: 5 pozycji, zakup Przerzutu, powrót do draftu, wybór karty → fala 2,
10. offline `file://…/neon-chomp-offline.html?debug=1`: brak linków PWA i SW, zero zewnętrznych requestów, start biegu, zrzut `e2e-04-offline-run.png`,
11. widok mobilny 390×844 (DPR 2): brak poziomego przewijania, czytelne przyciski i canvas, zrzuty `e2e-05-mobile-menu.png`, `e2e-06-mobile-run.png`,
12. brak błędów konsoli, wyjątków i wpisów `Log` poziomu error.

Zrzuty trafiają do `e2e-shots/` (gitignored); przy błędzie skrypt zapisuje `failure-NN.png` i kończy się kodem 1. W CI (`.github/workflows/ci.yml`) ten sam zestaw kroków działa na Node 20 i 22, a zrzuty są uploadowane jako artefakt.

## Licencje

- Kod gry: MIT.
- Fonty w `assets/fonts/` (SIL Open Font License 1.1):
  - **Bungee** — David Jonathan Ross (`OFL-Bungee.txt`),
  - **Saira Condensed** — Omnibus-Type (`OFL-SairaCondensed.txt`),
  - **Space Mono** — Colophon Foundry (`OFL-SpaceMono.txt`).
  - W katalogu pozostają też pliki i licencje wcześniejszych fontów **Orbitron** (`OFL-Orbitron.txt`) i **Rajdhani** (`OFL-Rajdhani.txt`).

Miłego szału! 🟡👾
