import './style.css';
import * as THREE from 'three';
import { Stage } from './stage.js';
import { mat, allMats, uni, cutPlane } from './materials.js';
import { World, TRAY, MID, ease } from './world.js';
import { angles, winding } from './run.js';
import { marks, hairspring, tools as makeTools, holder as makeHolder, mat_, F } from './marks.js';

const $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s), V = (x, y, z) => new THREE.Vector3(x, y, z), b2w = v => V(v.x, v.z, -v.y);
const small = matchMedia('(max-width:800px)').matches, still = matchMedia('(prefers-reduced-motion:reduce)').matches;
let ID; const trail = [], note = (k, t) => { trail.push(`${new Date().toISOString().slice(11, 23)} ${k.padEnd(6)} ${t}`); if (trail.length > 200) trail.shift(); };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('movemend:' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('movemend:' + k, JSON.stringify(v)); } catch { /* private window */ } } };
const errors = []; addEventListener('error', e => errors.push(`${e.message} @ ${(e.filename || '').split('/').pop()}:${e.lineno}`)); addEventListener('unhandledrejection', e => errors.push(String(e.reason?.message || e.reason)));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
if (small) TRAY.x = 33;
let S, W, G, man, groups = {}, meshes = [], T = 0, goalT = 0, cur = 0, playing = false, auto = false, back = false, mode = 'guide', path = [], job, cal, expl = 0, explT = 0, blend = 1, from = {}, last = {}, camGoal = null, sel = null, tool, holder, bench, spring, decals = [], drops = [], running = false, runT = 0, flipX = 0, flipT = 0, axes;
// ------------------------------------------------ loading
async function get(url, size) { const r = await fetch(url); if (!r.ok) throw Error(`${url} ${r.status}`); const rd = r.body.getReader(), out = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; out.push(value); n += value.length; $('#pc').textContent = `${(n / 1e6).toFixed(1)} of ${(size / 1e6).toFixed(1)} MB`; $('#bar i').style.width = Math.min(100, n / size * 100) + '%'; } return new Blob(out).arrayBuffer(); }
function geom(d, buf) {
  const n = d.nv, q = new Int16Array(buf, d.o, n * 3), m = new Int8Array(buf, d.o + n * 6, n * 3), P = new Float32Array(n * 3), N = new Float32Array(n * 3), k = d.s / 32767; for (let i = 0; i < n * 3; i++) { P[i] = q[i] * k + d.c[i % 3]; N[i] = m[i] / 127; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(new THREE.BufferAttribute(d.w === 4 ? new Uint32Array(buf, d.i, d.ni) : new Uint16Array(buf, d.i, d.ni), 1)); g.computeBoundingSphere(); return g;
}
const GLASS = new Set(['plate', 'bridge', 'bridge2']);
function build(buf) {
  const turned = new Set(['steel', 'ratchet', 'barrel', 'gilt', 'brass', 'balance', 'rev', 'brassn']);
  for (const p of man.parts) {
    const g = new THREE.Group(); g.matrixAutoUpdate = false; S.root.add(g); groups[p.id] = g; const c = p.spin && !p.spinY ? p.spin : p.axis;
    for (const d of p.meshes) { const me = new THREE.Mesh(geom(d, buf), mat(d.mat, turned.has(d.mat) && c ? c : null)); me.castShadow = me.receiveShadow = true; me.userData = { id: p.id, only: d.only, mat: d.mat }; g.add(me); meshes.push(me); }
  }
  spring = hairspring(...man.centers.balance, -58); spring.userData.id = '23'; groups['23'].add(spring); meshes.push(spring);
  tool = makeTools(); for (const k in tool) { tool[k].visible = false; S.root.add(tool[k]); } holder = makeHolder(); S.root.add(holder);
  const under = new THREE.Mesh(new THREE.BoxGeometry(1, 1, .8), new THREE.MeshStandardMaterial({ color: 0x33363a, roughness: .85 })), top = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: .82 })); under.receiveShadow = top.receiveShadow = under.castShadow = true; bench = { under, top }; S.root.add(under, top);
}
function useCal(c) {
  cal = c; note('cal', c); W.use(c); store.set('cal', c); for (const id in groups) { groups[id].userData.off = !W.has(id); for (const m of groups[id].children) if (m.userData.only) m.visible = m.userData.only === c; }
  for (const d of decals) d.parent.remove(d); decals = []; marks((id, m) => { m.userData.id = id; m.renderOrder = 2; groups[id].add(m); decals.push(m); }, c); show();
}
function show() { const w = mode !== 'explore' || $('#weight').checked, A = new Set([...G.units.auto.kids, ...G.units.rotor.kids, '905-1', '905-2', '906']); for (const id in groups) groups[id].visible = !groups[id].userData.off && (w || !A.has(id)); }
function drawBench() {
  const d = W.depth - TRAY.y + 4, w = TRAY.x * 2 + 5, y = TRAY.y - 2 + d / 2; bench.under.scale.set(w, d, 1); bench.under.position.set(0, y, .4); bench.top.scale.set(w, d, 1); bench.top.position.set(0, y, .803); const M = mat_(w, d), k = M.px, x = M.c.getContext('2d'), X = v => (v + w / 2) * (M.c.width / w), Y = v => M.c.height - (v - TRAY.y + 2) * k, sx = M.c.width / w;
  x.fillStyle = '#34373b'; x.fillRect(0, 0, M.c.width, M.c.height); x.strokeStyle = 'rgba(255,255,255,.055)'; x.lineWidth = 1; for (let i = 0; i <= w; i += 5) { x.beginPath(); x.moveTo(i * sx, 0); x.lineTo(i * sx, M.c.height); x.stroke(); } for (let i = 0; i <= d; i += 5) { x.beginPath(); x.moveTo(0, i * k); x.lineTo(M.c.width, i * k); x.stroke(); }
  x.textBaseline = 'middle'; for (const t of W.tray) { x.fillStyle = 'rgba(255,255,255,.05)'; x.beginPath(); x.roundRect(X(t.x - .5), Y(t.y + 2.2 + t.d + .4), (t.w + 1) * sx, (t.d + .8) * k, 8); x.fill(); if (t.label) { x.fillStyle = '#e9e7e2'; x.font = `600 ${1.35 * sx}px ${F}`; x.fillText(String(t.step + 1), X(t.x), Y(t.y + .95)); } }
  bench.top.material.map?.dispose(); bench.top.material.map = M.t; bench.top.material.needsUpdate = true; M.t.needsUpdate = true;
}
// ------------------------------------------------ poses
const M4 = new THREE.Matrix4(), A4 = new THREE.Matrix4(), one = V(1, 1, 1);
function spinM(id, a) { const p = W.leaf[id]; if (!a || !p?.spin) return null; const [x, y] = p.spin; if (p.spinY) return M4.makeTranslation(0, 0, MID).multiply(A4.makeRotationY(a)).multiply(A4.clone().makeTranslation(0, 0, -MID)); return M4.makeTranslation(x, y, 0).multiply(A4.makeRotationZ(a)).multiply(new THREE.Matrix4().makeTranslation(-x, -y, 0)); }
function place() {
  const ex = mode !== 'guide', now = {}; let an = {};
  if (ex && running) { an = { ...angles(runT) }; const w = Math.sin(runT * (.5 + 0)) * 2.4; Object.assign(an, winding($('#speed2').value === '60' ? Math.sin(runT * .01) * 2.4 : w)); }
  else if (!ex) { const u = W.letAngle(T); an = { '20': -u, '19': u * 63 / 26, '3': u * 63 / 10, '2': u * 63 / 10, '4': u * 63 / 10 }; }
  spring.userData.set(an['23'] || 0);
  for (const id in groups) {
    let m = ex ? W.explode(id, expl, flipX) : W.pose(id, T);
    if (blend < 1 && from[id]) { const u = ease(blend), a = V(0, 0, 0), b = V(0, 0, 0), q = new THREE.Quaternion(), r = new THREE.Quaternion(), s = V(1, 1, 1), c = W.body[id].c, f = from[id]; f.decompose(a, q, s); m.decompose(b, r, s); a.copy(c).applyMatrix4(f); b.copy(c).applyMatrix4(m); m = W.mat({ c: a.lerp(b, u), q: q.slerp(r, u) }, c); }
    now[id] = m.clone(); const k = spinM(id, an[id]); if (k) m = m.clone().multiply(k); groups[id].matrix.copy(m); groups[id].matrixWorldNeedsUpdate = true;
  }
  last = now; holder.visible = !ex || expl < .02; bench.under.visible = bench.top.visible = !ex && W.tray.length > 0; poseTool(); S.dirty = true;
}
function poseTool() {
  tool.driver.visible = tool.tweezers.visible = false; if (mode !== 'guide' || blend < 1 || T <= 0) return; const e = W.tools.find(e => T > e.t0 && T < e.t1 - .12); if (!e) return; const u = (T - e.t0) / (e.t1 - e.t0), box = e.b;
  if (e.v === 'screw') {
    if (u > .60) return; const id = e.id, p = W.leaf[id], m = W.pose(id, T), up = p.up || 1, h = V(box.c.x, box.c.y, up > 0 ? box.b.z : box.a.z).applyMatrix4(m), dir = V(0, 0, 1), g = tool.driver, s = V(Math.cos((p.slot || 0) * Math.PI / 180), Math.sin((p.slot || 0) * Math.PI / 180), 0).transformDirection(m); g.visible = true; const k = u < .06 ? 1 - u / .06 : u > .52 ? (u - .52) / .08 : 0; g.position.copy(h).addScaledVector(dir, -.12 + 9 * k * k); g.rotation.set(0, 0, Math.atan2(s.y, s.x));
  } else if (!box.unit) {
    const [lo, hi] = W.dims(box, e.to.q), w = hi.x - lo.x; if (Math.max(w, hi.y - lo.y) > 15) return; const c = box.c.clone().applyMatrix4(W.pose(box.kids[0], T)), g = tool.tweezers; g.visible = true; const k = u < .08 ? 1 - u / .08 : 0, a = Math.min(w, hi.y - lo.y); g.position.copy(c).add(V(0, 0, -.05 + k * 5)); g.rotation.set(-.62, 0, w > hi.y - lo.y ? Math.PI / 2 : 0, 'ZXY'); g.arms[0].position.x = -a / 2 - k * .8; g.arms[1].position.x = a / 2 + k * .8;
  }
}
// ------------------------------------------------ camera
function look(az, el, dist, x = 0, y = 0, z = 5, wide = 1) { const a = az * Math.PI / 180, e = el * Math.PI / 180, k = Math.max(1, wide / S.cam.aspect), t = b2w(V(x, y, z)), d = dist * k; camGoal = { t, p: V(Math.sin(a) * Math.cos(e) * d, Math.sin(e) * d, Math.cos(a) * Math.cos(e) * d).add(t) }; }
function camStep(dt) {
  if (!camGoal) return; const k = still ? 1 : 1 - Math.exp(-dt * 3.2), c = S.cam, o = S.ctl.target, s = new THREE.Spherical().setFromVector3(c.position.clone().sub(o)), g = new THREE.Spherical().setFromVector3(camGoal.p.clone().sub(camGoal.t)); let d = g.theta - s.theta; d = ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  s.theta += d * k; s.phi += (g.phi - s.phi) * k; s.radius += (g.radius - s.radius) * k; o.lerp(camGoal.t, k); c.position.setFromSpherical(s).add(o); c.lookAt(o); S.dirty = true; if (c.position.distanceTo(camGoal.p) < .06 && o.distanceTo(camGoal.t) < .04) camGoal = null;
}
function stepCam() {
  if (cur === 0) return look(18, 40, 76, 1, 0, 5, 1.15); if (cur > path.length) return look(0, 58, Math.max(W.depth * 1.75, TRAY.x * 2.1) + 58, 0, W.depth * .40, 0, small ? .8 : 1.25); const s = path[cur - 1], [a, e, d, x = 0, y = 0] = s.cam;
  if (s.bench) { const m = W.pose('25', s.T0), c = W.body['25'].c.clone().applyMatrix4(m); return look(a, e, d * 1.15, c.x, c.y, 2, 1.1); } const f = s.side === 'back' ? 1 : -1; look(a, e, d * 1.18, y, -x * f, 6, 1.1);
}
const exCam = () => { const e = explT, f = small ? 2.45 : 1.95; if (uni.uCut.value && e < .02) return look(4, 13, 62, 1.5, 0, 5, 1.05); look(22 + e * 10, 34 - e * 20, 70 + e * W.span * f, 1.5 * (1 - e), 0, 5 + e * W.span * (small ? .56 : .5), 1.05); };
// ------------------------------------------------ panel
const pos = id => { const p = G.parts[id], b = id.split('-')[0]; if (p) return p[cal === 'sw200-1' ? 'sw' : 'eta'] || p.eta || ''; const n = +b; return n >= 900 ? String(cal === 'sw200-1' ? n - 800 : n) : b; };
const nameOf = id => G.parts[id]?.name || G.units[id]?.name || G.screwNames[id.split('-')[0]] || id, refNo = id => G.parts[id]?.ref?.[cal === 'sw200-1' ? 'sw' : 'eta'] || '';
const say = s => esc(s).replace(/\{eta: ?(.*?) \| sw: ?(.*?)\}/g, (_, a, b) => (cal === 'sw200-1' ? b : a).replace(/&quot;/g, '')), src = l => l.map(k => { const [i, p] = k.split(':'), s = G.sources.find(q => q.id === i), t = `${s.publisher.split(' (')[0]}, ${s.title}${p ? ', page ' + (i === 'eta-ct-15' ? +p : p) : ''}`; return s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(t)}</a>` : esc(s.title + '. ' + s.publisher); }).join('<br>');
function capture() { from = { ...last }; }
function setJob(j, quiet) {
  job = j; note('repair', j.id); capture(); path = W.plan(W.need(j.goals)); drawBench(); cur = 0; T = goalT = 0; playing = false; back = false; blend = quiet ? 1 : 0; const r = $('#t'); r.max = W.T1; r.value = 0; $('#job').value = j.id;
  $('#list').innerHTML = path.map((s, i) => `<li><button data-i="${i + 1}"><b>${i + 1}</b>${esc(s.name)}</button></li>`).join(''); $('#ticks').innerHTML = path.map(s => `<i style="left:${s.T0 / W.T1 * 100}%"></i>`).join(''); card(); stepCam(); try { history.replaceState(null, '', '#' + j.id); } catch { /* framed */ }
}
function rows(s) { const o = new Map(); for (const [v, id] of s.ops) { if (v === 'letdown') continue; for (const k of G.units[id] ? G.units[id].kids.filter(k => W.has(k)) : [id]) { const key = nameOf(k) + pos(k), e = o.get(key); e ? e.n++ : o.set(key, { id: k, n: 1 }); } } return [...o.values()]; }
function card() {
  const s = path[cur - 1], n = path.length, end = cur > n; let h = '';
  if (cur === 0) h = `<h2>${esc(job.name)}</h2><p>${esc(job.line)}</p><p class="big">${n}<span>${n === G.steps.length ? 'steps, all the way down' : `of ${G.steps.length} steps needed`}</span></p><p class="mut">Case it out first: stem, hands, and dial off, and the movement in a holder. The route skips every step this repair doesn't need.</p>`;
  else if (end) h = `<h2>${back ? 'Back together' : 'Everything out'}</h2><p>${job.id === 'full' ? 'Clean the parts, then press Put it back to run it in reverse with every oil point and torque.' : 'You have reached the parts you came for. Press Put it back to run the route in reverse, with oil and torque.'}</p>`;
  else {
    const tq = [...new Set(s.ops.filter(o => o[0] === 'screw' && W.has(o[1])).map(o => o[1].split('-')[0]))].map(k => G.torque[cal][k] + ' N·mm'), oil = back && s.oil ? `<ul class="oils">${s.oil.map(o => { const q = G.oils[(cal === 'sw200-1' && o.sw) || o.type]; return `<li style="--c:${q.color}"><i></i><span>${esc(o.where)}</span><small>${esc(q.name)}: ${esc(q.use)}</small></li>`; }).join('')}</ul>` : '';
    h = `<h2>${esc(back ? s.refit : s.name)}</h2><p>${say(back ? s.back : s.text)}</p>${s.warn && !back ? `<p class="warn"><b>Careful.</b> ${say(s.warn)}</p>` : ''}${oil}${s.note ? `<p class="mut">${say(s.note)}</p>` : ''}<dl><dt>Tool</dt><dd>${esc(s.tool)}</dd>${tq.length ? `<dt>Screws</dt><dd>${[...new Set(tq)].join(', ')} at least to undo</dd>` : ''}</dl><ul class="parts">${rows(s).map(r => `<li><button data-p="${r.id}"><span>${esc(nameOf(r.id))}</span><code>${esc(pos(r.id))}</code>${r.n > 1 ? `<em>×${r.n}</em>` : ''}</button></li>`).join('')}</ul><label class="f" for="note">My notes on this step</label><textarea id="note" data-s="${s.id}" placeholder="Saved in this browser">${esc(store.get('notes', {})[s.id] || '')}</textarea><p class="src">${src(s.src)}</p>`;
  }
  $('#card').innerHTML = h; $('#n').textContent = cur === 0 ? 'Start' : end ? (back ? 'Start of reassembly' : 'Finish') : back ? `Refit ${n - cur + 1} of ${n}` : `Step ${cur} of ${n}`; $$('#list button').forEach((b, i) => { i + 1 === cur ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); });
  $('#prev').disabled = back ? cur > n : cur === 0; $('#next').disabled = back ? cur === 0 : cur > n; $('#next').textContent = cur === 0 && !back ? 'Start' : 'Next'; $('#dir').textContent = back ? 'Take it apart' : 'Put it back'; $('#dir').hidden = cur === 0 && !back; labels();
}
function go(i, jump) {
  note('step', `${i} of ${path.length}${back ? ' back' : ''}`);
  const n = path.length; i = Math.max(0, Math.min(n + 1, i)); const fwd = i > cur; cur = i; const s = path[i - 1]; if (mode !== 'guide') setMode('guide'); goalT = i === 0 ? 0 : i > n ? W.T1 : back ? s.T0 : s.T1;
  if (jump && s) T = back ? s.T1 : s.T0; else if (s && !back && fwd && T < s.T0) T = s.T0; else if (s && back && T > s.T1) T = s.T1; if (still) T = goalT; if (i === 0) { capture(); T = 0; blend = 0; } playing = T !== goalT; stepCam(); card(); place();
}
function info(id) {
  if (sel) paint(sel, 0); sel = id; const box = $('#info'); S.dirty = true; if (!id) { box.hidden = true; return; } paint(id, 1); const p = G.parts[id] || {}, r = refNo(id), k = id.split('-')[0], st = G.steps.find(s => s.ops.some(o => o[0] !== 'letdown' && (o[1] === id || G.units[o[1]]?.kids.includes(id)))), tq = G.torque[cal][k];
  box.innerHTML = `<button id="x" aria-label="Close">×</button><h3>${esc(nameOf(id))}</h3><p><code>${cal === 'sw200-1' ? 'Sellita' : 'ETA'} position ${esc(pos(id))}${r ? ', part ' + esc(r) : ''}</code></p>${p.note ? `<p>${esc(p.note)}</p>` : ''}${tq ? `<p>Needs at least ${tq} N·mm to undo.</p>` : ''}<p class="mut">${st ? `Comes out at “${esc(st.name)}”.` : 'Stays in the plate.'}</p>`; box.hidden = false; $('#x').onclick = () => info(null);
}
const selMat = new Map();
function paint(id, on) { groups[id]?.traverse(m => { if (!m.isMesh || decals.includes(m)) return; if (on) { const c = m.material.clone(); selMat.set(m, m.material); c.onBeforeCompile = m.material.onBeforeCompile; c.customProgramCacheKey = m.material.customProgramCacheKey; c.emissive = new THREE.Color(0xff2f5a); c.emissiveIntensity = .16; m.material = c; } else if (selMat.has(m)) { m.material = selMat.get(m); selMat.delete(m); } }); }
// ------------------------------------------------ callouts and oil points
let lab = [];
function labels() {
  $('#labels').innerHTML = ''; lab = []; for (const d of drops) S.root.remove(d); drops = []; const s = path[cur - 1]; if (!s || mode !== 'guide') return; const add = (o, t, c) => { const e = document.createElement('div'); e.textContent = t; if (c) { e.className = 'oil'; e.style.setProperty('--c', c); } $('#labels').append(e); lab.push({ ...o, e }); };
  if (back && s.oil) for (const o of s.oil) { const q = G.oils[(cal === 'sw200-1' && o.sw) || o.type], d = new THREE.Mesh(new THREE.SphereGeometry(o.type === 'tiny' ? .16 : .24, 24, 16), new THREE.MeshPhysicalMaterial({ color: q.color, emissive: q.color, emissiveIntensity: .35, roughness: .08, clearcoat: 1 })); d.userData.at = V(...o.at); d.visible = false; S.root.add(d); drops.push(d); add({ drop: d }, o.where, q.color); }
  else { const seen = new Set(); for (const [v, id] of s.ops) { const t = nameOf(id); if (seen.has(t) || seen.size >= (small ? 3 : 5) || (v === 'screw' && !G.parts[id] && s.ops.length > 5)) continue; seen.add(t); add({ id }, t); } }
}
function placeLabels() {
  const w = S.view.clientWidth, h = S.view.clientHeight, used = [], s = path[cur - 1], done = Math.abs(T - goalT) < .01 && !playing; if (!lab.length) return;
  for (const l of lab) {
    const { e } = l; let v, top = 0, ok = blend >= 1 && !camGoal;
    if (l.drop) { const host = s.bench ? '25' : null, m = host ? W.pose(host, s.T0) : W.anchor('1', s.T0, 0); v = l.drop.userData.at.clone().applyMatrix4(m); const vis = done && mode === 'guide'; if (l.drop.visible !== vis) { l.drop.visible = vis; S.dirty = true; } l.drop.position.copy(v); ok = ok && vis; } else { const b = W.body[l.id], m = last[b.kids[0]]; if (!m) continue; v = b.c.clone().applyMatrix4(m); top = Math.max(b.b.z - b.a.z, .4) / 2; ok = ok && !playing; }
    const p = b2w(v.add(V(0, 0, top))).project(S.cam), x = (p.x * .5 + .5) * w, y = (-p.y * .5 + .5) * h, hw = e.offsetWidth / 2 + 8, lx = Math.min(w - hw, Math.max(hw, x)), show_ = ok && p.z < 1 && x > 20 && x < w - 20 && y > 60 && y < h - 14; let yy = Math.max(84, y - 30);
    for (let k = 0; k < 14; k++) { const hit = used.find(u => Math.abs(u[0] - lx) < u[2] + hw && Math.abs(u[1] - yy) < 27); if (!hit) break; yy = hit[1] - 28; } if (yy < 80 && used.length) { e.style.opacity = 0; continue; } e.style.opacity = show_ ? 1 : 0; if (show_) used.push([lx, yy, hw]); e.style.transform = `translate(${lx}px,${yy}px) translate(-50%,-100%)`; e.style.setProperty('--x', `calc(50% + ${x - lx}px)`); e.style.setProperty('--h', Math.max(6, y - yy) + 'px');
  }
}
// ------------------------------------------------ modes
function setMode(m) {
  if (m === mode) return; note('mode', m); capture(); const was = mode; mode = m; document.body.dataset.mode = m; for (const b of $$('[data-m]')) b.setAttribute('aria-pressed', b.dataset.m === m); info(null); setAuto(false, true);
  if (m === 'guide') { setCut(false); setXray(false); setRun(false); } if (m === 'explore') { explT = +$('#ex').value; expl = was === 'guide' ? 0 : expl; } if (m === 'ref') { reference(); explT = 0; setRun(false); setCut(false); setXray(false); } blend = still ? 1 : 0; show(); m === 'guide' ? stepCam() : exCam(); labels(); place(); resizeSoon();
}
function setCut(on) { uni.uCut.value = on ? 1 : 0; $('#cut').checked = on; for (const m of allMats()) { m.clippingPlanes = on ? [cutPlane] : null; m.side = on ? THREE.DoubleSide : THREE.FrontSide; m.needsUpdate = true; } for (const m of [spring.material, ...decals.map(d => d.material)]) { m.clippingPlanes = on ? [cutPlane] : null; m.needsUpdate = true; } S.dirty = true; }
function setXray(on) { $('#xray').checked = on; for (const m of allMats()) if (GLASS.has(m.name)) { m.transparent = on; m.opacity = on ? .13 : 1; m.depthWrite = !on; m.needsUpdate = true; } for (const m of meshes) if (GLASS.has(m.userData.mat)) m.castShadow = !on; for (const d of decals) if (d.userData.id !== '36') d.visible = !on; S.dirty = true; }
function setRun(on) { running = on; $('#run').checked = on; $('#runbox').hidden = !on; if (on) runText(); place(); }
function runText() { const v = +$('#speed2').value; $('#runtext').textContent = v === 60 ? 'One second here is a minute on the watch. The escapement is too fast to see at this speed.' : v === 1 ? 'The balance swings 285° each way, 4 full swings a second. The seconds wheel turns once a minute.' : 'Watch the fork flip as the impulse jewel passes, and the escape wheel drop half a tooth.'; }
// ------------------------------------------------ reference
function reference() {
  const c = G.calibers[cal], ids = Object.keys(G.parts).filter(id => W.has(id)).sort((a, b) => parseFloat(pos(a)) - parseFloat(pos(b)) || a.localeCompare(b));
  $('#ref').innerHTML = `<h3>Faults</h3>${G.faults.map(f => `<div class="fault"><b>${esc(f.sign)}</b><p>${esc(f.cause)}</p><p>${esc(f.fix)}</p><button class="btn" data-job="${f.job}">Show the repair</button><p class="src">${src(f.src)}</p></div>`).join('')}
  <h3>${esc(c.name)}</h3><dl>${c.facts.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}<dt>Amplitude</dt><dd>${esc(G.amplitude)}</dd></dl><p class="src">${src(c.src)}</p>
  <h3>Rate limits by grade</h3><table><tr><th>Grade</th><th>Mean</th><th>Spread</th><th>0 to 24 h</th></tr>${c.rate.map(r => `<tr><td>${esc(r.grade)}<br><span class="mut">${r.positions} positions</span></td><td>${esc(r.mean)}</td><td>${esc(r.spread)}</td><td>${esc(r.iso)}</td></tr>`).join('')}</table>
  <h3>Oils</h3><ul class="oils">${Object.values(G.oils).map(o => `<li style="--c:${o.color}"><i></i><span>${esc(o.name)}</span><small>${esc(o.use)}</small></li>`).join('')}</ul><p class="mut">Both makers also treat the keyless levers, pinions, stem, and date jumper with Fixodrop 8981 epilame before oiling. Don't wash or oil inside the reversing wheels.</p>
  <h3>After the service</h3><ol class="checks">${G.checks.map(k => `<li><span>${esc(k)}</span></li>`).join('')}</ol>
  <h3>Parts</h3><div class="plist">${ids.map(id => `<button data-p="${id}"><b>${esc(pos(id))}</b><span>${esc(nameOf(id))}</span><code>${esc(refNo(id))}</code></button>`).join('')}</div>
  <h3>How accurate is this?</h3><p>Outlines, hole positions, tooth shapes, pivots, and screw threads were measured from ETA's own vector drawings, good to a few hundredths of a millimeter. Overall heights, the dial-side stack, and the stem axis are the makers' published figures.</p><p>The heights of pockets and steps inside the plate and bridges are not published. They were set so every wheel meets its pinion and nothing collides. Don't use this model to make parts.</p><p class="mut">The SW200-1 view has its own weight, balance, shock settings, pallet bridge screw, and 26th jewel. The rest shares ETA's shapes.</p>
  <h3>Sources</h3>${G.sources.map(s => `<p class="src">${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>` : esc(s.title)}<br>${esc(s.publisher)}${s.date ? ', ' + esc(String(s.date).slice(0, 10)) : ''}. ${esc(s.note || '')}</p>`).join('')}
  <h3>Something wrong?</h3><p>Save a report and attach it to an issue. It holds the app version, your browser and graphics chip, recent errors, and the last steps you took. It leaves out your notes.</p><button class="btn" id="report">${window === parent ? 'Save a report' : 'Copy a report'}</button><p class="mut" style="margin-top:14px!important">Movemend ${__VERSION__}. Not affiliated with ETA or Sellita.</p>`;
  $('#report').onclick = report;
}
function report() {
  const g = S.R.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'), t = ['# Movemend report', '', `Version ${__VERSION__}`, `Time ${new Date().toISOString()}`, `Browser ${navigator.userAgent}`, `Graphics ${x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'hidden'}`, `Screen ${innerWidth}x${innerHeight} at ${devicePixelRatio}x`, `View ${mode}, ${job.id}, step ${cur} of ${path.length}, ${cal}${back ? ', refitting' : ''}`, `Fps ${fps.toFixed(0)}`, '', `## Errors (${errors.length})`, ...(errors.length ? errors.slice(-20).map(e => '- ' + e) : ['None recorded.']), '', '## What happened, newest last (UTC)', ...trail.map(l => '- ' + l)].join('\n');
  if (window !== parent) { navigator.clipboard.writeText(t).then(() => { $('#report').textContent = 'Copied'; }, () => { $('#report').textContent = "Couldn't copy here"; }); return; } // an embedded page can't download
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/markdown' })); a.download = `movemend-report-${new Date().toISOString().slice(0, 10)}.md`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
// ------------------------------------------------ run
let rt, fps = 0, tPrev = 0; const resizeSoon = () => { clearTimeout(rt); rt = setTimeout(() => S.resize(), 50); };
function setAuto(v, quiet) { auto = v; $('#play').textContent = v ? 'Pause' : 'Play all'; if (quiet) return; if (v) { if (back ? cur === 0 : cur > path.length) { cur = back ? path.length + 1 : 0; T = back ? W.T1 : 0; } go(cur + (back ? -1 : 1)); } else { goalT = T; playing = false; } }
function advance(dt) {
  let mv = false; if (blend < 1) { blend = still ? 1 : Math.min(1, blend + dt / 1.0); mv = true; }
  if (mode === 'guide' && playing && blend >= 1) { const d = goalT - T, sp = +$('#speed').value * (Math.abs(d) > 18 ? 5 : 1); T += Math.sign(d) * Math.min(Math.abs(d), dt * sp); $('#t').value = T; if (T === goalT) { playing = false; if (auto) { const nx = cur + (back ? -1 : 1); nx >= 0 && nx <= path.length + 1 ? setTimeout(() => auto && go(nx), back ? 1500 : 500) : setAuto(false); } } mv = true; }
  if (mode !== 'guide') { if (Math.abs(explT - expl) > .0005) { expl += (explT - expl) * Math.min(1, dt * 7); if (Math.abs(explT - expl) < .002) expl = explT; mv = true; } if (flipX !== flipT) { flipX = still ? flipT : flipX + Math.sign(flipT - flipX) * Math.min(Math.abs(flipT - flipX), dt / .9); mv = true; } if (running) { runT += dt * +$('#speed2').value; mv = true; } }
  if (mv) place(); if (camGoal) camStep(dt);
}
function tick(t) { requestAnimationFrame(tick); const d = (t - tPrev) / 1000; tPrev = t; if (document.hidden) return; if (d > 0) fps = fps * .95 + .05 / d; advance(Math.min(.05, d)); S.render(); placeLabels(); }
function ui() {
  $('#job').innerHTML = G.jobs.map(j => `<option value="${j.id}">${esc(j.name)}</option>`).join(''); $('#job').onchange = e => { setAuto(false, true); setJob(G.jobs.find(j => j.id === e.target.value)); };
  const cb = $('#cal'); cb.innerHTML = Object.entries(G.calibers).map(([k, c]) => `<button data-c="${k}">${esc(c.name)}</button>`).join(''); const mark = () => cb.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === cal)); mark(); cb.onclick = e => { const c = e.target.dataset.c; if (!c || c === cal) return; const i = cur, b = back; info(null); useCal(c); setJob(job, true); mark(); back = b; if (i) go(i, true); if (mode === 'ref') reference(); place(); };
  const stop = () => { auto = false; $('#play').textContent = 'Play all'; };
  $('#next').onclick = () => { stop(); go(cur + (back ? -1 : 1)); }; $('#prev').onclick = () => { stop(); go(cur + (back ? 1 : -1), true); }; $('#play').onclick = () => setAuto(!auto); $('#again').onclick = () => { stop(); if (cur && cur <= path.length) go(cur, true); };
  $('#dir').onclick = () => { stop(); back = !back; if (back && cur === 0) cur = 1; if (cur > path.length || cur === 0) { card(); } else go(cur, true); };
  $('#t').oninput = e => { stop(); T = goalT = +e.target.value; playing = false; blend = 1; const c = T <= 0 ? 0 : T >= W.T1 - .01 ? path.length + 1 : path.findIndex(s => T <= s.T1 + .35) + 1; if (c !== cur) { cur = c; card(); stepCam(); } place(); };
  $('#list').onclick = e => { const b = e.target.closest('button'); if (b) { stop(); go(+b.dataset.i, true); } }; for (const q of ['#card', '#ref']) $(q).onclick = e => { const b = e.target.closest('[data-p]'), j = e.target.closest('[data-job]'); if (b) info(b.dataset.p); if (j) { setMode('guide'); setJob(G.jobs.find(k => k.id === j.dataset.job)); } };
  $('#card').addEventListener('input', e => { if (e.target.id === 'note') { const n = store.get('notes', {}); n[e.target.dataset.s] = e.target.value; store.set('notes', n); } });
  for (const b of $$('[data-m]')) b.onclick = () => setMode(b.dataset.m); $('#ex').oninput = e => { explT = +e.target.value; exCam(); }; $('#cut').onchange = e => { setCut(e.target.checked); exCam(); }; $('#xray').onchange = e => setXray(e.target.checked); $('#run').onchange = e => setRun(e.target.checked); $('#speed2').onchange = runText; $('#weight').onchange = () => { show(); S.dirty = true; }; $('#flip').onchange = e => { flipT = e.target.checked ? 1 : 0; }; $('#deco').onchange = e => { uni.uDeco.value = e.target.checked ? 1 : 0; store.set('deco', e.target.checked); S.dirty = true; };
  $('#fit').onclick = () => mode === 'guide' ? stepCam() : exCam(); addEventListener('keydown', e => { if (e.target.matches('input,select,textarea')) return; if (e.key === 'Escape') info(null); if (mode === 'guide') { if (e.key === 'ArrowRight') $('#next').click(); if (e.key === 'ArrowLeft') $('#prev').click(); } });
  const cv = $('#c'); let dn = null; cv.addEventListener('pointerdown', e => { dn = [e.clientX, e.clientY]; camGoal = null; }); cv.addEventListener('pointerup', e => { if (!dn || Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) > 5) return; const b = cv.getBoundingClientRect(), r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), S.cam); const h = r.intersectObjects(meshes.filter(m => m.visible && m.parent.visible && !($('#xray').checked && GLASS.has(m.userData.mat))), false).find(h => !uni.uCut.value || h.point.z < .01); info(h ? h.object.userData.id : null); });
  S.ctl.addEventListener('start', () => { camGoal = null; }); new ResizeObserver(resizeSoon).observe(S.view); const th = () => S.theme(dark()); new MutationObserver(th).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', th);
}
const dark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches; };
async function main() {
  const t0 = performance.now(), all = await fetch('movements/index.json').then(r => r.json()), want = new URLSearchParams(location.search).get('m'); ID = (all.find(m => m.id === want) || all[0]).id; const base = `movements/${ID}/`;
  if (all.length > 1) { const s = document.createElement('select'); s.id = 'mv'; s.setAttribute('aria-label', 'Movement'); s.innerHTML = all.map(m => `<option value="${m.id}"${m.id === ID ? ' selected' : ''}>${esc(m.name)}</option>`).join(''); s.onchange = () => { location.search = '?m=' + s.value; }; $('#side header').append(s); }
  [G, man] = await Promise.all(['guide.json', 'parts.json'].map(f => fetch(base + f).then(r => { if (!r.ok) throw Error(`${f} ${r.status}`); return r.json(); }))); S = new Stage($('#view'), $('#c'), small); const [buf] = await Promise.all([get(`${base}parts.bin?v=${man.hash}`, man.size), document.fonts?.load('600 40px Barlow').catch(() => 0)]); $('#pc').textContent = 'Laying out the bench'; await new Promise(r => setTimeout(r, 20));
  W = new World(man, G); build(buf); ui(); const c = store.get('cal', 'eta-2824-2'); useCal(G.calibers[c] ? c : 'eta-2824-2'); if (!store.get('deco', true)) $('#deco').click(); $('#cal').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === cal));
  S.theme(dark()); S.resize(); setJob(G.jobs.find(j => j.id === location.hash.slice(1)) || G.jobs[0], true); S.cam.position.copy(camGoal.p); S.ctl.target.copy(camGoal.t); S.cam.lookAt(camGoal.t); camGoal = null; S.ctl.update(); place(); S.render(); $('#load').remove(); note('load', `${ID} ${(man.size / 1e6).toFixed(1)} MB, ready in ${Math.round(performance.now() - t0)} ms`);
  const snap = () => { while (camGoal) camStep(1); place(); };
  window.movemend = { settle: () => { blend = 1; if (mode === 'guide') { T = goalT; playing = false; } expl = explT; flipX = flipT; snap(); }, go: (i, u = 1, b = false) => { setMode('guide'); back = b; cur = i; const s = path[i - 1]; goalT = T = i === 0 ? 0 : i > path.length ? W.T1 : s.T0 + (s.T1 - s.T0) * u; blend = 1; playing = false; $('#t').value = T; card(); stepCam(); snap(); }, explore: (o = {}) => { setMode('explore'); explT = expl = o.e ?? 0; $('#ex').value = expl; flipX = flipT = o.flip ? 1 : 0; $('#weight').checked = o.weight ?? true; show(); setRun(!!o.run); if (o.t !== undefined) runT = o.t; setXray(!!o.xray); setCut(!!o.cut); blend = 1; exCam(); snap(); }, look: (...a) => { look(...a); snap(); }, frames: n => { for (let i = 0; i < n; i++) S.render(); placeLabels(); return S.frame; }, job: id => { setJob(G.jobs.find(j => j.id === id), true); snap(); }, cal: c => $(`#cal [data-c="${c}"]`).click(), pick: info, mode: setMode, errors, get path() { return path; }, get T() { return T; }, W };
  if (window.isSecureContext && window === parent && 'serviceWorker' in navigator && !location.search.includes('manual')) navigator.serviceWorker.register('sw.js').catch(e => note('offline', String(e.message || e)));
  $('#c').addEventListener('webglcontextlost', e => { e.preventDefault(); errors.push('The browser dropped the 3D view'); $('#c').addEventListener('webglcontextrestored', () => location.reload(), { once: true }); });
  if (!location.search.includes('manual')) requestAnimationFrame(tick);
}
main().catch(e => { errors.push(String(e.stack || e)); console.error(e); $('#pc').textContent = "The 3D view couldn't start in this browser. " + e.message; });
