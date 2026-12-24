// Service worker of the whole site, registered by app.js. It keeps only files that never change
// under their name: stylesheets, scripts and paid content with a hash in the name
// (scripts/lib/versi.js, scripts/lib/kelas.js) the picture compilers (version in the folder name) and the fonts (a new font file gets a new name). Hosts such as GitHub
// Pages let the browser keep a file for only 10 minutes; with this it is downloaded once.
// Pages, lists and calls to the server are never kept, so new content shows at once. Only when a page
// cannot be fetched because there is no connection, galat.html stands in for it.
// The paid content is kept as it was downloaded, encrypted.
'use strict';
const SIMPANAN = 'pb-berkas-1';
const TETAP = /\.[0-9a-f]{10}\.(?:css|js|json)$|\/assets\/vendor\/(?:tikzjax|asymptote)-\d[^/]*\/|\/assets\/(?:katex\/fonts|font)\/[^/]+\.woff2$/;
const MAKS = 400; // files; the oldest go first
const GALAT = 'pb-galat-{{GALAT}}'; // the build writes the hash of galat.html here

self.addEventListener('install', (ev) => {
  self.skipWaiting();
  ev.waitUntil(caches.open(GALAT).then((c) => c.add(new Request('galat.html', { cache: 'reload' }))).catch(() => {}));
});
self.addEventListener('activate', (ev) => ev.waitUntil((async () => {
  // the browser asks for the page while this worker starts, so opening a page does not become slower
  if (self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => {});
  for (const n of await caches.keys().catch(() => [])) if (n.startsWith('pb-galat-') && n !== GALAT) await caches.delete(n);
  await self.clients.claim();
})()));

async function simpan(cache, minta, jawab) {
  await cache.put(minta, jawab);
  const kunci = await cache.keys();
  await Promise.all(kunci.slice(0, Math.max(0, kunci.length - MAKS)).map((k) => cache.delete(k)));
}

self.addEventListener('fetch', (ev) => {
  const r = ev.request, u = new URL(r.url);
  if (r.mode === 'navigate' && r.method === 'GET' && u.origin === location.origin) {
    ev.respondWith((async () => {
      try { return (await ev.preloadResponse) || await fetch(r); } catch (x) {
        const ada = await caches.match('galat.html', { cacheName: GALAT }).catch(() => null);
        if (ada) return ada;
        throw x;
      }
    })());
    return;
  }
  if (r.method !== 'GET' || u.origin !== location.origin || !TETAP.test(u.pathname)) return;
  ev.respondWith((async () => {
    // storage can be full or forbidden: then the file simply comes from the network
    const cache = await caches.open(SIMPANAN).catch(() => null);
    const ada = cache && r.cache !== 'reload' && await cache.match(r).catch(() => null);
    if (ada) return ada;
    const j = await fetch(r);
    // not a login page of a wifi network that answers in place of the site
    if (cache && j.status === 200 && !j.redirected && !/text\/html/.test(j.headers.get('content-type') || '')) ev.waitUntil(simpan(cache, r, j.clone()).catch(() => {}));
    return j;
  })());
});
