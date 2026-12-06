const CACHE_NAME = 'kasflow-pwa-v30';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './logo.png'
];

// CDN statis yang aman di-cache agar aplikasi cepat terbuka (dan bisa offline)
const CDN_HOSTS = [
  'cdn.tailwindcss.com',
  'cdnjs.cloudflare.com',
  'cdn.jsdelivr.net',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
];
const NETWORK_WAIT_MS = 1200; // tunggu jaringan maksimal segini, lalu pakai cache agar tidak lama

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

function putInCache(request, response) {
  if (!response || (response.status !== 200 && response.type !== 'opaque')) return;
  const copy = response.clone();
  caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
}

// Cache dulu (cepat), perbarui di belakang layar
function staleWhileRevalidate(request) {
  return caches.match(request).then((cached) => {
    const network = fetch(request).then((res) => { putInCache(request, res); return res; }).catch(() => cached);
    return cached || network;
  });
}

// Jaringan dulu (selalu versi terbaru), tapi jangan menunggu lebih dari NETWORK_WAIT_MS
function networkFirstWithTimeout(request) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (res) => { if (!settled && res) { settled = true; resolve(res); } };
    const fallback = () => caches.match(request).then((c) => c || caches.match('./index.html'));

    const network = fetch(request, { cache: 'no-cache' }).then((res) => {
      putInCache(request, res);
      done(res);
      return res;
    });
    network.catch(() => fallback().then((c) => { if (c) done(c); else if (!settled) { settled = true; resolve(Response.error()); } }));

    setTimeout(() => {
      if (!settled) fallback().then((c) => { if (c) done(c); });
    }, NETWORK_WAIT_MS);
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    event.respondWith(networkFirstWithTimeout(req));
    return;
  }
  if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(staleWhileRevalidate(req));
  }
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SET_APP_BADGE' && self.navigator && typeof self.navigator.setAppBadge === 'function') {
    self.navigator.setAppBadge(Number(data.count) || 0).catch(() => {});
  } else if (data.type === 'CLEAR_APP_BADGE' && self.navigator && typeof self.navigator.clearAppBadge === 'function') {
    self.navigator.clearAppBadge().catch(() => {});
  }
});
