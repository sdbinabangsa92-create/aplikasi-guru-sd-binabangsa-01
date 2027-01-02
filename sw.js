/* Service worker: hanya menyimpan aset statis aplikasi.
   Data sekolah TIDAK disimpan di cache ini (data ada di Google Drive/localStorage).
   Berkas inti aplikasi (index.html, app-github.js, config.js, siswa.html, wali.html)
   selalu diambil versi terbaru dari jaringan lebih dulu (network-first),
   cache hanya cadangan saat offline, agar perbaikan fitur langsung tampil. */
var CACHE = "guru-bina-bangsa-01-v41";
var ASSETS = [
  "./", "./index.html", "./config.js", "./app-github.js", "./offline.html",
  "./manifest.webmanifest", "./sekolah.html", "./siswa.html", "./wali.html", "./logo-siswa.svg"];
var INTI = ["/", "/index.html", "/app-github.js", "/config.js", "/siswa.html", "/wali.html", "/sekolah.html"];
function berkasInti(url) {
  return INTI.some(function (p) { return url.pathname === p || url.pathname.endsWith(p); });
}
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    /* Simpan satu per satu: satu aset gagal tidak menggagalkan pemasangan,
       supaya service worker baru tetap aktif menggantikan yang lama. */
    return Promise.all(ASSETS.map(function (a) {
      return fetch(a, { cache: "no-store" }).then(function (res) {
        if (res && res.ok) return c.put(a, res);
      }).catch(function () {});
    }));
  }).then(function () { return self.skipWaiting(); }));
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
  if (url.origin !== location.origin) return;
  if (e.request.mode === "navigate" || berkasInti(url)) {
    /* Network-first: versi terbaru dulu, cache hanya bila jaringan gagal. */
    e.respondWith(fetch(e.request.url, { cache: "no-store", credentials: "same-origin" })
      .then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
        }
        return res;
      })
      .catch(function () {
        return caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
          return hit || caches.match("./index.html") || caches.match("./offline.html");
        });
      }));
    return;
  }
  e.respondWith(caches.match(e.request).then(function (hit) {
    return hit || fetch(e.request).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
      return res;
    });
  }));
});
