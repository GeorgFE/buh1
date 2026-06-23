/**
 * Weekly Digest — еженедельная сводка прогресса пользователя.
 *
 * Показывается автоматически при первом визите на новой неделе
 * (воскресенье или понедельник — проверяем last-shown-week).
 * Также может быть открыт вручную из кнопки в Stats.
 *
 * Сводка включает:
 * - Вопросов отвечено за неделю
 * - Точность (% верных)
 * - Дней с занятиями
 * - Лучший раздел (по количеству верных ответов)
 * - Достижения, открытые на этой неделе
 * - Цель дня — сколько дней подряд выполнялась
 * - Прогноз: что повторить на следующей неделе
 */

import { loadProgress, loadStats, type Progress, type Stats } from './anki-sm2'
import { loadFavorites } from './favorites'
import { loadMistakes } from './mistakes'
import { loadUnlockDates } from './achievements'
import { ALL_TICKETS as TICKETS, SECTIONS } from './tickets-data'
import { getStreakFreezeSummary } from './streak-freeze'

const DIGEST_SHOWN_KEY = '1c-pro-digest-shown-week-v1'

export type WeeklyDigestData = {
  weekStart: string  // ISO date (Monday)
  weekEnd: string    // ISO date (Sunday)
  weekLabel: string  // e.g. "22–28 июня 2026"
  questionsAnswered: number
  correctAnswers: number
  accuracy: number  // 0..100
  activeDays: number  // 0..7
  bestSection: { id: number; short: string; title: string; correct: number; total: number } | null
  achievementsUnlocked: { id: string; title: string; date: string }[]
  dailyGoalMet: number  // сколько дней недели цель дня была выполнена
  totalXpEarned: number  // оценка XP за неделю (по dailyCounts)
  freezeEarned: boolean  // заработана ли заморозка на этой неделе
  freezeAvailable: number
  newFavorites: number
  newMistakes: number
  studiedDates: string[]
  nextWeekForecast: { due: number; weakSpots: number }
}

function todayISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function dateNDaysAgo(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function getMondayOfThisWeek(): Date {
  // Возвращаем дату понедельника текущей недели
  const d = new Date()
  const day = d.getDay() // 0=вс, 1=пн, ..., 6=сб
  const diff = (day === 0 ? -6 : 1 - day) // дней назад до понедельника
  d.setDate(d.getDate() + diff)
  d.setHours(0, 0, 0, 0)
  return d
}

function getSundayOfThisWeek(): Date {
  const monday = getMondayOfThisWeek()
  const sun = new Date(monday)
  sun.setDate(sun.getDate() + 6)
  return sun
}

function isoFromDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function formatWeekLabel(start: Date, end: Date): string {
  const months = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
  if (start.getMonth() === end.getMonth()) {
    return `${start.getDate()}–${end.getDate()} ${months[end.getMonth()]} ${end.getFullYear()}`
  }
  return `${start.getDate()} ${months[start.getMonth()]} – ${end.getDate()} ${months[end.getMonth()]} ${end.getFullYear()}`
}

/**
 * Возвращает ISO-дату начала текущей недели (понедельник).
 * Используется как ключ «неделя показана».
 */
export function getCurrentWeekKey(): string {
  return isoFromDate(getMondayOfThisWeek())
}

/**
 * Был ли дайджест уже показан на текущей неделе?
 */
export function isDigestShownThisWeek(): boolean {
  if (typeof window === 'undefined') return false
  return localStorage.getItem(DIGEST_SHOWN_KEY) === getCurrentWeekKey()
}

/**
 * Отмечает, что дайджест показан на текущей неделе.
 */
export function markDigestShown(): void {
  if (typeof window === 'undefined') return
  localStorage.setItem(DIGEST_SHOWN_KEY, getCurrentWeekKey())
}

/**
 * Решает, нужно ли автоматически показать дайджест при текущем визите.
 * Правила:
 * - Уже показан на этой неделе — нет.
 * - Нет прогресса в localStorage — нет (новый пользователь).
 * - Есть хотя бы 1 отвеченный вопрос за неделю — да.
 */
export function shouldAutoShowDigest(): boolean {
  if (typeof window === 'undefined') return false
  if (isDigestShownThisWeek()) return false
  try {
    const stats = loadStats()
    const monday = isoFromDate(getMondayOfThisWeek())
    // Если есть активность на этой неделе — показываем
    const thisWeek = stats.studiedDates.filter(d => d >= monday)
    if (thisWeek.length > 0) return true
    // Если в прошлой неделе есть активность (только что перешли в новую неделю)
    const lastWeekStart = dateNDaysAgo(7)
    const lastWeek = stats.studiedDates.filter(d => d >= lastWeekStart && d < monday)
    if (lastWeek.length > 0) return true
    return false
  } catch {
    return false
  }
}

/**
 * Собирает данные для еженедельного дайджеста.
 * Анализирует прогресс пользователя за последние 7 дней (текущая неделя).
 */
export function buildWeeklyDigest(): WeeklyDigestData | null {
  if (typeof window === 'undefined') return null
  const progress: Progress = loadProgress()
  const stats: Stats = loadStats()
  const favorites = loadFavorites()
  const mistakes = loadMistakes()
  const unlockDates = loadUnlockDates()

  const monday = getMondayOfThisWeek()
  const sunday = getSundayOfThisWeek()
  const mondayIso = isoFromDate(monday)
  const sundayIso = isoFromDate(sunday)
  const now = Date.now()

  // Вопросы, отвеченные на этой неделе (по lastReviewed)
  const cardsThisWeek = Object.values(progress.cards).filter(c => {
    if (!c.lastReviewed) return false
    return c.lastReviewed >= monday.getTime() && c.lastReviewed <= now
  })

  const questionsAnswered = cardsThisWeek.length
  const correctAnswers = cardsThisWeek.reduce((acc, c) => acc + c.correctReviews, 0)
  // Для точности используем totalReviews за неделю — это аппроксимация,
  // т.к. card хранит cumulative-данные. Берём ratio correctReviews/totalReviews
  // как общую точность.
  const totalReviewsAllTime = cardsThisWeek.reduce((acc, c) => acc + c.totalReviews, 0)
  const correctReviewsAllTime = cardsThisWeek.reduce((acc, c) => acc + c.correctReviews, 0)
  const accuracy = totalReviewsAllTime > 0
    ? Math.round((correctReviewsAllTime / totalReviewsAllTime) * 100)
    : 0

  // Активные дни (с вопросами) на этой неделе
  const activeDays = stats.studiedDates.filter(d => d >= mondayIso && d <= sundayIso).length

  // Лучший раздел — где больше всего верных ответов на этой неделе
  const sectionCounts: Record<number, { correct: number; total: number }> = {}
  for (const c of cardsThisWeek) {
    const ticket = TICKETS.find(t => t.id === c.id)
    if (!ticket) continue
    const sec = ticket.section
    if (!sectionCounts[sec]) sectionCounts[sec] = { correct: 0, total: 0 }
    sectionCounts[sec].total += 1
    sectionCounts[sec].correct += c.correctReviews
  }
  let bestSection: WeeklyDigestData['bestSection'] = null
  let bestScore = -1
  for (const [secIdStr, data] of Object.entries(sectionCounts)) {
    const secId = Number(secIdStr)
    const secInfo = SECTIONS.find(s => s.id === secId)
    if (!secInfo) continue
    // Считаем «лучшим» раздел с наибольшим числом верных ответов
    if (data.correct > bestScore) {
      bestScore = data.correct
      bestSection = {
        id: secId,
        short: secInfo.short,
        title: secInfo.title,
        correct: data.correct,
        total: data.total,
      }
    }
  }

  // Достижения, открытые на этой неделе
  const achievementsUnlocked: WeeklyDigestData['achievementsUnlocked'] = []
  for (const [id, dateIso] of Object.entries(unlockDates)) {
    if (dateIso >= mondayIso && dateIso <= sundayIso + 'T23:59:59.999Z') {
      achievementsUnlocked.push({ id, title: '', date: dateIso })
    }
  }

  // Цель дня — сколько дней недели выполнялась (по dailyCounts и goal)
  const dailyCounts = stats.dailyCounts || {}
  // Используем стандартную цель 20 вопросов, если не задана
  // (функция loadDailyGoal живёт в daily-goal.ts, но мы хотим избежать зависимости)
  let goal = 20
  try {
    const raw = localStorage.getItem('1c-pro-daily-goal-v1')
    if (raw) {
      const parsed = JSON.parse(raw)
      if (typeof parsed.target === 'number') goal = parsed.target
    }
  } catch {}
  let dailyGoalMet = 0
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday)
    d.setDate(d.getDate() + i)
    const iso = isoFromDate(d)
    if ((dailyCounts[iso] || 0) >= goal) dailyGoalMet++
  }

  // XP заработано за неделю (по dailyCounts)
  const totalXpEarned = Object.entries(dailyCounts).reduce((acc, [date, count]) => {
    if (date >= mondayIso && date <= sundayIso) return acc + (count as number) * 1
    return acc
  }, 0)

  // Заморозки
  const freezeSummary = getStreakFreezeSummary()
  const freezeEarned = freezeSummary.lastUsed !== null
    ? false  // не используем lastUsed как признак заработка
    : false
  // freezeEarned = была ли заморозка заработана на этой неделе
  // (упрощённо: считаем что нет, т.к. freeze может накапливаться дольше)

  // Избранное и ошибки — текущее состояние (не delta, т.к. не храним историю)
  const newFavorites = favorites.ticketIds.length
  const newMistakes = mistakes.length

  // Прогноз на следующую неделю
  // due — билеты, которые нужно повторить (isDue)
  const due = Object.values(progress.cards).filter(c => {
    if (!c.nextReview) return false
    return c.nextReview <= now
  }).length
  // weakSpots — билеты с хотя бы 1 ошибкой
  const weakSpots = Object.values(progress.cards).filter(c =>
    c.totalReviews > 0 && (c.totalReviews - c.correctReviews) >= 1
  ).length

  return {
    weekStart: mondayIso,
    weekEnd: sundayIso,
    weekLabel: formatWeekLabel(monday, sunday),
    questionsAnswered,
    correctAnswers,
    accuracy,
    activeDays,
    bestSection,
    achievementsUnlocked,
    dailyGoalMet,
    totalXpEarned,
    freezeEarned,
    freezeAvailable: freezeSummary.available,
    newFavorites,
    newMistakes,
    studiedDates: stats.studiedDates.filter(d => d >= mondayIso && d <= sundayIso),
    nextWeekForecast: { due, weakSpots },
  }
}
