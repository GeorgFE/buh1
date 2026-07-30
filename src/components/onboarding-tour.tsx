'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  X,
  ChevronRight,
  ChevronLeft,
  Check,
  GraduationCap,
  Search,
  Layers,
  BookOpen,
  Keyboard,
  Cloud,
  Trophy,
  SkipForward,
} from 'lucide-react'
import {
  TOUR_STEPS,
  markTourCompleted,
  markTourSkipped,
  type TourStep,
} from '@/lib/onboarding-tour'

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  GraduationCap,
  Search,
  Layers,
  BookOpen,
  Keyboard,
  Cloud,
  Trophy,
}

type Rect = {
  top: number
  left: number
  width: number
  height: number
}

type TooltipPosition = {
  top: number
  left: number
  arrowDir: 'up' | 'down' | null
}

/**
 * Вычисляет позицию тултипа относительно подсвеченного элемента.
 * Если элемент уходит за пределы viewport — тултип смещается.
 */
function computeTooltipPosition(
  target: Rect | null,
  placement: TourStep['placement'],
  tooltipSize: { width: number; height: number },
  viewport: { width: number; height: number }
): TooltipPosition {
  if (!target || placement === 'center') {
    return {
      top: Math.max(20, (viewport.height - tooltipSize.height) / 2),
      left: Math.max(20, (viewport.width - tooltipSize.width) / 2),
      arrowDir: null,
    }
  }
  const gap = 14
  const margin = 16

  // Сначала пробуем размещение снизу
  let top = target.top + target.height + gap
  let arrowDir: 'up' | 'down' = 'up'
  if (placement === 'top' || top + tooltipSize.height > viewport.height - margin) {
    // Размещаем сверху
    top = target.top - tooltipSize.height - gap
    arrowDir = 'down'
    if (top < margin) {
      // Не помещается сверху тоже — fallback к центру
      return {
        top: Math.max(margin, (viewport.height - tooltipSize.height) / 2),
        left: Math.max(margin, (viewport.width - tooltipSize.width) / 2),
        arrowDir: null,
      }
    }
  }

  // Горизонтальное выравнивание — по центру элемента
  let left = target.left + target.width / 2 - tooltipSize.width / 2
  // Не выходим за viewport
  if (left < margin) left = margin
  if (left + tooltipSize.width > viewport.width - margin) {
    left = viewport.width - margin - tooltipSize.width
  }

  return { top, left, arrowDir }
}

type OnboardingTourProps = {
  open: boolean
  onClose: () => void
}

export function OnboardingTour({ open, onClose }: OnboardingTourProps) {
  const [stepIdx, setStepIdx] = useState(0)
  const [targetRect, setTargetRect] = useState<Rect | null>(null)
  const tooltipRef = useRef<HTMLDivElement>(null)
  const [tooltipSize, setTooltipSize] = useState({ width: 380, height: 240 })

  const step = TOUR_STEPS[stepIdx]
  const total = TOUR_STEPS.length
  const isLast = stepIdx === total - 1

  // Сбрасываем шаг при открытии тура
  useEffect(() => {
    if (open) setStepIdx(0)
  }, [open])

  // Подсветка целевого элемента + scroll into view
  useEffect(() => {
    if (!open) return
    if (!step.selector) {
      setTargetRect(null)
      return
    }
    const el = document.querySelector(step.selector) as HTMLElement | null
    if (!el) {
      setTargetRect(null)
      return
    }
    // Скроллим к элементу, если он не в viewport
    const rect = el.getBoundingClientRect()
    if (rect.top < 60 || rect.bottom > window.innerHeight - 60) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      // Ждём окончания скролла (~300ms) и обновляем rect
      const t = setTimeout(() => {
        const r = el.getBoundingClientRect()
        setTargetRect({ top: r.top, left: r.left, width: r.width, height: r.height })
      }, 350)
      return () => clearTimeout(t)
    }
    setTargetRect({ top: rect.top, left: rect.left, width: rect.width, height: rect.height })
  }, [open, stepIdx, step.selector])

  // Слушаем resize / scroll — обновляем позицию подсветки
  useEffect(() => {
    if (!open || !step.selector) return
    const update = () => {
      const el = document.querySelector(step.selector) as HTMLElement | null
      if (!el) {
        setTargetRect(null)
        return
      }
      const r = el.getBoundingClientRect()
      setTargetRect({ top: r.top, left: r.left, width: r.width, height: r.height })
    }
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [open, step.selector])

  // Измеряем размер тултипа после рендера
  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => {
      if (tooltipRef.current) {
        const r = tooltipRef.current.getBoundingClientRect()
        setTooltipSize({ width: r.width, height: r.height })
      }
    }, 30)
    return () => clearTimeout(t)
  }, [open, stepIdx, targetRect])

  const handleNext = useCallback(() => {
    if (isLast) {
      markTourCompleted()
      onClose()
      return
    }
    setStepIdx((i) => Math.min(total - 1, i + 1))
  }, [isLast, total, onClose])

  const handlePrev = useCallback(() => {
    setStepIdx((i) => Math.max(0, i - 1))
  }, [])

  const handleSkip = useCallback(() => {
    markTourSkipped()
    onClose()
  }, [onClose])

  // Клавиатурное управление: Esc, ←, →, Enter
  useEffect(() => {
    if (!open) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        handleSkip()
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault()
        handleNext()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        handlePrev()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open, stepIdx, handleNext, handlePrev, handleSkip])

  if (!open) return null

  const viewport = {
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }
  const pos = computeTooltipPosition(targetRect, step.placement, tooltipSize, viewport)
  const Icon = ICON_MAP[step.icon] || GraduationCap
  const progress = ((stepIdx + 1) / total) * 100

  return (
    <div className="fixed inset-0 z-50 pointer-events-none" aria-modal role="dialog" aria-label="Тур по интерфейсу">
      {/* Затемнение с вырезом вокруг подсвеченного элемента */}
      {targetRect ? (
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none"
          style={{ background: 'transparent' }}
        >
          <defs>
            <mask id="tour-mask">
              <rect width="100%" height="100%" fill="white" />
              <rect
                x={targetRect.left - 6}
                y={targetRect.top - 6}
                width={targetRect.width + 12}
                height={targetRect.height + 12}
                rx="8"
                fill="black"
              />
            </mask>
          </defs>
          <rect
            width="100%"
            height="100%"
            fill="oklch(0.15 0.04 280 / 0.72)"
            mask="url(#tour-mask)"
          />
          {/* Spotlight ring */}
          <rect
            x={targetRect.left - 6}
            y={targetRect.top - 6}
            width={targetRect.width + 12}
            height={targetRect.height + 12}
            rx="8"
            fill="none"
            stroke="oklch(0.7 0.25 295 / 0.9)"
            strokeWidth="2"
            className="tour-spotlight"
          />
        </svg>
      ) : (
        <div className="absolute inset-0 bg-violet-950/60 backdrop-blur-sm" />
      )}

      {/* Тултип-карточка */}
      <div
        ref={tooltipRef}
        className="fixed tour-pop-in"
        style={{
          top: pos.top,
          left: pos.left,
          maxWidth: 'min(420px, calc(100vw - 32px))',
          width: 380,
        }}
      >
        <Card className="border-2 border-violet-200 dark:border-violet-800 shadow-2xl overflow-hidden pointer-events-auto">
          {/* Header с прогрессом */}
          <div className="bg-gradient-to-r from-violet-600 via-purple-600 to-fuchsia-600 p-4 text-white">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <div className="bg-white/20 backdrop-blur-sm rounded-lg p-1.5">
                  <Icon className={`w-5 h-5 ${step.accent || 'text-white'}`} />
                </div>
                <span className="text-xs font-semibold uppercase tracking-wide text-white/90">
                  Шаг {stepIdx + 1} из {total}
                </span>
              </div>
              <button
                onClick={handleSkip}
                className="text-white/80 hover:text-white hover:bg-white/15 rounded-md p-1 transition-colors"
                aria-label="Пропустить тур"
                title="Пропустить тур"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <h3 className="text-lg font-bold leading-snug">{step.title}</h3>
            {/* Прогресс-бар */}
            <div className="mt-2 h-1.5 w-full rounded-full bg-white/20 overflow-hidden">
              <div
                className="h-full bg-white rounded-full transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          {/* Body */}
          <div className="p-4">
            <p className="text-sm text-foreground/90 leading-relaxed">{step.body}</p>

            {/* Навигация */}
            <div className="mt-5 flex items-center justify-between gap-2">
              <div className="flex gap-1">
                {TOUR_STEPS.map((_, i) => (
                  <span
                    key={i}
                    className={`h-1.5 rounded-full transition-all ${
                      i === stepIdx
                        ? 'w-5 bg-violet-500'
                        : i < stepIdx
                          ? 'w-1.5 bg-violet-300'
                          : 'w-1.5 bg-muted-foreground/30'
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2">
                {stepIdx > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handlePrev}
                    className="gap-1"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Назад
                  </Button>
                )}
                {stepIdx === 0 ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleSkip}
                    className="text-muted-foreground gap-1"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    Пропустить
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  onClick={handleNext}
                  className="gap-1 bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-700 hover:to-fuchsia-700 text-white"
                >
                  {isLast ? (
                    <>
                      <Check className="w-4 h-4" />
                      Завершить
                    </>
                  ) : (
                    <>
                      Далее
                      <ChevronRight className="w-4 h-4" />
                    </>
                  )}
                </Button>
              </div>
            </div>

            {/* Подсказка по клавишам */}
            <div className="mt-3 pt-3 border-t border-border/60 text-[11px] text-muted-foreground flex items-center justify-center gap-3 flex-wrap">
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono">←</kbd>
                <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono">→</kbd>
                навигация
              </span>
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono">Enter</kbd>
                далее
              </span>
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono">Esc</kbd>
                пропустить
              </span>
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}
