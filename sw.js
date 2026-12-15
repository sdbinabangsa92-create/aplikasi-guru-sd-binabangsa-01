/* Service worker: hanya menyimpan aset statis aplikasi.
   Data sekolah TIDAK disimpan di cache ini (data ada di Google Drive/localStorage). */
var CACHE = "guru-bina-bangsa-01-v2";
var ASSETS = [
  "./", "./index.html", "./config.js", "./app-github.js", "./offline.html",
  "./manifest.webmanifest", "./assets/logo-sekolah.jpg",
  "./assets/icon-192.png", "./assets/icon-512.png", "./assets/apple-touch-icon.png"
];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); })
    .then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var url = new URL(e.request.url);
  /* Jangan pernah cache panggilan Google API / login */
  if (url.hostname.indexOf("googleapis.com") >= 0 || url.hostname.indexOf("accounts.google.com") >= 0) return;
  if (e.request.method !== "GET") return;
  if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request).catch(function () { return caches.match("./offline.html"); }));
    return;
  }
  if (url.origin === location.origin) {
    e.respondWith(caches.match(e.request).then(function (hit) {
      return hit || fetch(e.request).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
        return res;
      });
    }));
  }
});
