// Aiming maths: hand features, screen calibration, smoothing and the thumb trigger.
// No DOM and no camera in here, so it can be tested on its own.

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: (a.z || 0) - (b.z || 0) });
const len = (a) => Math.hypot(a.x, a.y, a.z || 0);
const flat = (p) => ({ x: p.x, y: p.y, z: 0 });
export const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
export const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((v) => (v - m) * (v - m)))); };
export const median = (a) => {
  const s = [...a].sort((p, q) => p - q), h = s.length >> 1;
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
};
const medianVec = (rows) => rows[0].map((_, i) => median(rows.map((r) => r[i])));

function distToSegment(p, a, b) {
  const ab = sub(b, a), ap = sub(p, a), L = ab.x * ab.x + ab.y * ab.y + ab.z * ab.z || 1e-9;
  const t = Math.max(0, Math.min(1, (ap.x * ab.x + ap.y * ab.y + ap.z * ab.z) / L));
  return len(sub(p, { x: a.x + ab.x * t, y: a.y + ab.y * t, z: a.z + ab.z * t }));
}

// Turn 21 landmarks into the few numbers we aim and shoot with.
// lm: image landmarks (0..1), world: landmarks in metres, aspect: video width / height.
export function readHand(lm, world, aspect) {
  const p = lm.map((q) => ({ x: (q.x - 0.5) * aspect, y: q.y - 0.5, z: 0 }));
  const k = [5, 9, 13, 17, 10, 14, 18]; // knuckles and curled fingers: averaging more points shakes less
  const hx = mean(k.map((i) => p[i].x)), hy = mean(k.map((i) => p[i].y));
  const tx = p[8].x * 0.6 + p[7].x * 0.4, ty = p[8].y * 0.6 + p[7].y * 0.4;
  const size = Math.max(len(sub(p[5], p[17])), 1e-4);
  const w = world || p, wsize = Math.max(len(sub(w[5], w[17])), 1e-5);
  return {
    // hand x/y, fingertip x/y, finger direction x/y (relative to hand size)
    f: [hx, hy, tx, ty, (tx - p[5].x) / size, (ty - p[5].y) / size],
    size,
    // Three ways to see how far the thumb is from the index finger. Calibration picks the clearest.
    thumb: [
      distToSegment(w[4], w[5], w[6]) / wsize,
      distToSegment(flat(p[4]), flat(p[5]), flat(p[6])) / size,
      len(sub(w[4], w[6])) / wsize,
    ],
  };
}

/* ---------- Steering: move your hand, the crosshair moves with it ---------- */

// The aim point sits on the hand, a third of the way from the knuckles to the fingertip, so both
// moving the hand and tilting the finger steer.
const MIX = 0.35;
export const aimPoint = (f) => [f[0] * (1 - MIX) + f[2] * MIX, f[1] * (1 - MIX) + f[3] * MIX];

// Frame-to-frame shake of a reading, ignoring slow drift.
const shake = (a) => a.length < 3 ? 0 : Math.sqrt(mean(a.slice(1).map((v, i) => (v - a[i]) ** 2)) / 2);

// Like a mouse in the air. Distances are measured in hand widths, so it works the same near or far
// from the camera. If you push past a screen edge, the middle point comes along, as when a mouse is
// lifted, so the crosshair answers at once when you come back and drift corrects itself.
export class Pointer {
  // still: a second or so of [{f, size}] with the hand held in a comfortable middle position.
  constructor(still, W, H) {
    const pts = still.map((s) => aimPoint(s.f));
    this.size = Math.max(0.05, Math.min(0.35, median(still.map((s) => s.size))));
    this.cx = median(pts.map((p) => p[0])); this.cy = median(pts.map((p) => p[1]));
    this.shake = Math.max(shake(pts.map((p) => p[0])), shake(pts.map((p) => p[1])));
    this.reach = 1.3; // hand widths from the middle of the screen to its left or right edge
    this.smooth = new Smoother(); this.resize(W, H);
  }
  resize(W, H) { this.W = W; this.H = H; }
  centre(f) { [this.cx, this.cy] = aimPoint(f); this.smooth.reset(); }
  // Returns the crosshair in pixels.
  step(f, t) {
    const { W, H } = this, [x, y] = aimPoint(f), g = 0.5 / (this.reach * this.size); // screen widths per camera unit
    this.smooth.noise = Math.min(0.012, this.shake * g);
    const p = this.smooth.step({ u: -(x - this.cx) * g, v: (y - this.cy) * g }, t); // the camera sees you mirrored
    const eu = p.u - Math.max(-0.5, Math.min(0.5, p.u)), lim = H / W / 2, ev = p.v - Math.max(-lim, Math.min(lim, p.v));
    if (eu || ev) { this.cx -= eu / g; this.cy += ev / g; this.smooth.shift(-eu, -ev); }
    return { x: (p.u - eu + 0.5) * W, y: (p.v - ev) * W + H / 2 };
  }
}

/* ---------- Smoothing: nearly still when you hold, quick when you swing ---------- */

export class Smoother {
  // steady: lower is calmer. quick: how fast it wakes up. noise: shake of the raw aim, from calibration.
  constructor(steady = 0.9, quick = 16) { this.steady = steady; this.quick = quick; this.noise = 0; this.s = null; }
  reset() { this.s = null; }
  shift(u, v) { const s = this.s; for (const k of ['u', 'pu', 'ou']) s[k] += u; for (const k of ['v', 'pv', 'ov']) s[k] += v; }
  step(p, t) {
    if (!this.s) { this.s = { u: p.u, v: p.v, pu: p.u, pv: p.v, ou: p.u, ov: p.v, du: 0, dv: 0, t }; return { u: p.u, v: p.v }; }
    const s = this.s, dt = Math.min(Math.max((t - s.t) / 1000, 1e-3), 0.2);
    const a = (cut) => 1 / (1 + 1 / (2 * Math.PI * cut * dt));
    s.du += a(1.5) * ((p.u - s.pu) / dt - s.du);
    s.dv += a(1.5) * ((p.v - s.pv) / dt - s.dv);
    s.pu = p.u; s.pv = p.v; s.t = t;
    // Only speed beyond what shaking alone would show counts as you moving.
    const speed = Math.max(0, Math.hypot(s.du, s.dv) - this.noise * 14);
    const k = a(this.steady + this.quick * speed);
    s.u += k * (p.u - s.u); s.v += k * (p.v - s.v);
    // A short leash: the crosshair rests until the smoothed aim has really gone somewhere.
    const slack = Math.min(0.006, 0.0015 + this.noise * 0.3), gu = s.u - s.ou, gv = s.v - s.ov, d = Math.hypot(gu, gv);
    if (d > slack) { s.ou += gu * (1 - slack / d); s.ov += gv * (1 - slack / d); }
    return { u: s.ou, v: s.ov };
  }
}

// Aim assist: near a target the crosshair leans toward its middle and moves more gently.
// Distances are in pixels. strength 0 is off.
export function assist(x, y, targets, r, strength = 0.5) {
  let best = null;
  for (const c of targets) { const d = Math.hypot(x - c.x, y - c.y); if (!best || d < best.d) best = { c, d }; }
  const R = r * 1.9;
  if (!best || best.d >= R || !strength) return { x, y };
  const k = 1 - strength * (1 - best.d / R);
  return { x: best.c.x + (x - best.c.x) * k, y: best.c.y + (y - best.c.y) * k };
}

/* ---------- Trigger: the thumb drops like a hammer ---------- */

// up, down: lists of `thumb` readings from the two practice poses. null if they look alike.
export function learnThumb(up, down) {
  let best = null;
  for (let i = 0; i < up[0].length; i++) {
    const a = up.map((r) => r[i]), b = down.map((r) => r[i]);
    const ua = median(a), db = median(b), gap = Math.abs(ua - db);
    const score = gap / (sd(a) + sd(b) + 0.04);
    if (gap > 0.15 && score > 2.5 && (!best || score > best.score)) best = { i, up: ua, down: db, score };
  }
  return best;
}

export class Trigger {
  constructor(thumb, fireAt = 0.4) {
    this.k = thumb; this.fireAt = fireAt; this.up = thumb.up;
    this.hist = []; this.reset();
  }
  reset() { this.armed = false; this.upSince = null; this.low = null; this.recent = []; this.last = -1e9; this.hist = []; }
  // 1 = thumb up, 0 = thumb down
  level(thumb) { return (thumb[this.k.i] - this.k.down) / (this.up - this.k.down); }
  // Returns null, or the time and samples of the aim from just before the thumb began to move.
  step(t, thumb, sample) {
    this.recent = [...(this.recent || []), thumb].slice(-3); // middle of three readings drops one-frame glitches
    thumb = thumb.map((_, i) => median(this.recent.map((q) => q[i])));
    const r = this.level(thumb), span = this.k.up - this.k.down;
    this.hist.push({ t, r, sample });
    while (this.hist.length && t - this.hist[0].t > 900) this.hist.shift();
    const rearm = Math.min(this.fireAt + 0.25, 0.85);
    this.dropping = this.armed && r < 0.8;
    if (r > rearm) {
      this.low = null;
      this.upSince ??= t;
      if (t - this.upSince >= 100 && t - this.last > 180) this.armed = true;
      // The thumbs-up pose drifts a little around the screen, so follow it slowly.
      const drift = this.up + 0.03 * (thumb[this.k.i] - this.up);
      if (Math.abs(drift - this.k.up) < Math.abs(span) * 0.25) this.up = drift;
      return null;
    }
    this.upSince = null;
    if (r > this.fireAt) { this.low = null; return null; }
    this.low ??= t;
    // A clear drop fires at once. A borderline one needs to last a moment, which filters out flicker.
    if (!this.armed || (t - this.low < 45 && r > this.fireAt - 0.15)) return null;
    this.armed = false; this.last = t;
    return this.lookBack(t);
  }
  lookBack(t) {
    const h = this.hist;
    let i = h.length - 1;
    while (i > 0 && h[i].r < 0.8 && t - h[i].t < 450) i--;
    const from = h[i].t;
    const before = h.filter((s) => s.t <= from && s.t >= from - 150).map((s) => s.sample);
    const still = h.filter((s) => s.t <= from && s.t >= from - 500).map((s) => s.sample);
    return { before: before.length ? before : [h[i].sample], still, movedFor: t - from };
  }
}

export const settle = medianVec;
