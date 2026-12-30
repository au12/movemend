import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { check, load } from '../tools/compile.mjs';
import { facts } from '../tools/facts.mjs';
import { BPH, TEETH, LOCK, PITCH, BEAT, state, revPerSecond, winding } from '../web/src/run.js';
const root = new URL('../', import.meta.url), read = f => readFileSync(new URL(f, root), 'utf8'), ID = 'eta-2824-2', L = load(ID), near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m}: ${a}, expected ${b}`);

test('the guide, the parts, and the sources agree', () => assert.deepEqual(check(L.guide, L.parts, L.sources), []));
test('the checker catches broken guides', () => {
  const g = structuredClone(L.guide); g.steps[0].ops.push(['lift', 'nothing']); g.steps[1].src = ['nowhere']; g.faults[0].job = 'gone'; delete g.steps[2].refit; const bad = check(g, L.parts, L.sources).join('\n');
  for (const w of ['no part nothing', 'unknown source nowhere', 'unknown job gone', 'no refit']) assert.match(bad, new RegExp(w));
});
test('facts.md is current (npm run facts)', () => assert.equal(read(`resources/${ID}/facts.md`), facts(ID)));
test('the train keeps time', () => {
  assert.equal(BPH, 28800); const period = id => 1 / Math.abs(revPerSecond(id));
  near(period('12'), 60, 1e-6, 'seconds wheel'); near(period('9'), 5, .01, 'escape wheel'); near(period('33'), 3600, .01, 'cannon pinion'); near(period('37'), 43200, .1, 'hour wheel'); near(period('38'), 86400, .5, 'date wheel');
  assert.equal(Math.sign(revPerSecond('33')), Math.sign(revPerSecond('37')), 'both hands turn the same way'); assert.equal(Math.sign(revPerSecond('33')), Math.sign(revPerSecond('12')), 'and so does the seconds hand');
  near(1 / Math.abs(revPerSecond('14')) * 7 / 3600, 41, 1.5, 'seven barrel turns, in hours');
});
test('the escapement lets half a tooth past on every beat', () => {
  for (let n = 1; n < 40; n++) { const a = state((n - .4) * BEAT).escape, b = state((n + .6) * BEAT).escape; assert.ok(b < a, 'never backward'); } near(state(41 * 2 * BEAT + .06).escape - state(2 * BEAT + .06).escape, -40 * PITCH * 1, PITCH * .02, '80 beats is 40 teeth');
  let last = state(0).escape; for (let t = 0; t < 2; t += .0005) { const e = state(t).escape; assert.ok(e <= last + 1e-9, `recoil at ${t}`); last = e; } assert.ok(LOCK[0] > LOCK[1]);
});
test('the rotor winds whichever way it swings', () => { for (const w of [1, -1, 2.4, -2.4]) assert.equal(Math.sign(winding(w)['20']), Math.sign(winding(1)['20'])); });
test('meshing wheels sit as far apart as their teeth need', () => {
  const C = L.parts.centers, d = (a, b) => Math.hypot(C[a][0] - C[b][0], C[a][1] - C[b][1]); // module from center distance has to come out at a sensible, repeatable size
  for (const [a, b, z] of [['barrel', 'inter', TEETH.barrel + TEETH.inter[1]], ['inter', 'third', TEETH.inter[0] + TEETH.third[1]], ['third', 'second', TEETH.third[0] + TEETH.second[1]], ['second', 'escape', TEETH.second[0] + TEETH.escape[1]]]) { const m = 2 * d(a, b) / z; assert.ok(m > .05 && m < .13, `${a} to ${b}: module ${m.toFixed(4)}`); }
});
test('screw torque is what both makers print', () => { const l = { a: 8, b: 12, c: 16, d: 18 }, eta = { 900: 'b', 901: 'b', 902: 'c', 903: 'c', 904: 'b', 905: 'c', 906: 'd', 907: 'a' }, sw = { 900: 12, 901: 12, 902: 16, 903: 16, 904: 12, 905: 16, 906: 16, 907: 8 }; for (const k in eta) { assert.equal(L.guide.torque[ID][k], l[eta[k]]); assert.equal(L.guide.torque['sw200-1'][k], sw[k]); } });
test('every repair can be reached, and pulls in the steps it needs', () => { const by = new Map(L.guide.steps.map(s => [s.id, s])), need = (id, o = new Set()) => { by.get(id).needs.forEach(n => need(n, o)); return o.add(id); }; for (const j of L.guide.jobs) if (j.goals !== 'all') for (const g of j.goals) assert.ok(need(g).size >= 1); assert.ok(need('barrel').has('letdown'), 'the mainspring is let down before the barrel comes out'); assert.ok(need('pallets').has('letdown'), 'and before the pallet fork does'); });
test('parts.bin is as long as parts.json says', () => { const n = readFileSync(new URL(`movements/${ID}/parts.bin`, root)).length; assert.equal(n, L.parts.size); for (const p of L.parts.parts) for (const m of p.meshes) assert.ok(m.i + m.ni * m.w <= n && m.o + m.nv * 9 <= n, p.id); });
test('the release is written up, once', () => { const v = JSON.parse(read('package.json')).version, c = read('CHANGELOG.md'); assert.match(c, new RegExp(`^## v${v.replaceAll('.', '\\.')} — \\d{4}-\\d\\d-\\d\\d$`, 'm')); });
test("no maker's document is in the repo", () => { const f = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).split('\n'); assert.deepEqual(f.filter(n => /\.pdf$/i.test(n)), []); });
test('links between the docs work', () => { const bad = []; for (const f of ['README.md', 'AGENTS.md', 'ROADMAP.md', 'resources/README.md', `resources/${ID}/README.md`, ...readdirSync(new URL('docs/', root)).filter(n => n.endsWith('.md')).map(n => 'docs/' + n)]) for (const [, h] of read(f).matchAll(/(?:\]\(|src="|href=")([^)"#\s]+)/g)) if (!/^(https?:|mailto:)/.test(h) && !existsSync(new URL(h, new URL(f, root)))) bad.push(`${f}: ${h}`); assert.deepEqual(bad, []); });
test('US spelling everywhere', () => {
  const british = new RegExp(['(col|fav|flav|neighb|behavi|hon|lab|harb|rum|vap|hum|od|arm)our(?!y)', 'tyre', 'kerb', '\\b(kilo|centi|milli)?metre', 'litre', 'centr(e|ing)\\b', 'theatre', 'fibre', 'calibre', '\\bgrey', 'alumini', 'mould', 'licence', 'defence', '(cata|dia|ana)logue', 'jewell(ed|ery)', 'whilst', 'learnt', '(to|for|back|after|out|in|up|down)wards\\b', '(mode|labe|trave|cance|leve|chanel)ll(ed|ing)', '(fulfil|instal)\\b', '(optim|organ|recogn|real|normal|initial|synchron|minim|maxim|summar|custom|equal|special|visual|anal)[iy]s(e|ed|er|ing|ation)\\b'].join('|'), 'gi');
  const theirs = /scripts\/calibres\/|\/calibres\//g, text = /\.(md|mjs|js|css|html|webmanifest|xml|yml|yaml|py|conf)$|^Dockerfile$/, skip = /^(node_modules|dist|\.git|documents|movements\.json|package-lock\.json|measurements)$/, found = [];
  const walk = d => { for (const f of readdirSync(new URL(d || './', root), { withFileTypes: true })) { const at = d + f.name; if (skip.test(f.name) || at === 'tests/unit.test.mjs' || at === 'web/public/movements') continue; if (f.isDirectory()) walk(at + '/'); else if (text.test(f.name)) read(at).split('\n').forEach((l, i) => { for (const [w] of l.replace(theirs, '').matchAll(british)) found.push(`${at}:${i + 1} ${w}`); }); } }; walk(''); assert.deepEqual(found, []);
});
