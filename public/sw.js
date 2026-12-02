// Magpie minimal service worker (Build -87, audit Finding 11).
// Its job is installability + a network-first shell: it never
// caches API responses and never serves stale app data.
const CACHE = "signl-shell-v1";
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/", "/manifest.json"])).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.pathname.startsWith("/api/")) return; // network only
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request).then((r) => r || caches.match("/"))));
});
// Web Push (Build -266): the payload is the JSON lib/webpush.js
// encrypts ({ title, body, kind, noteId, url }). Before -266 this
// worker had no push handler at all, so a browser subscription
// could never have displayed anything.
self.addEventListener("push", (e) => {
  let data = { title: "Magpie", body: "You have a new update in Magpie.", url: "/" };
  try { if (e.data) data = { ...data, ...e.data.json() }; } catch (err) { /* keep defaults */ }
  e.waitUntil(self.registration.showNotification(data.title || "Magpie", {
    body: String(data.body || "").slice(0, 240),
    icon: "/assets/icon.png",
    data: { url: data.url || "/", kind: data.kind || "", noteId: data.noteId || "" },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const target = (e.notification.data && e.notification.data.url) || "/";
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
    for (const w of wins) { if ("focus" in w) { try { w.navigate(target); } catch (err) {} return w.focus(); } }
    return clients.openWindow(target);
  }));
});
