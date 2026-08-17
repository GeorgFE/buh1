'use client'

import { useState, useMemo, useEffect, useRef } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Target, AlertTriangle, TrendingDown, BookOpen, ChevronRight, ChevronLeft,
  CheckCircle2, XCircle, Sparkles, Brain, RotateCcw, Trophy, Lightbulb, Zap,
  ArrowLeft, ArrowRight, Settings,
} from 'lucide-react'
import { ALL_TICKETS as TICKETS, SECTIONS } from '@/lib/tickets-data'
import { getShuffledOptions, type QuestionOption } from '@/lib/distractors'
import { TicketImage } from '@/components/ticket-image'
import {
  createCard, scheduleCard, isDue, xpForRating, levelFromXp,
  loadProgress, saveProgress, updateStreak, recordStudySession,
  type Rating, type Progress,
} from '@/lib/anki-sm2'
import { loadMistakes, addMistake, removeMistake } from '@/lib/mistakes'
import { computeWeakSpots, type WeakSpot } from '@/lib/weak-spots'
import { useProgressSync } from '@/hooks/use-progress-sync'

export function WeakSpotsView() {
  const [mounted, setMounted] = useState(false)
  const [progress, setProgress] = useState<Progress | null>(null)
  // Режим: 'dashboard' — обзор, 'trainer' — поштучная тренировка
  const [mode, setMode] = useState<'dashboard' | 'trainer'>('dashboard')
  const tick = useProgressSync()

  useEffect(() => {
    setMounted(true)
  }, [])

  // Перечитываем прогресс при каждом событии изменения прогресса.
  // Позволяет видеть новые слабые места сразу после ответа в Тест/Квиз.
  useEffect(() => {
    if (!mounted || mode === 'trainer') return
    setProgress(loadProgress())
  }, [mounted, tick, mode])

  const summary = useMemo(() => computeWeakSpots(progress), [progress])

  if (!mounted) {
    return (
      <div className="space-y-6" aria-busy="true">
        <Card className="border-2">
          <CardHeader>
            <Skeleton className="h-6 w-40 mb-2" />
            <Skeleton className="h-4 w-72" />
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-20 rounded-lg" />
              ))}
            </div>
            <Skeleton className="h-32 w-full rounded-lg" />
          </CardContent>
        </Card>
      </div>
    )
  }

  if (mode === 'trainer' && summary.total > 0) {
    return (
      <WeakSpotsTrainer
        weakSpots={summary.weakSpots}
        onExit={() => {
          setMode('dashboard')
          setProgress(loadProgress())
        }}
      />
    )
  }

  return (
    <div className="space-y-6">
      {/* Hero — заголовок и кнопка старт */}
      <Card className="border-2 bg-gradient-to-br from-rose-50 to-orange-50 dark:from-rose-950/30 dark:to-orange-950/30 border-rose-200 dark:border-rose-800">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-xl">
            <Target className="w-5 h-5 text-rose-500" />
            Слабые места
          </CardTitle>
          <CardDescription>
            Билеты, в которых вы ошибались. Тренируйте их, чтобы поднять точность.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {summary.total === 0 ? (
            <div className="text-center py-8">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/40 mb-3">
                <CheckCircle2 className="w-8 h-8 text-emerald-500" />
              </div>
              <div className="text-lg font-medium">Слабых мест пока нет</div>
              <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">
                Отвечайте на вопросы во вкладке «Тест» — билеты с ошибками появятся здесь
                для целевой отработки.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="p-3 rounded-lg bg-background/60 text-center">
                  <div className="text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
                    {summary.total}
                  </div>
                  <div className="text-xs text-muted-foreground">слабых билетов</div>
                </div>
                <div className="p-3 rounded-lg bg-background/60 text-center">
                  <div className="text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                    {Math.round(summary.avgAccuracy * 100)}%
                  </div>
                  <div className="text-xs text-muted-foreground">средняя точность</div>
                </div>
                <div className="p-3 rounded-lg bg-background/60 text-center">
                  <div className="text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                    {summary.hardestSectionId
                      ? SECTIONS.find(s => s.id === summary.hardestSectionId)?.short ?? '—'
                      : '—'}
                  </div>
                  <div className="text-xs text-muted-foreground">сложный раздел</div>
                </div>
                <div className="p-3 rounded-lg bg-background/60 text-center">
                  <div className="text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
                    {Math.round(summary.weakSpots.reduce((acc, s) => acc + s.wrongCount, 0))}
                  </div>
                  <div className="text-xs text-muted-foreground">всего ошибок</div>
                </div>
              </div>
              <Button
                size="lg"
                className="w-full"
                onClick={() => setMode('trainer')}
              >
                <Zap className="w-4 h-4 mr-2" />
                Тренировать слабые места ({summary.total})
              </Button>
            </>
          )}
        </CardContent>
      </Card>

      {summary.total > 0 && (
        <>
          {/* Разбивка по разделам */}
          {summary.bySection.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <TrendingDown className="w-5 h-5 text-orange-500" />
                  Разделы, требующие внимания
                </CardTitle>
                <CardDescription>
                  Распределение слабых билетов по 14 разделам курса
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {summary.bySection.slice(0, 7).map(s => (
                  <div key={s.sectionId} className="flex items-center gap-3">
                    <div className="w-28 text-sm font-medium truncate flex-shrink-0">
                      <span className="text-muted-foreground tabular-nums">{s.sectionId}.</span>{' '}
                      {s.sectionShort}
                    </div>
                    <Progress
                      value={s.avgAccuracy * 100}
                      className="h-2 flex-1"
                      // Инвертированный цвет — ниже точность → краснее
                    />
                    <div className="w-20 text-right text-xs tabular-nums text-muted-foreground flex-shrink-0">
                      {s.count} билетов
                    </div>
                    <div className="w-16 text-right text-xs tabular-nums font-medium flex-shrink-0">
                      {Math.round(s.avgAccuracy * 100)}%
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Топ-10 самых сложных билетов */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-lg">
                <AlertTriangle className="w-5 h-5 text-amber-500" />
                Самые сложные билеты
              </CardTitle>
              <CardDescription>
                Топ-{Math.min(10, summary.total)} — отсортированы по точности (возр.)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ScrollArea className="max-h-[600px] pr-3">
                <div className="space-y-3">
                  {summary.weakSpots.slice(0, 10).map((spot, idx) => (
                    <div key={spot.ticket.id} className="stagger-item" style={{ animationDelay: `${idx * 60}ms` }}>
                      <WeakSpotCard spot={spot} rank={idx + 1} />
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}

/** Карточка одного слабого билета в списке. */
function WeakSpotCard({ spot, rank }: { spot: WeakSpot; rank: number }) {
  const [expanded, setExpanded] = useState(false)
  const section = SECTIONS.find(s => s.id === spot.ticket.section)
  const accPercent = Math.round(spot.accuracy * 100)
  const accColor =
    accPercent < 30 ? 'text-rose-600 dark:text-rose-400'
    : accPercent < 60 ? 'text-amber-600 dark:text-amber-400'
    : 'text-emerald-600 dark:text-emerald-400'

  return (
    <div
      className="border rounded-lg p-3 hover:border-primary/40 transition-colors cursor-pointer"
      onClick={() => setExpanded(e => !e)}
    >
      <div className="flex items-start gap-3">
        <div className="flex-shrink-0 w-7 h-7 rounded-full bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center text-xs font-bold tabular-nums">
          {rank}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <Badge className={section?.color}>Раздел {spot.ticket.section}</Badge>
            <Badge variant="outline">Вопрос {spot.ticket.number}</Badge>
            <span className={`text-xs font-medium tabular-nums ${accColor}`}>
              {spot.card.correctReviews}/{spot.card.totalReviews} верно ({accPercent}%)
            </span>
            {spot.daysSinceLast !== null && (
              <span className="text-xs text-muted-foreground">
                · {spot.daysSinceLast === 0 ? 'сегодня' : `${spot.daysSinceLast} дн. назад`}
              </span>
            )}
          </div>
          <div className={`text-sm leading-relaxed ${expanded ? '' : 'line-clamp-2'}`}>
            {spot.ticket.question}
          </div>
          {expanded && (
            <div className="mt-2 space-y-2 animate-in fade-in slide-in-from-top-1 duration-200">
              <Separator />
              <div>
                <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium mb-1 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  Правильный ответ:
                </div>
                <div className="text-sm pl-4">{spot.ticket.answer}</div>
              </div>
              {spot.ticket.logic && (
                <div>
                  <div className="text-xs text-amber-700 dark:text-amber-400 font-medium mb-1 flex items-center gap-1">
                    <Brain className="w-3 h-3" />
                    Логика:
                  </div>
                  <div className="text-xs text-muted-foreground pl-4">{spot.ticket.logic}</div>
                </div>
              )}
              {spot.ticket.mnemonic && (
                <div className="p-2 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded">
                  <div className="text-xs text-amber-700 dark:text-amber-300 font-medium mb-1 flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    Мнемоника:
                  </div>
                  <div className="text-xs text-amber-900 dark:text-amber-100">{spot.ticket.mnemonic}</div>
                </div>
              )}
              {spot.ticket.images && spot.ticket.images.length > 0 && (
                <TicketImage images={spot.ticket.images} caption="Скриншот из 1С:Бухгалтерия 8 ред. 3.0" compact />
              )}
            </div>
          )}
        </div>
        <ChevronRight className={`w-4 h-4 text-muted-foreground flex-shrink-0 transition-transform ${expanded ? 'rotate-90' : ''}`} />
      </div>
    </div>
  )
}

/** Inline-тренажёр для поштучной отработки слабых билетов. */
function WeakSpotsTrainer({
  weakSpots,
  onExit,
}: {
  weakSpots: WeakSpot[]
  onExit: () => void
}) {
  const [progress, setProgress] = useState<Progress | null>(() => loadProgress())
  const [currentIndex, setCurrentIndex] = useState(0)
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null)
  const [showResult, setShowResult] = useState(false)
  const [currentOptions, setCurrentOptions] = useState<QuestionOption[]>([])
  const [lastWasCorrect, setLastWasCorrect] = useState<boolean | null>(null)
  const [sessionStats, setSessionStats] = useState({ studied: 0, correct: 0, wrong: 0 })
  const [mistakesCount, setMistakesCount] = useState(() => loadMistakes().length)
  const exitRef = useRef(onExit)
  exitRef.current = onExit

  const currentSpot = weakSpots[currentIndex]
  const currentTicket = currentSpot?.ticket

  // Таймер авто-перехода (запускается при верном ответе, 1 сек)
  const autoNextTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const goNext = () => {
    if (currentIndex < weakSpots.length - 1) {
      setCurrentIndex(currentIndex + 1)
    } else {
      // Достигли конца списка — выходим в dashboard
      exitRef.current()
    }
  }
  const goPrev = () => {
    if (currentIndex > 0) setCurrentIndex(currentIndex - 1)
  }

  // Очистка таймера при ручном переходе (Enter / клик «Далее»)
  const goNextAndClearTimer = () => {
    if (autoNextTimerRef.current) {
      clearTimeout(autoNextTimerRef.current)
      autoNextTimerRef.current = null
    }
    goNext()
  }

  // Refs для keyboard handler (до handleAnswer, т.к. он использует goNextRef)
  const showResultRef = useRef(showResult)
  showResultRef.current = showResult
  const currentOptionsRef = useRef<QuestionOption[]>(currentOptions)
  currentOptionsRef.current = currentOptions
  const goNextRef = useRef(goNextAndClearTimer)
  goNextRef.current = goNextAndClearTimer
  const goPrevRef = useRef(goPrev)
  goPrevRef.current = goPrev

  // ОДНОШАГОВЫЙ поток: выбор буквой = сразу проверка ответа.
  //   - Верный  → зелёная подсветка + авто-переход через 1 сек
  //   - Неверный → красная подсветка + ждёт Enter
  const handleAnswer = (optionIndex: number) => {
    if (showResult || !currentOptions[optionIndex] || !currentTicket || !progress) return
    setSelectedAnswer(optionIndex)
    setShowResult(true)
    const isCorrect = currentOptions[optionIndex].isCorrect
    setLastWasCorrect(isCorrect)
    const rating: Rating = isCorrect ? 4 : 0
    const existingCard = progress.cards[currentTicket.id] || createCard(currentTicket.id)
    const updatedCard = scheduleCard(existingCard, rating)
    const xp = xpForRating(rating)
    const newProgress: Progress = {
      ...progress,
      cards: { ...progress.cards, [currentTicket.id]: updatedCard },
      xp: progress.xp + xp,
    }
    setProgress(updateStreak(newProgress))
    saveProgress(updateStreak(newProgress))
    recordStudySession(1)
    setSessionStats({
      studied: sessionStats.studied + 1,
      correct: sessionStats.correct + (isCorrect ? 1 : 0),
      wrong: sessionStats.wrong + (isCorrect ? 0 : 1),
    })
    if (isCorrect) {
      const u = removeMistake(currentTicket.id)
      setMistakesCount(u.length)
      // ✅ Верный ответ → авто-переход через 1 секунду
      if (autoNextTimerRef.current) clearTimeout(autoNextTimerRef.current)
      autoNextTimerRef.current = setTimeout(() => {
        autoNextTimerRef.current = null
        goNextRef.current()
      }, 1000)
    } else {
      const u = addMistake(currentTicket.id)
      setMistakesCount(u.length)
      // ❌ Неверный ответ → ждём Enter, таймер не запускаем
    }
  }

  const handleAnswerRef = useRef(handleAnswer)
  handleAnswerRef.current = handleAnswer

  // Загружаем варианты при смене индекса + очищаем таймер авто-перехода
  useEffect(() => {
    if (!currentTicket) return
    if (autoNextTimerRef.current) {
      clearTimeout(autoNextTimerRef.current)
      autoNextTimerRef.current = null
    }
    setCurrentOptions(getShuffledOptions(currentTicket))
    setSelectedAnswer(null)
    setShowResult(false)
    setLastWasCorrect(null)
  }, [currentIndex, currentTicket])

  // Очистка таймера при размонтировании компонента
  useEffect(() => {
    return () => {
      if (autoNextTimerRef.current) {
        clearTimeout(autoNextTimerRef.current)
        autoNextTimerRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Игнорируем ввод в полях ввода/textarea/select
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return
      }
      const key = e.key.toLowerCase()
      // z x c v b — выбор варианта + сразу проверка (одношаговый поток)
      const answerKeys = ['z', 'x', 'c', 'v', 'b']
      const optIdx = answerKeys.indexOf(key)
      if (optIdx >= 0) {
        if (!showResultRef.current && currentOptionsRef.current[optIdx]) {
          e.preventDefault()
          handleAnswerRef.current(optIdx)
        }
        return
      }
      // Enter / Space — переход к следующему (когда показан результат)
      if (key === 'enter' || key === ' ') {
        e.preventDefault()
        if (showResultRef.current) {
          goNextRef.current()
        }
        return
      }
      if (key === 'arrowleft') {
        e.preventDefault()
        goPrevRef.current()
        return
      }
      if (key === 'arrowright' && showResultRef.current) {
        e.preventDefault()
        goNextRef.current()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  if (!progress || !currentTicket) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="text-muted-foreground">Слабых билетов не осталось.</p>
          <Button className="mt-4" onClick={onExit}>Вернуться к обзору</Button>
        </CardContent>
      </Card>
    )
  }

  const level = levelFromXp(progress.xp)
  const accuracy = sessionStats.studied > 0
    ? Math.round((sessionStats.correct / sessionStats.studied) * 100)
    : 0

  return (
    <div className="space-y-4">
      {/* Шапка тренажёра — статистика сессии */}
      <Card className="bg-rose-50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900">
        <CardContent className="pt-4 pb-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <Button variant="ghost" size="sm" onClick={onExit}>
                <ChevronLeft className="w-4 h-4 mr-1" /> Выйти
              </Button>
              <span className="text-sm font-medium flex items-center gap-1">
                <Target className="w-4 h-4 text-rose-500" />
                Слабые места
              </span>
            </div>
            <div className="flex gap-3 text-xs">
              <span className="text-muted-foreground">
                Изучено: <strong className="text-foreground">{sessionStats.studied}</strong>
              </span>
              <span className="text-emerald-600">
                Верно: <strong>{sessionStats.correct}</strong>
              </span>
              <span className="text-red-600">
                Ошибок: <strong>{sessionStats.wrong}</strong>
              </span>
              <span className="text-muted-foreground">
                Точность: <strong className="text-foreground">{accuracy}%</strong>
              </span>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <span className="text-xs text-muted-foreground tabular-nums">
              {currentIndex + 1} / {weakSpots.length}
            </span>
            <Progress
              value={((currentIndex + 1) / weakSpots.length) * 100}
              className="h-1.5 flex-1"
            />
          </div>
        </CardContent>
      </Card>

      {/* Карточка с вопросом (1С yellow mobile style) */}
      <Card className="border-2 border-yellow-300 dark:border-yellow-500/40 overflow-hidden">
        {/* ── Жёлтая шапка билета (как в мобильном приложении 1С:Профессионал) ── */}
        <div className="bg-yellow-400 dark:bg-yellow-500/90 text-black px-4 py-3 flex items-center justify-between gap-3 border-b-2 border-yellow-500 dark:border-yellow-400/50">
          <div className="flex items-center gap-2 min-w-0">
            <Settings className="w-4 h-4 text-yellow-800 flex-shrink-0" />
            <span className="text-xs sm:text-sm font-semibold truncate">
              Билет {currentTicket.section}-{currentTicket.number} · Раздел {currentTicket.section}: {SECTIONS.find(s => s.id === currentTicket.section)?.short ?? ''}
            </span>
          </div>
          {(() => {
            const card = progress.cards[currentTicket.id]
            if (!card) return null
            const acc = card.totalReviews > 0
              ? Math.round((card.correctReviews / card.totalReviews) * 100)
              : 100
            return (
              <Badge variant="outline" className={
                acc < 30 ? 'border-rose-700 text-rose-800 dark:text-rose-200 bg-white/80 dark:bg-rose-950/40'
                : acc < 60 ? 'border-amber-700 text-amber-800 dark:text-amber-200 bg-white/80 dark:bg-amber-950/40'
                : 'border-emerald-700 text-emerald-800 dark:text-emerald-200 bg-white/80 dark:bg-emerald-950/40'
              }>
                Точность: {acc}%
              </Badge>
            )
          })()}
        </div>
        <CardContent className="space-y-4 p-4 sm:p-5">
          {/* ── Счётчик «Вопрос N из M» + сам текст вопроса ── */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              Вопрос {currentIndex + 1} из {weakSpots.length}
            </div>
            <div className="text-base sm:text-lg leading-relaxed text-foreground">
              {currentTicket.question}
            </div>
          </div>

          {currentTicket.images && currentTicket.images.length > 0 && (
            <TicketImage images={currentTicket.images} caption="Скриншот из 1С:Бухгалтерия 8 ред. 3.0" />
          )}
          <Separator />
          {/* ── БОЛЬШИЕ ЖЁЛТЫЕ кнопки вариантов (1С mobile style) ── */}
          <div className="space-y-2.5">
            <div className="text-xs text-muted-foreground uppercase tracking-wide">Выберите правильный ответ:</div>
            {currentOptions.map((option, idx) => {
              const isSelected = selectedAnswer === idx
              const showCorrect = showResult && option.isCorrect
              const showWrong = showResult && isSelected && !option.isCorrect
              const isDimmed = showResult && !showCorrect && !showWrong
              const keyHint = ['z', 'x', 'c', 'v', 'b'][idx]
              const letter = String.fromCharCode(65 + idx)
              // Базовый стиль — жёлтая кнопка 1С
              let btnCls = 'bg-yellow-400 hover:bg-yellow-500 text-black font-bold border-2 border-yellow-600 dark:bg-yellow-500 dark:hover:bg-yellow-400 dark:border-yellow-700 rounded-lg py-4 px-4 sm:px-5 text-left flex items-center gap-3 min-h-[64px] transition w-full'
              let circleCls = 'bg-yellow-600 dark:bg-yellow-700 text-white w-8 h-8 rounded-full flex items-center justify-center font-bold flex-shrink-0'
              if (showCorrect && isSelected) {
                btnCls = 'bg-emerald-500 dark:bg-emerald-600 border-2 border-emerald-700 dark:border-emerald-800 text-white font-bold rounded-lg py-4 px-4 sm:px-5 text-left flex items-center gap-3 min-h-[64px] transition w-full'
                circleCls = 'bg-emerald-700 dark:bg-emerald-800 text-white w-8 h-8 rounded-full flex items-center justify-center font-bold flex-shrink-0'
              } else if (showWrong) {
                btnCls = 'bg-red-500 dark:bg-red-600 border-2 border-red-700 dark:border-red-800 text-white font-bold rounded-lg py-4 px-4 sm:px-5 text-left flex items-center gap-3 min-h-[64px] transition w-full'
                circleCls = 'bg-red-700 dark:bg-red-800 text-white w-8 h-8 rounded-full flex items-center justify-center font-bold flex-shrink-0'
              } else if (showResult && showCorrect && !isSelected) {
                btnCls = 'bg-emerald-500 dark:bg-emerald-600 border-2 border-emerald-700 dark:border-emerald-800 text-white font-bold rounded-lg py-4 px-4 sm:px-5 text-left flex items-center gap-3 min-h-[64px] transition w-full ring-2 ring-emerald-300 dark:ring-emerald-400/50'
                circleCls = 'bg-emerald-700 dark:bg-emerald-800 text-white w-8 h-8 rounded-full flex items-center justify-center font-bold flex-shrink-0'
              } else if (isDimmed) {
                btnCls = 'bg-yellow-400/50 dark:bg-yellow-500/30 text-black/60 dark:text-white/50 font-bold border-2 border-yellow-600/40 dark:border-yellow-700/40 rounded-lg py-4 px-4 sm:px-5 text-left flex items-center gap-3 min-h-[64px] transition w-full opacity-60'
                circleCls = 'bg-yellow-600/60 dark:bg-yellow-700/50 text-white/70 w-8 h-8 rounded-full flex items-center justify-center font-bold flex-shrink-0'
              }
              return (
                <button
                  key={idx}
                  onClick={() => handleAnswer(idx)}
                  disabled={showResult}
                  aria-pressed={isSelected}
                  className={btnCls}
                >
                  <span className={circleCls}>{letter}</span>
                  <span className="text-sm sm:text-base leading-relaxed flex-1 font-semibold">
                    {option.text}
                  </span>
                  {!showResult && (
                    <kbd className="bg-white/30 border border-yellow-700 dark:border-yellow-200/40 text-yellow-900 dark:text-yellow-50 px-2 py-0.5 rounded text-xs font-mono flex-shrink-0 uppercase">
                      {keyHint}
                    </kbd>
                  )}
                  {showCorrect && <CheckCircle2 className="w-5 h-5 text-white flex-shrink-0" />}
                  {showWrong && <XCircle className="w-5 h-5 text-white flex-shrink-0" />}
                </button>
              )
            })}
          </div>
          {showResult && (
            <div className="space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-300">
              <Separator />
              <div className={`p-3 rounded-lg border-2 ${
                lastWasCorrect
                  ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30'
                  : 'border-red-300 bg-red-50 dark:bg-red-950/30'
              }`}>
                <div className={`text-sm font-medium ${
                  lastWasCorrect ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-red-700 dark:text-red-300'
                }`}>
                  {lastWasCorrect ? '✅ Верно!' : '❌ Неправильно!'}
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {lastWasCorrect
                    ? `+${xpForRating(4)} XP · Вопрос укреплён`
                    : `+${xpForRating(0)} XP · Вопрос будет показан снова`}
                </div>
                {lastWasCorrect ? (
                  <div className="mt-2 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300">
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                    Авто-переход через 1 сек… <kbd className="px-1 py-0.5 text-[10px] font-mono rounded border border-emerald-400 bg-emerald-100 dark:bg-emerald-900/50">Enter</kbd> = сразу
                  </div>
                ) : (
                  <div className="mt-2 flex items-center gap-2 text-xs text-red-700 dark:text-red-300">
                    <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded border border-red-400 bg-red-100 dark:bg-red-900/50">Enter</kbd>
                    — нажми, чтобы продолжить
                  </div>
                )}
              </div>
              {currentTicket.logic && (
                <div>
                  <div className="text-xs text-amber-700 dark:text-amber-400 uppercase tracking-wide mb-1 font-medium flex items-center gap-1">
                    <Brain className="w-3 h-3" />Логика
                  </div>
                  <div className="text-sm text-muted-foreground leading-relaxed">
                    {currentTicket.logic}
                  </div>
                </div>
              )}
              {currentTicket.mnemonic && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg">
                  <div className="text-xs text-amber-700 uppercase tracking-wide mb-1 font-medium flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />Мнемоника
                  </div>
                  <div className="text-sm text-amber-900 dark:text-amber-100">
                    {currentTicket.mnemonic}
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
        <CardFooter className="flex justify-between items-center w-full pt-3 border-t border-yellow-200 dark:border-yellow-500/30 gap-2">
          <button
            type="button"
            onClick={goPrev}
            disabled={currentIndex === 0}
            className="inline-flex items-center gap-1.5 bg-yellow-400 hover:bg-yellow-500 dark:bg-yellow-500 dark:hover:bg-yellow-400 text-black font-bold border-2 border-yellow-600 dark:border-yellow-700 rounded-lg py-2 px-3 sm:px-4 text-sm transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Предыдущий</span>
            <span className="sm:hidden">Назад</span>
          </button>
          <div className="text-xs sm:text-sm text-center flex-1 min-w-0">
            {showResult
              ? lastWasCorrect
                ? (<span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 justify-center">
                    Авто-переход…
                    <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded border border-emerald-400 bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300">Enter</kbd>
                    = сразу
                  </span>)
                : (<span className="text-red-600 dark:text-red-400 flex items-center gap-1.5 justify-center">
                    Нажми
                    <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded border border-red-400 bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300">Enter</kbd>
                    для продолжения
                  </span>)
              : (<span className="flex items-center gap-1.5 justify-center text-muted-foreground">
                  Выбери вариант
                  <kbd className="px-1 py-0.5 text-[10px] font-mono font-semibold rounded border border-border bg-muted">z</kbd>
                  <kbd className="px-1 py-0.5 text-[10px] font-mono font-semibold rounded border border-border bg-muted">x</kbd>
                  <kbd className="px-1 py-0.5 text-[10px] font-mono font-semibold rounded border border-border bg-muted">c</kbd>
                  <kbd className="px-1 py-0.5 text-[10px] font-mono font-semibold rounded border border-border bg-muted">v</kbd>
                  <kbd className="px-1 py-0.5 text-[10px] font-mono font-semibold rounded border border-border bg-muted">b</kbd>
                </span>)
            }
          </div>
          <button
            type="button"
            onClick={goNextAndClearTimer}
            disabled={!showResult}
            className="inline-flex items-center gap-1.5 bg-yellow-400 hover:bg-yellow-500 dark:bg-yellow-500 dark:hover:bg-yellow-400 text-black font-bold border-2 border-yellow-600 dark:border-yellow-700 rounded-lg py-2 px-3 sm:px-4 text-sm transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {currentIndex === weakSpots.length - 1 ? 'Завершить' : 'Следующий'}
            {currentIndex === weakSpots.length - 1 ? null : <ArrowRight className="w-4 h-4" />}
          </button>
        </CardFooter>
      </Card>
    </div>
  )
}
