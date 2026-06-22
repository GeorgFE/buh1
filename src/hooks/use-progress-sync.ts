'use client'

import { useEffect, useState } from 'react'
import { ALL_PROGRESS_EVENTS } from '@/lib/progress-events'

/**
 * Hook для подписки на изменения прогресса.
 *
 * Возвращает `tick` — число, которое увеличивается на 1 при каждом событии
 * изменения прогресса (saveProgress, saveStats, toggleFavorite, addMistake,
 * removeMistake) или при cross-tab `storage` event.
 *
 * Использование:
 * ```tsx
 * const tick = useProgressSync()
 * const progress = useMemo(() => loadProgress(), [tick])
 * ```
 *
 * Компонент автоматически перечитает localStorage и перерендерит
 * производные данные.
 */
export function useProgressSync(): number {
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const handler = () => setTick((t) => t + 1)
    // Подписываемся на все события прогресса
    for (const evt of ALL_PROGRESS_EVENTS) {
      window.addEventListener(evt, handler)
    }
    return () => {
      for (const evt of ALL_PROGRESS_EVENTS) {
        window.removeEventListener(evt, handler)
      }
    }
  }, [])

  return tick
}
