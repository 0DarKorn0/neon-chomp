// NEON CHOMP — procedural soundtrack + sound design (Web Audio, zero assets).
//
// Layered:
//   - Pure song data (CHORD_INTERVALS, DRUM_STYLES, STYLES, ARRANGEMENTS,
//     TRACKS, compileTrack, validateTracks) — testable in Node without an
//     AudioContext. Every track is an eight-or-more-bar arrangement compiled
//     into a flat list of per-16th-step instrument events.
//   - Synth: mixer (music pump/sidechain -> track compressor -> music gain ->
//     limiter -> master, separate SFX bus, procedural convolution reverb,
//     ping-pong tempo delays, vinyl crackle / air beds) and a look-ahead step
//     scheduler that plays each biome's song, the boss theme, the menu theme
//     and an extra frenzy layer on top of any gameplay track.
//   - SFX: layered, soft-attack one-shots (formant "waka" chomp, FM bells,
//     filtered sub thumps) — never raw piercing beeps.
//
// v1.4.0 "oprawa dźwiękowa": six approved studio styles drive the eight songs:
//   A Neon Noir Groove     -> harbor
//   B Italo Synth-Funk     -> sunset + cathedral (bright, glassy variant)
//   C Lo-fi Arcade Chillhop-> menu
//   D Deep Electro Warehouse -> toxic + reactor (hot, tense variant)
//   E Dark Cinematic Synth -> void
//   F Boss Breakbeat Funk  -> boss
//
// All randomness is a deterministic integer hash (`hash01`), so both song
// compilation and playback are fully reproducible.

export const AUDIO_LIMITS = Object.freeze({
  master: 0.85,
  music: 0.44,
  sfx: 0.78,
  maxVoiceGain: 0.3,
  maxMelodyGain: 0.09,
  maxPadGain: 0.06,
  maxDrumGain: 0.6,
  maxSfxGain: 0.3,
  pumpFloor: 0.58,
});

export const DEFAULT_VOLUMES = Object.freeze({ music: 0.85, sfx: 0.9 });

export const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

export const CHORD_INTERVALS = Object.freeze({
  min: [0, 3, 7],
  maj: [0, 4, 7],
  min7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  dom7: [0, 4, 7, 10],
  min9: [0, 3, 7, 10, 14],
  maj9: [0, 4, 7, 11, 14],
  dom9: [0, 4, 7, 10, 14],
  min11: [0, 3, 7, 10, 14, 17],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  add9: [0, 4, 7, 14],
  min6: [0, 3, 7, 9],
  dom7b9: [0, 4, 7, 10, 13],
  min7b5: [0, 3, 6, 10],
  dom7s11: [0, 4, 7, 10, 18],
  six: [0, 4, 7, 9],
  maj7s11: [0, 4, 7, 11, 18],
  dim: [0, 3, 6],
});

/** Chord voicing: intervals of `quality` stacked on MIDI note `base`. */
export function voicing(base, quality = 'min7') {
  return (CHORD_INTERVALS[quality] || CHORD_INTERVALS.min7).map((i) => base + i);
}

/** One bar of harmony: `root` is the bass-octave MIDI note, `notes` sit two octaves above. */
export function chordBar(root, quality = 'min7') {
  const base = root + 24;
  return { root, quality, notes: voicing(base, quality), mroot: base };
}

/** Parse a 16-step pattern (`0 . 12 . -1 ...`); `~` (tie) stays a string, '.'/'-' become null. */
export function parseSteps(pattern) {
  const text = String(pattern).trim();
  // Compact single-character patterns (drums, arps: "x.o.x.o.") vs spaced tokens ("0 . 12 .").
  const tokens = /\s/.test(text) ? text.split(/\s+/) : text.length > 1 ? text.split('') : [text];
  return tokens.map((tok) => {
    if (tok === '.' || tok === '-') return null;
    if (tok === '~') return '~';
    return Number(tok);
  });
}

/** Deterministic 0..1 hash of two integers (used for humanising velocities/timing). */
export function hash01(a, b = 0) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Signed humanisation jitter in seconds, deterministic in `seed`. */
const hum = (seed, amt = 0.004) => (hash01(seed, 17) * 2 - 1) * amt;

export const STYLES = Object.freeze({
  A: Object.freeze({ name: 'Neon Noir Groove', family: 'neo-noir / lo-fi funk' }),
  B: Object.freeze({ name: 'Italo Synth-Funk', family: 'italo disco / synth-funk' }),
  C: Object.freeze({ name: 'Lo-fi Arcade Chillhop', family: 'lo-fi hip-hop / cozy arcade' }),
  D: Object.freeze({ name: 'Deep Electro Warehouse', family: 'electro / deep breakbeat' }),
  E: Object.freeze({ name: 'Dark Cinematic Synth', family: 'dark cinematic / ambient synth' }),
  F: Object.freeze({ name: 'Boss Breakbeat Funk', family: 'action breakbeat / synth-funk' }),
});

// Canonical 16-step drum patterns per style. `x` = accent, `o` = ghost, `.` = rest.
export const DRUM_STYLES = Object.freeze({
  none: {},
  // A — Neon Noir Groove: lazy syncopated kick, rim on 2 & 4, swung hats, 16th shaker.
  noir: {
    kick: 'x......x..x.....',
    rim: '....x.......x...',
    snare: '............x...',
    hat: 'x.o.x.o.x.o.x.o.',
    ohat: '..............x.',
    shaker: 'o.o.o.o.o.o.o.o.',
  },
  // B — Italo Synth-Funk: four on the floor, gated snare + clap, offbeat open hats.
  italo: {
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    clap: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    ohat: '..x...x...x...x.',
    shaker: 'o.o.o.o.o.o.o.o.',
    tom: '.............ooo',
  },
  // C — Lo-fi Arcade Chillhop: dusty boom-bap kick, rim + snare, brushed hats.
  chill: {
    kick: 'x.....x...x.....',
    snare: '....x.......x...',
    rim: '....o.......o...',
    hat: 'x.o.x.o.x.o.x.o.',
    shaker: 'o.o.o.o.o.o.o.o.',
  },
  // D — Deep Electro Warehouse: syncopated electro kick, clap + snare, 16th hats.
  electro: {
    kick: 'x..x....x..x....',
    clap: '....x.......x...',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    ohat: '..x...x...x...x.',
    shaker: 'o.o.o.o.o.o.o.o.',
  },
  // E — Dark Cinematic Synth: slow half-time kick, gated snare on 3, ticking hats.
  cinematic: {
    kick: 'x.........x.....',
    snare: '........x.......',
    clap: '........o.......',
    hat: 'x.o.x.o.x.o.x.o.',
    shaker: 'o.o.o.o.o.o.o.o.',
    tom: '.............ooo',
  },
  // F — Boss Breakbeat Funk: funky breakbeat kick, snare + clap, ghost snares, tom fills.
  breakbeat: {
    kick: 'x..x..x...x.x...',
    snare: '....x.......x..o',
    clap: '....o.......o...',
    hat: 'x.x.x.x.x.x.x.x.',
    ohat: '..x...x...x...x.',
    shaker: 'o.o.o.o.o.o.o.o.',
    tom: '.............ooo',
  },
});

/** Turn a lead string (MIDI notes, '.' rest, '~' tie) into `{ step, note, len }` events. */
export function compileLead(pattern) {
  if (!pattern) return [];
  const tokens = parseSteps(pattern);
  const events = [];
  for (let s = 0; s < tokens.length; s++) {
    const tok = tokens[s];
    if (tok === null || tok === '~') continue;
    let len = 1;
    while (s + len < tokens.length && tokens[s + len] === '~') len++;
    events.push({ step: s, note: tok, len });
  }
  return events;
}

// ---------------------------------------------------------------------------
// Song event vocabulary + gains (shared by validation and the Synth)
// ---------------------------------------------------------------------------
export const EVENT_KINDS = Object.freeze([
  'kick', 'snare', 'clap', 'hat', 'shaker', 'rim', 'tom', 'metal',
  'epiano', 'bell', 'bass', 'pad', 'pluck', 'lead', 'stab', 'drone',
  'swell', 'crackle', 'air', 'duck',
]);

export const DRUM_KINDS = Object.freeze(['kick', 'snare', 'clap', 'hat', 'shaker', 'rim', 'tom', 'metal']);

/** Per-kind upper bound for an event's gain (keeps every track inside AUDIO_LIMITS). */
export const EVENT_GAIN_CAPS = Object.freeze({
  kick: AUDIO_LIMITS.maxDrumGain,
  snare: 0.3,
  clap: 0.24,
  hat: 0.08,
  shaker: 0.05,
  rim: 0.15,
  tom: 0.3,
  metal: 0.09,
  epiano: AUDIO_LIMITS.maxMelodyGain,
  bell: AUDIO_LIMITS.maxMelodyGain,
  pluck: AUDIO_LIMITS.maxMelodyGain,
  lead: AUDIO_LIMITS.maxMelodyGain,
  stab: AUDIO_LIMITS.maxMelodyGain,
  bass: AUDIO_LIMITS.maxVoiceGain,
  pad: AUDIO_LIMITS.maxPadGain,
  drone: AUDIO_LIMITS.maxPadGain,
  swell: AUDIO_LIMITS.maxMelodyGain,
  crackle: 0.03,
  air: 0.03,
});

export const BASS_VOICES = Object.freeze(['finger', 'octave', 'pulse', 'acid', 'sub', 'funk', 'round']);
export const LEAD_VOICES = Object.freeze(['noir', 'horn', 'soft', 'saw', 'brass', 'square', 'flute', 'chip', 'glow']);
export const PAD_VOICES = Object.freeze(['warm', 'strings', 'dark', 'choir']);
export const PLUCK_VOICES = Object.freeze(['marimba', 'soft', 'saw']);
export const STAB_VOICES = Object.freeze(['brass', 'strings']);
export const STAB_KINDS = EVENT_KINDS;

// Chord definition helper: bass root + voicing base + quality from CHORD_INTERVALS.
const C = (root, base, quality) => Object.freeze({ root, base, quality, notes: Object.freeze(voicing(base, quality)) });
// Custom voicing (used by the cinematic style where the upper structure is explicit).
const X = (root, notes, quality = 'custom') => Object.freeze({ root, base: notes[0], quality, notes: Object.freeze([...notes]) });
// Merge two chord voicings (2-bar pad holds) while keeping polyphony bounded.
const mergeVoices = (a, b, max = 8) => {
  const out = [];
  for (const n of [...a, ...b]) if (!out.includes(n)) out.push(n);
  return out.slice(0, max);
};

// ---------------------------------------------------------------------------
// SongBuilder — arrangements write grid positions (in 16th steps, absolute
// step index = bar * 16 + step) and humanisation jitter (seconds); the
// builder resolves them into per-step event lists at compile time.
// ---------------------------------------------------------------------------
class SongBuilder {
  constructor(track, steps) {
    this.track = track;
    this.progression = track.progression;
    this.steps = steps;
    this.swing = track.swing || 0;
    this.stepDur = 60 / track.bpm / 4;
    this.loopSteps = track.bars * 16;
    this.loopSeconds = this.loopSteps * this.stepDur;
    this._seq = 0;
  }

  /** Convert seconds to 16th-note steps (for swells that start before a bar). */
  sec(seconds) {
    return seconds / this.stepDur;
  }

  nominal(step) {
    return step * this.stepDur + ((step % 2 === 1) ? this.stepDur * this.swing * 0.8 : 0);
  }

  _emit(kind, pos, jitter, data) {
    const L = this.loopSteps;
    let base;
    let time;
    if (Number.isInteger(pos)) {
      base = ((pos % L) + L) % L;
      time = this.nominal(base) + jitter;
    } else {
      const wrapped = ((pos % L) + L) % L;
      base = Math.floor(wrapped);
      time = wrapped * this.stepDur + jitter;
    }
    const at = Math.round((time - this.nominal(base)) * 100000) / 100000;
    this.steps[base].push({ kind, at, seq: this._seq++, ...data });
  }

  duck(pos, o = {}, j = 0) { this._emit('duck', pos, j, { ...o }); }
  kick(pos, o = {}, j = 0) { this._emit('kick', pos, j, { ...o }); }
  snare(pos, o = {}, j = 0) { this._emit('snare', pos, j, { ...o }); }
  clap(pos, o = {}, j = 0) { this._emit('clap', pos, j, { ...o }); }
  hat(pos, o = {}, j = 0) { this._emit('hat', pos, j, { ...o }); }
  shaker(pos, o = {}, j = 0) { this._emit('shaker', pos, j, { ...o }); }
  rim(pos, o = {}, j = 0) { this._emit('rim', pos, j, { ...o }); }
  tom(pos, o = {}, j = 0) { this._emit('tom', pos, j, { ...o }); }
  metal(pos, o = {}, j = 0) { this._emit('metal', pos, j, { ...o }); }
  epiano(pos, note, o = {}, j = 0) { this._emit('epiano', pos, j, { note, ...o }); }
  bell(pos, note, o = {}, j = 0) { this._emit('bell', pos, j, { note, ...o }); }
  bass(pos, note, o = {}, j = 0) { this._emit('bass', pos, j, { note, ...o }); }
  pad(pos, notes, dur, o = {}, j = 0) { this._emit('pad', pos, j, { notes: [...notes], dur, ...o }); }
  pluck(pos, note, o = {}, j = 0) { this._emit('pluck', pos, j, { note, ...o }); }
  lead(pos, note, dur, o = {}, j = 0) { this._emit('lead', pos, j, { note, dur, ...o }); }
  stab(pos, notes, o = {}, j = 0) { this._emit('stab', pos, j, { notes: [...notes], ...o }); }
  drone(pos, note, dur, o = {}, j = 0) { this._emit('drone', pos, j, { note, dur, ...o }); }
  swell(pos, dur, o = {}) { this._emit('swell', pos, 0, { dur, ...o }); }
  crackle(pos, dur, o = {}) { this._emit('crackle', pos, 0, { dur, ...o }); }
  air(pos, dur, o = {}) { this._emit('air', pos, 0, { dur, ...o }); }
}

// ---------------------------------------------------------------------------
// Arrangements — pure functions (builder -> per-step events).
// Each one is a direct port of an approved style prototype: humanised grid
// notes, fills, ghost notes, sidechain ducks, sends and texture beds.
// ---------------------------------------------------------------------------

// === A — Neon Noir Groove (harbor) =========================================
const HARBOR_BASS_A = [[0, 0, 3], [6, 0, 2], [8, 12, 1.4], [11, 7, 1.4], [14, 0, 1.5]];
const HARBOR_BASS_B = [[0, 0, 3], [6, 0, 2], [8, 7, 1.4], [10, 12, 1.4], [13, 10, 1.4], [14, 7, 1.5]];
const HARBOR_BASS_FILL = [[0, 0, 2.5], [4, 0, 2], [7, 12, 1.2], [10, 7, 1.4], [13, 10, 1.2]];
const HARBOR_LEAD_A = {
  0: [[0, 64, 6], [8, 67, 4], [14, 69, 2]],
  1: [[0, 72, 10], [12, 71, 4]],
  2: [[0, 69, 6], [8, 67, 3], [12, 64, 4]],
  3: [[0, 65, 7], [10, 64, 3], [14, 62, 2]],
  4: [[0, 64, 4], [4, 68, 4], [10, 71, 4], [14, 69, 2]],
  5: [[0, 69, 10], [12, 67, 4]],
  6: [[4, 65, 4], [10, 64, 4]],
  7: [[0, 62, 6], [8, 64, 4], [14, 68, 2]],
};
const HARBOR_LEAD_B = {
  8: [[0, 69, 4], [4, 72, 4], [8, 76, 6], [14, 74, 2]],
  9: [[0, 74, 4], [4, 71, 4], [8, 67, 6], [14, 71, 2]],
  10: [[0, 65, 4], [4, 69, 4], [8, 72, 4], [12, 76, 4]],
  11: [[0, 74, 6], [6, 71, 4], [10, 68, 5]],
  12: [[0, 76, 8], [8, 72, 4], [12, 69, 4]],
  13: [[0, 69, 4], [4, 72, 4], [8, 76, 8]],
  14: [[0, 65, 4], [4, 64, 4], [8, 62, 6]],
  15: [[0, 71, 4], [4, 68, 4], [8, 64, 6], [14, 68, 2]],
};

function arrangeHarbor(b) {
  const P = b.progression;
  const sd = b.stepDur;
  const L = b.loopSeconds;
  for (let bar = 0; bar < 16; bar++) {
    const c = P[bar];
    const chord = c.notes;
    const root = c.root;
    const inB = bar >= 8;
    const T = (st) => bar * 16 + st;
    const seed = bar * 31;
    // ---- drums -------------------------------------------------------------
    const kicks = inB ? [0, 7, 10, 13] : [0, 7, 10];
    for (const st of kicks) {
      const g = st === 0 ? 0.46 : st === 7 ? 0.36 : 0.28;
      b.kick(T(st), { gain: g, f0: 118, f1: 44, decay: 0.32, click: 0.05, tone: 0.6, drive: 0.12 }, hum(seed + st, 0.003));
    }
    b.rim(T(4), { gain: 0.115, freq: 780, rev: 0.28, pan: -0.08 });
    b.rim(T(12), { gain: 0.1, freq: 740, rev: 0.3, pan: 0.08 });
    b.snare(T(12), { gain: 0.085, tone: 175, decay: 0.13, rev: 0.25, lp: 3600, snap: 0.7 }, 0.004);
    if (bar % 2 === 1) b.rim(T(15), { gain: 0.05, freq: 920, rev: 0.3, pan: 0.2 });
    for (const st of [0, 2, 4, 6, 8, 10, 12, 14]) {
      const hv = 0.026 + hash01(seed + st, 5) * 0.014;
      b.hat(T(st), { gain: hv, decay: 0.035, hp: 6200, lp: 9800, pan: 0.18 }, hum(seed + st, 0.004));
    }
    if (bar % 4 === 2) b.hat(T(14), { gain: 0.028, open: 1, hp: 6400, lp: 9200, pan: 0.15 });
    if (inB) {
      for (let st = 0; st < 16; st++) {
        b.shaker(T(st), { gain: 0.012 + (st % 4 === 0 ? 0.007 : 0), decay: 0.04, pan: -0.2 }, hum(seed + st, 0.004));
      }
    } else if (bar >= 4) {
      for (let st = 0; st < 16; st += 2) b.shaker(T(st), { gain: 0.011, decay: 0.04, pan: -0.2 });
    }
    // ---- finger bass -------------------------------------------------------
    const bp = bar === 6 ? HARBOR_BASS_FILL : inB && bar % 2 === 1 ? HARBOR_BASS_B : HARBOR_BASS_A;
    let prev = null;
    for (const [st, off, dsteps] of bp) {
      const note = root + off;
      b.bass(T(st), note, {
        gain: st === 0 ? 0.2 : 0.165, dur: dsteps * sd * 0.96, voice: 'finger',
        cutoff: 300, peak: 880, q: 1.1, slideFrom: off > 0 && prev != null ? prev : null, glide: 0.05, rev: 0.04,
      }, hum(seed + st + 40, 0.003));
      prev = note;
    }
    // ---- electric piano comping -------------------------------------------
    const epVel = inB ? 1.05 : 0.95;
    b.epiano(T(0), chord[0] - 12, { gain: 0.036 * epVel, dur: 1.9, bright: 0.38, rev: 0.3, del: 0.12, pan: -0.15 });
    for (let i = 1; i < chord.length; i++) {
      b.epiano(T(0), chord[i], { gain: 0.034 * epVel, dur: 1.9, bright: 0.36, rev: 0.32, del: 0.12, pan: -0.12 + i * 0.06 }, i * 0.012);
    }
    for (const st of inB ? [6, 11, 14] : [6, 11]) {
      const up = chord.slice(-3);
      up.forEach((n, i) => {
        b.epiano(T(st), n, {
          gain: 0.026 * epVel, dur: 0.55 + 0.08 * i, bright: 0.3, rev: 0.34, del: 0.16, pan: 0.1 + i * 0.08,
        }, i * 0.01 + hum(seed + st + i, 0.003));
      });
    }
    if (bar === 3 || bar === 7 || bar === 15) {
      b.epiano(T(14), chord[chord.length - 2] + 12, { gain: 0.022, dur: 0.6, bright: 0.3, rev: 0.4, del: 0.25 });
    }
    // ---- pads --------------------------------------------------------------
    if (bar < 8) {
      b.pad(T(0), chord.map((n) => n - 12), sd * 16 * 1.02, {
        gain: 0.022, voice: 'warm', cutoff: 720, attack: 0.6, release: 0.8, chorus: 0.5, rev: 0.5,
      });
    } else if (bar % 2 === 0) {
      const n2 = P[Math.min(15, bar + 1)];
      const ch2 = mergeVoices(chord, n2.notes);
      b.pad(T(0), ch2.map((n) => n - 12), sd * 32 * 0.98, {
        gain: 0.03, voice: 'strings', cutoff: 1150, attack: 0.5, release: 0.7, chorus: 0.7, rev: 0.5,
      });
    }
    // ---- lead / melody -----------------------------------------------------
    const lead = inB ? HARBOR_LEAD_B[bar] : HARBOR_LEAD_A[bar];
    if (lead) {
      for (const [st, note, len] of lead) {
        const jit = hum(seed + st + 90, 0.004);
        const dur = len * sd * 0.94;
        if (inB) {
          b.bell(T(st), note, { gain: 0.055, dur: Math.max(0.7, dur * 2.0), ratio: 3.0, index: 0.85, rev: 0.55, del: 0.34, pan: 0.06, attack: 0.008 }, jit);
          b.bell(T(st), note - 12, { gain: 0.022, dur: Math.max(0.6, dur * 1.6), ratio: 2.0, index: 0.6, rev: 0.4, del: 0.22, pan: -0.12 }, jit);
        } else {
          b.lead(T(st), note, dur, {
            gain: 0.062, voice: 'noir', cutoff: 1280, attack: 0.045, release: 0.14,
            vibrato: 7, vibDelay: 0.22, delay: 0.3, rev: 0.45, pan: -0.06,
          }, jit);
        }
      }
    }
    // ---- air / transition --------------------------------------------------
    if (bar === 0 || bar === 8) b.swell(T(0) - b.sec(0.4), 1.6, { gain: 0.028, f0: 350, f1: 2600, q: 0.9, rev: 0.6 });
  }
  b.air(0, L, { gain: 0.011, hp: 1200, lp: 4800 });
  b.crackle(0, L, { gain: 0.014, lp: 4200, hp: 400 });
}

// === B — Italo Synth-Funk (sunset, cathedral variant) ======================
const SUNSET_LEAD_A = {
  0: [[0, 76, 3], [3, 72, 1], [4, 76, 2], [7, 77, 1], [8, 76, 4], [12, 72, 2], [14, 69, 2]],
  1: [[0, 74, 3], [3, 71, 1], [4, 74, 2], [7, 76, 1], [8, 74, 6], [14, 71, 2]],
  2: [[0, 72, 3], [3, 69, 1], [4, 72, 2], [6, 76, 2], [8, 79, 2], [10, 76, 2], [12, 72, 4]],
  3: [[0, 76, 3], [3, 74, 1], [4, 72, 2], [6, 67, 2], [8, 76, 4], [12, 74, 2], [14, 72, 2]],
  4: [[0, 76, 3], [3, 72, 1], [4, 76, 2], [7, 77, 1], [8, 76, 4], [12, 72, 2], [14, 69, 2]],
  5: [[0, 74, 3], [3, 76, 1], [4, 79, 2], [6, 77, 2], [8, 76, 4], [12, 74, 4]],
  6: [[0, 72, 3], [3, 76, 1], [4, 79, 2], [6, 76, 2], [8, 72, 4], [12, 71, 2], [14, 72, 2]],
  7: [[8, 76, 2], [10, 74, 2], [12, 72, 2], [14, 71, 2]],
};
const SUNSET_LEAD_B = {
  8: [[0, 72, 2], [2, 76, 2], [4, 77, 2], [6, 76, 2], [8, 79, 4], [12, 76, 2], [14, 72, 2]],
  9: [[0, 74, 2], [2, 76, 2], [4, 79, 2], [6, 77, 2], [8, 76, 4], [12, 74, 4]],
  10: [[0, 76, 2], [2, 79, 2], [4, 76, 2], [6, 72, 2], [8, 69, 4], [12, 72, 2], [14, 76, 2]],
  11: [[0, 79, 3], [3, 76, 1], [4, 74, 2], [6, 72, 2], [8, 76, 4], [12, 79, 4]],
  12: [[0, 77, 3], [3, 76, 1], [4, 74, 2], [6, 69, 2], [8, 74, 4], [12, 77, 2], [14, 76, 2]],
  13: [[0, 76, 3], [3, 74, 1], [4, 71, 2], [6, 67, 2], [8, 71, 4], [12, 76, 4]],
  14: [[0, 72, 2], [2, 76, 2], [4, 77, 2], [6, 79, 2], [8, 77, 2], [10, 76, 2], [12, 72, 4]],
  15: [[0, 74, 2], [2, 76, 2], [4, 74, 2], [6, 71, 2], [8, 67, 4], [14, 74, 2]],
};

function arrangeSunset(b) {
  const P = b.progression;
  const sd = b.stepDur;
  for (let bar = 0; bar < 16; bar++) {
    const c = P[bar];
    const chord = c.notes;
    const root = c.root;
    const inB = bar >= 8;
    const T = (st) => bar * 16 + st;
    const seed = bar * 53;
    // ---- drums -------------------------------------------------------------
    for (const st of [0, 4, 8, 12]) {
      const tt = T(st);
      b.kick(tt, { gain: st === 0 ? 0.44 : 0.4, f0: 150, f1: 50, decay: 0.25, click: 0.09, tone: 0.8, drive: 0.22 });
      b.duck(tt, { depth: 0.26, rel: 0.17 });
    }
    for (const st of [4, 12]) {
      b.snare(T(st), { gain: 0.16, tone: 190, decay: 0.15, rev: 0.22, lp: 6800, gated: 0.035 }, hum(seed + st, 0.002));
      b.clap(T(st), { gain: 0.13, rev: 0.24, q: 1.15, spread: 0.012 }, 0.004);
    }
    for (const st of [2, 6, 10, 14]) {
      b.hat(T(st), { gain: 0.036, open: 1, decay: 0.11, hp: 6500, lp: 10500, pan: 0.16 }, hum(seed + st, 0.002));
    }
    for (let st = 0; st < 16; st++) {
      const hv = (st % 4 === 2 ? 0.014 : 0.02) + hash01(seed + st, 9) * 0.006;
      b.hat(T(st), { gain: hv, decay: 0.028, hp: 7800, lp: 11000, pan: -0.16 }, hum(seed + st, 0.0025));
      if (inB || st % 2 === 0) b.shaker(T(st), { gain: 0.011, decay: 0.035, pan: -0.24 }, hum(seed + st, 0.003));
    }
    if (bar === 7 || bar === 15) {
      b.tom(T(13), { gain: 0.16, f0: 165, f1: 100, decay: 0.18, pan: -0.2 });
      b.tom(T(14), { gain: 0.19, f0: 140, f1: 86, decay: 0.2, pan: 0.05 });
      b.tom(T(15), { gain: 0.22, f0: 120, f1: 74, decay: 0.22, pan: 0.25 });
    }
    // ---- octave disco bass -------------------------------------------------
    const pat = inB
      ? [[0, 0, 1.5], [2, 12, 1.5], [4, 0, 1.5], [6, 12, 1.5], [8, 0, 1.5], [10, 12, 1.5], [12, 7, 1.4], [13, 12, 1.1], [14, 12, 1.2], [15, 10, 1.0]]
      : [[0, 0, 1.5], [2, 12, 1.5], [4, 0, 1.5], [6, 12, 1.5], [8, 0, 1.5], [10, 12, 1.5], [12, 7, 1.4], [14, 12, 1.4]];
    for (const [st, off, dsteps] of pat) {
      b.bass(T(st), root + off, {
        gain: st % 4 === 0 ? 0.17 : 0.15, dur: dsteps * sd * 0.85, voice: 'octave',
        cutoff: 290, peak: 1350, q: 2.0, rev: 0.03,
      }, hum(seed + st + 30, 0.002));
    }
    // ---- strings pad (ducked by kick) --------------------------------------
    if (bar % 2 === 0) {
      const next = P[Math.min(15, bar + 1)];
      const merged = mergeVoices(chord, next.notes);
      b.pad(T(0), merged, sd * 32 * 0.97, {
        gain: inB ? 0.04 : 0.032, voice: 'strings', cutoff: 1500, attack: 0.22, release: 0.45,
        chorus: 0.85, rev: 0.45,
      });
    }
    // ---- string-machine / brass stabs --------------------------------------
    const stabSteps = inB ? [3, 6, 10, 14] : [3, 10];
    for (const st of stabSteps) {
      b.stab(T(st), chord.slice(-3), {
        gain: 0.052, dur: sd * 1.1, cutoff: 2200, attack: 0.01, voice: 'strings',
        rev: 0.35, del: 0.3, pan: st % 2 ? 0.16 : -0.12,
      });
    }
    if (bar % 4 === 3) {
      b.stab(T(15), chord.slice(-3).map((n) => n + 12), { gain: 0.04, dur: sd * 0.9, cutoff: 2400, attack: 0.008, voice: 'strings', rev: 0.4, del: 0.35 });
    }
    // ---- pluck arpeggio (B section only, soft + delayed) --------------------
    if (inB) {
      const arpNotes = [chord[0], chord[1], chord[2], chord[3], chord[2], chord[1], chord[2], chord[3]];
      for (let k = 0; k < 16; k++) {
        if (k % 2 === 1 && k % 4 !== 3) continue;
        const n = arpNotes[k % arpNotes.length] + 12;
        b.pluck(T(k), n, {
          gain: 0.026, dur: sd * 1.6, voice: 'soft', cutoff: 2600, rev: 0.35, del: 0.3, pan: k % 2 ? -0.28 : 0.28,
        }, hum(seed + k, 0.003));
      }
    }
    // ---- lead melody -------------------------------------------------------
    const lead = inB ? SUNSET_LEAD_B[bar] : SUNSET_LEAD_A[bar];
    if (lead) {
      for (const [st, note, len] of lead) {
        const tt = T(st) + hum(seed + st + 70, 0.002);
        const jit = hum(seed + st + 70, 0.002);
        const dur = len * sd * 0.9;
        b.lead(T(st), note, dur, {
          gain: 0.074, voice: 'saw', cutoff: 1750, attack: 0.022, release: 0.1,
          vibrato: len >= 3 ? 6 : 0, vibDelay: 0.16, delay: 0.34, rev: 0.42, pan: 0.05,
        }, jit);
        if (inB) {
          b.lead(T(st), note - 12, dur, {
            gain: 0.03, voice: 'brass', cutoff: 1250, attack: 0.03, release: 0.1, delay: 0.12, rev: 0.25, pan: -0.1,
          }, jit);
        }
      }
    }
    // ---- transitions -------------------------------------------------------
    if (bar === 7) b.swell(T(8) - b.sec(1.5), 1.6, { gain: 0.06, f0: 450, f1: 4200, q: 0.8, rev: 0.5 });
    if (bar === 15) b.swell(T(16) - b.sec(1.2), 1.3, { gain: 0.055, f0: 500, f1: 4500, q: 0.8, rev: 0.5 });
    if (bar === 0) b.metal(T(0), { gain: 0.035, base: 660, dur: 1.1, rev: 0.7, pan: 0.2 });
  }
}

// === D — Deep Electro Warehouse (toxic, reactor variant) ===================
const TOXIC_BASS_A = [[0, 0, 1.4], [2, 0, 1.1], [3, 12, 1.0], [4, 0, 1.3], [6, 0, 1.1], [7, 7, 1.0], [8, 0, 1.3], [10, 12, 1.1], [11, 10, 1.0], [12, 0, 1.3], [14, 7, 1.1], [15, 12, 1.0]];
const TOXIC_BASS_B = [[0, 0, 1.4], [2, 12, 1.1], [3, 0, 1.0], [5, 7, 1.1], [6, 12, 1.0], [8, 0, 1.3], [9, 7, 1.0], [10, 12, 1.1], [12, 0, 1.3], [13, 10, 1.0], [14, 12, 1.1], [15, 7, 1.0]];
const TOXIC_BLEEPS = {
  0: [[6, 76, 2], [10, 71, 2]],
  1: [[4, 74, 2], [12, 79, 2]],
  2: [[6, 76, 2], [10, 72, 2]],
  3: [[4, 67, 2], [12, 71, 2]],
  4: [[6, 78, 2], [10, 74, 2]],
  5: [[4, 69, 2], [12, 73, 2]],
  6: [[6, 71, 2], [10, 74, 2]],
  7: [[4, 78, 2], [12, 71, 2]],
  8: [[6, 76, 2], [10, 71, 2]],
  9: [[4, 74, 2], [12, 79, 2]],
  10: [[6, 76, 2], [10, 72, 2]],
  11: [[4, 67, 2], [12, 71, 2]],
  12: [[6, 76, 2], [10, 72, 2]],
  13: [[4, 69, 2], [12, 71, 2]],
  14: [[6, 74, 2], [10, 78, 2]],
  15: [[4, 71, 2], [12, 76, 2]],
};

function arrangeToxic(b) {
  const P = b.progression;
  const sd = b.stepDur;
  for (let bar = 0; bar < 16; bar++) {
    const c = P[bar];
    const chord = c.notes;
    const root = c.root;
    const inB = bar >= 8;
    const T = (st) => bar * 16 + st;
    const seed = bar * 71;
    // ---- electro drums -----------------------------------------------------
    const kickSteps = bar % 4 === 3 ? [0, 3, 6, 8, 11, 14] : bar % 4 === 1 ? [0, 3, 8, 10, 11] : [0, 3, 8, 11];
    for (const st of kickSteps) {
      const tt = T(st);
      b.kick(tt, {
        gain: st === 0 ? 0.5 : st === 8 ? 0.46 : 0.4, f0: 138, f1: 47, decay: 0.27, click: 0.06, tone: 0.7, drive: 0.32,
      });
      b.duck(tt, { depth: 0.34, rel: 0.16 });
    }
    for (const st of [4, 12]) {
      b.clap(T(st), { gain: 0.18, rev: 0.2, q: 1, spread: 0.011 }, hum(seed + st, 0.002));
      b.snare(T(st), { gain: 0.12, tone: 205, decay: 0.115, rev: 0.18, lp: 5800, snap: 0.9 }, hum(seed + st, 0.002));
    }
    if (bar % 4 === 3) b.snare(T(15), { gain: 0.06, tone: 190, decay: 0.08, rev: 0.15, lp: 5000, snap: 0.7 });
    const hv = [0.022, 0.01, 0.015, 0.011, 0.02, 0.01, 0.03, 0.012, 0.021, 0.01, 0.015, 0.011, 0.02, 0.01, 0.028, 0.012];
    for (let st = 0; st < 16; st++) {
      b.hat(T(st), {
        gain: hv[st] * (0.9 + hash01(seed + st, 4) * 0.2), decay: 0.028, hp: 7600, lp: 11200, pan: st % 2 ? 0.18 : -0.14,
      }, hum(seed + st, 0.002));
    }
    for (const st of inB ? [2, 6, 10, 14] : [6, 14]) {
      b.hat(T(st), { gain: 0.03, open: 1, decay: 0.1, hp: 6600, lp: 10400, pan: 0.14 });
    }
    for (let st = 0; st < 16; st++) {
      if (st % 4 === 3 && !inB) continue;
      b.shaker(T(st), { gain: 0.009 + (st % 2 === 0 ? 0.004 : 0), decay: 0.035, hp: 5200, lp: 10000, pan: -0.22 }, hum(seed + st, 0.003));
    }
    // ---- rubber bass -------------------------------------------------------
    const bp = inB && bar % 2 === 1 ? TOXIC_BASS_B : TOXIC_BASS_A;
    for (const [st, off, dsteps] of bp) {
      b.bass(T(st), root + off, {
        gain: st % 4 === 0 ? 0.175 : 0.145, dur: dsteps * sd * 0.82, voice: 'acid',
        cutoff: 230, peak: 1250, q: 2.3, rev: 0.03,
      }, hum(seed + st + 20, 0.0015));
    }
    // ---- dub stabs ---------------------------------------------------------
    const stabSteps = inB ? [2, 10] : [6];
    for (const st of stabSteps) {
      b.stab(T(st), chord.slice(-4), {
        gain: 0.055, dur: sd * 1.3, cutoff: 1350, attack: 0.015, voice: 'strings',
        rev: 0.45, del: 0.42, pan: st === 2 ? -0.22 : 0.22,
      });
    }
    // ---- low pad bed -------------------------------------------------------
    b.pad(T(0), chord.map((n) => n - 12), sd * 16 * 1.0, {
      gain: inB ? 0.028 : 0.024, voice: 'dark', cutoff: inB ? 980 : 840, attack: 0.35, release: 0.5,
      chorus: 0.5, rev: 0.5,
    });
    // ---- bleep motif -------------------------------------------------------
    const motif = TOXIC_BLEEPS[bar];
    if (motif) {
      for (const [st, note] of motif) {
        b.bell(T(st), note, {
          gain: 0.048, dur: 0.55, ratio: 2.0, index: 1.15, rev: 0.55, del: 0.45,
          pan: st < 8 ? -0.24 : 0.24,
        }, hum(seed + st + 60, 0.003));
      }
    }
    // ---- transitions -------------------------------------------------------
    if (bar === 7) b.swell(T(8) - b.sec(1.7), 1.8, { gain: 0.07, f0: 380, f1: 4800, q: 1.2, rev: 0.55 });
    if (bar === 15) b.swell(T(16) - b.sec(1.8), 1.9, { gain: 0.075, f0: 420, f1: 5200, q: 1.2, rev: 0.55 });
    if (bar === 0) b.metal(T(0), { gain: 0.04, base: 420, dur: 1.4, rev: 0.8, pan: -0.2 });
  }
}

// === E — Dark Cinematic Synth (void) =======================================
const VOID_BELLS = {
  0: [[6, 69, 2.6, -0.2]],
  1: [[10, 65, 2.2, 0.2]],
  2: [[6, 74, 2.4, -0.15]],
  3: [[10, 69, 2.2, 0.22]],
  4: [[6, 67, 2.4, -0.2]],
  5: [[10, 70, 2.0, 0.18]],
  6: [[6, 69, 2.4, -0.1]],
  7: [[10, 73, 2.4, 0.2]],
  8: [[6, 72, 2.6, -0.18]],
  9: [[6, 67, 2.0, 0.2], [10, 76, 2.2, -0.22]],
  10: [[6, 65, 2.0, 0.18], [10, 69, 2.4, -0.16]],
  11: [[6, 64, 2.2, 0.2], [10, 73, 2.6, -0.15]],
};
const VOID_HORN = {
  8: [[0, 69, 8], [8, 72, 8]],
  9: [[0, 67, 8], [8, 76, 8]],
  10: [[0, 65, 8], [8, 74, 8]],
  11: [[0, 64, 8], [8, 73, 8]],
};

function arrangeVoid(b) {
  const P = b.progression;
  const sd = b.stepDur;
  const L = b.loopSeconds;
  for (let bar = 0; bar < 12; bar++) {
    const c = P[bar];
    const chord = c.notes;
    const root = c.root;
    const inB = bar >= 8;
    const T = (st) => bar * 16 + st;
    const seed = bar * 83;
    // ---- half-time drums ---------------------------------------------------
    const kicks = bar % 2 === 1 ? [0, 7, 10] : [0, 10];
    for (const st of kicks) {
      const tt = T(st);
      b.kick(tt, {
        gain: st === 0 ? 0.56 : 0.4, f0: 102, f1: 37, decay: 0.62, click: 0.035, tone: 0.45, drive: 0.32,
      });
      b.duck(tt, { depth: 0.24, rel: 0.3 });
    }
    const ts = T(8);
    b.snare(ts, { gain: 0.235, tone: 152, decay: 0.2, rev: 0.55, lp: 4800, snap: 0.9, gated: 0.13 });
    b.clap(ts, { gain: 0.11, rev: 0.5, q: 1.05, spread: 0.016 }, 0.006);
    b.tom(ts, { gain: 0.17, f0: 98, f1: 56, decay: 0.4, rev: 0.35, pan: 0 });
    for (const st of [0, 2, 4, 6, 8, 10, 12, 14]) {
      b.hat(T(st), {
        gain: 0.018 + hash01(seed + st, 5) * 0.01, decay: 0.03, hp: 5600, lp: 8400, pan: st % 4 ? -0.15 : 0.15,
      }, hum(seed + st, 0.004));
    }
    if (inB) {
      for (let st = 0; st < 16; st += 2) b.shaker(T(st), { gain: 0.014, decay: 0.05, hp: 4400, lp: 7800, pan: 0.2 }, 0.01);
    }
    if (bar === 3 || bar === 7 || bar === 11) {
      b.tom(T(13), { gain: 0.16, f0: 104, f1: 62, decay: 0.3, rev: 0.35, pan: -0.25 }, 0.01);
      b.tom(T(14), { gain: 0.19, f0: 88, f1: 52, decay: 0.32, rev: 0.35, pan: 0.05 }, 0.01);
      b.tom(T(15), { gain: 0.22, f0: 74, f1: 44, decay: 0.36, rev: 0.4, pan: 0.25 }, 0.01);
    }
    // ---- pulsing bass ------------------------------------------------------
    const pulseA = [[0, 0], [2, 0], [4, 0], [6, 0], [8, 0], [10, 12], [12, 0], [14, 7]];
    const pulseB = [[0, 0], [2, 0], [3, 12], [6, 0], [8, 0], [10, 7], [11, 12], [14, 10]];
    const pat = inB && bar % 2 === 1 ? pulseB : pulseA;
    for (const [st, off] of pat) {
      b.bass(T(st), root + off, {
        gain: st === 0 ? 0.155 : 0.12, dur: sd * (st === 0 ? 3.2 : 1.6), voice: 'pulse',
        cutoff: 150, peak: st % 8 === 0 ? 620 : 480, q: 1.3, rev: 0.05,
      }, hum(seed + st + 20, 0.002));
    }
    // ---- dark pad swell (2-bar notes) --------------------------------------
    if (bar % 2 === 0) {
      const next = P[Math.min(11, bar + 1)];
      const merged = mergeVoices(chord, next.notes);
      b.pad(T(0), merged, sd * 32 * 0.99, {
        gain: inB ? 0.06 : 0.056, voice: 'dark', cutoff: 600, attack: 1.1, release: 1.2, chorus: 0.55, rev: 0.65,
      });
      b.pad(T(0), merged.map((n) => n + 12), sd * 32 * 0.99, {
        gain: inB ? 0.026 : 0.018, voice: 'strings', cutoff: 1050, attack: 1.5, release: 1.3, chorus: 0.8, rev: 0.7,
      });
    }
    // ---- distant bells -----------------------------------------------------
    const bells = VOID_BELLS[bar];
    if (bells) {
      for (const [st, note, dur, pan] of bells) {
        b.bell(T(st), note, {
          gain: 0.042, dur, ratio: 2.0, index: 0.8, attack: 0.015, rev: 0.72, del: 0.42, pan,
        }, hum(seed + st, 0.004));
      }
    }
    // ---- French horn in B --------------------------------------------------
    const horn = VOID_HORN[bar];
    if (horn) {
      for (const [st, note, len] of horn) {
        const dur = len * sd * 0.96;
        b.lead(T(st), note, dur, {
          gain: 0.06, voice: 'horn', cutoff: 900, attack: 0.12, release: 0.38,
          vibrato: 5, vibDelay: 0.4, delay: 0.25, rev: 0.58, pan: 0.05,
        });
        b.lead(T(st), note - 12, dur, {
          gain: 0.022, voice: 'soft', cutoff: 700, attack: 0.16, release: 0.35, delay: 0.1, rev: 0.4, pan: -0.1,
        });
      }
    }
    // ---- risers / impacts --------------------------------------------------
    if (bar === 7) b.swell(T(8) - b.sec(2.4), 2.5, { gain: 0.065, f0: 220, f1: 2600, q: 1.4, rev: 0.7 });
    if (bar === 11) b.swell(T(12) - b.sec(2.0), 2.1, { gain: 0.045, f0: 240, f1: 2000, q: 1.4, rev: 0.7 });
    if (bar === 0) b.metal(T(0), { gain: 0.065, base: 110, dur: 2.6, rev: 0.95, pan: 0 });
    if (bar === 8) {
      b.metal(T(0), { gain: 0.06, base: 123, dur: 2.2, rev: 0.9, pan: 0.15 });
      b.kick(T(0), { gain: 0.5, f0: 90, f1: 34, decay: 0.75, click: 0.02, tone: 0.3, drive: 0.3 });
    }
  }
  b.air(0, L, { gain: 0.016, hp: 260, lp: 1900 });
}

// === F — Boss Breakbeat Funk (boss) ========================================
const BOSS_LEAD_A = {
  0: [[0, 76, 3], [3, 74, 1], [4, 71, 2], [6, 76, 2], [8, 79, 4], [12, 76, 2], [14, 74, 2]],
  1: [[0, 76, 4], [4, 79, 2], [6, 78, 2], [8, 76, 4], [12, 71, 4]],
  2: [[0, 76, 3], [3, 79, 1], [4, 76, 2], [6, 72, 2], [8, 76, 4], [12, 74, 2], [14, 72, 2]],
  3: [[0, 79, 4], [4, 76, 2], [6, 74, 2], [8, 72, 4], [12, 76, 4]],
  4: [[0, 69, 3], [3, 72, 1], [4, 76, 2], [6, 79, 2], [8, 76, 4], [12, 74, 2], [14, 72, 2]],
  5: [[0, 69, 4], [4, 72, 2], [6, 71, 2], [8, 69, 4], [12, 76, 4]],
  6: [[0, 71, 3], [3, 75, 1], [4, 78, 2], [6, 81, 2], [8, 78, 4], [12, 75, 4]],
  7: [[0, 78, 2], [2, 76, 2], [4, 75, 2], [6, 71, 2], [8, 71, 4], [12, 75, 2], [14, 78, 2]],
};
const BOSS_LEAD_B = {
  8: [[0, 79, 2], [2, 78, 2], [4, 76, 2], [6, 71, 2], [8, 76, 4], [12, 79, 2], [14, 78, 2]],
  9: [[0, 79, 3], [3, 78, 1], [4, 76, 2], [6, 74, 2], [8, 71, 4], [12, 76, 4]],
  10: [[0, 76, 3], [3, 79, 1], [4, 79, 2], [6, 76, 2], [8, 72, 4], [12, 74, 2], [14, 76, 2]],
  11: [[0, 79, 4], [4, 76, 2], [6, 74, 2], [8, 72, 4], [12, 76, 2], [14, 79, 2]],
  12: [[0, 69, 2], [2, 72, 2], [4, 76, 2], [6, 79, 2], [8, 76, 4], [12, 72, 4]],
  13: [[0, 77, 3], [3, 76, 1], [4, 72, 2], [6, 69, 2], [8, 72, 4], [12, 77, 4]],
  14: [[0, 71, 2], [2, 75, 2], [4, 78, 2], [6, 75, 2], [8, 78, 4], [12, 75, 2], [14, 71, 2]],
  15: [[0, 78, 2], [2, 76, 2], [4, 75, 2], [6, 71, 2], [8, 78, 6]],
};
const BOSS_BASS_A = [[0, 0, 1.2], [2, 0, 1.0], [3, 12, 1.0], [5, 0, 1.2], [6, 7, 1.0], [8, 0, 1.2], [9, 12, 1.0], [10, 10, 1.0], [12, 7, 1.2], [13, 12, 1.0], [14, 10, 1.0], [15, 7, 1.0]];
const BOSS_BASS_B = [[0, 0, 1.3], [1, 12, 1.0], [3, 7, 1.0], [4, 0, 1.2], [6, 12, 1.0], [7, 10, 1.0], [8, 0, 1.3], [10, 7, 1.0], [11, 12, 1.0], [12, 10, 1.0], [14, 0, 1.2], [15, 7, 1.0]];

function arrangeBoss(b) {
  const P = b.progression;
  const sd = b.stepDur;
  for (let bar = 0; bar < 16; bar++) {
    const c = P[bar];
    const chord = c.notes;
    const root = c.root;
    const inB = bar >= 8;
    const T = (st) => bar * 16 + st;
    const seed = bar * 97;
    // ---- breakbeat drums ---------------------------------------------------
    const kicks = bar % 4 === 3 ? [0, 3, 6, 10, 13] : bar % 2 === 1 ? [0, 2, 6, 10, 11] : [0, 3, 6, 10];
    for (const st of kicks) {
      const tt = T(st);
      b.kick(tt, {
        gain: st === 0 ? 0.46 : 0.38, f0: 148, f1: 49, decay: 0.23, click: 0.09, tone: 0.75, drive: 0.26,
      });
      if (st === 0) b.duck(tt, { depth: 0.2, rel: 0.16 });
    }
    for (const st of [4, 12]) {
      b.snare(T(st), { gain: 0.2, tone: 196, decay: 0.15, rev: 0.17, lp: 7000, snap: 1.0 }, hum(seed + st, 0.002));
      b.clap(T(st), { gain: 0.075, rev: 0.2, q: 1.15, spread: 0.01 }, 0.005);
    }
    for (const st of bar % 2 === 0 ? [9, 15] : [7, 11]) {
      b.snare(T(st), { gain: 0.055, tone: 210, decay: 0.07, rev: 0.1, lp: 4300, snap: 0.6 }, hum(seed + st, 0.003));
    }
    const hv = [0.026, 0.012, 0.019, 0.013, 0.024, 0.011, 0.03, 0.012, 0.024, 0.012, 0.018, 0.012, 0.025, 0.011, 0.028, 0.013];
    for (let st = 0; st < 16; st++) {
      b.hat(T(st), { gain: hv[st], decay: 0.026, hp: 7600, lp: 11000, pan: st % 2 ? 0.17 : -0.15 }, hum(seed + st, 0.002));
      if (inB || st % 2 === 0) b.shaker(T(st), { gain: 0.009, decay: 0.03, hp: 5200, lp: 9800, pan: -0.22 }, 0.003);
    }
    for (const st of inB ? [2, 6, 10, 14] : [2, 10]) {
      b.hat(T(st), { gain: 0.03, open: 1, decay: 0.095, hp: 6700, lp: 10200, pan: 0.14 });
    }
    if (bar === 7 || bar === 15) {
      b.tom(T(13), { gain: 0.17, f0: 172, f1: 104, decay: 0.16, pan: -0.22 });
      b.tom(T(14), { gain: 0.2, f0: 142, f1: 86, decay: 0.18, pan: 0.04 });
      b.tom(T(15), { gain: 0.23, f0: 118, f1: 72, decay: 0.2, pan: 0.24 });
    } else if (bar % 4 === 3) {
      b.tom(T(14), { gain: 0.15, f0: 160, f1: 96, decay: 0.15, pan: -0.15 });
      b.tom(T(15), { gain: 0.18, f0: 132, f1: 80, decay: 0.17, pan: 0.15 });
    }
    // ---- synth-funk bass ---------------------------------------------------
    const bp = inB && bar % 2 === 1 ? BOSS_BASS_B : BOSS_BASS_A;
    for (const [st, off, dsteps] of bp) {
      b.bass(T(st), root + off, {
        gain: st % 4 === 0 ? 0.175 : 0.14, dur: dsteps * sd * 0.8, voice: 'octave',
        cutoff: 280, peak: 1420, q: 1.9, rev: 0.03,
      }, hum(seed + st + 20, 0.0015));
    }
    // ---- string ostinato (low, staccato) ------------------------------------
    const ostinatoSteps = inB ? [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 14, 15] : [0, 2, 3, 4, 6, 8, 10, 11, 12, 14];
    const ostNotes = inB
      ? [chord[2], chord[0], chord[1], chord[2], chord[0], chord[2], chord[1], chord[0], chord[2], chord[1], chord[2], chord[0], chord[1], chord[2]]
      : [chord[0], chord[1], chord[2], chord[1], chord[2], chord[0], chord[1], chord[2], chord[0], chord[1]];
    ostinatoSteps.forEach((st, i) => {
      const n = ostNotes[i % ostNotes.length];
      b.pluck(T(st), n, {
        gain: st % 4 === 0 ? 0.05 : 0.038, dur: sd * 1.05, voice: 'saw', cutoff: 1550,
        rev: 0.28, del: 0.16, pan: -0.12,
      }, hum(seed + st + 40, 0.002));
    });
    // ---- brass stabs -------------------------------------------------------
    const stabSteps = inB ? [3, 6, 11, 14] : [3, 10];
    for (const st of stabSteps) {
      b.stab(T(st), chord.slice(-3).map((n) => n + 12), {
        gain: 0.07, dur: sd * 1.15, cutoff: 2000, attack: 0.012, voice: 'brass',
        rev: 0.3, del: 0.22, pan: st % 2 ? 0.18 : -0.16,
      });
      b.stab(T(st), [chord[0] + 12], {
        gain: 0.05, dur: sd * 1.0, cutoff: 1600, attack: 0.012, voice: 'brass', rev: 0.2, del: 0.1, pan: 0,
      });
    }
    // ---- lead melody -------------------------------------------------------
    const lead = inB ? BOSS_LEAD_B[bar] : BOSS_LEAD_A[bar];
    if (lead) {
      for (const [st, note, len] of lead) {
        const jit = hum(seed + st + 70, 0.002);
        const dur = len * sd * 0.9;
        b.lead(T(st), note, dur, {
          gain: 0.066, voice: 'brass', cutoff: 1900, attack: 0.022, release: 0.09,
          vibrato: len >= 3 ? 5 : 0, vibDelay: 0.18, delay: 0.3, rev: 0.36, pan: 0.04,
        }, jit);
        if (inB) {
          b.lead(T(st), note - 12, dur, {
            gain: 0.032, voice: 'soft', cutoff: 1100, attack: 0.03, release: 0.1, delay: 0.14, rev: 0.25, pan: -0.08,
          }, jit);
        }
      }
    }
    // ---- crashes / swells --------------------------------------------------
    if (bar === 0) b.metal(T(0), { gain: 0.042, base: 540, dur: 1.3, rev: 0.65, pan: 0.22 });
    if (bar === 8) b.metal(T(0), { gain: 0.048, base: 610, dur: 1.4, rev: 0.7, pan: -0.2 });
    if (bar === 7) b.swell(T(8) - b.sec(1.35), 1.4, { gain: 0.062, f0: 420, f1: 4800, q: 1.0, rev: 0.55 });
    if (bar === 15) b.swell(T(16) - b.sec(1.25), 1.3, { gain: 0.062, f0: 460, f1: 5000, q: 1.0, rev: 0.55 });
  }
}

// === C — Lo-fi Arcade Chillhop (menu) ======================================
const MENU_LEAD_A = {
  0: [[0, 66, 3], [4, 69, 2], [8, 71, 4], [14, 69, 2]],
  1: [[0, 66, 6], [8, 64, 4], [12, 62, 4]],
  2: [[0, 71, 3], [4, 69, 2], [8, 67, 4], [14, 66, 2]],
  3: [[0, 64, 8], [10, 66, 2], [12, 69, 4]],
  4: [[0, 74, 4], [6, 69, 2], [8, 66, 4], [14, 64, 2]],
  5: [[0, 62, 6], [8, 66, 4], [12, 69, 4]],
  6: [[0, 71, 3], [4, 74, 3], [8, 76, 4], [14, 74, 2]],
  7: [[0, 69, 6], [8, 64, 4], [12, 66, 2], [14, 69, 2]],
};
const MENU_LEAD_B = {
  8: [[0, 71, 2], [2, 74, 2], [4, 76, 4], [8, 74, 2], [10, 71, 2], [12, 69, 4]],
  9: [[0, 66, 2], [2, 69, 2], [4, 71, 4], [8, 69, 2], [10, 66, 2], [12, 64, 4]],
  10: [[0, 67, 2], [2, 71, 2], [4, 74, 2], [6, 76, 2], [8, 74, 2], [10, 71, 2], [12, 69, 4]],
  11: [[0, 69, 2], [2, 71, 2], [4, 73, 4], [8, 76, 4], [12, 69, 4]],
  12: [[0, 69, 2], [2, 74, 2], [4, 78, 4], [8, 76, 2], [10, 74, 2], [12, 69, 4]],
  13: [[0, 66, 2], [2, 71, 2], [4, 74, 4], [8, 71, 2], [10, 69, 2], [12, 66, 4]],
  14: [[0, 64, 2], [2, 67, 2], [4, 71, 2], [6, 74, 2], [8, 76, 4], [12, 74, 4]],
  15: [[0, 71, 2], [2, 69, 2], [4, 66, 4], [8, 64, 4], [14, 69, 2]],
};

function arrangeMenu(b) {
  const P = b.progression;
  const sd = b.stepDur;
  const L = b.loopSeconds;
  for (let bar = 0; bar < 16; bar++) {
    const c = P[bar];
    const chord = c.notes;
    const root = c.root;
    const inB = bar >= 8;
    const T = (st) => bar * 16 + st;
    const seed = bar * 67;
    // ---- dusty drums -------------------------------------------------------
    const kickSteps = bar % 4 === 1 ? [0, 6, 10, 13] : bar % 4 === 3 ? [0, 7, 10] : [0, 7, 10];
    for (const st of kickSteps) {
      b.kick(T(st), {
        gain: st === 0 ? 0.45 : 0.32, f0: 108, f1: 43, decay: 0.31, click: 0.025, tone: 0.35, drive: 0.22,
      }, hum(seed + st, 0.003));
    }
    for (const st of [4, 12]) {
      b.snare(T(st), { gain: 0.15, tone: 178, decay: 0.16, rev: 0.22, lp: 3300, snap: 0.8 }, 0.008 + hum(seed + st, 0.004));
      b.rim(T(st), { gain: 0.05, freq: 700, rev: 0.25, pan: -0.1 }, 0.008 + hum(seed + st, 0.004));
    }
    if (bar % 4 === 2) b.rim(T(15), { gain: 0.04, freq: 900, rev: 0.3, pan: 0.2 });
    for (const st of [0, 2, 4, 6, 8, 10, 12, 14]) {
      b.hat(T(st), {
        gain: 0.018 + hash01(seed + st, 3) * 0.009, decay: 0.04, hp: 5400, lp: 8200, pan: 0.16,
      }, hum(seed + st, 0.005));
    }
    if (bar % 2 === 1) b.hat(T(7), { gain: 0.012, decay: 0.03, hp: 5800, lp: 8000, pan: 0.2 });
    for (let st = 0; st < 16; st++) {
      if (st % 4 === 3 && !inB) continue;
      b.shaker(T(st), { gain: 0.01 + (st % 4 === 0 ? 0.005 : 0), decay: 0.045, hp: 4600, lp: 9000, pan: -0.2 }, hum(seed + st, 0.005));
    }
    // ---- warm round bass ---------------------------------------------------
    const bp = bar % 2 === 0
      ? [[0, 0, 4.5], [8, 7, 2], [11, 12, 1.8], [14, 10, 1.5]]
      : [[0, 0, 3], [6, 0, 2], [9, 7, 1.6], [12, 12, 2], [15, 7, 1.2]];
    for (const [st, off, dsteps] of bp) {
      b.bass(T(st), root + off, {
        gain: st === 0 ? 0.185 : 0.145, dur: dsteps * sd * 0.95, voice: 'finger',
        cutoff: 240, peak: 620, q: 0.9, rev: 0.05,
      }, hum(seed + st + 30, 0.003));
    }
    // ---- EP / Wurlitzer comping -------------------------------------------
    for (const st of inB ? [0, 6, 11, 14] : [0, 6, 11]) {
      const notes = st === 0 ? chord : chord.slice(-3);
      notes.forEach((n, i) => {
        b.epiano(T(st), n, {
          gain: st === 0 ? 0.033 : 0.026, dur: st === 0 ? 2.2 : 0.62 + i * 0.06, bright: 0.27 + (st === 0 ? 0.04 : 0),
          rev: 0.3, del: 0.14, pan: -0.18 + i * 0.09,
        }, i * 0.014 + hum(seed + st + i, 0.005));
      });
    }
    // ---- soft pad bed ------------------------------------------------------
    if (bar % 2 === 0) {
      const next = P[Math.min(15, bar + 1)];
      const merged = mergeVoices(chord, next.notes);
      b.pad(T(0), merged.map((n) => n - 12), sd * 32 * 0.98, {
        gain: inB ? 0.026 : 0.022, voice: 'warm', cutoff: 760, attack: 0.55, release: 0.7, chorus: 0.6, rev: 0.45,
      });
    }
    // ---- lead --------------------------------------------------------------
    const lead = inB ? MENU_LEAD_B[bar] : MENU_LEAD_A[bar];
    if (lead) {
      for (const [st, note, len] of lead) {
        const jit = hum(seed + st + 80, 0.005);
        const dur = len * sd * 0.92;
        if (inB) {
          b.lead(T(st), note, dur, {
            gain: 0.052, voice: 'chip', cutoff: 1900, attack: 0.012, release: 0.08,
            vibrato: len >= 4 ? 4 : 0, vibDelay: 0.14, delay: 0.3, rev: 0.35, pan: 0.1,
          }, jit);
        } else {
          b.epiano(T(st), note, { gain: 0.062, dur: Math.max(0.55, dur * 1.4), bright: 0.42, rev: 0.4, del: 0.22, pan: 0.1 }, jit);
          b.bell(T(st), note + 12, { gain: 0.012, dur: 0.5, ratio: 3.0, index: 0.6, rev: 0.5, del: 0.3, pan: -0.15 }, jit);
        }
      }
    }
    if (inB && bar % 2 === 0) {
      b.bell(T(0), chord[chord.length - 1] + 12, { gain: 0.02, dur: 1.1, ratio: 3.5, index: 0.7, rev: 0.6, del: 0.4, pan: 0.25 });
    }
    if (bar === 7) b.swell(T(8) - b.sec(0.9), 1.0, { gain: 0.02, f0: 500, f1: 2200, q: 0.8, rev: 0.5 });
  }
  b.crackle(0, L, { gain: 0.02, lp: 4600, hp: 350 });
  b.air(0, L, { gain: 0.009, hp: 900, lp: 3600 });
}

// === B (bright glass variant) — cathedral =================================
const CATHEDRAL_LEAD_A = {
  0: [[0, 78, 6], [8, 74, 4], [12, 73, 2]],
  1: [[0, 71, 6], [8, 74, 4], [12, 78, 2]],
  2: [[0, 81, 6], [8, 78, 4], [12, 76, 2]],
  3: [[0, 76, 8], [10, 73, 2], [12, 71, 4]],
  4: [[0, 78, 4], [4, 81, 4], [8, 83, 6], [14, 81, 2]],
  5: [[0, 79, 6], [8, 74, 4], [12, 71, 4]],
  6: [[0, 76, 4], [4, 78, 2], [6, 81, 4], [12, 79, 4]],
  7: [[0, 76, 8], [10, 73, 2], [12, 74, 2], [14, 76, 2]],
};
const CATHEDRAL_LEAD_B = {
  8: [[0, 83, 4], [4, 81, 2], [6, 78, 2], [8, 74, 4], [12, 78, 2], [14, 79, 2]],
  9: [[0, 78, 4], [4, 76, 2], [6, 74, 2], [8, 71, 6], [14, 74, 2]],
  10: [[0, 74, 4], [4, 78, 2], [6, 81, 2], [8, 83, 4], [12, 81, 2], [14, 78, 2]],
  11: [[0, 81, 6], [8, 78, 4], [12, 74, 4]],
  12: [[0, 79, 4], [4, 83, 2], [6, 86, 2], [8, 83, 4], [12, 79, 2], [14, 78, 2]],
  13: [[0, 74, 4], [4, 78, 2], [6, 81, 2], [8, 79, 4], [12, 76, 2], [14, 78, 2]],
  14: [[0, 76, 4], [4, 79, 2], [6, 81, 2], [8, 79, 4], [12, 76, 2], [14, 73, 2]],
  15: [[0, 76, 6], [8, 74, 2], [10, 73, 2], [12, 71, 4]],
};

function arrangeCathedral(b) {
  const P = b.progression;
  const sd = b.stepDur;
  const L = b.loopSeconds;
  for (let bar = 0; bar < 16; bar++) {
    const c = P[bar];
    const chord = c.notes;
    const root = c.root;
    const inB = bar >= 8;
    const T = (st) => bar * 16 + st;
    const seed = bar * 59;
    // ---- glassy disco drums ------------------------------------------------
    for (const st of [0, 4, 8, 12]) {
      const tt = T(st);
      b.kick(tt, { gain: st === 0 ? 0.38 : 0.34, f0: 142, f1: 48, decay: 0.24, click: 0.07, tone: 0.7, drive: 0.14 });
      b.duck(tt, { depth: 0.2, rel: 0.18 });
    }
    for (const st of [4, 12]) {
      b.snare(T(st), { gain: 0.105, tone: 185, decay: 0.14, rev: 0.3, lp: 6000, snap: 0.7 }, hum(seed + st, 0.002));
      b.rim(T(st), { gain: 0.075, freq: 820, rev: 0.36, pan: st === 4 ? -0.1 : 0.1 }, hum(seed + st, 0.002));
      if (inB) b.clap(T(st), { gain: 0.07, rev: 0.3, q: 1.1, spread: 0.013 }, 0.004);
    }
    for (const st of [2, 6, 10, 14]) {
      b.hat(T(st), { gain: 0.03, open: 1, decay: 0.12, hp: 6800, lp: 10800, pan: 0.16 }, hum(seed + st, 0.002));
    }
    for (let st = 0; st < 16; st++) {
      const hv = (st % 4 === 2 ? 0.011 : 0.016) + hash01(seed + st, 9) * 0.005;
      b.hat(T(st), { gain: hv, decay: 0.028, hp: 8000, lp: 11400, pan: -0.16 }, hum(seed + st, 0.0025));
      if (inB || st % 2 === 0) b.shaker(T(st), { gain: 0.009, decay: 0.035, hp: 5600, lp: 10400, pan: -0.24 }, hum(seed + st, 0.003));
    }
    if (bar === 7 || bar === 15) {
      b.tom(T(13), { gain: 0.14, f0: 172, f1: 106, decay: 0.17, pan: -0.2 });
      b.tom(T(14), { gain: 0.17, f0: 148, f1: 92, decay: 0.19, pan: 0.05 });
      b.tom(T(15), { gain: 0.2, f0: 126, f1: 78, decay: 0.21, pan: 0.25 });
    }
    // ---- octave bass -------------------------------------------------------
    const pat = inB
      ? [[0, 0, 1.5], [2, 12, 1.5], [4, 0, 1.5], [6, 12, 1.5], [8, 0, 1.5], [10, 12, 1.5], [12, 7, 1.4], [13, 12, 1.1], [14, 12, 1.2], [15, 10, 1.0]]
      : [[0, 0, 1.5], [2, 12, 1.5], [4, 0, 1.5], [6, 12, 1.5], [8, 0, 1.5], [10, 12, 1.5], [12, 7, 1.4], [14, 12, 1.4]];
    for (const [st, off, dsteps] of pat) {
      b.bass(T(st), root + off, {
        gain: st % 4 === 0 ? 0.15 : 0.13, dur: dsteps * sd * 0.85, voice: 'octave',
        cutoff: 280, peak: 1150, q: 1.7, rev: 0.04,
      }, hum(seed + st + 30, 0.002));
    }
    // ---- bright strings pad ------------------------------------------------
    if (bar % 2 === 0) {
      const next = P[Math.min(15, bar + 1)];
      const merged = mergeVoices(chord, next.notes);
      b.pad(T(0), merged, sd * 32 * 0.97, {
        gain: inB ? 0.042 : 0.034, voice: 'strings', cutoff: 1700, attack: 0.3, release: 0.5,
        chorus: 0.9, rev: 0.5,
      });
    }
    // ---- glass pluck arpeggio (8ths, extra 16ths in B) ---------------------
    const arpNotes = [chord[0], chord[1], chord[2], chord[3 % chord.length], chord[2], chord[1], chord[2], chord[chord.length - 1]];
    for (let k = 0; k < 16; k++) {
      const wanted = inB ? (k % 2 === 0 || k % 4 === 3) : k % 2 === 0;
      if (!wanted) continue;
      const n = arpNotes[k % arpNotes.length] + 12;
      b.pluck(T(k), n, {
        gain: k % 4 === 0 ? 0.024 : 0.019, dur: sd * 1.8, voice: 'soft', cutoff: 2900, rev: 0.42, del: 0.34, pan: k % 2 ? -0.28 : 0.28,
      }, hum(seed + k, 0.003));
    }
    // ---- shimmery string stabs ---------------------------------------------
    for (const st of inB ? [3, 6, 10, 14] : [3, 10]) {
      b.stab(T(st), chord.slice(-3), {
        gain: 0.036, dur: sd * 1.05, cutoff: 2400, attack: 0.012, voice: 'strings',
        rev: 0.42, del: 0.34, pan: st % 2 ? 0.16 : -0.12,
      });
    }
    if (bar % 4 === 3) {
      b.stab(T(15), chord.slice(-3).map((n) => n + 12), { gain: 0.03, dur: sd * 0.9, cutoff: 2600, attack: 0.008, voice: 'strings', rev: 0.45, del: 0.38 });
    }
    // ---- bell lead ---------------------------------------------------------
    const lead = inB ? CATHEDRAL_LEAD_B[bar] : CATHEDRAL_LEAD_A[bar];
    if (lead) {
      for (const [st, note, len] of lead) {
        const jit = hum(seed + st + 70, 0.002);
        const dur = len * sd * 0.92;
        b.bell(T(st), note, {
          gain: 0.052, dur: Math.max(0.6, dur * 1.9), ratio: 3.0, index: 0.8, rev: 0.6, del: 0.36, pan: 0.05, attack: 0.006,
        }, jit);
        b.bell(T(st), note - 12, {
          gain: 0.02, dur: Math.max(0.5, dur * 1.5), ratio: 2.0, index: 0.55, rev: 0.45, del: 0.22, pan: -0.1,
        }, jit);
      }
    }
    // ---- transitions -------------------------------------------------------
    if (bar === 7) b.swell(T(8) - b.sec(1.4), 1.5, { gain: 0.05, f0: 500, f1: 4600, q: 0.8, rev: 0.55 });
    if (bar === 15) b.swell(T(16) - b.sec(1.2), 1.3, { gain: 0.048, f0: 560, f1: 4800, q: 0.8, rev: 0.55 });
    if (bar === 0) b.metal(T(0), { gain: 0.03, base: 880, dur: 1.6, rev: 0.8, pan: -0.2 });
    if (bar === 8) b.metal(T(0), { gain: 0.032, base: 990, dur: 1.6, rev: 0.8, pan: 0.2 });
  }
  b.air(0, L, { gain: 0.006, hp: 1600, lp: 5200 });
}

// === D (hot tense variant) — reactor ======================================
const REACTOR_BASS_A = [[0, 0, 1.3], [2, 0, 1.1], [3, 12, 1.0], [5, 7, 1.1], [6, 0, 1.2], [8, 0, 1.3], [10, 12, 1.1], [11, 10, 1.0], [12, 0, 1.3], [14, 7, 1.1], [15, 12, 1.0]];
const REACTOR_BASS_B = [[0, 0, 1.4], [2, 12, 1.1], [3, 0, 1.0], [5, 7, 1.1], [6, 12, 1.0], [8, 0, 1.3], [9, 7, 1.0], [10, 12, 1.1], [11, 10, 1.0], [12, 0, 1.3], [14, 7, 1.1], [15, 12, 1.0]];
const REACTOR_BLEEPS = {
  0: [[6, 77, 2], [10, 72, 2]],
  1: [[4, 75, 2], [12, 79, 2]],
  2: [[6, 73, 2], [10, 77, 2]],
  3: [[4, 80, 2], [12, 72, 2]],
  4: [[6, 79, 2], [10, 75, 2]],
  5: [[4, 72, 2], [12, 80, 2]],
  6: [[6, 73, 2], [10, 77, 2]],
  7: [[4, 79, 2], [12, 82, 2]],
  8: [[6, 77, 2], [10, 73, 2]],
  9: [[4, 70, 2], [12, 80, 2]],
  10: [[6, 73, 2], [10, 80, 2]],
  11: [[4, 77, 2], [12, 72, 2]],
  12: [[6, 77, 2], [10, 72, 2]],
  13: [[4, 75, 2], [12, 84, 2]],
  14: [[6, 79, 2], [10, 75, 2]],
  15: [[4, 82, 2], [12, 77, 2]],
};
const REACTOR_LEAD_B = {
  8: [[0, 65, 6], [8, 68, 4], [12, 70, 4]],
  9: [[0, 68, 6], [8, 65, 4], [12, 61, 2], [14, 63, 2]],
  10: [[0, 68, 4], [4, 72, 4], [8, 73, 6], [14, 72, 2]],
  11: [[0, 68, 6], [8, 65, 4], [12, 61, 4]],
  12: [[0, 65, 4], [4, 68, 4], [8, 72, 6], [14, 70, 2]],
  13: [[0, 68, 4], [4, 70, 2], [6, 72, 4], [12, 75, 4]],
  14: [[0, 67, 4], [4, 70, 2], [6, 73, 4], [12, 75, 4]],
  15: [[0, 75, 3], [3, 73, 3], [6, 70, 3], [9, 67, 3], [12, 65, 4]],
};

function arrangeReactor(b) {
  const P = b.progression;
  const sd = b.stepDur;
  for (let bar = 0; bar < 16; bar++) {
    const c = P[bar];
    const chord = c.notes;
    const root = c.root;
    const inB = bar >= 8;
    const T = (st) => bar * 16 + st;
    const seed = bar * 73;
    // ---- electro drums -----------------------------------------------------
    const kickSteps = bar % 4 === 3 ? [0, 3, 6, 8, 11, 14] : bar % 4 === 1 ? [0, 3, 8, 10, 11] : [0, 3, 8, 11];
    for (const st of kickSteps) {
      const tt = T(st);
      b.kick(tt, {
        gain: st === 0 ? 0.48 : st === 8 ? 0.44 : 0.38, f0: 140, f1: 46, decay: 0.26, click: 0.06, tone: 0.68, drive: 0.34,
      });
      b.duck(tt, { depth: 0.32, rel: 0.16 });
    }
    for (const st of [4, 12]) {
      b.clap(T(st), { gain: 0.16, rev: 0.22, q: 1.05, spread: 0.011 }, hum(seed + st, 0.002));
      b.snare(T(st), { gain: 0.11, tone: 198, decay: 0.12, rev: 0.2, lp: 6000, snap: 0.9 }, hum(seed + st, 0.002));
    }
    if (bar % 4 === 3) b.snare(T(15), { gain: 0.06, tone: 188, decay: 0.08, rev: 0.16, lp: 5000, snap: 0.7 });
    const hv = [0.021, 0.01, 0.014, 0.011, 0.019, 0.01, 0.028, 0.012, 0.02, 0.01, 0.015, 0.011, 0.02, 0.01, 0.027, 0.012];
    for (let st = 0; st < 16; st++) {
      b.hat(T(st), {
        gain: hv[st] * (0.9 + hash01(seed + st, 4) * 0.2), decay: 0.028, hp: 7600, lp: 11200, pan: st % 2 ? 0.18 : -0.14,
      }, hum(seed + st, 0.002));
    }
    for (const st of inB ? [2, 6, 10, 14] : [6, 14]) {
      b.hat(T(st), { gain: 0.03, open: 1, decay: 0.1, hp: 6600, lp: 10400, pan: 0.14 });
    }
    for (let st = 0; st < 16; st++) {
      if (st % 4 === 3 && !inB) continue;
      b.shaker(T(st), { gain: 0.009 + (st % 2 === 0 ? 0.004 : 0), decay: 0.035, hp: 5200, lp: 10000, pan: -0.22 }, hum(seed + st, 0.003));
    }
    // ---- rubber acid bass --------------------------------------------------
    const bp = inB && bar % 2 === 1 ? REACTOR_BASS_B : REACTOR_BASS_A;
    for (const [st, off, dsteps] of bp) {
      b.bass(T(st), root + off, {
        gain: st % 4 === 0 ? 0.175 : 0.145, dur: dsteps * sd * 8 * 0.1, voice: 'acid',
        cutoff: 250, peak: 1150, q: 2.1, rev: 0.03,
      }, hum(seed + st + 20, 0.0015));
    }
    // ---- dub stabs ---------------------------------------------------------
    const stabSteps = inB ? [2, 10] : [6];
    for (const st of stabSteps) {
      b.stab(T(st), chord.slice(-4), {
        gain: 0.052, dur: sd * 1.25, cutoff: 1450, attack: 0.015, voice: 'strings',
        rev: 0.5, del: 0.45, pan: st === 2 ? -0.22 : 0.22,
      });
    }
    // ---- dark pad + airy strings ------------------------------------------
    b.pad(T(0), chord.map((n) => n - 12), sd * 16 * 0.98, {
      gain: inB ? 0.034 : 0.03, voice: 'dark', cutoff: inB ? 900 : 820, attack: 0.3, release: 0.45,
      chorus: 0.55, rev: 0.55,
    });
    if (bar % 2 === 0) {
      const next = P[Math.min(15, bar + 1)];
      const merged = mergeVoices(chord, next.notes);
      b.pad(T(0), merged.map((n) => n + 12), sd * 32 * 0.98, {
        gain: inB ? 0.022 : 0.016, voice: 'strings', cutoff: 1150, attack: 1.2, release: 1.0,
        chorus: 0.8, rev: 0.68,
      });
    }
    // ---- bleep motif -------------------------------------------------------
    const motif = REACTOR_BLEEPS[bar];
    if (motif) {
      for (const [st, note] of motif) {
        b.bell(T(st), note, {
          gain: 0.046, dur: 0.5, ratio: 2.0, index: 1.1, rev: 0.58, del: 0.46,
          pan: st < 8 ? -0.24 : 0.24,
        }, hum(seed + st + 60, 0.003));
      }
    }
    // ---- tense brass lead in B --------------------------------------------
    const lead = inB ? REACTOR_LEAD_B[bar] : null;
    if (lead) {
      for (const [st, note, len] of lead) {
        const jit = hum(seed + st + 80, 0.002);
        const dur = len * sd * 0.9;
        b.lead(T(st), note, dur, {
          gain: 0.058, voice: 'brass', cutoff: 1500, attack: 0.03, release: 0.12,
          vibrato: len >= 4 ? 4 : 0, vibDelay: 0.2, delay: 0.32, rev: 0.42, pan: -0.04,
        }, jit);
        b.lead(T(st), note - 12, dur, {
          gain: 0.024, voice: 'soft', cutoff: 950, attack: 0.04, release: 0.12, delay: 0.12, rev: 0.3, pan: 0.08,
        }, jit);
      }
    }
    // ---- transitions -------------------------------------------------------
    if (bar === 7) b.swell(T(8) - b.sec(1.6), 1.7, { gain: 0.068, f0: 300, f1: 4600, q: 1.3, rev: 0.6 });
    if (bar === 15) b.swell(T(16) - b.sec(1.7), 1.8, { gain: 0.072, f0: 320, f1: 5000, q: 1.3, rev: 0.6 });
    if (bar === 0) b.metal(T(0), { gain: 0.042, base: 370, dur: 1.5, rev: 0.8, pan: 0.2 });
    if (bar === 8) b.metal(T(0), { gain: 0.046, base: 440, dur: 1.4, rev: 0.75, pan: -0.2 });
  }
}

// ---------------------------------------------------------------------------
// Track table — 8 songs built from the 6 approved styles (A–F).
// ---------------------------------------------------------------------------
const PROG_HARBOR = [ // A Neon Noir Groove — Am9 / Fmaj9 / Dm9 / E7b9
  C(33, 57, 'min9'), C(29, 53, 'maj9'), C(38, 50, 'min9'), C(40, 52, 'dom7b9'),
  C(33, 57, 'min9'), C(29, 53, 'maj9'), C(35, 47, 'min7b5'), C(40, 52, 'dom7b9'),
  C(29, 53, 'maj9'), C(40, 52, 'min7'), C(38, 50, 'min9'), C(40, 52, 'dom7b9'),
  C(33, 57, 'min9'), C(29, 53, 'maj9'), C(38, 50, 'min9'), C(40, 52, 'dom7b9'),
];
const PROG_SUNSET = [ // B Italo Synth-Funk — Fmaj9 / G6 / Am7 / Cmaj7
  C(29, 53, 'maj9'), C(31, 55, 'six'), C(33, 57, 'min7'), C(36, 60, 'maj7'),
  C(29, 53, 'maj9'), C(31, 55, 'six'), C(33, 57, 'min7'), C(33, 57, 'min7'),
  C(29, 53, 'maj9'), C(31, 55, 'six'), C(33, 57, 'min7'), C(36, 60, 'maj7'),
  C(38, 50, 'min7'), C(40, 52, 'min7'), C(29, 53, 'maj9'), C(31, 55, 'six'),
];
const PROG_TOXIC = [ // D Deep Electro Warehouse — Em9 / Cmaj7 / Dmaj7 / Bm7
  C(40, 52, 'min9'), C(40, 52, 'min9'), C(36, 48, 'maj7'), C(36, 48, 'maj7'),
  C(38, 50, 'maj7'), C(38, 50, 'maj7'), C(35, 47, 'min7'), C(35, 47, 'min7'),
  C(40, 52, 'min9'), C(40, 52, 'min9'), C(36, 48, 'maj7'), C(36, 48, 'maj7'),
  C(33, 57, 'min9'), C(33, 57, 'min9'), C(35, 47, 'min7'), C(35, 47, 'min7'),
];
const PROG_VOID = [ // E Dark Cinematic Synth — 12 bars, Dm(add9) / Bbmaj7 / Gm9 / A
  X(38, [50, 53, 57, 64], 'Dm(add9)'), X(38, [50, 53, 57, 64], 'Dm(add9)'),
  X(34, [50, 53, 58, 62], 'Bbmaj7/D'), X(34, [50, 53, 58, 62], 'Bbmaj7/D'),
  X(31, [50, 55, 58, 62, 69], 'Gm9'), X(31, [50, 55, 58, 62, 69], 'Gm9'),
  X(33, [52, 57, 62, 64], 'Asus4'), X(33, [52, 57, 61, 64], 'A'),
  X(29, [53, 57, 60, 64], 'Fmaj7'), X(36, [52, 55, 59, 64], 'Cmaj7'),
  X(38, [50, 53, 57, 64], 'Dm(add9)'), X(33, [52, 57, 61, 64], 'A'),
];
const PROG_BOSS = [ // F Boss Breakbeat Funk — Em / Cmaj7 / Am7 / B7 (+ Fmaj7 in B)
  C(40, 52, 'min7'), C(40, 52, 'min7'), C(36, 48, 'maj7'), C(36, 48, 'maj7'),
  C(33, 45, 'min7'), C(33, 45, 'min7'), C(35, 47, 'dom7'), C(35, 47, 'dom7'),
  C(40, 52, 'min7'), C(40, 52, 'min7'), C(36, 48, 'maj7'), C(36, 48, 'maj7'),
  C(33, 45, 'min7'), C(29, 53, 'maj7'), C(35, 47, 'dom7'), C(35, 47, 'dom7'),
];
const PROG_MENU = [ // C Lo-fi Arcade Chillhop — Dmaj9 / Bm7 / Gmaj7 / A7
  C(38, 50, 'maj9'), C(35, 47, 'min7'), C(31, 55, 'maj7'), C(33, 57, 'dom7'),
  C(38, 50, 'maj9'), C(35, 47, 'min7'), C(40, 52, 'min9'), C(33, 57, 'dom7'),
  C(31, 55, 'maj7'), C(42, 54, 'min7'), C(40, 52, 'min9'), C(33, 57, 'dom7'),
  C(38, 50, 'maj9'), C(35, 47, 'min7'), C(40, 52, 'min9'), C(33, 57, 'dom7'),
];
const PROG_CATHEDRAL = [ // B bright variant — Bm9 / Gmaj7 / Dmaj9 / A6 / Em9 / A7
  C(35, 59, 'min9'), C(31, 55, 'maj7'), C(38, 50, 'maj9'), C(33, 57, 'six'),
  C(35, 59, 'min9'), C(31, 55, 'maj7'), C(40, 52, 'min9'), C(33, 57, 'dom7'),
  C(31, 55, 'maj9'), C(40, 52, 'min9'), C(35, 59, 'min9'), C(38, 50, 'maj7'),
  C(31, 55, 'maj9'), C(40, 52, 'min9'), C(33, 57, 'dom7'), C(33, 57, 'dom7'),
];
const PROG_REACTOR = [ // D hot variant — Fm9 / Dbmaj7 / Abmaj7 / Eb7 (+ Bbm7 in B)
  C(41, 53, 'min9'), C(41, 53, 'min9'), C(37, 49, 'maj7'), C(37, 49, 'maj7'),
  C(32, 56, 'maj7'), C(32, 56, 'maj7'), C(39, 51, 'dom7'), C(39, 51, 'dom7'),
  C(34, 58, 'min7'), C(34, 58, 'min7'), C(37, 49, 'maj7'), C(37, 49, 'maj7'),
  C(41, 53, 'min9'), C(41, 53, 'min9'), C(39, 51, 'dom7'), C(39, 51, 'dom7'),
];

export const TRACKS = Object.freeze({
  harbor: Object.freeze({
    id: 'harbor', title: 'Portowy Neon', style: 'A', drums: 'noir', bpm: 92, swing: 0.16, bars: 16, aBars: 8,
    progression: PROG_HARBOR,
    mix: { compThreshold: -9, compRatio: 1.8, revSec: 0.55, revDecay: 4.5, revDamp: 0.24, revSend: 0.24, revReturn: 0.2, delaySteps: 3, delayLp: 1900, delayPan: -0.24 },
    arrange: arrangeHarbor,
  }),
  sunset: Object.freeze({
    id: 'sunset', title: 'Zachód nad Bulwarem', style: 'B', drums: 'italo', bpm: 114, swing: 0.04, bars: 16, aBars: 8,
    progression: PROG_SUNSET,
    mix: { compThreshold: -8, compRatio: 1.9, revSec: 0.48, revDecay: 4.8, revDamp: 0.28, revSend: 0.22, revReturn: 0.18, delaySteps: 3, delayLp: 2200, delayPan: -0.24 },
    arrange: arrangeSunset,
  }),
  toxic: Object.freeze({
    id: 'toxic', title: 'Kwaśny Drenaż', style: 'D', drums: 'electro', bpm: 122, swing: 0.03, bars: 16, aBars: 8,
    progression: PROG_TOXIC,
    mix: { compThreshold: -8, compRatio: 2.0, revSec: 0.62, revDecay: 4.6, revDamp: 0.26, revSend: 0.24, revReturn: 0.22, delaySteps: 3, delayLp: 2000, delayPan: -0.24 },
    arrange: arrangeToxic,
  }),
  void: Object.freeze({
    id: 'void', title: 'Pustka Przemysłowa', style: 'E', drums: 'cinematic', bpm: 80, swing: 0, bars: 12, aBars: 8,
    progression: PROG_VOID,
    mix: { compThreshold: -10, compRatio: 1.6, revSec: 0.88, revDecay: 4.2, revDamp: 0.22, revSend: 0.3, revReturn: 0.28, delaySteps: 3, delayLp: 1650, delayPan: -0.26 },
    arrange: arrangeVoid,
  }),
  cathedral: Object.freeze({
    id: 'cathedral', title: 'Kryształowa Katedra', style: 'B', drums: 'italo', bpm: 110, swing: 0.04, bars: 16, aBars: 8,
    progression: PROG_CATHEDRAL,
    mix: { compThreshold: -9, compRatio: 1.7, revSec: 0.8, revDecay: 4.3, revDamp: 0.22, revSend: 0.28, revReturn: 0.26, delaySteps: 3, delayLp: 2200, delayPan: -0.22 },
    arrange: arrangeCathedral,
  }),
  reactor: Object.freeze({
    id: 'reactor', title: 'Stopiony Reaktor', style: 'D', drums: 'electro', bpm: 126, swing: 0.03, bars: 16, aBars: 8,
    progression: PROG_REACTOR,
    mix: { compThreshold: -8, compRatio: 2.0, revSec: 0.58, revDecay: 4.6, revDamp: 0.25, revSend: 0.24, revReturn: 0.2, delaySteps: 3, delayLp: 1950, delayPan: -0.24 },
    arrange: arrangeReactor,
  }),
  boss: Object.freeze({
    id: 'boss', title: 'Overlord - Motyw', style: 'F', drums: 'breakbeat', bpm: 128, swing: 0.02, bars: 16, aBars: 8,
    progression: PROG_BOSS,
    mix: { compThreshold: -8, compRatio: 2.0, revSec: 0.46, revDecay: 4.8, revDamp: 0.26, revSend: 0.22, revReturn: 0.18, delaySteps: 3, delayLp: 2100, delayPan: -0.24 },
    arrange: arrangeBoss,
  }),
  menu: Object.freeze({
    id: 'menu', title: 'Nocny Posterunek', style: 'C', drums: 'chill', bpm: 88, swing: 0.22, bars: 16, aBars: 8,
    progression: PROG_MENU,
    mix: { compThreshold: -10, compRatio: 1.6, revSec: 0.52, revDecay: 4.4, revDamp: 0.2, revSend: 0.22, revReturn: 0.18, delaySteps: 3, delayLp: 1600, delayPan: -0.2 },
    arrange: arrangeMenu,
  }),
});

export const TRACK_IDS = Object.freeze(['harbor', 'sunset', 'toxic', 'void', 'cathedral', 'reactor', 'boss', 'menu']);
export const TRACK_FALLBACK = 'harbor';

// ---------------------------------------------------------------------------
// Compiler + static validation (Node-safe, deterministic)
// ---------------------------------------------------------------------------
const MIX_KEYS = ['compThreshold', 'compRatio', 'revSec', 'revDecay', 'revDamp', 'revSend', 'revReturn', 'delaySteps', 'delayLp', 'delayPan'];

/** Compile a raw track definition into per-16th-step event lists + summary stats. */
export function compileTrack(track) {
  if (typeof track.arrange !== 'function') throw new Error(`track ${track.id}: missing arranger`);
  const stepDur = 60 / track.bpm / 4;
  const loopSteps = track.bars * 16;
  const steps = Array.from({ length: loopSteps }, () => []);
  const builder = new SongBuilder(track, steps);
  track.arrange(builder);
  for (const list of steps) {
    list.sort((a, b) => a.at - b.at || a.seq - b.seq);
    for (const ev of list) delete ev.seq;
  }
  const aEnd = track.aBars * 16;
  const stats = {
    a: { bars: track.aBars, steps: aEnd, events: 0, kinds: {} },
    b: { bars: track.bars - track.aBars, steps: loopSteps - aEnd, events: 0, kinds: {} },
  };
  steps.forEach((list, idx) => {
    const sec = idx < aEnd ? stats.a : stats.b;
    for (const ev of list) {
      sec.events++;
      sec.kinds[ev.kind] = (sec.kinds[ev.kind] || 0) + 1;
    }
  });
  for (const sec of [stats.a, stats.b]) {
    const k = sec.kinds;
    sec.drums = DRUM_KINDS.reduce((n, name) => n + (k[name] || 0), 0);
    sec.melody = (k.lead || 0) + (k.bell || 0);
    sec.bass = k.bass || 0;
    sec.pads = (k.pad || 0) + (k.drone || 0);
    sec.perBar = +(sec.events / Math.max(1, sec.bars)).toFixed(2);
  }
  const style = STYLES[track.style];
  return {
    id: track.id,
    title: track.title,
    style: track.style,
    styleName: style ? style.name : '',
    bpm: track.bpm,
    swing: track.swing || 0,
    bars: track.bars,
    aBars: track.aBars,
    loopSteps,
    stepDur,
    loopSeconds: loopSteps * stepDur,
    steps,
    chords: track.progression.map((c) => ({ root: c.root, quality: c.quality, notes: [...c.notes] })),
    mix: { ...track.mix },
    stats,
  };
}

function validateChord(errors, tag, chord) {
  if (!chord || typeof chord !== 'object') {
    errors.push(`${tag}: bad chord`);
    return false;
  }
  if (!(chord.root >= 20 && chord.root <= 52)) {
    errors.push(`${tag}: chord root ${chord.root} out of range`);
    return false;
  }
  if (!Array.isArray(chord.notes) || chord.notes.length < 3 || chord.notes.length > 6) {
    errors.push(`${tag}: chord voicing must have 3-6 notes`);
    return false;
  }
  for (const n of chord.notes) {
    if (!Number.isInteger(n) || n < 30 || n > 96) {
      errors.push(`${tag}: chord note ${n} out of range`);
      return false;
    }
  }
  return true;
}

/** Static validation of every track — returns a list of human-readable problems. */
export function validateTracks(tracks = TRACKS) {
  const errors = [];
  for (const id of TRACK_IDS) {
    const raw = tracks[id];
    if (!raw) {
      errors.push(`${id}: missing track`);
      continue;
    }
    let structural = false;
    if (!(Number.isFinite(raw.bpm) && raw.bpm >= 60 && raw.bpm <= 180)) {
      errors.push(`${id}: bpm ${raw.bpm} out of range (60-180)`);
    }
    if (!(Number.isInteger(raw.bars) && raw.bars >= 8 && raw.bars <= 24)) {
      errors.push(`${id}: bars ${raw.bars} out of range (8-24)`);
      structural = true;
    }
    if (!(Number.isInteger(raw.aBars) && raw.aBars >= 1 && raw.aBars < raw.bars)) {
      errors.push(`${id}: aBars ${raw.aBars} out of range`);
      structural = true;
    }
    if (!(Number.isFinite(raw.swing) && raw.swing >= 0 && raw.swing <= 0.35)) {
      errors.push(`${id}: swing ${raw.swing} out of range`);
    }
    if (!STYLES[raw.style]) errors.push(`${id}: unknown style ${raw.style}`);
    if (!DRUM_STYLES[raw.drums]) errors.push(`${id}: unknown drum style ${raw.drums}`);
    if (typeof raw.arrange !== 'function') {
      errors.push(`${id}: missing arranger`);
      structural = true;
    }
    if (!raw.mix || typeof raw.mix !== 'object') {
      errors.push(`${id}: missing mix config`);
    } else {
      for (const key of MIX_KEYS) {
        if (!Number.isFinite(raw.mix[key])) errors.push(`${id}: mix.${key} missing`);
      }
    }
    if (!Array.isArray(raw.progression)) {
      errors.push(`${id}: progression missing`);
      structural = true;
    } else if (Number.isInteger(raw.bars) && raw.progression.length !== raw.bars) {
      errors.push(`${id}: progression must have ${raw.bars} bars (has ${raw.progression.length})`);
      structural = true;
    } else {
      raw.progression.forEach((c, i) => {
        if (!validateChord(errors, `${id}[${i}]`, c)) structural = true;
      });
    }
    if (structural) continue;
    const compiled = compileTrack(raw);
    if (compiled.bars.length !== undefined) errors.push(`${id}: unexpected legacy bar format`);
    if (compiled.loopSteps !== raw.bars * 16) errors.push(`${id}: loopSteps ${compiled.loopSteps} != ${raw.bars * 16}`);
    if (!(compiled.stats.a.melody > 0)) errors.push(`${id}: no melody in A section`);
    if (!(compiled.stats.b.melody > 0)) errors.push(`${id}: no melody in B section`);
    if (!(compiled.stats.a.drums > 0 && compiled.stats.b.drums > 0)) errors.push(`${id}: missing drums in A/B`);
    if (!(compiled.stats.a.bass > 0 && compiled.stats.b.bass > 0)) errors.push(`${id}: missing bass in A/B`);
    if (!(compiled.stats.a.pads + (compiled.stats.a.kinds.stab || 0) > 0 && compiled.stats.b.pads + (compiled.stats.b.kinds.stab || 0) > 0)) errors.push(`${id}: missing harmony (pad/drone/stab) in A/B`);
    const maxAt = compiled.stepDur * 3;
    for (let s = 0; s < compiled.steps.length; s++) {
      for (const ev of compiled.steps[s]) {
        const tag = `${id}@step${s}:${ev.kind}`;
        if (!EVENT_KINDS.includes(ev.kind)) {
          errors.push(`${tag}: unknown event kind`);
          continue;
        }
        if (!Number.isFinite(ev.at) || ev.at < -0.05 || ev.at > maxAt) {
          errors.push(`${tag}: timing offset ${ev.at} out of range`);
        }
        if (ev.kind === 'duck') {
          if (!(ev.depth >= 0.05 && ev.depth <= 0.4)) errors.push(`${tag}: duck depth ${ev.depth} out of range`);
          if (!(ev.rel >= 0.05 && ev.rel <= 0.6)) errors.push(`${tag}: duck rel ${ev.rel} out of range`);
          continue;
        }
        const cap = EVENT_GAIN_CAPS[ev.kind];
        if (!(Number.isFinite(ev.gain) && ev.gain > 0 && ev.gain <= cap)) {
          errors.push(`${tag}: gain ${ev.gain} out of range (max ${cap})`);
        }
        if ('note' in ev && !(ev.note >= 24 && ev.note <= 100)) errors.push(`${tag}: note ${ev.note} out of range`);
        if ('notes' in ev) {
          if (!Array.isArray(ev.notes) || ev.notes.length < 1 || ev.notes.length > 8) {
            errors.push(`${tag}: bad notes list`);
          } else {
            for (const n of ev.notes) {
              if (!(Number.isInteger(n) && n >= 24 && n <= 100)) errors.push(`${tag}: note ${n} out of range`);
            }
          }
        }
        if ('dur' in ev && !(Number.isFinite(ev.dur) && ev.dur > 0 && ev.dur <= 120)) errors.push(`${tag}: dur ${ev.dur} out of range`);
        if (ev.kind === 'bass' && ev.voice && !BASS_VOICES.includes(ev.voice)) errors.push(`${tag}: unknown bass voice ${ev.voice}`);
        if (ev.kind === 'lead' && !LEAD_VOICES.includes(ev.voice)) errors.push(`${tag}: unknown lead voice ${ev.voice}`);
        if ((ev.kind === 'pad' || ev.kind === 'drone') && ev.voice && !PAD_VOICES.includes(ev.voice)) errors.push(`${tag}: unknown pad voice ${ev.voice}`);
        if (ev.kind === 'pluck' && ev.voice && !PLUCK_VOICES.includes(ev.voice)) errors.push(`${tag}: unknown pluck voice ${ev.voice}`);
        if (ev.kind === 'stab' && ev.voice && !STAB_VOICES.includes(ev.voice)) errors.push(`${tag}: unknown stab voice ${ev.voice}`);
      }
    }
  }
  return errors;
}

const compiledCache = new Map();
/** Compiled (cached) track for playback. Unknown ids fall back to harbor. */
export function getCompiledTrack(id) {
  const key = TRACKS[id] ? id : TRACK_FALLBACK;
  if (!compiledCache.has(key)) compiledCache.set(key, compileTrack(TRACKS[key]));
  return compiledCache.get(key);
}

// ---------------------------------------------------------------------------
// Synth — mixer + scheduler + instruments + SFX
// ---------------------------------------------------------------------------
// Per-track makeup trim: brings the approved prototype levels down to the game
// mix (musicGain 0.44 × master 0.85) while leaving ~0.8 dB of headroom for the
// frenzy layer. Values follow the raw RMS of each style prototype.
const TRACK_TRIM = Object.freeze({
  harbor: 2.62, sunset: 2.54, toxic: 2.07, void: 2.06, cathedral: 2.52, reactor: 2.03, boss: 2.42, menu: 2.64,
});

export class Synth {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.limiter = null;
    this.musicMix = null;
    this.musicComp = null;
    this.musicTrim = null;
    this.musicPump = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.sfxBus = null;
    this.reverb = null;
    this.reverbHp = null;
    this.reverbIRs = null;
    this.delays = [];
    this.delay = null;
    this.delayFilter = null;
    this.delayFeedback = null;
    this.delayWetNode = null;
    this.delaySend = null;
    this.reverbSend = null;
    this.reverbWet = null;
    this.noiseBuffer = null;
    this.crackleBuffer = null;
    this._driveCurves = new Map();
    this._lastDrive = -1;
    this._lastDriveCurve = null;
    this.muted = false;
    this.musicOn = false;
    this.musicEnabled = true;
    this.paused = false;
    this.frenzy = false;
    this.volumes = { ...DEFAULT_VOLUMES };
    this.track = getCompiledTrack(TRACK_FALLBACK);
    this.pendingTrack = null;
    this.musicTimer = null;
    this.nextStepTime = 0;
    this.stepIndex = 0;
    this._chompFlip = false;
    this._lastChompAt = 0;
    this._lastSfx = new Map();
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    }
    try {
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return null;
      const ctx = new AC();
      this.ctx = ctx;

      // Master chain: mix -> master gain -> limiter -> destination.
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : AUDIO_LIMITS.master;
      this.limiter = ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -9;
      this.limiter.knee.value = 6;
      this.limiter.ratio.value = 14;
      this.limiter.attack.value = 0.003;
      this.limiter.release.value = 0.16;
      this.master.connect(this.limiter);
      this.limiter.connect(ctx.destination);

      // Music chain: instruments -> musicMix -> track compressor -> trim ->
      // pump (sidechain duck) -> musicGain -> master.
      this.musicMix = ctx.createGain();
      this.musicMix.gain.value = 1;
      this.musicComp = ctx.createDynamicsCompressor();
      this.musicComp.threshold.value = -12;
      this.musicComp.knee.value = 8;
      this.musicComp.ratio.value = 3;
      this.musicComp.attack.value = 0.01;
      this.musicComp.release.value = 0.18;
      this.musicTrim = ctx.createGain();
      this.musicTrim.gain.value = 1;
      this.musicPump = ctx.createGain();
      this.musicPump.gain.value = 1;
      this.musicGain = ctx.createGain();
      this.musicGain.gain.value = 0;
      this.musicMix.connect(this.musicComp);
      this.musicComp.connect(this.musicTrim);
      this.musicTrim.connect(this.musicPump);
      this.musicPump.connect(this.musicGain);
      this.musicGain.connect(this.master);

      // SFX bus: one-shots -> sfxBus -> sfxGain -> master.
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = 1;
      this.sfxGain = ctx.createGain();
      this.sfxGain.gain.value = AUDIO_LIMITS.sfx * this.volumes.sfx * (this.muted ? 0 : 1);
      this.sfxBus.connect(this.sfxGain);
      this.sfxGain.connect(this.master);

      // Procedural convolution reverb (per-track short room impulse cached by track id).
      this.reverbIRs = new Map();
      this.reverb = ctx.createConvolver();
      this.reverb.buffer = this._reverbFor(this.track);
      this.reverbSend = ctx.createGain();
      this.reverbSend.gain.value = this.track.mix.revSend;
      this.reverbHp = ctx.createBiquadFilter();
      this.reverbHp.type = 'highpass';
      this.reverbHp.frequency.value = 320;
      this.reverbHp.Q.value = 0.7;
      this.reverbWet = ctx.createGain();
      this.reverbWet.gain.value = this.track.mix.revReturn;
      this.reverbSend.connect(this.reverbHp);
      this.reverbHp.connect(this.reverb);
      this.reverb.connect(this.reverbWet);
      this.reverbWet.connect(this.musicMix);

      // Stereo tempo delay: two grid-locked taps (3 and 4 sixteenths) with filtered feedback.
      this.delaySend = ctx.createGain();
      this.delaySend.gain.value = 1;
      const dt = this.track.stepDur * this.track.mix.delaySteps;
      const makeDelay = (time, fb, wet, lpHz, pan) => {
        const d = ctx.createDelay(2);
        d.delayTime.value = time;
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = lpHz;
        f.Q.value = 0.4;
        const g = ctx.createGain();
        g.gain.value = fb;
        const w = ctx.createGain();
        w.gain.value = wet;
        const src = ctx.createGain();
        this.delaySend.connect(src);
        src.connect(d);
        d.connect(f);
        f.connect(g);
        g.connect(d);
        f.connect(w);
        let panner = null;
        if (ctx.createStereoPanner) {
          panner = ctx.createStereoPanner();
          panner.pan.value = pan;
          w.connect(panner);
          panner.connect(this.musicMix);
        } else {
          w.connect(this.musicMix);
        }
        return { delay: d, filter: f, feedback: g, wet: w, src, panner, baseFb: fb, baseWet: wet };
      };
      const line1 = makeDelay(dt, 0.16, 0.18, this.track.mix.delayLp, this.track.mix.delayPan);
      const line2 = makeDelay(this.track.stepDur * 4, 0.08, 0.1, this.track.mix.delayLp * 0.78, -this.track.mix.delayPan);
      this.delays = [line1, line2];
      this.delay = line1.delay;
      this.delayFilter = line1.filter;
      this.delayFeedback = line1.feedback;
      this.delayWetNode = line1.wet;
      this.delay2 = line2.delay;

      // 2.5 seconds of deterministic white noise (drums, risers, air beds).
      const length = Math.floor(ctx.sampleRate * 2.5);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = hash01(i, 7919) * 2 - 1;
      this.noiseBuffer = buffer;
      this.crackleBuffer = this._makeCrackle();

      this._applyTrackMix(0.01);
      this._applyGains(0.01);
      return ctx;
    } catch (err) {
      this.ctx = null;
      return null;
    }
  }

  _makeImpulse(seconds, decay, damp = 0.26, seed = 3) {
    const ctx = this.ctx;
    const rate = ctx.sampleRate;
    const len = Math.max(1, Math.floor(rate * seconds));
    const preDelay = Math.min(Math.floor(len * 0.12), Math.floor(rate * 0.015));
    const tailLen = Math.max(1, len - preDelay);
    const fadeIn = Math.max(1, Math.floor(rate * 0.004));
    const fadeOut = Math.max(1, Math.floor(tailLen * 0.08));
    const hpAlpha = Math.exp((-2 * Math.PI * 220) / rate);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      let hpIn = 0;
      let hpOut = 0;
      for (let i = preDelay; i < len; i++) {
        const idx = i - preDelay;
        const pos = idx / tailLen;
        const env = Math.exp(-pos * decay);
        const curDamp = Math.max(0.05, damp * (1 - 0.72 * pos));
        const n = hash01(i, seed * 131 + ch * 97) * 2 - 1;
        lp += (n - lp) * curDamp;
        hpOut = hpAlpha * (hpOut + lp - hpIn);
        hpIn = lp;
        let win = 1;
        if (idx < fadeIn) win = idx / fadeIn;
        else if (idx > tailLen - fadeOut) win = (tailLen - idx) / fadeOut;
        d[i] = hpOut * env * win;
      }
    }
    return buf;
  }

  _reverbFor(track) {
    let buf = this.reverbIRs.get(track.id);
    if (!buf) {
      const m = track.mix;
      buf = this._makeImpulse(m.revSec, m.revDecay, m.revDamp, 3);
      this.reverbIRs.set(track.id, buf);
    }
    return buf;
  }

  _makeCrackle() {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * 4);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const r = hash01(i, 8123);
      if (r > 0.9996) d[i] = (hash01(i, 55) * 2 - 1) * 0.18;
      else if (r > 0.9985) d[i] = (hash01(i, 66) * 2 - 1) * 0.03;
      else d[i] = 0;
    }
    return buf;
  }

  _applyTrackMix(tc = 0.04) {
    if (!this.ctx || !this.reverb) return;
    const now = this.ctx.currentTime;
    const mix = this.track.mix;
    const set = (param, value) => {
      param.cancelScheduledValues(now);
      param.setTargetAtTime(value, now, tc);
    };
    const nextIR = this._reverbFor(this.track);
    if (this.reverb.buffer !== nextIR) this.reverb.buffer = nextIR;
    set(this.reverbSend.gain, mix.revSend);
    set(this.reverbWet.gain, mix.revReturn);
    set(this.musicComp.threshold, mix.compThreshold);
    set(this.musicComp.ratio, mix.compRatio);
    this.musicComp.knee.value = 8;
    this.musicComp.attack.value = 0.01;
    this.musicComp.release.value = 0.18;
    set(this.musicTrim.gain, TRACK_TRIM[this.track.id] ?? 2.4);
    this._applyDelays(mix, tc);
  }

  _applyDelays(mix, tc = 0.08) {
    if (!this.ctx || !this.delays.length) return;
    const now = this.ctx.currentTime;
    const stepDur = this.track.stepDur;
    const dt = stepDur * mix.delaySteps;
    const fbBoost = this.frenzy ? 1.05 : 1;
    const wetBoost = this.frenzy ? 1.06 : 1;
    const lp = mix.delayLp;
    const pan = mix.delayPan;
    const times = [dt, stepDur * 4];
    const lps = [lp, lp * 0.78];
    const pans = [pan, -pan];
    this.delays.forEach((line, i) => {
      line.delay.delayTime.cancelScheduledValues(now);
      line.delay.delayTime.setTargetAtTime(times[i], now, tc);
      line.filter.frequency.cancelScheduledValues(now);
      line.filter.frequency.setTargetAtTime(lps[i], now, tc);
      line.feedback.gain.setTargetAtTime(line.baseFb * fbBoost, now, tc);
      line.wet.gain.setTargetAtTime(line.baseWet * wetBoost, now, tc);
      if (line.panner) {
        line.panner.pan.cancelScheduledValues(now);
        line.panner.pan.setTargetAtTime(pans[i], now, tc);
      }
    });
  }

  _applyGains(tc = 0.04) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const musicTarget = this.musicOn && this.musicEnabled
      ? AUDIO_LIMITS.music * this.volumes.music * (this.paused ? 0.3 : 1)
      : 0;
    const sfxTarget = AUDIO_LIMITS.sfx * this.volumes.sfx;
    const masterTarget = this.muted ? 0 : AUDIO_LIMITS.master;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setTargetAtTime(musicTarget, now, tc);
    this.sfxGain.gain.setTargetAtTime(sfxTarget, now, tc);
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(masterTarget, now, tc);
  }

  setMuted(muted) {
    this.muted = !!muted;
    this._applyGains(0.025);
  }

  toggleMuted() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setVolumes(next = {}) {
    const clamp = (v, fallback) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(1, Number(v))) : fallback);
    if (next.music !== undefined) this.volumes.music = clamp(next.music, this.volumes.music);
    if (next.sfx !== undefined) this.volumes.sfx = clamp(next.sfx, this.volumes.sfx);
    this._applyGains(0.05);
    return { ...this.volumes };
  }

  setMusicEnabled(enabled) {
    this.musicEnabled = !!enabled;
    this._applyGains(0.05);
    return this.musicEnabled;
  }

  toggleMusicEnabled() {
    return this.setMusicEnabled(!this.musicEnabled);
  }

  // Duck the music while paused; the scheduler keeps running so resuming
  // picks up the groove without a restart glitch.
  setPaused(paused) {
    this.paused = !!paused;
    this._applyGains(0.08);
  }

  setFrenzy(active) {
    this.frenzy = !!active;
    if (this.ctx) this._applyDelays(this.track.mix, 0.1);
  }

  // -------------------------------------------------------------------------
  // Music transport
  // -------------------------------------------------------------------------
  setTrack(id, immediate = false) {
    const next = getCompiledTrack(id);
    const current = this.pendingTrack || this.track;
    if (current.id === next.id) {
      if (immediate && this.pendingTrack) {
        this.track = next;
        this.pendingTrack = null;
        this.stepIndex = 0;
        this._applyTrackMix(0.05);
      }
      return;
    }
    if (!this.musicOn || immediate) {
      this.track = next;
      this.pendingTrack = null;
      this.stepIndex = 0;
      this._applyTrackMix(0.05);
      return;
    }
    this.pendingTrack = next;
  }

  startMusic(trackId) {
    const ctx = this.ensure();
    if (!ctx) return;
    if (trackId) {
      const wanted = getCompiledTrack(trackId);
      if (wanted.id !== this.track.id) {
        this.track = wanted;
        this.stepIndex = 0;
      }
      this.pendingTrack = null;
      this._applyTrackMix(0.04);
    }
    if (this.musicOn) return;
    this.musicOn = true;
    this.nextStepTime = ctx.currentTime + 0.1;
    this.musicTimer = setInterval(() => this._scheduler(), 25);
    this._applyGains(0.08);
    this._scheduler();
  }

  stopMusic() {
    this.musicOn = false;
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this._applyGains(0.08);
  }

  _scheduler() {
    if (!this.musicOn || !this.ctx) return;
    const ctx = this.ctx;
    if (this.nextStepTime < ctx.currentTime - 0.25) this.nextStepTime = ctx.currentTime + 0.06;
    let guard = 0;
    while (this.nextStepTime < ctx.currentTime + 0.14 && guard++ < 8) {
      const stepDur = 60 / this.track.bpm / 4;
      if (this.musicEnabled) this._scheduleStep(this.stepIndex, this.nextStepTime, stepDur);
      this.stepIndex++;
      if (this.stepIndex % 16 === 0 && this.pendingTrack) {
        this.track = this.pendingTrack;
        this.pendingTrack = null;
        this.stepIndex = 0;
        this._applyTrackMix(0.06);
      }
      if (this.stepIndex >= this.track.loopSteps) this.stepIndex = 0;
      this.nextStepTime += stepDur;
    }
  }

  // Sidechain pump keyed by kick events. Never ducks below AUDIO_LIMITS.pumpFloor.
  _duckAt(t, depth = 0.3, rel = 0.18) {
    if (!this.musicPump || !this.ctx) return;
    const g = this.musicPump.gain;
    const floor = Math.max(AUDIO_LIMITS.pumpFloor, Math.min(1, 1 - depth));
    const start = Math.max(t, this.ctx.currentTime);
    const end = start + Math.max(0.08, rel);
    g.cancelScheduledValues(start);
    g.setValueAtTime(1, start);
    g.linearRampToValueAtTime(floor, start + 0.014);
    g.linearRampToValueAtTime(1, end);
  }

  _pump(t, strength = 1) {
    this._duckAt(t, 0.2 * strength, 0.22);
  }

  _scheduleStep(step, time, stepDur) {
    const ctx = this.ctx;
    const track = this.track;
    const events = track.steps[step] || [];
    const s = step % 16;
    for (const ev of events) {
      const t = Math.max(time + ev.at, ctx.currentTime + 0.004);
      this._playEvent(ev, t, stepDur);
    }
    if (this.frenzy) this._frenzyLayer(events, s, time, stepDur);
  }

  _playEvent(ev, t) {
    switch (ev.kind) {
      case 'kick': this._kick(t, ev); break;
      case 'snare': this._snare(t, ev); break;
      case 'clap': this._clap(t, ev); break;
      case 'hat': this._hat(t, ev); break;
      case 'shaker': this._shaker(t, ev); break;
      case 'rim': this._rim(t, ev); break;
      case 'tom': this._tom(t, ev); break;
      case 'metal': this._metalHit(t, ev); break;
      case 'epiano': this._epiano(t, ev.note, ev); break;
      case 'bell': this._bell(t, ev.note, ev); break;
      case 'bass': this._bass(t, ev.note, ev); break;
      case 'pad': this._pad(t, ev.notes, ev.dur, ev); break;
      case 'pluck': this._pluck(t, ev.note, ev); break;
      case 'lead': this._lead(t, ev.note, ev.dur, ev); break;
      case 'stab': this._stab(t, ev.notes, ev); break;
      case 'drone': this._drone(t, ev.note, ev.dur, ev); break;
      case 'swell': this._swell(t, ev.dur, ev); break;
      case 'crackle': this._crackle(t, ev.dur, ev); break;
      case 'air': this._air(t, ev.dur, ev); break;
      case 'duck': this._duckAt(t, ev.depth, ev.rel); break;
      default: break;
    }
  }

  // Szał layer: extra hats/ghosts, octave shimmer on leads/bells/plucks and a
  // tighter pump — layered over any song without touching its arrangement.
  _frenzyLayer(events, s, time, stepDur) {
    const ctx = this.ctx;
    const base = Math.max(time + 0.002, ctx.currentTime + 0.006);
    this._hat(base, {
      gain: s % 2 === 0 ? 0.02 : 0.014, decay: 0.026, hp: 8000, lp: 11400, pan: s % 2 ? 0.22 : -0.2,
    });
    if (s % 4 === 2) {
      this._hat(base, { gain: 0.021, open: 1, decay: 0.1, hp: 6800, lp: 10400, pan: s % 8 === 2 ? 0.18 : -0.16 });
    }
    if (s === 4 || s === 12) {
      this._clap(base, { gain: 0.045, rev: 0.06, q: 1.2, spread: 0.01 });
      this._snare(base, { gain: 0.032, tone: 205, decay: 0.07, rev: 0.04, lp: 4600, snap: 0.7 });
    }
    if (s === 0) this._duckAt(base, 0.16, 0.18);
    for (const ev of events) {
      const t = Math.max(time + ev.at, ctx.currentTime + 0.006);
      if (ev.kind === 'lead') {
        this._lead(t, ev.note + 12, ev.dur * 0.88, {
          gain: Math.min(0.032, ev.gain * 0.34), voice: 'glow', cutoff: 2100, attack: 0.018, release: 0.1,
          vibrato: 0, delay: 0.1, rev: 0.12, pan: -0.1,
        });
      } else if (ev.kind === 'bell' && s % 2 === 0) {
        this._bell(t, ev.note + 12, {
          gain: Math.min(0.024, ev.gain * 0.26), dur: Math.min(1.6, (ev.dur || 1.2) * 0.9), ratio: 3.0, index: 0.6,
          attack: 0.006, rev: 0.12, del: 0.1, pan: s % 4 === 0 ? 0.22 : -0.22,
        });
      } else if (ev.kind === 'pluck' && s % 2 === 0) {
        this._pluck(t, ev.note + 12, {
          gain: Math.min(0.024, ev.gain * 0.38), dur: Math.max(0.18, ev.dur || stepDur * 1.2), voice: 'soft',
          cutoff: 2800, rev: 0.1, del: 0.1, pan: s % 4 === 0 ? 0.26 : -0.26,
        });
      } else if (ev.kind === 'bass' && s % 2 === 0) {
        this._bass(t + stepDur * 0.5, ev.note + 12, {
          gain: Math.min(0.055, ev.gain * 0.34), dur: stepDur * 0.8, voice: 'octave',
          cutoff: 320, peak: 1050, q: 1.4, rev: 0, pan: 0,
        });
      } else if (ev.kind === 'kick' && ev.gain >= 0.3) {
        this._duckAt(t, 0.1, 0.14);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Instrument routing + timing helpers
  // -------------------------------------------------------------------------
  _noiseSource(offset = 0) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    return src;
  }

  _route(node, bus = null, rev = 0, del = 0) {
    const ctx = this.ctx;
    const dest = bus || this.musicMix;
    node.connect(dest);
    if (rev >= 0.01) {
      const g = ctx.createGain();
      g.gain.value = rev;
      node.connect(g);
      g.connect(this.reverbSend);
    }
    if (del >= 0.01) {
      const g = ctx.createGain();
      g.gain.value = del;
      node.connect(g);
      g.connect(this.delaySend);
    }
  }

  _noise(t, dur) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuffer;
    s.loop = true;
    s.start(t, hash01(Math.round(t * 1000), 7) * 1.9);
    s.stop(t + dur + 0.02);
    return s;
  }

  _panner(pan, node, fallbackDest) {
    if (pan && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      node.connect(p);
      if (fallbackDest) p.connect(fallbackDest);
      return p;
    }
    return node;
  }

  // -------------------------------------------------------------------------
  // Drums (ported from the approved prototype studio)
  // -------------------------------------------------------------------------
  _kick(t, { gain = 0.5, f0 = 140, f1 = 46, decay = 0.26, click = 0.12, tone = 1, drive = 0 } = {}) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + decay * 0.42);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    g.gain.setValueAtTime(gain, t + decay * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(g);
    let last = g;
    if (drive > 0) {
      const ws = ctx.createWaveShaper();
      ws.curve = this._driveCurve(drive);
      g.connect(ws);
      last = ws;
    }
    this._route(last);
    if (click > 0) {
      const s = this._noise(t, 0.03);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2200;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(click * gain * 2.2, t);
      cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.012);
      s.connect(hp);
      hp.connect(cg);
      this._route(cg);
    }
    if (tone > 0) {
      const o2 = ctx.createOscillator();
      o2.type = 'triangle';
      o2.frequency.setValueAtTime(f0 * 1.5, t);
      o2.frequency.exponentialRampToValueAtTime(f1 * 2, t + 0.06);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(gain * 0.25 * tone, t);
      g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      o2.connect(g2);
      this._route(g2);
      o2.start(t);
      o2.stop(t + 0.09);
    }
    o.start(t);
    o.stop(t + decay + 0.04);
  }

  _driveCurve(drive) {
    const key = Math.round(drive * 100);
    if (key === this._lastDrive) return this._lastDriveCurve;
    let curve = this._driveCurves.get(key);
    if (!curve) {
      curve = new Float32Array(1024);
      const k = 1 + drive;
      for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(((i / (curve.length - 1)) * 2 - 1) * k);
      this._driveCurves.set(key, curve);
    }
    this._lastDrive = key;
    this._lastDriveCurve = curve;
    return curve;
  }

  _snare(t, { gain = 0.26, tone = 190, snap = 1, decay = 0.17, rev = 0.12, lp = 7500, gated = 0 } = {}) {
    const ctx = this.ctx;
    const s = this._noise(t, decay + 0.04);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1900;
    bp.Q.value = 0.65;
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = lp;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(gain * 0.18, t + decay * 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay + gated);
    s.connect(bp);
    bp.connect(lpf);
    lpf.connect(g);
    this._route(g, null, rev * 0.25);
    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(tone, t);
    body.frequency.exponentialRampToValueAtTime(tone * 0.66, t + 0.06);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.0001, t);
    bg.gain.exponentialRampToValueAtTime(gain * 0.9 * snap, t + 0.004);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    body.connect(bg);
    this._route(bg, null, 0);
    body.start(t);
    body.stop(t + 0.12);
  }

  _clap(t, { gain = 0.24, rev = 0.18, q = 1.2, spread = 0.014 } = {}) {
    const ctx = this.ctx;
    for (let i = 0; i < 2; i++) {
      const tt = t + i * spread;
      const s = this._noise(tt, 0.09);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1220 + i * 190;
      bp.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, tt);
      g.gain.exponentialRampToValueAtTime(gain * (i === 1 ? 1 : 0.72), tt + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, tt + (i === 1 ? 0.14 : 0.025));
      s.connect(bp);
      bp.connect(g);
      this._route(g, null, rev * 0.28);
    }
  }

  _hat(t, { gain = 0.05, open = 0, decay = 0.04, hp = 7200, lp = 12000, pan = 0.15 } = {}) {
    const ctx = this.ctx;
    const dur = open ? 0.2 : decay;
    const s = this._noise(t, dur + 0.02);
    const hpf = ctx.createBiquadFilter();
    hpf.type = 'highpass';
    hpf.frequency.value = hp;
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = lp;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(hpf);
    hpf.connect(lpf);
    lpf.connect(g);
    const out = this._panner(pan, g);
    this._route(out);
  }

  _shaker(t, { gain = 0.03, decay = 0.045, hp = 5200, lp = 10500, pan = -0.2 } = {}) {
    const ctx = this.ctx;
    const s = this._noise(t, decay + 0.02);
    const hpf = ctx.createBiquadFilter();
    hpf.type = 'highpass';
    hpf.frequency.value = hp;
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = lp;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    s.connect(hpf);
    hpf.connect(lpf);
    lpf.connect(g);
    const out = this._panner(pan, g);
    this._route(out);
  }

  _rim(t, { gain = 0.1, freq = 840, rev = 0.2, pan = -0.1 } = {}) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq, t);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1350;
    bp.Q.value = 2.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
    o.connect(bp);
    bp.connect(g);
    const out = this._panner(pan, g);
    this._route(out, null, rev * 0.28);
    o.start(t);
    o.stop(t + 0.05);
  }

  _tom(t, { gain = 0.22, f0 = 150, f1 = 88, decay = 0.24, rev = 0.2, pan = -0.25 } = {}) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + decay * 0.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(g);
    const out = this._panner(pan, g);
    this._route(out, null, rev * 0.28);
    o.start(t);
    o.stop(t + decay + 0.03);
  }

  _metalHit(t, { gain = 0.06, base = 520, dur = 0.9, rev = 0.6, pan = 0.2 } = {}) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [mult, lv] of [[1, 0.6], [2.71, 0.35], [4.13, 0.2], [5.9, 0.12]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = base * mult;
      const og = ctx.createGain();
      og.gain.value = lv;
      o.connect(og);
      og.connect(g);
      o.start(t);
      o.stop(t + dur + 0.02);
    }
    const out = this._panner(pan, g);
    this._route(out, null, Math.min(0.25, rev * 0.3));
  }

  // -------------------------------------------------------------------------
  // Tonal instruments (ported from the approved prototype studio)
  // -------------------------------------------------------------------------
  _epiano(t, note, { gain = 0.12, dur = 1.2, bright = 0.55, detune = 0, rev = 0.35, del = 0.15, pan = 0 } = {}) {
    const ctx = this.ctx;
    const f = midiToFreq(note);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(gain * 0.42, t + Math.min(dur * 0.5, 0.45));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const car = ctx.createOscillator();
    car.type = 'sine';
    car.frequency.value = f;
    car.detune.value = detune;
    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.value = f;
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(f * (0.7 + bright * 1.8), t);
    mg.gain.exponentialRampToValueAtTime(Math.max(0.5, f * 0.1), t + Math.min(dur * 0.6, 0.6));
    mod.connect(mg);
    mg.connect(car.frequency);
    const tine = ctx.createOscillator();
    tine.type = 'sine';
    tine.frequency.value = f * 4.02;
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(gain * bright * 0.16, t);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    tine.connect(tg);
    tg.connect(g);
    car.connect(g);
    const out = this._panner(pan, g);
    this._route(out, null, rev, del);
    car.start(t);
    mod.start(t);
    tine.start(t);
    car.stop(t + dur + 0.04);
    mod.stop(t + dur + 0.04);
    tine.stop(t + 0.12);
  }

  _bell(t, note, { gain = 0.08, dur = 1.2, ratio = 2.0, index = 1.4, rev = 0.5, del = 0.3, pan = 0, attack = 0.006 } = {}) {
    const ctx = this.ctx;
    const f = midiToFreq(note);
    const car = ctx.createOscillator();
    car.type = 'sine';
    car.frequency.value = f;
    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.value = f * ratio;
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(f * index, t);
    mg.gain.exponentialRampToValueAtTime(Math.max(0.5, f * index * 0.05), t + dur * 0.7);
    mod.connect(mg);
    mg.connect(car.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(gain * 0.3, t + dur * 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    car.connect(g);
    const out = this._panner(pan, g);
    this._route(out, null, rev, del);
    car.start(t);
    mod.start(t);
    car.stop(t + dur + 0.03);
    mod.stop(t + dur + 0.03);
  }

  _bass(t, note, { gain = 0.2, dur = 0.3, voice = 'finger', cutoff = 480, peak = 1100, q = 1.4, slideFrom = null, glide = 0.06, rev = 0.04, pan = 0 } = {}) {
    const ctx = this.ctx;
    const f = midiToFreq(note);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.setValueAtTime(gain, t + Math.max(0.018, dur * 0.55));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.04);
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.Q.value = q;
    fl.frequency.setValueAtTime(Math.max(70, cutoff), t);
    fl.frequency.exponentialRampToValueAtTime(Math.max(120, peak), t + 0.03);
    fl.frequency.exponentialRampToValueAtTime(Math.max(70, cutoff), t + Math.max(0.08, dur));
    const defs = voice === 'finger'
      ? [['triangle', 1, 1], ['sawtooth', -5, 0.22], ['sine', -12, 0.5]]
      : voice === 'octave' || voice === 'funk'
        ? [['sawtooth', -5, 0.5], ['square', 5, 0.28], ['sine', -12, 0.5]]
        : voice === 'pulse'
          ? [['sawtooth', -8, 0.42], ['sawtooth', 8, 0.42], ['sine', -12, 0.42]]
          : voice === 'acid'
            ? [['sawtooth', 0, 0.62], ['sine', -12, 0.5]]
            : [['sine', 0, 0.8], ['triangle', 0, 0.35]];
    for (const [type, semi, lvl] of defs) {
      const o = ctx.createOscillator();
      o.type = type;
      const fr = f * Math.pow(2, semi / 12);
      if (slideFrom != null && slideFrom !== note) {
        o.frequency.setValueAtTime(midiToFreq(slideFrom) * Math.pow(2, semi / 12), t);
        o.frequency.exponentialRampToValueAtTime(fr, t + glide);
      } else {
        o.frequency.setValueAtTime(fr, t);
      }
      const og = ctx.createGain();
      og.gain.value = lvl;
      o.connect(og);
      og.connect(fl);
      o.start(t);
      o.stop(t + dur + 0.08);
    }
    fl.connect(g);
    const out = this._panner(pan, g);
    this._route(out, null, 0, 0);
  }

  _pad(t, notes, dur, { gain = 0.05, voice = 'warm', cutoff = 850, attack = 0.4, release = 0.6, rev = 0.45, pan = 0 } = {}) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.setValueAtTime(gain, t + Math.max(attack + 0.02, dur - release * 0.3));
    g.gain.linearRampToValueAtTime(0.0001, t + dur + release);
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.Q.value = 0.6;
    fl.frequency.setValueAtTime(cutoff * 0.7, t);
    fl.frequency.linearRampToValueAtTime(cutoff, t + dur * 0.45);
    fl.frequency.linearRampToValueAtTime(cutoff * 0.72, t + dur + release);
    fl.connect(g);
    const spread = voice === 'strings' ? 5 : voice === 'dark' ? 6 : 4;
    const per = voice === 'dark' ? 0.24 : voice === 'strings' ? 0.26 : 0.22;
    const voiced = notes.slice(0, 5);
    voiced.forEach((n, i) => {
      for (const [det, type, lvl] of [[-spread, 'sawtooth', per * 0.9], [spread, 'triangle', per * 1.15]]) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = midiToFreq(n);
        o.detune.value = det + (i % 2 ? 1.5 : -1.5);
        const og = ctx.createGain();
        og.gain.value = lvl;
        o.connect(og);
        og.connect(fl);
        o.start(t);
        o.stop(t + dur + release + 0.08);
      }
    });
    const out = this._panner(pan, g);
    this._route(out, null, rev * 0.3, 0);
  }

  _pluck(t, note, { gain = 0.1, dur = 0.25, voice = 'marimba', cutoff = 2200, q = 1, rev = 0.35, del = 0.25, pan = 0 } = {}) {
    const ctx = this.ctx;
    const f = midiToFreq(note);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.Q.value = q;
    if (voice === 'marimba') {
      fl.frequency.value = cutoff;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const o2 = ctx.createOscillator();
      o2.type = 'sine';
      o2.frequency.value = f * 3.93;
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(gain * 0.22, t);
      g2.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.35);
      o.connect(fl);
      fl.connect(g);
      o2.connect(g2);
      g2.connect(g);
      o.start(t);
      o2.start(t);
      o.stop(t + dur + 0.03);
      o2.stop(t + dur + 0.03);
    } else {
      fl.frequency.setValueAtTime(cutoff, t);
      fl.frequency.exponentialRampToValueAtTime(Math.max(200, cutoff * 0.22), t + dur);
      const o = ctx.createOscillator();
      o.type = voice === 'soft' ? 'triangle' : 'sawtooth';
      o.frequency.value = f;
      const o2 = ctx.createOscillator();
      o2.type = 'triangle';
      o2.frequency.value = f;
      o2.detune.value = 4;
      const og2 = ctx.createGain();
      og2.gain.value = 0.6;
      o.connect(fl);
      o2.connect(og2);
      og2.connect(fl);
      fl.connect(g);
      o.start(t);
      o2.start(t);
      o.stop(t + dur + 0.03);
      o2.stop(t + dur + 0.03);
    }
    const out = this._panner(pan, g);
    this._route(out, null, rev, del);
  }

  _lead(t, note, dur, { gain = 0.1, voice = 'soft', vibrato = 0, vibDelay = 0.18, cutoff = 1500, attack = 0.03, release = 0.12, delay = 0.3, rev = 0.4, pan = 0, glideFrom = null } = {}) {
    const ctx = this.ctx;
    const f = midiToFreq(note);
    const g = ctx.createGain();
    const hold = Math.max(attack, dur - release);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    if (dur > attack + release + 0.05) {
      g.gain.setValueAtTime(gain * 0.9, t + attack + 0.02);
      g.gain.setValueAtTime(gain * 0.86, t + hold);
      g.gain.linearRampToValueAtTime(0.0001, t + hold + release);
    } else {
      g.gain.linearRampToValueAtTime(0.0001, t + dur + release * 0.5);
    }
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.Q.value = 0.8;
    fl.frequency.setValueAtTime(cutoff * 0.75, t);
    fl.frequency.linearRampToValueAtTime(cutoff, t + attack + 0.05);
    fl.frequency.linearRampToValueAtTime(cutoff * 0.8, t + hold + release);
    fl.connect(g);
    const defs = voice === 'noir' ? [['triangle', 0, 0.8], ['sawtooth', 4, 0.16]]
      : voice === 'horn' ? [['triangle', 0, 0.78], ['sawtooth', 3, 0.2], ['sine', 0, 0.25]]
        : voice === 'soft' ? [['triangle', 0, 0.9], ['sine', 0, 0.4]]
          : voice === 'saw' ? [['sawtooth', -5, 0.45], ['sawtooth', 6, 0.45], ['sine', -12, 0.28]]
            : voice === 'brass' ? [['sawtooth', -4, 0.5], ['sawtooth', 5, 0.5], ['square', 0, 0.12]]
              : voice === 'square' ? [['square', 0, 0.32], ['triangle', 0, 0.6]]
                : voice === 'flute' ? [['sine', 0, 0.85], ['triangle', 0, 0.18]]
                  : voice === 'chip' ? [['triangle', 0, 0.8], ['square', 0, 0.18]]
                    : [['triangle', 0, 1]];
    const oscs = [];
    for (const [type, det, lvl] of defs) {
      const o = ctx.createOscillator();
      o.type = type;
      if (glideFrom != null) {
        o.frequency.setValueAtTime(midiToFreq(glideFrom), t);
        o.frequency.exponentialRampToValueAtTime(f, t + 0.07);
      } else {
        o.frequency.value = f;
      }
      if (det) o.detune.value = det;
      const og = ctx.createGain();
      og.gain.value = lvl;
      o.connect(og);
      og.connect(fl);
      o.start(t);
      o.stop(t + hold + release + 0.08);
      oscs.push(o);
    }
    if (vibrato > 0 && dur > 0.35) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 5.1;
      const lg = ctx.createGain();
      lg.gain.setValueAtTime(0, t);
      lg.gain.setValueAtTime(0, t + vibDelay);
      lg.gain.linearRampToValueAtTime(vibrato, t + vibDelay + 0.25);
      lfo.connect(lg);
      for (const o of oscs) lg.connect(o.detune);
      lfo.start(t);
      lfo.stop(t + hold + release + 0.08);
    }
    if (voice === 'flute' || voice === 'noir') {
      // breath/noise chiff
      const s = this._noise(t, 0.09);
      const hpf = ctx.createBiquadFilter();
      hpf.type = 'bandpass';
      hpf.frequency.value = voice === 'flute' ? 2400 : 1500;
      hpf.Q.value = 0.8;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(gain * (voice === 'flute' ? 0.22 : 0.1), t);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      s.connect(hpf);
      hpf.connect(ng);
      ng.connect(this.musicMix);
    }
    const out = this._panner(pan, g);
    this._route(out, null, rev, delay);
  }

  _stab(t, notes, { gain = 0.08, dur = 0.16, cutoff = 1900, q = 1.1, attack = 0.012, rev = 0.3, del = 0.2, pan = 0, voice = 'brass' } = {}) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.setValueAtTime(gain * 0.8, t + dur * 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.06);
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.Q.value = q;
    fl.frequency.setValueAtTime(cutoff * 0.7, t);
    fl.frequency.linearRampToValueAtTime(cutoff * 1.15, t + Math.min(0.09, dur * 0.5));
    fl.frequency.exponentialRampToValueAtTime(cutoff * 0.55, t + dur + 0.06);
    for (const n of notes) {
      for (const [det, type, lvl] of voice === 'strings'
        ? [[-6, 'sawtooth', 0.34], [6, 'sawtooth', 0.34]]
        : [[-4, 'sawtooth', 0.4], [5, 'sawtooth', 0.4], [0, 'square', 0.1]]) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = midiToFreq(n);
        o.detune.value = det;
        const og = ctx.createGain();
        og.gain.value = lvl;
        o.connect(og);
        og.connect(fl);
        o.start(t);
        o.stop(t + dur + 0.12);
      }
    }
    fl.connect(g);
    const out = this._panner(pan, g);
    this._route(out, null, rev, del);
  }

  _drone(t, note, dur, { gain = 0.07, cutoff = 220, rev = 0.35, detune = 7 } = {}) {
    const ctx = this.ctx;
    const f = midiToFreq(note);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + dur * 0.3);
    g.gain.linearRampToValueAtTime(gain * 0.8, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.value = cutoff;
    fl.Q.value = 1.1;
    for (const [mult, type, lvl] of [[1, 'sawtooth', 0.42], [1, 'sawtooth', 0.42], [1.5, 'sine', 0.28], [0.5, 'sine', 0.4]]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * mult;
      o.detune.value = mult === 1 ? detune : 0;
      const og = ctx.createGain();
      og.gain.value = lvl;
      o.connect(og);
      og.connect(fl);
      o.start(t);
      o.stop(t + dur + 0.1);
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lg = ctx.createGain();
    lg.gain.value = cutoff * 0.35;
    lfo.connect(lg);
    lg.connect(fl.frequency);
    lfo.start(t);
    lfo.stop(t + dur + 0.1);
    fl.connect(g);
    this._route(g, null, rev);
  }

  _swell(t, dur, { gain = 0.08, f0 = 300, f1 = 3500, q = 1.1, rev = 0.5, pan = 0 } = {}) {
    const ctx = this.ctx;
    const s = this._noise(t, dur);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = q;
    bp.frequency.setValueAtTime(f0, t);
    bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + dur * 0.75);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    s.connect(bp);
    bp.connect(g);
    const out = this._panner(pan, g);
    this._route(out, null, Math.min(0.25, rev * 0.3));
  }

  _crackle(t, dur, { gain = 0.018, lp = 5000, hp = 300 } = {}) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource();
    s.buffer = this.crackleBuffer;
    s.loop = true;
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = Math.min(lp, 2800);
    const hpf = ctx.createBiquadFilter();
    hpf.type = 'highpass';
    hpf.frequency.value = hp;
    const g = ctx.createGain();
    const level = gain * 0.14;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + dur * 0.1);
    g.gain.setValueAtTime(level, t + dur * 0.9);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    s.connect(hpf);
    hpf.connect(lpf);
    lpf.connect(g);
    g.connect(this.musicMix);
    s.start(t, hash01(Math.round(t), 3) * 2);
    s.stop(t + dur + 0.06);
  }

  _air(t, dur, { gain = 0.02, hp = 900, lp = 5200 } = {}) {
    const ctx = this.ctx;
    const s = this._noise(t, dur);
    const hpf = ctx.createBiquadFilter();
    hpf.type = 'highpass';
    hpf.frequency.value = hp;
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = lp;
    const g = ctx.createGain();
    const level = gain * 0.12;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + dur * 0.25);
    g.gain.setValueAtTime(level, t + dur * 0.75);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    s.connect(hpf);
    hpf.connect(lpf);
    lpf.connect(g);
    g.connect(this.musicMix);
    s.stop(t + dur + 0.06);
  }


  // SFX helpers (soft attack, filtered, capped gains)
  // -------------------------------------------------------------------------
  _throttled(name, minGap) {
    const now = this.ctx ? this.ctx.currentTime : 0;
    const last = this._lastSfx.get(name) ?? -1;
    if (now - last < minGap) return true;
    this._lastSfx.set(name, now);
    return false;
  }

  _sfxTone({
    type = 'sine',
    freq = 440,
    freqEnd = null,
    at = 0,
    dur = 0.12,
    gain = 0.08,
    attack = 0.012,
    filter = 0,
    q = 0.8,
    band = 0,
    bandQ = 1.2,
    detune = 0,
  }) {
    const ctx = this.ctx;
    const start = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), start);
    if (freqEnd !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + dur);
    osc.detune.value = detune;
    let node = osc;
    if (band > 0) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(band, start);
      bp.Q.value = bandQ;
      node.connect(bp);
      node = bp;
    }
    if (filter > 0) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(filter, start);
      lp.Q.value = q;
      node.connect(lp);
      node = lp;
    }
    const g = ctx.createGain();
    const peak = Math.min(AUDIO_LIMITS.maxSfxGain, Math.max(0.0002, gain));
    const att = Math.min(attack, dur * 0.5);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(peak, start + att);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    node.connect(g);
    g.connect(this.sfxBus);
    osc.start(start);
    osc.stop(start + dur + 0.03);
  }

  _sfxNoise({ at = 0, dur = 0.15, gain = 0.06, f0 = 1800, f1 = 600, q = 0.9, type = 'bandpass', attack = 0.01, filter = 0 }) {
    const ctx = this.ctx;
    const start = ctx.currentTime + at;
    const src = this._noiseSource();
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(Math.max(40, f0), start);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), start + dur);
    let node = f;
    if (filter > 0) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = filter;
      f.connect(lp);
      node = lp;
    }
    const g = ctx.createGain();
    const peak = Math.min(AUDIO_LIMITS.maxSfxGain, Math.max(0.0002, gain));
    const att = Math.min(attack, dur * 0.5);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(peak, start + att);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(f);
    node.connect(g);
    g.connect(this.sfxBus);
    src.start(start, 0.15);
    src.stop(start + dur + 0.03);
  }

  _sfxBell(freq, at, dur, gain, ratio = 2.0, index = 1.2) {
    const ctx = this.ctx;
    const start = ctx.currentTime + at;
    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.value = freq;
    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.value = freq * ratio;
    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(freq * index, start);
    modGain.gain.exponentialRampToValueAtTime(Math.max(1, freq * index * 0.03), start + dur * 0.75);
    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    const g = ctx.createGain();
    const peak = Math.min(AUDIO_LIMITS.maxSfxGain, Math.max(0.0002, gain));
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(peak, start + 0.009);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    carrier.connect(g);
    g.connect(this.sfxBus);
    carrier.start(start);
    mod.start(start);
    carrier.stop(start + dur + 0.04);
    mod.stop(start + dur + 0.04);
  }

  _bellRun(notes, at, step, dur, gain, ratio = 2.0, index = 1.1) {
    notes.forEach((f, i) => this._sfxBell(f, at + i * step, dur, gain, ratio, index));
  }

  // -------------------------------------------------------------------------
  // Game SFX
  // -------------------------------------------------------------------------
  sfxChomp(power = false) {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this._throttled('chomp', 0.055)) return;
    this._chompFlip = !this._chompFlip;
    // Alternating formant "wa-ka": a filtered saw sweep through a moving band-pass.
    const base = this._chompFlip ? 196 : 147;
    this._sfxTone({ type: 'sawtooth', freq: base, freqEnd: base * 0.68, dur: 0.075, gain: 0.13, attack: 0.01, filter: 1500, band: this._chompFlip ? 640 : 480, bandQ: 2.4 });
    this._sfxTone({ type: 'sine', freq: 92, freqEnd: 62, dur: 0.07, gain: 0.11, attack: 0.008 });
    if (power) {
      this._sfxBell(784, 0.015, 0.16, 0.035, 3.0, 0.8);
      this._sfxTone({ type: 'triangle', freq: 330, freqEnd: 495, dur: 0.09, gain: 0.035, at: 0.015, attack: 0.012 });
    }
  }

  sfxCrit() {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this._throttled('crit', 0.05)) return;
    this._sfxBell(1046.5, 0, 0.2, 0.055, 3.0, 1.0);
    this._sfxBell(1568, 0.045, 0.24, 0.042, 2.0, 0.8);
    this._sfxNoise({ dur: 0.12, gain: 0.02, f0: 5200, f1: 7600, q: 0.7, type: 'bandpass' });
  }

  sfxPower() {
    const ctx = this.ensure();
    if (!ctx) return;
    [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this._sfxBell(f, i * 0.05, 0.3, 0.05, 2.0, 0.9);
      this._sfxTone({ type: 'triangle', freq: f / 2, dur: 0.18, gain: 0.04, at: i * 0.05, attack: 0.015, filter: 1600 });
    });
    this._sfxNoise({ dur: 0.34, gain: 0.045, f0: 420, f1: 3200, q: 0.6, filter: 4200 });
    this._sfxTone({ type: 'sine', freq: 110, freqEnd: 70, dur: 0.28, gain: 0.12, at: 0.02, attack: 0.02 });
  }

  sfxFrenzyStart() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxTone({ type: 'sawtooth', freq: 72, freqEnd: 440, dur: 0.44, gain: 0.085, attack: 0.05, filter: 1300, q: 1.6 });
    this._sfxTone({ type: 'sawtooth', freq: 144, freqEnd: 880, dur: 0.44, gain: 0.035, attack: 0.05, filter: 1500, detune: 9 });
    this._sfxNoise({ dur: 0.5, gain: 0.06, f0: 320, f1: 4200, q: 0.6, attack: 0.08, filter: 5000 });
    this._sfxTone({ type: 'sine', freq: 120, freqEnd: 42, dur: 0.56, gain: 0.2, at: 0.4, attack: 0.012 });
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this._sfxBell(f, 0.42 + i * 0.055, 0.34, 0.055, 2.0, 1.0);
    });
  }

  sfxFrenzyEnd() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxBell(880, 0, 0.3, 0.05, 2.0, 0.8);
    this._sfxBell(440, 0.07, 0.34, 0.045, 2.0, 0.8);
    this._sfxTone({ type: 'triangle', freq: 440, freqEnd: 196, dur: 0.34, gain: 0.045, attack: 0.02, filter: 1200 });
    this._sfxNoise({ dur: 0.28, gain: 0.03, f0: 2600, f1: 380, q: 0.6 });
  }

  sfxGhost(comboMultiplier = 1) {
    const ctx = this.ensure();
    if (!ctx) return;
    const tier = Math.max(0, Math.log2(Math.max(1, comboMultiplier)));
    const base = 293.66 * Math.pow(1.16, tier);
    this._sfxTone({ type: 'sine', freq: 150, freqEnd: 70, dur: 0.12, gain: 0.15, attack: 0.01 });
    this._sfxBell(base, 0.01, 0.24, 0.065, 2.0, 1.3);
    this._sfxBell(base * 1.5, 0.07, 0.26, 0.05, 2.0, 1.0);
    this._sfxNoise({ dur: 0.1, gain: 0.022, f0: 1400, f1: 420, q: 0.8, at: 0.01 });
  }

  sfxFruit() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._bellRun([523.25, 659.25, 783.99, 1046.5, 1318.5], 0, 0.05, 0.34, 0.055, 2.0, 1.1);
    this._sfxNoise({ dur: 0.36, gain: 0.022, f0: 5600, f1: 8200, q: 0.6, attack: 0.04 });
  }

  sfxDeath() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxTone({ type: 'sawtooth', freq: 392, freqEnd: 55, dur: 0.9, gain: 0.1, attack: 0.03, filter: 760, q: 1.4 });
    this._sfxTone({ type: 'triangle', freq: 196, freqEnd: 40, dur: 0.85, gain: 0.085, at: 0.03, attack: 0.03, filter: 600 });
    this._sfxNoise({ dur: 0.75, gain: 0.055, f0: 1400, f1: 140, q: 0.7, attack: 0.03 });
    this._sfxBell(659.25, 0.14, 0.5, 0.035, 2.0, 0.9);
  }

  sfxShield() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxBell(659.25, 0, 0.4, 0.06, 3.0, 1.4);
    this._sfxBell(987.77, 0.02, 0.32, 0.04, 2.0, 0.9);
    this._sfxTone({ type: 'triangle', freq: 660, freqEnd: 330, dur: 0.32, gain: 0.045, attack: 0.02, filter: 1400 });
    this._sfxNoise({ dur: 0.24, gain: 0.035, f0: 4200, f1: 900, q: 0.6, attack: 0.015 });
  }

  sfxLevelClear() {
    const ctx = this.ensure();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568];
    this._bellRun(notes, 0, 0.085, 0.42, 0.058, 2.0, 1.0);
    [261.63, 329.63, 392, 523.25].forEach((f, i) => {
      this._sfxTone({ type: 'sawtooth', freq: f, dur: 1.15, gain: 0.024, at: 0.3 + i * 0.01, attack: 0.12, filter: 900 });
    });
    this._sfxNoise({ dur: 0.9, gain: 0.022, f0: 5600, f1: 7600, q: 0.6, attack: 0.15 });
  }

  sfxExtraLife() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._bellRun([783.99, 1046.5, 1318.5, 1568, 2093], 0, 0.07, 0.3, 0.05, 1.5, 0.7);
  }

  sfxUpgrade() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxBell(659.25, 0, 0.34, 0.06, 2.0, 1.0);
    this._sfxBell(987.77, 0.07, 0.4, 0.055, 2.0, 1.0);
    this._sfxBell(1318.5, 0.14, 0.5, 0.045, 2.0, 0.9);
    this._sfxTone({ type: 'triangle', freq: 329.63, dur: 0.6, gain: 0.035, at: 0.05, attack: 0.08, filter: 1100 });
    this._sfxNoise({ dur: 0.4, gain: 0.02, f0: 5200, f1: 8400, q: 0.6, attack: 0.05 });
  }

  sfxReady() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxTone({ type: 'triangle', freq: 392, dur: 0.16, gain: 0.06, attack: 0.015, filter: 1600 });
    this._sfxTone({ type: 'triangle', freq: 523.25, dur: 0.22, gain: 0.06, at: 0.13, attack: 0.015, filter: 1600 });
  }

  sfxGo() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxTone({ type: 'triangle', freq: 659.25, freqEnd: 987.77, dur: 0.22, gain: 0.06, attack: 0.012, filter: 2000 });
    this._sfxBell(1318.5, 0.02, 0.3, 0.045, 2.0, 0.8);
  }

  sfxUI() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxTone({ type: 'triangle', freq: 620, freqEnd: 820, dur: 0.07, gain: 0.045, attack: 0.008, filter: 1900 });
  }

  sfxGhostExit() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxTone({ type: 'sine', freq: 160, freqEnd: 250, dur: 0.13, gain: 0.035, attack: 0.02 });
    this._sfxNoise({ dur: 0.16, gain: 0.02, f0: 500, f1: 1500, q: 1.1, attack: 0.02 });
  }

  sfxModeShift() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxTone({ type: 'triangle', freq: 440, freqEnd: 330, dur: 0.18, gain: 0.04, attack: 0.02, filter: 1300 });
  }

  sfxGameOver() {
    const ctx = this.ensure();
    if (!ctx) return;
    [392, 349.23, 329.63, 261.63].forEach((f, i) => {
      this._sfxTone({ type: 'sawtooth', freq: f, dur: 0.5, gain: 0.06, at: i * 0.24, attack: 0.04, filter: 720, q: 1.1 });
      this._sfxTone({ type: 'sine', freq: f / 2, dur: 0.55, gain: 0.06, at: i * 0.24, attack: 0.04 });
    });
    this._sfxBell(261.63, 0.98, 1.1, 0.045, 2.0, 0.8);
  }

  sfxArmor() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxTone({ type: 'triangle', freq: 220, freqEnd: 110, dur: 0.16, gain: 0.08, attack: 0.008, band: 520, bandQ: 3 });
    this._sfxNoise({ dur: 0.2, gain: 0.055, f0: 2800, f1: 700, q: 1.2, type: 'bandpass', attack: 0.006 });
    this._sfxTone({ type: 'sine', freq: 140, freqEnd: 70, dur: 0.2, gain: 0.1, attack: 0.008 });
  }

  sfxDash() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxNoise({ dur: 0.24, gain: 0.055, f0: 480, f1: 2400, q: 1.0, attack: 0.03, filter: 4000 });
    this._sfxTone({ type: 'sawtooth', freq: 140, freqEnd: 380, dur: 0.2, gain: 0.045, attack: 0.03, filter: 820, q: 1.2 });
  }

  sfxTeleport() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxTone({ type: 'sine', freq: 440, freqEnd: 880, dur: 0.16, gain: 0.045, attack: 0.02 });
    this._sfxBell(880, 0.02, 0.2, 0.04, 3.0, 1.2);
    this._sfxNoise({ dur: 0.22, gain: 0.03, f0: 1200, f1: 3200, q: 1.3, attack: 0.03 });
  }

  sfxBlast() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxTone({ type: 'sine', freq: 140, freqEnd: 42, dur: 0.42, gain: 0.2, attack: 0.01 });
    this._sfxNoise({ dur: 0.36, gain: 0.085, f0: 520, f1: 3200, q: 0.7, attack: 0.012, filter: 4200 });
    this._sfxTone({ type: 'sawtooth', freq: 92, freqEnd: 48, dur: 0.32, gain: 0.06, attack: 0.012, filter: 560 });
  }

  sfxFever() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._bellRun([523.25, 659.25, 783.99, 1046.5], 0, 0.06, 0.32, 0.055, 2.0, 1.1);
    this._sfxBell(1568, 0.24, 0.42, 0.04, 2.0, 0.9);
    this._sfxNoise({ dur: 0.38, gain: 0.024, f0: 5200, f1: 8600, q: 0.6, attack: 0.05 });
  }

  sfxTimeBubble() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxTone({ type: 'sine', freq: 784, freqEnd: 330, dur: 0.55, gain: 0.06, attack: 0.04 });
    this._sfxTone({ type: 'triangle', freq: 587, freqEnd: 247, dur: 0.62, gain: 0.04, at: 0.04, attack: 0.05 });
    this._sfxNoise({ dur: 0.45, gain: 0.028, f0: 4200, f1: 520, q: 0.5, attack: 0.05 });
  }

  sfxBossDefeated() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxTone({ type: 'sawtooth', freq: 82, freqEnd: 440, dur: 0.34, gain: 0.09, attack: 0.03, filter: 900, q: 1.4 });
    this._sfxTone({ type: 'sine', freq: 150, freqEnd: 38, dur: 0.66, gain: 0.21, at: 0.3, attack: 0.012 });
    this._sfxNoise({ dur: 0.62, gain: 0.075, f0: 320, f1: 4400, q: 0.6, at: 0.3, attack: 0.02, filter: 5200 });
    this._bellRun([523.25, 659.25, 783.99, 1046.5, 1318.5, 1568], 0.44, 0.06, 0.42, 0.055, 2.0, 1.0);
  }

  sfxMazeGrow() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxTone({ type: 'sawtooth', freq: 82, freqEnd: 330, dur: 0.55, gain: 0.07, attack: 0.05, filter: 760, q: 1.5 });
    this._sfxTone({ type: 'triangle', freq: 164, freqEnd: 659, dur: 0.55, gain: 0.045, at: 0.05, attack: 0.05, filter: 1500 });
    this._sfxNoise({ dur: 0.5, gain: 0.035, f0: 380, f1: 3400, q: 0.7, attack: 0.06 });
  }

  sfxCycle() {
    const ctx = this.ensure();
    if (!ctx) return;
    [392, 523.25, 659.25, 783.99].forEach((f, i) => {
      this._sfxTone({ type: 'sawtooth', freq: f, dur: 0.16, gain: 0.04, at: i * 0.07, attack: 0.015, filter: 1500 });
      this._sfxBell(f * 2, i * 0.07 + 0.02, 0.3, 0.045, 2.0, 0.9);
    });
  }

  // --- v1.1 SFX: shop, contracts, abilities, pacts, evolutions ---------------
  sfxToken() {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this._throttled('token', 0.05)) return;
    this._sfxBell(1568, 0, 0.14, 0.04, 2.0, 0.7);
    this._sfxBell(2093, 0.04, 0.2, 0.035, 2.0, 0.6);
  }

  sfxBuy() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxTone({ type: 'triangle', freq: 523.25, dur: 0.12, gain: 0.05, attack: 0.01, filter: 1800 });
    this._sfxTone({ type: 'triangle', freq: 783.99, dur: 0.18, gain: 0.05, at: 0.08, attack: 0.01, filter: 1800 });
    this._sfxBell(1318.5, 0.12, 0.34, 0.045, 2.0, 0.9);
    this._sfxNoise({ dur: 0.2, gain: 0.02, f0: 5200, f1: 8200, q: 0.6, attack: 0.02 });
  }

  sfxCurse() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxTone({ type: 'sawtooth', freq: 196, freqEnd: 92, dur: 0.6, gain: 0.07, attack: 0.05, filter: 620, q: 1.2 });
    this._sfxTone({ type: 'sawtooth', freq: 207.65, freqEnd: 98, dur: 0.6, gain: 0.04, at: 0.02, attack: 0.06, filter: 560, detune: 8 });
    this._sfxBell(233.08, 0.18, 0.6, 0.035, 2.0, 1.1);
  }

  sfxPact() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxTone({ type: 'sawtooth', freq: 130.81, dur: 0.7, gain: 0.06, attack: 0.08, filter: 820, q: 1.1 });
    this._sfxTone({ type: 'sawtooth', freq: 196, dur: 0.7, gain: 0.045, at: 0.04, attack: 0.08, filter: 900 });
    this._sfxBell(392, 0.36, 0.5, 0.05, 2.0, 1.1);
    this._sfxBell(587.33, 0.42, 0.5, 0.04, 2.0, 0.8);
  }

  sfxContract() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxBell(783.99, 0, 0.26, 0.05, 2.0, 0.9);
    this._sfxBell(1046.5, 0.09, 0.34, 0.05, 2.0, 0.9);
  }

  sfxContractFail() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxTone({ type: 'triangle', freq: 392, freqEnd: 294, dur: 0.24, gain: 0.05, attack: 0.02, filter: 1100 });
    this._sfxTone({ type: 'triangle', freq: 294, freqEnd: 196, dur: 0.3, gain: 0.045, at: 0.16, attack: 0.02, filter: 1000 });
  }

  sfxFreeze() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxBell(1174.66, 0, 0.46, 0.045, 3.0, 1.1);
    this._sfxBell(1567.98, 0.06, 0.4, 0.035, 2.0, 0.8);
    this._sfxTone({ type: 'sine', freq: 660, freqEnd: 220, dur: 0.5, gain: 0.05, attack: 0.04 });
    this._sfxNoise({ dur: 0.42, gain: 0.03, f0: 4600, f1: 1400, q: 0.7, attack: 0.05 });
  }

  sfxAbility(kind = 'dash') {
    if (kind === 'bomb' || kind === 'blast') return this.sfxBlast();
    if (kind === 'freeze') return this.sfxFreeze();
    return this.sfxDash();
  }

  sfxEvolution() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxTone({ type: 'sawtooth', freq: 98, freqEnd: 392, dur: 0.6, gain: 0.07, attack: 0.06, filter: 1300, q: 1.5 });
    this._sfxTone({ type: 'sine', freq: 110, freqEnd: 55, dur: 0.6, gain: 0.14, at: 0.55, attack: 0.012 });
    this._bellRun([523.25, 659.25, 783.99, 1046.5, 1318.5, 1568, 2093], 0.5, 0.055, 0.56, 0.055, 2.0, 1.1);
    this._sfxNoise({ dur: 0.7, gain: 0.035, f0: 3600, f1: 7800, q: 0.6, at: 0.45, attack: 0.1 });
  }

  sfxSplit() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxTone({ type: 'sine', freq: 260, freqEnd: 520, dur: 0.09, gain: 0.07, attack: 0.008 });
    this._sfxTone({ type: 'sine', freq: 330, freqEnd: 640, dur: 0.09, gain: 0.06, at: 0.06, attack: 0.008 });
    this._sfxBell(660, 0.05, 0.18, 0.035, 2.0, 0.9);
  }

  sfxAscend() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._bellRun([392, 523.25, 659.25, 783.99, 1046.5], 0, 0.07, 0.44, 0.055, 2.0, 1.0);
    this._sfxNoise({ dur: 0.6, gain: 0.03, f0: 400, f1: 5200, q: 0.6, attack: 0.12, filter: 5200 });
  }

  sfxLaser() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxTone({ type: 'sawtooth', freq: 720, freqEnd: 240, dur: 0.28, gain: 0.055, attack: 0.02, filter: 1600, q: 2.2, band: 900, bandQ: 1.8 });
    this._sfxTone({ type: 'triangle', freq: 180, freqEnd: 90, dur: 0.3, gain: 0.06, attack: 0.03, filter: 900 });
    this._sfxNoise({ dur: 0.32, gain: 0.03, f0: 2400, f1: 600, q: 1.2, attack: 0.03 });
  }

  sfxEvent() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._bellRun([440, 554.37, 659.25], 0, 0.09, 0.36, 0.05, 2.0, 0.9);
    this._sfxNoise({ dur: 0.42, gain: 0.024, f0: 5200, f1: 1800, q: 0.7, attack: 0.08 });
  }

  sfxResume() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._sfxTone({ type: 'triangle', freq: 330, freqEnd: 660, dur: 0.2, gain: 0.05, attack: 0.02, filter: 1700 });
    this._sfxBell(880, 0.08, 0.28, 0.045, 2.0, 0.8);
  }
}


