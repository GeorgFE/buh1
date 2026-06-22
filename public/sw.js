// Minimal service worker for offline capability.
// Strategy: cache-first for the app shell (HTML, JS, CSS, fonts),
// network-first for API requests.
//
// All app data is in localStorage, so once the shell is cached the trainer
// works fully offline (no backend dependency for core flows).

const CACHE_NAME = '1c-pro-v1'
const PRECACHE_URLS = ['/', '/manifest.webmanifest', '/icon-192.svg', '/icon-512.svg', '/icon-maskable.svg']

// Install: precache the app shell
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).catch(() => {
      // Fail silently — individual requests can fail; SW will still install.
    }),
  )
  self.skipWaiting()
})

// Activate: clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)),
      ),
    ),
  )
  self.clients.claim()
})

// Fetch: cache-first for same-origin GETs, network fallback.
// API requests (/api/*) always go to network (don't cache).
self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return

  const url = new URL(req.url)
  // Never cache API or Next.js internals
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/_next/webpack')) {
    return
  }

  // Same-origin only
  if (url.origin !== self.location.origin) return

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) {
        // Refresh cache in background
        fetch(req).then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone))
          }
        }).catch(() => {})
        return cached
      }
      return fetch(req).then((res) => {
        if (!res || res.status !== 200 || res.type !== 'basic') return res
        const clone = res.clone()
        caches.open(CACHE_NAME).then((cache) => cache.put(req, clone))
        return res
      }).catch(() => {
        // Offline fallback: serve cached root for navigations
        if (req.mode === 'navigate') {
          return caches.match('/')
        }
      })
    }),
  )
})
