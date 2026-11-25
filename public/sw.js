/**
 * Academio Progressive Web App Service Worker (Phase 4)
 *
 * Safe Caching & Multi-Tenant Security Mandates:
 * 1. NEVER cache Supabase auth requests, session tokens, or API credentials.
 * 2. Static Assets (scripts, stylesheets, fonts, icons, manifest):
 *    Cached using Stale-While-Revalidate for instant loading and offline capability.
 * 3. HTML Navigation requests:
 *    Network-First with fallback to cached index.html shell to allow seamless
 *    offline startup in Demo mode or cached shell presentation.
 * 4. API Calls:
 *    Network-Only for data mutations and real-time tenant queries.
 */

const CACHE_NAME = 'academio-pwa-v1.0.0';

const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/manifest.json',
  '/favicon.svg',
  '/icon-192.svg',
  '/icon-512.svg'
];

// URLs or domains that must NEVER be cached by the service worker
const EXCLUDED_PATTERNS = [
  '/auth/v1/',
  '/rest/v1/',
  'supabase.co',
  'apikey',
  'token',
  'refresh_token',
  'grant_type'
];

function isExcluded(url) {
  const urlString = typeof url === 'string' ? url : url.href || '';
  return EXCLUDED_PATTERNS.some((pattern) => urlString.includes(pattern));
}

// Install Event: Pre-cache core shell
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
      .catch((err) => {
        console.warn('[Academio SW] Precaching error:', err);
      })
  );
});

// Activate Event: Clear obsolete cache versions
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames.map((name) => {
            if (name !== CACHE_NAME) {
              return caches.delete(name);
            }
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

// Fetch Event: Safe caching routing strategy
self.addEventListener('fetch', (event) => {
  const request = event.request;

  // 1. Only handle GET requests
  if (request.method !== 'GET') {
    return;
  }

  // 2. Strict Security: Never cache auth or sensitive API queries
  if (isExcluded(request.url)) {
    return;
  }

  // 3. HTML Navigation requests: Network-first, fallback to cached index.html
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, responseClone);
            });
          }
          return networkResponse;
        })
        .catch(async () => {
          const cachedResponse = await caches.match(request);
          if (cachedResponse) return cachedResponse;
          return caches.match('/index.html');
        })
    );
    return;
  }

  // 4. Static assets (JS, CSS, SVGs, Fonts, Images): Stale-While-Revalidate
  const url = new URL(request.url);
  const isStaticAsset =
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/assets/') ||
      url.pathname.endsWith('.js') ||
      url.pathname.endsWith('.css') ||
      url.pathname.endsWith('.svg') ||
      url.pathname.endsWith('.png') ||
      url.pathname.endsWith('.woff2') ||
      url.pathname.endsWith('.webmanifest') ||
      url.pathname.endsWith('.json'));

  if (isStaticAsset) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        const fetchPromise = fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              const responseClone = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => {
                cache.put(request, responseClone);
              });
            }
            return networkResponse;
          })
          .catch(() => cachedResponse);

        return cachedResponse || fetchPromise;
      })
    );
  }
});
