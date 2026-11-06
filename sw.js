/* EliteFounders service worker v18
   - Pages (HTML): network first with a short timeout, so deployed updates always arrive; cached copy only if offline/slow.
   - Versioned CSS/JS/icons (the ?v=NN in index.html): cache first, so repeat visits start almost instantly.
   - Everything else same-origin: network first, cache as fallback.
   Bump EF_VERSION together with the ?v= number in index.html whenever you deploy changes. */
const EF_VERSION = 'v18';
const EF_CACHE = 'elitefounders-shell-' + EF_VERSION;
const EF_ASSETS = [
  './', './index.html',
  './css/elitefounders.css?v=18', './js/onboarding.js?v=18',
  './js/data.js?v=18', './js/render.js?v=18', './js/auth.js?v=18', './js/analytics.js?v=18', './js/main.js?v=18',
  './js/extras.js?v=18', './js/challenge.js?v=18', './js/verified.js?v=18', './js/create-sheet.js?v=18',
  './js/chat-media.js?v=18', './js/chat-actions.js?v=18', './js/post-preview.js?v=18',
  './js/update2.js?v=18', './js/update3.js?v=18', './js/update4.js?v=18', './js/update5.js?v=18', './js/eagle.js?v=18', './js/chatkit.js?v=18', './js/theme.js?v=18', './js/networks.js?v=18', './js/badges.js?v=18', './js/pwa.js?v=18', './manifest.json', './logo.png', './favicon.ico', './icon-192.png', './icon-512.png', './icon-maskable-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(EF_CACHE)
      .then(cache => Promise.all(EF_ASSETS.map(path => cache.add(new Request(path, { cache: 'reload' })).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('elitefounders-shell-') && k !== EF_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function networkFirst(request, timeoutMs) {
  return new Promise(resolve => {
    let settled = false;
    const fromCache = () => caches.match(request, { ignoreSearch: false }).then(hit => hit || (request.mode === 'navigate' ? caches.match('./index.html') : undefined));
    const timer = timeoutMs ? setTimeout(() => { fromCache().then(hit => { if (hit && !settled) { settled = true; resolve(hit); } }); }, timeoutMs) : null;
    fetch(request).then(response => {
      if (timer) clearTimeout(timer);
      if (response && response.ok) { const copy = response.clone(); caches.open(EF_CACHE).then(c => c.put(request, copy)).catch(() => {}); }
      if (!settled) { settled = true; resolve(response); }
    }).catch(() => {
      if (timer) clearTimeout(timer);
      fromCache().then(hit => { if (!settled) { settled = true; resolve(hit || Response.error()); } });
    });
  });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const isPage = request.mode === 'navigate' || (request.headers.get('accept') || '').includes('text/html');
  if (isPage) { event.respondWith(networkFirst(request, 3500)); return; }
  const isStatic = /\.(?:css|js|png|jpg|jpeg|svg|webp|ico|woff2?)$/i.test(url.pathname) && url.search.indexOf('v=') !== -1;
  if (isStatic) {
    event.respondWith(caches.match(request).then(hit => hit || fetch(request).then(response => {
      if (response && response.ok) { const copy = response.clone(); caches.open(EF_CACHE).then(c => c.put(request, copy)).catch(() => {}); }
      return response;
    })));
    return;
  }
  event.respondWith(networkFirst(request, 0));
});
