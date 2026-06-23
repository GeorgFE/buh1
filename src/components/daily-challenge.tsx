'use client'

/**
 * Daily Challenge — ежедневный набор из 5 вопросов.
 *
 * Логика:
 *  - Каждый день (по локальной дате) детерминированно генерируется набор из 5 вопросов.
 *  - Источник: слабые места пользователя (если есть ≥5), иначе случайные билеты.
 *  - При завершении (5 ответов) начисляется бонусный XP + награда.
 *  - Прогресс хранится в localStorage по дате.
 *  - Если сегодня ответил на все 5 — показывается «завершено», доступен пересмотр.
 *
 * Компонент компактный, встраивается в Stats.
 */

import { useState, useEffect, useMemo, useCallback } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import {
  Dumbbell, Flame, Check, RefreshCw, Trophy, Zap, Calendar, ChevronRight,
} from 'lucide-react'
import { ALL_TICKETS as TICKETS, SECTIONS, type Ticket } from '@/lib/tickets-data'
import { loadProgress, todayISO, saveProgress, type Progress as P } from '@/lib/anki-sm2'
import { computeWeakSpots } from '@/lib/weak-spots'
import { recordStudySession } from '@/lib/anki-sm2'

const KEY_PREFIX = '1c-pro-daily-challenge-v1'
const CHALLENGE_SIZE = 5
const BONUS_XP = 30

type ChallengeState = {
  date: string
  ticketIds: string[]
  answered: string[] // id билетов, на которые ответили
  correct: string[]
}

function seedRand(seed: number): () => number {
  // Mulberry32 PRNG — детерминированный
  return function () {
    seed |= 0
    seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function dateSeed(iso: string): number {
  let h = 2166136261
  for (let i = 0; i < iso.length; i++) {
    h = Math.imul(h ^ iso.charCodeAt(i), 16777619)
  }
  return h >>> 0
}

/** Детерминированно генерируем набор билетов на конкретную дату. */
function generateDailyTickets(dateIso: string, progress: P | null): Ticket[] {
  const rng = seedRand(dateSeed(dateIso))
  const weak = progress ? computeWeakSpots(progress) : null
  // База: слабые места (если есть ≥3), остальное добиваем случайными
  if (weak && weak.weakSpots.length >= 3) {
    const weakTickets = weak.weakSpots
      .slice(0, Math.min(CHALLENGE_SIZE, weak.weakSpots.length))
      .map((w) => w.ticket)
    // Добиваем до CHALLENGE_SIZE случайными
    const need = CHALLENGE_SIZE - weakTickets.length
    if (need > 0) {
      const existing = new Set(weakTickets.map((t) => t.id))
      const pool = TICKETS.filter((t) => !existing.has(t.id))
      const extra: Ticket[] = []
      for (let i = 0; i < need && pool.length > 0; i++) {
        const idx = Math.floor(rng() * pool.length)
        extra.push(pool.splice(idx, 1)[0])
      }
      return [...weakTickets, ...extra]
    }
    return weakTickets
  }
  // Иначе 5 случайных билетов
  const pool = [...TICKETS]
  const picked: Ticket[] = []
  for (let i = 0; i < CHALLENGE_SIZE && pool.length > 0; i++) {
    const idx = Math.floor(rng() * pool.length)
    picked.push(pool.splice(idx, 1)[0])
  }
  return picked
}

function loadState(): ChallengeState | null {
  if (typeof window === 'undefined') return null
  try {
    const today = todayISO()
    const raw = localStorage.getItem(`${KEY_PREFIX}-${today}`)
    if (!raw) return null
    return JSON.parse(raw) as ChallengeState
  } catch {
    return null
  }
}

function saveState(state: ChallengeState) {
  if (typeof window === 'undefined') return
  localStorage.setItem(`${KEY_PREFIX}-${state.date}`, JSON.stringify(state))
}

export function DailyChallenge({ onStartTicket }: { onStartTicket?: (ticketId: string) => void }) {
  const [state, setState] = useState<ChallengeState | null>(null)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    const today = todayISO()
    const existing = loadState()
    if (existing && existing.date === today) {
      setState(existing)
    } else {
      const progress = loadProgress()
      const tickets = generateDailyTickets(today, progress)
      const fresh: ChallengeState = {
        date: today,
        ticketIds: tickets.map((t) => t.id),
        answered: [],
        correct: [],
      }
      saveState(fresh)
      setState(fresh)
    }
  }, [])

  const tickets = useMemo(() => {
    if (!state) return []
    return state.ticketIds
      .map((id) => TICKETS.find((t) => t.id === id))
      .filter((t): t is Ticket => Boolean(t))
  }, [state])

  const answeredCount = state?.answered.length || 0
  const correctCount = state?.correct.length || 0
  const isComplete = answeredCount >= CHALLENGE_SIZE
  const accuracy = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0

  // Бонус начисляется один раз при завершении
  const bonusAwarded = useMemo(() => {
    if (!state || !isComplete) return false
    return localStorage.getItem(`${KEY_PREFIX}-bonus-${state.date}`) === '1'
  }, [state, isComplete])

  useEffect(() => {
    if (!state || !isComplete || bonusAwarded) return
    // Начисляем бонусный XP один раз
    const progress = loadProgress()
    progress.xp += BONUS_XP
    saveProgress(progress)
    localStorage.setItem(`${KEY_PREFIX}-bonus-${state.date}`, '1')
    recordStudySession(0) // не увеличиваем daily count, только XP
  }, [state, isComplete, bonusAwarded])

  const handleStartChallenge = useCallback(() => {
    if (!state || state.ticketIds.length === 0) return
    // Находим первый неотвеченный билет
    const nextId = state.ticketIds.find((id) => !state.answered.includes(id))
    if (nextId && onStartTicket) {
      onStartTicket(nextId)
    }
  }, [state, onStartTicket])

  const handleResetChallenge = useCallback(() => {
    if (!state) return
    if (!confirm('Сбросить прогресс сегодняшнего челленджа? Это не вернёт уже начисленный XP.')) return
    const fresh: ChallengeState = {
      ...state,
      answered: [],
      correct: [],
    }
    saveState(fresh)
    setState(fresh)
    // Также удаляем бонусный маркер, чтобы можно было снова получить
    localStorage.removeItem(`${KEY_PREFIX}-bonus-${state.date}`)
  }, [state])

  if (!mounted || !state) {
    return (
      <Card className="border-2 border-emerald-200 dark:border-emerald-800 empty-hero">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Dumbbell className="w-5 h-5 text-emerald-500" />
            Челлендж дня
          </CardTitle>
          <CardDescription>5 вопросов каждый день для разогрева</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-24 animate-pulse bg-muted/40 rounded-lg" />
        </CardContent>
      </Card>
    )
  }

  const progressPercent = (answeredCount / CHALLENGE_SIZE) * 100

  return (
    <Card className={`border-2 empty-hero relative overflow-hidden ${
      isComplete
        ? 'border-emerald-300 dark:border-emerald-700 bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/30'
        : 'border-emerald-200 dark:border-emerald-800'
    }`}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <div className={`rounded-lg p-1.5 ${
                isComplete
                  ? 'bg-emerald-500 text-white'
                  : 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400'
              }`}>
                {isComplete ? <Trophy className="w-4 h-4" /> : <Dumbbell className="w-4 h-4" />}
              </div>
              Челлендж дня
              {isComplete && (
                <Badge className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 hover:bg-emerald-200 text-[10px]">
                  <Check className="w-3 h-3 mr-1" />
                  завершён
                </Badge>
              )}
            </CardTitle>
            <CardDescription>
              5 вопросов · {state.date.split('-').reverse().join('.')}
            </CardDescription>
          </div>
          <div className="text-right">
            <div className="text-3xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {answeredCount}<span className="text-muted-foreground text-xl">/{CHALLENGE_SIZE}</span>
            </div>
            <div className="text-[10px] text-muted-foreground">отвечено</div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Прогресс-бар */}
        <div>
          <div className="relative h-3 w-full overflow-hidden rounded-full bg-emerald-100 dark:bg-emerald-950/40">
            <div
              className={`h-full rounded-full transition-all duration-700 relative ${
                isComplete
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                  : 'bg-gradient-to-r from-violet-500 via-fuchsia-500 to-violet-600'
              }`}
              style={{ width: `${progressPercent}%` }}
            >
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent shimmer-move" />
            </div>
          </div>
          <div className="flex items-center justify-between mt-2 text-xs">
            <span className="text-muted-foreground flex items-center gap-1">
              <Flame className="w-3 h-3 text-orange-500" />
              Точность: <strong className="text-foreground">{accuracy}%</strong>
            </span>
            <span className="text-muted-foreground flex items-center gap-1">
              <Zap className="w-3 h-3 text-amber-500" />
              Бонус: <strong className="text-foreground">+{BONUS_XP} XP</strong>
            </span>
          </div>
        </div>

        {/* Сетка билетов */}
        <div className="grid grid-cols-5 gap-2">
          {tickets.map((t, i) => {
            const isAnswered = state.answered.includes(t.id)
            const isCorrect = state.correct.includes(t.id)
            const section = SECTIONS.find((s) => s.id === t.section)
            return (
              <button
                key={t.id}
                onClick={() => onStartTicket?.(t.id)}
                className={`group relative aspect-square rounded-lg border-2 transition-all hover:scale-105 focus-ring ${
                  isCorrect
                    ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40'
                    : isAnswered
                    ? 'border-rose-300 bg-rose-50 dark:bg-rose-950/30'
                    : 'border-dashed border-violet-300 dark:border-violet-700 hover:border-violet-500 bg-violet-50/40 dark:bg-violet-950/20'
                }`}
                title={`Билет №${t.number} — ${section?.short || ''}`}
                aria-label={`Билет ${i + 1}: ${isCorrect ? 'верно' : isAnswered ? 'неверно' : 'не отвечён'}`}
              >
                <div className="flex flex-col items-center justify-center h-full gap-0.5">
                  {isCorrect ? (
                    <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  ) : isAnswered ? (
                    <span className="text-rose-500 text-sm font-bold">✗</span>
                  ) : (
                    <span className="text-violet-500 text-xs font-bold tabular-nums">{i + 1}</span>
                  )}
                  <span className="text-[8px] text-muted-foreground leading-none">
                    {section?.short.slice(0, 6)}
                  </span>
                </div>
              </button>
            )
          })}
        </div>

        <Separator />

        {/* CTA buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          {!isComplete ? (
            <Button
              onClick={handleStartChallenge}
              className="bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white shadow-sm"
              size="sm"
            >
              <Dumbbell className="w-4 h-4 mr-1.5" />
              {answeredCount === 0 ? 'Начать челлендж' : 'Продолжить'}
              <ChevronRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          ) : (
            <Badge className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 text-xs py-1 px-2">
              <Trophy className="w-3 h-3 mr-1" />
              +{BONUS_XP} XP начислено!
            </Badge>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={handleResetChallenge}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            <RefreshCw className="w-3 h-3 mr-1" />
            Сбросить
          </Button>
          <div className="flex-1" />
          <span className="text-[10px] text-muted-foreground flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            Новый челлендж завтра
          </span>
        </div>
      </CardContent>
    </Card>
  )
}
