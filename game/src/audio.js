// Procedural Web Audio: wind that rises with speed, pentatonic guqin plucks for rings,
// a sword hum at full intent, and a low boom for splitting a mountain. No audio assets.
let AC = null, windGain = null, windFilter = null;
function ctx() {
  if (!AC) {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    const len = AC.sampleRate * 2, buf = AC.createBuffer(1, len, AC.sampleRate);
    const d = buf.getChannelData(0); let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
    const src = AC.createBufferSource(); src.buffer = buf; src.loop = true;
    windFilter = AC.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 500; windFilter.Q.value = 0.6;
    windGain = AC.createGain(); windGain.gain.value = 0;
    src.connect(windFilter).connect(windGain).connect(AC.destination); src.start();
  }
  if (AC.state === 'suspended') AC.resume();
  return AC;
}
export function wind(speed01, on) {
  if (!AC) return;
  windGain.gain.setTargetAtTime(on ? 0.02 + speed01 * 0.09 : 0, AC.currentTime, 0.2);
  windFilter.frequency.setTargetAtTime(380 + speed01 * 900, AC.currentTime, 0.2);
}
function tone(f, dur = 0.2, type = 'sine', gain = 0.08, slide = 0, delay = 0) {
  try {
    const ac = ctx(), t = ac.currentTime + delay;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(28, f + slide), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
  } catch {}
}
const PENTA = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3, 784, 880];
export const sfx = {
  start: () => { ctx(); [392, 523.3, 659.3].forEach((f, i) => tone(f, 0.3, 'triangle', 0.07, 0, i * 0.1)); },
  ring: combo => { const f = PENTA[Math.min(combo, PENTA.length - 1)];
    tone(f, 0.55, 'triangle', 0.1); tone(f * 2, 0.3, 'sine', 0.035); },
  orb: () => tone(1046, 0.16, 'sine', 0.045),
  graze: () => tone(1568, 0.12, 'sine', 0.04, 500),
  full: () => { tone(1318, 0.7, 'sine', 0.07); tone(1975, 0.7, 'sine', 0.04); },
  dash: () => tone(320, 0.3, 'triangle', 0.07, 900),
  split: () => { tone(72, 0.8, 'sine', 0.22, -34); tone(180, 0.4, 'sawtooth', 0.05, -120);
    [659.3, 784, 1046].forEach((f, i) => tone(f, 0.5, 'triangle', 0.08, 0, 0.06 + i * 0.07)); },
  hit: () => tone(130, 0.3, 'sawtooth', 0.09, -70),
  level: () => [523.3, 659.3, 784].forEach((f, i) => tone(f, 0.25, 'triangle', 0.07, 0, i * 0.09)),
};
