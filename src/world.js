// The marsh: sky, reflective water, hills, trees, reeds, mist and drifting light.
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Safe maths: some graphics cards turn pow() of a hair below zero, or normalize() of nothing, into broken numbers,
// and bloom then smears one broken pixel over the whole picture.
export const SAFE = /* glsl */ `
float pw(float x,float y){return pow(max(x,1e-5),y);}
vec3 nz(vec3 v){return v/max(length(v),1e-5);}
bool broken(float v){return (floatBitsToUint(v)&0x7f800000u)==0x7f800000u;}
float dn(float a,float b,float x){return 1.-smoothstep(a,b,x);}
vec3 clean(vec3 c){return (broken(c.r)||broken(c.g)||broken(c.b))?vec3(0.):clamp(c,0.,400.);}`;

export const NEAR_LAYER = 1; // things too close to the camera to matter in the water's reflection

const C = (h) => new THREE.Color(h);
const dir = (az, el) => new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));

// Three times of day. Rounds move through them.
const MOODS = [
  { top: C("#1f4b7a"), mid: C("#c98a78"), low: C("#ffb45e"), sun: C("#ffd08a"), power: 1, cloud: C("#ffc08a"), shade: C("#6d5a7d"), haze: C("#e9a274"), deep: C("#0c2b38"), leaf: C("#7d8a35"), root: C("#141d14"), sky: C("#8fb0d8"), stars: 0, at: dir(0.3, 0.115) },
  { top: C("#14224f"), mid: C("#8a4a86"), low: C("#ff6f52"), sun: C("#ff9560"), power: 0.85, cloud: C("#ff8a78"), shade: C("#3b2d5e"), haze: C("#a8587a"), deep: C("#0d1838"), leaf: C("#6a6a3a"), root: C("#12121f"), sky: C("#7b78c8"), stars: 0.35, at: dir(-0.28, 0.07) },
  { top: C("#050c22"), mid: C("#12305a"), low: C("#3f7fa0"), sun: C("#cfe2ff"), power: 0.5, cloud: C("#6f93bd"), shade: C("#0d1a36"), haze: C("#22506e"), deep: C("#04101f"), leaf: C("#3f6a62"), root: C("#050d14"), sky: C("#5a86c8"), stars: 1, at: dir(0.22, 0.26) },
];

export const U = {
  time: { value: 0 }, top: { value: C(0) }, mid: { value: C(0) }, low: { value: C(0) }, sun: { value: C(0) }, power: { value: 1 },
  cloud: { value: C(0) }, shade: { value: C(0) }, haze: { value: C(0) }, deep: { value: C(0) }, leaf: { value: C(0) }, root: { value: C(0) },
  sky: { value: C(0) }, stars: { value: 0 }, fog: { value: 0 }, rain: { value: 0 }, at: { value: new THREE.Vector3() },
};

const NOISE = /* glsl */ `${SAFE}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}`;
const HAZE = /* glsl */ `
uniform vec3 haze,sun,at;uniform float power,fog,rain;
vec3 dull(vec3 c){return mix(c,vec3(dot(c,vec3(.3,.5,.2)))*vec3(.92,1.,1.1),rain*.55);}
vec3 air(vec3 c,vec3 wp,float k){vec3 d=wp-cameraPosition;float l=length(d);float f=1.-exp(-pw(l*k*(1.+fog*1.9),1.25));
float g=pw(max(dot(d/l,at),0.),6.);return mix(c,dull(haze*(.72+.22*power))*(1.-rain*.12)+sun*g*.3*power,f);}`;

/* ---------- Sky ---------- */

function makeSky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: U,
    vertexShader: `varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`,
    fragmentShader: `varying vec3 d;uniform vec3 top,mid,low,sun,cloud,shade,at,haze;uniform float time,power,stars,fog,rain;${NOISE}
    void main(){vec3 v=nz(d);float y=max(v.y,0.);float s=max(dot(v,at),0.);
      vec3 c=mix(low,mid,smoothstep(0.,.2,y));c=mix(c,top,smoothstep(.1,.62,y));
      c+=sun*power*(pw(s,7.)*.2+pw(s,90.)*.4);
      // stars
      vec2 g=v.xz/(y+.35)*70.;vec2 id=floor(g);float r=h21(id);vec2 o=fract(g)-.5-(vec2(h21(id+3.),h21(id+7.))-.5)*.7;
      c+=stars*step(.93,r)*dn(.0,.09,length(o))*(1.2+sin(time*2.+r*90.))*smoothstep(.05,.4,y)*1.4;
      // two decks of cloud, lit from the sun's side
      vec2 p=v.xz/(y+.13);p.x+=time*.006;
      float n=fbm(p*1.05+vec2(3.,0.)),n2=fbm(p*1.05+vec2(3.,0.)+(at.xz/max(length(at.xz),1e-4))*.16);
      float a=smoothstep(.47,.78,n)*smoothstep(.015,.16,y);
      float lit=clamp(.45+(n-n2)*3.2,0.,1.);
      vec3 cc=mix(shade,cloud,lit)+sun*power*pw(s,5.)*lit*1.1+cloud*pw(1.-a,2.)*.25;
      c=mix(c,cc,a*.86);
      float w=smoothstep(.5,.9,fbm(vec2(p.x*.5,p.y*2.6)+9.));c=mix(c,cloud+sun*power*s*s*.4,w*.35*smoothstep(.03,.2,y));
      // the sun or moon
      float disc=smoothstep(.99935,.9996,s);c+=sun*disc*(stars>.6?2.2:16.)*(1.-a*.7)*(1.-rain*.92)*(1.-fog*.6);
      {vec3 g=mix(shade,haze,.35+.3*n)*(.55+.5*n);g=mix(g,vec3(dot(g,vec3(.3,.5,.2)))*vec3(.92,1.,1.1),.55);g+=haze*.16;c=mix(c,g,rain*.86);}
      c=mix(c,haze*(.72+.22*power)+sun*pw(s,6.)*.35*power,max(fog*.92*exp(-y*3.2),rain*.2*exp(-y*7.)));
      gl_FragColor=vec4(c,1.);}`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m);
  mesh.frustumCulled = false; mesh.renderOrder = -10;
  return mesh;
}

/* ---------- Water ---------- */

const RINGS = 10;
function makeWater(res) {
  const rings = Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, -100, 0));
  const shader = {
    name: "Marsh water",
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, rings: { value: null }, ...Object.fromEntries(Object.keys(U).map((k) => [k, { value: null }])) },
    vertexShader: `uniform mat4 textureMatrix;varying vec4 q;varying vec3 w;void main(){q=textureMatrix*vec4(position,1.);vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `varying vec4 q;varying vec3 w;uniform sampler2D tDiffuse;uniform vec3 deep,sky;uniform float time;uniform vec4 rings[${RINGS}];${NOISE}${HAZE}
    float hgt(vec2 p){return vn(p*vec2(.55,1.5)+time*vec2(.22,.35))*.55+vn(p*vec2(1.7,3.9)-time*vec2(.4,.25))*.27+vn(p*vec2(5.,9.)+time*vec2(.5,.8))*.1;}
    void main(){vec3 V=w-cameraPosition;float l=length(V);V/=l;
      vec2 e=vec2(.05+l*.0012,0.);float h=hgt(w.xz);vec2 s=vec2(hgt(w.xz+e.xy)-h,hgt(w.xz+e.yx)-h)/e.x;
      s*=.075*(1.-smoothstep(20.,130.,l)*.65)*(.55+.9*vn(w.xz*.06+time*.02));
      float foam=0.;
      if(rain>.01&&l<60.)for(int k=0;k<2;k++){vec2 g=w.xz*(k==0?1.3:2.1)+float(k)*17.3,id=floor(g),f=fract(g)-.5;float ph=time*(1.1+h21(id+2.)*.5)+h21(id)*9.,cy=floor(ph);ph=fract(ph);
        f-=(vec2(h21(id+cy),h21(id+cy+5.))-.5)*.5;float r=length(f),a=exp(-pw(abs(r-ph*.4)*22.,2.))*(1.-ph)*rain*(1.-l/60.);s+=f/max(r,.02)*a*.5;foam+=a*.05;}
      for(int i=0;i<${RINGS};i++){vec2 d=w.xz-rings[i].xy;float r=length(d),t=time-rings[i].z;if(t<0.||t>4.)continue;
        float x=r-t*1.9;float a=rings[i].w*exp(-x*x*5.)*exp(-t*1.1);s+=d/max(r,.01)*sin(x*11.)*a*.7;foam+=a*dn(.0,.12,abs(x))*.5;}
      vec3 N=nz(vec3(-s.x,1.,-s.y));
      vec2 uv=q.xy/q.w+N.xz*vec2(.34,.6)*(.4+5./(l+8.));
      vec3 ref=texture2D(tDiffuse,clamp(uv,.002,.998)).rgb;ref=min(clean(ref),vec3(7.));
      float f=.05+.95*pw(1.-max(dot(-V,N),0.),4.2);
      vec3 body=deep+sky*.035+haze*.07*exp(-l*.02);
      vec3 c=mix(body,ref*vec3(.93,.96,1.),clamp(f*1.06+.14,0.,1.));
      vec3 H=nz(at-V);float g=pw(max(dot(N,H),0.),420.);c+=sun*power*g*9.;
      c+=(sun*.5+haze*.5)*foam;
      gl_FragColor=vec4(air(c,w,.0052),1.);}`,
  };
  const m = new Reflector(new THREE.PlaneGeometry(420, 300), { textureWidth: res, textureHeight: Math.round(res / 2), clipBias: 0.002, multisample: 0, shader });
  // Reflector copies uniforms, so point them back at the shared ones.
  for (const k of Object.keys(U)) m.material.uniforms[k] = U[k];
  m.material.uniforms.rings = { value: rings };
  m.rotation.x = -Math.PI / 2; m.position.set(0, 0, -140);
  let next = 0;
  m.ripple = (x, z, a = 1) => rings[next++ % RINGS].set(x, z, U.time.value, a);
  return m;
}

/* ---------- Land ---------- */

const rand = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const wave = (x, s) => Math.sin(x * 0.031 + s) * 0.5 + Math.sin(x * 0.073 + s * 2.1) * 0.27 + Math.sin(x * 0.17 + s * 4.7) * 0.13 + Math.sin(x * 0.41 + s) * 0.05;

function makeHills() {
  const g = new THREE.Group();
  [[-265, 34, 1.3, "#3d4a66", 1], [-215, 21, 4.4, "#33435a", 0.75], [-165, 11, 7.9, "#26382f", 0.5]].forEach(([z, high, seed, col, far]) => {
    const n = 260, w = 620, geo = new THREE.PlaneGeometry(w, 1, n, 10), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), t = p.getY(i) + 0.5, r = Math.abs(wave(x * 1.6, seed + 3)) * 0.35;
      p.setY(i, t * high * Math.max(0.12, 0.62 + wave(x, seed) * 0.75 + r) - 0.5);
      p.setZ(i, -t * 18 + Math.sin(x * 0.3 + t * 9) * t * 2);
    }
    geo.computeVertexNormals();
    const m = new THREE.ShaderMaterial({
      uniforms: { ...U, col: { value: C(col) }, far: { value: far } },
      vertexShader: `varying vec3 w,n;void main(){n=normal;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
      fragmentShader: `varying vec3 w,n;uniform vec3 col,sky;uniform float far;${NOISE}${HAZE}
      void main(){vec3 N=nz(n);float tx=fbm(w.xy*.35);vec3 c=col*(.35+.5*tx)*(sky*.7+.25);
        c+=col*sun*power*max(dot(N,nz(at+vec3(0.,.35,.5))),0.)*.9;
        c=air(c,w,.0036+far*.001);float mist=exp(-max(w.y,0.)*.16);c=mix(c,haze+sun*.12*power,mist*.55);gl_FragColor=vec4(c,1.);}`,
    });
    const mesh = new THREE.Mesh(geo, m); mesh.position.z = z; g.add(mesh);
  });
  return g;
}

function pineGeometry() {
  const parts = [];
  for (let i = 0; i < 11; i++) { // drooping, ragged tiers of branches
    const t = i / 10, c = new THREE.ConeGeometry((0.25 + (i % 2) * 0.035) * Math.pow(1 - t * 0.93, 0.85), 0.16, 13, 1, true), p = c.attributes.position;
    for (let k = 0; k < p.count; k++) if (p.getY(k) < 0) { const j = k % 14 === 13 ? 0 : k % 14, q = 0.62 + 0.5 * Math.abs(Math.sin(j * 2.4 + i * 1.9)); p.setXYZ(k, p.getX(k) * q, p.getY(k) - (q - 0.8) * 0.09, p.getZ(k) * q); }
    c.computeVertexNormals(); c.rotateY(i * 1.3); c.translate(0, 0.16 + t * 0.8, 0); parts.push(c);
  }
  const trunk = new THREE.CylinderGeometry(0.02, 0.03, 0.2, 5, 1, true); trunk.translate(0, 0.08, 0); parts.push(trunk);
  return mergeGeometries(parts);
}

function makePines(rnd) {
  const n = 460, m = new THREE.ShaderMaterial({
    uniforms: U, side: THREE.DoubleSide,
    vertexShader: `varying vec3 w,n;varying float y;uniform float time;void main(){y=position.y;vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);n=mat3(instanceMatrix)*normal;p.x+=sin(time*.8+p.x)*.05*y*y;w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `varying vec3 w,n;varying float y;uniform vec3 sky,leaf;${NOISE}${HAZE}
    void main(){vec3 N=nz(n);float k=vn(w.xy*7.);if(k<.2&&abs(N.y)<.7)discard;vec3 c=mix(vec3(.012,.03,.026),leaf*.16,y*.7+k*.25)*(sky+.4);
      c+=sun*power*pw(max(dot(N,at),0.),2.)*.14*(.5+k);c=air(c,w,.0068);c=mix(c,haze,exp(-max(w.y,0.)*.6)*.4);gl_FragColor=vec4(c,1.);}`,
  });
  const mesh = new THREE.InstancedMesh(pineGeometry(), m, n), o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const side = rnd() < 0.5 ? -1 : 1, x = side * (10 + Math.pow(rnd(), 0.75) * 125), s = 5 + rnd() * 8;
    o.position.set(x, -0.2, -92 - rnd() * 34 + Math.abs(x) * 0.22); o.scale.set(s * (0.8 + rnd() * 0.5), s, s); o.rotation.y = rnd() * 6; o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
  }
  mesh.frustumCulled = false;
  return mesh;
}

/* ---------- Plants: one shader bends grass, reeds and cattails in the same wind ---------- */

function plantMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: U, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 spot;attribute vec4 grow;attribute float kind;uniform float time;varying float t,k,hue;varying vec3 w,n;
    void main(){t=position.y;k=kind;hue=grow.w;float c=cos(grow.z),s=sin(grow.z);
      vec3 p=vec3(position.x*grow.y,position.y*grow.x,position.z*grow.y);p.xz=mat2(c,s,-s,c)*p.xz;n=normal;n.xz=mat2(c,s,-s,c)*n.xz;
      float gust=sin(time*.9+spot.x*.35+spot.z*.2)*.5+sin(time*2.3+spot.x*1.1+hue*6.)*.22+.35;
      float b=t*t*grow.x*(.13+.24*fract(hue*7.3))*(kind>.5?.45:1.);
      p.x+=b*(gust*.75+cos(hue*40.)*.7);p.z+=b*sin(hue*40.)*.6;p.y-=b*b*.25/max(grow.x,.1);
      vec4 q=modelMatrix*vec4(p+spot,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}`,
    fragmentShader: `varying float t,k,hue;varying vec3 w,n;uniform vec3 leaf,root,sky;${NOISE}${HAZE}
    void main(){vec3 V=nz(w-cameraPosition);vec3 N=nz(n);if(!gl_FrontFacing)N=-N;
      vec3 tip=mix(leaf*vec3(.7,.86,.8),leaf*vec3(1.6,1.12,.62),fract(hue*13.7));vec3 c=mix(root,tip*.62,smoothstep(.0,.95,t));
      if(k>.5)c=mix(vec3(.10,.045,.022),vec3(.2,.1,.05),.35+.3*vn(w.xy*18.));
      float back=pw(max(dot(V,at),0.),5.);
      vec3 li=sky*(.28+.3*t)+sun*power*(max(dot(N,at),0.)*.55+.12);
      c*=li*1.7;c+=(k>.5?.12:1.)*tip*sun*power*back*t*t*1.15;
      c+=sun*power*pw(1.-abs(dot(V,N)),3.)*back*.5*t;
      gl_FragColor=vec4(air(c,w,.0066),1.);}`,
  });
}

function bladeGeometry(seg = 5) {
  const g = new THREE.PlaneGeometry(1, 1, 2, seg), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5, x = p.getX(i) * (1 - Math.pow(t, 2.2)); p.setXYZ(i, x, t, -Math.abs(x) * 0.5); }
  g.computeVertexNormals(); g.setAttribute("kind", new THREE.BufferAttribute(new Float32Array(p.count), 1));
  return g;
}
function cattailGeometry() {
  const stalk = new THREE.CylinderGeometry(0.1, 0.16, 1, 5, 6, true); stalk.translate(0, 0.5, 0);
  const head = new THREE.CapsuleGeometry(0.62, 0.1, 5, 9); head.scale(1, 0.115, 1); head.translate(0, 0.86, 0);
  const hn = head.attributes.normal; for (let i = 0; i < hn.count; i++) { const l = Math.hypot(hn.getX(i), hn.getZ(i)) || 1; hn.setXYZ(i, hn.getX(i) / l, 0, hn.getZ(i) / l); }
  const mark = (g, v) => { g.setAttribute("kind", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1)); return g; };
  return mergeGeometries([mark(stalk, 0), mark(head, 1)]);
}
function plants(base, mat, list) {
  const g = new THREE.InstancedBufferGeometry(); g.index = base.index;
  for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]);
  const spot = new Float32Array(list.length * 3), grow = new Float32Array(list.length * 4);
  list.forEach((p, i) => { spot.set([p.x, p.y, p.z], i * 3); grow.set([p.h, p.w, p.a, p.c], i * 4); });
  g.setAttribute("spot", new THREE.InstancedBufferAttribute(spot, 3)); g.setAttribute("grow", new THREE.InstancedBufferAttribute(grow, 4));
  g.instanceCount = list.length;
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m;
}

function mound(rx, rz, h, seed) {
  const g = new THREE.SphereGeometry(1, 36, 14, 0, 6.2832, 0, 1.5708), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + Math.sin(v.x * 5 + seed) * 0.08 + Math.sin(v.z * 7 + seed * 2) * 0.07; p.setXYZ(i, v.x * rx * k, v.y * h - 0.05, v.z * rz * k); }
  g.computeVertexNormals(); return g;
}

/* ---------- Everything together ---------- */

export function buildWorld(scene, renderer, quality) {
  const rnd = rand(4242), world = {};
  const sky = makeSky(); scene.add(sky);
  scene.add(makeHills(), makePines(rnd));
  const water = makeWater(quality.water); scene.add(water); world.water = water;

  const soil = new THREE.ShaderMaterial({
    uniforms: U, vertexShader: `varying vec3 w,n;void main(){n=mat3(modelMatrix)*normal;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `varying vec3 w,n;uniform vec3 root,leaf,sky;${NOISE}${HAZE}void main(){float k=fbm(w.xz*3.);vec3 c=mix(root,leaf*.3,k*.6)*(sky*.5+.25);c+=sun*power*pw(max(dot(nz(n),at),0.),1.5)*.25*k;gl_FragColor=vec4(air(c,w,.0066),1.);}`,
  });
  const mat = plantMaterial(), blade = bladeGeometry(), tail = cattailGeometry();

  // Reed islands out in the water. These show up in the reflection.
  const reeds = [], tails = [];
  const islands = [[-15, -27, 5.2, 2.2], [17, -32, 6.4, 2.6], [-31, -46, 9, 3.5], [36, -52, 10, 4], [4, -58, 5, 1.8], [-9, -74, 8, 2.4], [25, -80, 11, 3]];
  islands.forEach(([x, z, rx, rz], i) => {
    const m = new THREE.Mesh(mound(rx, rz, 0.45, i), soil); m.position.set(x, 0, z); scene.add(m);
    const n = Math.round(rx * rz * 34 * quality.plants);
    for (let k = 0; k < n; k++) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 1.08, e = 1 - r * 0.55;
      const s = { x: x + Math.cos(a) * r * rx, y: 0.3 * (1 - r) - 0.05, z: z + Math.sin(a) * r * rz, a: rnd() * 6.3, c: rnd() };
      if (rnd() < 0.035) tails.push({ ...s, h: 1.9 + rnd() * 1.6, w: 0.11 }); else reeds.push({ ...s, h: (1 + rnd() * 2) * (0.5 + e * 0.8), w: 0.05 + rnd() * 0.05 });
    }
  });
  scene.add(plants(blade, mat, reeds), plants(tail, mat, tails));

  // The near bank, where the otter hides.
  const bank = new THREE.Mesh(mound(15, 3.6, 0.55, 3), soil); bank.position.set(0, -0.1, -4.6); bank.layers.set(NEAR_LAYER); scene.add(bank);
  const grass = [], near = [];
  for (let i = 0; i < 15000 * quality.plants; i++) {
    const z = -2.6 - rnd() * 5.2, x = (rnd() - 0.5) * (9 - z * 2.3), mid = Math.exp(-x * x * 0.09);
    grass.push({ x, y: 0, z, a: rnd() * 6.3, c: rnd(), h: (0.35 + rnd() * 0.62) * (1.05 - mid * 0.32) + (Math.abs(x) > 5 ? rnd() * 0.7 : 0), w: 0.022 + rnd() * 0.03 });
  }
  for (let i = 0; i < 70; i++) {
    const s = rnd() < 0.5 ? -1 : 1, z = -3.4 - rnd() * 4, x = s * (2.4 + rnd() * (3.6 - z * 0.4));
    near.push({ x, y: 0, z, a: rnd() * 6.3, c: rnd(), h: 1.1 + rnd() * 0.95, w: 0.055 });
  }
  for (const m of [plants(blade, mat, grass), plants(tail, mat, near)]) { m.layers.set(NEAR_LAYER); scene.add(m); }

  // Wet stones
  const stone = new THREE.MeshStandardMaterial({ color: "#39404a", roughness: 0.32, metalness: 0.05 });
  for (let i = 0; i < 16; i++) {
    const raw = new THREE.IcosahedronGeometry(0.3 + rnd() * 0.65, 5); raw.deleteAttribute("uv"); raw.deleteAttribute("normal"); const g = mergeVertices(raw), p = g.attributes.position, v = new THREE.Vector3(), f = rnd() * 9;
    for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k); const q = 1 + Math.sin(v.x * 4 + f) * 0.13 + Math.sin(v.y * 6 + f) * 0.09 + Math.sin(v.z * 5 - f) * 0.13; p.setXYZ(k, v.x * q * 1.4, v.y * q * 0.7, v.z * q); }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, stone), s = i % 2 ? 1 : -1; m.position.set(s * (3.5 + rnd() * 9), 0, -10.5 - rnd() * 9); scene.add(m);
  }

  // Low mist
  const mistMat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 u;varying vec3 w;void main(){u=uv;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `varying vec2 u;varying vec3 w;uniform float time;${NOISE}${HAZE}void main(){float n=fbm(vec2(w.x*.06+time*.03+w.z,w.y*.4-time*.02));float a=smoothstep(.3,.8,n)*smoothstep(0.,.12,u.y)*pw(1.-u.y,1.6)*smoothstep(0.,.15,u.x)*smoothstep(1.,.85,u.x);
      float g=pw(max(dot(nz(w-cameraPosition),at),0.),5.);gl_FragColor=vec4(haze*.9+sun*power*g*.6,a*.42);}`,
  });
  [[-24, 90, 4], [-40, 130, 6], [-66, 200, 9]].forEach(([z, w, h]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mistMat); m.position.set(0, h / 2, z); m.layers.set(NEAR_LAYER); scene.add(m); });

  // Seeds and fireflies drifting in the light
  const n = 260, pos = new Float32Array(n * 3), sd = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos.set([(rnd() - 0.5) * 34, 0.2 + rnd() * 7, -4 - rnd() * 24], i * 3); sd[i] = rnd(); }
  const mg = new THREE.BufferGeometry(); mg.setAttribute("position", new THREE.BufferAttribute(pos, 3)); mg.setAttribute("sd", new THREE.BufferAttribute(sd, 1));
  const motes = new THREE.Points(mg, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `${SAFE}attribute float sd;uniform float time;varying float a;void main(){vec3 p=position;float t=time*(.12+sd*.2)+sd*50.;p+=vec3(sin(t*1.3+sd*9.)*1.6,sin(t*.9)*.6,cos(t)*1.2);p.x=mod(p.x+time*.25+17.,34.)-17.;
      a=.35+.65*pw(.5+.5*sin(time*(1.+sd*2.)+sd*60.),3.);vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=(26.+sd*26.)/-v.z;}`,
    fragmentShader: `${SAFE}uniform vec3 sun;uniform float rain;varying float a;void main(){float d=length(gl_PointCoord-.5);float g=dn(.0,.5,d);gl_FragColor=vec4((sun+.15)*g*g*a*1.6*(1.-rain),1.);}`,
  }));
  motes.layers.set(NEAR_LAYER); motes.frustumCulled = false; scene.add(motes);

  // Lights for the ducks, otter and stones
  const key = new THREE.DirectionalLight("#fff", 3), fill = new THREE.HemisphereLight("#fff", "#223", 1), front = new THREE.DirectionalLight("#fff", 0.9);
  front.position.set(-3, 5, 8); scene.add(key, fill, front);
  for (const l of [key, fill, front]) l.layers.enableAll();
  scene.fog = new THREE.FogExp2("#fff", 0.008);

  // Image-based light from the sky itself, so feathers and stones pick up its colours.
  const pm = new THREE.PMREMGenerator(renderer), room = new THREE.Scene(), dome = new THREE.Mesh(sky.geometry, sky.material); room.add(dome);
  const relight = () => { const old = world.env; world.env = pm.fromScene(room, 0.02, 0.1, 10); scene.environment = world.env.texture; scene.environmentIntensity = 0.5; old?.dispose(); };

  // Rain: long thin streaks close to the camera
  const rn = 1400, rg = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1); rg.index = quad.index; rg.setAttribute("position", quad.attributes.position); rg.setAttribute("uv", quad.attributes.uv);
  const rs = new Float32Array(rn * 4); for (let i = 0; i < rs.length; i++) rs[i] = rnd(); rg.setAttribute("sd", new THREE.InstancedBufferAttribute(rs, 4)); rg.instanceCount = rn;
  const streaks = new THREE.Mesh(rg, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 sd;uniform float time;varying vec2 u;varying float f;void main(){u=uv;float z=-2.5-sd.y*17.;float sp=15.+sd.w*5.;float y=mod(sd.z*14.-time*sp,14.)-1.;
      vec3 p=vec3((sd.x-.5)*(6.-z*2.)+cameraPosition.x,y,z+cameraPosition.z);float h=.55+sd.w*.5;p.x+=position.x*(.008-z*.0009)+position.y*h*.09;p.x-=y*.09;p.y+=position.y*h;f=smoothstep(-20.,-8.,z)*.6+.4;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying vec2 u;varying float f;uniform vec3 haze,sky,sun;uniform float rain,power;void main(){float a=(1.-abs(u.x-.5)*2.)*smoothstep(0.,.5,u.y)*(1.-smoothstep(.8,1.,u.y));gl_FragColor=vec4((haze*.35+sky*.3+sun*power*.25)*a*f*rain*.42,1.);}` }));
  streaks.layers.set(NEAR_LAYER); streaks.frustumCulled = false; streaks.visible = false; scene.add(streaks);

  // Weather sits on top of the time of day
  let base = 1, wantFog = 0, wantRain = 0, litFor = "0 0";
  const wet = () => { const f = U.fog.value, q = U.rain.value; U.power.value = base * (1 - q * 0.35) * (1 - f * 0.2); key.intensity = 4.2 * U.power.value; scene.fog.density = 0.008 + f * 0.03 + q * 0.008; streaks.visible = q > 0.01; };
  world.weather = (kind, now) => { wantFog = kind === "fog" ? 1 : kind === "rain" ? 0.25 : 0; wantRain = kind === "rain" ? 1 : 0; if (now) { U.fog.value = wantFog; U.rain.value = wantRain; litFor = `${wantFog} ${wantRain}`; wet(); relight(); } };
  let from = null, to = MOODS[0], mix = 1;
  const apply = (a, b, k) => {
    for (const key of Object.keys(b)) {
      const u = U[key], v = b[key];
      if (typeof v === "number") u.value = a ? a[key] + (v - a[key]) * k : v;
      else if (v.isColor) a ? u.value.lerpColors(a[key], v, k) : u.value.copy(v);
      else (a ? u.value.lerpVectors(a[key], v, k) : u.value.copy(v)).normalize();
    }
    key.color.copy(U.sun.value); key.intensity = 4.2 * U.power.value; key.position.copy(U.at.value).multiplyScalar(50);
    fill.color.copy(U.sky.value); fill.groundColor.copy(U.deep.value); fill.intensity = 1.1;
    front.color.copy(U.cloud.value).lerp(U.sky.value, 0.5); front.intensity = 0.8;
    scene.fog.color.copy(U.haze.value); base = U.power.value; wet();
  };
  world.mood = (i, now) => { const m = MOODS[i % MOODS.length]; if (m === to && mix >= 1 && !now) return; from = now ? null : to; to = m; mix = now ? 1 : 0; if (now) { apply(null, to, 1); relight(); } };
  let lit = 0;
  world.tick = (dt, cam) => {
    U.time.value += dt; sky.position.copy(cam.position);
    const go = (u, v) => (u.value += Math.sign(v - u.value) * Math.min(Math.abs(v - u.value), dt / 4)); go(U.fog, wantFog); go(U.rain, wantRain); wet();
    if (U.fog.value === wantFog && U.rain.value === wantRain && mix === 1 && litFor !== `${wantFog} ${wantRain}`) { litFor = `${wantFog} ${wantRain}`; relight(); }
    if (mix < 1) { mix = Math.min(1, mix + dt / 5); apply(from, to, mix * mix * (3 - 2 * mix)); if (mix - lit > 0.2 || mix === 1) { relight(); lit = mix === 1 ? 0 : mix; } }
  };
  const lots = []; scene.traverse((o) => { if (o.geometry?.attributes.spot) lots.push([o.geometry, o.geometry.instanceCount]); });
  world.density = (k) => lots.forEach(([g, n]) => (g.instanceCount = Math.round(n * k)));
  world.mood(0, true);
  return world;
}
