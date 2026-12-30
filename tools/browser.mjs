// A small static server and a Chrome to drive, shared by the UI tests and the screenshots.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const dist = fileURLToPath(new URL('../dist', import.meta.url)), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' };
export async function open() {
  if (!existsSync(join(dist, 'index.html'))) throw Error('No dist folder. Run npm run build first.');
  const server = createServer(async (q, r) => { let p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html'; try { const b = await readFile(join(dist, p)); r.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } });
  await new Promise(k => server.listen(0, '127.0.0.1', k)); const base = `http://127.0.0.1:${server.address().port}/`;
  const chrome = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = async (o = {}) => {
    const phone = o.phone, c = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: phone ? (o.scale || 2) : 1, isMobile: !!phone, hasTouch: !!phone, colorScheme: o.dark ? 'dark' : 'light', reducedMotion: o.still ? 'reduce' : 'no-preference' }), p = await c.newPage(), bad = [];
    p.on('pageerror', e => bad.push(String(e))); p.on('response', r => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); }); p.on('console', m => { if (m.type() === 'error') bad.push(m.text()); }); p.bad = bad;
    await p.goto(base + (o.live ? '' : '?manual') + (o.hash || '')); await p.waitForFunction('window.movemend', null, { timeout: 240000 }); return p;
  };
  return { page, base, close: async () => { await browser.close(); server.close(); } };
}
