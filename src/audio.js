// NEON CHOMP — procedural soundtrack + sound design (Web Audio, zero assets).
//
// Layered:
//   - Pure song data (CHORD_INTERVALS, DRUM_STYLES, TRACKS, compileTrack,
//     validateTracks) — testable in Node without an AudioContext.
//   - Synth: mixer (music pump/sidechain -> music gain -> limiter -> master,
//     separate SFX bus, procedural convolution reverb + tempo delay) and a
//     look-ahead step scheduler that plays each biome's song, the boss theme,
//     the menu theme and an extra frenzy layer on top of any gameplay track.
//   - SFX: layered, soft-attack one-shots (formant "waka" chomp, FM bells,
//     filtered sub thumps) — never raw piercing beeps.
//
// All randomness in the scheduler is a deterministic integer hash (`hash01`),
// so playback is fully reproducible.

export const AUDIO_LIMITS = Object.freeze({
  master: 0.85,
  music: 0.44,
  sfx: 0.78,
  maxVoiceGain: 0.3,
  maxMelodyGain: 0.09,
  maxPadGain: 0.06,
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
  sus4: [0, 5, 7],
  dim: [0, 3, 6],
});

/** One bar of harmony: `root` is the bass-octave MIDI note, `notes` sit two octaves above. */
export function chordBar(root, quality = 'min7') {
  const intervals = CHORD_INTERVALS[quality] || CHORD_INTERVALS.min7;
  const base = root + 24;
  return {
    root,
    quality,
    notes: intervals.map((i) => base + i),
    mroot: base,
  };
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

export const DRUM_STYLES = Object.freeze({
  none: {},
  // Neo-noir broken beat: lazy kick, rim/clap on 3, swung hats.
  funk: {
    kick: 'x......x..x.....',
    snare: '....x.......x...',
    rim: '..............o.',
    hat: 'x.o.x.o.x.o.x.o.',
    ohat: '......x.......x.',
    perc: '..o...o...o...o.',
  },
  // Four-on-the-floor italo/disco with off-beat open hats and claps.
  disco: {
    kick: 'x...x...x...x...',
    clap: '....x.......x...',
    hat: 'x.o.x.o.x.o.x.o.',
    ohat: '..x...x...x...x.',
    perc: '...o...o...o...o',
  },
  // Electro/breaks for the toxic biome.
  electro: {
    kick: 'x..x..x...x.x...',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    ohat: '......x.......x.',
    perc: '..o..o....o..o..',
  },
  // Slow industrial stomp for the void.
  industrial: {
    kick: 'x.......x...x...',
    snare: '........x.......',
    hat: '..o...o...o...o.',
    perc: '....o.......o...',
    ohat: '..............x.',
  },
  // Half-time crush with metallic toms.
  half: {
    kick: 'x.........x.....',
    snare: '........x.......',
    hat: 'x.o.x.o.x.o.x.o.',
    tom: '..............o.',
  },
  // Glassy palace groove: soft kick, rims, shaker 16ths.
  palace: {
    kick: 'x.......x.......',
    rim: '....x.......x...',
    hat: 'o.o.o.o.o.o.o.o.',
    ohat: '......x.........',
    perc: '..o...o...o...o.',
    tom: '..............oo',
  },
  // Driving boss rush: pounding kick, snare backbeat, tom fills.
  rush: {
    kick: 'x...x...x...x.x.',
    snare: '....x.......x...',
    hat: 'x.o.x.o.x.o.x.o.',
    ohat: '..x...x...x...x.',
    tom: '..............oo',
    perc: '..o...o...o...o.',
  },
  // Chill menu groove.
  soft: {
    kick: 'x.......x.......',
    rim: '....o.......o...',
    hat: 'o.o.o.o.o.o.o.o.',
    perc: '...o...o...o...o',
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

/** Expand song data into 8 bar objects with parsed 16-step patterns. */
export function compileTrack(track) {
  const sections = track.sections || [];
  const bars = track.progression.map(([root, quality], i) => {
    const sec = sections[Math.min(sections.length - 1, Math.floor(i / 4))] || {};
    const style = DRUM_STYLES[sec.drums] || {};
    const drums = {};
    for (const key of Object.keys(style)) drums[key] = parseSteps(style[key]);
    return {
      chord: chordBar(root, quality),
      drums,
      bass: parseSteps(sec.bass || '.'),
      bassVoice: sec.bassVoice || 'round',
      arp: parseSteps(sec.arp || '.'),
      arpRate: Math.max(1, Math.round(sec.arpRate || 2)),
      arpVoice: sec.arpVoice || 'glass',
      lead: compileLead(track.leads ? track.leads[i] : null),
      leadVoice: sec.leadVoice || 'noir',
      pad: sec.pad || 0,
      padVoice: sec.padVoice || 'warm',
      texture: sec.texture || null,
      energy: sec.energy ?? 1,
    };
  });
  return {
    id: track.id,
    title: track.title,
    bpm: track.bpm,
    swing: track.swing || 0,
    bars,
    loopSteps: bars.length * 16,
  };
}

const track = (id, title, bpm, swing, progression, a, b, leadA, leadB) => ({
  id,
  title,
  bpm,
  swing,
  progression,
  sections: [a, b],
  leads: [...leadA, ...leadB],
});

export const TRACKS = Object.freeze({
  harbor: track(
    'harbor', 'Portowy Neon', 98, 0.18,
    [[33, 'min7'], [33, 'min7'], [29, 'maj7'], [31, 'dom7'], [38, 'min9'], [38, 'min9'], [29, 'maj7'], [31, 'dom7']],
    { drums: 'funk', bass: '0 . . 0 . . 12 . 0 . 7 . 0 . 10 .', arp: '0 2 1 3 2 4 3 2', arpRate: 2, arpVoice: 'glass', leadVoice: 'noir', pad: 0.032, padVoice: 'warm', texture: 'rain', energy: 0.95 },
    { drums: 'funk', bass: '0 . 0 . 12 . . 0 . 7 . 0 . 10 12 .', arp: '0 1 2 4 3 2 1 0', arpRate: 2, arpVoice: 'pluck', leadVoice: 'noir', pad: 0.036, padVoice: 'warm', texture: 'rain', energy: 1.05 },
    [
      '69 . . 72 . 74 . . 76 . . 74 . 72 . .',
      '69 . . . ~ . . 67 . 69 . . . . . .',
      '72 . . 69 . 72 . 76 . . 74 . 72 . . .',
      '74 . . 72 . . 69 . 67 . 69 . . . . .',
    ],
    [
      '74 . . 77 . 76 . . 74 . 72 . 69 . . .',
      '72 . . 74 . 76 . . 79 . 76 . 74 . . .',
      '72 . . 69 . 72 . 76 . . 74 . 72 . . .',
      '71 . . 74 . 76 . . 74 . . 71 . 67 . .',
    ],
  ),
  sunset: track(
    'sunset', 'Zachód nad Bulwarem', 122, 0.06,
    [[29, 'maj7'], [31, 'maj'], [33, 'min7'], [33, 'min7'], [38, 'min7'], [38, 'min7'], [31, 'maj'], [36, 'maj7']],
    { drums: 'disco', bass: '0 12 0 12 0 12 0 12 0 12 0 12 0 12 7 12', arp: '0 2 1 2 3 2 1 2 4 2 3 2 1 2 0 2', arpRate: 1, arpVoice: 'pluck', leadVoice: 'saw', pad: 0.026, padVoice: 'strings', texture: null, energy: 1 },
    { drums: 'disco', bass: '0 12 0 12 0 12 0 12 0 12 0 12 0 12 7 12', arp: '0 1 2 3 4 3 2 1 0 1 2 3 4 3 2 1', arpRate: 1, arpVoice: 'pluck', leadVoice: 'saw', pad: 0.03, padVoice: 'strings', texture: 'shimmer', energy: 1.08 },
    [
      '76 . . 79 . . 81 . ~ . 79 . 76 . . .',
      '74 . . 76 . . 79 . ~ . . . 72 . 74 .',
      '76 . . 79 . . 81 . ~ . 84 . 83 . 81 .',
      '79 . . 76 . . 74 . 72 . . . . . . .',
    ],
    [
      '77 . . 81 . . 86 . ~ . 84 . 83 . 81 .',
      '81 . . 79 . . 77 . ~ . 74 . 76 . 79 .',
      '79 . . 83 . . 86 . ~ . 84 . 83 . 79 .',
      '76 . . 79 . . 84 . ~ . 83 . 79 . 76 .',
    ],
  ),
  toxic: track(
    'toxic', 'Kwaśny Drenaż', 128, 0.05,
    [[31, 'min7'], [31, 'min7'], [34, 'maj'], [29, 'maj'], [39, 'maj7'], [39, 'maj7'], [36, 'min7'], [38, 'dom7']],
    { drums: 'electro', bass: '0 0 12 0 0 12 0 0 0 12 0 0 7 0 12 0', arp: '0 0 2 0 1 3 0 2 0 4 2 0 3 1 0 2', arpRate: 1, arpVoice: 'acid', bassVoice: 'acid', leadVoice: 'square', pad: 0.016, padVoice: 'warm', texture: 'acid', energy: 1 },
    { drums: 'electro', bass: '0 0 12 0 0 12 0 0 0 12 0 0 7 0 12 0', arp: '0 2 4 2 0 3 1 3 0 2 4 2 0 3 1 0', arpRate: 1, arpVoice: 'acid', bassVoice: 'acid', leadVoice: 'square', pad: 0.02, padVoice: 'warm', texture: 'acid', energy: 1.1 },
    [
      '67 . . . 70 . . . 74 . 72 . 70 . . .',
      null,
      '74 . . 72 . . 70 . 67 . . 70 . . . .',
      null,
    ],
    [
      null,
      '75 . . 74 . . 70 . 75 . . 79 . 77 . .',
      null,
      '74 . . 72 . . 70 . 74 . . 72 . 67 . .',
    ],
  ),
  void: track(
    'void', 'Pustka Przemysłowa', 84, 0,
    [[38, 'min'], [38, 'min'], [34, 'maj'], [36, 'min'], [39, 'maj'], [39, 'maj'], [34, 'maj'], [33, 'maj']],
    { drums: 'industrial', bass: '0 . . . . . 0 . . . . . 0 . 7 .', arp: '0 2 1 3', arpRate: 4, arpVoice: 'bell', bassVoice: 'sub', leadVoice: 'horn', pad: 0.045, padVoice: 'dark', texture: 'drone', energy: 0.85 },
    { drums: 'half', bass: '0 . . . . . 0 . . . 12 . . . 7 .', arp: '0 3 2 1', arpRate: 4, arpVoice: 'bell', bassVoice: 'sub', leadVoice: 'horn', pad: 0.05, padVoice: 'dark', texture: 'drone', energy: 1 },
    [
      '62 . . . . . . . 65 . . . 64 . . .',
      null,
      '65 . . . 69 . . . 67 . . . 65 . . .',
      null,
    ],
    [
      '70 . . . . . 67 . 63 . . . 63 . . .',
      null,
      '65 . . . 70 . . . 74 . . . 72 . 70 .',
      '69 . . . . . 64 . 61 . . . 62 . . .',
    ],
  ),
  cathedral: track(
    'cathedral', 'Kryształowa Katedra', 110, 0.04,
    [[40, 'min9'], [36, 'maj7'], [31, 'maj7'], [38, 'maj'], [33, 'min9'], [33, 'min9'], [35, 'min7'], [38, 'dom7']],
    { drums: 'palace', bass: '0 . . 12 . . 0 . 0 . . 12 . 7 . 0', arp: '0 1 2 3 4 3 2 1 2 3 4 3 2 1 0 1', arpRate: 1, arpVoice: 'glass', leadVoice: 'bell', pad: 0.04, padVoice: 'strings', texture: 'shimmer', energy: 1 },
    { drums: 'palace', bass: '0 . 0 . 12 . . 7 . 0 . . 12 . 10 .', arp: '0 1 2 3 4 3 2 1 0 2 3 4 3 2 1 0', arpRate: 1, arpVoice: 'glass', leadVoice: 'bell', pad: 0.044, padVoice: 'strings', texture: 'shimmer', energy: 1.08 },
    [
      '76 . . 79 . . 83 . ~ . 81 . 79 . 76 .',
      '74 . . 76 . . 79 . ~ . 76 . 72 . 74 .',
      '79 . . 83 . . 86 . ~ . 83 . 81 . 79 .',
      '78 . . 81 . . 86 . ~ . 81 . 78 . 74 .',
    ],
    [
      '81 . . 84 . . 88 . ~ . 86 . 84 . 81 .',
      '83 . . 86 . . 81 . ~ . 78 . 76 . 78 .',
      '78 . . 81 . . 86 . ~ . 83 . 81 . 78 .',
      '74 . . 78 . . 81 . 83 . 86 . 81 . 78 .',
    ],
  ),
  reactor: track(
    'reactor', 'Stopiony Reaktor', 132, 0.02,
    [[38, 'min7'], [38, 'min7'], [36, 'maj7'], [34, 'maj7'], [39, 'dom7'], [39, 'dom7'], [41, 'min7'], [33, 'min']],
    { drums: 'industrial', bass: '0 0 0 12 0 0 12 0 0 0 0 12 0 7 12 0', arp: '0 1 2 1 0 3 2 3 0 1 2 1 4 3 2 1', arpRate: 1, arpVoice: 'acid', bassVoice: 'drive', leadVoice: 'brass', pad: 0.028, padVoice: 'dark', texture: 'drone', energy: 1.05 },
    { drums: 'industrial', bass: '0 0 12 0 0 12 0 0 0 0 12 0 7 0 12 10', arp: '0 2 3 2 1 4 3 4 0 2 3 2 1 3 2 0', arpRate: 1, arpVoice: 'acid', bassVoice: 'drive', leadVoice: 'brass', pad: 0.034, padVoice: 'dark', texture: 'drone', energy: 1.12 },
    [
      '62 . 65 . 69 . . 65 . 62 . 74 . 72 . 69 .',
      '65 . 69 . 72 . . 69 . 65 . 77 . 74 . 72 .',
      '64 . 67 . 71 . . 67 . 64 . 76 . 74 . 71 .',
      '62 . 65 . 71 . 74 . 76 . 74 . 71 . 69 .',
    ],
    [
      '69 . 74 . 77 . . 74 . 69 . 81 . 79 . 77 .',
      '72 . 77 . 80 . . 77 . 72 . 84 . 81 . 77 .',
      '71 . 76 . 79 . 83 . 79 . 76 . 74 . 71 .',
      '69 . 72 . 76 . 81 . 79 . 76 . 72 . 74 .',
    ],
  ),
  boss: track(
    'boss', 'Overlord - Motyw', 138, 0,
    [[38, 'min'], [38, 'min'], [34, 'maj'], [33, 'maj'], [31, 'min'], [31, 'min'], [39, 'maj'], [33, 'maj']],
    { drums: 'rush', bass: '0 0 0 12 0 0 12 0 0 0 0 12 0 0 7 12', arp: '0 2 1 3 2 4 3 5', arpRate: 2, arpVoice: 'acid', bassVoice: 'drive', leadVoice: 'brass', pad: 0.032, padVoice: 'dark', texture: null, energy: 1.1 },
    { drums: 'rush', bass: '0 0 0 12 0 0 12 0 0 0 0 12 0 0 7 12', arp: '0 3 1 4 2 5 3 4', arpRate: 2, arpVoice: 'acid', bassVoice: 'drive', leadVoice: 'brass', pad: 0.036, padVoice: 'dark', texture: 'drone', energy: 1.15 },
    [
      '62 . 62 . . 65 . 62 . . 69 . . 62 . .',
      '62 . 62 . . 65 . 69 . . 70 . . 69 . .',
      '62 . 62 . . 65 . 62 . . 70 . . 69 . .',
      '61 . 61 . . 64 . 61 . . 69 . . 73 . .',
    ],
    [
      '67 . 67 . . 70 . 67 . . 74 . . 70 . .',
      '67 . 67 . . 70 . 74 . . 75 . . 74 . .',
      '74 . . 75 . . 74 . . 72 . 70 . . 67 .',
      '73 . . 76 . . 73 . . 69 . 73 . 76 . .',
    ],
  ),
  menu: track(
    'menu', 'Nocny Posterunek', 84, 0.2,
    [[29, 'maj7'], [29, 'maj7'], [38, 'min9'], [38, 'min9'], [34, 'maj7'], [34, 'maj7'], [31, 'min7'], [36, 'dom7']],
    { drums: 'soft', bass: '0 . . . . . 0 . 12 . . . . . 7 .', arp: '0 2 1 3 2 1', arpRate: 2, arpVoice: 'glass', bassVoice: 'round', leadVoice: 'noir', pad: 0.03, padVoice: 'warm', texture: 'rain', energy: 0.85 },
    { drums: 'soft', bass: '0 . . . . . 0 . 12 . . . . . 7 .', arp: '0 2 1 3 2 1', arpRate: 2, arpVoice: 'glass', bassVoice: 'round', leadVoice: 'noir', pad: 0.032, padVoice: 'warm', texture: 'rain', energy: 0.9 },
    [
      '72 . . 76 . . 79 . ~ . 76 . 72 . . .',
      '77 . . 81 . . 79 . ~ . 76 . 72 . 74 .',
      '74 . . 77 . . 81 . ~ . 77 . 74 . 72 .',
      '72 . . 76 . . 79 . ~ . . . 76 . 74 .',
    ],
    [
      '70 . . 74 . . 77 . ~ . 81 . 77 . 74 .',
      '74 . . 77 . . 81 . ~ . 79 . 77 . 74 .',
      '79 . . 82 . . 86 . ~ . 82 . 79 . 77 .',
      '76 . . 79 . . 84 . ~ . 82 . 79 . 76 .',
    ],
  ),
});

export const TRACK_IDS = Object.freeze(['harbor', 'sunset', 'toxic', 'void', 'cathedral', 'reactor', 'boss', 'menu']);
export const TRACK_FALLBACK = 'harbor';

/** Static validation of every compiled track — returns a list of human-readable problems. */
export function validateTracks(tracks = TRACKS) {
  const errors = [];
  for (const id of TRACK_IDS) {
    const raw = tracks[id];
    if (!raw) {
      errors.push(`${id}: missing track`);
      continue;
    }
    if (!(raw.bpm >= 60 && raw.bpm <= 180)) errors.push(`${id}: bpm ${raw.bpm} out of range`);
    if (!Array.isArray(raw.progression) || raw.progression.length !== 8) {
      errors.push(`${id}: progression must have 8 bars`);
      continue;
    }
    const compiled = compileTrack(raw);
    if (compiled.bars.length !== 8) errors.push(`${id}: expected 8 compiled bars`);
    compiled.bars.forEach((bar, i) => {
      const tag = `${id}[${i}]`;
      if (bar.bass.length !== 16) errors.push(`${tag}: bass has ${bar.bass.length} steps`);
      if (!(bar.arp.length >= 1 && bar.arp.length <= 16)) errors.push(`${tag}: arp has ${bar.arp.length} steps`);
      for (const st of bar.bass) {
        if (st === null || typeof st === 'string') continue;
        if (!Number.isFinite(st) || Math.abs(st) > 24) errors.push(`${tag}: bad bass offset ${st}`);
      }
      for (const st of bar.arp) {
        if (st === null) continue;
        if (!Number.isFinite(st) || st < 0 || st > 9) errors.push(`${tag}: bad arp index ${st}`);
      }
      for (const [name, pat] of Object.entries(bar.drums)) {
        if (pat.length !== 16) errors.push(`${tag}: drum ${name} has ${pat.length} steps`);
      }
      for (const ev of bar.lead) {
        if (ev.step < 0 || ev.step > 15) errors.push(`${tag}: lead step ${ev.step} out of range`);
        if (!(ev.note >= 24 && ev.note <= 100)) errors.push(`${tag}: lead note ${ev.note} out of range`);
        if (!(ev.len >= 1 && ev.len <= 16)) errors.push(`${tag}: lead len ${ev.len} out of range`);
      }
      if (!(bar.pad >= 0 && bar.pad <= AUDIO_LIMITS.maxPadGain)) errors.push(`${tag}: pad gain ${bar.pad} out of range`);
      if (!(bar.arpRate >= 1 && bar.arpRate <= 4)) errors.push(`${tag}: arpRate ${bar.arpRate}`);
    });
    if (!compiled.bars.some((b) => b.lead.length > 0)) errors.push(`${id}: no melody at all`);
    if (!compiled.bars.some((b) => Object.keys(b.drums).length > 0)) errors.push(`${id}: no drums at all`);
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
export class Synth {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.limiter = null;
    this.musicPump = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.sfxBus = null;
    this.delay = null;
    this.delayFilter = null;
    this.delayFeedback = null;
    this.delaySend = null;
    this.reverbSend = null;
    this.reverbWet = null;
    this.noiseBuffer = null;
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

      // Music bus: instruments -> pump (sidechain duck) -> musicGain -> master.
      this.musicPump = ctx.createGain();
      this.musicPump.gain.value = 1;
      this.musicGain = ctx.createGain();
      this.musicGain.gain.value = 0;
      this.musicPump.connect(this.musicGain);
      this.musicGain.connect(this.master);

      // SFX bus: one-shots -> sfxBus -> sfxGain -> master.
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = 1;
      this.sfxGain = ctx.createGain();
      this.sfxGain.gain.value = AUDIO_LIMITS.sfx * this.volumes.sfx * (this.muted ? 0 : 1);
      this.sfxBus.connect(this.sfxGain);
      this.sfxGain.connect(this.master);

      // Procedural reverb (impulse built from deterministic noise).
      const conv = ctx.createConvolver();
      conv.buffer = this._makeImpulse(1.9, 3.1);
      this.reverbWet = ctx.createGain();
      this.reverbWet.gain.value = 0.55;
      this.reverbSend = ctx.createGain();
      this.reverbSend.gain.value = 0.36;
      this.reverbSend.connect(conv);
      conv.connect(this.reverbWet);
      this.reverbWet.connect(this.musicPump);

      // Tempo delay (dotted 8th).
      this.delay = ctx.createDelay(1.2);
      this.delayFilter = ctx.createBiquadFilter();
      this.delayFilter.type = 'lowpass';
      this.delayFilter.frequency.value = 2100;
      this.delayFilter.Q.value = 0.5;
      this.delayFeedback = ctx.createGain();
      this.delayFeedback.gain.value = 0.3;
      this.delaySend = ctx.createGain();
      this.delaySend.gain.value = 0.5;
      this.delaySend.connect(this.delay);
      this.delay.connect(this.delayFilter);
      this.delayFilter.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delay);
      this.delayWetNode = ctx.createGain();
      this.delayWetNode.gain.value = 0.32;
      this.delayFilter.connect(this.delayWetNode);
      this.delayWetNode.connect(this.musicPump);
      this.delay.delayTime.value = (60 / this.track.bpm / 4) * 3;

      // 2 seconds of white noise for drums / whooshes (deterministic).
      const length = Math.floor(ctx.sampleRate * 2);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = hash01(i, 7919) * 2 - 1;
      this.noiseBuffer = buffer;

      this._applyGains(0.01);
      return ctx;
    } catch (err) {
      this.ctx = null;
      return null;
    }
  }

  _makeImpulse(seconds, decay) {
    const ctx = this.ctx;
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        const n = hash01(i, 1013 + ch * 97) * 2 - 1;
        lp += (n - lp) * 0.32;
        d[i] = lp * env;
      }
    }
    return buf;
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
    if (this.delayFeedback && this.ctx) {
      this.delayFeedback.gain.setTargetAtTime(this.frenzy ? 0.38 : 0.3, this.ctx.currentTime, 0.1);
    }
    if (this.delayWetNode && this.ctx) {
      this.delayWetNode.gain.setTargetAtTime(this.frenzy ? 0.4 : 0.32, this.ctx.currentTime, 0.1);
    }
  }

  // -------------------------------------------------------------------------
  // Music transport
  // -------------------------------------------------------------------------
  setTrack(id, immediate = false) {
    const next = getCompiledTrack(id);
    const current = this.pendingTrack || this.track;
    if (current.id === next.id) return;
    if (!this.musicOn || immediate) {
      this.track = next;
      this.pendingTrack = null;
      this.stepIndex = 0;
      if (this.ctx && this.delay) this.delay.delayTime.setTargetAtTime((60 / next.bpm / 4) * 3, this.ctx.currentTime, 0.05);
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
      this.delay.delayTime.setTargetAtTime((60 / this.track.bpm / 4) * 3, ctx.currentTime, 0.05);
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
        if (this.delay) this.delay.delayTime.setTargetAtTime((60 / this.track.bpm / 4) * 3, ctx.currentTime, 0.08);
      }
      if (this.stepIndex >= this.track.loopSteps) this.stepIndex = 0;
      this.nextStepTime += stepDur;
    }
  }

  _pump(t, strength = 1) {
    if (!this.musicPump) return;
    const g = this.musicPump.gain;
    const floor = 1 - (1 - AUDIO_LIMITS.pumpFloor) * strength;
    const end = Math.max(t + 0.22, this.ctx.currentTime + 0.06);
    g.cancelScheduledValues(t);
    g.setValueAtTime(1, t);
    g.linearRampToValueAtTime(floor, t + 0.014);
    g.linearRampToValueAtTime(1, end);
  }

  _scheduleStep(step, time, stepDur) {
    const ctx = this.ctx;
    const track = this.track;
    const barIdx = Math.floor(step / 16) % track.bars.length;
    const s = step % 16;
    const bar = track.bars[barIdx];
    const energy = bar.energy || 1;
    const swing = s % 2 === 1 ? stepDur * track.swing * 0.8 : 0;
    const t = Math.max(time + swing, ctx.currentTime + 0.005);
    const human = (k) => 0.9 + hash01(step, k + barIdx * 17) * 0.2;
    const frenzy = this.frenzy;

    // --- Drums ---------------------------------------------------------------
    for (const [name, pat] of Object.entries(bar.drums)) {
      const hit = pat[s];
      if (!hit) continue;
      const vel = (hit === 'x' ? 1 : 0.5) * human(name.length) * energy * (frenzy ? 1.1 : 1);
      if (name === 'kick') {
        this._drumKick(t, 0.42 * vel);
        this._pump(t, Math.min(1, 0.55 + vel * 0.45));
      } else {
        this._drum(name, t, vel);
      }
    }
    if (frenzy) {
      this._drum('hat', t, 0.2 + (s % 2 === 0 ? 0.12 : 0));
      if (s === 4 || s === 12) this._drum('clap', t, 0.42);
      if (s % 4 === 2) this._drum('ohat', t, 0.22);
    }

    // --- Bass ----------------------------------------------------------------
    const off = bar.bass[s];
    if (typeof off === 'number') {
      const f = midiToFreq(bar.chord.root + off);
      this._bass(f, t, stepDur * 1.75, 0.19 * energy * human(3), bar.bassVoice);
      if (frenzy && s % 2 === 0) {
        this._bass(f * 2, t + stepDur * 0.5, stepDur * 0.9, 0.07 * energy, bar.bassVoice);
      }
    }

    // --- Pad (once per bar) ---------------------------------------------------
    if (s === 0 && bar.pad > 0) {
      this._pad(bar.chord.notes, t, stepDur * 16 * 0.98, bar.pad * (frenzy ? 1.15 : 1), bar.padVoice);
    }

    // --- Arp -----------------------------------------------------------------
    if (s % bar.arpRate === 0) {
      const tok = bar.arp[Math.floor(s / bar.arpRate) % bar.arp.length];
      if (typeof tok === 'number') {
        const notes = bar.chord.notes;
        const note = notes[tok % notes.length] + 12 * Math.floor(tok / notes.length);
        const gain = (bar.arpVoice === 'glass' ? 0.034 : 0.03) * energy * human(5) * (frenzy ? 1.2 : 1);
        this._arp(midiToFreq(note), t, stepDur * bar.arpRate * 1.5, gain, bar.arpVoice);
      }
    }
    if (frenzy && s % 2 === 1) {
      const notes = bar.chord.notes;
      this._arp(midiToFreq(notes[(s * 3) % notes.length] + 12), t, stepDur * 1.1, 0.022 * energy, 'glass');
    }

    // --- Lead ----------------------------------------------------------------
    for (const ev of bar.lead) {
      if (ev.step !== s) continue;
      const gain = Math.min(AUDIO_LIMITS.maxMelodyGain, 0.078 * energy) * human(9);
      this._lead(midiToFreq(ev.note), t, stepDur * ev.len * 0.96, gain, bar.leadVoice);
      if (frenzy) {
        this._lead(midiToFreq(ev.note + 12), t, stepDur * ev.len * 0.9, gain * 0.36, 'glass');
      }
    }

    // --- Texture & transitions ------------------------------------------------
    if (s === 0) {
      if (bar.texture) this._texture(bar.texture, t, stepDur * 16, bar.chord, barIdx);
      if (barIdx === 0 && step === 0) this._swell(t, 0.5, 5000, 0.5);
      if (barIdx === 4 && s === 0) this._swell(t, 0.32, 3600, 0.4);
      if (track.id === 'boss' && step % 32 === 0 && step > 0) this._pump(t, 1);
    }
  }

  // -------------------------------------------------------------------------
  // Instruments
  // -------------------------------------------------------------------------
  _noiseSource(offset = 0) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    return src;
  }

  _send(node, delay = 0, reverb = 0) {
    if (delay > 0 && this.delaySend) {
      const g = this.ctx.createGain();
      g.gain.value = delay;
      node.connect(g);
      g.connect(this.delaySend);
    }
    if (reverb > 0 && this.reverbSend) {
      const g = this.ctx.createGain();
      g.gain.value = reverb;
      node.connect(g);
      g.connect(this.reverbSend);
    }
  }

  _drumKick(t, gain) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(132, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    osc.connect(g);
    g.connect(this.musicPump);
    osc.start(t);
    osc.stop(t + 0.29);
    const click = this._noiseSource();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1400;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(gain * 0.22, t);
    cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.018);
    click.connect(lp);
    lp.connect(cg);
    cg.connect(this.musicPump);
    click.start(t, 0.1);
    click.stop(t + 0.03);
  }

  _drumSnare(t, vel) {
    const ctx = this.ctx;
    const gain = Math.min(0.2, 0.15 * vel);
    const src = this._noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    bp.Q.value = 0.7;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 5200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    src.connect(bp);
    bp.connect(lp);
    lp.connect(g);
    g.connect(this.musicPump);
    this._send(g, 0, 0.25);
    src.start(t, 0.2);
    src.stop(t + 0.17);
    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(188, t);
    body.frequency.exponentialRampToValueAtTime(122, t + 0.07);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.0001, t);
    bg.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * 0.55), t + 0.005);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    body.connect(bg);
    bg.connect(this.musicPump);
    body.start(t);
    body.stop(t + 0.11);
  }

  _drumClap(t, vel) {
    const ctx = this.ctx;
    const gain = Math.min(0.16, 0.12 * vel);
    const src = this._noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1150;
    bp.Q.value = 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.004);
    g.gain.exponentialRampToValueAtTime(gain * 0.22, t + 0.012);
    g.gain.exponentialRampToValueAtTime(gain * 0.8, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.musicPump);
    this._send(g, 0, 0.3);
    src.start(t, 0.5);
    src.stop(t + 0.19);
  }

  _drumHat(t, vel, open = false) {
    const ctx = this.ctx;
    const dur = open ? 0.17 : 0.045;
    const gain = Math.min(0.07, (open ? 0.05 : 0.036) * vel);
    const src = this._noiseSource();
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6800;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 11000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(hp);
    hp.connect(lp);
    lp.connect(g);
    g.connect(this.musicPump);
    src.start(t, 0.8);
    src.stop(t + dur + 0.02);
  }

  _drumRim(t, vel) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(820, t);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1300;
    bp.Q.value = 2.5;
    const g = ctx.createGain();
    const gain = Math.min(0.08, 0.06 * vel);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    osc.connect(bp);
    bp.connect(g);
    g.connect(this.musicPump);
    this._send(g, 0, 0.35);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  _drumPerc(t, vel) {
    const ctx = this.ctx;
    const src = this._noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2500;
    bp.Q.value = 1.6;
    const g = ctx.createGain();
    const gain = Math.min(0.06, 0.04 * vel);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.musicPump);
    src.start(t, 1.1);
    src.stop(t + 0.09);
  }

  _drumTom(t, vel) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(170, t);
    osc.frequency.exponentialRampToValueAtTime(96, t + 0.16);
    const g = ctx.createGain();
    const gain = Math.min(0.2, 0.14 * vel);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    osc.connect(g);
    g.connect(this.musicPump);
    this._send(g, 0, 0.2);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  _drum(name, t, vel) {
    switch (name) {
      case 'snare': return this._drumSnare(t, vel);
      case 'clap': return this._drumClap(t, vel);
      case 'hat': return this._drumHat(t, vel, false);
      case 'ohat': return this._drumHat(t, vel, true);
      case 'rim': return this._drumRim(t, vel);
      case 'perc': return this._drumPerc(t, vel);
      case 'tom': return this._drumTom(t, vel);
      default: return undefined;
    }
  }

  _bass(freq, t, dur, gain, voice = 'round') {
    const ctx = this.ctx;
    const g = ctx.createGain();
    const peak = Math.min(AUDIO_LIMITS.maxVoiceGain, gain);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.01);
    g.gain.setValueAtTime(peak, t + Math.max(0.012, dur * 0.55));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const main = ctx.createOscillator();
    const sub = ctx.createOscillator();
    let cutoff = 620;
    let peakCut = 1000;
    let q = 1.4;
    let subMix = 0.55;
    if (voice === 'round') {
      main.type = 'triangle';
      sub.type = 'sine';
      cutoff = 240; peakCut = 640; q = 0.7; subMix = 0.7;
    } else if (voice === 'funk') {
      main.type = 'sawtooth';
      sub.type = 'square';
      cutoff = 260; peakCut = 980; q = 2.2; subMix = 0.45;
    } else if (voice === 'acid') {
      main.type = 'sawtooth';
      sub.type = 'sine';
      cutoff = 210; peakCut = 1550; q = 4.2; subMix = 0.5;
    } else if (voice === 'sub') {
      main.type = 'sine';
      sub.type = 'triangle';
      cutoff = 150; peakCut = 320; q = 0.5; subMix = 0.35;
    } else if (voice === 'drive') {
      main.type = 'sawtooth';
      sub.type = 'square';
      cutoff = 300; peakCut = 1350; q = 1.5; subMix = 0.5;
    } else {
      main.type = 'sawtooth';
      sub.type = 'sine';
    }
    main.frequency.value = freq;
    sub.frequency.value = freq;
    main.detune.value = voice === 'drive' ? 5 : 0;
    sub.detune.value = voice === 'drive' ? -5 : 0;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(70, cutoff), t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, peakCut), t + 0.045);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, cutoff), t + dur);
    const subGain = ctx.createGain();
    subGain.gain.value = subMix;
    main.connect(filter);
    sub.connect(subGain);
    subGain.connect(filter);
    filter.connect(g);
    g.connect(this.musicPump);
    main.start(t);
    sub.start(t);
    main.stop(t + dur + 0.03);
    sub.stop(t + dur + 0.03);
  }

  _pad(notes, t, dur, gain, voice = 'warm') {
    const ctx = this.ctx;
    const attack = voice === 'strings' || voice === 'choir' ? 0.32 : 0.22;
    const g = ctx.createGain();
    const peak = Math.min(AUDIO_LIMITS.maxPadGain, gain);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + Math.max(attack + 0.02, dur - 0.35));
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.6;
    const cutoff = voice === 'dark' ? 480 : voice === 'strings' ? 1250 : voice === 'choir' ? 1050 : 760;
    filter.frequency.setValueAtTime(cutoff * 0.75, t);
    filter.frequency.linearRampToValueAtTime(cutoff, t + dur * 0.45);
    filter.frequency.linearRampToValueAtTime(cutoff * 0.7, t + dur);
    filter.connect(g);
    g.connect(this.musicPump);
    this._send(g, 0, voice === 'dark' ? 0.75 : 0.55);
    const oscs = [];
    notes.forEach((note, i) => {
      for (const det of [-6, 6]) {
        const osc = ctx.createOscillator();
        osc.type = voice === 'dark' ? (i === 0 ? 'triangle' : 'sine') : 'sawtooth';
        osc.frequency.value = midiToFreq(note);
        osc.detune.value = det;
        const mix = ctx.createGain();
        mix.gain.value = voice === 'strings' ? 0.3 : voice === 'dark' ? 0.42 : 0.24;
        osc.connect(mix);
        mix.connect(filter);
        osc.start(t);
        osc.stop(t + dur + 0.06);
        oscs.push(osc);
      }
    });
    if (voice === 'choir') {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 4.6;
      const depth = ctx.createGain();
      depth.gain.value = 4;
      lfo.connect(depth);
      for (const osc of oscs) depth.connect(osc.detune);
      lfo.start(t);
      lfo.stop(t + dur + 0.06);
    }
  }

  _fmBell(freq, t, dur, gain, dest, ratio = 2.01, index = 1.4, sendReverb = 0.5, sendDelay = 0.35) {
    const ctx = this.ctx;
    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.value = freq;
    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.value = freq * ratio;
    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(freq * index, t);
    modGain.gain.exponentialRampToValueAtTime(Math.max(1, freq * index * 0.04), t + dur * 0.8);
    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    const g = ctx.createGain();
    const peak = Math.min(AUDIO_LIMITS.maxMelodyGain, Math.max(0.0002, gain));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.01);
    g.gain.exponentialRampToValueAtTime(peak * 0.3, t + Math.max(0.03, dur * 0.45));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    carrier.connect(g);
    g.connect(dest);
    this._send(g, sendDelay, sendReverb);
    carrier.start(t);
    mod.start(t);
    carrier.stop(t + dur + 0.04);
    mod.stop(t + dur + 0.04);
  }

  _arp(freq, t, dur, gain, voice = 'glass') {
    const ctx = this.ctx;
    if (voice === 'glass') {
      this._fmBell(freq, t, Math.max(0.16, dur * 2.4), gain, this.musicPump, 3.01, 1.1, 0.45, 0.4);
      return;
    }
    const g = ctx.createGain();
    const peak = Math.min(0.07, Math.max(0.0002, gain));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const osc = ctx.createOscillator();
    if (voice === 'acid') {
      osc.type = 'sawtooth';
      filter.Q.value = 3.2;
      filter.frequency.setValueAtTime(1250, t);
      filter.frequency.exponentialRampToValueAtTime(320, t + dur);
    } else {
      osc.type = 'sawtooth';
      filter.Q.value = 1.1;
      filter.frequency.setValueAtTime(2300, t);
      filter.frequency.exponentialRampToValueAtTime(650, t + dur);
    }
    osc.frequency.value = freq;
    const tri = ctx.createOscillator();
    tri.type = 'triangle';
    tri.frequency.value = freq;
    const triMix = ctx.createGain();
    triMix.gain.value = 0.5;
    osc.connect(filter);
    tri.connect(triMix);
    triMix.connect(filter);
    filter.connect(g);
    g.connect(this.musicPump);
    this._send(g, voice === 'acid' ? 0.18 : 0.42, 0.22);
    osc.start(t);
    tri.start(t);
    osc.stop(t + dur + 0.03);
    tri.stop(t + dur + 0.03);
  }

  _lead(freq, t, dur, gain, voice = 'noir') {
    const ctx = this.ctx;
    const peak = Math.min(AUDIO_LIMITS.maxMelodyGain, Math.max(0.0002, gain));
    if (voice === 'bell' || voice === 'glass') {
      if (voice === 'glass') {
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        for (const [mult, lvl] of [[1, 1], [2, 0.16]]) {
          const o = ctx.createOscillator();
          o.type = 'sine';
          o.frequency.value = freq * mult;
          const og = ctx.createGain();
          og.gain.value = lvl;
          o.connect(og);
          og.connect(g);
          o.start(t);
          o.stop(t + dur + 0.04);
        }
        g.connect(this.musicPump);
        this._send(g, 0.4, 0.55);
        return;
      }
      this._fmBell(freq, t, Math.max(0.32, dur * 1.6), peak, this.musicPump, 2.0, 1.5, 0.65, 0.4);
      return;
    }
    const attack = voice === 'horn' ? 0.05 : voice === 'brass' ? 0.025 : voice === 'square' ? 0.014 : 0.03;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak * 0.86, t + Math.min(dur, attack + 0.03));
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = voice === 'brass' ? 1.3 : 0.7;
    let cutoff = 1500;
    if (voice === 'noir') cutoff = 1450;
    else if (voice === 'saw') cutoff = 1850;
    else if (voice === 'square') cutoff = 1300;
    else if (voice === 'horn') cutoff = 820;
    else if (voice === 'brass') cutoff = 1700;
    filter.frequency.setValueAtTime(cutoff * 0.8, t);
    if (voice === 'brass' || voice === 'saw') {
      filter.frequency.linearRampToValueAtTime(cutoff * 1.25, t + Math.min(0.12, dur * 0.3));
      filter.frequency.linearRampToValueAtTime(cutoff * 0.7, t + dur);
    }
    filter.connect(g);
    g.connect(this.musicPump);
    this._send(g, 0.34, 0.5);
    const oscs = [];
    const addOsc = (type, detune, lvl) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      o.detune.value = detune;
      const og = ctx.createGain();
      og.gain.value = lvl;
      o.connect(og);
      og.connect(filter);
      o.start(t);
      o.stop(t + dur + 0.04);
      oscs.push(o);
      return o;
    };
    if (voice === 'noir') {
      addOsc('triangle', 0, 1);
      addOsc('sawtooth', 4, 0.22);
    } else if (voice === 'saw') {
      addOsc('sawtooth', -6, 0.7);
      addOsc('sawtooth', 7, 0.7);
    } else if (voice === 'square') {
      addOsc('square', 0, 0.45);
      addOsc('triangle', 0, 0.8);
    } else if (voice === 'horn') {
      addOsc('triangle', 0, 1);
      addOsc('sine', 0, 0.6);
    } else if (voice === 'brass') {
      addOsc('sawtooth', -5, 0.7);
      addOsc('sawtooth', 6, 0.7);
    } else {
      addOsc('triangle', 0, 1);
    }
    if (voice === 'noir' || voice === 'horn' || voice === 'brass') {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = voice === 'horn' ? 4.4 : 5.3;
      const depth = ctx.createGain();
      depth.gain.value = 4;
      lfo.connect(depth);
      for (const o of oscs) depth.connect(o.detune);
      lfo.start(t);
      lfo.stop(t + dur + 0.04);
    }
  }

  _texture(kind, t, dur, chord, barIdx) {
    const ctx = this.ctx;
    if (kind === 'rain') {
      const src = this._noiseSource();
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1500;
      bp.Q.value = 0.35;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 4200;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.022, t + dur * 0.4);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      src.connect(bp);
      bp.connect(lp);
      lp.connect(g);
      g.connect(this.musicPump);
      src.start(t, hash01(barIdx, 41) * 1.4);
      src.stop(t + dur + 0.05);
    } else if (kind === 'drone') {
      const root = midiToFreq(chord.root + 12);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.05, t + dur * 0.35);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 240;
      lp.Q.value = 1.2;
      for (const [mult, type] of [[1, 'sawtooth'], [1.5, 'sine']]) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = root * mult;
        const og = ctx.createGain();
        og.gain.value = mult === 1 ? 0.6 : 0.4;
        o.connect(og);
        og.connect(lp);
        o.start(t);
        o.stop(t + dur + 0.05);
      }
      lp.connect(g);
      g.connect(this.musicPump);
      this._send(g, 0, 0.6);
    } else if (kind === 'shimmer') {
      for (let k = 0; k < 4; k++) {
        if (hash01(k + barIdx * 7, 61) < 0.3) continue;
        const tt = t + dur * ((k + 0.25 + hash01(k, barIdx + 5) * 0.5) / 4);
        const notes = chord.notes;
        const note = notes[(k * 2) % notes.length] + 12;
        this._fmBell(midiToFreq(note), tt, 0.5, 0.02, this.musicPump, 3.01, 1.3, 0.9, 0.5);
      }
    } else if (kind === 'acid') {
      for (let k = 0; k < 5; k++) {
        const pos = (k * 0.19 + hash01(k + barIdx * 3, 71) * 0.12) % 1;
        const tt = t + dur * pos;
        const notes = chord.notes;
        const note = notes[(k * 3) % notes.length] + 12;
        this._arp(midiToFreq(note), tt, dur / 16, 0.02, 'acid');
      }
    }
  }

  _swell(t, dur, cutoff, strength = 0.5) {
    const ctx = this.ctx;
    const src = this._noiseSource();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 1.1;
    lp.frequency.setValueAtTime(Math.max(120, cutoff * 0.25), t);
    lp.frequency.exponentialRampToValueAtTime(cutoff, t + dur * 0.65);
    lp.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.3), t + dur);
    const g = ctx.createGain();
    const peak = 0.055 * strength;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + dur * 0.6);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.musicPump);
    this._send(g, 0, 0.6);
    src.start(t, 0.3);
    src.stop(t + dur + 0.05);
  }

  // -------------------------------------------------------------------------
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



