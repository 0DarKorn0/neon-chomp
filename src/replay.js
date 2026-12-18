// Replay recordings: seed + timestamped player inputs. Pure module (no DOM,
// no timers) used by the engine to record/play back deterministic runs and by
// the UI to persist/export the last replay.

export const REPLAY_VERSION = 1;
export const REPLAY_MAX_INPUTS = 6000;

export const REPLAY_INPUT_TYPES = Object.freeze([
  'dir',
  'frenzy',
  'ability',
  'upgrade',
  'pact',
  'declinePact',
  'shop',
  'draftMod',
  'event',
]);

export function createRecording(meta = {}) {
  return {
    version: REPLAY_VERSION,
    seed: typeof meta.seed === 'string' ? meta.seed : null,
    mode: typeof meta.mode === 'string' ? meta.mode : 'roguelite',
    ascension: Math.max(0, Math.min(10, Math.floor(Number(meta.ascension) || 0))),
    character: typeof meta.character === 'string' ? meta.character : 'classic',
    score: 0,
    level: 1,
    duration: 0,
    finished: false,
    inputs: [],
  };
}

function cleanNumber(value, min, max, fallback = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n * 1000) / 1000));
}

export function sanitizeInput(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const type = String(raw.type || '');
  if (!REPLAY_INPUT_TYPES.includes(type)) return null;
  const out = { t: cleanNumber(raw.t, 0, 1e7, 0), type };
  if (type === 'dir') {
    if (!['up', 'down', 'left', 'right'].includes(raw.dir)) return null;
    out.dir = raw.dir;
  } else if (type === 'ability') {
    if (!['dash', 'bomb', 'freeze'].includes(raw.ability)) return null;
    out.ability = raw.ability;
  } else if (type === 'upgrade') {
    out.index = Math.max(0, Math.min(9, Math.floor(Number(raw.index) || 0)));
    if (typeof raw.id === 'string' && raw.id.length <= 40) out.id = raw.id;
  } else if (type === 'pact') {
    out.index = Math.max(0, Math.min(9, Math.floor(Number(raw.index) || 0)));
    if (typeof raw.id === 'string' && raw.id.length <= 40) out.id = raw.id;
  } else if (type === 'shop') {
    if (typeof raw.item !== 'string' || raw.item.length > 24) return null;
    out.item = raw.item;
    if (raw.index !== undefined) out.index = Math.max(0, Math.min(9, Math.floor(Number(raw.index) || 0)));
  } else if (type === 'draftMod') {
    if (!['freeReroll', 'recycle', 'doublePick'].includes(raw.mod)) return null;
    out.mod = raw.mod;
    if (raw.index !== undefined) out.index = Math.max(0, Math.min(9, Math.floor(Number(raw.index) || 0)));
  } else if (type === 'event') {
    if (typeof raw.choiceId !== 'string' || raw.choiceId.length === 0 || raw.choiceId.length > 24) return null;
    out.choiceId = raw.choiceId;
  }
  return out;
}

export function normalizeReplay(raw) {
  let source = raw;
  if (typeof raw === 'string') {
    try {
      source = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!source || typeof source !== 'object' || Array.isArray(source)) return null;
  if (source.version !== undefined && source.version !== REPLAY_VERSION) return null;
  if (!Array.isArray(source.inputs)) return null;
  const inputs = [];
  for (const entry of source.inputs) {
    if (inputs.length >= REPLAY_MAX_INPUTS) break;
    const clean = sanitizeInput(entry);
    if (clean) inputs.push(clean);
  }
  // Stable sort by timestamp so inputs with equal t keep their recorded order.
  inputs.sort((a, b) => a.t - b.t);
  return {
    version: REPLAY_VERSION,
    seed: typeof source.seed === 'string' ? source.seed.slice(0, 20) : null,
    mode: typeof source.mode === 'string' ? source.mode.slice(0, 16) : 'roguelite',
    ascension: Math.max(0, Math.min(10, Math.floor(Number(source.ascension) || 0))),
    character: typeof source.character === 'string' ? source.character.slice(0, 24) : 'classic',
    score: Math.max(0, Math.floor(Number(source.score) || 0)),
    level: Math.max(1, Math.floor(Number(source.level) || 1)),
    duration: cleanNumber(source.duration, 0, 1e7, 0),
    finished: !!source.finished,
    inputs,
  };
}

export function serializeReplay(recording) {
  const clean = normalizeReplay(recording);
  return JSON.stringify(clean || createRecording());
}

export function deserializeReplay(text) {
  return normalizeReplay(text);
}

export function finalizeRecording(recording, { score = 0, level = 1, duration = 0, finished = true } = {}) {
  if (!recording) return null;
  recording.score = Math.max(0, Math.floor(Number(score) || 0));
  recording.level = Math.max(1, Math.floor(Number(level) || 1));
  recording.duration = cleanNumber(duration, 0, 1e7, 0);
  recording.finished = !!finished;
  return recording;
}

/** Human-readable summary line for the replay list. */
export function replaySummary(recording) {
  const rec = normalizeReplay(recording);
  if (!rec) return '';
  const minutes = Math.floor(rec.duration / 60);
  const seconds = Math.floor(rec.duration % 60);
  return `${rec.mode.toUpperCase()} • seed ${rec.seed || '—'} • fala ${rec.level} • ${rec.score} pkt • ${minutes}:${String(seconds).padStart(2, '0')}`;
}
