const CACHE_NAME = "metricvault-ai-v422-tourSpotlightReadable";
const urlsToCache = [
  '/',
  '/index.html',
  '/login.html',
  '/privacy.html',
  '/terms.html',
  '/admin.html',
  '/manifest.json',
  '/icon-192.svg',
  '/icon-512.svg',
  '/mobile.css',
  '/pwa-install.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(urlsToCache).catch(() => { return Promise.resolve(); });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) { return caches.delete(cacheName); }
        })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  const isNavigationRequest = request.mode === 'navigate';
  const isHTMLRequest = url.pathname.endsWith('.html') || url.pathname === '/' || url.pathname === '';
  const isAPIRequest = url.pathname.includes('/api/');
  const isScript = url.pathname.endsWith('.js');
  const needsNetworkFirst = isNavigationRequest || isHTMLRequest || isAPIRequest || isScript || request.method !== 'GET';
  if (needsNetworkFirst) {
    event.respondWith(
      fetch(request).then((response) => {
        if (response.ok && request.method === 'GET') {
          const responseToCache = response.clone();
          caches.open(CACHE_NAME).then((cache) => { cache.put(request, responseToCache); });
        }
        return response;
      }).catch(() => {
        return caches.match(request).then((cachedResponse) => {
          return cachedResponse || new Response('Offline', { status: 503, statusText: 'Service Unavailable', headers: new Headers({ 'Content-Type': 'text/plain' }) });
        });
      })
    );
  } else {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) {
          const fetchPromise = fetch(request).then((response) => {
            if (response.ok) { caches.open(CACHE_NAME).then((cache) => { cache.put(request, response.clone()); }); }
            return response;
          }).catch(() => {});
          return cachedResponse;
        }
        return fetch(request).then((response) => {
          if (response.ok && request.method === 'GET') {
            const responseToCache = response.clone();
            caches.open(CACHE_NAME).then((cache) => { cache.put(request, responseToCache); });
          }
          return response;
        });
      }).catch(() => {
        return caches.match(request).then((cachedResponse) => {
          return cachedResponse || new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
        });
      })
    );
  }
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
