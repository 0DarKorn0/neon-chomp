// Static + unit checks for the procedural audio engine (no AudioContext needed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  AUDIO_LIMITS,
  DEFAULT_VOLUMES,
  CHORD_INTERVALS,
  DRUM_STYLES,
  STYLES,
  TRACKS,
  TRACK_IDS,
  EVENT_KINDS,
  EVENT_GAIN_CAPS,
  BASS_VOICES,
  LEAD_VOICES,
  PAD_VOICES,
  PLUCK_VOICES,
  STAB_VOICES,
  chordBar,
  voicing,
  parseSteps,
  hash01,
  midiToFreq,
  compileLead,
  compileTrack,
  validateTracks,
  getCompiledTrack,
  Synth,
} from '../src/audio.js';
import { BIOMES } from '../src/biomes.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = readFileSync(path.join(ROOT, 'src/audio.js'), 'utf8');

test('every track passes static validation', () => {
  assert.deepEqual(validateTracks(TRACKS), []);
  assert.deepEqual(TRACK_IDS, ['harbor', 'sunset', 'toxic', 'void', 'cathedral', 'reactor', 'boss', 'menu']);
});

test('there is a distinct song for every biome plus boss and menu', () => {
  for (const biome of BIOMES) {
    assert.ok(TRACKS[biome.id], `missing track for biome ${biome.id}`);
  }
  assert.ok(TRACKS.cathedral, 'fifth biome track exists');
  const signatures = new Set(TRACK_IDS.map((id) => {
    const t = TRACKS[id];
    const prog = t.progression.map((p) => `${p.root}:${p.quality}:${p.notes.join('-')}`).join(',');
    return `${t.bpm}|${t.swing}|${prog}`;
  }));
  assert.equal(signatures.size, TRACK_IDS.length, 'each track has its own tempo/groove/harmony');
  const bpms = TRACK_IDS.map((id) => TRACKS[id].bpm);
  assert.equal(new Set(bpms).size, TRACK_IDS.length, 'all eight songs have unique tempos');
  assert.equal(new Set(TRACK_IDS.map((id) => STYLES[TRACKS[id].style].name)).size, 6, 'six approved styles are in use');
});

test('chordBar / voicing / parseSteps / compileLead / chord helpers behave', () => {
  const am7 = chordBar(33, 'min7');
  assert.equal(am7.root, 33);
  assert.deepEqual(am7.notes, [57, 60, 64, 67]);
  assert.deepEqual(CHORD_INTERVALS.maj9, [0, 4, 7, 11, 14]);
  for (const q of ['min9', 'dom9', 'min11', 'sus2', 'add9', 'min6', 'dom7b9', 'min7b5', 'dom7s11', 'six', 'maj7s11']) {
    assert.ok(Array.isArray(CHORD_INTERVALS[q]) && CHORD_INTERVALS[q].length >= 3, `quality ${q}`);
    assert.deepEqual(voicing(60, q), CHORD_INTERVALS[q].map((i) => 60 + i));
  }
  assert.deepEqual(parseSteps('0 . 12 -'), [0, null, 12, null]);
  assert.deepEqual(parseSteps('1 ~ ~ .'), [1, '~', '~', null]);
  const lead = compileLead('69 . . 72 ~ ~ . . 74 . . . . . . .');
  assert.deepEqual(lead, [
    { step: 0, note: 69, len: 1 },
    { step: 3, note: 72, len: 3 },
    { step: 8, note: 74, len: 1 },
  ]);
  assert.deepEqual(compileLead(null), []);
  assert.ok(Math.abs(midiToFreq(69) - 440) < 1e-9);
  assert.ok(Math.abs(midiToFreq(57) - 220) < 1e-9);
});

test('deterministic hash stays in [0, 1) and varies', () => {
  const seen = new Set();
  for (let i = 0; i < 50; i++) {
    const v = hash01(i, i * 3 + 1);
    assert.ok(v >= 0 && v < 1);
    seen.add(v.toFixed(6));
  }
  assert.ok(seen.size > 45);
  assert.equal(hash01(7, 9), hash01(7, 9));
});

test('mixer limits are sane and conservative', () => {
  assert.equal(AUDIO_LIMITS.master, 0.85);
  assert.equal(AUDIO_LIMITS.music, 0.44);
  assert.equal(AUDIO_LIMITS.sfx, 0.78);
  assert.equal(AUDIO_LIMITS.maxVoiceGain, 0.3);
  assert.equal(AUDIO_LIMITS.maxMelodyGain, 0.09);
  assert.equal(AUDIO_LIMITS.maxPadGain, 0.06);
  assert.equal(AUDIO_LIMITS.maxSfxGain, 0.3);
  assert.equal(AUDIO_LIMITS.pumpFloor, 0.58);
  assert.ok(AUDIO_LIMITS.music >= 0.38 && AUDIO_LIMITS.music <= 0.45);
  assert.ok(AUDIO_LIMITS.sfx >= 0.7 && AUDIO_LIMITS.sfx <= 0.82);
  assert.ok(AUDIO_LIMITS.pumpFloor >= 0.45 && AUDIO_LIMITS.pumpFloor < 0.8);
  assert.deepEqual(DEFAULT_VOLUMES, { music: 0.85, sfx: 0.9 });
});

test('drum styles only use known instruments and 16-step patterns', () => {
  const known = new Set(['kick', 'snare', 'clap', 'hat', 'ohat', 'rim', 'perc', 'tom', 'shaker']);
  assert.equal(Object.keys(DRUM_STYLES).length >= 7, true, 'canonical grooves for all six styles');
  for (const [name, style] of Object.entries(DRUM_STYLES)) {
    for (const [inst, pat] of Object.entries(style)) {
      assert.ok(known.has(inst), `${name}: unknown drum ${inst}`);
      assert.equal(pat.length, 16, `${name}.${inst} must be 16 steps`);
      assert.match(pat, /^[xo.]+$/, `${name}.${inst} uses only x/o/.`);
    }
  }
});

test('compiled tracks expose 12-16 bars with per-step events, both A/B sections and real melodies', () => {
  for (const id of TRACK_IDS) {
    const compiled = getCompiledTrack(id);
    const raw = TRACKS[id];
    assert.equal(compiled.id, id);
    assert.equal(compiled.bars, raw.bars);
    assert.ok(compiled.bars === 12 || compiled.bars === 16, `${id}: 12 or 16 bars`);
    assert.equal(compiled.loopSteps, raw.bars * 16);
    assert.equal(compiled.steps.length, compiled.loopSteps);
    assert.equal(compiled.chords.length, raw.bars);
    assert.ok(compiled.aBars >= 1 && compiled.aBars < compiled.bars, `${id}: A/B split sane`);
    for (let i = 0; i < compiled.loopSteps; i++) {
      const list = compiled.steps[i];
      assert.ok(Array.isArray(list));
      for (const ev of list) {
        assert.ok(EVENT_KINDS.includes(ev.kind), `${id}@${i}: unknown kind ${ev.kind}`);
        assert.ok(Number.isFinite(ev.at) && ev.at > -0.02 && ev.at < 0.2, `${id}@${i}: event offset ${ev.at} out of range`);
        if (ev.kind !== 'duck') {
          assert.ok(ev.gain > 0 && ev.gain <= EVENT_GAIN_CAPS[ev.kind], `${id}@${i}:${ev.kind} gain ${ev.gain} exceeds cap`);
        }
        if (ev.kind === 'bass') assert.ok(BASS_VOICES.includes(ev.voice), `${id}: bass voice ${ev.voice}`);
        if (ev.kind === 'lead') assert.ok(LEAD_VOICES.includes(ev.voice), `${id}: lead voice ${ev.voice}`);
        if (ev.kind === 'pad') assert.ok(PAD_VOICES.includes(ev.voice), `${id}: pad voice ${ev.voice}`);
        if (ev.kind === 'pluck') assert.ok(PLUCK_VOICES.includes(ev.voice), `${id}: pluck voice ${ev.voice}`);
        if (ev.kind === 'stab') assert.ok(STAB_VOICES.includes(ev.voice), `${id}: stab voice ${ev.voice}`);
      }
    }
    const st = compiled.stats;
    assert.ok(st.a.melody > 0 && st.b.melody > 0, `${id}: melody must appear in both A and B sections`);
    assert.ok(st.a.drums > 0 && st.b.drums > 0, `${id}: drums in A and B`);
    assert.ok(st.a.bass > 0 && st.b.bass > 0, `${id}: bass in A and B`);
    assert.ok(st.a.pads + (st.a.kinds.stab || 0) > 0, `${id}: harmony in A`);
    assert.ok(st.b.pads + (st.b.kinds.stab || 0) > 0, `${id}: harmony in B`);
    assert.notEqual(st.a.events, st.b.events, `${id}: B section must change the arrangement`);
  }
  assert.equal(getCompiledTrack('does-not-exist').id, 'harbor');
  assert.equal(getCompiledTrack('boss'), getCompiledTrack('boss'), 'compiled tracks are cached');
  assert.deepEqual(compileTrack(TRACKS.harbor), getCompiledTrack('harbor'), 'cached compile matches a fresh compile');
});

test('arrangements carry fills, transitions, textures and sidechain ducks', () => {
  const kindsOf = (id) => getCompiledTrack(id).stats;
  for (const id of TRACK_IDS) {
    const s = kindsOf(id);
    const all = { ...s.a.kinds };
    for (const [k, v] of Object.entries(s.b.kinds)) all[k] = (all[k] || 0) + v;
    assert.ok((all.swell || 0) > 0, `${id}: needs a riser/swell transition`);
    assert.ok((all.metal || 0) + (all.air || 0) + (all.crackle || 0) > 0, `${id}: needs a texture/marker`);
  }
  for (const id of ['sunset', 'toxic', 'void', 'cathedral', 'reactor', 'boss']) {
    const s = kindsOf(id);
    assert.ok((s.a.kinds.duck || 0) + (s.b.kinds.duck || 0) > 0, `${id}: sidechain duck events expected`);
  }
  assert.ok((kindsOf('sunset').a.kinds.tom || 0) + (kindsOf('sunset').b.kinds.tom || 0) > 0, 'sunset drum fill');
  assert.ok((kindsOf('boss').a.kinds.tom || 0) + (kindsOf('boss').b.kinds.tom || 0) > 0, 'boss drum fill');
  assert.ok((kindsOf('harbor').a.kinds.epiano || 0) > 0 && (kindsOf('harbor').b.kinds.bell || 0) > 0, 'harbor EP in A, vibes/bells in B');
  assert.ok((kindsOf('void').a.kinds.bell || 0) > 0 && (kindsOf('void').b.kinds.lead || 0) > 0, 'void bells in A, horn in B');
  assert.ok((kindsOf('toxic').a.kinds.bell || 0) > 0, 'toxic bleep motif');
  assert.ok((kindsOf('menu').b.kinds.lead || 0) > 0, 'menu chip melody in B');
  assert.ok((kindsOf('harbor').a.kinds.crackle || 0) > 0 && (kindsOf('menu').a.kinds.crackle || 0) > 0, 'vinyl crackle beds');
  assert.ok((kindsOf('void').a.kinds.air || 0) > 0, 'void air bed');
});

test('track sections have distinct A/B harmony and the six styles map onto the right songs', () => {
  const boss = getCompiledTrack('boss');
  const aRoots = boss.chords.slice(0, boss.aBars).map((c) => c.root);
  const bRoots = boss.chords.slice(boss.aBars).map((c) => c.root);
  assert.notDeepEqual(aRoots, bRoots, 'boss theme needs a contrasting B section');
  assert.equal(getCompiledTrack('harbor').swing > 0, true, 'harbor groove is swung');
  assert.equal(getCompiledTrack('void').bars, 12);
  assert.equal(getCompiledTrack('void').steps[0].some((e) => e.kind === 'air'), true);
  const expected = { harbor: 'A', sunset: 'B', cathedral: 'B', toxic: 'D', reactor: 'D', void: 'E', boss: 'F', menu: 'C' };
  for (const [id, style] of Object.entries(expected)) assert.equal(TRACKS[id].style, style, `${id} uses style ${style}`);
  assert.equal(TRACKS.menu.id, 'menu');
});

test('compileTrack reports bad data through validateTracks', () => {
  const broken = {
    ...TRACKS,
    harbor: { ...TRACKS.harbor, bpm: 400, progression: [[33, 'min7']] },
  };
  const errors = validateTracks(broken);
  assert.ok(errors.some((e) => e.includes('bpm')), 'bpm range flagged');
  assert.ok(errors.some((e) => e.includes('progression')), 'bad progression flagged');
  const badArranger = { ...TRACKS, sunset: { ...TRACKS.sunset, arrange: null } };
  assert.ok(validateTracks(badArranger).some((e) => e.includes('arranger')));
  const missing = validateTracks({});
  assert.ok(missing.length >= TRACK_IDS.length);
});

test('track compilation is deterministic at runtime (no Math.random, no fetch)', () => {
  const compiled = compileTrack(TRACKS.harbor);
  assert.deepEqual(compiled, compileTrack(TRACKS.harbor));
  assert.equal(/Math\.random/.test(source), false, 'audio must not call Math.random');
  assert.equal(/\bfetch\s*\(/.test(source), false, 'audio must not fetch assets');
  assert.equal(source.includes('</script'), false);
  assert.equal(/https?:\/\//.test(source), false, 'no external URLs in audio');
  assert.equal((source.match(/new AC\(\)/g) || []).length, 1, 'single AudioContext creation path');
  assert.equal(/AudioContext\s*\(/.test(source.replace(/window\.AudioContext/g, '')), false, 'no extra AudioContext construction');
});

test('Synth exposes every legacy SFX plus the v1.1 additions and transport methods', () => {
  const required = [
    'sfxChomp', 'sfxCrit', 'sfxPower', 'sfxFrenzyStart', 'sfxFrenzyEnd', 'sfxGhost', 'sfxFruit',
    'sfxDeath', 'sfxShield', 'sfxLevelClear', 'sfxExtraLife', 'sfxUpgrade', 'sfxReady', 'sfxGo',
    'sfxUI', 'sfxGhostExit', 'sfxModeShift', 'sfxGameOver', 'sfxArmor', 'sfxDash', 'sfxTeleport',
    'sfxBlast', 'sfxFever', 'sfxTimeBubble', 'sfxBossDefeated', 'sfxMazeGrow', 'sfxCycle',
    'sfxToken', 'sfxBuy', 'sfxCurse', 'sfxPact', 'sfxContract', 'sfxContractFail', 'sfxFreeze',
    'sfxEvolution', 'sfxSplit', 'sfxAscend', 'sfxAbility', 'sfxResume', 'sfxEvent', 'sfxLaser',
  ];
  for (const name of required) {
    assert.equal(typeof Synth.prototype[name], 'function', `missing ${name}`);
  }
  for (const name of ['setVolumes', 'setMusicEnabled', 'setTrack', 'setFrenzy', 'setPaused', 'startMusic', 'stopMusic', 'setMuted', 'toggleMuted']) {
    assert.equal(typeof Synth.prototype[name], 'function', `missing ${name}`);
  }
  for (const name of ['_kick', '_snare', '_clap', '_hat', '_shaker', '_rim', '_tom', '_metalHit',
    '_epiano', '_bell', '_bass', '_pad', '_pluck', '_lead', '_stab', '_drone', '_swell', '_crackle', '_air', '_duckAt']) {
    assert.equal(typeof Synth.prototype[name], 'function', `missing instrument ${name}`);
  }
});

test('Synth handles state without an AudioContext (Node-safe)', () => {
  const s = new Synth();
  assert.equal(s.ensure(), null);
  s.setMuted(true);
  assert.equal(s.toggleMuted(), false);
  assert.deepEqual(s.setVolumes({ music: 2, sfx: -1 }), { music: 1, sfx: 0 });
  assert.deepEqual(s.setVolumes({ music: 'x', sfx: 0.5 }), { music: 1, sfx: 0.5 });
  s.setPaused(true);
  s.setFrenzy(true);
  s.setMusicEnabled(false);
  assert.equal(s.musicEnabled, false);
  s.setTrack('boss');
  assert.equal(s.track.id, 'boss');
  s.setTrack('void', true);
  assert.equal(s.track.id, 'void');
  // Pending track equal to the immediate request still applies right away.
  s.musicOn = true;
  s.pendingTrack = getCompiledTrack('sunset');
  s.setTrack('sunset', true);
  assert.equal(s.track.id, 'sunset');
  assert.equal(s.pendingTrack, null);
  s.musicOn = false;
  s.setFrenzy(false);
  s.stopMusic();
  s._scheduler();
  // All SFX must no-op gracefully without a context.
  for (const name of ['sfxChomp', 'sfxCrit', 'sfxPower', 'sfxGhost', 'sfxUI', 'sfxToken', 'sfxAbility', 'sfxFrenzyStart', 'sfxBossDefeated', 'sfxResume', 'sfxEvent']) {
    assert.doesNotThrow(() => s[name](1));
  }
});

test('audio graph uses limiter, pump, compressor, dual delay, reverb, separate music/SFX gains', () => {
  for (const token of ['createDynamicsCompressor', 'musicPump', 'musicGain', 'musicComp', 'musicTrim', 'sfxBus', 'sfxGain',
    'createConvolver', 'createDelay', 'reverbIRs', 'delay2', 'pumpFloor']) {
    assert.ok(source.includes(token), `mixer should include ${token}`);
  }
  assert.ok(source.includes('this.musicPump.connect(this.musicGain)'), 'pump feeds music gain');
  assert.ok(source.includes('this.musicGain.connect(this.master)'), 'music gain feeds master');
  assert.ok(source.includes('this.master.connect(this.limiter)'), 'master feeds limiter');
  assert.ok(source.includes('this.limiter.connect(ctx.destination)'), 'limiter feeds destination');
  assert.ok(source.includes('this.sfxBus.connect(this.sfxGain)'), 'sfx bus feeds sfx gain');
  assert.ok(source.includes('this.sfxGain.connect(this.master)'), 'sfx gain feeds master');
  assert.ok(source.includes('setInterval(() => this._scheduler(), 25)'), 'look-ahead scheduler timer');
  assert.ok(source.includes('AUDIO_LIMITS.maxVoiceGain'));
  assert.ok(source.includes('this._duckAt(t, ev.depth, ev.rel)'), 'duck events drive the sidechain');
});

test('Synth switches tracks, applies mix metadata and frenzy layer without throwing (Node-safe)', () => {
  const s = new Synth();
  s.setFrenzy(true);
  s.setTrack('sunset', true);
  assert.equal(s.track.id, 'sunset');
  assert.equal(s.frenzy, true);
  s.startMusic('menu');
  assert.equal(s.musicOn, false, 'no AudioContext -> music does not start');
  assert.equal(typeof s._frenzyLayer, 'function');
  assert.equal(typeof s._applyTrackMix, 'function');
  assert.equal(typeof s._applyDelays, 'function');
  assert.ok(STYLES.F && EVENT_KINDS.includes('duck'));
});
