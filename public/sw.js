// Minimal service worker for offline capability.
// Strategy: network-first for navigations (HTML), cache-first for static
// assets (images, fonts). Next.js internal assets (/_next/*) are never
// intercepted — the browser handles them with its own HTTP cache.
//
// All app data is in localStorage, so once the shell is cached the trainer
// works fully offline (no backend dependency for core flows).

const CACHE_NAME = '1c-pro-v2'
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

// Fetch: network-first for navigations, cache-first for static images.
// Next.js internal assets (/_next/*) and API routes are never intercepted.
self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return

  const url = new URL(req.url)

  // Never intercept API or Next.js internals — let the browser handle them
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/_next/')) {
    return
  }

  // Same-origin only
  if (url.origin !== self.location.origin) return

  // Network-first for navigations (HTML pages) — ensures fresh content
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const clone = res.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone))
          return res
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('/'))),
    )
    return
  }

  // Cache-first for other static assets (images, fonts, icons)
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
      })
    }),
  )
})
