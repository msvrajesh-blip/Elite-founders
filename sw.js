/* EliteFounders service worker v26
   - Pages (HTML): network first with a short timeout, so deployed updates always arrive; cached copy only if offline/slow.
   - Versioned CSS/JS/icons (the ?v=NN in index.html): cache first, so repeat visits start almost instantly.
   - Everything else same-origin: network first, cache as fallback.
   Bump EF_VERSION together with the ?v= number in index.html whenever you deploy changes. */
const EF_VERSION = 'v26';
const EF_CACHE = 'elitefounders-shell-' + EF_VERSION;
const EF_ASSETS = [
  './', './index.html',
  './css/elitefounders.css?v=26', './js/boot.js?v=26', './js/nav.js?v=26', './js/push.js?v=26', './js/feedback.js?v=26', './js/push-notify.js?v=26', './js/message-alert.js?v=26', './badge-72.png', './logo.png', './js/onboarding.js?v=26', './js/update9.js?v=26',
  './js/data.js?v=26', './js/render.js?v=26', './js/auth.js?v=26', './js/analytics.js?v=26', './js/main.js?v=26',
  './js/extras.js?v=26', './js/challenge.js?v=26', './js/verified.js?v=26', './js/create-sheet.js?v=26',
  './js/chat-media.js?v=26', './js/chat-actions.js?v=26', './js/post-preview.js?v=26',
  './js/update2.js?v=26', './js/update3.js?v=26', './js/update4.js?v=26', './js/update5.js?v=26', './js/eagle.js?v=26', './js/chatkit.js?v=26', './js/theme.js?v=26', './js/networks.js?v=26', './js/badges.js?v=26', './js/pwa.js?v=26', './manifest.json', './logo.png', './favicon.ico', './icon-192.png', './icon-512.png', './icon-maskable-512.png'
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

/* Open instantly from the saved copy, then fetch the newest page for next time. First visit (nothing saved) waits for the network. */
function pageStaleWhileRevalidate(request) {
  const key = './index.html';
  const update = fetch(request).then(response => {
    if (response && response.ok) { const copy = response.clone(); caches.open(EF_CACHE).then(c => c.put(key, copy)).catch(() => {}); }
    return response;
  });
  return caches.match(key).then(hit => {
    if (hit) { update.catch(() => {}); return hit; }
    return update.catch(() => caches.match(key).then(h => h || Response.error()));
  });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const isPage = request.mode === 'navigate' || (request.headers.get('accept') || '').includes('text/html');
  if (url.pathname.indexOf('/api/') === 0) return;   /* never cache API calls */
  if (isPage) { event.respondWith(pageStaleWhileRevalidate(request)); return; }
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


/* ================= PUSH NOTIFICATIONS (work with the app closed) ================= */
/* The browser only accepts `timestamp` as a plain number (milliseconds).
   A date string from the database (for example "2026-11-11T10:20:30Z") makes showNotification throw,
   so the real message never pops up while the Settings test (which sends no timestamp) works fine. */
function efSafeTimestamp(value) {
  let n = Number(value);
  if (!Number.isFinite(n) || n <= 0) n = Date.parse(value);
  if (!Number.isFinite(n) || n <= 0) return Date.now();
  if (n < 1e12) n = n * 1000;            /* seconds -> milliseconds */
  return n;
}

self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data ? event.data.text() : '' }; }
  if (!data || typeof data !== 'object') data = {};
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    /* the app is open and on screen: it already shows this live, so no system notification (Chrome allows this) */
    if (data.kind !== 'test' && wins.some(c => c.visibilityState === 'visible' && c.focused)) { wins.forEach(c => c.postMessage({ type: 'ef-push', data })); return; }
    const title = String(data.title || 'The EliteFounders').slice(0, 80);
    const tag = data.tag ? String(data.tag) : '';
    const meta = { url: String(data.url || '/#home'), kind: String(data.kind || '') };
    const options = {
      body: String(data.body || '').slice(0, 200),
      icon: '/icon-192.png', badge: '/badge-72.png',
      timestamp: efSafeTimestamp(data.ts), vibrate: [90, 40, 90],
      data: meta
    };
    if (tag) { options.tag = tag; options.renotify = true; }
    try {
      await self.registration.showNotification(title, options);
    } catch (err) {
      /* last resort: a plain notification, so a message is never silently lost */
      await self.registration.showNotification(title, { body: options.body, icon: options.icon, data: meta });
    }
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  let target; try { target = new URL((event.notification.data && event.notification.data.url) || '/#home', self.location.origin); } catch (e) { target = new URL('/#home', self.location.origin); }
  if (target.origin !== self.location.origin) target = new URL('/#home', self.location.origin);
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of wins) {
      try { if (new URL(c.url).origin === self.location.origin) { await c.focus(); c.postMessage({ type: 'ef-open', url: target.href }); return; } } catch (e) {}
    }
    await self.clients.openWindow(target.href);      /* app was closed: opens the app straight on the right chat / screen */
  })());
});

/* the browser rotated the push address: get a new one; the app saves it to the database the next time it opens */
self.addEventListener('pushsubscriptionchange', event => {
  event.waitUntil((async () => {
    try {
      const old = event.oldSubscription, key = old && old.options && old.options.applicationServerKey;
      if (!key) return;
      await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      wins.forEach(c => c.postMessage({ type: 'ef-resubscribed' }));
    } catch (e) {}
  })());
});
