'use client'

import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import {
  Trophy,
  Target,
  Flame,
  Calendar,
  CheckCircle2,
  Star,
  AlertCircle,
  TrendingUp,
  Award,
  Clock,
  Sparkles,
  ChevronRight,
} from 'lucide-react'
import {
  buildWeeklyDigest,
  markDigestShown,
  type WeeklyDigestData,
} from '@/lib/weekly-digest'

type WeeklyDigestProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function WeeklyDigest({ open, onOpenChange }: WeeklyDigestProps) {
  const [data, setData] = useState<WeeklyDigestData | null>(null)

  useEffect(() => {
    if (!open) return
    const d = buildWeeklyDigest()
    setData(d)
  }, [open])

  useEffect(() => {
    if (open) markDigestShown()
  }, [open])

  if (!data) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Загрузка дайджеста…</DialogTitle>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    )
  }

  // Прогноз на следующую неделю
  const forecastItems = [
    { label: 'На повторение', value: data.nextWeekForecast.due, icon: Clock, color: 'text-sky-500' },
    { label: 'Слабые места', value: data.nextWeekForecast.weakSpots, icon: AlertCircle, color: 'text-rose-500' },
  ]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white rounded-2xl p-2.5 shadow-lg big-bounce-in">
              <Trophy className="w-6 h-6" />
            </div>
            <div>
              <DialogTitle className="text-xl">Итоги недели</DialogTitle>
              <DialogDescription className="text-sm">
                {data.weekLabel}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Hero block */}
        <div
          className="digest-stat-card rounded-xl p-5 text-center border border-violet-200 dark:border-violet-800 digest-fade-up"
          style={{ animationDelay: '50ms' }}
        >
          <div className="text-sm text-muted-foreground uppercase tracking-wider font-semibold mb-2">
            Вопросов отвечено
          </div>
          <div className="text-5xl font-bold tabular-nums count-up bg-gradient-to-r from-violet-600 to-fuchsia-600 bg-clip-text text-transparent">
            {data.questionsAnswered}
          </div>
          <div className="mt-3 inline-flex items-center gap-2 flex-wrap justify-center">
            <Badge className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 hover:bg-emerald-200">
              <CheckCircle2 className="w-3 h-3 mr-1" />
              {data.correctAnswers} верных
            </Badge>
            <Badge className="bg-violet-100 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300 hover:bg-violet-200">
              <Target className="w-3 h-3 mr-1" />
              {data.accuracy}% точность
            </Badge>
            <Badge className="bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 hover:bg-amber-200">
              <Flame className="w-3 h-3 mr-1" />
              {data.activeDays} дн. с занятиями
            </Badge>
          </div>
        </div>

        {/* 4 stat cards */}
        <div
          className="grid grid-cols-2 sm:grid-cols-4 gap-3 digest-fade-up"
          style={{ animationDelay: '120ms' }}
        >
          <StatTile
            icon={<TrendingUp className="w-4 h-4" />}
            color="text-violet-500"
            bg="bg-violet-100 dark:bg-violet-950/40"
            label="XP за неделю"
            value={`+${data.totalXpEarned}`}
          />
          <StatTile
            icon={<Target className="w-4 h-4" />}
            color="text-emerald-500"
            bg="bg-emerald-100 dark:bg-emerald-950/40"
            label="Цель дня"
            value={`${data.dailyGoalMet}/7`}
          />
          <StatTile
            icon={<Star className="w-4 h-4" />}
            color="text-amber-500"
            bg="bg-amber-100 dark:bg-amber-950/40"
            label="В избранном"
            value={String(data.newFavorites)}
          />
          <StatTile
            icon={<AlertCircle className="w-4 h-4" />}
            color="text-rose-500"
            bg="bg-rose-100 dark:bg-rose-950/40"
            label="В работе над ошибками"
            value={String(data.newMistakes)}
          />
        </div>

        {/* Best section */}
        {data.bestSection && (
          <Card
            className="border-2 border-emerald-200 dark:border-emerald-800 digest-fade-up"
            style={{ animationDelay: '200ms' }}
          >
            <CardContent className="pt-5">
              <div className="flex items-center gap-3">
                <div className="bg-gradient-to-br from-emerald-400 to-teal-500 text-white rounded-2xl p-3 shadow-md">
                  <Award className="w-6 h-6" />
                </div>
                <div className="flex-1">
                  <div className="text-xs text-muted-foreground uppercase tracking-wider font-semibold mb-0.5">
                    Лучший раздел недели
                  </div>
                  <div className="font-bold text-base">
                    {data.bestSection.short}
                    <span className="text-muted-foreground font-normal ml-2 text-sm">
                      {data.bestSection.title}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    Отвечено {data.bestSection.total} билетов, верных ответов: {data.bestSection.correct}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Daily goal progress */}
        <div
          className="space-y-2 digest-fade-up"
          style={{ animationDelay: '280ms' }}
        >
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2 font-medium">
              <Target className="w-4 h-4 text-emerald-500" />
              Цель дня по дням недели
            </div>
            <span className="text-muted-foreground tabular-nums">
              {data.dailyGoalMet} / 7 дней
            </span>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((day, i) => {
              const studied = i < data.activeDays
              const met = i < data.dailyGoalMet
              return (
                <div
                  key={i}
                  className={`text-center p-2 rounded-lg text-xs font-semibold transition-all ${
                    met
                      ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                      : studied
                        ? 'bg-violet-50 dark:bg-violet-950/30 text-violet-700 dark:text-violet-300'
                        : 'bg-muted/40 text-muted-foreground'
                  }`}
                >
                  <div>{day}</div>
                  <div className="mt-1 text-base">
                    {met ? '✓' : studied ? '•' : ''}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Achievements unlocked this week */}
        {data.achievementsUnlocked.length > 0 && (
          <Card
            className="border-amber-200 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/20 digest-fade-up"
            style={{ animationDelay: '350ms' }}
          >
            <CardContent className="pt-5">
              <div className="flex items-center gap-2 mb-3">
                <Trophy className="w-5 h-5 text-amber-500" />
                <span className="font-semibold">
                  Открыто достижений: {data.achievementsUnlocked.length}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {data.achievementsUnlocked.map((a, i) => (
                  <Badge
                    key={i}
                    className="bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 hover:bg-amber-200"
                  >
                    <Sparkles className="w-3 h-3 mr-1" />
                    {a.id}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Forecast for next week */}
        <Card
          className="border-sky-200 dark:border-sky-800 bg-sky-50/40 dark:bg-sky-950/20 digest-fade-up"
          style={{ animationDelay: '420ms' }}
        >
          <CardContent className="pt-5">
            <div className="flex items-center gap-2 mb-3">
              <Calendar className="w-5 h-5 text-sky-500" />
              <span className="font-semibold">Прогноз на следующую неделю</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {forecastItems.map((item, i) => (
                <div
                  key={i}
                  className="flex items-center gap-3 p-3 rounded-lg bg-background/60 border"
                >
                  <div className={`p-2 rounded-lg bg-muted/40 ${item.color}`}>
                    <item.icon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">{item.label}</div>
                    <div className="text-xl font-bold tabular-nums">{item.value}</div>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground leading-relaxed">
              {data.nextWeekForecast.due > 0 || data.nextWeekForecast.weakSpots > 0 ? (
                <>
                  На следующей неделе рекомендуем повторить {data.nextWeekForecast.due} просроченных билетов
                  и отработать {data.nextWeekForecast.weakSpots} слабых мест. Загляните во вкладку
                  «Слабые» для целевой тренировки.
                </>
              ) : (
                <>
                  Все билеты в актуальном состоянии. Можно переходить к новым разделам или пройти
                  пробный экзамен во вкладке «Экзамен».
                </>
              )}
            </p>
          </CardContent>
        </Card>

        {/* Footer with motivational message */}
        <div
          className="text-center py-3 border-t digest-fade-up"
          style={{ animationDelay: '500ms' }}
        >
          <p className="text-sm text-muted-foreground italic">
            {data.questionsAnswered >= 50
              ? '«Знания — это сокровище, а практика — ключ к нему.» — Арабская пословица'
              : data.questionsAnswered >= 20
                ? '«Повторение — мать учения.» — Латинская пословица'
                : data.questionsAnswered > 0
                  ? '«Дорогу осилит идущий.» — Слава КПСС'
                  : '«Начинать всегда стоит с первого шага.» — Народная мудрость'}
          </p>
          <Button
            className="mt-3 gap-2 bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-700 hover:to-fuchsia-700 text-white"
            onClick={() => onOpenChange(false)}
          >
            Продолжить обучение
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function StatTile({
  icon,
  label,
  value,
  color,
  bg,
}: {
  icon: React.ReactNode
  label: string
  value: string
  color: string
  bg: string
}) {
  return (
    <div className="rounded-lg border bg-card p-3 text-center">
      <div className={`inline-flex items-center justify-center w-9 h-9 rounded-full ${bg} ${color} mb-1.5`}>
        {icon}
      </div>
      <div className="text-xl font-bold tabular-nums">{value}</div>
      <div className="text-[10px] text-muted-foreground leading-tight">{label}</div>
    </div>
  )
}
