// Service worker of the whole site, registered by app.js. It keeps only files that never change
// under their name: stylesheets, scripts and paid content with a hash in the name
// (scripts/lib/versi.js, scripts/lib/kelas.js) the picture compilers (version in the folder name) and the fonts (a new font file gets a new name). Hosts such as GitHub
// Pages let the browser keep a file for only 10 minutes; with this it is downloaded once.
// Pages, lists and calls to the server are never touched, so new content shows at once.
// The paid content is kept as it was downloaded, encrypted.
'use strict';
const SIMPANAN = 'pb-berkas-1';
const TETAP = /\.[0-9a-f]{10}\.(?:css|js|json)$|\/assets\/vendor\/(?:tikzjax|asymptote)-\d[^/]*\/|\/assets\/(?:katex\/fonts|font)\/[^/]+\.woff2$/;
const MAKS = 400; // files; the oldest go first

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (ev) => ev.waitUntil(self.clients.claim()));

async function simpan(cache, minta, jawab) {
  await cache.put(minta, jawab);
  const kunci = await cache.keys();
  await Promise.all(kunci.slice(0, Math.max(0, kunci.length - MAKS)).map((k) => cache.delete(k)));
}

self.addEventListener('fetch', (ev) => {
  const r = ev.request, u = new URL(r.url);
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
