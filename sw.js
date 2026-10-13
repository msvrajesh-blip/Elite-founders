/* EliteFounders service worker
   - Network-first for the app files (you always get the latest when online)
   - Falls back to the cached copy when offline
   - Never touches Supabase / API traffic */
const VERSION = "ef-v1";
const SHELL = [
  "./", "index.html", "css/styles.css",
  "js/data.js", "js/render.js", "js/auth.js", "js/badges.js", "js/main.js", "js/pwa.js",
  "manifest.webmanifest",
  "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Pinned Supabase library from the CDN: cache so the app can start offline
  if (url.origin !== self.location.origin) {
    if (url.hostname === "cdn.jsdelivr.net") {
      event.respondWith(
        caches.match(req).then(hit => hit || fetch(req).then(res => {
          const copy = res.clone();
          caches.open(VERSION).then(c => c.put(req, copy));
          return res;
        }))
      );
    }
    return; // everything else (Supabase API, images) goes straight to the network
  }

  event.respondWith(
    fetch(req)
      .then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then(c => c.put(req, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: true }).then(hit =>
          hit || (req.mode === "navigate" ? caches.match("index.html") : Response.error())
        )
      )
  );
});
