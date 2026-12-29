// The river otter who watches from the bank: cheers a good shot, can't bear to look at a bad one.
import * as THREE from "three";
import { loft, faceUp } from "./shapes.js";
import { NEAR_LAYER } from "./world.js";

const SHELLS = 16;
// Fur: the skin repeated in thin layers, each one keeping only the hairs that reach that high.
function fur(geo, length, density = 95) {
  const src = geo.index ? geo.toNonIndexed() : geo, m = src.attributes.position.count;
  const pos = new Float32Array(m * 3 * SHELLS), nor = new Float32Array(m * 3 * SHELLS), col = new Float32Array(m * 3 * SHELLS), sh = new Float32Array(m * SHELLS);
  for (let s = 0; s < SHELLS; s++) { pos.set(src.attributes.position.array, s * m * 3); nor.set(src.attributes.normal.array, s * m * 3); col.set(src.attributes.color.array, s * m * 3); sh.fill(s / (SHELLS - 1), s * m, (s + 1) * m); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("shell", new THREE.BufferAttribute(sh, 1));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.len = { value: length }; s.uniforms.den = { value: density };
    s.vertexShader = "attribute float shell;uniform float len;varying float vS;varying vec3 vP;\n" + s.vertexShader.replace("#include <begin_vertex>", "vS=shell;vP=position;vec3 transformed=position+normal*len*shell+vec3(0.,-.7,.05)*len*shell*shell;");
    s.fragmentShader = "uniform float den;varying float vS;varying vec3 vP;float hh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}\n" + s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      vec3 fc=vP*den;float hr=hh(floor(fc));float dd=length(fract(fc)-.5);if(vS>.01&&(hr<vS*.95||dd>.78*(1.-vS*.55)))discard;diffuseColor.rgb*=.5+.65*vS+hr*.12;`)
      .replace("#include <opaque_fragment>", `
      float rim=pow(max(1.-abs(dot(normalize(vViewPosition),normal)),1e-4),2.5);outgoingLight+=(diffuseColor.rgb+.04)*directionalLights[0].color*rim*vS*.22;
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => "fur";
  return new THREE.Mesh(g, mat);
}

const COAT = "#5a3b28", PALE = "#cdb196", DARK = "#38241a";
const mixc = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), THREE.MathUtils.clamp(k, 0, 1));

export class Otter {
  constructor(scene) {
    const root = (this.root = new THREE.Group()); root.position.set(0, -2.2, -6.1); scene.add(root);
    // One long smooth body, no real neck, pale from chin to belly
    root.add(fur(loft([[0, -1.1, 0, 0.36, 0.34], [0, -0.6, 0, 0.35, 0.33], [0, -0.2, 0, 0.29, 0.28], [0, 0.12, 0, 0.235, 0.235], [0, 0.38, 0, 0.215, 0.215], [0, 0.52, 0, 0.1, 0.1]], (t, a, p) => mixc(COAT, PALE, (p.z - 0.1) * 5 - Math.abs(p.x) * 2.4), 34, 30), 0.045, 120));
    const head = (this.head = new THREE.Group()); head.position.set(0, 0.42, 0.04); root.add(head);
    // Broad flat head with a wide, short muzzle
    head.add(fur(loft([[0, 0.1, -0.24, 0.05, 0.05], [0, 0.12, -0.17, 0.19, 0.15], [0, 0.13, -0.02, 0.255, 0.195], [0, 0.115, 0.1, 0.24, 0.175], [0, 0.08, 0.19, 0.19, 0.13], [0, 0.06, 0.255, 0.155, 0.1], [0, 0.055, 0.3, 0.105, 0.07], [0, 0.055, 0.32, 0.03, 0.02]], (t, a, p) => mixc(mixc(COAT, DARK, (p.y - 0.24) * 5), PALE, (0.085 - p.y) * 9 + (p.z - 0.2) * 3), 44, 34), 0.026, 170));
    const chin = (this.jaw = new THREE.Group()); chin.position.set(0, 0.0, 0.12); head.add(chin);
    chin.add(fur(loft([[0, -0.01, -0.03, 0.13, 0.05], [0, -0.012, 0.08, 0.105, 0.04], [0, 0.0, 0.15, 0.05, 0.022], [0, 0.004, 0.17, 0.01, 0.008]], () => PALE, 16, 18), 0.018, 180));
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.046, 22, 16), new THREE.MeshStandardMaterial({ color: "#1a1010", roughness: 0.25 })); nose.scale.set(1.45, 0.75, 0.6); nose.position.set(0, 0.105, 0.315); head.add(nose);
    const hairs = []; // whiskers
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(s * 0.1, 0.05 - (i % 3) * 0.018, 0.27 - i * 0.008), new THREE.Vector3(s * 0.26, 0.07 - (i % 3) * 0.035, 0.3), new THREE.Vector3(s * (0.36 + (i % 2) * 0.05), 0.0 - (i % 3) * 0.05, 0.24)); hairs.push(new THREE.Mesh(new THREE.TubeGeometry(c, 8, 0.0026, 4), new THREE.MeshStandardMaterial({ color: "#efe4d2", roughness: 0.5 }))); }
    head.add(...hairs);
    this.lids = []; const lidMat = new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.7 });
    for (const s of [-1, 1]) {
      const eye = new THREE.Group(); eye.position.set(s * 0.137, 0.2, 0.205); eye.rotation.set(-0.12, s * 0.42, 0); head.add(eye);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.043, 22, 16), new THREE.MeshStandardMaterial({ color: "#120a07", roughness: 0.18, envMapIntensity: 0.25 }));
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 8, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 1.05, 1) })); glint.position.set(0.013, 0.018, 0.036);
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.048, 22, 12, 0, 6.2832, 0, 1.3), lidMat); this.lids.push(lid); eye.add(ball, glint, lid);
      const ear = fur(loft([[s * 0.2, 0.2, -0.06, 0.02, 0.02], [s * 0.225, 0.235, -0.055, 0.05, 0.03], [s * 0.24, 0.27, -0.05, 0.035, 0.022], [s * 0.245, 0.285, -0.05, 0.01, 0.008]], () => DARK, 12, 14), 0.016, 170); head.add(ear);
    }
    // Short webbed paws
    this.arms = [-1, 1].map((s) => {
      const a = new THREE.Group(); a.position.set(s * 0.25, -0.02, 0.12); root.add(a);
      a.add(fur(loft([[0, -0.06, -0.04, 0.085, 0.085], [0, 0.04, 0.06, 0.075, 0.075], [0, 0.14, 0.12, 0.062, 0.062], [0, 0.2, 0.14, 0.075, 0.05], [0, 0.265, 0.15, 0.06, 0.035], [0, 0.29, 0.15, 0.015, 0.012]], (t) => mixc(COAT, DARK, t * 1.5 - 0.3), 24, 18), 0.024, 170));
      return { a, s };
    });
    root.traverse((o) => { o.layers.set(NEAR_LAYER); if (o.geometry?.attributes.normal) faceUp(o.geometry); });
    this.t = 1e9; this.happy = true; root.visible = false;
  }
  show(happy, x = 0) { this.happy = happy; this.t = 0; this.root.position.x = x; this.root.visible = true; }
  hide() { this.t = 1e9; this.root.visible = false; }
  tick(dt) {
    if (this.t > 2.6) { this.root.visible = false; return; }
    this.t += dt; const t = this.t, S = THREE.MathUtils.smoothstep, up = S(t, 0, 0.3) * (1 - S(t, 2.05, 2.45)), h = this.head;
    this.root.position.y = -1.6 + up * 2.05; let shut = Math.abs(((t * 0.8) % 1) - 0.5) < 0.035 ? 1 : 0;
    if (this.happy) { // bouncing and clapping
      const c = Math.sin(t * 17); this.root.position.y += Math.abs(Math.sin(t * 8.5)) * 0.09 * up; this.root.rotation.z = Math.sin(t * 8.5) * 0.05;
      h.rotation.set(-0.12, Math.sin(t * 3) * 0.2, Math.sin(t * 4.2) * 0.09); this.jaw.rotation.x = 0.22;
      this.arms.forEach(({ a, s }) => { a.position.set(s * 0.25, -0.05, 0.2); a.rotation.set(0.35, 0, s * (0.32 + c * 0.3)); });
    } else { // paws over the eyes, one peek, then sinks away
      const cover = S(t, 0.35, 0.65), peek = S(t, 1.2, 1.35) * (1 - S(t, 1.65, 1.8)); this.root.rotation.z = 0;
      h.rotation.set(0.16 * cover, Math.sin(t * 9) * 0.1 * cover * (1 - peek), 0); this.jaw.rotation.x = 0.03; shut = Math.max(shut, cover * (1 - peek));
      this.arms.forEach(({ a, s }) => { const p = s > 0 ? peek : 0; a.position.set(s * (0.25 - 0.1 * cover + p * 0.09), -0.05 + cover * (0.4 - p * 0.14), 0.2 + cover * 0.03); a.rotation.set(-0.05, 0, s * (0.1 + cover * 0.22)); });
    }
    this.lids.forEach((l) => (l.rotation.x = -0.75 + shut * 1.7));
  }
}
