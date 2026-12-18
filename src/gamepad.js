// Gamepad (Gamepad API) helpers + vibration. Pure-ish: read functions accept a
// Gamepad-like object so they can be unit-tested without a browser.

export const GAMEPAD_DEADZONE = 0.45;
export const GAMEPAD_REPEAT_MS = 140;

/** Snapshot a Gamepad-like object into simple buttons/axes values. */
export function snapshotPad(pad) {
  if (!pad) return null;
  const buttons = [];
  const rawButtons = pad.buttons || [];
  for (let i = 0; i < rawButtons.length; i++) {
    const b = rawButtons[i];
    if (typeof b === 'number') buttons.push(b);
    else if (b && typeof b === 'object') buttons.push(b.pressed ? Math.max(b.value || 0, 1) : 0);
    else buttons.push(0);
  }
  const axes = [];
  const rawAxes = pad.axes || [];
  for (let i = 0; i < rawAxes.length; i++) axes.push(Number(rawAxes[i]) || 0);
  return { index: pad.index || 0, id: pad.id || '', buttons, axes };
}

/** Convert a gamepad snapshot into semantic actions (no timers). */
export function readPadActions(snap) {
  if (!snap) return [];
  const actions = [];
  const b = (i) => (snap.buttons[i] || 0) > 0.5;
  const ax = snap.axes[0] || 0;
  const ay = snap.axes[1] || 0;
  if (b(14) || ax < -GAMEPAD_DEADZONE) actions.push({ type: 'dir', dir: 'left' });
  else if (b(15) || ax > GAMEPAD_DEADZONE) actions.push({ type: 'dir', dir: 'right' });
  if (b(12) || ay < -GAMEPAD_DEADZONE) actions.push({ type: 'dir', dir: 'up' });
  else if (b(13) || ay > GAMEPAD_DEADZONE) actions.push({ type: 'dir', dir: 'down' });
  if (b(0)) actions.push({ type: 'frenzy' }); // A
  if (b(1)) actions.push({ type: 'ability', ability: 'dash' }); // B
  if (b(2)) actions.push({ type: 'ability', ability: 'bomb' }); // X
  if (b(3)) actions.push({ type: 'ability', ability: 'freeze' }); // Y
  if (b(9)) actions.push({ type: 'pause' }); // Start
  if (b(8)) actions.push({ type: 'help' }); // Select / Back
  return actions;
}

/**
 * Edge-detect gamepad actions: returns only newly pressed actions (plus held
 * direction changes) using a previous-state map. Mutates `state.edges`.
 */
export function edgePadActions(snap, state = {}, now = 0) {
  if (!snap) return [];
  const actions = readPadActions(snap);
  const repeatMs = state.repeatMs || GAMEPAD_REPEAT_MS;
  const prev = state.edges || {};
  const next = {};
  const out = [];
  for (const action of actions) {
    const key = action.type === 'dir' ? `dir:${action.dir}` : action.type === 'ability' ? `ability:${action.ability}` : action.type;
    next[key] = true;
    if (!prev[key]) {
      out.push(action);
      state[key + ':at'] = now;
    } else if (action.type === 'dir' && now - (state[key + ':at'] || 0) >= repeatMs) {
      out.push(action);
      state[key + ':at'] = now;
    }
  }
  state.edges = next;
  state.repeatMs = repeatMs;
  return out;
}

/** Pick the first connected gamepad from a GamepadList-like list. */
export function pickActivePad(pads) {
  if (!pads) return null;
  for (let i = 0; i < pads.length; i++) {
    if (pads[i] && pads[i].connected !== false) return pads[i];
  }
  return null;
}

/** Trigger phone vibration when enabled and supported. Returns true if fired. */
export function vibrate(pattern = 30, enabled = true, nav = null) {
  if (!enabled) return false;
  const target = nav || (typeof navigator !== 'undefined' ? navigator : null);
  if (!target || typeof target.vibrate !== 'function') return false;
  try {
    return !!target.vibrate(pattern);
  } catch {
    return false;
  }
}
