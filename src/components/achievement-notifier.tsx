'use client'

import { useEffect } from 'react'
import { toast } from 'sonner'
import {
  ACHIEVEMENT_EVENT,
  type Achievement,
} from '@/lib/achievements'
import {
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
  type LucideIcon,
} from 'lucide-react'

/** Маппинг имя-иконки → компонент (для сериализации в localStorage). */
const ICONS: Record<string, LucideIcon> = {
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

/**
 * Глобальный слушатель достижений.
 *
 * Подписывается на '1c-pro-achievement-unlocked' и показывает sonner-toast
 * с иконкой и описанием. Должен монтироваться ОДИН раз на уровне layout.
 *
 * Использование:
 * ```tsx
 * <AchievementNotifier />
 * ```
 */
export function AchievementNotifier() {
  useEffect(() => {
    const handler = (e: Event) => {
      const a = (e as CustomEvent<Achievement>).detail
      if (!a) return
      const Icon = ICONS[a.icon] ?? Trophy
      toast.success(`🏆 ${a.title}`, {
        description: a.desc,
        duration: 6000,
        icon: <Icon className={`w-5 h-5 ${a.color}`} />,
        // Уникальный id, чтобы одно и то же достижение не дублировалось
        id: `achievement-${a.id}`,
      })
    }
    window.addEventListener(ACHIEVEMENT_EVENT, handler as EventListener)
    return () =>
      window.removeEventListener(ACHIEVEMENT_EVENT, handler as EventListener)
  }, [])

  return null
}
