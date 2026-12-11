/* يوم عبد — offline cache. Bump V when you publish a new build. */
var V = 'habits-1';

self.addEventListener('install', function (e) {
  e.waitUntil((async function () {
    var c = await caches.open(V);
    try { await c.addAll(['./']); } catch (err) { /* no index at the scope root: fine */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    var ks = await caches.keys();
    await Promise.all(ks.filter(function (k) { return k !== V; }).map(function (k) { return caches.delete(k); }));
    await self.clients.claim();
  })());
});

/* the page tells us its own URL once it is ready, so the first load is always cached */
self.addEventListener('message', function (e) {
  var d = e.data || {};
  if (d.type === 'cache' && d.url) {
    e.waitUntil(caches.open(V).then(function (c) { return c.add(d.url).catch(function () {}); }));
  }
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var u = new URL(req.url);
  if (u.origin !== self.location.origin) return;   /* prayer times API and anything else: untouched */

  if (req.mode === 'navigate') {
    e.waitUntil((async function () {                 /* refresh the copy for the next open */
      try {
        var c = await caches.open(V);
        var r = await fetch(req, { cache: 'no-store' });
        if (r && r.ok) await c.put(req, r.clone());
      } catch (err) {}
    })());
    e.respondWith((async function () {
      var c = await caches.open(V);
      var hit = await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      try {
        var r = await fetch(req);
        if (r && r.ok) await c.put(req, r.clone());
        return r;
      } catch (err) {
        var any = await c.match('./', { ignoreSearch: true });
        if (any) return any;
        return new Response('', { status: 503, statusText: 'offline' });
      }
    })());
    return;
  }

  e.respondWith((async function () {
    var c = await caches.open(V);
    var hit = await c.match(req);
    if (hit) return hit;
    try {
      var r = await fetch(req);
      if (r && r.ok && r.type === 'basic') await c.put(req, r.clone());
      return r;
    } catch (err) { return new Response('', { status: 503, statusText: 'offline' }); }
  })());
});
