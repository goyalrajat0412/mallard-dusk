// Ducks, built feather by feather. They face -z and are about 1.2 units long.
import * as THREE from "three";
import { loft, feather, join, paintAll } from "./shapes.js";

export const KINDS = {
  mallard: { points: 100, speed: 1, head: "#0b6b45", ring: "#f4f1e6", breast: "#5d2f1c", flank: "#b9b3a6", back: "#6f6256", rump: "#17181c", bill: "#e8b62c", cover: "#8d8073", flight: "#5b5048", patch: "#2b4fd0", sheen: 1, glow: 0 },
  teal: { points: 200, speed: 1.28, head: "#8a3a1c", ring: "#d8c08a", breast: "#c9a67a", flank: "#8f9aa3", back: "#59646e", rump: "#22252b", bill: "#2d3036", cover: "#6c8fa8", flight: "#3d444c", patch: "#12a36c", sheen: 0.6, glow: 0 },
  golden: { points: 1000, speed: 1.55, head: "#ffb400", ring: "#fff3c4", breast: "#e08a00", flank: "#ffb81c", back: "#d98a06", rump: "#b86a00", bill: "#ff7a1a", cover: "#ffae12", flight: "#c97700", patch: "#fff0b0", sheen: 1, glow: 0.28 },
  silver: { points: 2500, speed: 2.05, head: "#dfe9f7", ring: "#8fb4e8", breast: "#c3d2ea", flank: "#e8f0fb", back: "#a9bcd8", rump: "#7f93b5", bill: "#54688c", cover: "#cfdcf0", flight: "#93a8cc", patch: "#5fd0ff", sheen: 1, glow: 0.4 },
  // A wind-up toy. Not a duck: don't shoot it.
  decoy: { points: -500, speed: 0.85, head: "#c22a1c", ring: "#fff6e2", breast: "#fff6e2", flank: "#c22a1c", back: "#c22a1c", rump: "#fff6e2", bill: "#e9b13c", cover: "#fff6e2", flight: "#c22a1c", patch: "#c22a1c", sheen: 0, glow: 0, toy: true },
};

const speck = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5; return s - Math.floor(s); };

function bodyGeo(k) {
  const c = new THREE.Color(), d = new THREE.Color();
  const body = loft([
    [0, 0.09, 0.66, 0.012, 0.008], [0, 0.07, 0.52, 0.085, 0.045], [0, 0.03, 0.34, 0.15, 0.12], [0, -0.01, 0.1, 0.205, 0.185], [0, -0.02, -0.14, 0.212, 0.2],
    [0, 0.02, -0.32, 0.165, 0.165], [0, 0.085, -0.45, 0.1, 0.105], [0, 0.14, -0.57, 0.077, 0.08], [0, 0.175, -0.68, 0.093, 0.098], [0, 0.178, -0.77, 0.083, 0.082], [0, 0.155, -0.835, 0.05, 0.042], [0, 0.145, -0.86, 0.02, 0.018],
  ], (t, a, p) => {
    const top = Math.cos(a), n = speck(Math.round(p.x * 60), Math.round(p.y * 60), Math.round(p.z * 50));
    if (k.toy && p.z > -0.5) return c.set(Math.sin(p.z * 23 + 1) > 0 ? k.flank : k.ring);
    if (p.z < -0.525) c.set(k.head); else if (p.z < -0.485) c.set(k.ring);
    else if (p.z < -0.24 + top * 0.05) c.set(k.breast).multiplyScalar(0.85 + n * 0.3);
    else if (p.z > 0.4) c.set(p.z > 0.53 ? k.ring : k.rump);
    else { c.set(k.flank).lerp(d.set(k.back), THREE.MathUtils.smoothstep(top, 0.1, 0.65)); c.multiplyScalar(0.84 + n * 0.28); if (top < -0.6) c.lerp(d.set("#e9e4d8"), 0.35); }
    return c;
  }, 84, 32);
  const tail = [-0.42, -0.2, 0, 0.2, 0.42].map((r, i) => { const f = feather(0.26, 0.085, (t) => (t > 0.85 ? k.ring : i === 2 ? k.rump : k.back)); f.rotateY(-Math.PI / 2 + r); f.translate(0, 0.095 + Math.abs(r) * 0.02, 0.5); return f; });
  return join([body, ...tail]);
}

function billGeo(k) {
  const upper = loft([[0, 0.158, -0.825, 0.036, 0.03], [0, 0.148, -0.88, 0.036, 0.02], [0, 0.14, -0.94, 0.043, 0.012], [0, 0.138, -0.985, 0.036, 0.008], [0, 0.137, -1.0, 0.01, 0.003]], () => k.bill, 20, 14);
  const lower = loft([[0, 0.138, -0.83, 0.03, 0.016], [0, 0.126, -0.9, 0.032, 0.009], [0, 0.125, -0.97, 0.03, 0.006], [0, 0.126, -0.985, 0.008, 0.003]], () => new THREE.Color(k.bill).multiplyScalar(0.75), 14, 12);
  return join([upper, lower]);
}
function eyesGeo() {
  return join([-1, 1].flatMap((s) => {
    const e = paintAll(new THREE.SphereGeometry(0.0165, 12, 10), "#060403"); e.translate(s * 0.079, 0.2, -0.742);
    return [e];
  }));
}

// Each wing is two hinged panels, so it folds on the way up and spreads on the way down.
function wingGeo(k) {
  if (k.toy) { // flat painted planks
    const plank = (w, d, x, z) => { const g = new THREE.BoxGeometry(w, 0.022, d, 8, 1, 1).toNonIndexed(), p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(); for (let i = 0; i < p.count; i++) { c.set(Math.floor(i / 6) % 8 % 2 ? k.flank : k.ring); col.set([c.r, c.g, c.b], i * 3); } g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.translate(x, 0, z); return g; };
    return [join([plank(0.38, 0.3, 0.19, 0.03)]), join([plank(0.34, 0.22, 0.17, 0.02)])];
  }
  const inner = [], outer = [];
  for (let i = 0; i < 9; i++) { // long feathers of the inner wing, with the bright patch
    const x = i * 0.04, f = feather(0.27, 0.075, (t, s) => (i > 1 && t > 0.42 && t < 0.86 ? k.patch : t >= 0.86 ? k.ring : k.flight), 0.05); f.rotateY(-Math.PI / 2 + 0.05 + i * 0.012); f.translate(x, -0.004 * i, 0.03); inner.push(f);
  }
  for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) {
    const f = feather(0.17 - r * 0.028, 0.062, (t) => new THREE.Color(k.cover).multiplyScalar(0.8 + 0.4 * t - r * 0.06), 0.04); f.rotateY(-Math.PI / 2 + 0.08); f.translate(i * 0.041 - 0.005, 0.012 + r * 0.009, -0.01 - r * 0.045); inner.push(f);
  }
  inner.push(loft([[0, 0.0, -0.09, 0.02, 0.03], [0.1, 0.012, -0.105, 0.02, 0.028], [0.24, 0.012, -0.12, 0.02, 0.022], [0.37, 0, -0.105, 0.015, 0.015]].map(([x, y, z, a, b]) => [x, y, z, a, b]), () => k.cover, 14, 10));
  for (let i = 0; i < 10; i++) { // the hand feathers fan out
    const u = i / 9, f = feather(0.3 + 0.2 * Math.sin(u * 2.4), 0.066, (t) => new THREE.Color(k.flight).multiplyScalar(1.15 - t * 0.55), 0.09); f.rotateY(-1.5 + u * 1.32); f.translate(0.02 + u * 0.13, -0.003 * i, 0.02 - u * 0.09); outer.push(f);
  }
  for (let r = 0; r < 2; r++) for (let i = 0; i < 7; i++) {
    const u = i / 6, f = feather(0.17 - r * 0.04, 0.06, (t) => new THREE.Color(k.cover).multiplyScalar(0.75 + 0.4 * t), 0.05); f.rotateY(-1.45 + u * 1.2); f.translate(u * 0.14, 0.012 + r * 0.008, -0.02 - r * 0.02 - u * 0.075); outer.push(f);
  }
  return [join(inner), join(outer)];
}
function mirrored(g) {
  const m = g.clone(); m.scale(-1, 1, 1); const p = m.attributes; // flip winding back
  for (const key of ["position", "normal", "color"]) { const a = p[key].array; for (let i = 0; i < a.length; i += 9) for (let j = 0; j < 3; j++) [a[i + 3 + j], a[i + 6 + j]] = [a[i + 6 + j], a[i + 3 + j]]; }
  return m;
}

const cache = {};
function parts(kind) {
  if (cache[kind]) return cache[kind];
  const k = KINDS[kind], [wi, wo] = wingGeo(k);
  const gold = { emissive: new THREE.Color(k.flank), emissiveIntensity: k.glow };
  const skin = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, sheen: 0.6, sheenRoughness: 0.4, sheenColor: new THREE.Color("#cfd6e6"), iridescence: k.sheen * 0.5, iridescenceIOR: 1.5, ...(k.glow ? gold : {}), metalness: k.glow ? 0.45 : 0 });
  const plume = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide, ...(k.glow ? gold : {}) });
  // Light glowing through the thin flight feathers when the sun is behind them
  plume.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", `
      #if NUM_DIR_LIGHTS > 0
      float thru = pow(max(dot(-normalize(vViewPosition), directionalLights[0].direction), 1e-4), 4.);
      outgoingLight += diffuseColor.rgb * directionalLights[0].color * thru * .16;
      #endif
      #include <opaque_fragment>`);
  };
  return (cache[kind] = {
    body: bodyGeo(k), bill: billGeo(k), eyes: eyesGeo(), wi, wo, wiL: mirrored(wi), woL: mirrored(wo), skin, plume,
    billMat: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 0.5 }), eyeMat: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.05, clearcoat: 1 }),
  });
}

export class Duck {
  constructor(kind) {
    const p = parts(kind); this.kind = kind; this.info = KINDS[kind];
    this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt);
    this.tilt.add(new THREE.Mesh(p.body, p.skin), new THREE.Mesh(p.bill, p.billMat), new THREE.Mesh(p.eyes, p.eyeMat));
    const wing = (s, a, b) => {
      const g = new THREE.Group(), h = new THREE.Group(); g.position.set(s * 0.13, 0.085, -0.1); h.position.set(s * 0.36, 0, -0.03);
      g.add(new THREE.Mesh(a, p.plume), h); h.add(new THREE.Mesh(b, p.plume)); this.tilt.add(g); return { g, h, s };
    };
    this.wings = [wing(1, p.wi, p.wo), wing(-1, p.wiL, p.woL)];
    if (this.info.toy) { // the wind-up key on its back
      const brass = new THREE.MeshStandardMaterial({ color: "#d9a441", metalness: 0.7, roughness: 0.3 }), k = (this.key = new THREE.Group()); k.position.set(0, 0.17, 0.08);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.2, 10), brass); bar.position.y = 0.08; k.add(bar);
      for (const s of [-1, 1]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.022, 8, 20), brass); ring.position.set(s * 0.085, 0.23, 0); k.add(ring); }
      this.tilt.add(k);
    }
    this.phase = Math.random() * 6; this.flap = 1; this.beat = false;
  }
  // rate: wing beats, spread 0..1: 1 flapping, 0 limp
  pose(dt, rate, limp = 0) {
    const before = Math.sin(this.phase); this.phase += dt * rate;
    const s = Math.sin(this.phase), lag = Math.sin(this.phase - 0.95); this.beat = before > 0 && s <= 0;
    for (const w of this.wings) {
      const a = THREE.MathUtils.lerp(0.18 + s * 0.88, 0.95 + s * 0.08, limp), b = THREE.MathUtils.lerp(-0.1 + lag * 0.62, 0.55, limp);
      w.g.rotation.set(Math.cos(this.phase) * 0.22 * (1 - limp), w.s * -0.1 - w.s * 0.25 * Math.max(0, lag) * (1 - limp), w.s * a);
      w.h.rotation.set(0, -w.s * 0.35 * Math.max(0, s), w.s * b);
    }
    if (this.key) this.key.rotation.y += dt * 5;
    this.tilt.position.y = -s * 0.05 * (1 - limp);
  }
}
