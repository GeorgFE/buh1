'use client'

import { useEffect, useState, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { X, Sparkles } from 'lucide-react'

/**
 * Onboarding-подсказка для первого визита.
 *
 * Показывает маленький блок в правом нижнем углу с подсказкой про Cmd+K
 * (глобальный поиск) и ? (горячие клавиши). Пользователь может закрыть —
 * тогда в localStorage сохраняется флаг и подсказка больше не появляется.
 *
 * Также автоматически скрывается через 25 секунд, если пользователь не
 * взаимодействовал (мягкий nudge, не навязчивый).
 */
const ONBOARDING_KEY = '1c-pro-onboarding-v1'

export function OnboardingHint() {
  const [visible, setVisible] = useState(false)

  const dismiss = useCallback(() => {
    setVisible(false)
    try {
      localStorage.setItem(ONBOARDING_KEY, '1')
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const seen = localStorage.getItem(ONBOARDING_KEY)
      if (seen) return
    } catch {
      return
    }
    // Показываем через 2.5 секунды после загрузки — пусть пользователь сначала
    // увидит основной интерфейс.
    const t = setTimeout(() => setVisible(true), 2500)
    return () => clearTimeout(t)
  }, [])

  // Авто-скрытие через 25 сек
  useEffect(() => {
    if (!visible) return
    const t = setTimeout(() => dismiss(), 25000)
    return () => clearTimeout(t)
  }, [visible, dismiss])

  if (!visible) return null

  return (
    <div
      role="dialog"
      aria-label="Подсказка: горячие клавиши"
      className="fixed bottom-4 right-4 z-40 max-w-xs animate-in fade-in slide-in-from-bottom-4 duration-500"
    >
      <div className="relative rounded-xl border border-violet-200 dark:border-violet-800 bg-white/95 dark:bg-violet-950/95 backdrop-blur-md shadow-xl shadow-violet-500/10 p-4 pr-9">
        <button
          onClick={dismiss}
          aria-label="Закрыть подсказку"
          className="absolute top-2 right-2 text-muted-foreground hover:text-foreground p-1 rounded transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
        <div className="flex items-start gap-3">
          <div className="bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white rounded-lg p-2 flex-shrink-0 shadow-md shadow-violet-500/30">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-foreground">
              Добро пожаловать!
            </div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              Нажмите{' '}
              <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">
                ⌘K
              </kbd>{' '}
              для поиска по всем 780 билетам, или{' '}
              <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">
                ?
              </kbd>{' '}
              для списка горячих клавиш.
            </p>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 mt-2 text-xs text-violet-600 dark:text-violet-400 hover:text-violet-700 dark:hover:text-violet-300 px-2"
              onClick={dismiss}
            >
              Понятно, спасибо
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
