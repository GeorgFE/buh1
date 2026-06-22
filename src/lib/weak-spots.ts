// Анализ слабых мест пользователя.
// Слабое место — билет, на который пользователь ответил неправильно хотя бы один раз.
// Сортировка: по точности (доля правильных ответов) возрастающей, затем по
// количеству ошибок убывающей.

import type { CardState, Progress } from './anki-sm2'
import { ALL_TICKETS as TICKETS, SECTIONS, type Ticket } from './tickets-data'

export type WeakSpot = {
  ticket: Ticket
  card: CardState
  /** Доля правильных ответов, 0..1. */
  accuracy: number
  /** Количество неправильных ответов. */
  wrongCount: number
  /** Сколько дней назад последний раз отвечал. */
  daysSinceLast: number | null
}

export type WeakSpotsSummary = {
  /** Все слабые билеты, отсортированы по убыванию проблемности. */
  weakSpots: WeakSpot[]
  /** Количество слабых билетов. */
  total: number
  /** Средняя точность по слабым билетам, 0..1. */
  avgAccuracy: number
  /** Самый проблемный раздел (id секции). */
  hardestSectionId: number | null
  /** Разбивка по разделам: { sectionId, count, avgAccuracy }. */
  bySection: { sectionId: number; sectionShort: string; count: number; avgAccuracy: number }[]
}

/** Считает слабые места из прогресса пользователя. */
export function computeWeakSpots(progress: Progress | null): WeakSpotsSummary {
  if (!progress) {
    return { weakSpots: [], total: 0, avgAccuracy: 0, hardestSectionId: null, bySection: [] }
  }

  const now = Date.now()
  const DAY_MS = 24 * 60 * 60 * 1000
  const spots: WeakSpot[] = []

  for (const card of Object.values(progress.cards)) {
    // Слабое место — хотя бы один неправильный ответ
    const wrongCount = card.totalReviews - card.correctReviews
    if (wrongCount < 1) continue

    const ticket = TICKETS.find(t => t.id === card.id)
    if (!ticket) continue

    const accuracy = card.totalReviews > 0 ? card.correctReviews / card.totalReviews : 1
    const daysSinceLast = card.lastReviewed
      ? Math.floor((now - card.lastReviewed) / DAY_MS)
      : null

    spots.push({ ticket, card, accuracy, wrongCount, daysSinceLast })
  }

  // Сортировка: сначала по точности (возр.), затем по количеству ошибок (убыв.)
  spots.sort((a, b) => {
    if (a.accuracy !== b.accuracy) return a.accuracy - b.accuracy
    return b.wrongCount - a.wrongCount
  })

  // Разбивка по разделам
  const bySectionMap = new Map<number, { count: number; totalAcc: number }>()
  for (const s of spots) {
    const entry = bySectionMap.get(s.ticket.section) ?? { count: 0, totalAcc: 0 }
    entry.count += 1
    entry.totalAcc += s.accuracy
    bySectionMap.set(s.ticket.section, entry)
  }
  const bySection = Array.from(bySectionMap.entries())
    .map(([sectionId, v]) => {
      const sec = SECTIONS.find(s => s.id === sectionId)
      return {
        sectionId,
        sectionShort: sec?.short ?? `Раздел ${sectionId}`,
        count: v.count,
        avgAccuracy: v.count > 0 ? v.totalAcc / v.count : 0,
      }
    })
    .sort((a, b) => a.avgAccuracy - b.avgAccuracy || b.count - a.count)

  const avgAccuracy = spots.length > 0
    ? spots.reduce((acc, s) => acc + s.accuracy, 0) / spots.length
    : 0

  // Самый проблемный раздел — с самой низкой средней точностью (минимум 3 билетами)
  const hardestSectionId = bySection.find(s => s.count >= 3)?.sectionId
    ?? bySection[0]?.sectionId
    ?? null

  return {
    weakSpots: spots,
    total: spots.length,
    avgAccuracy,
    hardestSectionId,
    bySection,
  }
}
