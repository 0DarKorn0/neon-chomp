// Interactive tutorial copy (PL/EN) extracted from main.js as a pure module.

export const TUTORIAL_STEPS = Object.freeze({
  pl: Object.freeze([
    {
      title: 'Krok 1: Cel gry',
      text: 'Zjedz wszystkie kropki na planszy, zanim zrobią to duchy. Każda ukończona fala daje premię punktową i wybór augmentu. Gra nie ma ostatniej fali — liczy się jak najdalszy zasięg i wynik. Bieg możesz zapisać w pauzie i wrócić do niego z menu.',
    },
    {
      title: 'Krok 2: Ruch',
      text: 'Sterujesz strzałkami, WASD, krzyżakiem dotykowym albo padem. Na telefonie możesz też przesuwać palcem po planszy. Kierunek zmienisz także przed skrzyżowaniem — Pac-Man skręci, gdy będzie mógł.',
    },
    {
      title: 'Krok 3: Neonowy Szał',
      text: 'Kropki, kulki energii, kryształy i zjadane duchy ładują Puls Szału. Gdy wskaźnik zapłonie, wciśnij SPACJĘ: duchy staną się jadalne i wolniejsze, a punkty rosną. Kolejne duchy w łańcuchu dają 200 → 400 → 800 → 1600 punktów.',
    },
    {
      title: 'Krok 4: Zdolności',
      text: 'Dash (Q) daje chwilową nietykalność i szybki przelot, Bomba (E) rozbija pancerz i odrzuca duchy w promieniu, a Zamrożenie (R) mocno zwalnia wrogów. Ładują się z czasem, kryształami, kontraktami, wydarzeniami i żetonami. Klawisze zmienisz w Ustawieniach.',
    },
    {
      title: 'Krok 5: Automat, kontrakty, pakt i wydarzenia',
      text: 'Od 2. fali masz kontrakt na żetony i punkty. Między falami wydaj żetony w Automacie (przerzut, wyrzucenie karty, życie, stack, kryształ). Po bossie możesz zawrzeć Pakt: legendarny augment w zamian za trwałą klątwę. Co trzecią falę czeka wydarzenie do wyboru — ołtarz, zakład albo kapliczka. Darmowy przerzut, recykling i podwójny wybór pomagają ułożyć draft.',
    },
    {
      title: 'Krok 6: Światy, bossy, iskry i tryby',
      text: 'Sześć światów zmienia muzykę, krańce planszy i przeszkody: od 5. fali pojawiają się taśmy, lód, portale, jednokierunkowe drzwi i pulsujące bramy laserowe (od 9. fali po dwa typy naraz). Pełny cykl to 6 fal. Co 4. fala czeka boss, a od 9. fali także mini-bossy. Za biegi i osiągnięcia zdobywasz Iskry na kosmetyki w Szacie Neonów. W menu wybierzesz Roguelite, Dzienny Bieg, Klasyczny Arcade, Boss Rush oraz Ascension 0–10. Powodzenia!',
    },
  ]),
  en: Object.freeze([
    {
      title: 'Step 1: The goal',
      text: 'Eat every dot on the board before the ghosts get you. Every cleared wave grants a score bonus and an augment choice. There is no final wave — distance and score are what count. You can pause and save a run, then continue it from the menu.',
    },
    {
      title: 'Step 2: Movement',
      text: 'Move with the arrow keys, WASD, the on-screen d-pad or a gamepad. On touch screens you can also swipe on the board. You may queue a turn before a junction — Pac-Man turns as soon as he can.',
    },
    {
      title: 'Step 3: Neon Frenzy',
      text: 'Dots, power pellets, crystals and eaten ghosts charge the Frenzy Pulse. When the dial glows, press SPACE: ghosts become edible and slower while your score multiplier rises. Chain ghosts for 200 → 400 → 800 → 1600 points.',
    },
    {
      title: 'Step 4: Abilities',
      text: 'Dash (Q) grants a burst of speed and brief invulnerability, Bomb (E) shatters armor and blasts nearby ghosts, and Freeze (R) slows enemies dramatically. They recharge over time, from crystals, contracts, events and tokens. Remap keys in Settings.',
    },
    {
      title: 'Step 5: Vending machine, contracts, pacts and events',
      text: 'From wave 2 a wave contract pays tokens and points. Between waves spend tokens in the Vending Machine (reroll, discard, extra life, augment stack, crystal). After a boss you may take a Pact: a legendary augment for a permanent curse. Every third wave offers an inter-wave event — altar, wager or shrine. Free reroll, recycling and double pick help shape your draft.',
    },
    {
      title: 'Step 6: Worlds, bosses, sparks and modes',
      text: 'Six worlds change music, board edges and hazards: from wave 5 you meet belts, ice, portals, one-way doors and pulsing laser gates (two hazard types at once from wave 9). A full cycle is six waves. Every 4th wave has a boss, and from wave 9 also mini-bosses. Runs and achievements earn Sparks for cosmetics in the Neon Wardrobe. The menu offers Roguelite, Daily Run, Classic Arcade, Boss Rush and Ascension 0–10. Good luck!',
    },
  ]),
});

export function tutorialSteps(lang = 'pl') {
  return TUTORIAL_STEPS[lang === 'en' ? 'en' : 'pl'];
}

export function tutorialStepAt(index, lang = 'pl') {
  const steps = tutorialSteps(lang);
  const safeIndex = Math.max(0, Math.min(steps.length - 1, Math.floor(Number(index) || 0)));
  return { steps, index: safeIndex, step: steps[safeIndex] };
}
