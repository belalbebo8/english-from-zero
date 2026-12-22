const CACHE = 'efz-v147';
const ASSETS = [
  "analytics.js",
  "app.js",
  "coursedata.js",
  "data.js",
  "fonts/cairo-arabic-400.woff2",
  "fonts/cairo-arabic-600.woff2",
  "fonts/cairo-arabic-700.woff2",
  "fonts/cairo-latin-400.woff2",
  "fonts/cairo-latin-600.woff2",
  "fonts/cairo-latin-700.woff2",
  "fonts/cairo.css",
  "icons/apple-touch-icon.png",
  "icons/favicon-32.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/logo-badge.png",
  "index.html",
  "introdata.js",
  "manifest.webmanifest",
  "style.css",
  "update.js",
  "rec.js",
  "talk.js",
  "vocabdata.js",
  "zerodata.js"
];

self.addEventListener('install', (e) => {
  /* one bad asset must not block the whole update: settle each one on its own */
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      Promise.allSettled(ASSETS.map((u) => c.add(u)))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
  ).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  /* the app shell AND the audio are network-first: an online reader always gets the
     newest build and the clip that belongs to the sentence on screen. The cache is
     only the offline fallback, so an old cached clip can never replace a new one. */
  const shell = req.mode === 'navigate' || /\.(html|js|css|webmanifest)$/.test(url.pathname);
  const media = /\.(mp3|wav|m4a|ogg)$/.test(url.pathname);
  if (shell || media) {
    e.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html')))
    );
    return;
  }
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => caches.match('index.html'));
    })
  );
});
