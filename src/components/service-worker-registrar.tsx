'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { RefreshCw, X } from 'lucide-react'

/**
 * Registers the service worker in production-style environments.
 * In Next.js dev mode (`next dev`), the SW may interfere with HMR, so we
 * skip registration when `process.env.NODE_ENV === 'development'`. But
 * because the dev server is also the production preview in this sandbox,
 * we register it anyway and let the SW skip API/`/_next/*` routes.
 *
 * Shows a PERSISTENT badge (no auto-dismiss) when an update is ready.
 * User must explicitly close it or click "Обновить". This avoids the issue
 * where auto-dismiss toasts might be missed by the user.
 */
export function ServiceWorkerRegistrar() {
  const [updateReady, setUpdateReady] = useState(false)
  const [dismissed, setDismissed] = useState(false)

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
                setDismissed(false) // reset dismissal if a NEW update arrives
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

  if (!updateReady || dismissed) return null

  return (
    <div className="fixed bottom-4 right-4 z-50 max-w-sm animate-in fade-in slide-in-from-bottom-4 duration-300">
      <div className="rounded-lg border border-violet-300 dark:border-violet-700 bg-violet-50 dark:bg-violet-950/95 backdrop-blur-md shadow-xl shadow-violet-500/20 p-3 pl-4 flex items-start gap-3">
        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white flex items-center justify-center flex-shrink-0 shadow-md">
          <RefreshCw className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-violet-900 dark:text-violet-100">
            Доступна новая версия
          </div>
          <div className="text-xs text-violet-700 dark:text-violet-300 mt-0.5 leading-relaxed">
            Обновите страницу, чтобы получить последние улучшения и исправления.
          </div>
          <div className="flex items-center gap-2 mt-2">
            <Button
              size="sm"
              onClick={() => window.location.reload()}
              className="h-7 text-xs bg-violet-600 hover:bg-violet-700 text-white px-3"
            >
              <RefreshCw className="w-3 h-3 mr-1" />
              Обновить
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setDismissed(true)}
              className="h-7 text-xs text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/50 px-2"
            >
              Позже
            </Button>
          </div>
        </div>
        <button
          onClick={() => setDismissed(true)}
          aria-label="Закрыть"
          className="text-violet-400 hover:text-violet-700 dark:hover:text-violet-200 p-0.5 transition-colors flex-shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  )
}
