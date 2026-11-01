/* Lightweight offline shell for EliteFounders. Network-first keeps deployed code fresh. */
const EF_SW_CACHE = 'elitefounders-shell-v3';
const EF_SW_ASSETS = ['./', './index.html', './css/styles.css', './css/update2.css', './css/update3.css', './js/data.js', './js/render.js', './js/auth.js', './js/main.js', './js/update2.js', './js/update3.js', './manifest.webmanifest'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(EF_SW_CACHE).then(cache => cache.addAll(EF_SW_ASSETS.map(path => new Request(path, {cache:'reload'}))).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('elitefounders-shell-') && key !== EF_SW_CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(request).then(response => {
    if (response && response.ok) { const copy=response.clone(); caches.open(EF_SW_CACHE).then(cache=>cache.put(request,copy)); }
    return response;
  }).catch(async () => {
    const cached=await caches.match(request);
    if(cached)return cached;
    if(request.mode==='navigate')return caches.match('./index.html');
    throw new Error('Offline and no cached response');
  }));
});
