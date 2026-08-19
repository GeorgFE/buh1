// Система активных ошибок (для отработки).
//
// ВНИМАНИЕ: активные ошибки УДАЛЯЮТСЯ при правильном ответе (removeMistake).
// Но параллельно ведётся ПЕРМАНЕНТНАЯ ИСТОРИЯ всех ошибок (mistake-history.ts),
// которая НИКОГДА не удаляется — только помечается resolved=true.
//
// addMistake(id)    → добавляет в активные + добавляет/обновляет запись в истории
// removeMistake(id) → удаляет из активных + помечает в истории как resolved
import { dispatchMistakesEvent } from '@/lib/progress-events'
import { recordMistake, markResolved, loadHistory } from '@/lib/mistake-history'
import { ALL_TICKETS } from '@/lib/tickets-data'

const MISTAKES_KEY = '1c-pro-mistakes-v1'

export function loadMistakes(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(MISTAKES_KEY)
    if (!raw) return []
    return JSON.parse(raw) as string[]
  } catch {
    return []
  }
}

export function saveMistakes(ids: string[]) {
  if (typeof window !== 'undefined') {
    localStorage.setItem(MISTAKES_KEY, JSON.stringify(ids))
    dispatchMistakesEvent(ids.length)
  }
}

/** Добавить билет в активные ошибки + записать в перманентную историю. */
export function addMistake(ticketId: string): string[] {
  const ids = loadMistakes()
  if (!ids.includes(ticketId)) {
    ids.push(ticketId)
    saveMistakes(ids)
  }
  // Определяем sectionId для записи в историю (для группировки/фильтра)
  const ticket = ALL_TICKETS.find((t) => t.id === ticketId)
  if (ticket) {
    recordMistake(ticketId, ticket.section)
  }
  return ids
}

/** Удалить билет из активных ошибок + пометить в истории как resolved. */
export function removeMistake(ticketId: string): string[] {
  const ids = loadMistakes().filter((id) => id !== ticketId)
  saveMistakes(ids)
  markResolved(ticketId) // не удаляем из истории, только помечаем
  return ids
}

/** Количество всех когда-либо ошибочных билетов (из истории). */
export function getTotalMistakeHistoryCount(): number {
  return Object.keys(loadHistory()).length
}
