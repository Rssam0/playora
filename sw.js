/* Playora: the document must always come from the network so a reload gets the
   current build. GitHub Pages serves index.html with max-age=600, so without
   this a returning visitor keeps an old document for up to ten minutes. */
const CACHE = 'playora-doc-v1';
const HOME = '/playora/';

self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(self.clients.claim()); });

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || req.mode !== 'navigate') return;
  event.respondWith((async () => {
    try {
      const fresh = await fetch(req, { cache: 'no-store' });
      if (fresh && fresh.ok) {
        const c = await caches.open(CACHE);
        c.put(HOME, fresh.clone());
      }
      return fresh;
    } catch (err) {
      const c = await caches.open(CACHE);
      const hit = (await c.match(req)) || (await c.match(HOME));
      return hit || Response.error();
    }
  })());
});
