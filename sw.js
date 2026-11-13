/* EliteFounders service worker v28
   - Pages (HTML): network first with a short timeout, so deployed updates always arrive; cached copy only if offline/slow.
   - Versioned CSS/JS/icons (the ?v=NN in index.html): cache first, so repeat visits start almost instantly.
   - Everything else same-origin: network first, cache as fallback.
   Bump EF_VERSION together with the ?v= number in index.html whenever you deploy changes. */
const EF_VERSION = 'v28';
const EF_CACHE = 'elitefounders-shell-' + EF_VERSION;
/* The data library (Supabase) comes from a CDN. It is versioned, so it is saved here once and then starts instantly from the phone
   instead of waiting for the CDN every time the app opens. */
const EF_CDN_LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4';
const EF_ASSETS = [
  './', './index.html',
  './css/elitefounders.css?v=28', './js/boot.js?v=28', './js/nav.js?v=28', './js/push.js?v=28', './js/feedback.js?v=28', './js/push-notify.js?v=28', './js/message-alert.js?v=28', './badge-72.png', './logo.png', './js/onboarding.js?v=28', './js/update9.js?v=28',
  './js/data.js?v=28', './js/render.js?v=28', './js/auth.js?v=28', './js/analytics.js?v=28', './js/main.js?v=28',
  './js/extras.js?v=28', './js/challenge.js?v=28', './js/verified.js?v=28', './js/create-sheet.js?v=28',
  './js/chat-media.js?v=28', './js/chat-actions.js?v=28', './js/post-preview.js?v=28',
  './js/update2.js?v=28', './js/update3.js?v=28', './js/update4.js?v=28', './js/update5.js?v=28', './js/eagle.js?v=28', './js/chatkit.js?v=28', './js/theme.js?v=28', './js/networks.js?v=28', './js/badges.js?v=28', './js/pwa.js?v=28', './manifest.json', './logo.png', './favicon.ico', './icon-192.png', './icon-512.png', './icon-maskable-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(EF_CACHE)
      .then(cache => Promise.all(EF_ASSETS.map(path => cache.add(new Request(path, { cache: 'reload' })).catch(() => {})).concat([
        fetch(EF_CDN_LIB, { mode: 'cors' }).then(r => { if (r && r.ok) return cache.put(EF_CDN_LIB, r); }).catch(() => {})
      ])))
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
  if (request.url === EF_CDN_LIB) {
    /* saved copy first (rebuilt as a plain script response), the CDN only if nothing is saved yet */
    event.respondWith(caches.open(EF_CACHE).then(c => c.match(EF_CDN_LIB, { ignoreVary: true })).then(hit => {
      if (hit) return hit.blob().then(b => new Response(b, { status: 200, headers: { 'Content-Type': 'application/javascript; charset=utf-8' } }));
      return fetch(request);
    }).catch(() => fetch(request)));
    return;
  }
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

/* Number on the app icon = notifications still waiting in the tray (a chat with 3 new messages counts 3).
   Works where the phone supports the Badging API; on every other phone it is silently ignored. */
async function efUpdateBadge() {
  try {
    const list = await self.registration.getNotifications();
    let n = 0;
    list.forEach(x => { const d = x.data || {}; if (d.kind !== 'test') n += Math.max(1, Number(d.count) || 1); });
    const nav = self.navigator;
    if (nav && n > 0 && nav.setAppBadge) await nav.setAppBadge(n);
    else if (nav && nav.clearAppBadge) await nav.clearAppBadge();
  } catch (e) {}
}

self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data ? event.data.text() : '' }; }
  if (!data || typeof data !== 'object') data = {};
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    /* the app is open and on screen: it already shows this live, so no system notification (Chrome allows this) */
    if (data.kind !== 'test' && wins.some(c => c.visibilityState === 'visible' && c.focused)) { wins.forEach(c => c.postMessage({ type: 'ef-push', data })); return; }
    let title = String(data.title || 'The EliteFounders').slice(0, 80);
    const tag = data.tag ? String(data.tag) : '';
    const meta = { url: String(data.url || '/#home'), kind: String(data.kind || ''), count: 1, ids: [] };
    let body = String(data.body || '').slice(0, 200);
    /* messages of the same chat share one notification: keep a running count, and ignore the same message arriving twice */
    if (tag && (data.kind === 'message' || data.kind === 'network')) {
      try {
        const prev = (await self.registration.getNotifications({ tag }))[0];
        const pd = (prev && prev.data) || {};
        const ids = Array.isArray(pd.ids) ? pd.ids.slice(-30) : [];
        if (data.mid && ids.indexOf(String(data.mid)) >= 0) return;          /* duplicate delivery of a message already shown */
        meta.count = prev ? (Number(pd.count) || 1) + 1 : 1;
        meta.ids = ids;
        if (meta.count > 1) body = (meta.count + ' new messages \u00b7 ' + body).slice(0, 200);
      } catch (e) {}
    }
    if (data.mid) meta.ids.push(String(data.mid));
    const options = {
      body,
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
    if (data.kind !== 'test') await efUpdateBadge();
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(efUpdateBadge());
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
