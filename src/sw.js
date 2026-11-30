// Uygulama dosyalarını telefonda saklar: internet yokken de açılsın. Yeni sürüm varsa arka planda indirilir.
const CACHE = "saha-v__VER__";
const FILES = ["./", "index.html", "app.js", "style.css", "manifest.webmanifest", "icons/icon-192.png", "icons/apple-touch-icon.png", "img/giris.jpg", "img/panel.jpg", "img/logo-beyaz.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return; // Firebase ve çeviri isteklerine karışma
  e.respondWith(
    fetch(e.request).then((r) => { const c = r.clone(); caches.open(CACHE).then((ca) => ca.put(e.request, c)); return r; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match("index.html")))
  );
});

// Bildirim geldiğinde göster (uygulama kapalıyken de)
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch {}
  const n = d.notification || {};
  e.waitUntil(self.registration.showNotification(n.title || "Saha Uygunsuzluk", { body: n.body || "", icon: "icons/icon-192.png", badge: "icons/icon-192.png", tag: (d.data && d.data.ncr) || undefined }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => (cs[0] ? cs[0].focus() : self.clients.openWindow("./"))));
});
