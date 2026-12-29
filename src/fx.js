// Feathers, splashes, muzzle flash and tracers.
import * as THREE from "three";
import { feather } from "./shapes.js";
import { U, NEAR_LAYER, SAFE } from "./world.js";

export class Effects {
  constructor(scene, water) {
    this.water = water; this.o = new THREE.Object3D();
    const g = feather(0.2, 0.075, () => "#ffffff", 0.2);
    this.fm = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 }), 150); this.fm.frustumCulled = false;
    this.fe = Array.from({ length: 150 }, () => ({ life: 0 })); this.fi = 0;
    for (let i = 0; i < 150; i++) this.fm.setColorAt(i, new THREE.Color(1, 1, 1));
    scene.add(this.fm);
    const n = 260; this.dn = n; this.dp = new Float32Array(n * 3).fill(-99); this.da = new Float32Array(n); this.dv = Array.from({ length: n }, () => new THREE.Vector3()); this.di = 0;
    const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.BufferAttribute(this.dp, 3)); dg.setAttribute("a", new THREE.BufferAttribute(this.da, 1));
    this.drops = new THREE.Points(dg, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float a;varying float k;void main(){k=a;vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=(90.*a+20.)/-v.z;}`,
      fragmentShader: `${SAFE}varying float k;uniform vec3 sun,haze;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4((sun*1.4+haze*.4)*dn(.1,.5,d)*k,1.);}` })); this.drops.frustumCulled = false; scene.add(this.drops);
    const glow = (frag) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, r: { value: 0 } }, side: THREE.DoubleSide, vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `${SAFE}varying vec2 v;uniform float k,r;void main(){${frag}}` });
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), glow(`vec2 p=v-.5;float d=length(p),a=atan(p.y,p.x);float s=pw(.5+.5*cos(a*7.+r),3.);float g=dn(.0,.5,d);gl_FragColor=vec4(vec3(2.6,1.3,.45)*k*(g*g*g*1.2+s*pw(g,2.)*.5),1.);`));
    this.pop = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), glow(`float d=length(v-.5)*2.;float q=1.-k;float ring=dn(.0,.13,abs(d-q*.95))*k;float c=pw(max(1.-d*(1.+q),0.),3.)*k;gl_FragColor=vec4(vec3(1.7,1.05,.5)*(ring*.55+c*1.6),1.);`));
    this.trace = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glow(`float x=abs(v.y-.5)*2.;gl_FragColor=vec4(vec3(4.,2.4,1.)*k*pw(1.-x,3.)*smoothstep(0.,.25,v.x)*(.25+.75*v.x),1.);`));
    for (const m of [this.flash, this.pop, this.trace]) { m.layers.set(NEAR_LAYER); m.frustumCulled = false; m.renderOrder = 20; m.visible = false; scene.add(m); }
    this.lamp = new THREE.PointLight("#ffb060", 0, 14, 1.6); this.lamp.position.set(0, 1.3, -2.2); this.lamp.layers.enableAll(); scene.add(this.lamp);
  }
  burst(p, v, info, n = 30) {
    const tints = [info.flank, info.back, info.breast, info.cover, "#f3eee2"];
    for (let i = 0; i < n; i++) {
      const f = this.fe[this.fi], a = Math.random() * 6.28, b = Math.random() * 2 - 1, s = 1.5 + Math.random() * 5, c = Math.sqrt(1 - b * b);
      Object.assign(f, { life: 2.6 + Math.random() * 2, x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * c * s + v.x * 0.4, vy: b * s + 1.5, vz: Math.sin(a) * c * s * 0.6, r: Math.random() * 6, w: 4 + Math.random() * 7, size: 0.6 + Math.random() * 0.9 });
      this.fm.setColorAt(this.fi, new THREE.Color(tints[i % 5])); this.fi = (this.fi + 1) % 150;
    }
    this.fm.instanceColor.needsUpdate = true; this.pop.position.copy(p); this.pop.material.uniforms.k.value = 1;
  }
  splash(x, z, size = 1) {
    this.water.ripple(x, z, size); 
    for (let i = 0; i < 46 * size; i++) { const k = this.di, a = Math.random() * 6.28, r = Math.random() * 1.7; this.dp.set([x, 0.06, z], k * 3); this.dv[k].set(Math.cos(a) * r, 2.4 + Math.random() * 4 * size, Math.sin(a) * r); this.da[k] = 1; this.di = (k + 1) % this.dn; }
  }
  glint(p) { const k = this.di; this.dp.set([p.x, p.y, p.z], k * 3); this.dv[k].set(Math.random() - 0.5, 1.2 + Math.random(), 0); this.da[k] = 0.9; this.di = (k + 1) % this.dn; }
  shoot(to, cam) {
    const u = this.flash.material.uniforms; u.k.value = 1; u.r.value = Math.random() * 6; this.lamp.intensity = 12;
    const from = new THREE.Vector3(cam.position.x * 1 + (to.x - cam.position.x) * 0.03, 0.98, -2); this.flash.position.copy(from); this.flash.lookAt(cam.position);
    const t = this.trace, d = to.clone().sub(from); t.position.copy(from).addScaledVector(d, 0.5); t.scale.set(d.length(), 0.07, 1);
    const x = d.clone().normalize(), z = cam.position.clone().sub(t.position).normalize(), y = z.clone().cross(x).normalize(); z.crossVectors(x, y); t.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); t.material.uniforms.k.value = 1;
  }
  tick(dt, cam) {
    const o = this.o;
    this.fe.forEach((f, i) => {
      if (f.life > 0) {
        f.life -= dt; const drag = Math.exp(-dt * 2.6); f.vx *= drag; f.vz *= drag; f.vy = f.vy * drag - dt * 2.1; f.x += (f.vx + Math.sin(f.life * 3 + f.r) * 0.35) * dt; f.y = Math.max(0.03, f.y + f.vy * dt); f.z += f.vz * dt; if (f.y > 0.04) f.r += f.w * dt * 0.5;
        o.position.set(f.x, f.y, f.z); o.rotation.set(f.r, f.r * 0.7, f.y > 0.04 ? Math.sin(f.r) : 0); o.scale.setScalar(f.size * Math.min(1, f.life * 1.5));
      } else o.scale.setScalar(0);
      o.updateMatrix(); this.fm.setMatrixAt(i, o.matrix);
    });
    this.fm.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.dn; i++) if (this.da[i] > 0) { const v = this.dv[i]; v.y -= 11 * dt; this.dp[i * 3] += v.x * dt; this.dp[i * 3 + 1] += v.y * dt; this.dp[i * 3 + 2] += v.z * dt; this.da[i] -= dt * 1.1; if (this.dp[i * 3 + 1] < 0 || this.da[i] <= 0) { this.da[i] = 0; this.dp[i * 3 + 1] = -99; } }
    this.drops.geometry.attributes.position.needsUpdate = this.drops.geometry.attributes.a.needsUpdate = true;
    this.pop.lookAt(cam.position);
    for (const [m, s] of [[this.flash, 14], [this.pop, 3], [this.trace, 11]]) { const k = m.material.uniforms.k; k.value = Math.max(0, k.value - dt * s); m.visible = k.value > 0; }
    this.lamp.intensity *= Math.exp(-dt * 22);
  }
}
