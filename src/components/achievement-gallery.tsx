'use client'

/**
 * Achievement Gallery — модальное окно со всеми достижениями.
 *
 * Возможности:
 *  - Фильтры: Все / Открытые / Заблокированные / Новые
 *  - Поиск по названию и описанию
 *  - Сетка карточек с прогресс-баром для заблокированных
 *  - Сводка вверху: открыто X из Y, общий прогресс
 *  - Сортировка: по дате открытия / по алфавиту / по близости к открытию
 *  - Клик по карточке открывает AchievementDetailDialog
 */

import { useMemo, useState, useEffect } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Trophy, Search, Star, CheckCircle2, Zap, Award, Crown, Flame, Calendar,
  BookOpen, Target, Sparkles, Lock, Check, TrendingUp, Filter, X,
} from 'lucide-react'
import {
  ACHIEVEMENTS, loadUnlockedAchievements, loadUnlockDates,
  type AchievementId, type AchievementContext,
} from '@/lib/achievements'
import { AchievementDetailDialog } from '@/components/achievement-detail-dialog'

type FilterKey = 'all' | 'unlocked' | 'locked' | 'new'
type SortKey = 'date' | 'alpha' | 'progress'

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Star, CheckCircle2, Zap, Trophy, Award, Crown, Flame, Calendar, BookOpen, Target, Sparkles,
}

const COLOR_MAP: Record<string, string> = {
  'text-amber-500': 'text-amber-500',
  'text-emerald-500': 'text-emerald-500',
  'text-sky-500': 'text-sky-500',
  'text-orange-500': 'text-orange-500',
  'text-violet-500': 'text-violet-500',
  'text-fuchsia-500': 'text-fuchsia-500',
  'text-red-500': 'text-red-500',
  'text-rose-500': 'text-rose-500',
  'text-teal-500': 'text-teal-500',
  'text-indigo-500': 'text-indigo-500',
  'text-yellow-500': 'text-yellow-500',
}

/** Tier по сложности достижения (для подсветки карточки). */
function getTier(id: AchievementId): 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' {
  const targets: Record<AchievementId, number> = {
    'first-step': 1, 'ten-questions': 10, 'fifty-questions': 50, 'hundred-questions': 100,
    'level-5': 5, 'level-10': 10, 'streak-3': 3, 'streak-7': 7, 'streak-30': 30,
    'learned-100': 100, 'learned-half': 390, 'all-learned': 780,
    'quiz-perfect': 1, 'daily-goal-7': 7,
  }
  const t = targets[id] || 1
  if (t <= 10) return 'bronze'
  if (t <= 50) return 'silver'
  if (t <= 100) return 'gold'
  if (t <= 390) return 'platinum'
  return 'diamond'
}

function formatRussianDate(iso: string): string {
  try {
    const d = new Date(iso)
    return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
  } catch {
    return iso
  }
}

export function AchievementGallery({
  open,
  onOpenChange,
  context,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  context: AchievementContext | null
}) {
  const [filter, setFilter] = useState<FilterKey>('all')
  const [sort, setSort] = useState<SortKey>('date')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<AchievementId | null>(null)
  const [unlockedSet, setUnlockedSet] = useState<Set<AchievementId>>(new Set())
  const [unlockDates, setUnlockDates] = useState<Record<string, string>>({})
  const [seenSet, setSeenSet] = useState<Set<AchievementId>>(new Set())

  // При открытии галереи загружаем актуальные множества.
  useEffect(() => {
    if (!open) return
    setUnlockedSet(loadUnlockedAchievements())
    setUnlockDates(loadUnlockDates())
    // seenSet — загрузим из localStorage (импортируем тут, чтобы не дублировать)
    try {
      const raw = localStorage.getItem('1c-pro-achievements-seen-v1')
      if (raw) setSeenSet(new Set(JSON.parse(raw) as AchievementId[]))
      else setSeenSet(new Set())
    } catch {
      setSeenSet(new Set())
    }
    // Помечаем все как увиденные при открытии галереи
    setTimeout(() => {
      try {
        const unlocked = loadUnlockedAchievements()
        localStorage.setItem('1c-pro-achievements-seen-v1', JSON.stringify(Array.from(unlocked)))
      } catch { /* ignore */ }
    }, 1500)
  }, [open])

  const enriched = useMemo(() => {
    return ACHIEVEMENTS.map((a) => {
      const unlocked = context ? a.check(context) : unlockedSet.has(a.id)
      const progress = context && a.progress ? a.progress(context) : null
      const percent = progress ? Math.min(100, (progress.current / progress.target) * 100) : 0
      const date = unlockDates[a.id]
      const isNew = unlocked && !seenSet.has(a.id)
      const tier = getTier(a.id)
      return {
        ...a,
        unlocked,
        progress,
        percent,
        date,
        isNew,
        tier,
        Icon: ICON_MAP[a.icon] || Star,
        color: COLOR_MAP[a.color] || 'text-violet-500',
      }
    })
  }, [context, unlockedSet, unlockDates, seenSet])

  const filtered = useMemo(() => {
    let list = enriched.slice()
    if (filter === 'unlocked') list = list.filter((a) => a.unlocked)
    else if (filter === 'locked') list = list.filter((a) => !a.unlocked)
    else if (filter === 'new') list = list.filter((a) => a.isNew)
    if (search.trim()) {
      const q = search.toLowerCase().trim()
      list = list.filter((a) =>
        a.title.toLowerCase().includes(q) || a.desc.toLowerCase().includes(q),
      )
    }
    list.sort((a, b) => {
      if (sort === 'alpha') return a.title.localeCompare(b.title, 'ru')
      if (sort === 'progress') return b.percent - a.percent
      // date: открытые сверху по дате, затем заблокированные по близости
      if (a.unlocked && b.unlocked) {
        const da = a.date ? new Date(a.date).getTime() : 0
        const db = b.date ? new Date(b.date).getTime() : 0
        return db - da
      }
      if (a.unlocked) return -1
      if (b.unlocked) return 1
      return b.percent - a.percent
    })
    return list
  }, [enriched, filter, search, sort])

  const unlockedCount = enriched.filter((a) => a.unlocked).length
  const newCount = enriched.filter((a) => a.isNew).length
  const overallPercent = Math.round((unlockedCount / ACHIEVEMENTS.length) * 100)

  const filterButtons: { key: FilterKey; label: string; count: number }[] = [
    { key: 'all', label: 'Все', count: enriched.length },
    { key: 'unlocked', label: 'Открытые', count: unlockedCount },
    { key: 'locked', label: 'Закрытые', count: enriched.length - unlockedCount },
    { key: 'new', label: 'Новые', count: newCount },
  ]

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
          <DialogHeader className="flex-shrink-0">
            <DialogTitle className="flex items-center gap-2 text-xl">
              <div className="bg-gradient-to-br from-amber-400 to-yellow-500 text-white rounded-xl p-1.5 shadow-sm">
                <Trophy className="w-5 h-5" />
              </div>
              Галерея достижений
            </DialogTitle>
            <DialogDescription>
              Открыто <strong className="text-foreground">{unlockedCount}</strong> из{' '}
              <strong className="text-foreground">{ACHIEVEMENTS.length}</strong> ·{' '}
              {overallPercent}% завершено
            </DialogDescription>
          </DialogHeader>

          {/* Сводка прогресса */}
          <div className="relative h-3 w-full overflow-hidden rounded-full bg-violet-100 dark:bg-violet-950/40 progress-track-bright flex-shrink-0">
            <div
              className="h-full rounded-full progress-fill-glow transition-all duration-700"
              style={{ width: `${overallPercent}%` }}
            />
          </div>

          {/* Поиск + фильтры */}
          <div className="space-y-3 flex-shrink-0">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Поиск по названию или описанию…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10 pr-10 h-10 bg-background/60"
              />
              {search && (
                <button
                  onClick={() => setSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  aria-label="Очистить"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 text-xs text-muted-foreground mr-1">
                <Filter className="w-3 h-3" />
                <span>Фильтр:</span>
              </div>
              {filterButtons.map((b) => (
                <button
                  key={b.key}
                  onClick={() => setFilter(b.key)}
                  className={`action-chip transition-colors ${
                    filter === b.key
                      ? 'bg-violet-100 dark:bg-violet-950/40 border-violet-300 dark:border-violet-700 text-violet-700 dark:text-violet-300'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {b.label}
                  <span className="ml-1 tabular-nums text-[10px] opacity-70">{b.count}</span>
                  {b.key === 'new' && b.count > 0 && (
                    <span className="ml-1 w-1.5 h-1.5 rounded-full bg-emerald-500 live-dot" />
                  )}
                </button>
              ))}
              <div className="flex-1" />
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <span>Сорт.:</span>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SortKey)}
                  className="bg-background border border-border rounded-md px-2 py-1 text-xs focus-ring"
                  aria-label="Сортировка"
                >
                  <option value="date">по дате открытия</option>
                  <option value="alpha">по алфавиту</option>
                  <option value="progress">по близости</option>
                </select>
              </div>
            </div>
          </div>

          {/* Сетка достижений */}
          <div className="flex-1 overflow-y-auto palette-scroll pr-1 -mr-1 min-h-[300px]">
            {filtered.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <Search className="w-10 h-10 mx-auto mb-3 opacity-30" />
                <p>Ничего не найдено по запросу «{search}»</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 pb-2">
                {filtered.map((a, i) => {
                  const tierClass = `tier-${a.tier}`
                  return (
                    <button
                      key={a.id}
                      onClick={() => setSelectedId(a.id)}
                      style={{ animationDelay: `${i * 25}ms` }}
                      className={`relative p-4 rounded-xl border text-left transition-all stagger-item focus-ring ${
                        a.unlocked
                          ? `gallery-card-unlocked border-violet-200 dark:border-violet-800`
                          : 'gallery-card-locked border-border'
                      }`}
                      title={a.unlocked ? `${a.title} — открыто ${a.date ? formatRussianDate(a.date) : ''}` : `Заблокировано: ${a.desc}`}
                    >
                      {a.isNew && (
                        <span className="absolute -top-1.5 -right-1.5 bg-emerald-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full shadow-sm z-10 flex items-center gap-0.5">
                          <Sparkles className="w-2.5 h-2.5" />
                          NEW
                        </span>
                      )}
                      {/* Иконка в круге с tier-цветом */}
                      <div className="flex items-center justify-between mb-2">
                        <div className={`relative w-11 h-11 rounded-full flex items-center justify-center ${
                          a.unlocked
                            ? `${tierClass} text-white shadow-md`
                            : 'bg-muted text-muted-foreground'
                        }`}>
                          {a.unlocked ? (
                            <a.Icon className="w-5 h-5" />
                          ) : (
                            <Lock className="w-4 h-4" />
                          )}
                          {a.unlocked && (
                            <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white dark:border-zinc-900 flex items-center justify-center">
                              <Check className="w-2.5 h-2.5 text-white" />
                            </span>
                          )}
                        </div>
                        {a.unlocked && a.date && (
                          <span className="text-[9px] text-muted-foreground text-right leading-tight">
                            {formatRussianDate(a.date).split(' ').slice(0, 2).join(' ')}
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-semibold leading-tight mb-1">{a.title}</div>
                      <div className="text-[11px] text-muted-foreground leading-snug line-clamp-3 mb-2">
                        {a.desc}
                      </div>
                      {/* Прогресс-бар */}
                      {a.progress && (
                        <div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted-foreground/15">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                a.unlocked
                                  ? 'bg-gradient-to-r from-emerald-400 to-emerald-600'
                                  : 'bg-gradient-to-r from-violet-400 to-fuchsia-500'
                              }`}
                              style={{ width: `${a.percent}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between mt-1 text-[9px] tabular-nums">
                            <span className={a.unlocked ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-muted-foreground'}>
                              {a.progress.current} / {a.progress.target}
                            </span>
                            <span className="text-muted-foreground">{Math.round(a.percent)}%</span>
                          </div>
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* Footer summary */}
          <div className="flex items-center justify-between gap-2 pt-3 border-t flex-shrink-0">
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Trophy className="w-3.5 h-3.5 text-amber-500" />
                {unlockedCount} открыто
              </span>
              <span className="flex items-center gap-1">
                <Lock className="w-3.5 h-3.5" />
                {ACHIEVEMENTS.length - unlockedCount} осталось
              </span>
              {newCount > 0 && (
                <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <Sparkles className="w-3.5 h-3.5" />
                  {newCount} новых
                </span>
              )}
            </div>
            <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
              Закрыть
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AchievementDetailDialog
        achievementId={selectedId}
        context={context}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null)
        }}
      />
    </>
  )
}
