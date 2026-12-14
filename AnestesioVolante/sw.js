/* AnestesioVolante - Service Worker 100% Offline-First */

const CACHE_VERSION = 'anestesiovolante-v1.1.4';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/theme.css',
  './css/components.css',
  './js/data/drugs-db.js',
  './js/core/storage.js',
  './js/core/calculators.js',
  './js/modules/monitor-chart.js',
  './js/modules/zip-builder.js',
  './js/modules/export-docx.js',
  './js/modules/export-pdf.js',
  './js/modules/ui-views.js',
  './js/app.js',
  './icons/icon.svg',
  './icons/icon-maskable.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(async (cache) => {
      // Tenta pré-cachear todos os recursos; falhas individuais não abortam o restante
      await Promise.allSettled(
        CORE_ASSETS.map((assetUrl) =>
          cache.add(new Request(assetUrl, { cache: 'reload' }))
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION)
          .map((oldKey) => caches.delete(oldKey))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Ignora métodos diferentes de GET e requisições externas/extensões
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }

      return fetch(request)
        .then((networkResponse) => {
          if (
            networkResponse &&
            networkResponse.status === 200 &&
            networkResponse.type === 'basic'
          ) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_VERSION).then((cache) => {
              cache.put(request, responseClone);
            });
          }
          return networkResponse;
        })
        .catch(() => {
          // Fallback offline para navegação SPA / PWA
          if (request.mode === 'navigate' || request.destination === 'document') {
            return caches.match('./index.html');
          }
          return new Response('', {
            status: 503,
            statusText: 'Offline - recurso indisponível no cache local'
          });
        });
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
