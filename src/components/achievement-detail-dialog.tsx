'use client'

import { useMemo } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'
import { Badge } from '@/components/ui/badge'
import { Calendar, Lock, CheckCircle2, Sparkles, Star, Zap, Trophy, Award, Flame, BookOpen, Target } from 'lucide-react'
import {
  ACHIEVEMENTS,
  loadUnlockDates,
  type AchievementContext,
  type AchievementId,
} from '@/lib/achievements'

type AchievementDetailDialogProps = {
  achievementId: AchievementId | null
  context: AchievementContext | null
  onOpenChange: (open: boolean) => void
}

/**
 * Модальное окно с детальной информацией о достижении:
 * - Иконка, заголовок, описание
 * - Статус: открыто / заблокировано
 * - Дата открытия (если применимо)
 * - Прогресс к достижению: current/target с прогресс-баром
 * - Подсказка, что делать дальше
 */
export function AchievementDetailDialog({
  achievementId,
  context,
  onOpenChange,
}: AchievementDetailDialogProps) {
  const open = achievementId !== null

  const detail = useMemo(() => {
    if (!achievementId) return null
    const a = ACHIEVEMENTS.find((x) => x.id === achievementId)
    if (!a) return null
    const dates = loadUnlockDates()
    const unlockDate = dates[achievementId]
    const isUnlocked = !!unlockDate
    const progress = context && a.progress ? a.progress(context) : null
    return { achievement: a, unlockDate, isUnlocked, progress }
  }, [achievementId, context])

  if (!detail) {
    return <Dialog open={open} onOpenChange={onOpenChange}>{null}</Dialog>
  }

  const { achievement, unlockDate, isUnlocked, progress } = detail
  const percent = progress
    ? Math.min(100, Math.round((progress.current / progress.target) * 100))
    : isUnlocked
      ? 100
      : 0

  // Готовим человеко-читаемую дату
  const formattedDate = unlockDate
    ? new Date(unlockDate).toLocaleDateString('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 pr-8">
            <AchievementIcon
              icon={achievement.icon}
              color={achievement.color}
              unlocked={isUnlocked}
            />
            <span>{achievement.title}</span>
            {isUnlocked ? (
              <Badge className="ml-1 bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 hover:bg-emerald-200 text-[10px]">
                <CheckCircle2 className="w-3 h-3 mr-1" />
                Открыто
              </Badge>
            ) : (
              <Badge variant="outline" className="ml-1 text-[10px] gap-1">
                <Lock className="w-3 h-3" />
                Заблокировано
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription>{achievement.desc}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Hero icon block */}
          <div
            className={`relative overflow-hidden rounded-xl p-6 text-center border-2 transition-all ${
              isUnlocked
                ? 'border-amber-200 bg-gradient-to-br from-amber-50 to-yellow-50 dark:from-amber-950/30 dark:to-yellow-950/20 dark:border-amber-800 achievement-shine'
                : 'border-border bg-muted/30'
            }`}
          >
            <AchievementIcon
              icon={achievement.icon}
              color={achievement.color}
              unlocked={isUnlocked}
              size="lg"
            />
            <div className={`mt-2 text-lg font-bold ${isUnlocked ? '' : 'text-muted-foreground'}`}>
              {achievement.title}
            </div>
            <div className="text-xs text-muted-foreground mt-0.5">{achievement.desc}</div>
          </div>

          {/* Unlock date */}
          {isUnlocked && formattedDate && (
            <div className="flex items-center gap-2 text-sm">
              <Calendar className="w-4 h-4 text-emerald-500 flex-shrink-0" />
              <span className="text-muted-foreground">Открыто:</span>
              <span className="font-medium">{formattedDate}</span>
            </div>
          )}

          {/* Progress bar */}
          {progress && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">{progress.label}</span>
                <span className="font-semibold tabular-nums">
                  {progress.current} / {progress.target}
                </span>
              </div>
              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    isUnlocked
                      ? 'bg-gradient-to-r from-amber-400 to-yellow-500'
                      : 'bg-gradient-to-r from-violet-400 to-fuchsia-500'
                  }`}
                  style={{ width: `${percent}%` }}
                />
              </div>
              <div className="text-right text-[10px] text-muted-foreground tabular-nums">
                {percent}%
              </div>
            </div>
          )}

          {/* Next achievement suggestion */}
          {!isUnlocked && progress && (
            <div className="rounded-lg border border-dashed bg-muted/30 p-3 text-xs text-muted-foreground">
              <Sparkles className="w-3.5 h-3.5 inline mr-1 text-violet-500" />
              Осталось {Math.max(0, progress.target - progress.current)}{' '}
              {pluralizeProgress(progress.target - progress.current, progress.label)} до открытия.
            </div>
          )}

          {isUnlocked && (
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" />
              Достижение открыто! Продолжайте заниматься, чтобы открыть следующие награды.
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

/**
 * Рендерит иконку достижения по имени из lucide-react.
 * Используем статический map, чтобы не тащить всю библиотеку в bundle.
 */
function AchievementIcon({
  icon,
  color,
  unlocked,
  size = 'sm',
}: {
  icon: string
  color: string
  unlocked: boolean
  size?: 'sm' | 'lg'
}) {
  // Inline-render: небольшой набор нужных иконок.
  // Если иконка не найдена — fallback на Trophy.
  const sizeClass = size === 'lg' ? 'w-14 h-14' : 'w-5 h-5'
  const opacity = unlocked ? '' : 'opacity-50'

  // Импортируем напрямую, чтобы избежать динамической загрузки
  return (
    <span
      className={`inline-flex items-center justify-center ${sizeClass} ${opacity} ${unlocked ? color : 'text-muted-foreground'}`}
    >
      <IconByName name={icon} className={sizeClass} />
    </span>
  )
}

// Маппинг имён иконок на компоненты (использует импорты из lucide-react выше)

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Star,
  CheckCircle2,
  Zap,
  Trophy,
  Award,
  Flame,
  Calendar,
  BookOpen,
  Target,
  Sparkles,
}

function IconByName({ name, className }: { name: string; className?: string }) {
  const Cmp = ICON_MAP[name] || Trophy
  return <Cmp className={className} />
}

function pluralizeProgress(n: number, label: string): string {
  // Подбираем форму слова из label
  if (n === 0) return ''
  const lastDigit = n % 10
  const lastTwo = n % 100
  if (lastDigit === 1 && lastTwo !== 11) {
    // singular form: попытаемся извлечь из label
    if (label.includes('вопрос')) return 'вопрос'
    if (label.includes('билет')) return 'билет'
    if (label.includes('дн')) return 'день'
    if (label.includes('уров')) return 'уровень'
    if (label.includes('квиз')) return 'квиз'
    return ''
  }
  if (lastDigit >= 2 && lastDigit <= 4 && (lastTwo < 10 || lastTwo >= 20)) {
    if (label.includes('вопрос')) return 'вопроса'
    if (label.includes('билет')) return 'билета'
    if (label.includes('дн')) return 'дня'
    if (label.includes('уров')) return 'уровня'
    if (label.includes('квиз')) return 'квиза'
    return ''
  }
  if (label.includes('вопрос')) return 'вопросов'
  if (label.includes('билет')) return 'билетов'
  if (label.includes('дн')) return 'дней'
  if (label.includes('уров')) return 'уровней'
  if (label.includes('квиз')) return 'квизов'
  return ''
}
