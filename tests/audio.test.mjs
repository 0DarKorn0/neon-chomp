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
  TRACKS,
  TRACK_IDS,
  chordBar,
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
    return `${t.bpm}|${t.progression.map((p) => p.join(':')).join(',')}`;
  }));
  assert.equal(signatures.size, TRACK_IDS.length, 'each track has its own tempo/harmony');
  const bpms = TRACK_IDS.map((id) => TRACKS[id].bpm);
  assert.equal(new Set(bpms).size >= 5, true, 'tracks vary meaningfully in tempo');
});

test('chordBar / parseSteps / compileLead / chord helpers behave', () => {
  const am7 = chordBar(33, 'min7');
  assert.equal(am7.root, 33);
  assert.deepEqual(am7.notes, [57, 60, 64, 67]);
  assert.deepEqual(CHORD_INTERVALS.maj9, [0, 4, 7, 11, 14]);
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
  assert.ok(AUDIO_LIMITS.master > 0.6 && AUDIO_LIMITS.master < 0.95);
  assert.ok(AUDIO_LIMITS.music >= 0.38 && AUDIO_LIMITS.music <= 0.45);
  assert.ok(AUDIO_LIMITS.sfx >= 0.7 && AUDIO_LIMITS.sfx <= 0.82);
  assert.ok(AUDIO_LIMITS.maxMelodyGain <= AUDIO_LIMITS.maxVoiceGain);
  assert.ok(AUDIO_LIMITS.pumpFloor >= 0.45 && AUDIO_LIMITS.pumpFloor < 0.8);
  assert.ok(DEFAULT_VOLUMES.music > 0 && DEFAULT_VOLUMES.music <= 1);
  assert.ok(DEFAULT_VOLUMES.sfx > 0 && DEFAULT_VOLUMES.sfx <= 1);
});

test('drum styles only use known instruments and 16-step patterns', () => {
  const known = new Set(['kick', 'snare', 'clap', 'hat', 'ohat', 'rim', 'perc', 'tom']);
  for (const [name, style] of Object.entries(DRUM_STYLES)) {
    for (const [inst, pat] of Object.entries(style)) {
      assert.ok(known.has(inst), `${name}: unknown drum ${inst}`);
      assert.equal(pat.length, 16, `${name}.${inst} must be 16 steps`);
      assert.match(pat, /^[xo.]+$/, `${name}.${inst} uses only x/o/.`);
    }
  }
});

test('compiled tracks expose 8 bars with both A and B sections and real melodies', () => {
  for (const id of TRACK_IDS) {
    const compiled = getCompiledTrack(id);
    assert.equal(compiled.id, id);
    assert.equal(compiled.bars.length, 8);
    assert.equal(compiled.loopSteps, 128);
    for (let i = 0; i < 8; i++) {
      const bar = compiled.bars[i];
      assert.equal(bar.bass.length, 16);
      assert.ok(bar.arp.length >= 1 && bar.arp.length <= 16);
      assert.ok(bar.bass.some((x) => typeof x === 'number'), `${id}[${i}] needs bass notes`);
      assert.ok(bar.chord.notes.length >= 3);
    }
    const aLead = compiled.bars.slice(0, 4).reduce((n, b) => n + b.lead.length, 0);
    const bLead = compiled.bars.slice(4).reduce((n, b) => n + b.lead.length, 0);
    assert.ok(aLead > 0 && bLead > 0, `${id}: melody must appear in both A and B sections`);
  }
  assert.equal(getCompiledTrack('does-not-exist').id, 'harbor');
  assert.equal(getCompiledTrack('boss'), getCompiledTrack('boss'), 'compiled tracks are cached');
});

test('track sections have distinct A/B energy or harmony', () => {
  const boss = getCompiledTrack('boss');
  const aRoots = boss.bars.slice(0, 4).map((b) => b.chord.root);
  const bRoots = boss.bars.slice(4).map((b) => b.chord.root);
  assert.notDeepEqual(aRoots, bRoots, 'boss theme needs a contrasting B section');
  const harbor = getCompiledTrack('harbor');
  assert.ok(harbor.swing > 0, 'harbor groove is swung');
  assert.equal(getCompiledTrack('void').bars[0].texture, 'drone');
  assert.equal(getCompiledTrack('toxic').bars[0].arpVoice, 'acid');
});

test('compileTrack reports bad data through validateTracks', () => {
  const broken = {
    ...TRACKS,
    harbor: { ...TRACKS.harbor, bpm: 400, progression: [[33, 'min7']] },
  };
  const errors = validateTracks(broken);
  assert.ok(errors.some((e) => e.includes('bpm')));
  assert.ok(errors.some((e) => e.includes('8 bars')));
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
});

test('Synth exposes every legacy SFX plus the v1.1 additions', () => {
  const required = [
    'sfxChomp', 'sfxCrit', 'sfxPower', 'sfxFrenzyStart', 'sfxFrenzyEnd', 'sfxGhost', 'sfxFruit',
    'sfxDeath', 'sfxShield', 'sfxLevelClear', 'sfxExtraLife', 'sfxUpgrade', 'sfxReady', 'sfxGo',
    'sfxUI', 'sfxGhostExit', 'sfxModeShift', 'sfxGameOver', 'sfxArmor', 'sfxDash', 'sfxTeleport',
    'sfxBlast', 'sfxFever', 'sfxTimeBubble', 'sfxBossDefeated', 'sfxMazeGrow', 'sfxCycle',
    'sfxToken', 'sfxBuy', 'sfxCurse', 'sfxPact', 'sfxContract', 'sfxContractFail', 'sfxFreeze',
    'sfxEvolution', 'sfxSplit', 'sfxAscend',
  ];
  for (const name of required) {
    assert.equal(typeof Synth.prototype[name], 'function', `missing ${name}`);
  }
  assert.equal(typeof Synth.prototype.setVolumes, 'function');
  assert.equal(typeof Synth.prototype.setMusicEnabled, 'function');
  assert.equal(typeof Synth.prototype.setTrack, 'function');
  assert.equal(typeof Synth.prototype.setFrenzy, 'function');
  assert.equal(typeof Synth.prototype.setPaused, 'function');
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
  s.stopMusic();
  s._scheduler();
  // All SFX must no-op gracefully without a context.
  for (const name of ['sfxChomp', 'sfxCrit', 'sfxPower', 'sfxGhost', 'sfxUI', 'sfxToken', 'sfxAbility']) {
    assert.doesNotThrow(() => s[name](1));
  }
});

test('audio graph uses limiter, pump, delay, reverb, separate music/SFX gains', () => {
  for (const token of ['createDynamicsCompressor', 'musicPump', 'musicGain', 'sfxBus', 'sfxGain', 'createConvolver', 'createDelay']) {
    assert.ok(source.includes(token), `mixer should include ${token}`);
  }
  assert.ok(source.includes('setInterval(() => this._scheduler(), 25)'), 'look-ahead scheduler timer');
  assert.ok(source.includes('AUDIO_LIMITS.maxVoiceGain'));
});
