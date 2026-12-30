// Printed and engraved lettering, plus the hairspring ribbon and the bench tools.
import * as THREE from 'three';
import { mat } from './materials.js';
const F = "Barlow,'Helvetica Neue',Arial,sans-serif";
function canvas(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const ink = (map, o = {}) => new THREE.MeshStandardMaterial({ map, transparent: true, roughness: .5, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false, ...o });
// lettering on an arc around the movement axis, on a face looking at the rotor
function arc(text, r, mid, size, z, color = '#3b3935') {
  const px = 90, w = Math.ceil(text.length * size * .72 * px) + 60, h = Math.ceil(size * 1.5 * px), t = canvas(w, h, (c, W, H) => { c.font = `600 ${size * px}px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.letterSpacing = size * px * .08 + 'px'; c.fillStyle = 'rgba(255,255,255,.55)'; c.fillText(text, W / 2 + 1.5, H * .54 + 2.5); c.fillStyle = color; c.fillText(text, W / 2, H * .54); });
  const span = w / px / r, n = 48, p = [], u = [], ix = []; for (let i = 0; i <= n; i++) for (let j = 0; j < 2; j++) { const a = mid - span / 2 + span * i / n, q = r + (j ? -1 : 1) * h / px / 2; p.push(Math.cos(a) * q, Math.sin(a) * q, z); u.push(i / n, j); }
  for (let i = 0; i < n; i++) { const k = i * 2; ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); return new THREE.Mesh(g, ink(t, { side: THREE.DoubleSide }));
}
export function marks(add, cal) {
  const sw = cal === 'sw200-1';
  add('13', arc((sw ? '26' : '25') + ' JEWELS', 11.35, -Math.PI / 2, .72, 2.627)); add('1', arc(sw ? 'SW200-1' : '2824-2', 12.0, -.02, .62, 1.806));
  // date ring, seen from the dial: 12 o'clock is +x, the window at 3 is +y
  const R = 11.65, W = 2048, k = W / 2 / R, t = canvas(W, W, c => { c.translate(W / 2, W / 2); c.fillStyle = '#050506'; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let d = 1; d <= 31; d++) { const a = (22 - d) * 2 * Math.PI / 31; c.save(); c.rotate(a); c.translate(10.28 * k, 0); c.scale(.86, 1); c.font = `600 ${1.92 * k}px ${F}`; c.fillText(String(d), 0, .06 * k); c.restore(); } });
  const g = new THREE.RingGeometry(8.9, R - .03, 128, 1), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); u.setXY(i, (y / R + 1) / 2, (x / R + 1) / 2); } g.setIndex([...g.index.array].reverse()); g.translate(0, 0, .157); g.computeVertexNormals(); add('36', new THREE.Mesh(g, ink(t, { roughness: .6, envMapIntensity: .35 })));
}
// ---- hairspring: flat ribbon from the collet to the stud, breathing with the balance
export function hairspring(cx, cy, stud) {
  const N = 900, turns = 12.2, r0 = .56, r1 = 2.42, z0 = 2.41, z1 = 2.545, w = .017, g = new THREE.BufferGeometry(), pos = new Float32Array((N + 1) * 4 * 3), nor = new Float32Array((N + 1) * 4 * 3), ix = [];
  for (let i = 0; i < N; i++) { const a = i * 4, b = a + 4; ix.push(a, a + 1, b, b, a + 1, b + 1, a + 2, b + 2, a + 3, b + 2, b + 3, a + 3, a + 1, a + 3, b + 1, b + 1, a + 3, b + 3, a, b, a + 2, b, b + 2, a + 2); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(ix); const a1 = stud * Math.PI / 180, a0 = a1 - turns * 2 * Math.PI;
  const set = th => { for (let i = 0; i <= N; i++) { const s = i / N, s2 = Math.min(1, s / .955), k = Math.max(0, (s - .955) / .045), e = k * k * (3 - 2 * k), a = a0 + (a1 - a0) * s + th * (1 - s), br = 1 - th * .010 * Math.sin(Math.PI * s), r = (r0 + (r1 - r0) * s2 + (2.93 - r1) * e) * br, c = Math.cos(a), q = Math.sin(a); for (let j = 0; j < 4; j++) { const o = (i * 4 + j) * 3, R = r + (j < 2 ? -w : w); pos[o] = cx + c * R; pos[o + 1] = cy + q * R; pos[o + 2] = j % 2 ? z1 : z0; const f = j < 2 ? -1 : 1; nor[o] = c * f; nor[o + 1] = q * f; nor[o + 2] = 0; } } g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; };
  set(0); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, 2.5), 3.4); const m = mat('spring').clone(); m.onBeforeCompile = mat('spring').onBeforeCompile; m.customProgramCacheKey = mat('spring').customProgramCacheKey; m.side = THREE.DoubleSide; const me = new THREE.Mesh(g, m); me.castShadow = me.receiveShadow = true; me.userData.set = set; return me;
}
// ---- tools, tip at the origin, standing on +z
const lathe = (pts, m, n = 40) => { const me = new THREE.Mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n).rotateX(Math.PI / 2), m); me.castShadow = me.receiveShadow = true; return me; };
export function tools() {
  const d = new THREE.Group(), blade = new THREE.Mesh(new THREE.BoxGeometry(1.0, .16, 1.3).translate(0, 0, .65), mat('polish')); blade.castShadow = true;
  d.add(blade, lathe([[0, .9], [.35, .9], [.55, 2.6], [.55, 13], [.9, 13.4], [.9, 16], [1.35, 16.3], [1.35, 17], [0, 17]], mat('steel')), lathe([[0, 16.8], [1.9, 16.9], [2.05, 17.3], [2.05, 34], [1.7, 35], [1.2, 35.4], [1.2, 36.2], [0, 36.2]], mat('toolblk')), lathe([[0, 36.2], [2.3, 36.3], [2.5, 36.7], [2.5, 38], [2.2, 38.5], [0, 38.6]], mat('toolred')));
  for (let i = 0; i < 14; i++) { const g = lathe([[2.03, 18 + i * 1.1], [2.13, 18.2 + i * 1.1], [2.13, 18.5 + i * 1.1], [2.03, 18.7 + i * 1.1]], mat('toolblk'), 32); d.add(g); }
  const t = new THREE.Group(), arm = s => { const g = new THREE.BufferGeometry(), S = [[0, .10, .07], [4, .35, .12], [14, 1.3, .35], [40, 2.2, .45], [70, 2.4, .5]], off = z => s * (.05 + 2.6 * Math.sin(Math.min(1, z / 60) * Math.PI) * .9 + .2 * z / 70), p = [], ix = []; for (const [z, w, h] of S) for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) p.push(off(z) + s * b * h, a * w, z); for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < 4; j++) { const a = i * 4 + j, b = i * 4 + (j + 1) % 4; s > 0 ? ix.push(a, b, a + 4, b, b + 4, a + 4) : ix.push(a, a + 4, b, b, a + 4, b + 4); } ix.push(0, 2, 1, 0, 3, 2); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); const q = g.toNonIndexed(); q.computeVertexNormals(); const m = new THREE.Mesh(q, mat('steelb').clone()); m.material.side = THREE.DoubleSide; m.castShadow = true; return m; };
  t.arms = [arm(-1), arm(1)]; t.add(...t.arms); return { driver: d, tweezers: t };
}
export function holder() {
  const g = new THREE.Group(), m = mat('holder'), base = new THREE.Mesh(new THREE.BoxGeometry(17, 30, 1.2).translate(-1.5, 0, 1.4), m); g.add(base);
  for (const s of [-1, 1]) { const sh = new THREE.Shape(), a0 = Math.PI / 2 - .46, a1 = Math.PI / 2 + .46, r = 12.86; sh.moveTo(-5.7, s * 15.4); for (let i = 0; i <= 40; i++) { const a = a1 + (a0 - a1) * i / 40; sh.lineTo(Math.cos(a) * r, s * Math.sin(a) * r); } sh.lineTo(5.7, s * 15.4); const e = new THREE.ExtrudeGeometry(sh, { depth: 3.3, bevelEnabled: true, bevelSize: .12, bevelThickness: .12, bevelSegments: 2 }); e.translate(0, 0, 2.1); g.add(new THREE.Mesh(e, m)); }
  g.traverse(o => { o.castShadow = o.receiveShadow = true; }); return g;
}
export function mat_(w, depth) { // bench mat with printed slots; the texture is drawn by the caller
  const c = document.createElement('canvas'), px = 26; c.width = w * px; c.height = Math.min(4096, Math.ceil(depth * px)); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, t, px: c.height / depth };
}
export { F };
