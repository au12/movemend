import * as THREE from 'three';
// ---------- studio environment, drawn as a high-range panorama
export function studio(renderer, dark) {
  const W = 1536, H = 768, d = new Float32Array(W * H * 4);
  const boxes = [ // azimuth from viewer, elevation, half width, half height, power, edge, tint
    [-26, 70, .50, .30, 15, .12, [1, .985, .96]], [-78, 24, .20, .95, 13, .06, [1, .98, .95]], [62, 26, .16, .95, 10, .06, [.93, .965, 1]],
    [166, 38, .85, .22, 8, .10, [1, 1, 1]], [20, 50, .12, .12, 10, .05, [1, 1, 1]], [118, 58, .10, .5, 6, .08, [1, .96, .9]]
  ].map(([az, el, hw, hh, p, e, c]) => {
    const a = az * Math.PI / 180, b = el * Math.PI / 180, n = new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)), u = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
    return { n, u, v: new THREE.Vector3().crossVectors(n, u), hw, hh, p, e, c };
  });
  const base = dark ? .10 : .20, sm = (a, e) => { const q = Math.min(1, Math.max(0, (1 + e - a) / (2 * e))); return q * q * (3 - 2 * q); };
  for (let y = 0; y < H; y++) {
    const th = (.5 - (y + .5) / H) * Math.PI, sy = Math.sin(th), cy = Math.cos(th);
    for (let x = 0; x < W; x++) {
      const ph = ((x + .5) / W - .5) * 2 * Math.PI, dx = Math.cos(ph) * cy, dz = Math.sin(ph) * cy; let g = sy > 0 ? base * (1 - .45 * sy) : base * (dark ? .7 : 1.2) * (1 + .3 * sy), r = g, gg = g * .99, b = g * .975;
      for (const k of boxes) {
        const t = k.n.x * dx + k.n.y * sy + k.n.z * dz; if (t < .15) continue;
        const u = Math.abs((k.u.x * dx + k.u.y * sy + k.u.z * dz) / t) / k.hw, v = Math.abs((k.v.x * dx + k.v.y * sy + k.v.z * dz) / t) / k.hh; if (u > 1.2 || v > 1.2) continue;
        const m = sm(u, k.e) * sm(v, k.e) * k.p * (1 - .45 * Math.min(1, u * u * .5 + v * v * .5)); r += m * k.c[0]; gg += m * k.c[1]; b += m * k.c[2];
      }
      const i = ((H - 1 - y) * W + x) * 4; d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 1;
    }
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  const g = new THREE.PMREMGenerator(renderer), out = g.fromEquirectangular(t); g.dispose(); t.dispose(); return out.texture;
}
// ---------- surface library. finish: pearl = overlapping spotting, stripes = Geneva stripes, sun = radial brushing, turn = lathe marks, grain = blasted
export const uni = { uCut: { value: 0 }, uDeco: { value: 1 } }, cutPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
const D = {
  plate:   { color: 0xc6c3bc, roughness: .33, metalness: 1, pearl: .30, rv: .05 },
  bridge:  { color: 0xcbc8c1, roughness: .30, metalness: 1, stripes: 2.05, rv: .04 },
  bridge2: { color: 0xc8c5be, roughness: .31, metalness: 1, stripes: 1.55, rv: .04 },
  rotor:   { color: 0xbdbab4, roughness: .29, metalness: 1, stripes: 2.6, rv: .04 },
  steel:   { color: 0xbdbbb6, roughness: .20, metalness: 1, turn: .05, rv: .06 },
  steelb:  { color: 0xb4b2ad, roughness: .28, metalness: 1, grain: .035, rv: .08 },
  polish:  { color: 0xc9c7c2, roughness: .11, metalness: 1, rv: .04 },
  pinion:  { color: 0xb5b3ae, roughness: .16, metalness: 1, rv: .05 },
  screw:   { color: 0xc4c2bd, roughness: .13, metalness: 1, rv: .05 },
  ratchet: { color: 0xc1bfb9, roughness: .26, metalness: 1, sun: .30, rv: .05 },
  barrel:  { color: 0xd4b06a, roughness: .30, metalness: 1, turn: .08, rv: .05 },
  gilt:    { color: 0xdcb566, roughness: .24, metalness: 1, sun: .10, rv: .05 },
  brass:   { color: 0xcfab62, roughness: .25, metalness: 1, turn: .05, rv: .06 },
  brassn:  { color: 0xbfbbb1, roughness: .32, metalness: 1, turn: .05, rv: .05 },
  balance: { color: 0xe0b970, roughness: .15, metalness: 1, turn: .03, rv: .04 },
  gold:    { color: 0xe4bb66, roughness: .16, metalness: 1, rv: .05 },
  rev:     { color: 0x9a6a48, roughness: .32, metalness: 1, sun: .06, rv: .06 },
  blued:   { color: 0x24408c, roughness: .17, metalness: 1, rv: .05 },
  spring:  { color: 0x8f98ad, roughness: .20, metalness: 1, rv: .04 },
  crown:   { color: 0x85837f, roughness: .34, metalness: 1, grain: .03, rv: .06 },
  date:    { color: 0xf3f1ea, roughness: .42, metalness: 0, clearcoat: .25, clearcoatRoughness: .3 },
  ruby:    { color: 0x6d0018, roughness: .06, metalness: 0, ruby: 1, clearcoat: 1, clearcoatRoughness: .02, ior: 1.76, specularIntensity: 1 },
  toolblk: { color: 0x17181a, roughness: .5, metalness: 0, grain: .05 }, toolred: { color: 0x8f1b1e, roughness: .38, metalness: 0, clearcoat: .3 },
  holder:  { color: 0x3a3c40, roughness: .42, metalness: .85, turn: .06, rv: .05 }, wood: { color: 0xc9a878, roughness: .7, metalness: 0, grain: .06 }
};
const NOISE = `
float h3(vec3 p){p=fract(p*.3183099+vec3(.1,.17,.13));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1)),f.x),f.y),f.z);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(fract(sin(i*127.1)*43758.5),fract(sin((i+1.)*127.1)*43758.5),f);}`;
const cache = {};
export const allMats = () => Object.values(cache);
export function mat(name, axis) { // axis: center of turning marks, in part coordinates
  const key = name + (axis ? axis.join() : ''); if (cache[key]) return cache[key];
  const { grain, turn, sun, pearl, stripes, ruby, rv = 0, ...p } = D[name] || D.steel; p.color = new THREE.Color(p.color); if (p.ior === undefined) delete p.ior;
  const m = new THREE.MeshPhysicalMaterial(p); m.name = name; m.clipShadows = true; m.userData = { ruby }; const c = axis || [0, 0], cc = p.color.clone().multiplyScalar(ruby ? .8 : .62), F = v => v.toFixed(4);
  let bump = '', rough = `roughnessFactor=clamp(roughnessFactor+${F(rv)}*(n3(vO*4.1)+n3(vO*11.3)-1.),.03,1.);`;
  if (grain) bump += `{float fd=length(fwidth(vO))*70.;float k=${F(grain * .55)}*clamp(1.5-fd,.10,1.);vec3 q=vO*70.;float a=n3(q);vec3 g=vec3(n3(q+vec3(.4,0,0))-a,n3(q+vec3(0,.4,0))-a,n3(q+vec3(0,0,.4))-a);W-=g*k*3.;}`;
  if (turn) bump += `{vec2 e=vO.xy-C;float r=max(length(e),.001);e/=r;float fd=length(fwidth(vO))*38.;float k=${F(turn)}*clamp(1.8-fd,.12,1.);W.xy+=e*(n1(r*38.)+n1(r*91.)*.6-.8)*k*abs(vON.z);W.z+=(n1(vO.z*38.)-.5)*k*(1.-abs(vON.z));}`;
  if (sun) bump += `{vec2 e=vO.xy-C;float a=atan(e.y,e.x),r=length(e);float k=${F(sun)}*clamp(1.6-length(fwidth(vO))*20.,.25,1.)*step(.7,abs(vON.z));W.xy+=vec2(-e.y,e.x)/max(r,.01)*(n1(a*95.+floor(r*2.)*.0)+n1(a*233.)*.7-.85)*k;}`;
  if (pearl) bump += `if(uDeco>.5&&abs(vON.z)>.92){float s=.62;vec2 g=vO.xy/s,b=floor(g);vec2 best=vec2(9.);float top=-1e9;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 cc=b+vec2(i,j)+.5+vec2(mod(b.y+float(j),2.)*.5-.25,0.);vec2 d=g-cc;float o=cc.x*.73+cc.y*7.31;if(dot(d,d)<.66&&o>top){top=o;best=d;}}
    if(top>-1e8&&best.x<8.){float r=length(best);vec2 e=best/max(r,.001);float k=${F(pearl)}*clamp(1.7-length(fwidth(vO))*26.,.18,1.);W.xy+=e*((n1(r*30.)-.5)*k+.11*r*sign(vON.z)*clamp(2.-length(fwidth(vO))*8.,0.,1.));}}`;
  if (stripes) bump += `if(uDeco>.5&&abs(vON.z)>.92){float s=${F(stripes)};float u=(vO.x*.5+vO.y*.8660)/s,t=fract(u);vec2 a=vec2(.5,.8660);float w=(t-.5);float k=clamp(1.6-length(fwidth(vO))*22.,.2,1.);float v=dot(vO.xy,vec2(-.8660,.5));W.xy+=a*(w*.23+(n1((v+w*w*1.3)*46.+floor(u)*17.)-.5)*.05*k)*sign(vON.z);W.xy+=vec2(-.8660,.5)*(n1((v+w*w*1.3)*46.+floor(u)*17.)-.5)*.17*k;}`;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vON;varying mat3 vNM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;vON=normal;vNM=normalMatrix;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO,vON;varying mat3 vNM;uniform float uCut,uDeco;${NOISE}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{const vec2 C=vec2(${F(c[0])},${F(c[1])});vec3 W=vec3(0.);${bump}normal=normalize(normal+(gl_FrontFacing?1.:-1.)*(vNM*W));}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${ruby ? 'float rf=pow(1.-abs(dot(normalize(vViewPosition),normal)),1.6);totalEmissiveRadiance+=vec3(.26,.002,.018)*(.05+.42*rf);' : ''}`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>\nif(uCut>.5&&!gl_FrontFacing){float hh=step(.72,fract((gl_FragCoord.x+gl_FragCoord.y)/11.));gl_FragColor=vec4(vec3(${F(cc.r)},${F(cc.g)},${F(cc.b)})*(1.-.25*hh),1.);}`);
  };
  m.customProgramCacheKey = () => key; return cache[key] = m;
}
