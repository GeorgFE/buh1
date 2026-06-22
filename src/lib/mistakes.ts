// Система ошибок
import { dispatchMistakesEvent } from '@/lib/progress-events'

const MISTAKES_KEY = '1c-pro-mistakes-v1'

export function loadMistakes(): string[] {
  if (typeof window === 'undefined') return []
  try { const raw = localStorage.getItem(MISTAKES_KEY); if (!raw) return []; return JSON.parse(raw) }
  catch { return [] }
}
export function saveMistakes(ids: string[]) {
  if (typeof window !== 'undefined') {
    localStorage.setItem(MISTAKES_KEY, JSON.stringify(ids))
    dispatchMistakesEvent(ids.length)
  }
}
export function addMistake(ticketId: string): string[] {
  const ids = loadMistakes()
  if (!ids.includes(ticketId)) { ids.push(ticketId); saveMistakes(ids) }
  return ids
}
export function removeMistake(ticketId: string): string[] {
  const ids = loadMistakes().filter(id => id !== ticketId)
  saveMistakes(ids); return ids
}

