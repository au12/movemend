#!/usr/bin/env node
// Retakes docs/screenshots from the built app: npm run build && npm run shots [name]
import { fileURLToPath } from 'node:url';
import { open } from './browser.mjs';
const out = n => fileURLToPath(new URL(`../docs/screenshots/${n}.jpg`, import.meta.url)), only = process.argv[2];
const desktop = [
  ['desktop-start', 'movemend.go(0)'], ['desktop-balance', 'movemend.go(4,.35)'], ['desktop-dial', 'movemend.go(15,0)'], ['desktop-refit', "movemend.go(10,0,true)"], ['desktop-parts', 'movemend.go(19)'],
  ['desktop-exploded', 'movemend.explore({e:1})'], ['desktop-section', 'movemend.explore({cut:1})'], ['desktop-running', "movemend.cal('sw200-1');movemend.explore({run:1,t:3.3,weight:0})", true], ['desktop-reference', "movemend.cal('eta-2824-2');movemend.explore({weight:0,flip:1});movemend.mode('ref')"]
], phone = [['mobile-start', 'movemend.go(0)'], ['mobile-step', 'movemend.go(9,1)'], ['mobile-explore', 'movemend.explore({e:1})'], ['mobile-refit', 'movemend.go(4,0,true)'], ['mobile-reference', "movemend.explore({});movemend.mode('ref')"]];
const b = await open();
for (const [set, isPhone] of [[desktop, false], [phone, true]]) for (const [name, js, dark] of set) {
  if (only && !name.includes(only)) continue; const p = await b.page({ phone: isPhone, dark, still: true }); await p.evaluate(js); await p.waitForTimeout(400); await p.evaluate(`movemend.settle();movemend.frames(${name.includes('section') ? 14 : isPhone ? 20 : 24})`);
  await p.screenshot({ path: out(name), type: 'jpeg', quality: 86, timeout: 180000 }); console.log(name, p.bad.length ? p.bad : ''); await p.context().close();
}
await b.close();
