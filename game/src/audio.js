// Procedural Web Audio for Swordflight: wind, pentatonic ring chimes,
// a metallic sword shing and a low mountain-split boom. No audio files.
export class GameAudio {
  constructor() {
    this.ctx = null;
    this.windGain = null;
    this.windFilter = null;
    this.noteIndex = 0;
  }

  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(ctx.destination);

    // Looping filtered noise = wind. Gain/filter follow airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28; // soften into a whoosh
      data[i] = last * 1.8;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 480;
    this.windFilter.Q.value = 0.55;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.0;
    src.connect(this.windFilter).connect(this.windGain).connect(this.master);
    src.start();
  }

  setWind(speed01, dashing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const gain = 0.03 + speed01 * 0.13 + (dashing ? 0.1 : 0);
    this.windGain.gain.setTargetAtTime(gain, t, 0.12);
    this.windFilter.frequency.setTargetAtTime(360 + speed01 * 900 + (dashing ? 700 : 0), t, 0.12);
  }

  tone(freq, { type = 'sine', dur = 0.5, gain = 0.16, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  // Gong-diao pentatonic ladder, climbing with the combo.
  ring(combo = 1) {
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
    const i = Math.min(scale.length - 1, (combo - 1) % scale.length);
    const f = scale[i];
    this.tone(f, { type: 'sine', dur: 0.85, gain: 0.2 });
    this.tone(f * 2, { type: 'sine', dur: 0.45, gain: 0.06 });
    this.tone(f * 3.01, { type: 'triangle', dur: 0.25, gain: 0.03 });
  }

  orb() {
    this.tone(1318.51, { dur: 0.35, gain: 0.1 });
    this.tone(1760, { dur: 0.4, gain: 0.07, delay: 0.06 });
  }

  nearMiss() {
    this.tone(1567.98, { type: 'triangle', dur: 0.22, gain: 0.07, slideTo: 2093 });
  }

  // Bright metallic partials sweeping up: the satisfying shing.
  shing() {
    if (!this.ctx) return;
    for (const [mult, gain] of [[1, 0.14], [2.76, 0.08], [5.4, 0.05], [8.9, 0.025]]) {
      this.tone(1180 * mult, { type: 'sine', dur: 0.7, gain, slideTo: 1180 * mult * 1.5 });
    }
  }

  dash() {
    this.tone(220, { type: 'sawtooth', dur: 0.35, gain: 0.035, slideTo: 660 });
    this.shing();
  }

  thud() {
    this.tone(92, { type: 'sine', dur: 0.32, gain: 0.3, slideTo: 48 });
    this.tone(180, { type: 'triangle', dur: 0.16, gain: 0.12, slideTo: 90 });
  }

  // Sub drop + rock noise burst when the mountain splits.
  splitBoom() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    this.tone(64, { type: 'sine', dur: 1.4, gain: 0.5, slideTo: 30 });
    this.tone(128, { type: 'triangle', dur: 0.9, gain: 0.22, slideTo: 55 });
    const len = ctx.sampleRate * 0.9;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(160, ctx.currentTime + 0.85);
    const g = ctx.createGain();
    g.gain.value = 0.55;
    src.connect(filter).connect(g).connect(this.master);
    src.start();
    this.shing();
  }

  fanfare() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      this.tone(f, { dur: 0.8, gain: 0.14, delay: i * 0.13 }));
  }
}
