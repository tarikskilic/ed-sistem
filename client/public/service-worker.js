/* ED Sistem - Service Worker
 * Strateji (güvenli):
 *  - /api istekleri ASLA cache'lenmez (network-only, hiç araya girmez)
 *  - Navigation (sayfa) istekleri: network-first, offline'da app shell fallback
 *  - Statik dosyalar (js/css/img/font): stale-while-revalidate
 *  - GET dışı istekler dokunulmaz
 * Güncelleme: sessiz -> yeni sürüm bir sonraki açılışta aktif olur (skipWaiting yok)
 */

const VERSION = 'v1';
const CACHE_NAME = `ed-sistem-${VERSION}`;
const OFFLINE_URL = '/offline.html';
const APP_SHELL_URL = '/';

const PRECACHE_URLS = [
  OFFLINE_URL,
  '/manifest.json',
  '/favicon.ico',
  '/logo192.png',
  '/logo512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(PRECACHE_URLS).catch(() => {})
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('ed-sistem-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isApiRequest(url) {
  return url.pathname.startsWith('/api');
}

function isNavigationRequest(request) {
  return (
    request.mode === 'navigate' ||
    (request.method === 'GET' &&
      request.headers.get('accept')?.includes('text/html'))
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Sadece GET, sadece http(s)
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // API'ye dokunma -> tarayıcı doğrudan ağa gitsin
  if (isApiRequest(url)) return;

  // Sayfa gezinmeleri: network-first, offline'da app shell / offline sayfası
  if (isNavigationRequest(request)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(APP_SHELL_URL, copy));
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (
            (await cache.match(APP_SHELL_URL)) ||
            (await cache.match(OFFLINE_URL))
          );
        })
    );
    return;
  }

  // Statik dosyalar: stale-while-revalidate
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      const network = fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            cache.put(request, response.clone());
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});

// index.js güncelleme akışı için (sessiz; istenirse anında geçiş)
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
