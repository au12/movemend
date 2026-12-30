// Works offline after the first visit. Files with a hash in their address never change, so they come from the cache; everything else is asked for first.
const C = 'movemend-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
const fixed = u => u.pathname.includes('/assets/') || u.searchParams.has('v');
async function answer(req, u) {
  const c = await caches.open(C), have = await c.match(req); if (have && fixed(u)) return have;
  try {
    const r = await fetch(req); if (r.ok) { if (u.searchParams.has('v')) for (const k of await c.keys()) { const o = new URL(k.url); if (o.pathname === u.pathname && o.search !== u.search) await c.delete(k); } await c.put(req, r.clone()); } return r;
  } catch (e) { const any = have || (req.mode === 'navigate' && await c.match(new URL('./', self.registration.scope))); if (any) return any; throw e; }
}
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method === 'GET' && u.origin === location.origin) e.respondWith(answer(e.request, u)); });
