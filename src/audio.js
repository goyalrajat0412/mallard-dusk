// Every sound and all the music is made here in code. No recordings, no samples.
const R = 44100, TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)], hz = (m) => 440 * 2 ** ((m - 69) / 12);

/* ---------- Baked sounds: worked out sample by sample while the game loads ---------- */

const bake = (secs, make, chans = 2) => { const n = Math.floor(secs * R), out = []; for (let c = 0; c < chans; c++) { const d = new Float32Array(n), f = make(c); for (let i = 0; i < n; i++) d[i] = f(i / R, i); out.push(d); } let top = 1e-6; for (const d of out) for (const v of d) top = Math.max(top, Math.abs(v)); for (const d of out) for (let i = 0; i < n; i++) d[i] *= Math.min(1, (n - i) / 400) / top; return out; };
const white = () => Math.random() * 2 - 1;
const low = () => { let y = 0; return (x, f) => (y += (1 - Math.exp((-TAU * f) / R)) * (x - y)); };
const ring = () => { let a = 0, b = 0; return (x, f, q) => { const w = (TAU * f) / R, r = Math.exp(-w / (2 * q)), y = x * (1 - r) + 2 * r * Math.cos(w) * a - r * r * b; b = a; a = y; return y; }; }; // a resonance
const grains = (n, len) => Array.from({ length: n }, () => ({ at: Math.random() ** 1.7 * len, f: rnd(380, 1500), up: rnd(4, 16), d: rnd(18, 60), g: rnd(0.15, 1) }));

const makers = {
  // Crack, blast, thump, then the tail rolling away
  shot: () => bake(1.5, () => { const a = low(), b = low(), c = low(); let ph = 0; return (t) => { const n = white(); ph += (TAU * (44 + 120 * Math.exp(-t * 26))) / R; return Math.tanh(2.3 * (n * Math.exp(-t * 130) * 0.9 + a(n, 700 + 6500 * Math.exp(-t * 28)) * Math.exp(-t * 15) * 1.5 + Math.sin(ph) * Math.exp(-t * 11) * 1.1)) + c(b(white(), 520), 700) * 2.4 * Math.exp(-t * 3.6) * Math.min(1, t * 12); }; }),
  clack: () => bake(0.12, () => { const a = ring(), b = ring(), c = ring(); return (t) => { const x = t < 0.0025 ? white() : 0; return a(x, 1750, 14) + b(x, 2900, 18) * 0.8 + c(x, 620, 7) * 1.4 + white() * 0.012 * Math.exp(-t * 50); }; }, 1),
  shell: () => bake(0.1, () => { const a = ring(), b = ring(); return (t) => { const x = t < 0.004 ? white() : t > 0.028 && t < 0.03 ? white() * 0.8 : 0; return a(x, 1050, 6) * 1.3 + b(x, 3900, 12) * 0.5; }; }, 1),
  // A quack: a buzzing reed through a beak that opens and closes
  quack: () => bake(0.21, () => { const a = ring(), b = ring(), c = ring(), s = rnd(0.94, 1.07); let ph = 0, wob = 0; return (t) => { const u = t / 0.21, open = Math.sin(Math.PI * Math.min(1, u * 1.12)) ** 0.7; wob += (white() - wob) * 0.02; ph = (ph + ((205 + 95 * open) * s * (1 + wob * 0.5)) / R) % 1; const x = ((ph < 0.18 ? 1 - ph / 0.09 : -1 + (ph - 0.18) * 1.2) + white() * 0.22) * open; return Math.tanh(1.6 * (a(x, 640 + 560 * open, 4.5) * 2.6 + b(x, 1750 + 500 * open, 7) * 2 + c(x, 3100, 8) * 0.8)); }; }, 1),
  whistle: () => bake(0.3, () => { let ph = 0; return (t) => { const k = t < 0.12 ? t / 0.12 : (t - 0.15) / 0.14, e = k > 0 && k < 1 ? Math.sin(Math.PI * k) ** 0.8 : 0; ph += (TAU * (2850 + 420 * Math.sin(Math.PI * Math.max(0, k)) + 60 * Math.sin(t * 260))) / R; return (Math.sin(ph) + 0.12 * Math.sin(ph * 2)) * e; }; }, 1),
  flap: () => bake(0.13, () => { const a = low(), b = low(); return (t) => { const e = Math.sin(Math.PI * Math.min(1, t / 0.12)) ** 2; return (a(white(), 900) - b(white(), 170) * 0.6) * e; }; }, 1),
  // Water: a slap, a spray and a crowd of bubbles
  splash: () => { const g = grains(46, 0.75); return bake(1.25, (c) => { const a = low(), b = low(); return (t) => { let y = a(white(), 300 + 5200 * Math.exp(-t * 7)) * Math.exp(-t * 6.5) * 1.1 * Math.min(1, t * 300) + b(white(), 160) * Math.exp(-t * 16) * 3; for (let i = c; i < g.length; i += 2) { const q = g[i], s = t - q.at; if (s > 0 && s < 0.16) y += Math.sin(TAU * q.f * s * (1 + q.up * s)) * Math.exp(-s * q.d) * q.g * 0.16; } return y; }; }); },
  puff: () => bake(0.3, () => { const a = low(), b = low(); return (t) => { const n = white(); return (a(n, 2600 * Math.exp(-t * 9) + 260) + b(n, 200)) * Math.exp(-t * 17) * Math.min(1, t * 500); }; }),
  clap: () => bake(0.12, () => { const a = ring(), b = ring(), f = rnd(900, 1250); return (t) => { const x = white() * (Math.exp(-t * 90) + (t > 0.011 ? 0.7 * Math.exp(-(t - 0.011) * 110) : 0)); return a(x, f, 1.6) + b(x, f * 2.3, 2) * 0.5; }; }, 1),
  thunder: () => bake(5.5, () => { const a = low(), b = low(); let g = 0; return (t) => { if (Math.random() < 9 / R) g = rnd(0.3, 1); g *= 1 - 1.6 / R; return b(a(white(), 260 * Math.exp(-t * 0.5) + 45), 320) * (0.35 + g) * Math.min(1, t * 2.4) * Math.exp(-t * 0.75); }; }),
  drop: () => bake(0.09, () => { const f = rnd(900, 2300); return (t) => Math.sin(TAU * f * t * (1 + t * 9)) * Math.exp(-t * 75); }, 1),
  frog: () => bake(0.42, () => { const a = ring(), b = ring(); return (t) => { const p = (t * 34) % 1, x = (p < 0.25 ? white() * 0.6 + 1 - p * 8 : 0) * Math.sin(Math.PI * Math.min(1, t / 0.42)); return a(x, 520 + 160 * t, 7) + b(x, 1350, 9) * 0.45; }; }, 1),
  bird: () => bake(0.75, () => { const notes = Array.from({ length: 5 }, (_, i) => [i * 0.13, rnd(2700, 4300), rnd(-900, 1100)]); let ph = 0; return (t) => { const n = notes[Math.min(4, Math.floor(t / 0.13))], s = (t - n[0]) / 0.1; ph += (TAU * (n[1] + n[2] * s)) / R; return s < 1 ? Math.sin(ph) * Math.sin(Math.PI * s) : 0; }; }, 1),
  shaker: () => bake(0.09, () => { const a = low(); return (t) => { const n = white(); return (n - a(n, 5200)) * Math.min(1, t * 90) * Math.exp(-t * 48); }; }, 1),
  drum: () => bake(0.5, () => { const a = low(); let ph = 0; return (t) => { ph += (TAU * (68 + 62 * Math.exp(-t * 34))) / R; return Math.sin(ph) * Math.exp(-t * 9) + a(white(), 1300) * Math.exp(-t * 75) * 0.7; }; }, 1),
  rim: () => bake(0.08, () => { const a = ring(), b = ring(); return (t) => { const x = t < 0.0015 ? white() : 0; return a(x, 830, 9) + b(x, 1720, 12) * 0.6; }; }, 1),
  hiss: () => bake(3, () => () => white()),
  room: () => bake(2.6, () => { const a = low(); return (t) => a(white(), 5200 * Math.exp(-t * 1.5) + 500) * (1 - t / 2.6) ** 3.4 * Math.min(1, t * 90); }),
};
// A plucked nylon string: a burst of noise going round and round a loop as long as the note, losing its edge each time.
function string(midi) {
  const n = R / hz(midi), size = Math.floor(n), loop = new Float32Array(size), soft = low(); let last = 0;
  for (let i = 0; i < size; i++) loop[i] = soft(white(), 3400); const pickAt = Math.floor(size * 0.18), raw = loop.slice(); for (let i = 0; i < size; i++) loop[i] = raw[i] - raw[(i + pickAt) % size] * 0.8;
  const body = ring(), air = ring(), keep = 0.9962 - Math.max(0, midi - 55) * 0.00006; let k = 0;
  return { rate: (size - 0.5) / n, // averaging with the next sample shortens the loop by half a sample
    data: bake(2.8, () => () => { const v = loop[k], nx = loop[(k + 1) % size]; loop[k] = (v + nx) * 0.5 * keep; k = (k + 1) % size; last += (v - last) * 0.75; return last + body(v, 205, 5) * 0.5 + air(v, 108, 4) * 0.5; }, 1) };
}

let ready = false; const raw = {}, takes = { shot: 3, quack: 5, clap: 3, splash: 3, drop: 4, bird: 3, flap: 2, frog: 2 }, strings = {}; let bakedAll = false;
export async function prepare() { // a few at a time, so the loading screen stays alive
  if (bakedAll) return; bakedAll = true;
  for (const k of Object.keys(makers)) { raw[k] = Array.from({ length: takes[k] || 1 }, makers[k]); await new Promise((r) => setTimeout(r)); }
  for (let m = 38; m <= 83; m += 3) { strings[m] = string(m); if (m % 2) await new Promise((r) => setTimeout(r)); }
  ready = true; if (globalThis.navigator?.userActivation?.hasBeenActive) wake(); // clicked while it was still loading
}

/* ---------- The desk ---------- */

let A = null, all, effects, tunes, nature, wet, wetT, duckG, tone_, volume = 0.8, musicVolume = 0.6; const buf = {};
const MIX = 0.62; // how far the music sits behind the action
const G = (v, to) => { const g = A.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
const loaded = (d, rate = R) => { const b = A.createBuffer(d.length, d[0].length, rate); d.forEach((x, i) => b.copyToChannel(x, i)); return b; };
export function setup(ctx) {
  A = ctx; const limit = A.createDynamicsCompressor(); limit.threshold.value = -9; limit.knee.value = 8; limit.ratio.value = 12; limit.attack.value = 0.002; limit.release.value = 0.16; limit.connect(A.destination);
  all = G(0.85, limit); effects = G(volume, all); nature = G(0.5, effects);
  for (const k in raw) buf[k] = raw[k].map((d) => loaded(d)); for (const m in strings) buf["s" + m] = loaded(strings[m].data);
  const room = A.createConvolver(); room.buffer = loaded(raw.room[0], A.sampleRate); // an echo must match the sound card's own rate, often 48000, or the browser refuses it
  wet = G(volume); wet.connect(room); wetT = G(musicVolume * MIX); wetT.connect(room); room.connect(G(0.5, all));
  tone_ = A.createBiquadFilter(); tone_.type = "lowpass"; tone_.frequency.value = 16000; tone_.Q.value = 0.4; tunes = G(musicVolume * MIX); duckG = G(1); tunes.connect(duckG).connect(tone_).connect(all);
  beds(); song.t = 0;
}
export function wake() {
  if (!ready) return;
  try { if (!A) { setup(new AudioContext({ latencyHint: "interactive" })); setInterval(() => { if (A.state === "running") schedule(A.currentTime + 0.35); }, 60); document.addEventListener("visibilitychange", () => (document.hidden ? A.suspend() : A.resume())); } A.resume(); } catch (e) { console.warn("No sound:", e); A = null; }
}
const glide = (p, v, s = 0.08) => p.setTargetAtTime(v, A.currentTime, s);
export const setVolume = (v) => { volume = v; if (A) { glide(effects.gain, v); glide(wet.gain, v); } };
export const setMusic = (v) => { musicVolume = v; if (A) { glide(tunes.gain, v * MIX); glide(wetT.gain, v * MIX); } };

function play(name, { at = A.currentTime, gain = 1, rate = 1, pan = 0, echo = 0.2, to = effects, cut = 0 } = {}) {
  const s = A.createBufferSource(), p = A.createStereoPanner(), g = G(gain); s.buffer = Array.isArray(buf[name]) ? pick(buf[name]) : buf[name]; s.playbackRate.value = rate; p.pan.value = Math.max(-1, Math.min(1, pan || 0));
  let o = s; if (cut) { const f = A.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = cut; s.connect(f); o = f; }
  o.connect(g).connect(p).connect(to); if (echo) p.connect(G(echo, to === tunes ? wetT : wet)); s.start(Math.max(at, A.currentTime)); return s;
}
// A simple oscillator note with a soft edge.
function note(type, f0, f1, peak, a, d, { at = A.currentTime, pan = 0, echo = 0.4, to = effects, vib = 0 } = {}) {
  at = Math.max(at, A.currentTime); const o = A.createOscillator(), g = G(0), p = A.createStereoPanner(); o.type = type; o.frequency.setValueAtTime(f0, at); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, at + a + d);
  if (vib) { const l = A.createOscillator(), lg = G(f0 * vib, o.frequency); l.frequency.value = 5.2; l.connect(lg); l.start(at); l.stop(at + a + d + 0.1); }
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + a); g.gain.setTargetAtTime(0, at + a, d / 4); p.pan.value = pan; o.connect(g).connect(p).connect(to); if (echo) p.connect(G(echo, to === tunes ? wetT : wet)); o.start(at); o.stop(at + a + d * 1.6 + 0.05);
}
const bell = (m, peak, d, o) => { note("sine", hz(m), hz(m), peak, 0.004, d, o); note("sine", hz(m) * 2.76, hz(m) * 2.76, peak * 0.28, 0.002, d * 0.35, o); note("sine", hz(m) * 5.4, hz(m) * 5.4, peak * 0.1, 0.001, d * 0.14, o); };
const dip = (to, secs) => { const g = duckG.gain, t = A.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(to, t, 0.02); g.setTargetAtTime(1, t + secs, 0.35); };

/* ---------- Music: one tune for each time of day ---------- */

// Each bar has a chord (bass note, then the notes for the fingers). Tunes are [beat, note, length in beats], eight bars long.
const SONGS = [
  { bpm: 88, key: 62, swing: 0.06, // golden hour, D major
    bars: [[38, 57, 62, 66, 69], [43, 59, 62, 66, 69], [47, 57, 62, 66, 69], [45, 57, 62, 64, 69], [43, 59, 62, 67, 71], [42, 57, 62, 66, 69], [40, 55, 59, 62, 67], [45, 55, 61, 64, 69]],
    lead: [[0, 69, 1.5], [1.5, 71, 0.5], [2, 74, 2], [5, 73, 0.5], [5.5, 71, 0.5], [6, 69, 2], [9, 66, 1], [10, 69, 1], [11, 71, 1], [12, 69, 3], [16, 74, 1.5], [17.5, 76, 0.5], [18, 78, 2], [20.5, 76, 0.5], [21, 74, 1], [22, 69, 2], [24.5, 71, 0.5], [25, 74, 1], [26, 71, 1], [27, 69, 1], [28, 67, 1], [29, 64, 3]] },
  { bpm: 80, key: 62, swing: 0.1, // dusk, B minor
    bars: [[47, 54, 59, 62, 66], [43, 55, 59, 62, 66], [40, 55, 59, 62, 67], [42, 54, 57, 61, 64], [43, 55, 59, 62, 69], [45, 57, 61, 64, 69], [47, 54, 59, 62, 66], [47, 57, 59, 62, 66]],
    lead: [[0, 66, 1], [1, 71, 2], [3.5, 69, 0.5], [4, 66, 2.5], [8, 67, 1], [9, 71, 1.5], [10.5, 74, 1.5], [12, 73, 2], [14, 69, 1.5], [16, 71, 1], [17, 74, 1], [18, 76, 1.5], [19.5, 74, 0.5], [20, 73, 1], [21, 69, 2.5], [24, 71, 3.5], [28.5, 66, 0.5], [29, 69, 0.5], [29.5, 71, 2]] },
  { bpm: 68, key: 67, swing: 0, // moonlight, E minor
    bars: [[40, 55, 59, 64, 66], [48, 55, 59, 64, 67], [45, 55, 60, 64, 67], [47, 54, 57, 62, 66], [40, 55, 59, 64, 71], [48, 55, 60, 64, 71], [42, 57, 60, 64, 69], [47, 54, 59, 63, 69]],
    lead: [[0, 71, 3], [4.5, 74, 0.5], [5, 71, 2], [8, 69, 1.5], [9.5, 67, 0.5], [10, 64, 2], [13, 66, 3], [16, 76, 3], [20.5, 74, 0.5], [21, 71, 2.5], [24, 72, 1.5], [25.5, 71, 0.5], [26, 69, 2], [29, 71, 3]] },
];
const PICK = [0, 2, 3, 2, 4, 2, 3, 1], song = { t: 0, step: 0, now: 0, want: 0, heat: 0, lap: 0, weather: "clear" };
export const music = {
  scene(mood, weather) { song.want = mood; if (weather) song.weather = weather; },
  heat(v) { song.heat = v; }, // 0 resting, 1 ducks in the air, 2 later rounds
  slow(on) { if (!A) return; const t = A.currentTime; tone_.frequency.cancelScheduledValues(t); tone_.frequency.setTargetAtTime(on ? 420 : 16000, t, on ? 0.12 : 0.5); if (on) { note("sine", 70, 42, 0.5, 0.25, 1.9, { echo: 0.5 }); play("puff", { gain: 0.5, rate: 0.22, echo: 0.8 }); } },
  hush(on) { if (A) glide(tone_.frequency, on ? 700 : 16000, 0.2); },
};
const near = (m) => { const b = 38 + Math.round((m - 38) / 3) * 3; return Math.min(83, b); };
const pluck = (m, at, gain, pan = 0, to = tunes) => { const b = near(m); play("s" + b, { at, gain, rate: 2 ** ((m - b) / 12) * strings[b].rate, pan, echo: 0.22, to }); };
function flute(m, at, len, gain) { // breathy pipe
  const d = len * 0.95; for (const [k, g] of [[1, 1], [2, 0.16], [3, 0.05]]) { const o = A.createOscillator(), e = G(0), l = A.createOscillator(), lg = G(0, o.frequency), f = hz(m) * k; o.frequency.setValueAtTime(f * 0.985, at); o.frequency.setTargetAtTime(f, at, 0.03); l.frequency.value = 4.8; l.connect(lg); lg.gain.setValueAtTime(0, at); lg.gain.linearRampToValueAtTime(f * 0.006, at + Math.min(0.6, d)); e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(gain * g, at + 0.07); e.gain.setTargetAtTime(0, at + d, 0.09); o.connect(e); e.connect(tunes); e.connect(G(0.5, wetT)); for (const x of [o, l]) { x.start(at); x.stop(at + d + 0.6); } }
  const n = A.createBufferSource(), b = A.createBiquadFilter(), e = G(0, tunes); n.buffer = buf.hiss[0]; b.type = "bandpass"; b.frequency.value = hz(m) * 2; b.Q.value = 3; e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(gain * 0.22, at + 0.04); e.gain.setTargetAtTime(gain * 0.05, at + 0.05, 0.06); e.gain.setTargetAtTime(0, at + d, 0.06); n.connect(b).connect(e); n.start(at, Math.random() * 2); n.stop(at + d + 0.4);
}
function pad(notes, at, len, gain, to = tunes) {
  const f = A.createBiquadFilter(), e = G(0); f.type = "lowpass"; f.Q.value = 0.6; f.frequency.setValueAtTime(420, at); f.frequency.linearRampToValueAtTime(950, at + len * 0.5); f.frequency.linearRampToValueAtTime(420, at + len + 0.8); e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(gain, at + len * 0.4); e.gain.setTargetAtTime(0, at + len * 0.9, 0.5); f.connect(e); e.connect(to); e.connect(G(0.55, to === tunes ? wetT : wet));
  notes.forEach((m, i) => [-6, 7].forEach((c) => { const o = A.createOscillator(), p = A.createStereoPanner(); o.type = "sawtooth"; o.frequency.value = hz(m); o.detune.value = c + i; p.pan.value = c / 12; o.connect(p).connect(f); o.start(at); o.stop(at + len + 2.4); }));
}
function step(at) { // one eighth note
  const S = SONGS[song.now], n = song.step % 64, bar = n >> 3, e = n & 7, beat = 60 / S.bpm, c = S.bars[bar], h = song.heat, moon = song.now === 2, feel = () => rnd(-0.006, 0.008), odd = song.lap % 4;
  if (e === 0) pad([c[1], c[2], c[3], c[4]], at, beat * 4, moon ? 0.05 : 0.036);
  const chosen = PICK[e]; if (h > 0 || moon ? !(moon && h === 0 && e % 2) : e !== 7 && !(e === 1 && bar % 2)) pluck(chosen ? c[chosen] + (e === 4 && odd === 2 ? 12 : 0) : c[0] + (c[0] < 40 ? 12 : 0), at + feel(), (e % 4 ? 0.2 : 0.3) * (h ? 1 : 0.85) * rnd(0.85, 1.1), chosen ? (chosen - 2.5) * 0.18 : 0);
  if (h > 0) {
    if (e === 0 || e === 3 || (e === 6 && h > 1)) { const m = e === 6 ? c[0] + 7 : c[0]; note("triangle", hz(m), hz(m), e ? 0.16 : 0.24, 0.012, beat * (e ? 0.9 : 1.6), { at, to: tunes, echo: 0.04 }); note("sine", hz(m), hz(m), e ? 0.12 : 0.2, 0.01, beat * 1.4, { at, to: tunes, echo: 0 }); }
    if (e === 0 || e === 5 || (h > 1 && e === 3)) play("drum", { at: at + feel(), gain: e ? 0.22 : 0.36, rate: e === 5 ? 1.35 : 1, to: tunes, echo: 0.08 });
    play("shaker", { at: at + feel(), gain: (e % 2 ? 0.05 : 0.085) * (moon ? 0.6 : 1), pan: 0.3, to: tunes, echo: 0.05 }); if (h > 1) play("shaker", { at: at + beat / 4, gain: 0.035, rate: 1.2, pan: -0.3, to: tunes, echo: 0.05 });
    if (e === 4 && !moon) play("rim", { at: at + feel(), gain: 0.13, pan: -0.15, to: tunes, echo: 0.3 });
  }
  // The tune comes and goes: two laps on, one lap off, and it moves between the pipe and the strings.
  if (odd !== 3) for (const [b, m, len] of S.lead) if (Math.round(b * 2) === n) { if (moon) bell(m + 12, 0.075, 2.4, { at, to: tunes, echo: 0.7, pan: 0.15 }); else if (odd === 1) { pluck(m, at, 0.36, 0.2); pluck(m + 12, at + 0.012, 0.12, 0.25); } else flute(m, at + 0.01, len * beat, 0.085); if (moon && odd === 2) flute(m, at + 0.02, len * beat, 0.04); }
}
export function schedule(until) {
  if (!song.t || song.t < A.currentTime - 0.5) song.t = A.currentTime + 0.1;
  while (song.t < until) {
    const S = SONGS[song.now], half = 30 / S.bpm; if (song.step % 16 === 0 && song.want !== song.now) { song.now = song.want; song.step = 0; song.lap = 0; continue; } // change tune on a bar line
    step(song.t + (song.step % 2 ? half * S.swing : 0)); song.t += half; song.step++; if (song.step % 64 === 0) song.lap++;
  }
  outdoors(until);
}

/* ---------- The marsh ---------- */

let wind, shower, next = 0, rumble = 0;
function beds() {
  const loop = (cutLow, cutHigh, gain) => { const s = A.createBufferSource(), a = A.createBiquadFilter(), b = A.createBiquadFilter(), g = G(gain, nature); s.buffer = buf.hiss[0]; s.loop = true; a.type = "highpass"; a.frequency.value = cutLow; b.type = "lowpass"; b.frequency.value = cutHigh; s.connect(a).connect(b).connect(g); s.start(0, Math.random() * 2); return g; };
  wind = loop(90, 430, 0.13); const l = A.createOscillator(), lg = G(0.055, wind.gain); l.frequency.value = 0.11; l.connect(lg); l.start(); shower = [loop(900, 6500, 0), loop(200, 900, 0)];
}
function outdoors(until) { // small life: birds at sunset, crickets at dusk, frogs by moonlight, drops and thunder in rain
  if (!next) { next = A.currentTime + 1; rumble = A.currentTime + 5; }
  while (next < until) {
    const at = next, pan = rnd(-0.9, 0.9), wetDay = song.weather === "rain"; next += wetDay ? rnd(0.05, 0.3) : rnd(0.8, 3);
    if (wetDay) play("drop", { at, gain: rnd(0.03, 0.12), rate: rnd(0.7, 1.5), pan, echo: 0.3, to: nature });
    else if (song.now === 0) play("bird", { at, gain: rnd(0.02, 0.07), rate: rnd(0.75, 1.15), pan, echo: 0.9, to: nature });
    else if (song.now === 1 || Math.random() < 0.4) for (let i = 0; i < 4; i++) note("sine", 4250, 4150, 0.018, 0.006, 0.05, { at: at + i * 0.062, pan, echo: 0.2, to: nature });
    else for (let i = 0, k = pick([1, 2, 2, 3]), r = rnd(0.8, 1.15); i < k; i++) play("frog", { at: at + i * 0.5, gain: rnd(0.06, 0.16), rate: r, pan, echo: 0.6, to: nature });
  }
  if (song.weather === "rain" && rumble < until) { play("thunder", { at: rumble, gain: rnd(0.35, 0.7), rate: rnd(0.75, 1.1), pan: rnd(-0.6, 0.6), echo: 0.5 }); rumble += rnd(12, 26); } else if (song.weather !== "rain") rumble = until + rnd(3, 6);
}

/* ---------- Things that happen ---------- */

const LADDER = [0, 4, 7, 9, 12, 16, 19, 21, 24]; // a streak climbs the scale
const key = () => SONGS[song.now].key, on = (f) => (...a) => { if (A) f(...a); };
const RAW = {
  shot(pan = 0) { const t = A.currentTime, r = rnd(0.94, 1.07); play("shot", { gain: 0.95, rate: r, pan: pan * 0.4, echo: 0.55 }); play("shot", { at: t + 0.31, gain: 0.13, rate: r * 0.82, pan: -0.6, cut: 900, echo: 0.8 }); play("shot", { at: t + 0.55, gain: 0.07, rate: r * 0.75, pan: 0.6, cut: 600, echo: 0.9 }); dip(0.35, 0.12); },
  reload() { const t = A.currentTime; for (let i = 0; i < 2; i++) play("shell", { at: t + i * 0.1, gain: 0.5, rate: rnd(0.95, 1.1), pan: 0.1 }); play("clack", { at: t + 0.24, gain: 0.75, rate: 0.8 }); play("clack", { at: t + 0.36, gain: 0.95, rate: 1.05 }); },
  empty() { play("clack", { gain: 0.95, rate: 1.7, echo: 0.05 }); },
  quack(pan, kind = "mallard") {
    const t = A.currentTime; if (kind === "teal") { play("whistle", { gain: 0.16, rate: rnd(0.92, 1.05), pan, echo: 0.5 }); return; }
    const n = pick([1, 2, 2, 3, 4]), r = (kind === "golden" ? 1.25 : 1) * rnd(0.93, 1.06); for (let i = 0; i < n; i++) play("quack", { at: t + i * rnd(0.17, 0.2), gain: 0.21 * 0.86 ** i, rate: r * 0.985 ** i, pan, echo: 0.4 });
  },
  flap(pan) { play("flap", { gain: 0.17, rate: rnd(0.85, 1.2), pan, echo: 0.1 }); },
  hit(pan, streak = 1, rare = false) { play("puff", { gain: 0.75, rate: rnd(0.95, 1.1), pan, echo: 0.2 }); play("quack", { at: A.currentTime + 0.03, gain: 0.3, rate: 1.4, pan, echo: 0.3 }); const m = key() + 12 + LADDER[Math.min(streak - 1, 8)], at = A.currentTime + 0.03; bell(m, 0.2, 0.7, { at, pan, echo: 0.5 }); bell(m + 7, 0.12, 0.8, { at: at + 0.08, pan, echo: 0.5 }); if (rare) [12, 16, 19, 24].forEach((k, i) => bell(key() + 12 + k, 0.11, 1, { at: at + 0.18 + i * 0.07, pan, echo: 0.8 })); },
  splash(pan, size = 1) { play("splash", { gain: 0.62 * size, rate: rnd(0.9, 1.1) / Math.sqrt(size), pan, echo: 0.35 }); },
  tick(pan) { play("rim", { gain: 0.16, rate: 2.1, pan, echo: 0.1 }); },
  boing(pan) { play("clack", { gain: 0.6, rate: 0.6, pan }); note("triangle", 520, 95, 0.34, 0.004, 0.55, { pan, vib: 0.09 }); note("triangle", 140, 610, 0.2, 0.004, 0.4, { at: A.currentTime + 0.14, pan, vib: 0.07 }); for (let i = 0; i < 5; i++) play("rim", { at: A.currentTime + 0.25 + i * rnd(0.07, 0.12), gain: 0.25 * 0.75 ** i, rate: rnd(1.2, 2.4), pan }); },
  silver(pan) { [0, 4, 7, 11, 14, 19].forEach((k, i) => bell(key() + 24 + k, 0.075, 1.1, { at: A.currentTime + i * 0.055, pan, echo: 0.9 })); },
  cheer() { const t = A.currentTime; for (let i = 0; i < 5; i++) note("sine", rnd(1700, 2100), rnd(2700, 3200), 0.11, 0.015, 0.1, { at: t + 0.15 + i * rnd(0.14, 0.2), echo: 0.3, vib: 0.03 }); for (let i = 0; i < 9; i++) play("clap", { at: t + 0.3 + i * 0.185, gain: 0.5, rate: rnd(0.95, 1.1), echo: 0.3 }); },
  aww() { const t = A.currentTime; note("sine", 1350, 760, 0.09, 0.06, 0.5, { at: t + 0.4, vib: 0.03 }); note("sine", 1050, 620, 0.065, 0.05, 0.4, { at: t + 1.3, vib: 0.03 }); },
  click() { play("rim", { gain: 0.75, rate: 1.15, echo: 0.1 }); bell(key() + 24, 0.05, 0.25, { echo: 0.2 }); },
  tune(name) { const k = key(), t = A.currentTime + 0.02, [notes, gap, len] = { start: [[0, 7, 12, 16], 0.12, 0.9], win: [[7, 12, 16, 19, 24], 0.11, 1], perfect: [[0, 4, 7, 12, 16, 19, 24, 28], 0.09, 1.4], over: [[12, 9, 5, 4, 0], 0.24, 1.2] }[name]; dip(0.45, notes.length * gap + 0.4); notes.forEach((n, i) => { pluck(k + n, t + i * gap, name === "over" ? 0.5 : 0.36, 0, effects); if (name !== "over") bell(k + 12 + n, 0.09, len, { at: t + i * gap, echo: 0.6 }); }); pad([k - 12, k - 5, k, k + 4], t + (notes.length - 1) * gap, 1.6, 0.035, effects); },
  rain(v) { shower.forEach((g, i) => g.gain.setTargetAtTime(v ? [0.2, 0.16][i] : 0, A.currentTime, 1.3)); },
};
export const sfx = Object.fromEntries(Object.entries(RAW).map(([k, f]) => [k, on(f)]));
