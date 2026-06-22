// SM-2 алгоритм интервального повторения (SuperMemo 2)
// Классический алгоритм для Anki-подобных карточек

import { dispatchProgressEvent, dispatchStatsEvent } from '@/lib/progress-events'
import { tryConsumeFreeze, maybeAwardFreeze } from '@/lib/streak-freeze'

export type Rating = 0 | 1 | 2 | 3 | 4 | 5
// 0 = совсем забыл (Again)
// 1 = забыл, но что-то помнил (Again)
// 2 = с трудом вспомнил (Hard)
// 3 = вспомнил с усилием (Hard)
// 4 = вспомнил нормально (Good)
// 5 = мгновенно вспомнил (Easy)

export type CardState = {
  id: string
  // SM-2 параметры
  ease: number       // фактор лёгкости (начинается с 2.5)
  interval: number   // дней до следующего показа
  repetitions: number // сколько раз подряд правильно ответил
  due: number        // timestamp когда карточка должна быть показана
  lastReviewed: number | null
  // Статистика
  totalReviews: number
  correctReviews: number
  // История последних 10 оценок
  history: number[]
}

const DAY_MS = 24 * 60 * 60 * 1000

export function createCard(id: string): CardState {
  return {
    id,
    ease: 2.5,
    interval: 0,
    repetitions: 0,
    due: Date.now(), // доступна сразу
    lastReviewed: null,
    totalReviews: 0,
    correctReviews: 0,
    history: [],
  }
}

export function scheduleCard(card: CardState, rating: Rating): CardState {
  const now = Date.now()
  let { ease, interval, repetitions } = card

  // SM-2 основная логика
  if (rating < 3) {
    // Не вспомнил — сброс
    repetitions = 0
    interval = 1 // показать завтра (или сегодня, если хотим агрессивно)
    // Для удобства пользователя карточку покажем через 10 минут
    // если рейтинг = 0 или 1, иначе через 1 день
    if (rating <= 1) {
      interval = 0
      const dueIn = 10 * 60 * 1000 // 10 минут
      return finalize(card, rating, ease, interval, repetitions, now + dueIn)
    } else {
      // rating = 2 → показать в тот же день через час
      const dueIn = 60 * 60 * 1000 // 1 час
      return finalize(card, rating, ease, 0, repetitions, now + dueIn)
    }
  }

  // Вспомнил (3, 4, 5)
  repetitions += 1

  if (repetitions === 1) {
    interval = 1
  } else if (repetitions === 2) {
    interval = 3
  } else {
    interval = Math.round(interval * ease)
  }

  // Корректировка фактора лёгкости
  // Формула SM-2: ease = ease + (0.1 - (5 - rating) * (0.08 + (5 - rating) * 0.02))
  const delta = 0.1 - (5 - rating) * (0.08 + (5 - rating) * 0.02)
  ease = Math.max(1.3, ease + delta)

  return finalize(card, rating, ease, interval, repetitions, now + interval * DAY_MS)
}

function finalize(
  card: CardState,
  rating: Rating,
  ease: number,
  interval: number,
  repetitions: number,
  due: number,
): CardState {
  const correctReviews = card.correctReviews + (rating >= 3 ? 1 : 0)
  const history = [...card.history, rating].slice(-10)
  return {
    ...card,
    ease,
    interval,
    repetitions,
    due,
    lastReviewed: Date.now(),
    totalReviews: card.totalReviews + 1,
    correctReviews,
    history,
  }
}

// Сколько дней до показа карточки
export function daysUntilDue(card: CardState): number {
  return Math.ceil((card.due - Date.now()) / DAY_MS)
}

// Карточка готова к показу?
export function isDue(card: CardState): boolean {
  return card.due <= Date.now()
}

// XP за ответ
export function xpForRating(rating: Rating): number {
  switch (rating) {
    case 0: return 1   // попытка
    case 1: return 2
    case 2: return 3
    case 3: return 5   // правильно
    case 4: return 8
    case 5: return 12  // мгновенно
  }
}

// Уровень пользователя (линейная шкала с ростом XP)
export function levelFromXp(xp: number): { level: number; current: number; needed: number; percent: number } {
  // Каждый уровень требует level * 100 XP
  let level = 1
  let remaining = xp
  let needed = 100
  while (remaining >= needed) {
    remaining -= needed
    level += 1
    needed = level * 100
  }
  return {
    level,
    current: remaining,
    needed,
    percent: (remaining / needed) * 100,
  }
}

// Хранилище прогресса в localStorage
const STORAGE_KEY = '1c-pro-anki-progress-v1'
const STATS_KEY = '1c-pro-anki-stats-v1'

export type Progress = {
  cards: Record<string, CardState>
  xp: number
  streak: number
  lastStudyDate: string | null
}

export type Stats = {
  studiedDates: string[] // ISO date strings (yyyy-mm-dd) — backward compat
  // Карта: ISO-дата → количество изученных вопросов в этот день.
  // Новое поле для heatmap-стиля (как GitHub contributions).
  dailyCounts?: Record<string, number>
}

export function loadProgress(): Progress {
  if (typeof window === 'undefined') {
    return { cards: {}, xp: 0, streak: 0, lastStudyDate: null }
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { cards: {}, xp: 0, streak: 0, lastStudyDate: null }
    return JSON.parse(raw)
  } catch {
    return { cards: {}, xp: 0, streak: 0, lastStudyDate: null }
  }
}

export function saveProgress(p: Progress) {
  if (typeof window === 'undefined') return
  localStorage.setItem(STORAGE_KEY, JSON.stringify(p))
  // Уведомляем подписчиков (Stats, DailyGoal, WeakSpots) об изменении прогресса,
  // чтобы они могли перечитать localStorage без перезагрузки вкладки.
  dispatchProgressEvent(p)
}

export function loadStats(): Stats {
  if (typeof window === 'undefined') return { studiedDates: [], dailyCounts: {} }
  try {
    const raw = localStorage.getItem(STATS_KEY)
    if (!raw) return { studiedDates: [], dailyCounts: {} }
    const parsed = JSON.parse(raw) as Stats
    // Гарантируем наличие dailyCounts для старых данных
    if (!parsed.dailyCounts) parsed.dailyCounts = {}
    return parsed
  } catch {
    return { studiedDates: [], dailyCounts: {} }
  }
}

export function saveStats(s: Stats) {
  if (typeof window === 'undefined') return
  localStorage.setItem(STATS_KEY, JSON.stringify(s))
  // Уведомляем подписчиков (Stats, DailyGoal) об обновлении тепловой карты.
  dispatchStatsEvent(s)
}

// Записать факт изучения N вопросов сегодня (инкрементально).
// Обновляет и studiedDates (для обратной совместимости), и dailyCounts.
export function recordStudySession(questionsAnswered: number = 1): Stats {
  const stats = loadStats()
  const today = todayISO()
  if (!stats.studiedDates.includes(today)) {
    stats.studiedDates.push(today)
    // Храним только последние 365 дней для контроля размера
    if (stats.studiedDates.length > 365) {
      stats.studiedDates = stats.studiedDates.slice(-365)
    }
  }
  if (!stats.dailyCounts) stats.dailyCounts = {}
  stats.dailyCounts[today] = (stats.dailyCounts[today] || 0) + questionsAnswered
  // Чистим старые записи dailyCounts (старше 365 дней)
  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - 365)
  const cutoffIso = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`
  for (const key of Object.keys(stats.dailyCounts)) {
    if (key < cutoffIso) delete stats.dailyCounts[key]
  }
  saveStats(stats)
  return stats
}

export function todayISO(): string {
  const d = new Date()
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

// Обновление streak (серии дней подряд)
// С поддержкой "заморозки серии" (streak freeze): если пользователь пропустил
// один день и у него есть заморозка, серия сохраняется.
export function updateStreak(progress: Progress): Progress {
  const today = todayISO()
  if (progress.lastStudyDate === today) {
    return progress // уже учитывали сегодня
  }
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  const yIso = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`

  if (progress.lastStudyDate === yIso) {
    return { ...progress, streak: progress.streak + 1, lastStudyDate: today }
  }

  // Серия прервалась. Проверим, есть ли заморозка (streak freeze).
  // Заморозка срабатывает, если последний раз занимались позавчера (2 дня назад).
  // Это покрывает типичный сценарий "пропустил один день".
  if (progress.streak > 0 && progress.lastStudyDate) {
    const twoDaysAgo = new Date()
    twoDaysAgo.setDate(twoDaysAgo.getDate() - 2)
    const twoDaysAgoIso = `${twoDaysAgo.getFullYear()}-${String(twoDaysAgo.getMonth() + 1).padStart(2, '0')}-${String(twoDaysAgo.getDate()).padStart(2, '0')}`
    if (progress.lastStudyDate === twoDaysAgoIso) {
      // Пропустили вчера — попытаемся использовать заморозку
      const { consumed } = tryConsumeFreeze(yIso)
      if (consumed) {
        return { ...progress, streak: progress.streak + 1, lastStudyDate: today }
      }
    }
  }

  // Серия прервалась — сбрасываем
  return { ...progress, streak: 1, lastStudyDate: today }
}

// Награждение заморозкой (вызывается после успешного updateStreak в handleAnswer).
export function awardStreakFreezeIfNeeded(): { earned: boolean; available: number } {
  const { data, earned } = maybeAwardFreeze()
  return { earned, available: data.freezesAvailable }
}

