// Camera finish: light rays, bloom, tone mapping, a gentle grade.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { Pass, FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { U, SAFE } from "./world.js";

const VS = `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`;

// Drops any broken pixel before bloom can spread it, borrowing a neighbour's colour instead.
class Clean extends Pass {
  constructor() {
    super(); this.q = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, haze: U.haze }, vertexShader: VS,
      fragmentShader: `varying vec2 v;uniform sampler2D t;uniform vec3 haze;${SAFE}bool bad(vec3 c){return broken(c.r)||broken(c.g)||broken(c.b);}
      void main(){ivec2 p=ivec2(gl_FragCoord.xy),m=textureSize(t,0)-1;vec3 c=texelFetch(t,p,0).rgb;
        for(int i=1;i<4&&bad(c);i++){c=texelFetch(t,min(p+ivec2(i*2,i),m),0).rgb;}
        if(bad(c))c=haze*.5;gl_FragColor=vec4(clamp(c,0.,60.),1.);}` }));
  }
  render(r, write, read) { this.q.material.uniforms.t.value = read.texture; r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r); }
}

class Rays extends Pass {
  constructor(cam) {
    super(); this.cam = cam; this.sunAt = new THREE.Vector3();
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    this.blur = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, s: { value: new THREE.Vector2() }, on: { value: 1 } }, vertexShader: VS,
      fragmentShader: `varying vec2 v;uniform sampler2D t;uniform vec2 s;uniform float on;float r(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
      void main(){vec2 d=(s-v)*.62/26.;vec2 p=v+d*r(gl_FragCoord.xy);vec3 c=vec3(0.);float w=1.;for(int i=0;i<26;i++){vec3 q=texture2D(t,clamp(p,.001,.999)).rgb;q=min(max(q-1.7,0.),vec3(3.));c+=q*w*(1.-smoothstep(0.,.75,distance(p,s)));w*=.955;p+=d;}
      gl_FragColor=vec4(c/26.*on,1.);}` }));
    this.add = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { a: { value: null }, b: { value: null } }, vertexShader: VS,
      fragmentShader: `varying vec2 v;uniform sampler2D a,b;void main(){gl_FragColor=vec4(texture2D(a,v).rgb+texture2D(b,v).rgb*.36,1.);}` }));
  }
  setSize(w, h) { this.rt.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2)); }
  render(r, write, read) {
    const p = this.sunAt.copy(U.at.value).multiplyScalar(100).add(this.cam.position).project(this.cam), b = this.blur.material.uniforms;
    b.t.value = read.texture; b.s.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5); b.on.value = p.z < 1 ? 1 : 0;
    r.setRenderTarget(this.rt); this.blur.render(r);
    this.add.material.uniforms.a.value = read.texture; this.add.material.uniforms.b.value = this.rt.texture;
    r.setRenderTarget(this.renderToScreen ? null : write); this.add.render(r);
  }
}

class Grade extends Pass {
  constructor() {
    super(); this.u = { t: { value: null }, time: U.time, hit: { value: 0 }, dim: { value: 0 } };
    this.q = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.u, vertexShader: VS,
      fragmentShader: `varying vec2 v;uniform sampler2D t;uniform float time,hit,dim;float r(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
      void main(){vec2 d=v-.5;float l=dot(d,d);vec2 o=d*l*(.006+hit*.03);vec3 c=vec3(texture2D(t,v+o).r,texture2D(t,v).g,texture2D(t,v-o).b);
      float y=dot(c,vec3(.3,.59,.11));c=mix(vec3(y),c,1.1);c=mix(c,c*c*(3.-2.*c),.28);c*=1.-l*.75;c*=1.-dim*.45;c+=(r(v+fract(time))-.5)*.018;gl_FragColor=vec4(c,1.);}` }));
  }
  render(r, write, read) { this.u.t.value = read.texture; r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r); }
}

export function buildLook(renderer, scene, cam, quality) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: quality.msaa });
  const c = new EffectComposer(renderer, rt), rays = new Rays(cam), bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.62, 1.25), grade = new Grade();
  c.addPass(new RenderPass(scene, cam)); c.addPass(new Clean()); c.addPass(rays); c.addPass(bloom); c.addPass(new OutputPass()); c.addPass(grade);
  return { composer: c, rays, bloom, grade };
}
