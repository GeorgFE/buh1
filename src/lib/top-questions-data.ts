// Топ-30 вопросов на каждый раздел для экспресс-курса «1С:Профессионал за 30 минут».
//
// Логика отбора:
//   1. Берём все билеты раздела.
//   2. Сортируем по «важности»: билеты с logic + mnemonic важнее (для запоминания),
//      затем с logic, затем с mnemonic, потом остальные. Внутри группы — по номеру.
//   3. Берём первые 30 (или все, если в разделе меньше 30).
//
// Разделы 2 (28), 3 (30), 14 (20) — берём целиком.
// Остальные разделы — топ-30 из большего пула.
// Итого: ~408 вопросов в 14 разделах.

import { ALL_TICKETS, SECTIONS, type Ticket, type Section } from './tickets-data'

export type TopQuestion = Ticket & {
  /** Сколько всего билетов в разделе (для отображения «топ-30 из N»). */
  poolTotal: number
}

export type TopSection = Section & {
  questions: TopQuestion[]
}

function importance(t: Ticket): number {
  let score = 0
  if (t.logic) score += 2
  if (t.mnemonic) score += 2
  // Расчётные и «все перечисленные» — чаще встречаются на экзамене
  if (t.answerType === 'calculation') score += 1
  if (t.answerType === 'all-listed') score += 1
  return score
}

function topN(sectionId: number, n: number): TopQuestion[] {
  const pool = ALL_TICKETS.filter((t) => t.section === sectionId)
  const sorted = pool
    .slice()
    .sort((a, b) => {
      const ia = importance(a)
      const ib = importance(b)
      if (ib !== ia) return ib - ia
      return a.number - b.number
    })
    .slice(0, n)
  return sorted.map((t) => ({ ...t, poolTotal: pool.length }))
}

export const TOP_SECTIONS: TopSection[] = SECTIONS.map((s) => ({
  ...s,
  questions: topN(s.id, 30),
}))

export const ALL_TOP_QUESTIONS: TopQuestion[] = TOP_SECTIONS.flatMap((s) => s.questions)

export const TOP_TOTAL = ALL_TOP_QUESTIONS.length

/** Количество изученных (отмеченных «знаю») вопросов в разделе. */
export function sectionProgress(sectionId: number, knownIds: Set<string>): number {
  const sec = TOP_SECTIONS.find((s) => s.id === sectionId)
  if (!sec) return 0
  return sec.questions.filter((q) => knownIds.has(q.id)).length
}

export const TOP_STORAGE_KEY = '1c-pro-top30-known-v1'
export const TOP_REVIEWED_KEY = '1c-pro-top30-reviewed-v1'
