// sw.js — the service worker: a small script the browser runs alongside the app.
//
// Problem it solves: browsers keep saved ("cached") copies of the app's files, so after
// an update you could keep getting OLD code. This worker sits between the app and the
// network and uses a "network first" strategy for the app's own files:
//   1. Always ask the server for the latest version (cache: 'no-cache' = check for changes).
//   2. Save what it gets, so…
//   3. …if you're offline (bad gym signal), it serves the last saved copy instead.
// Requests to other sites (weather, food database) are left alone.

const CACHE = 'fittrack-files';

self.addEventListener('install', () => self.skipWaiting());          // start right away
self.addEventListener('activate', e => e.waitUntil(self.clients.claim())); // control open pages now

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  event.respondWith((async () => {
    try {
      // Page loads ("navigate") can't be copied with new options, so fetch them by URL.
      const fresh = await fetch(req.mode === 'navigate' ? req.url : req, { cache: 'no-cache' });
      if (fresh.ok) {
        const cache = await caches.open(CACHE);
        cache.put(req, fresh.clone());
      }
      return fresh;
    } catch {
      const saved = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
      return saved || Response.error();
    }
  })());
});
