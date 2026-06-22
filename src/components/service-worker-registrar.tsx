'use client'

import { useEffect, useState } from 'react'

/**
 * Registers the service worker in production-style environments.
 * In Next.js dev mode (`next dev`), the SW may interfere with HMR, so we
 * skip registration when `process.env.NODE_ENV === 'development'`. But
 * because the dev server is also the production preview in this sandbox,
 * we register it anyway and let the SW skip API/`/_next/*` routes.
 *
 * Shows a small toast when an update is ready (the user can refresh).
 */
export function ServiceWorkerRegistrar() {
  const [updateReady, setUpdateReady] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (!('serviceWorker' in navigator)) return

    // Only register when the page is stable, to avoid competing with
    // first-paint network traffic.
    const register = () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then((reg) => {
          // Listen for new service worker waiting
          reg.addEventListener('updatefound', () => {
            const newWorker = reg.installing
            if (!newWorker) return
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                // New version ready
                setUpdateReady(true)
              }
            })
          })
        })
        .catch(() => {
          // SW registration failed — silently ignore (offline-first still
          // works in localStorage regardless).
        })
    }

    if (document.readyState === 'complete') {
      register()
    } else {
      window.addEventListener('load', register, { once: true })
      return () => window.removeEventListener('load', register)
    }
  }, [])

  // Auto-dismiss the update banner after 8s; user can ignore it.
  useEffect(() => {
    if (!updateReady) return
    const t = setTimeout(() => setUpdateReady(false), 8000)
    return () => clearTimeout(t)
  }, [updateReady])

  if (!updateReady) return null

  return (
    <div className="fixed bottom-4 right-4 z-50 max-w-sm animate-in fade-in slide-in-from-bottom-4 duration-300">
      <div className="rounded-lg border border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-950/80 backdrop-blur-md shadow-lg p-3 flex items-start gap-3">
        <div className="w-8 h-8 rounded-full bg-violet-500 text-white flex items-center justify-center flex-shrink-0 text-sm font-bold">
          ↻
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium text-violet-900 dark:text-violet-100">
            Доступна новая версия
          </div>
          <div className="text-xs text-violet-700 dark:text-violet-300 mt-0.5">
            Обновите страницу, чтобы получить последние улучшения.
          </div>
        </div>
        <button
          onClick={() => window.location.reload()}
          className="text-xs font-medium px-2.5 py-1 rounded-md bg-violet-600 hover:bg-violet-700 text-white flex-shrink-0"
        >
          Обновить
        </button>
      </div>
    </div>
  )
}
