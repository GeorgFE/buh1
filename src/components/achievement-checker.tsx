'use client'

import { useEffect, useRef } from 'react'
import { useProgressSync } from '@/hooks/use-progress-sync'
import {
  detectNewlyUnlocked,
  dispatchAchievementUnlocked,
  type AchievementContext,
} from '@/lib/achievements'
import {
  loadProgress,
  loadStats,
  levelFromXp,
  type Progress,
  type Stats,
} from '@/lib/anki-sm2'
import { loadDailyGoal, dailyGoalStreak } from '@/lib/daily-goal'
import { countPerfectQuizzes } from '@/lib/quiz-export'

/**
 * Глобальный слушатель прогресса, который при каждом сохранении проверяет,
 * не открыты ли новые достижения. Если да — диспатчит 'achievement-unlocked'
 * события (их слушает AchievementNotifier и показывает toast).
 *
 * Должен монтироваться ОДИН раз на уровне layout.
 */
export function AchievementChecker() {
  const tick = useProgressSync()
  const lastCheckRef = useRef(0)

  useEffect(() => {
    if (tick === 0) return // пропускаем первый mount — нет изменений
    if (Date.now() - lastCheckRef.current < 200) return // debounce 200ms
    lastCheckRef.current = Date.now()

    const progress: Progress | null = loadProgress()
    const stats: Stats | null = loadStats()
    if (!progress || !stats) return

    // Считаем метрики для проверки достижений
    let totalReviewed = 0
    let totalLearned = 0
    for (const id of Object.keys(progress.cards)) {
      const c = progress.cards[id]
      if (c.totalReviews > 0) totalReviewed++
      if (c.repetitions >= 2) totalLearned++
    }
    const level = levelFromXp(progress.xp)
    const goal = loadDailyGoal()
    const dgStreak = dailyGoalStreak(goal, stats.dailyCounts)

    const ctx: AchievementContext = {
      totalReviewed,
      totalLearned,
      level: level.level,
      streak: progress.streak,
      xp: progress.xp,
      quizzesCompleted: countPerfectQuizzes(),
      dailyGoalStreak: dgStreak,
    }

    const { newlyUnlocked } = detectNewlyUnlocked(ctx)
    for (const a of newlyUnlocked) {
      dispatchAchievementUnlocked(a)
    }
  }, [tick])

  return null
}
