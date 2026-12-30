#!/usr/bin/env node
// Turns movements/<id>/guide.yaml and the built parts into what the viewer loads, and refuses anything that doesn't add up.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import YAML from 'yaml';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export function check(g, parts, src) {
  const bad = [], ids = new Set(parts.parts.map(p => p.id)), units = g.units, steps = new Map(g.steps.map(s => [s.id, s])), S = new Set(src.sources.map(s => s.id));
  const has = id => ids.has(id) || units[id], cite = (l, w) => (l || []).forEach(s => { if (!S.has(s.split(':')[0])) bad.push(`${w}: unknown source ${s}`); });
  for (const id of ids) if (!g.parts[id] && !g.screwNames[id.split('-')[0]]) bad.push(`part ${id} has no entry in guide.yaml`);
  for (const id in g.parts) if (!ids.has(id)) bad.push(`guide part ${id} has no geometry`);
  for (const u in units) for (const k of units[u].kids) if (!ids.has(k)) bad.push(`unit ${u}: no part ${k}`);
  // a comma inside an unquoted {…} value silently splits it and leaves an empty key behind
  const hollow = (o, w) => { for (const k in o) { if (o[k] === null || o[k] === undefined) bad.push(`${w}.${k} is empty; quote the text before it`); else if (typeof o[k] === 'object') hollow(o[k], `${w}.${k}`); } }; hollow(g, 'guide');
  const seen = new Set();
  for (const s of g.steps) {
    for (const k of ['name', 'refit', 'text', 'back', 'tool', 'cam']) if (!s[k]) bad.push(`step ${s.id}: no ${k}`);
    if (!s.src?.length) bad.push(`step ${s.id}: no source`); cite(s.src, `step ${s.id}`);
    for (const n of s.needs) { if (!steps.has(n)) bad.push(`step ${s.id}: needs unknown step ${n}`); else if (g.steps.indexOf(steps.get(n)) > g.steps.indexOf(s)) bad.push(`step ${s.id}: needs ${n}, which comes later`); }
    for (const [v, id] of s.ops) { if (!has(id)) bad.push(`step ${s.id}: no part ${id}`); if (!['screw', 'lift', 'pull', 'letdown'].includes(v)) bad.push(`step ${s.id}: unknown verb ${v}`); if (v !== 'letdown') { if (seen.has(id)) bad.push(`${id} is removed twice`); seen.add(id); } }
    for (const o of s.oil || []) if (!g.oils[o.type]) bad.push(`step ${s.id}: unknown oil ${o.type}`);
  }
  for (const j of g.jobs) if (j.goals !== 'all') for (const n of j.goals) if (!steps.has(n)) bad.push(`job ${j.id}: unknown step ${n}`);
  for (const f of g.faults) { cite(f.src, `fault "${f.sign}"`); if (!g.jobs.some(j => j.id === f.job)) bad.push(`fault "${f.sign}": unknown job ${f.job}`); }
  const out = new Set(); for (const s of g.steps) for (const [v, id] of s.ops) if (v !== 'letdown') (units[id]?.kids || [id]).forEach(k => out.add(k));
  for (const id of ids) if (!out.has(id) && !['1', '1-2'].includes(id)) bad.push(`part ${id} is never removed by any step`);
  return bad;
}
export function load(id) {
  const m = join(root, 'movements', id), read = f => readFileSync(f, 'utf8');
  return { guide: YAML.parse(read(join(m, 'guide.yaml'))), parts: JSON.parse(read(join(m, 'parts.json'))), sources: YAML.parse(read(join(root, 'resources', id, 'sources.yaml'))) };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const list = [];
  for (const id of readdirSync(join(root, 'movements'))) {
    if (!existsSync(join(root, 'movements', id, 'guide.yaml'))) continue;
    const { guide, parts, sources } = load(id), bad = check(guide, parts, sources);
    if (bad.length) { console.error(`${id}:\n  ` + bad.join('\n  ')); process.exit(1); }
    const o = join(root, 'web/public/movements', id); mkdirSync(o, { recursive: true });
    guide.sources = sources.sources.map(({ id, title, publisher, version, date, url, note }) => ({ id, title, publisher, version, date, url, note }));
    writeFileSync(join(o, 'guide.json'), JSON.stringify(guide)); writeFileSync(join(o, 'parts.json'), JSON.stringify({ ...parts, hash: createHash('sha256').update(readFileSync(join(root, 'movements', id, 'parts.bin'))).digest('hex').slice(0, 12) })); copyFileSync(join(root, 'movements', id, 'parts.bin'), join(o, 'parts.bin'));
    list.push({ id, name: guide.name }); console.log(`${id}: ${parts.parts.length} parts, ${guide.steps.length} steps, ${guide.jobs.length} repairs, ${guide.faults.length} faults`);
  }
  writeFileSync(join(root, 'web/public/movements/index.json'), JSON.stringify(list));
}
