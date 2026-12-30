// Where every part is at any moment. Bench frame: x right, y away, z up, millimeters. No drawing here, so the tests can run it too.
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = (ax, a) => new THREE.Quaternion().setFromAxisAngle(ax, a), X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), PI = Math.PI;
export const ease = u => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
export const MID = 1.8, HOLD = 5.2, TRAY = { x: 50, y: 19 };
const SPIN = Q(Z, -PI / 2), FLIP = Q(X, PI), BACK = SPIN.clone(), DIAL = FLIP.clone().multiply(SPIN);
export class World {
  constructor(man, guide) {
    this.man = man; this.g = guide; this.leaf = {}; this.body = {};
    for (const p of man.parts) { const a = V(...p.box[0]), b = V(...p.box[1]); this.leaf[p.id] = p; this.body[p.id] = { id: p.id, a, b, c: a.clone().add(b).multiplyScalar(.5), kids: [p.id] }; }
    for (const u in guide.units) { const k = guide.units[u].kids, a = V(1e9, 1e9, 1e9), b = V(-1e9, -1e9, -1e9); for (const i of k) { a.min(this.body[i].a); b.max(this.body[i].b); } this.body[u] = { id: u, a, b, c: a.clone().add(b).multiplyScalar(.5), kids: k, unit: true }; }
    this.use(Object.keys(guide.calibers)[0]);
  }
  use(cal) { this.cal = cal; this.gone = new Set(this.man.parts.filter(p => p.meshes.every(m => m.only && m.only !== cal)).map(p => p.id)); if (cal === 'sw200-1') this.gone.add('42'); }
  has(id) { return !this.gone.has(id); }
  // ---- timeline
  need(goals) { const S = this.g.steps, o = new Set(), f = id => { if (!o.has(id)) { o.add(id); S.find(s => s.id === id).needs.forEach(f); } }; (goals === 'all' ? S.map(s => s.id) : goals).forEach(f); return S.filter(s => o.has(s.id)); }
  dims(b, q) { let lo = V(1e9, 1e9, 1e9), hi = V(-1e9, -1e9, -1e9); for (let i = 0; i < 8; i++) { const p = V(i & 1 ? b.b.x : b.a.x, i & 2 ? b.b.y : b.a.y, i & 4 ? b.b.z : b.a.z).sub(b.c).applyQuaternion(q); lo.min(p); hi.max(p); } return [lo, hi]; }
  plan(steps) {
    this.ev = {}; this.flips = []; this.tools = []; this.tray = []; this.let = null; let t = 0, side = steps.find(s => !s.bench)?.side || 'back', x = -TRAY.x, y = TRAY.y, row = 0; this.side0 = side;
    const slot = (b, q, step, label) => { const [lo, hi] = this.dims(b, q), w = hi.x - lo.x, d = hi.y - lo.y; if (x + w > TRAY.x) { x = -TRAY.x; y += row + 2.8; row = 0; } const c = V(x - lo.x, y + 2.2 - lo.y, -lo.z + .82); this.tray.push({ x, y, w, d, step, label, id: b.id }); x += w + 1.8; row = Math.max(row, d + 2.2); return { c, q }; };
    this.path = steps.map((s, n) => {
      const T0 = t; if (!s.bench && s.side !== side) { this.flips.push([t, t + 1.9, side === 'back' ? 0 : 1, s.side === 'back' ? 0 : 1]); side = s.side; t += 2; }
      const up = s.bench ? 'dial' : s.side, ops = s.ops.filter(o => this.g.units[o[1]] || this.has(o[1])); let end = t;
      ops.forEach(([v, id], i) => {
        const b = this.body[id]; if (v === 'letdown') { this.let = [t, t + 3.2, n]; t += 3.4; end = t; return; }
        const dur = v === 'screw' ? 1.7 : v === 'pull' ? 1.7 : 1.45, e = { t0: t, t1: t + dur, v, id, b, step: n }, scr = v === 'screw';
        let q = up === 'back' ? BACK : DIAL; if (b.unit && id !== 'rotor' && id !== 'datecover') q = DIAL; if (scr) { const s_ = this.leaf[id].up || 1; q = Q(Z, -.35).multiply(Q(Y, (s_ > 0 ? 1 : -1) * PI / 2)); }
        e.to = slot(b, q, n, ops.findIndex(o => o[0] !== 'letdown') === i); for (const k of b.kids) (this.ev[k] ||= []).push(e); this.tools.push(e);
        const nx = ops[i + 1]; t += nx && nx[0] === v ? dur * (scr ? .55 : .72) : dur + .1; end = Math.max(end, e.t1);
      });
      t = end + .35; return { ...s, T0, T1: end, ops };
    });
    this.T1 = t; this.depth = y + row + 3; return this.path;
  }
  flipAt(T) { let f = this.side0 === 'back' ? 0 : 1; for (const [a, b, p, q] of this.flips) if (T >= a) f = T >= b ? q : p + (q - p) * ease((T - a) / (b - a)); return f; }
  move(f, lift = 1) { return { q: Q(X, PI * f).multiply(SPIN), c: V(0, 0, HOLD + (lift ? 15 * Math.sin(PI * f) : 0)) }; } // c = where the movement's mid-height axis point sits
  mat(p, cu) { const o = cu.clone().applyQuaternion(p.q); return new THREE.Matrix4().compose(p.c.clone().sub(o), p.q, V(1, 1, 1)); }
  anchor(id, T, upto) { // matrix of a part before event number `upto`
    const L = this.ev[id]; if (!upto) { const m = this.move(this.flipAt(T)); return this.mat(m, V(0, 0, MID)); } const e = L[upto - 1]; return this.mat(e.to, e.b.c);
  }
  pose(id, T) {
    const L = this.ev[id] || []; let n = 0; while (n < L.length && T >= L[n].t0) n++; if (!n) return this.anchor(id, T, 0); const e = L[n - 1]; if (T >= e.t1) return this.mat(e.to, e.b.c);
    const P = this.anchor(id, T, n - 1), c0 = e.b.c.clone().applyMatrix4(P), q0 = new THREE.Quaternion().setFromRotationMatrix(P), u = (T - e.t0) / (e.t1 - e.t0), scr = e.v === 'screw', cut = scr ? .55 : .42, dir = e.v === 'pull' ? X : Z, H = scr ? 6 : e.v === 'pull' ? 22 : 7; let c, q = q0;
    if (u < cut) { const k = u / cut; if (scr) { const th = Math.min(1, k / .75), s = this.turn(e, T); c = c0.clone().addScaledVector(Z, .95 * th + (k > .75 ? (H - .95) * ease((k - .75) / .25) : 0)); q = Q(Z, s).multiply(q0); } else c = c0.clone().addScaledVector(dir, H * ease(k)); }
    else { const k = ease((u - cut) / (1 - cut)), s = c0.clone().addScaledVector(dir, H); c = s.lerp(e.to.c, k); c.z += Math.sin(PI * k) * 3; q = (scr ? Q(Z, this.turn(e, T)).multiply(q0) : q0.clone()).slerp(e.to.q, k); }
    return this.mat({ c, q }, e.b.c);
  }
  turn(e, T) { const u = Math.min(1, Math.max(0, (T - e.t0) / (e.t1 - e.t0) / (.55 * .75))); return (this.leaf[e.id].left ? -1 : 1) * u * 2.5 * 2 * PI; } // seen from above: counterclockwise undoes a right-hand thread
  letAngle(T) { if (!this.let) return 0; const [a, b] = this.let; return ease((T - a) / (b - a)) * 2 * PI * 1.25; }
  // ---- exploded view
  layers() {
    if (this.off?.cal === this.cal) return this.off; const o = { cal: this.cal, z: {} }, S = this.g.steps, th = b => b.b.z - b.a.z, bench = Object.fromEntries(S.filter(s => s.bench).map(s => [s.bench, s]));
    for (const side of ['back', 'dial']) {
      const k = side === 'back' ? 1 : -1; let cum = 0; const list = S.filter(s => s.side === side && !s.bench).flatMap(s => s.ops.filter(p => p[0] !== 'letdown')).reverse(); let prev = '';
      for (const [v, id] of list) {
        if (!this.g.units[id] && !this.has(id)) continue; const b = this.body[id]; if (!(v === 'screw' && prev === 'screw')) cum += v === 'screw' ? 1.35 : v === 'pull' ? 0 : .45 + Math.min(1.5, th(b) * .62); prev = v;
        if (b.unit) { const kids = {}; let span = 0; if (bench[id]) { const ord = bench[id].ops.map(p => p[1]).reverse(); ord.forEach((i, n) => { kids[i] = -(n + 1) * 1.15; }); span = ord.length * 1.15; } else if (id === 'cock') { Object.assign(kids, { '23': 0, '23-stud': 0, '24-1': 1.9, '24-2': 2.8, '24-3': 3.6, '24-5': 4.4, '24-4': 4.8 }); } else if (id === 'rotor') { kids['31-2'] = -1.6; span = 1.6; } else if (id === 'datecover') kids['41-wheel'] = 1.1;
          cum += span; for (const i of b.kids) o.z[i] = k * cum + (kids[i] || 0) * (id === 'datecover' ? 1 : 1); if (id === 'cock') cum += 4.8; }
        else o.z[id] = k * cum;
      }
      o[side] = cum;
    }
    for (const id in this.leaf) o.z[id] ??= 0; o.z['1-2'] = -2.2; o.pull = ['4']; return this.off = o;
  }
  explode(id, e, flip) {
    const L = this.layers(), low = (flip ? L.back : L.dial) * e, m = this.move(flip, 0); m.c.z = HOLD + low * .98 + e * 2; const off = V(0, L.pull.includes(id) ? 9 * e : 0, L.z[id] * e); return this.mat(m, V(0, 0, MID)).multiply(new THREE.Matrix4().makeTranslation(off));
  }
  get span() { const L = this.layers(); return L.back + L.dial; }
}
