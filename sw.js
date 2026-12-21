/* Service worker kecil: bikin aplikasi bisa dipasang di layar HP dan tetap kebuka
   walau sinyal hilang. Selalu ambil versi terbaru dulu (network-first). */
const CACHE = "app-v3";
const FILE = ["./", "./index.html", "./manifest.json", "./ikon-192.png", "./ikon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILE)).catch(() => {})); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x))))); self.clients.claim(); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;   // Firebase dll. tidak disentuh
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok && !u.search) { const salin = r.clone(); caches.open(CACHE).then(c => c.put(e.request, salin)); }
    return r;
  }).catch(() => caches.match(e.request).then(r => r || caches.match("./index.html"))));
});
