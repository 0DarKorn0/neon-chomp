// Zero-asset Web Audio soundtrack + sound effects. Everything is synthesised
// on the fly: a 4-bar synthwave loop (Am-F-C-G), punchy arcade SFX and an
// extra arp layer while Neon Frenzy is active.

const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

const PROGRESSION = [
  { root: 33, chord: [57, 60, 64], arp: [57, 60, 64, 69, 72, 69, 64, 60] }, // Am
  { root: 29, chord: [53, 57, 60], arp: [53, 57, 60, 65, 69, 65, 60, 57] }, // F
  { root: 36, chord: [60, 64, 67], arp: [60, 64, 67, 72, 76, 72, 67, 64] }, // C
  { root: 31, chord: [55, 59, 62], arp: [55, 59, 62, 67, 71, 67, 62, 59] }, // G
];

const BASS_PATTERN = [0, null, 0, 12, 0, null, 0, 12, 0, null, 0, 12, 0, 7, 0, 12];

const BPM = 112;
const STEP_DUR = 60 / BPM / 4;
const STEPS = 64;

export class Synth {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.delay = null;
    this.delayFeedback = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.musicOn = false;
    this.musicTimer = null;
    this.nextStepTime = 0;
    this.stepIndex = 0;
    this.frenzy = false;
    this._chompFlip = false;
    this._lastChompAt = 0;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      const ctx = new AC();
      this.ctx = ctx;

      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 22;
      comp.ratio.value = 5;
      comp.attack.value = 0.004;
      comp.release.value = 0.22;

      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = 0.56;
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = 0.9;

      this.musicBus.connect(comp);
      this.sfxBus.connect(comp);
      comp.connect(this.master);
      this.master.connect(ctx.destination);

      // Shared echo for the arpeggiator.
      this.delay = ctx.createDelay(0.9);
      this.delay.delayTime.value = STEP_DUR * 3;
      this.delayFeedback = ctx.createGain();
      this.delayFeedback.gain.value = 0.3;
      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 2400;
      const delayWet = ctx.createGain();
      delayWet.gain.value = 0.26;
      this.delay.connect(delayFilter);
      delayFilter.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delay);
      delayFilter.connect(delayWet);
      delayWet.connect(this.musicBus);

      // 1 second of white noise for drums / whooshes.
      const length = Math.floor(ctx.sampleRate * 1);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buffer;

      return ctx;
    } catch (err) {
      this.ctx = null;
      return null;
    }
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (this.master && this.ctx) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, now, 0.025);
    }
  }

  toggleMuted() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  // -------------------------------------------------------------------------
  // Music
  // -------------------------------------------------------------------------
  startMusic() {
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.musicOn) return;
    this.musicOn = true;
    this.stepIndex = 0;
    this.nextStepTime = ctx.currentTime + 0.08;
    this.musicTimer = setInterval(() => this._scheduler(), 25);
    this._scheduler();
  }

  stopMusic() {
    this.musicOn = false;
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  setFrenzy(active) {
    this.frenzy = !!active;
    if (this.delayFeedback && this.ctx) {
      this.delayFeedback.gain.setTargetAtTime(active ? 0.4 : 0.3, this.ctx.currentTime, 0.1);
    }
  }

  // Duck the music while paused / in help; the step scheduler keeps running so
  // resuming picks up the groove without a restart glitch.
  setPaused(paused) {
    this.paused = !!paused;
    if (this.musicBus && this.ctx) {
      const target = this.paused ? 0.1 : 0.56;
      this.musicBus.gain.setTargetAtTime(target, this.ctx.currentTime, 0.06);
    }
  }

  _scheduler() {
    if (!this.musicOn || !this.ctx) return;
    const ctx = this.ctx;
    if (this.nextStepTime < ctx.currentTime - 0.25) {
      this.nextStepTime = ctx.currentTime + 0.05;
    }
    while (this.nextStepTime < ctx.currentTime + 0.15) {
      this._scheduleStep(this.stepIndex, this.nextStepTime);
      this.stepIndex = (this.stepIndex + 1) % STEPS;
      this.nextStepTime += STEP_DUR;
    }
  }

  _scheduleStep(step, t) {
    const ctx = this.ctx;
    const bar = Math.floor(step / 16) % 4;
    const s = step % 16;
    const prog = PROGRESSION[bar];

    // --- Bass -------------------------------------------------------------
    const bassOffset = BASS_PATTERN[s];
    if (bassOffset !== null) {
      const freq = midiToFreq(prog.root + bassOffset);
      this._bass(freq, t, STEP_DUR * 0.92, bassOffset === 12 ? 0.11 : 0.135);
      if (this.frenzy && s % 4 === 2) {
        this._bass(freq * 2, t, STEP_DUR * 0.55, 0.038);
      }
    }

    // --- Pad (once per bar) ----------------------------------------------
    if (s === 0) {
      this._pad(prog.chord, t, STEP_DUR * 16);
    }

    // --- Arpeggio ---------------------------------------------------------
    const arpNote = prog.arp[s % 8];
    if (s % 2 === 0 || this.frenzy) {
      this._arp(midiToFreq(arpNote), t, this.frenzy ? 0.06 : 0.072, this.frenzy ? 0.05 : 0.042);
    }
    if (this.frenzy && s % 2 === 1) {
      this._arp(midiToFreq(arpNote + 12), t, 0.045, 0.035);
    }

    // --- Drums ------------------------------------------------------------
    if (s % 4 === 0) this._kick(t, s === 0 ? 0.5 : 0.44);
    if (s === 4 || s === 12) this._snare(t, 0.16);
    if (s % 2 === 1) this._hat(t, 0.035, 0.028);
    if (s % 4 === 2) this._hat(t, 0.045, 0.07);
    if (this.frenzy && s % 2 === 0) this._hat(t, 0.022, 0.02);

    // Subtle crash at the top of each 4-bar loop.
    if (step === 0) this._noiseSweep(t, 0.6, 9000, 5000, 0.045);
  }

  _bass(freq, t, dur, gain) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    const sub = ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = freq / 2;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 5;
    filter.frequency.setValueAtTime(this.frenzy ? 980 : 760, t);
    filter.frequency.exponentialRampToValueAtTime(190, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const subGain = ctx.createGain();
    subGain.gain.value = 0.35;
    osc.connect(filter);
    sub.connect(subGain);
    subGain.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus);
    osc.start(t);
    sub.start(t);
    osc.stop(t + dur + 0.02);
    sub.stop(t + dur + 0.02);
  }

  _pad(chord, t, dur) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.032, t + 0.25);
    g.gain.setValueAtTime(0.032, t + Math.max(0.26, dur - 0.35));
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 820;
    filter.Q.value = 0.8;
    filter.connect(g);
    g.connect(this.musicBus);
    for (const note of chord) {
      for (const detune of [-7, 7]) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = midiToFreq(note);
        osc.detune.value = detune;
        osc.connect(filter);
        osc.start(t);
        osc.stop(t + dur + 0.05);
      }
    }
  }

  _arp(freq, t, dur, gain) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const osc2 = ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.value = freq;
    const g2 = ctx.createGain();
    g2.gain.value = 0.18;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 3400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus);
    g.connect(this.delay);
    osc.start(t);
    osc2.start(t);
    osc.stop(t + dur + 0.02);
    osc2.stop(t + dur + 0.02);
  }

  _kick(t, gain) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.13);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(t);
    osc.stop(t + 0.22);
  }

  _noise(t, dur) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    return src;
  }

  _snare(t, gain) {
    const ctx = this.ctx;
    const src = this._noise(t, 0.16);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1400;
    const bp = ctx.createBiquadFilter();
    bp.type = 'peaking';
    bp.frequency.value = 2200;
    bp.gain.value = 8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    src.connect(hp);
    hp.connect(bp);
    bp.connect(g);
    g.connect(this.musicBus);
    src.start(t);
    src.stop(t + 0.16);

    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(190, t);
    body.frequency.exponentialRampToValueAtTime(120, t + 0.08);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(gain * 0.5, t);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    body.connect(bg);
    bg.connect(this.musicBus);
    body.start(t);
    body.stop(t + 0.1);
  }

  _hat(t, gain, decay) {
    const ctx = this.ctx;
    const src = this._noise(t, decay);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.musicBus);
    src.start(t);
    src.stop(t + decay + 0.01);
  }

  _noiseSweep(t, dur, f0, f1, gain) {
    const ctx = this.ctx;
    const src = this._noise(t, dur);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.9;
    filter.frequency.setValueAtTime(f0, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxBus);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  // -------------------------------------------------------------------------
  // SFX helpers
  // -------------------------------------------------------------------------
  _tone({
    type = 'sine',
    freq = 440,
    freqEnd = null,
    t = 0,
    dur = 0.12,
    gain = 0.12,
    attack = 0.005,
    dest = null,
    detune = 0,
  }) {
    const ctx = this.ctx;
    if (!ctx) return;
    const start = ctx.currentTime + t;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + dur);
    }
    osc.detune.value = detune;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g);
    g.connect(dest || this.sfxBus);
    osc.start(start);
    osc.stop(start + dur + 0.03);
  }

  _noiseBurst({ t = 0, dur = 0.15, gain = 0.1, f0 = 2000, f1 = 500, q = 0.9, type = 'bandpass' }) {
    const ctx = this.ctx;
    if (!ctx) return;
    const start = ctx.currentTime + t;
    const src = this._noise(start, dur);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(f0, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, f1), start + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(gain, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxBus);
    src.start(start);
    src.stop(start + dur + 0.02);
  }

  // -------------------------------------------------------------------------
  // Game SFX
  // -------------------------------------------------------------------------
  sfxChomp(power = false) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this._lastChompAt < 0.06) return;
    this._lastChompAt = now;
    this._chompFlip = !this._chompFlip;
    const base = this._chompFlip ? 185 : 142;
    this._tone({
      type: 'triangle',
      freq: base,
      freqEnd: base * 0.62,
      dur: 0.065,
      gain: 0.095,
      attack: 0.004,
    });
    if (power) {
      this._tone({ type: 'square', freq: 420, freqEnd: 640, dur: 0.09, gain: 0.04, t: 0.02 });
    }
  }

  sfxCrit() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._tone({ type: 'sine', freq: 1568, freqEnd: 2349, dur: 0.12, gain: 0.07 });
    this._tone({ type: 'triangle', freq: 2093, dur: 0.1, gain: 0.035, t: 0.04 });
  }

  sfxPower() {
    const ctx = this.ensure();
    if (!ctx) return;
    const notes = [392, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this._tone({ type: 'triangle', freq: f, dur: 0.16, gain: 0.085, t: i * 0.055 });
      this._tone({ type: 'square', freq: f * 2, dur: 0.08, gain: 0.022, t: i * 0.055 });
    });
    this._noiseBurst({ dur: 0.32, gain: 0.075, f0: 600, f1: 4200 });
  }

  sfxFrenzyStart() {
    const ctx = this.ensure();
    if (!ctx) return;
    // Huge riser + impact.
    this._tone({ type: 'sawtooth', freq: 70, freqEnd: 520, dur: 0.42, gain: 0.13, attack: 0.03 });
    this._tone({ type: 'sawtooth', freq: 140, freqEnd: 1040, dur: 0.42, gain: 0.06, attack: 0.03, detune: 12 });
    this._tone({ type: 'square', freq: 880, freqEnd: 1760, dur: 0.34, gain: 0.05, t: 0.1 });
    this._tone({ type: 'sine', freq: 130, freqEnd: 44, dur: 0.55, gain: 0.28, t: 0.38 });
    this._noiseBurst({ dur: 0.55, gain: 0.13, f0: 280, f1: 5200, q: 0.7 });
    [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568].forEach((f, i) => {
      this._tone({ type: 'triangle', freq: f, dur: 0.18, gain: 0.075, t: 0.42 + i * 0.055 });
    });
  }

  sfxFrenzyEnd() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._tone({ type: 'triangle', freq: 880, freqEnd: 220, dur: 0.32, gain: 0.075 });
    this._noiseBurst({ dur: 0.25, gain: 0.04, f0: 3000, f1: 400 });
  }

  sfxGhost(comboMultiplier = 1) {
    const ctx = this.ensure();
    if (!ctx) return;
    const tier = Math.max(0, Math.log2(Math.max(1, comboMultiplier)));
    const base = 320 * Math.pow(1.22, tier);
    this._tone({ type: 'square', freq: base, freqEnd: base * 2.2, dur: 0.16, gain: 0.085 });
    this._tone({ type: 'triangle', freq: base * 1.5, freqEnd: base * 3, dur: 0.2, gain: 0.07, t: 0.03 });
    this._tone({ type: 'sine', freq: base * 3, dur: 0.14, gain: 0.04, t: 0.09 });
  }

  sfxFruit() {
    const ctx = this.ensure();
    if (!ctx) return;
    [1046.5, 1318.5, 1568, 2093].forEach((f, i) => {
      this._tone({ type: 'sine', freq: f, dur: 0.18, gain: 0.085, t: i * 0.055 });
      this._tone({ type: 'triangle', freq: f * 1.5, dur: 0.09, gain: 0.025, t: i * 0.055 + 0.02 });
    });
  }

  sfxDeath() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._tone({ type: 'sawtooth', freq: 560, freqEnd: 62, dur: 0.85, gain: 0.13, attack: 0.01 });
    this._tone({ type: 'square', freq: 280, freqEnd: 40, dur: 0.85, gain: 0.06, t: 0.04 });
    this._noiseBurst({ dur: 0.7, gain: 0.09, f0: 1600, f1: 120 });
    this._tone({ type: 'triangle', freq: 880, freqEnd: 110, dur: 0.5, gain: 0.06, t: 0.1 });
  }

  sfxShield() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._tone({ type: 'sine', freq: 1318, freqEnd: 660, dur: 0.38, gain: 0.11 });
    this._tone({ type: 'triangle', freq: 1976, freqEnd: 990, dur: 0.28, gain: 0.06, t: 0.02 });
    this._noiseBurst({ dur: 0.25, gain: 0.09, f0: 4200, f1: 600, type: 'highpass' });
  }

  sfxLevelClear() {
    const ctx = this.ensure();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568, 2093];
    notes.forEach((f, i) => {
      this._tone({ type: 'triangle', freq: f, dur: 0.3, gain: 0.095, t: i * 0.085 });
      this._tone({ type: 'square', freq: f, dur: 0.15, gain: 0.026, t: i * 0.085 });
    });
    [261.63, 329.63, 392, 523.25].forEach((f) => {
      this._tone({ type: 'sawtooth', freq: f, dur: 1.0, gain: 0.03, attack: 0.06, t: 0.35 });
    });
  }

  sfxExtraLife() {
    const ctx = this.ensure();
    if (!ctx) return;
    [783.99, 1046.5, 1318.5, 1568, 2093].forEach((f, i) => {
      this._tone({ type: 'triangle', freq: f, dur: 0.2, gain: 0.09, t: i * 0.07 });
    });
  }

  sfxUpgrade() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._tone({ type: 'sine', freq: 659.25, dur: 0.25, gain: 0.09 });
    this._tone({ type: 'sine', freq: 987.77, dur: 0.32, gain: 0.08, t: 0.07 });
    this._tone({ type: 'triangle', freq: 1318.5, dur: 0.4, gain: 0.06, t: 0.14 });
    this._noiseBurst({ dur: 0.35, gain: 0.035, f0: 6000, f1: 9000, q: 0.6 });
  }

  sfxReady() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._tone({ type: 'triangle', freq: 392, dur: 0.16, gain: 0.075 });
    this._tone({ type: 'triangle', freq: 523.25, dur: 0.2, gain: 0.075, t: 0.13 });
  }

  sfxGo() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._tone({ type: 'square', freq: 659.25, freqEnd: 987.77, dur: 0.2, gain: 0.065 });
    this._tone({ type: 'triangle', freq: 1318.5, dur: 0.24, gain: 0.06, t: 0.02 });
  }

  sfxUI() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._tone({ type: 'triangle', freq: 720, freqEnd: 960, dur: 0.07, gain: 0.06 });
  }

  sfxGhostExit() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._tone({ type: 'sine', freq: 180, freqEnd: 260, dur: 0.12, gain: 0.04 });
  }

  sfxModeShift() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._tone({ type: 'sine', freq: 440, freqEnd: 330, dur: 0.18, gain: 0.045 });
  }

  sfxGameOver() {
    const ctx = this.ensure();
    if (!ctx) return;
    [392, 349.23, 329.63, 261.63].forEach((f, i) => {
      this._tone({ type: 'triangle', freq: f, dur: 0.45, gain: 0.09, t: i * 0.22 });
      this._tone({ type: 'sawtooth', freq: f / 2, dur: 0.5, gain: 0.045, t: i * 0.22 });
    });
  }

  // --- Post-overhaul SFX: bosses, elites, crystals, endless waves ----------
  sfxArmor() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._tone({ type: 'square', freq: 220, freqEnd: 110, dur: 0.14, gain: 0.075 });
    this._tone({ type: 'triangle', freq: 1320, freqEnd: 660, dur: 0.2, gain: 0.055, t: 0.02 });
    this._noiseBurst({ dur: 0.18, gain: 0.08, f0: 3200, f1: 700, type: 'highpass' });
  }

  sfxDash() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._tone({ type: 'sawtooth', freq: 180, freqEnd: 520, dur: 0.2, gain: 0.055 });
    this._noiseBurst({ dur: 0.22, gain: 0.055, f0: 600, f1: 2600 });
  }

  sfxTeleport() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._tone({ type: 'sine', freq: 880, freqEnd: 1760, dur: 0.16, gain: 0.05 });
    this._tone({ type: 'triangle', freq: 440, freqEnd: 220, dur: 0.2, gain: 0.045, t: 0.1 });
    this._noiseBurst({ dur: 0.2, gain: 0.04, f0: 1400, f1: 4200, q: 1.4 });
  }

  sfxBlast() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._tone({ type: 'sine', freq: 150, freqEnd: 45, dur: 0.4, gain: 0.2 });
    this._noiseBurst({ dur: 0.34, gain: 0.1, f0: 500, f1: 3600, q: 0.8 });
  }

  sfxFever() {
    const ctx = this.ensure();
    if (!ctx) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this._tone({ type: 'triangle', freq: f, dur: 0.2, gain: 0.075, t: i * 0.06 });
      this._tone({ type: 'sine', freq: f * 2, dur: 0.12, gain: 0.03, t: i * 0.06 + 0.02 });
    });
    this._noiseBurst({ dur: 0.35, gain: 0.045, f0: 5000, f1: 9000, q: 0.7 });
  }

  sfxTimeBubble() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._tone({ type: 'sine', freq: 1046.5, freqEnd: 392, dur: 0.5, gain: 0.08, attack: 0.03 });
    this._tone({ type: 'triangle', freq: 784, freqEnd: 294, dur: 0.6, gain: 0.05, attack: 0.04, t: 0.04 });
    this._noiseBurst({ dur: 0.42, gain: 0.035, f0: 5000, f1: 600, q: 0.5 });
  }

  sfxBossDefeated() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._tone({ type: 'sawtooth', freq: 110, freqEnd: 880, dur: 0.32, gain: 0.12, attack: 0.02 });
    this._tone({ type: 'sine', freq: 160, freqEnd: 40, dur: 0.65, gain: 0.26, t: 0.32 });
    this._noiseBurst({ dur: 0.6, gain: 0.14, f0: 300, f1: 5600, q: 0.7 });
    [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568].forEach((f, i) => {
      this._tone({ type: 'triangle', freq: f, dur: 0.22, gain: 0.085, t: 0.44 + i * 0.06 });
    });
  }

  sfxMazeGrow() {
    const ctx = this.ensure();
    if (!ctx) return;
    this._tone({ type: 'sawtooth', freq: 82, freqEnd: 329.63, dur: 0.55, gain: 0.08, attack: 0.04 });
    this._tone({ type: 'triangle', freq: 164, freqEnd: 659.25, dur: 0.55, gain: 0.055, attack: 0.04, t: 0.05 });
    this._noiseBurst({ dur: 0.5, gain: 0.055, f0: 400, f1: 3800, q: 0.8 });
  }

  sfxCycle() {
    const ctx = this.ensure();
    if (!ctx) return;
    [392, 523.25, 659.25, 783.99].forEach((f, i) => {
      this._tone({ type: 'square', freq: f, dur: 0.14, gain: 0.05, t: i * 0.07 });
      this._tone({ type: 'triangle', freq: f * 2, dur: 0.22, gain: 0.045, t: i * 0.07 + 0.02 });
    });
  }
}
