// Shared helpers for the Node test-suite.
export function seededRng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Start a run and step through the READY countdown until gameplay begins. */
export function startPlaying(game) {
  game.startRun();
  game.drainEvents();
  let guard = 0;
  while (game.state === 'ready' && guard++ < 400) {
    game.update(0.05);
  }
  game.drainEvents();
  return game;
}

/** Advance the simulation in engine-sized steps until predicate is true. */
export function advanceUntil(game, predicate, { dt = 0.05, maxSteps = 2000 } = {}) {
  for (let i = 0; i < maxSteps; i++) {
    if (predicate()) return true;
    game.update(dt);
  }
  return predicate();
}

/** Advance fixed number of seconds in engine-sized steps. */
export function advance(game, seconds, dt = 0.05) {
  let remaining = seconds;
  while (remaining > 1e-9) {
    const step = Math.min(dt, remaining);
    game.update(step);
    remaining -= step;
  }
}
