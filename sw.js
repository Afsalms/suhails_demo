/* Keeps the app's own files so it opens fast and without internet. Raise the number after a change. */
const CACHE = 'phonedesk-5';
const FILES = ["./", "css/app.css", "icon-192.png", "icon-512.png", "icon-mask.png", "index.html", "js/data.js", "js/pages-accounts.js", "js/pages-more.js", "js/pages-returns.js", "js/pages-trade.js", "js/start.js", "js/ui.js", "manifest.webmanifest", "vendor/bootstrap-icons.min.css", "vendor/bootstrap.min.css", "vendor/fonts/barlow-condensed-latin-600-normal.woff2", "vendor/fonts/barlow-condensed-latin-700-normal.woff2", "vendor/fonts/barlow-condensed-latin-ext-600-normal.woff2", "vendor/fonts/barlow-condensed-latin-ext-700-normal.woff2", "vendor/fonts/barlow-latin-400-normal.woff2", "vendor/fonts/barlow-latin-500-normal.woff2", "vendor/fonts/barlow-latin-600-normal.woff2", "vendor/fonts/barlow-latin-ext-400-normal.woff2", "vendor/fonts/barlow-latin-ext-500-normal.woff2", "vendor/fonts/barlow-latin-ext-600-normal.woff2", "vendor/fonts/bootstrap-icons.woff2", "vendor/jquery.min.js", "vendor/jquery.validate.min.js", "vendor/qrcode.js"];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
