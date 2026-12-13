/* Service worker sederhana untuk aplikasi tukang.
   Jaringan didahulukan, jadi perubahan dari GitHub selalu langsung terpakai.
   Cache hanya dipakai saat tidak ada internet, supaya aplikasi tetap terbuka. */
const CACHE = 'absensi-tukang-v1';
const SHELL = ['/', '/index.html', '/css/style.css', '/js/config.js', '/js/tukang.js', '/assets/logo.png', '/manifest.webmanifest'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).catch(function () {}));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); })); })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;        // Supabase dan CDN tidak disentuh
  if (url.pathname.indexOf('/admin') === 0 || url.pathname.indexOf('/.well-known') === 0) return; // halaman admin tetap web biasa
  e.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) { return hit || (req.mode === 'navigate' ? caches.match('/index.html') : undefined); });
    })
  );
});
