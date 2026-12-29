// Every sound is made here in code. No recordings.
let A = null, out = null, wet = null, volume = 0.8;
export function wake() {
  try {
    if (!A) {
      A = new AudioContext(); out = A.createGain(); out.gain.value = volume; const c = A.createDynamicsCompressor(); out.connect(c).connect(A.destination);
      const len = A.sampleRate * 1.8, b = A.createBuffer(2, len, A.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
      wet = A.createConvolver(); wet.buffer = b; const g = A.createGain(); g.gain.value = 0.32; wet.connect(g).connect(out); marsh();
    }
    A.resume();
  } catch { A = null; }
}
export const setVolume = (v) => { volume = v; if (out) out.gain.value = v; };
let hiss; const noise = () => { if (!hiss) { hiss = A.createBuffer(1, A.sampleRate * 2, A.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = A.createBufferSource(); s.buffer = hiss; s.loop = true; return s; };
function env(peak, a, d, t = A.currentTime) { const g = A.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); return g; }
function puff(type, f0, f1, peak, a, d, pan = 0, q = 0.8, late = 0, echo = 0.3) {
  if (!A) return; const t = A.currentTime + late, s = noise(), f = A.createBiquadFilter(), g = env(peak, a, d, t), p = A.createStereoPanner(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + a + d); p.pan.value = pan;
  s.connect(f).connect(g).connect(p); p.connect(out); if (echo) { const e = A.createGain(); e.gain.value = echo; p.connect(e).connect(wet); } s.start(t, Math.random()); s.stop(t + a + d + 0.05);
}
function tone(type, f0, f1, peak, a, d, late = 0, pan = 0, echo = 0.4) {
  if (!A) return; const t = A.currentTime + late, o = A.createOscillator(), g = env(peak, a, d, t), p = A.createStereoPanner(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + a + d); p.pan.value = pan; o.connect(g).connect(p); p.connect(out); const e = A.createGain(); e.gain.value = echo; p.connect(e).connect(wet); o.start(t); o.stop(t + a + d + 0.05);
}
function marsh() { // water and wind, with a few crickets
  const s = noise(), f = A.createBiquadFilter(), g = A.createGain(), l = A.createOscillator(), lg = A.createGain(); f.type = "lowpass"; f.frequency.value = 420; g.gain.value = 0.035; l.frequency.value = 0.13; lg.gain.value = 0.014; l.connect(lg).connect(g.gain); s.connect(f).connect(g).connect(out); s.start(); l.start();
  const chirp = () => { if (A.state === "running" && !document.hidden) { const p = Math.random() * 1.6 - 0.8; for (let i = 0; i < 3; i++) tone("sine", 4300, 4200, 0.007, 0.008, 0.035, i * 0.06, p, 0.2); } setTimeout(chirp, 700 + Math.random() * 2400); }; chirp();
}
export const sfx = {
  shot() { puff("lowpass", 5200, 180, 1.1, 0.001, 0.32, 0, 0.5, 0, 0.7); puff("highpass", 2500, 900, 0.35, 0.001, 0.06); tone("sine", 150, 38, 0.9, 0.001, 0.22, 0, 0, 0.2); puff("bandpass", 1900, 1300, 0.16, 0.004, 0.05, 0.1, 4, 0.36); puff("bandpass", 2600, 1700, 0.16, 0.004, 0.05, 0.1, 4, 0.46); },
  empty() { puff("bandpass", 3000, 2200, 0.3, 0.001, 0.04, 0, 5); },
  quack(pan = 0, high = 1) {
    if (!A) return; const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) { const t = A.currentTime + i * 0.17, o = A.createOscillator(), g = env(0.13, 0.012, 0.1, t), p = A.createStereoPanner(); o.type = "sawtooth"; o.frequency.setValueAtTime(300 * high, t); o.frequency.linearRampToValueAtTime(215 * high, t + 0.12); p.pan.value = pan;
      for (const [f, q, v] of [[1050, 7, 1], [2300, 9, 0.6]]) { const b = A.createBiquadFilter(), k = A.createGain(); b.type = "bandpass"; b.frequency.value = f * (0.95 + high * 0.05); b.Q.value = q; k.gain.value = v * 3; o.connect(b).connect(k).connect(g); }
      g.connect(p); p.connect(out); p.connect(wet); o.start(t); o.stop(t + 0.16); }
  },
  flap(pan) { puff("bandpass", 520, 240, 0.07, 0.015, 0.07, pan, 1.2, 0, 0.1); },
  hit(pan) { puff("bandpass", 900, 300, 0.5, 0.002, 0.12, pan, 1); tone("triangle", 880, 1320, 0.16, 0.004, 0.16, 0.02, pan); tone("triangle", 1320, 1760, 0.12, 0.004, 0.22, 0.1, pan); },
  splash(pan) { puff("lowpass", 2600, 300, 0.45, 0.005, 0.42, pan, 0.7, 0, 0.5); puff("bandpass", 1500, 3200, 0.12, 0.03, 0.35, pan, 1, 0.06); },
  cheer() { [0.15, 0.3, 0.42, 0.62].forEach((t, i) => tone("sine", 1500 + i * 160, 2300 + i * 120, 0.09, 0.012, 0.09, t, 0, 0.3)); for (let i = 0; i < 6; i++) puff("bandpass", 1500, 900, 0.1, 0.002, 0.04, 0, 1.5, 0.3 + i * 0.18); },
  aww() { tone("sine", 1250, 620, 0.09, 0.05, 0.4, 0.4); tone("sine", 980, 560, 0.06, 0.04, 0.3, 1.3); },
  click() { tone("sine", 700, 900, 0.08, 0.004, 0.06); },
  tune(name) { const n = { start: [392, 523, 659, 784], win: [523, 659, 784, 1047, 1319], over: [440, 392, 330, 262], perfect: [659, 784, 988, 1319, 1568, 1976] }[name]; n.forEach((f, i) => { tone("triangle", f, f, 0.13, 0.01, name === "over" ? 0.42 : 0.26, i * (name === "over" ? 0.2 : 0.11)); tone("sine", f / 2, f / 2, 0.08, 0.01, 0.3, i * (name === "over" ? 0.2 : 0.11)); }); },
};
