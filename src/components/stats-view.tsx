'use client'

import { useMemo, useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { ALL_TICKETS as TICKETS, SECTIONS } from '@/lib/tickets-data'
import { loadProgress, loadStats, levelFromXp, isDue, type Progress, type Stats as ProgressStats } from '@/lib/anki-sm2'
import { loadFavorites } from '@/lib/favorites'
import { loadMistakes } from '@/lib/mistakes'
import { loadSettings } from '@/lib/sync-data'
import { buildProgressCsv, downloadCsv } from '@/lib/csv-export'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Brain, Zap, Flame, CheckCircle2, Clock, Star, AlertCircle, TrendingUp, Target, Award, BookOpen, Trophy, Calendar, Download, Sparkles, Crown, Snowflake, LayoutGrid, BarChart3, Layers, Gauge } from 'lucide-react'
import { DailyGoalWidget } from '@/components/daily-goal-widget'
import { useProgressSync } from '@/hooks/use-progress-sync'
import { Skeleton } from '@/components/ui/skeleton'
import { countPerfectQuizzes } from '@/lib/quiz-export'
import { loadDailyGoal, dailyGoalStreak } from '@/lib/daily-goal'
import { loadSeenAchievements, markAllUnlockedAsSeen, type AchievementId, type AchievementContext } from '@/lib/achievements'
import { AchievementDetailDialog } from '@/components/achievement-detail-dialog'
import { AchievementGallery } from '@/components/achievement-gallery'
import { DailyChallenge } from '@/components/daily-challenge'
import { getStreakFreezeSummary } from '@/lib/streak-freeze'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
  type ChartConfig,
} from '@/components/ui/chart'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis, Pie, PieChart, Cell, Line, LineChart, RadialBar, RadialBarChart } from 'recharts'

const SECTION_COLORS = [
  '#f43f5e', '#f59e0b', '#10b981', '#0ea5e9', '#8b5cf6',
  '#ec4899', '#14b8a6', '#f97316', '#6366f1', '#d946ef',
  '#ef4444', '#84cc16', '#06b6d4', '#64748b',
]

export function StatsView({ onOpenDigest, onStartTicket }: { onOpenDigest?: () => void; onStartTicket?: (ticketId: string) => void }) {
  const [mounted, setMounted] = useState(false)
  const tick = useProgressSync()
  const [progress, setProgress] = useState<Progress | null>(null)
  const [stats, setStats] = useState<ProgressStats | null>(null)
  const [favoritesCount, setFavoritesCount] = useState(0)
  const [mistakesCount, setMistakesCount] = useState(0)
  const [heatmapDay, setHeatmapDay] = useState<{ date: string; label: string; count: number } | null>(null)
  const [selectedAchievement, setSelectedAchievement] = useState<AchievementId | null>(null)
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [freezeSummary, setFreezeSummary] = useState(() => getStreakFreezeSummary())

  useEffect(() => {
    setMounted(true)
  }, [])

  // Перечитываем localStorage при каждом событии прогресса (tick).
  // Это делает Stats «живым» — отвечая в Тест/Квиз, пользователь видит
  // обновлённые цифры при возврате на вкладку Статистика.
  useEffect(() => {
    if (!mounted) return
    setProgress(loadProgress())
    setStats(loadStats())
    setFavoritesCount(loadFavorites().ticketIds.length)
    setMistakesCount(loadMistakes().length)
    setFreezeSummary(getStreakFreezeSummary())
  }, [mounted, tick])

  const handleExportCsv = () => {
    if (!progress || !stats) return
    const csv = buildProgressCsv({ progress, stats })
    const today = new Date().toISOString().split('T')[0]
    downloadCsv(`1c-pro-progress-${today}.csv`, csv)
  }

  const data = useMemo(() => {
    if (!progress || !stats) return null

    // Статистика по разделам
    const sectionStats = SECTIONS.map((s, idx) => {
      const sectionTickets = TICKETS.filter(t => t.section === s.id)
      const learned = sectionTickets.filter(t => {
        const c = progress.cards[t.id]
        return c && c.repetitions >= 2
      }).length
      const total = sectionTickets.length
      const due = sectionTickets.filter(t => {
        const c = progress.cards[t.id]
        return c && isDue(c)
      }).length
      const reviewed = sectionTickets.filter(t => progress.cards[t.id]).length
      // Сложность = процент ошибок по разделу (ошибки / всего ответов)
      let totalAnswers = 0
      let wrongAnswers = 0
      sectionTickets.forEach(t => {
        const c = progress.cards[t.id]
        if (c) {
          totalAnswers += c.totalReviews
          wrongAnswers += c.totalReviews - c.correctReviews
        }
      })
      const errorRate = totalAnswers > 0 ? Math.round((wrongAnswers / totalAnswers) * 100) : 0
      return {
        section: s.short,
        sectionId: s.id,
        learned,
        total,
        due,
        reviewed,
        percent: total > 0 ? Math.round((learned / total) * 100) : 0,
        errorRate,
        totalAnswers,
        wrongAnswers,
        // ratio = сложность делённая на количество вопросов.
        // Выше = сложнее И меньше вопросов (приоритет для отработки).
        difficultyPerQuestion: total > 0 ? Math.round((errorRate / total) * 1000) / 10 : 0,
        fill: SECTION_COLORS[idx % SECTION_COLORS.length],
      }
    })

    // Топ разделов по сложности (процент ошибок, по убыванию)
    const difficultyRanking = [...sectionStats]
      .sort((a, b) => b.errorRate - a.errorRate || a.total - b.total)

    // Топ разделов по количеству вопросов (по убыванию)
    const questionCountRanking = [...sectionStats]
      .sort((a, b) => b.total - a.total)

    // Топ разделов по соотношению сложность/меньше вопросов
    // (difficultyPerQuestion: выше = сложнее и меньше вопросов)
    const efficiencyRanking = [...sectionStats]
      .sort((a, b) => b.difficultyPerQuestion - a.difficultyPerQuestion)

    // Общая статистика
    const totalLearned = sectionStats.reduce((acc, s) => acc + s.learned, 0)
    const totalReviewed = sectionStats.reduce((acc, s) => acc + s.reviewed, 0)
    const totalDue = sectionStats.reduce((acc, s) => acc + s.due, 0)
    const totalCards = Object.keys(progress.cards).length
    const level = levelFromXp(progress.xp)

    // Данные для графика изучения по дням (последние 14 дней)
    const today = new Date()
    const last14Days: { date: string; label: string; studied: number }[] = []
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today)
      d.setDate(d.getDate() - i)
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      const label = `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`
      // Используем dailyCounts если есть, иначе fallback на studiedDates
      const count = stats.dailyCounts?.[iso] || (stats.studiedDates.includes(iso) ? 1 : 0)
      last14Days.push({ date: iso, label, studied: count })
    }

    // GitHub-style heatmap: последние 84 дня (12 недель) в виде сетки 7×12.
    // Каждая ячейка — один день. Цвет зависит от количества изученных вопросов.
    const heatmapWeeks = 12
    const heatmapDays = heatmapWeeks * 7
    // Находим день недели для последней даты (0=воскресенье ... 6=суббота)
    // Чтобы выровнять колонки по неделям, начинаем с ближайшей субботы в прошлом
    const todayDay = today.getDay() // 0..6
    // Сколько дней нужно вернуть назад, чтобы попасть на субботу (конец недели)
    // В нашей локали неделя начинается с понедельника, поэтому выравниваем по воскресеньям
    const daysToSunday = todayDay === 0 ? 0 : 7 - todayDay
    const heatmapCells: { date: string; count: number; isFuture: boolean; dayLabel: string }[] = []
    const totalDays = heatmapDays - 1 + daysToSunday
    for (let i = totalDays; i >= 0; i--) {
      const d = new Date(today)
      d.setDate(d.getDate() - i)
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      const isFuture = i < 0
      const count = isFuture ? 0 : (stats.dailyCounts?.[iso] || (stats.studiedDates.includes(iso) ? 1 : 0))
      const dayLabel = `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`
      heatmapCells.push({ date: iso, count, isFuture, dayLabel })
    }
    // Группируем по неделям (колонки)
    const heatmapWeeksData: { date: string; count: number; isFuture: boolean; dayLabel: string }[][] = []
    for (let w = 0; w < Math.ceil(heatmapCells.length / 7); w++) {
      heatmapWeeksData.push(heatmapCells.slice(w * 7, (w + 1) * 7))
    }
    // Максимальное значение для масштабирования цвета
    const maxCount = Math.max(1, ...heatmapCells.map(c => c.count))
    const totalHeatmapQuestions = heatmapCells.reduce((acc, c) => acc + c.count, 0)
    const activeHeatmapDays = heatmapCells.filter(c => c.count > 0).length

    // Распределение по типам ответов
    const typeStats: Record<string, number> = {}
    for (const t of TICKETS) {
      typeStats[t.answerType] = (typeStats[t.answerType] || 0) + 1
    }
    const typeLabels: Record<string, string> = {
      'all-listed': 'Все перечисленные',
      'multi-correct': 'Несколько верных',
      'any-of-list': 'Любую из перечисленных',
      'single-fact': 'Одиночный факт',
      'none': 'Ничего',
      'calculation': 'Расчётная',
    }
    const typeData = Object.entries(typeStats).map(([key, value]) => ({
      name: typeLabels[key] || key,
      value,
      key,
    }))

    // Достижения (синхронизировано с src/lib/achievements.ts)
    const perfectQuizzes = countPerfectQuizzes()
    const goal = loadDailyGoal()
    const dgStreak = dailyGoalStreak(goal, stats.dailyCounts)
    // "Seen" set — достижения, которые пользователь уже видел в Stats.
    // NEW-бейдж показываем для открытых, но ещё не увиденных.
    const seenSet = loadSeenAchievements()
    const achievements = [
      { id: 'first-step' as const, title: 'Первый шаг', desc: 'Ответить на 1 вопрос', icon: Star, unlocked: totalReviewed >= 1, color: 'text-amber-500' },
      { id: 'ten-questions' as const, title: 'Десятка', desc: 'Ответить на 10 вопросов', icon: CheckCircle2, unlocked: totalReviewed >= 10, color: 'text-emerald-500' },
      { id: 'fifty-questions' as const, title: 'Полусотня', desc: 'Ответить на 50 вопросов', icon: Zap, unlocked: totalReviewed >= 50, color: 'text-sky-500' },
      { id: 'hundred-questions' as const, title: 'Сотня', desc: 'Ответить на 100 вопросов', icon: Trophy, unlocked: totalReviewed >= 100, color: 'text-orange-500' },
      { id: 'level-5' as const, title: '5 уровень', desc: 'Достичь 5 уровня', icon: Award, unlocked: level.level >= 5, color: 'text-violet-500' },
      { id: 'level-10' as const, title: '10 уровень', desc: 'Достичь 10 уровня', icon: Crown, unlocked: level.level >= 10, color: 'text-fuchsia-500' },
      { id: 'streak-3' as const, title: 'Серия 3 дня', desc: 'Заниматься 3 дня подряд', icon: Flame, unlocked: progress.streak >= 3, color: 'text-red-500' },
      { id: 'streak-7' as const, title: 'Неделя', desc: 'Заниматься 7 дней подряд', icon: Calendar, unlocked: progress.streak >= 7, color: 'text-fuchsia-500' },
      { id: 'streak-30' as const, title: 'Месяц', desc: 'Заниматься 30 дней подряд', icon: Calendar, unlocked: progress.streak >= 30, color: 'text-rose-500' },
      { id: 'learned-100' as const, title: '100 изучено', desc: 'Изучить 100 билетов', icon: BookOpen, unlocked: totalLearned >= 100, color: 'text-teal-500' },
      { id: 'learned-half' as const, title: 'Половина', desc: 'Изучить 390 билетов', icon: Target, unlocked: totalLearned >= 390, color: 'text-indigo-500' },
      { id: 'all-learned' as const, title: 'Мастер 1С', desc: 'Изучить все 780 билетов', icon: Trophy, unlocked: totalLearned >= 780, color: 'text-yellow-500' },
      { id: 'quiz-perfect' as const, title: 'Идеальный квиз', desc: 'Пройти квиз на 100%', icon: Sparkles, unlocked: perfectQuizzes >= 1, color: 'text-violet-500' },
      { id: 'daily-goal-7' as const, title: 'Неделя целей', desc: '7 дней подряд выполнять цель дня', icon: Target, unlocked: dgStreak >= 7, color: 'text-emerald-500' },
    ].map((a) => ({
      ...a,
      // Помечаем достижения, открытые с последнего визита в Stats.
      isNew: a.unlocked && !seenSet.has(a.id),
    }))
    const unlockedCount = achievements.filter(a => a.unlocked).length
    const newCount = achievements.filter(a => a.isNew).length

    return {
      sectionStats,
      difficultyRanking,
      questionCountRanking,
      efficiencyRanking,
      totalLearned,
      totalReviewed,
      totalDue,
      totalCards,
      level,
      last14Days,
      typeData,
      achievements,
      unlockedCount,
      newCount,
      heatmapWeeksData,
      heatmapCells,
      maxCount,
      totalHeatmapQuestions,
      activeHeatmapDays,
      // Контекст для модалки деталей достижения
      achievementContext: {
        totalReviewed,
        totalLearned,
        level: level.level,
        streak: progress.streak,
        xp: progress.xp,
        quizzesCompleted: perfectQuizzes,
        dailyGoalStreak: dgStreak,
      },
    }
  }, [progress, stats])

  // Помечаем все открытые достижения как «увиденные» через 5 секунд после
  // первого рендера Stats. Это даёт пользователю время увидеть NEW-бейджи,
  // но не даёт им висеть вечно.
  useEffect(() => {
    if (!data || data.newCount === 0) return
    const t = setTimeout(() => markAllUnlockedAsSeen(), 5000)
    return () => clearTimeout(t)
  }, [data?.newCount])

  if (!mounted) {
    return (
      <div className="space-y-6" aria-busy="true" aria-live="polite">
        <Card className="border-2">
          <CardHeader className="pb-3">
            <Skeleton className="h-6 w-48 mb-2" />
            <Skeleton className="h-4 w-72" />
          </CardHeader>
          <CardContent className="space-y-3">
            <Skeleton className="h-24 w-full rounded-lg" />
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-20 rounded-lg" />
              ))}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <Skeleton className="h-5 w-40" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-32 w-full rounded-lg" />
          </CardContent>
        </Card>
        <div className="text-xs text-muted-foreground text-center sr-only">
          Загрузка статистики…
        </div>
      </div>
    )
  }

  if (!data) {
    return <div className="text-center py-12 text-muted-foreground">Нет данных</div>
  }

  const overallPercent = Math.round((data.totalLearned / TICKETS.length) * 100)

  const sectionChartConfig = {
    learned: { label: 'Изучено', color: 'hsl(var(--chart-1))' },
  } satisfies ChartConfig

  const activityChartConfig = {
    studied: { label: 'Занимался', color: 'hsl(var(--chart-2))' },
  } satisfies ChartConfig

  return (
    <div className="space-y-6">
      {/* Hero overall progress */}
      <Card className="border-2 bg-gradient-to-br from-violet-50 to-fuchsia-50 dark:from-violet-950/30 dark:to-fuchsia-950/30 border-violet-200 dark:border-violet-800 card-depth gradient-border-animated">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-xl">
                <TrendingUp className="w-5 h-5 text-violet-500" />
                Общий прогресс
              </CardTitle>
              <CardDescription>Динамика подготовки к экзамену 1С:Профессионал</CardDescription>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              {onOpenDigest && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onOpenDigest}
                  className="flex-shrink-0 bg-gradient-to-r from-violet-50 to-fuchsia-50 dark:from-violet-950/30 dark:to-fuchsia-950/30 border-violet-200 dark:border-violet-800 text-violet-700 dark:text-violet-300 hover:from-violet-100 hover:to-fuchsia-100 dark:hover:from-violet-900/40 dark:hover:to-fuchsia-900/40"
                  title="Итоги недели"
                >
                  <Calendar className="w-4 h-4 mr-1.5" />
                  <span className="hidden sm:inline">Итоги</span> недели
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
                className="flex-shrink-0"
                title="Экспортировать прогресс в CSV"
              >
                <Download className="w-4 h-4 mr-1.5" />
                <span className="hidden sm:inline">Экспорт</span> CSV
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-end justify-between">
            <div>
              <div className="text-4xl font-bold tabular-nums">{data.totalLearned}<span className="text-muted-foreground text-2xl">/{TICKETS.length}</span></div>
              <div className="text-sm text-muted-foreground mt-1">билетов изучено ({overallPercent}%)</div>
            </div>
            <div className="text-right">
              <div className="text-3xl font-bold text-gradient hero-number-pulse" style={{ '--gradient-from': 'oklch(0.55 0.22 295)', '--gradient-to': 'oklch(0.6 0.25 320)' } as React.CSSProperties}>{overallPercent}%</div>
              <div className="text-xs text-muted-foreground">до экзамена</div>
            </div>
          </div>
          <div className="relative h-3 w-full overflow-hidden rounded-full bg-violet-100 dark:bg-violet-950/40 progress-animated">
            <div
              className="h-full rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-violet-600 transition-all duration-700 relative"
              style={{ width: `${overallPercent}%` }}
            >
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent shimmer-move" />
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2">
            <div className="text-center p-3 rounded-lg bg-background/70 border border-violet-200 dark:border-violet-800/60 hover:border-violet-400 dark:hover:border-violet-600 transition-all stat-tile-press">
              <div className="text-2xl font-bold tabular-nums text-violet-600 dark:text-violet-300 ticker-num">{data.level.level}</div>
              <div className="text-xs text-foreground/80 dark:text-foreground/70 font-medium">Уровень</div>
            </div>
            <div className="text-center p-3 rounded-lg bg-background/70 border border-violet-200 dark:border-violet-800/60 hover:border-violet-400 dark:hover:border-violet-600 transition-all stat-tile-press">
              <div className="text-2xl font-bold tabular-nums text-violet-600 dark:text-violet-300 ticker-num">{progress!.xp}</div>
              <div className="text-xs text-foreground/80 dark:text-foreground/70 font-medium">XP</div>
            </div>
            <div className="text-center p-3 rounded-lg bg-background/70 border border-orange-200 dark:border-orange-800/60 hover:border-orange-400 dark:hover:border-orange-600 transition-all stat-tile-press">
              <div className="text-2xl font-bold tabular-nums text-orange-500 dark:text-orange-400 ticker-num">{progress!.streak}</div>
              <div className="text-xs text-foreground/80 dark:text-foreground/70 font-medium">Серия дней</div>
            </div>
            <div className="text-center p-3 rounded-lg bg-background/70 border border-sky-200 dark:border-sky-800/60 hover:border-sky-400 dark:hover:border-sky-600 transition-all stat-tile-press">
              <div className="text-2xl font-bold tabular-nums text-sky-500 dark:text-sky-400 ticker-num">{data.totalDue}</div>
              <div className="text-xs text-foreground/80 dark:text-foreground/70 font-medium">На повторение</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Daily goal widget */}
      <DailyGoalWidget stats={stats} />

      {/* Daily Challenge — 5 вопросов каждый день */}
      <DailyChallenge onStartTicket={onStartTicket} />

      {/* Activity heatmap (last 14 days line chart) */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Calendar className="w-5 h-5 text-emerald-500" />
            Активность за 14 дней
          </CardTitle>
          <CardDescription>Количество вопросов, изученных в каждый день</CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={activityChartConfig} className="h-[180px] w-full">
            <LineChart data={data.last14Days} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} fontSize={11} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={11} width={32} />
              <ChartTooltip content={<ChartTooltipContent label="Активность" />} />
              <Line
                type="stepAfter"
                dataKey="studied"
                stroke="var(--color-studied)"
                strokeWidth={3}
                dot={{ fill: 'var(--color-studied)', r: 5 }}
                activeDot={{ r: 7 }}
              />
            </LineChart>
          </ChartContainer>
          <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
            <span>Всего дней с занятиями: <strong className="text-foreground">{data.last14Days.filter(d => d.studied > 0).length}</strong> из 14</span>
            <span>Всего дней активности: <strong className="text-foreground">{stats!.studiedDates.length}</strong></span>
          </div>
        </CardContent>
      </Card>

      {/* GitHub-style heatmap: 12 weeks grid */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Flame className="w-5 h-5 text-orange-500" />
            Карта активности (12 недель)
          </CardTitle>
          <CardDescription>
            Каждая ячейка — один день. Цвет зависит от количества изученных вопросов.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto pb-2">
            <div className="inline-flex flex-col gap-1 min-w-max">
              {/* Дни недели (метки слева) */}
              <div className="flex gap-1">
                <div className="w-8 text-[10px] text-muted-foreground text-right pr-1 leading-3">Пн</div>
                {data.heatmapWeeksData.map((week, wi) => (
                  <div key={`wh-${wi}`} className="w-3.5" />
                ))}
              </div>
              {/* Сетка: ряды = дни недели (Пн..Вс), колонки = недели */}
              <div className="flex gap-1">
                <div className="flex flex-col gap-1 w-8">
                  {['Пн', '', 'Ср', '', 'Пт', '', 'Вс'].map((d, i) => (
                    <div key={i} className="h-3.5 text-[10px] text-muted-foreground text-right pr-1 leading-3">
                      {d}
                    </div>
                  ))}
                </div>
                {data.heatmapWeeksData.map((week, wi) => (
                  <div key={`w-${wi}`} className="flex flex-col gap-1">
                    {week.map((cell, di) => {
                      // Пропускаем будущие ячейки
                      if (cell.isFuture) {
                        return <div key={`c-${wi}-${di}`} className="w-3.5 h-3.5 rounded-[3px] bg-transparent" />
                      }
                      // Интенсивность цвета: 0 = пусто, 1-3 = light, 4-9 = medium, 10+ = dark
                      const intensity = cell.count === 0 ? 0
                        : cell.count <= 3 ? 1
                        : cell.count <= 9 ? 2
                        : cell.count <= 20 ? 3
                        : 4
                      const colorClasses = [
                        'bg-muted/60 border border-border/50',
                        'bg-emerald-200 dark:bg-emerald-900/40',
                        'bg-emerald-400 dark:bg-emerald-700/70',
                        'bg-emerald-500 dark:bg-emerald-600',
                        'bg-emerald-600 dark:bg-emerald-500',
                      ]
                      const title = `${cell.dayLabel}: ${cell.count} вопр.`
                      return (
                        <button
                          key={`c-${wi}-${di}`}
                          type="button"
                          className={`w-3.5 h-3.5 rounded-[3px] transition-all hover:ring-2 hover:ring-emerald-500/40 hover:ring-offset-1 hover:ring-offset-background hover:scale-110 cursor-pointer ${colorClasses[intensity]}`}
                          title={title}
                          aria-label={title}
                          onClick={() => setHeatmapDay({ date: cell.date, label: cell.dayLabel, count: cell.count })}
                        />
                      )
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
          {/* Легенда интенсивности */}
          <div className="mt-4 flex items-center justify-between gap-2 text-xs text-muted-foreground flex-wrap">
            <div className="flex items-center gap-2">
              <span>Меньше</span>
              <div className="flex gap-1">
                <div className="w-3 h-3 rounded-[3px] bg-muted/60 border border-border/50" />
                <div className="w-3 h-3 rounded-[3px] bg-emerald-200 dark:bg-emerald-900/40" />
                <div className="w-3 h-3 rounded-[3px] bg-emerald-400 dark:bg-emerald-700/70" />
                <div className="w-3 h-3 rounded-[3px] bg-emerald-500 dark:bg-emerald-600" />
                <div className="w-3 h-3 rounded-[3px] bg-emerald-600 dark:bg-emerald-500" />
              </div>
              <span>Больше</span>
            </div>
            <div className="flex items-center gap-4">
              <span>Активных дней: <strong className="text-foreground">{data.activeHeatmapDays}</strong> / 84</span>
              <span>Всего вопросов: <strong className="text-foreground">{data.totalHeatmapQuestions}</strong></span>
            </div>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground/80">
            Нажмите на любую ячейку, чтобы увидеть детали активности в этот день.
          </p>
        </CardContent>
      </Card>

      {/* Heatmap day detail modal */}
      <HeatmapDayDialog
        day={heatmapDay}
        progress={progress}
        onClose={() => setHeatmapDay(null)}
      />

      {/* Section progress bar chart */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <BookOpen className="w-5 h-5 text-violet-500" />
            Прогресс по разделам
          </CardTitle>
          <CardDescription>Сколько билетов изучено в каждом из 14 разделов</CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={sectionChartConfig} className="h-[320px] w-full">
            <BarChart data={data.sectionStats} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="section" tickLine={false} axisLine={false} tickMargin={8} fontSize={10} angle={-35} textAnchor="end" height={60} interval={0} />
              <YAxis tickLine={false} axisLine={false} fontSize={11} />
              <ChartTooltip content={<ChartTooltipContent label="Раздел" />} />
              <Bar dataKey="learned" fill="var(--color-learned)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ChartContainer>
          <div className="mt-4 grid grid-cols-2 md:grid-cols-3 gap-2">
            {data.sectionStats.map(s => (
              <div key={s.sectionId} className="flex items-center gap-2 text-xs p-2 rounded-md border bg-card/50">
                <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: s.fill }} />
                <span className="font-medium truncate flex-1">{s.section}</span>
                <span className="tabular-nums text-muted-foreground">{s.learned}/{s.total}</span>
                <Badge variant="outline" className="text-[10px]">{s.percent}%</Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 3 рейтинговых диаграммы разделов */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 1. Топ разделов по сложности (процент ошибок, по убыванию) */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Flame className="w-5 h-5 text-red-500" />
              Сложность разделов
            </CardTitle>
            <CardDescription>Процент ошибок по разделам (по убыванию)</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={{}} className="h-[280px] w-full">
              <BarChart data={data.difficultyRanking} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} tickLine={false} axisLine={false} fontSize={10} unit="%" />
                <YAxis type="category" dataKey="section" tickLine={false} axisLine={false} fontSize={10} width={70} interval={0} />
                <ChartTooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null
                    const d = payload[0].payload
                    return (
                      <div className="rounded-lg border bg-background p-2 shadow-md text-xs">
                        <div className="font-medium">{d.section}</div>
                        <div className="text-red-600">Ошибок: {d.errorRate}% ({d.wrongAnswers}/{d.totalAnswers})</div>
                        <div className="text-muted-foreground">Вопросов: {d.total}</div>
                      </div>
                    )
                  }}
                />
                <Bar dataKey="errorRate" radius={[0, 4, 4, 0]}>
                  {data.difficultyRanking.map((entry, idx) => (
                    <Cell key={`d-${idx}`} fill={entry.errorRate >= 50 ? '#ef4444' : entry.errorRate >= 25 ? '#f59e0b' : '#10b981'} />
                  ))}
                </Bar>
              </BarChart>
            </ChartContainer>
            <div className="mt-3 space-y-1 max-h-[140px] overflow-y-auto pr-1">
              {data.difficultyRanking.slice(0, 7).map((s, idx) => (
                <div key={s.sectionId} className="flex items-center justify-between text-xs gap-2">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className={`flex-shrink-0 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold ${idx < 3 ? 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400' : 'bg-muted text-muted-foreground'}`}>
                      {idx + 1}
                    </span>
                    <span className="truncate">{s.section}</span>
                  </span>
                  <span className={`tabular-nums font-medium flex-shrink-0 ${s.errorRate >= 50 ? 'text-red-600' : s.errorRate >= 25 ? 'text-amber-600' : 'text-emerald-600'}`}>
                    {s.errorRate}%
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* 2. Топ разделов по количеству вопросов (по убыванию) */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <BarChart3 className="w-5 h-5 text-sky-500" />
              Вопросов в разделе
            </CardTitle>
            <CardDescription>Количество билетов в каждом разделе (по убыванию)</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={{}} className="h-[280px] w-full">
              <BarChart data={data.questionCountRanking} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" tickLine={false} axisLine={false} fontSize={10} />
                <YAxis type="category" dataKey="section" tickLine={false} axisLine={false} fontSize={10} width={70} interval={0} />
                <ChartTooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null
                    const d = payload[0].payload
                    return (
                      <div className="rounded-lg border bg-background p-2 shadow-md text-xs">
                        <div className="font-medium">{d.section}</div>
                        <div className="text-sky-600">Вопросов: {d.total}</div>
                        <div className="text-muted-foreground">Изучено: {d.learned} ({d.percent}%)</div>
                      </div>
                    )
                  }}
                />
                <Bar dataKey="total" radius={[0, 4, 4, 0]}>
                  {data.questionCountRanking.map((entry, idx) => (
                    <Cell key={`q-${idx}`} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ChartContainer>
            <div className="mt-3 space-y-1 max-h-[140px] overflow-y-auto pr-1">
              {data.questionCountRanking.slice(0, 7).map((s, idx) => (
                <div key={s.sectionId} className="flex items-center justify-between text-xs gap-2">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className={`flex-shrink-0 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold ${idx < 3 ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/40 dark:text-sky-400' : 'bg-muted text-muted-foreground'}`}>
                      {idx + 1}
                    </span>
                    <span className="truncate">{s.section}</span>
                  </span>
                  <span className="tabular-nums font-medium text-sky-600 flex-shrink-0">{s.total}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* 3. Топ разделов по соотношению сложность/меньше вопросов */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Gauge className="w-5 h-5 text-violet-500" />
              Приоритет отработки
            </CardTitle>
            <CardDescription>Сложность ÷ кол-во вопросов (по убыванию)</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={{}} className="h-[280px] w-full">
              <BarChart data={data.efficiencyRanking} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" tickLine={false} axisLine={false} fontSize={10} />
                <YAxis type="category" dataKey="section" tickLine={false} axisLine={false} fontSize={10} width={70} interval={0} />
                <ChartTooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null
                    const d = payload[0].payload
                    return (
                      <div className="rounded-lg border bg-background p-2 shadow-md text-xs">
                        <div className="font-medium">{d.section}</div>
                        <div className="text-violet-600">Индекс: {d.difficultyPerQuestion}</div>
                        <div className="text-muted-foreground">Ошибок: {d.errorRate}% · Вопросов: {d.total}</div>
                        <div className="text-[10px] text-muted-foreground mt-0.5">Формула: {d.errorRate}% / {d.total}</div>
                      </div>
                    )
                  }}
                />
                <Bar dataKey="difficultyPerQuestion" radius={[0, 4, 4, 0]}>
                  {data.efficiencyRanking.map((entry, idx) => (
                    <Cell key={`e-${idx}`} fill={idx < 3 ? '#8b5cf6' : '#a78bfa'} />
                  ))}
                </Bar>
              </BarChart>
            </ChartContainer>
            <div className="mt-3 space-y-1 max-h-[140px] overflow-y-auto pr-1">
              {data.efficiencyRanking.slice(0, 7).map((s, idx) => (
                <div key={s.sectionId} className="flex items-center justify-between text-xs gap-2">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className={`flex-shrink-0 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold ${idx < 3 ? 'bg-violet-100 text-violet-700 dark:bg-violet-950/40 dark:text-violet-400' : 'bg-muted text-muted-foreground'}`}>
                      {idx + 1}
                    </span>
                    <span className="truncate">{s.section}</span>
                  </span>
                  <span className="tabular-nums font-medium text-violet-600 flex-shrink-0">{s.difficultyPerQuestion}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Two-column: Ticket types + Achievements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Ticket types pie chart */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Target className="w-5 h-5 text-rose-500" />
              Типы вопросов в базе
            </CardTitle>
            <CardDescription>Распределение {TICKETS.length} билетов по типам ответов</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={{}} className="h-[260px] w-full">
              <PieChart>
                <ChartTooltip content={<ChartTooltipContent nameKey="name" />} />
                <Pie
                  data={data.typeData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={90}
                  innerRadius={45}
                  paddingAngle={2}
                >
                  {data.typeData.map((entry, idx) => (
                    <Cell key={`cell-${idx}`} fill={SECTION_COLORS[idx % SECTION_COLORS.length]} />
                  ))}
                </Pie>
              </PieChart>
            </ChartContainer>
            <div className="mt-3 space-y-1.5">
              {data.typeData.map((t, idx) => (
                <div key={t.key} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: SECTION_COLORS[idx % SECTION_COLORS.length] }} />
                    <span className="truncate">{t.name}</span>
                  </div>
                  <span className="tabular-nums text-muted-foreground ml-2">{t.value}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Achievements */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Trophy className="w-5 h-5 text-amber-500" />
                  Достижения
                  {data.achievements.some((a) => a.isNew) && (
                    <Badge className="ml-2 bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 hover:bg-emerald-200 text-[10px]">
                      <Sparkles className="w-3 h-3 mr-1" />
                      новые!
                    </Badge>
                  )}
                </CardTitle>
                <CardDescription>
                  Открыто {data.unlockedCount} из {data.achievements.length}
                </CardDescription>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setGalleryOpen(true)}
                className="flex-shrink-0 text-xs"
                title="Открыть галерею достижений"
              >
                <LayoutGrid className="w-3.5 h-3.5 mr-1" />
                <span className="hidden sm:inline">Галерея</span>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {data.achievements.map((a, i) => {
                const Icon = a.icon
                // Вычисляем прогресс для мини-бара
                const ctx = data.achievementContext
                let progressInfo: { current: number; target: number; percent: number } | null = null
                if (ctx) {
                  if (a.id === 'first-step') progressInfo = { current: Math.min(ctx.totalReviewed, 1), target: 1, percent: Math.min(100, (ctx.totalReviewed / 1) * 100) }
                  else if (a.id === 'ten-questions') progressInfo = { current: Math.min(ctx.totalReviewed, 10), target: 10, percent: Math.min(100, (ctx.totalReviewed / 10) * 100) }
                  else if (a.id === 'fifty-questions') progressInfo = { current: Math.min(ctx.totalReviewed, 50), target: 50, percent: Math.min(100, (ctx.totalReviewed / 50) * 100) }
                  else if (a.id === 'hundred-questions') progressInfo = { current: Math.min(ctx.totalReviewed, 100), target: 100, percent: Math.min(100, (ctx.totalReviewed / 100) * 100) }
                  else if (a.id === 'level-5') progressInfo = { current: Math.min(ctx.level, 5), target: 5, percent: Math.min(100, (ctx.level / 5) * 100) }
                  else if (a.id === 'level-10') progressInfo = { current: Math.min(ctx.level, 10), target: 10, percent: Math.min(100, (ctx.level / 10) * 100) }
                  else if (a.id === 'streak-3') progressInfo = { current: Math.min(ctx.streak, 3), target: 3, percent: Math.min(100, (ctx.streak / 3) * 100) }
                  else if (a.id === 'streak-7') progressInfo = { current: Math.min(ctx.streak, 7), target: 7, percent: Math.min(100, (ctx.streak / 7) * 100) }
                  else if (a.id === 'streak-30') progressInfo = { current: Math.min(ctx.streak, 30), target: 30, percent: Math.min(100, (ctx.streak / 30) * 100) }
                  else if (a.id === 'learned-100') progressInfo = { current: Math.min(ctx.totalLearned, 100), target: 100, percent: Math.min(100, (ctx.totalLearned / 100) * 100) }
                  else if (a.id === 'learned-half') progressInfo = { current: Math.min(ctx.totalLearned, 390), target: 390, percent: Math.min(100, (ctx.totalLearned / 390) * 100) }
                  else if (a.id === 'all-learned') progressInfo = { current: Math.min(ctx.totalLearned, 780), target: 780, percent: Math.min(100, (ctx.totalLearned / 780) * 100) }
                  else if (a.id === 'quiz-perfect') progressInfo = { current: Math.min(ctx.quizzesCompleted, 1), target: 1, percent: Math.min(100, (ctx.quizzesCompleted / 1) * 100) }
                  else if (a.id === 'daily-goal-7') progressInfo = { current: Math.min(ctx.dailyGoalStreak, 7), target: 7, percent: Math.min(100, (ctx.dailyGoalStreak / 7) * 100) }
                }
                return (
                  <button
                    key={a.id}
                    onClick={() => setSelectedAchievement(a.id)}
                    className={`relative p-3 rounded-lg border text-center transition-all card-hover-lift stagger-item achievement-card-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
                      a.unlocked
                        ? a.isNew
                          ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 dark:border-emerald-700 achievement-shine'
                          : 'border-amber-200 bg-amber-50 dark:bg-amber-950/20 dark:border-amber-800 achievement-shine'
                        : 'border-border bg-muted/30 hover:bg-muted/60 hover:border-violet-300'
                    } ${!a.unlocked ? 'opacity-80' : ''}`}
                    style={{ animationDelay: `${i * 30}ms` }}
                    title={a.unlocked ? `${a.title} — нажмите для деталей` : `Заблокировано: ${a.desc} — нажмите для прогресса`}
                  >
                    {a.isNew && (
                      <span className="absolute -top-1.5 -right-1.5 bg-emerald-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full shadow-sm">
                        NEW
                      </span>
                    )}
                    <Icon className={`w-7 h-7 mx-auto mb-1.5 ${a.unlocked ? a.color : 'text-muted-foreground'}`} />
                    <div className="text-xs font-medium leading-tight">{a.title}</div>
                    <div className="text-[10px] text-muted-foreground mt-0.5 leading-tight line-clamp-2">{a.desc}</div>
                    {/* Мини-прогресс-бар */}
                    {progressInfo && !a.unlocked && (
                      <div className="mt-2">
                        <div className="h-1 w-full overflow-hidden rounded-full bg-muted-foreground/15">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-500 transition-all duration-500"
                            style={{ width: `${progressInfo.percent}%` }}
                          />
                        </div>
                        <div className="text-[9px] text-muted-foreground mt-0.5 tabular-nums">
                          {progressInfo.current}/{progressInfo.target}
                        </div>
                      </div>
                    )}
                    {a.unlocked && (
                      <div className="mt-2 text-[9px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center justify-center gap-0.5">
                        <CheckCircle2 className="w-2.5 h-2.5" />
                        открыто
                      </div>
                    )}
                  </button>
                )
              })}
            </div>
            <p className="mt-3 text-[11px] text-muted-foreground text-center">
              Нажмите на достижение, чтобы увидеть детали и прогресс.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Quick stats row */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Card className="stat-card-hover overflow-hidden">
          <CardContent className="pt-5 pb-5 text-center relative">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-400 to-yellow-500" />
            <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-950/40 mb-2">
              <Star className="w-5 h-5 text-amber-500" />
            </div>
            <div className="text-2xl font-bold tabular-nums">{favoritesCount}</div>
            <div className="text-xs text-muted-foreground">в избранном</div>
          </CardContent>
        </Card>
        <Card className="stat-card-hover overflow-hidden">
          <CardContent className="pt-5 pb-5 text-center relative">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-rose-400 to-red-500" />
            <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-rose-100 dark:bg-rose-950/40 mb-2">
              <AlertCircle className="w-5 h-5 text-red-500" />
            </div>
            <div className="text-2xl font-bold tabular-nums">{mistakesCount}</div>
            <div className="text-xs text-muted-foreground">в работе над ошибками</div>
          </CardContent>
        </Card>
        <Card className="stat-card-hover overflow-hidden">
          <CardContent className="pt-5 pb-5 text-center relative">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-400 to-teal-500" />
            <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-950/40 mb-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
            </div>
            <div className="text-2xl font-bold tabular-nums">{data.totalReviewed}</div>
            <div className="text-xs text-muted-foreground">всего попыток</div>
          </CardContent>
        </Card>
        <Card className="stat-card-hover overflow-hidden">
          <CardContent className="pt-5 pb-5 text-center relative">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-sky-400 to-cyan-500" />
            <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-sky-100 dark:bg-sky-950/40 mb-2">
              <Clock className="w-5 h-5 text-sky-500" />
            </div>
            <div className="text-2xl font-bold tabular-nums">{stats!.studiedDates.length}</div>
            <div className="text-xs text-muted-foreground">дней с занятиями</div>
          </CardContent>
        </Card>
        <Card className="stat-card-hover overflow-hidden">
          <CardContent className="pt-5 pb-5 text-center relative">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-cyan-400 to-blue-500" />
            <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-cyan-100 dark:bg-cyan-950/40 mb-2">
              <Snowflake className="w-5 h-5 text-cyan-500 ice-shimmer" />
            </div>
            <div className="text-2xl font-bold tabular-nums">
              {freezeSummary.available}
              <span className="text-sm text-muted-foreground">/{freezeSummary.max}</span>
            </div>
            <div className="text-xs text-muted-foreground">заморозок серии</div>
          </CardContent>
        </Card>
      </div>

      {/* Achievement detail modal */}
      <AchievementDetailDialog
        achievementId={selectedAchievement}
        context={data.achievementContext}
        onOpenChange={(open) => {
          if (!open) setSelectedAchievement(null)
        }}
      />

      {/* Achievement Gallery — полноэкранная галерея с фильтрами */}
      <AchievementGallery
        open={galleryOpen}
        onOpenChange={setGalleryOpen}
        context={data.achievementContext as AchievementContext | null}
      />
    </div>
  )
}

/**
 * Модальное окно с деталями активности за выбранный день heatmap.
 * Показывает список билетов, которые изучались в этот день (по lastReviewed).
 */
function HeatmapDayDialog({
  day,
  progress,
  onClose,
}: {
  day: { date: string; label: string; count: number } | null
  progress: Progress | null
  onClose: () => void
}) {
  // Находим билеты, отвеченные в этот день (по дате lastReviewed)
  const ticketsToday = useMemo(() => {
    if (!day || !progress) return []
    // Парсим ISO-дату дня как локальную (без timezone-сдвига)
    const [yyyy, mm, dd] = day.date.split('-').map(Number)
    const start = new Date(yyyy, mm - 1, dd, 0, 0, 0, 0).getTime()
    const end = start + 24 * 60 * 60 * 1000 - 1
    return Object.values(progress.cards)
      .filter(c => c.lastReviewed !== null && c.lastReviewed >= start && c.lastReviewed <= end)
      .sort((a, b) => (b.lastReviewed ?? 0) - (a.lastReviewed ?? 0))
      .map(c => {
        const ticket = TICKETS.find(t => t.id === c.id)
        const section = ticket ? SECTIONS.find(s => s.id === ticket.section) : null
        return { card: c, ticket, section }
      })
      .filter(item => item.ticket)
  }, [day, progress])

  return (
    <Dialog open={day !== null} onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-emerald-500" />
            {day ? day.label : ''}
          </DialogTitle>
          <DialogDescription>
            {day && (
              <>
                Изучено <strong className="text-foreground">{day.count}</strong>{' '}
                {day.count === 1 ? 'билет' : day.count >= 2 && day.count <= 4 ? 'билета' : 'билетов'} в этот день.
                {' '}Записано в карточки: <strong className="text-foreground">{ticketsToday.length}</strong>.
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="mt-2 max-h-[60vh] overflow-y-auto pr-1">
          {day && day.count === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              В этот день вы не занимались.
              <br />
              Откройте вкладку «Тест» и ответьте на несколько вопросов!
            </div>
          ) : ticketsToday.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              За этот день не найдено карточек с историей ответов.
              <br />
              <span className="text-xs">
                (Возможно, данные были синхронизированы с другого устройства без истории отзывов.)
              </span>
            </div>
          ) : (
            <div className="space-y-2">
              {ticketsToday.map((item, idx) => {
                const acc = item.card.totalReviews > 0
                  ? Math.round((item.card.correctReviews / item.card.totalReviews) * 100)
                  : 100
                return (
                  <div
                    key={item.card.id}
                    className="flex items-start gap-2 p-2 rounded-md border bg-card/40 hover:bg-card transition-colors"
                  >
                    <div className="flex-shrink-0 w-6 h-6 rounded bg-muted text-muted-foreground text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {idx + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                        {item.section && (
                          <Badge className={`${item.section.color} text-[10px] py-0`}>
                            {item.section.short}
                          </Badge>
                        )}
                        {item.ticket && (
                          <span className="text-[10px] text-muted-foreground">
                            №{item.ticket.number}
                          </span>
                        )}
                        <Badge
                          variant="outline"
                          className={`text-[10px] py-0 ml-auto ${
                            acc < 50 ? 'border-rose-300 text-rose-700 dark:text-rose-400'
                            : 'border-emerald-300 text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {acc}%
                        </Badge>
                      </div>
                      {item.ticket && (
                        <div className="text-xs leading-snug line-clamp-2">
                          {item.ticket.question}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
