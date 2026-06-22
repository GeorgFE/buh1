'use client'

import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  Flame,
  Target,
  CheckCircle2,
  Settings2,
  Trophy,
  TrendingUp,
} from 'lucide-react'
import {
  loadDailyGoal,
  setDailyGoalTarget,
  DAILY_GOAL_PRESETS,
  todayAnsweredCount,
  lastNDaysGoalStatus,
  dailyGoalStreak,
  type DailyGoalData,
} from '@/lib/daily-goal'
import type { Stats } from '@/lib/anki-sm2'

type DailyGoalWidgetProps = {
  stats: Stats | null
}

export function DailyGoalWidget({ stats }: DailyGoalWidgetProps) {
  const [mounted, setMounted] = useState(false)
  const [goal, setGoal] = useState<DailyGoalData | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)

  useEffect(() => {
    setMounted(true)
    setGoal(loadDailyGoal())
  }, [])

  const answeredToday = useMemo(
    () => todayAnsweredCount(stats?.dailyCounts),
    [stats?.dailyCounts],
  )

  const streak = useMemo(
    () => (goal ? dailyGoalStreak(goal, stats?.dailyCounts) : 0),
    [goal, stats?.dailyCounts],
  )

  const last7Days = useMemo(
    () => (goal ? lastNDaysGoalStatus(goal, stats?.dailyCounts, 7) : []),
    [goal, stats?.dailyCounts],
  )

  if (!mounted || !goal) {
    return (
      <Card className="border-dashed">
        <CardContent className="py-8 text-center text-sm text-muted-foreground">
          Загрузка цели дня…
        </CardContent>
      </Card>
    )
  }

  const percent = Math.min(100, Math.round((answeredToday / goal.target) * 100))
  const isComplete = answeredToday >= goal.target
  const remaining = Math.max(0, goal.target - answeredToday)

  return (
    <Card className={`relative overflow-hidden border-2 transition-colors ${isComplete ? 'border-emerald-300 dark:border-emerald-800' : 'border-violet-200 dark:border-violet-900'}`}>
      {/* Decorative gradient background */}
      <div
        className="absolute inset-0 opacity-[0.07] pointer-events-none"
        style={{
          backgroundImage: isComplete
            ? 'radial-gradient(circle at 80% 20%, rgba(16,185,129,0.4) 0%, transparent 50%), radial-gradient(circle at 20% 80%, rgba(16,185,129,0.2) 0%, transparent 50%)'
            : 'radial-gradient(circle at 80% 20%, rgba(139,92,246,0.4) 0%, transparent 50%), radial-gradient(circle at 20% 80%, rgba(217,70,239,0.2) 0%, transparent 50%)',
        }}
      />
      <CardHeader className="pb-3 relative">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                  isComplete
                    ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400'
                    : 'bg-violet-100 dark:bg-violet-950/40 text-violet-600 dark:text-violet-400'
                }`}
              >
                {isComplete ? <CheckCircle2 className="w-4 h-4" /> : <Target className="w-4 h-4" />}
              </div>
              Цель дня
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              {isComplete
                ? 'Цель достигнута! Так держать 🔥'
                : `Отвечено ${answeredToday} из ${goal.target} · осталось ${remaining}`}
            </CardDescription>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
            onClick={() => setSettingsOpen(true)}
            aria-label="Настроить цель дня"
          >
            <Settings2 className="w-4 h-4" />
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 relative">
        {/* Big progress ring + numbers */}
        <div className="flex items-center gap-4">
          <ProgressRing percent={percent} isComplete={isComplete} answered={answeredToday} target={goal.target} />
          <div className="flex-1 space-y-2">
            {/* Streak */}
            <div className="flex items-center gap-2">
              <div
                className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-medium ${
                  streak > 0
                    ? 'bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                    : 'bg-muted text-muted-foreground'
                }`}
              >
                <Flame className={`w-3.5 h-3.5 ${streak > 0 ? 'fill-amber-500' : ''}`} />
                {streak > 0 ? `${streak} ${pluralize(streak, ['день', 'дня', 'дней'])} подряд` : 'серия начнётся сегодня'}
              </div>
              {isComplete && (
                <Badge className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 hover:bg-emerald-200">
                  <Trophy className="w-3 h-3 mr-1" />
                  выполнено
                </Badge>
              )}
            </div>

            {/* Last 7 days mini-bar chart */}
            <div>
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1.5 flex items-center gap-1">
                <TrendingUp className="w-3 h-3" />
                Последние 7 дней
              </div>
              <div className="flex items-end gap-1 h-12">
                {last7Days.map((day, i) => {
                  const heightPercent = Math.min(100, (day.answered / Math.max(day.target, 1)) * 100)
                  const isToday = i === last7Days.length - 1
                  return (
                    <div key={day.date} className="flex-1 flex flex-col items-center gap-0.5" title={`${day.label}: ${day.answered}/${day.target}`}>
                      <div className="w-full h-full flex items-end">
                        <div
                          className={`w-full rounded-sm transition-all ${
                            day.met
                              ? 'bg-emerald-500'
                              : day.answered > 0
                              ? 'bg-violet-400 dark:bg-violet-600'
                              : 'bg-muted-foreground/20'
                          } ${isToday ? 'ring-2 ring-offset-1 ring-violet-300 dark:ring-violet-700' : ''}`}
                          style={{ height: `${Math.max(8, heightPercent)}%` }}
                        />
                      </div>
                      <span className="text-[8px] text-muted-foreground tabular-nums">{day.label.slice(0, 2)}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Action hint */}
        {!isComplete && remaining > 0 && (
          <div className="text-xs text-muted-foreground text-center pt-1 border-t">
            Ответьте ещё <span className="font-semibold text-foreground tabular-nums">{remaining}</span>{' '}
            {pluralize(remaining, ['вопрос', 'вопроса', 'вопросов'])}, чтобы выполнить цель дня
          </div>
        )}
        {isComplete && (
          <div className="text-xs text-emerald-600 dark:text-emerald-400 text-center pt-1 border-t font-medium flex items-center justify-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Цель выполнена — можно отдохнуть или поставить цель выше
          </div>
        )}
      </CardContent>

      {/* Settings dialog */}
      <DailyGoalSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        currentTarget={goal.target}
        onApply={(target) => {
          const updated = setDailyGoalTarget(target)
          setGoal(updated)
          setSettingsOpen(false)
        }}
      />
    </Card>
  )
}

function ProgressRing({
  percent,
  isComplete,
  answered,
  target,
}: {
  percent: number
  isComplete: boolean
  answered: number
  target: number
}) {
  const radius = 36
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (percent / 100) * circumference

  return (
    <div className="relative w-24 h-24 flex-shrink-0">
      <svg className="w-full h-full -rotate-90" viewBox="0 0 96 96">
        <circle
          cx="48"
          cy="48"
          r={radius}
          className="stroke-muted"
          strokeWidth="8"
          fill="none"
        />
        <circle
          cx="48"
          cy="48"
          r={radius}
          className={isComplete ? 'stroke-emerald-500' : 'stroke-violet-500'}
          strokeWidth="8"
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 500ms ease-out' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div
          className={`text-2xl font-bold tabular-nums number-pop ${
            isComplete ? 'text-emerald-600 dark:text-emerald-400' : 'text-violet-600 dark:text-violet-400'
          }`}
          key={`${answered}-${target}`}
        >
          {percent}%
        </div>
        <div className="text-[9px] text-muted-foreground tabular-nums">
          {answered}/{target}
        </div>
      </div>
    </div>
  )
}

function DailyGoalSettingsDialog({
  open,
  onOpenChange,
  currentTarget,
  onApply,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentTarget: number
  onApply: (target: number) => void
}) {
  const [selected, setSelected] = useState(currentTarget)
  const [customMode, setCustomMode] = useState(false)
  const [customValue, setCustomValue] = useState<string>(String(currentTarget))
  // "Adjust state during render" pattern — sync selected to currentTarget when it changes.
  // See: https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
  const [lastTarget, setLastTarget] = useState(currentTarget)
  if (currentTarget !== lastTarget) {
    setLastTarget(currentTarget)
    setSelected(currentTarget)
    setCustomValue(String(currentTarget))
    setCustomMode(!DAILY_GOAL_PRESETS.includes(currentTarget))
  }

  const handleApply = () => {
    if (customMode) {
      const n = parseInt(customValue, 10)
      if (Number.isFinite(n) && n >= 1 && n <= 200) {
        onApply(n)
      }
    } else {
      onApply(selected)
    }
  }

  const customNum = parseInt(customValue, 10)
  const isCustomValid = Number.isFinite(customNum) && customNum >= 1 && customNum <= 200
  const effectiveTarget = customMode ? (isCustomValid ? customNum : currentTarget) : selected
  const isUnchanged = effectiveTarget === currentTarget

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Target className="w-4 h-4 text-violet-500" />
            Настройка цели дня
          </DialogTitle>
          <DialogDescription>
            Выберите, сколько вопросов в день вы хотите отвечать. Цель помогает поддерживать регулярность.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3 py-2">
          {DAILY_GOAL_PRESETS.map((preset) => {
            const isActive = !customMode && selected === preset
            const difficulty =
              preset <= 10
                ? { label: 'Лёгкая', color: 'text-emerald-600 dark:text-emerald-400' }
                : preset <= 20
                ? { label: 'Средняя', color: 'text-violet-600 dark:text-violet-400' }
                : preset <= 30
                ? { label: 'Амбициозная', color: 'text-amber-600 dark:text-amber-400' }
                : { label: 'Хардкор', color: 'text-rose-600 dark:text-rose-400' }
            return (
              <button
                key={preset}
                onClick={() => {
                  setSelected(preset)
                  setCustomMode(false)
                }}
                className={`p-4 rounded-lg border-2 text-left transition-all ${
                  isActive
                    ? 'border-violet-500 bg-violet-50 dark:bg-violet-950/30 shadow-md shadow-violet-500/10'
                    : 'border-border hover:border-violet-300 hover:bg-muted/50'
                }`}
              >
                <div className="text-2xl font-bold tabular-nums">{preset}</div>
                <div className="text-xs text-muted-foreground">вопросов в день</div>
                <div className={`text-[10px] font-medium mt-1 ${difficulty.color}`}>
                  {difficulty.label}
                </div>
              </button>
            )
          })}

          {/* Custom goal card */}
          <button
            onClick={() => {
              setCustomMode(true)
              if (!isCustomValid) setCustomValue(String(currentTarget))
            }}
            className={`p-4 rounded-lg border-2 text-left transition-all col-span-2 ${
              customMode
                ? 'border-fuchsia-500 bg-fuchsia-50 dark:bg-fuchsia-950/30 shadow-md shadow-fuchsia-500/10'
                : 'border-border hover:border-fuchsia-300 hover:bg-muted/50 border-dashed'
            }`}
          >
            <div className="flex items-center gap-2 mb-1">
              <Settings2 className="w-4 h-4 text-fuchsia-500" />
              <span className="font-semibold text-sm">Своя цель</span>
              {customMode && (
                <Badge variant="outline" className="ml-auto text-[10px] border-fuchsia-300 text-fuchsia-700 dark:text-fuchsia-300">
                  выбрано
                </Badge>
              )}
            </div>
            <div className="text-xs text-muted-foreground mb-2">От 1 до 200 вопросов в день</div>
            {customMode && (
              <div
                className="flex items-center gap-2 mt-2"
                onClick={(e) => e.stopPropagation()}
              >
                <Input
                  type="number"
                  min={1}
                  max={200}
                  value={customValue}
                  onChange={(e) => setCustomValue(e.target.value)}
                  className="w-24 tabular-nums"
                  aria-label="Своя цель дня"
                />
                <span className="text-xs text-muted-foreground">вопросов / день</span>
                {!isCustomValid && (
                  <span className="text-xs text-red-500 ml-auto">Введите 1–200</span>
                )}
                {isCustomValid && (
                  <span className="text-xs text-emerald-600 dark:text-emerald-400 ml-auto">
                    ≈ {Math.round(customNum * 0.5)}–{customNum} мин в день
                  </span>
                )}
              </div>
            )}
          </button>
        </div>

        {/* Live preview of effective target */}
        <div className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground flex items-center justify-between">
          <span>Будущая цель:</span>
          <span className="font-semibold text-foreground tabular-nums">
            {effectiveTarget} вопросов / день
          </span>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Отмена
          </Button>
          <Button
            onClick={handleApply}
            className="bg-violet-600 hover:bg-violet-700"
            disabled={isUnchanged || (customMode && !isCustomValid)}
          >
            Сохранить
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function pluralize(n: number, forms: [string, string, string]): string {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return forms[0]
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return forms[1]
  return forms[2]
}
