// Bump this name whenever the caching rules below change.
const CACHE = 'stock-app-v3';

// The app's own files, saved at install so the page opens without a network.
const SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

// Files from other hosts that do not change: the fonts and Chart.js.
const STATIC_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdnjs.cloudflare.com'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      // One file failing must not stop the install.
      .then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

function save(request, response) {
  const copy = response.clone();
  caches.open(CACHE).then(c => c.put(request, copy)).catch(() => {});
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // The app's own files: network first, so a new deploy shows up on the next
  // visit. The saved copy is used only when there is no network.
  if (url.origin === self.location.origin) {
    e.respondWith(
      fetch(req).then(resp => {
        if (resp.ok) save(req, resp);
        return resp;
      }).catch(() =>
        caches.match(req).then(hit =>
          hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())
        )
      )
    );
    return;
  }

  // Fonts and Chart.js: saved copy first.
  if (STATIC_HOSTS.includes(url.hostname)) {
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(resp => {
        // "opaque" is what a plain <script> or <link> from another host returns.
        if (resp.ok || resp.type === 'opaque') save(req, resp);
        return resp;
      }))
    );
    return;
  }

  // Everything else (prices, exchange rate, news, visitor counter) is left to
  // the browser and is never saved. A saved price would be shown forever.
});
