// Renderer. A still view keeps refining over many frames, so shadows go soft and edges go clean; a moving one gets a single fast pass.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { N8AOPass } from 'n8ao';
import { studio, uni } from './materials.js';
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', hal = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
export class Stage {
  constructor(view, canvas, small) {
    this.view = view; this.small = small; this.max = small ? 20 : 40; this.frame = 0; this.dirty = true; this.moving = false; this.env = {}; this.accum = [];
    const R = this.R = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); R.toneMapping = THREE.NoToneMapping; R.outputColorSpace = THREE.LinearSRGBColorSpace; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.localClippingEnabled = true;
    const S = this.scene = new THREE.Scene(); this.root = new THREE.Group(); this.root.rotation.x = -Math.PI / 2; S.add(this.root);
    this.cam = new THREE.PerspectiveCamera(24, 1, 2, 900);
    const k = this.key = new THREE.DirectionalLight(0xfff6ea, 2.3); k.castShadow = true; k.shadow.mapSize.setScalar(small ? 2048 : 4096); k.shadow.radius = 2; S.add(k, k.target);
    this.bg = { value: new THREE.Color() };
    const fm = new THREE.MeshStandardMaterial({ color: 0xbab7b0, roughness: .8, metalness: 0 });
    fm.onBeforeCompile = s => { s.uniforms.uBg = this.bg; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform vec3 uBg;float hh2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float nn2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh2(i),hh2(i+vec2(1,0)),f.x),mix(hh2(i+vec2(0,1)),hh2(i+vec2(1)),f.x),f.y);}')
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat gn=nn2(vW.xz*9.)*.5+nn2(vW.xz*21.)*.5;diffuseColor.rgb*=.96+.08*gn;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb=mix(gl_FragColor.rgb,uBg,smoothstep(80.,300.,length(vW.xz)));'); };
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(600, 64).rotateX(-Math.PI / 2), fm); this.floor.receiveShadow = true; S.add(this.floor);
    this.blend = new THREE.ShaderMaterial({ uniforms: { a: { value: null }, b: { value: null }, k: { value: 1 } }, vertexShader: VS, fragmentShader: 'varying vec2 u;uniform sampler2D a,b;uniform float k;void main(){vec4 q=min(texture2D(b,u),vec4(24.));gl_FragColor=mix(texture2D(a,u),q,k);}', depthTest: false, depthWrite: false });
    this.out = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, aa: { value: 1 } }, vertexShader: VS, fragmentShader: `varying vec2 u;uniform sampler2D t;uniform vec2 px;uniform float aa;
 vec3 agx(vec3 c){const mat3 A=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);const mat3 B=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);
 c=A*c;c=clamp((log2(max(c,1e-10))+12.47393)/(4.026069+12.47393),0.,1.);vec3 x2=c*c,x4=x2*x2;c=15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232;c=pow(max(c,0.),vec3(1.2));float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.24);return B*c;}
 vec3 s(vec2 o){return agx(texture2D(t,u+o*px).rgb);}
 void main(){vec3 c=s(vec2(0));if(aa>.5){vec3 n=s(vec2(0,1)),q=s(vec2(0,-1)),e=s(vec2(1,0)),w=s(vec2(-1,0));vec3 L=vec3(.3,.6,.1);float a=dot(n,L),b=dot(q,L),d=dot(e,L),f=dot(w,L),m=dot(c,L);float r=max(max(a,b),max(d,f))-min(min(a,b),min(d,f));if(r>.06){vec2 g=normalize(vec2(a-b,-(d-f))+1e-5);c=(c*2.+s(g*.75)+s(-g*.75)+(n+q+e+w)*.25)/5.;}}
 float v=length(u-.5);c*=1.-.16*v*v;float g=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);gl_FragColor=vec4(c+(g-.5)*.008,1.);}`, depthTest: false, depthWrite: false });
    this.quad = new FullScreenQuad(this.blend);
    const c = this.ctl = new OrbitControls(this.cam, canvas); Object.assign(c, { enableDamping: false, minDistance: 9, maxDistance: 340, maxPolarAngle: 1.56, zoomSpeed: .8 }); c.addEventListener('change', () => this.dirty = true);
  }
  theme(d) {
    const B = new THREE.Color(d ? 0x2a2928 : 0xd3d0ca).multiplyScalar(d ? 1.1 : 1.75); this.scene.background = B; this.bg.value.copy(B); this.env[d] ||= studio(this.R, d); this.scene.environment = this.env[d]; this.scene.environmentIntensity = d ? .82 : .70;
    this.floor.material.color.set(d ? 0x2b2a29 : 0xbab7b0); this.floor.material.envMapIntensity = d ? .9 : .84; this.key.intensity = d ? 1.9 : 2.7; this.dirty = true;
  }
  resize() {
    const w = this.view.clientWidth, h = this.view.clientHeight; if (!w || !h) return; const dpr = Math.min(devicePixelRatio || 1, this.small ? 1.75 : 2, Math.sqrt((this.small ? 1.5e6 : 3.4e6) / (w * h))), R = this.R;
    R.setPixelRatio(dpr); R.setSize(w, h, false); const W = Math.floor(w * dpr), H = Math.floor(h * dpr); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.comp?.dispose(); this.accum.forEach(a => a.dispose());
    const c = this.comp = new EffectComposer(R, new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType })); c.setPixelRatio(1); c.renderToScreen = false;
    this.ao = new N8AOPass(this.scene, this.cam, W, H); Object.assign(this.ao.configuration, { aoRadius: 1.5, distanceFalloff: .8, intensity: 3.0, aoSamples: this.small ? 8 : 12, denoiseSamples: 4, denoiseRadius: 8, gammaCorrection: false, halfRes: this.small }); c.addPass(this.ao);
    const T = R.extensions.has('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType; this.accum = [0, 1].map(() => new THREE.WebGLRenderTarget(W, H, { type: T, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })); this.out.uniforms.px.value.set(1 / W, 1 / H); this.dirty = true;
  }
  render() {
    if (this.dirty) { this.frame = 0; this.dirty = false; } if (this.frame >= this.max) return false;
    const { R, cam, ctl, key } = this, i = this.frame, w = R.domElement.width, h = R.domElement.height, a = hal(i + 1, 5) * 6.283, r = Math.sqrt(hal(i + 1, 7)) * (i ? 14 : 0), t = ctl.target, dist = cam.position.distanceTo(t);
    // shadow box follows the view, so a close-up gets fine shadows
    const e = Math.min(80, Math.max(9, dist * .55)), sc = key.shadow.camera; if (Math.abs(sc.right - e) > e * .02) { sc.left = sc.bottom = -e; sc.right = sc.top = e; sc.near = 20; sc.far = 330; sc.updateProjectionMatrix(); } key.shadow.bias = -.00006 - e * 2e-6; key.shadow.normalBias = e / 2400;
    key.target.position.copy(t); key.position.set(t.x - 62 + Math.cos(a) * r, t.y + 130, t.z + 58 + Math.sin(a) * r);
    const p0 = cam.position.clone(), q0 = cam.quaternion.clone();
    if (i) { cam.setViewOffset(w, h, hal(i, 2) - .5, hal(i, 3) - .5, w, h); const b = hal(i, 11) * 6.283, s = Math.sqrt(hal(i, 13)) * dist * .0035; cam.translateX(Math.cos(b) * s); cam.translateY(Math.sin(b) * s); cam.lookAt(t); }
    this.ao.configuration.intensity = uni.uCut.value ? 0 : 3; this.comp.render(); if (i) { cam.clearViewOffset(); cam.position.copy(p0); cam.quaternion.copy(q0); }
    const B = this.blend.uniforms; B.a.value = this.accum[0].texture; B.b.value = this.comp.readBuffer.texture; B.k.value = 1 / (i + 1); this.quad.material = this.blend; R.setRenderTarget(this.accum[1]); this.quad.render(R); this.accum.reverse();
    this.out.uniforms.t.value = this.accum[0].texture; this.out.uniforms.aa.value = i < 6 ? 1 : 0; this.quad.material = this.out; R.setRenderTarget(null); this.quad.render(R); this.frame++; return true;
  }
}
