// The real app in a real Chrome, at desktop and phone size. Needs a build: npm run build && npm run test:ui
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { open } from '../tools/browser.mjs';
let b; before(async () => { b = await open(); }); after(() => b?.close());
const T = { timeout: 300000 };
const text = (p, s) => p.locator(s).innerText();
for (const phone of [false, true]) {
  const at = phone ? 'phone' : 'desktop';
  test(`${at}: walk a repair out and back, change caliber, look inside, find a fault`, T, async () => {
    const p = await b.page({ phone, scale: 1, still: true }); const step = async () => { await p.evaluate('movemend.settle();movemend.frames(1)'); };
    assert.match(await text(p, '#n'), /start/i); await p.click('#next'); await step(); assert.match(await text(p, '#card'), /oscillating weight/i);
    await p.selectOption('#job', 'balancejob'); await step(); const n = await p.evaluate('movemend.path.length'); assert.ok(n >= 2 && n < 8, `${n} steps to reach the balance`);
    for (let i = 0; i < n; i++) { await p.click('#next'); await step(); } assert.match(await text(p, '#card h2'), /balance/i);
    await p.fill('#note', 'spring touched the arm'); await p.click('#dir'); await step(); assert.match(await text(p, '#card h2'), /^fit the balance/i); assert.match(await text(p, '#card'), /9010/); assert.equal(await p.inputValue('#note'), 'spring touched the arm');
    for (let i = 0; i < n; i++) { await p.click('#next'); await step(); } assert.equal(await p.evaluate('movemend.T'), 0, 'everything is back in');
    await p.click('[data-c="sw200-1"]'); await step(); await p.click('[data-m="explore"]'); await step(); for (const c of ['#run', '#flip', '#xray', '#cut', '#weight']) { await p.locator(c).click(); await step(); }
    await p.click('[data-m="ref"]'); await step(); assert.match(await text(p, '#ref'), /Sellita SW200-1/); await p.locator('#ref [data-job="teeth"]').first().click(); await step(); assert.equal(await p.inputValue('#job'), 'teeth');
    assert.ok(await p.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'nothing sticks out sideways'); const small = await p.evaluate(() => [...document.querySelectorAll('button,select')].filter(e => e.offsetParent && e.id !== 'x' && e.getBoundingClientRect().height < 32).map(e => e.outerHTML.slice(0, 80))); assert.deepEqual(small, [], 'every button is big enough to tap');
    assert.deepEqual(await p.evaluate('movemend.errors'), []); assert.deepEqual(p.bad, []); await p.context().close();
  });
}
test('tapping a part names it', T, async () => {
  const p = await b.page({ still: true }); await p.evaluate('movemend.frames(1)'); const box = await p.locator('#c').boundingBox(); let named = 0;
  for (const [x, y] of [[.3, .45], [.45, .5], [.55, .45]]) { await p.mouse.click(box.x + box.width * x, box.y + box.height * y); if (await p.locator('#info').isVisible()) { named++; assert.match(await text(p, '#info'), /ETA position/); } } assert.ok(named, 'one of three taps on the movement hit a part'); await p.context().close();
});
test('it plays by itself with the real loop running', T, async () => {
  const p = await b.page({ live: true }); await p.selectOption('#speed', '2'); await p.click('#next'); const t0 = await p.evaluate('movemend.T'); await p.waitForFunction(t => movemend.T > t, t0, { timeout: 120000 }); assert.deepEqual(p.bad, []); await p.context().close();
});
test('the saved report says what it needs to and leaves notes out', T, async () => {
  const p = await b.page({ still: true }); await p.evaluate('movemend.go(1)'); await p.fill('#note', 'PRIVATE'); await p.click('[data-m="ref"]'); const [d] = await Promise.all([p.waitForEvent('download'), p.click('#report')]); const s = (await (await d.createReadStream()).toArray()).join(''); assert.match(s, /Version \d/); assert.match(s, /load +eta-2824-2/); assert.ok(!s.includes('PRIVATE')); await p.context().close();
});
