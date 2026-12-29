/* public lists stay readable offline */
self.addEventListener('fetch', function (e) {
  var r = e.request;
  if (r.method !== 'GET' || !/\.supabase\.co\/rest\/v1\/(posts|launches|profiles|problems|promos)\?/.test(r.url)) return;
  e.stopImmediatePropagation();
  e.respondWith(caches.open('ef-data-v4').then(function (c) {
    return fetch(r).then(function (res) {
      if (res.ok) c.put(r, res.clone()).then(function () { return c.keys(); }).then(function (k) { if (k.length > 60) c.delete(k[0]); });
      return res;
    }).catch(function () { return c.match(r, { ignoreVary: true }).then(function (m) { return m || Response.error(); }); });
  }));
});
/* EliteFounders service worker v43
   - Pages (HTML): network first with a short timeout, so deployed updates always arrive; cached copy only if offline/slow.
   - Versioned CSS/JS/icons (the ?v=NN in index.html): cache first, so repeat visits start almost instantly.
   - Everything else same-origin: network first, cache as fallback.
   Bump EF_VERSION together with the ?v= number in index.html whenever you deploy changes. */
const EF_VERSION = 'v64-popup';
const EF_CACHE = 'elitefounders-shell-' + EF_VERSION;
/* The data library (Supabase) comes from a CDN. It is versioned, so it is saved here once and then starts instantly from the phone
   instead of waiting for the CDN every time the app opens. */
const EF_CDN_LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4';
const EF_ASSETS = [
  './', './index.html', './auth/emblem.png?v=49', './auth/mountain.jpg?v=49', './auth/skyline.png?v=49',
  './css/elitefounders.css?v=67', './js/fastboot.js?v=67', './js/boot.js?v=67', './js/nav.js?v=67', './js/push.js?v=67', './js/feedback.js?v=67', './js/push-notify.js?v=67', './js/message-alert.js?v=67', './js/premium.js?v=67', './badge-72.png', './logo.png?v=49', './icon-192.png?v=49', './js/onboarding.js?v=67', './js/update9.js?v=67',
  './js/data.js?v=67', './js/render.js?v=67', './js/auth.js?v=67', './js/analytics.js?v=67', './js/main.js?v=67',
  './js/extras.js?v=67', './js/challenge.js?v=67', './js/verified.js?v=67', './js/create-sheet.js?v=67',
  './js/chat-media.js?v=67', './js/chat-actions.js?v=67', './js/post-preview.js?v=67',
  './js/update46.js?v=67', './js/update50.js?v=67', './js/update51.js?v=67', './js/update52.js?v=67', './js/reactions.js?v=67', './js/update2.js?v=67', './js/update3.js?v=67', './js/update4.js?v=67', './js/update5.js?v=67', './js/eagle.js?v=67', './js/chatkit.js?v=67', './js/update39.js?v=67', './js/theme.js?v=67', './js/palette.js?v=67', './js/editprofile.js?v=67', './js/update28.js?v=67', './js/update29.js?v=67', './js/chat-docs.js?v=67', './js/links-core.js?v=67', './js/calls.js?v=67', './js/video.js?v=67', './js/item-preview.js?v=67', './js/opportunity.js?v=67', './js/collab.js?v=67', './js/desktop.js?v=67', './js/post-media.js?v=67', './js/swipe-tabs.js?v=67', './js/feed-motion.js?v=67', './js/networks.js?v=67', './js/update44.js?v=67', './js/badges.js?v=67', './js/pwa.js?v=67', './manifest.json', './logo.png', './favicon.ico', './icon-192.png', './icon-512.png', './icon-maskable-512.png'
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

/* Number on the app icon = unread messages + unread notifications. The server puts the real count in every alert (data.unread) and the open app
   keeps it up to date (message "ef-badge"), so swiping an alert away does not make the number lie. Only when no count is known yet
   it falls back to counting the alerts still waiting in the tray. Phones/launchers that cannot show a number show the red dot instead. */
async function efStoredState() {
  try {
    const r = await (await caches.open('ef-push-log')).match('/__unread');
    const j = r ? await r.json() : null;
    return j && Number.isFinite(j.n) && Date.now() - j.at < 7 * 864e5 ? { n: j.n, net: Number.isFinite(j.net) ? j.net : 0 } : null;
  } catch (e) { return null; }
}
async function efSetUnread(n, net) {
  try { await (await caches.open('ef-push-log')).put('/__unread', new Response(JSON.stringify({ n, net: net || 0, at: Date.now() }), { headers: { 'Content-Type': 'application/json' } })); } catch (e) {}
}
/* unread = number from the server (chat messages + notifications, NOT network messages: the server cannot know what a phone has read in networks).
   net = unread network messages this phone already knows about; they are added on top, and each new network alert adds one. */
async function efUpdateBadge(unread, bump, isNet) {
  try {
    let n = null, net = 0;
    const st = await efStoredState(); if (st) net = st.net;
    if (Number.isFinite(unread)) n = Math.max(0, Math.floor(unread)) + net;
    else if (st) { n = st.n + (bump ? 1 : 0); if (bump && isNet) net += 1; }
    if (n === null) {
      n = 0;
      (await self.registration.getNotifications()).forEach(x => { const d = x.data || {}; if (d.kind !== 'test') n += Math.max(1, Number(d.count) || 1); });
    } else await efSetUnread(n, net);
    const nav = self.navigator;
    if (nav && n > 0 && nav.setAppBadge) await nav.setAppBadge(n);
    else if (nav && nav.clearAppBadge) await nav.clearAppBadge();
  } catch (e) {}
}
/* the open app tells the worker the true unread number whenever it changes */
self.addEventListener('message', event => {
  const d = event.data || {};
  if (d.type === 'ef-badge' && Number.isFinite(d.n)) event.waitUntil(efSetUnread(Math.max(0, Math.floor(d.n)), Math.max(0, Math.floor(Number(d.net) || 0))));
});

/* Is the app REALLY on screen and able to show this message itself? A window that says "visible" is asked to confirm. If no window answers
   within 0.8 s (frozen page, page code from before this update, a ghost window the phone kept) the system pop-up is shown instead,
   so a message can never be swallowed silently. */
async function efAppHandles(wins, data) {
  const vis = wins.filter(c => c.visibilityState === 'visible' && c.focused);
  wins.filter(c => !vis.includes(c)).forEach(c => { try { c.postMessage({ type: 'ef-push', data }); } catch (e) {} });
  if (!vis.length) return false;
  const answers = await Promise.all(vis.map(c => new Promise(resolve => {
    let done = false; const finish = v => { if (!done) { done = true; resolve(v); } };
    try { const ch = new MessageChannel(); ch.port1.onmessage = e => finish(!!(e.data && e.data.handled)); c.postMessage({ type: 'ef-push', data }, [ch.port2]); } catch (e) { finish(false); }
    setTimeout(() => finish(false), 800);
  })));
  return answers.some(Boolean);
}

/* Receipt: what this phone did with the last alert. Saved on the phone (Settings > Notifications shows it) and sent to /api/push-ack so
   the server log shows whether the alert reached the phone and whether it was shown. Contains no message text and no names. */
async function efLogPush(o) {
  try {
    o.at = Date.now();
    try { o.perm = (self.Notification && self.Notification.permission) || ''; } catch (e) {}
    const c = await caches.open('ef-push-log');
    await c.put('/__last-push', new Response(JSON.stringify(o), { headers: { 'Content-Type': 'application/json' } }));
  } catch (e) {}
  try { await fetch('/api/push-ack', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o), keepalive: true }); } catch (e) {}
}

self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data ? event.data.text() : '' }; }
  if (!data || typeof data !== 'object') data = {};
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    /* the app is open and on screen: it already shows this live, so no system notification (Chrome allows this) */
    if (data.kind !== 'test' && await efAppHandles(wins, data)) { await efLogPush({ kind: String(data.kind || ''), mid: String(data.mid || '').slice(0, 40), shown: false, why: 'app_on_screen' }); return; }
    let title = String(data.title || 'The EliteFounders').slice(0, 80);
    const tag = data.tag ? String(data.tag) : '';
    const meta = { url: String(data.url || '/#home'), kind: String(data.kind || ''), count: 1, ids: [] };
    let body = String(data.body || '').slice(0, 200);
    let finalTag = tag, dup = false;
    if (tag && data.mid && (data.kind === 'message' || data.kind === 'network')) {
      /* every message is its own notification, so the number on the app icon = the number of unread messages */
      finalTag = tag + '~' + String(data.mid).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
      meta.group = tag;
      try {
        if ((await self.registration.getNotifications({ tag: finalTag })).length) dup = true;   /* same message delivered twice: refresh it quietly (Chrome needs every push to show something) */
        const same = (await self.registration.getNotifications()).filter(n => n.data && n.data.group === tag).sort((x, y) => (x.timestamp || 0) - (y.timestamp || 0));
        while (!dup && same.length >= 20) same.shift().close();                                          /* keep the tray tidy: newest 20 per chat */
      } catch (e) {}
    } else if (tag && (data.kind === 'message' || data.kind === 'network')) {
      try {
        const prev = (await self.registration.getNotifications({ tag }))[0];
        const pd = (prev && prev.data) || {};
        const ids = Array.isArray(pd.ids) ? pd.ids.slice(-30) : [];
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
    if (data.kind === 'call') { options.requireInteraction = true; options.vibrate = [400, 200, 400, 200, 400, 200, 400]; }   /* a ringing call stays on screen until it is answered or swiped away */
    if (finalTag) { options.tag = finalTag; options.renotify = !dup; if (dup) { options.silent = true; delete options.vibrate; } }   /* silent + vibrate is rejected by Chrome, which used to produce a SECOND plain alert */
    let shown = 'ok', why = '';
    try {
      await self.registration.showNotification(title, options);
    } catch (err) {
      /* last resort: a plain notification, so a message is never silently lost */
      shown = 'fallback'; why = String((err && err.message) || err || '').slice(0, 80);
      try { await self.registration.showNotification(title, { body: options.body, icon: options.icon, data: meta }); } catch (err2) { shown = 'failed'; why = String((err2 && err2.message) || err2 || '').slice(0, 80); }
    }
    if (data.kind !== 'test' && data.kind !== 'call') await efUpdateBadge(data.unread == null ? NaN : Number(data.unread), true, data.kind === 'network');
    await efLogPush({ kind: String(data.kind || ''), mid: String(data.mid || '').slice(0, 40), shown: shown !== 'failed', via: shown, why, sentAt: Number(data.ts) || 0, dup });
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const grp = event.notification.data && event.notification.data.group;
  event.waitUntil((async () => {
    /* opening a chat clears all of its waiting alerts, then the icon number is recounted */
    if (grp) { try { (await self.registration.getNotifications()).forEach(n => { if (n.data && n.data.group === grp) n.close(); }); } catch (e) {} }
    await efUpdateBadge();
  })());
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

self.addEventListener('notificationclose', event => { event.waitUntil(efUpdateBadge()); });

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
