// История ВСЕХ ошибок пользователя (постоянная — никогда не удаляется).
//
// В отличие от `mistakes.ts` (активные ошибки, удаляются при правильном ответе),
// эта история хранит каждый билет, где пользователь ХОТЬ РАЗ ошибся —
// с датой первой/последней ошибки, счётчиком и флагом «исправлен ли».
//
// Источник записей:
//   • Тест 780 (anki-trainer.tsx) — addMistake() → recordMistake()
//   • Квиз (quiz-view.tsx) — addMistake() → recordMistake()
//   • Слабые места (weak-spots-view.tsx) — addMistake() → recordMistake()
//   • Экзамен (exam-view.tsx) — при finishExam для каждого неверного ответа
//
// Запись НЕ удаляется при правильном ответе — только помечается resolved=true.
// Это позволяет посмотреть «абсолютно все билеты, где хоть раз был дан
// неправильный ответ» даже после полной отработки.

import { dispatchMistakesEvent } from '@/lib/progress-events'

const HISTORY_KEY = '1c-pro-mistake-history-v1'

export type MistakeRecord = {
  ticketId: string
  sectionId: number
  firstMistakeAt: number   // timestamp первой ошибки (мс)
  lastMistakeAt: number    // timestamp последней ошибки (мс)
  mistakeCount: number     // сколько раз ошибся (>=1)
  resolved: boolean        // был ли исправлен (правильный ответ в отработке)
  resolvedAt: number | null // когда исправлен
}

export type MistakeHistoryMap = Record<string, MistakeRecord>

export function loadHistory(): MistakeHistoryMap {
  if (typeof window === 'undefined') return {}
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    if (!raw) return {}
    return JSON.parse(raw) as MistakeHistoryMap
  } catch {
    return {}
  }
}

export function saveHistory(history: MistakeHistoryMap): void {
  if (typeof window === 'undefined') return
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history))
  // Уведомляем подписчиков (Stats, вкладки) об изменении
  dispatchMistakesEvent(Object.keys(history).length)
}

/** Добавить или обновить запись об ошибке. Никогда не удаляет. */
export function recordMistake(
  ticketId: string,
  sectionId: number,
): MistakeHistoryMap {
  const history = loadHistory()
  const now = Date.now()
  const existing = history[ticketId]
  if (existing) {
    existing.lastMistakeAt = now
    existing.mistakeCount += 1
    // Если уже был resolved, но снова ошибся — снимаем флаг
    if (existing.resolved) {
      existing.resolved = false
      existing.resolvedAt = null
    }
  } else {
    history[ticketId] = {
      ticketId,
      sectionId,
      firstMistakeAt: now,
      lastMistakeAt: now,
      mistakeCount: 1,
      resolved: false,
      resolvedAt: null,
    }
  }
  saveHistory(history)
  return history
}

/** Пометить билет как исправленный (но НЕ удалять из истории). */
export function markResolved(ticketId: string): MistakeHistoryMap {
  const history = loadHistory()
  const rec = history[ticketId]
  if (rec && !rec.resolved) {
    rec.resolved = true
    rec.resolvedAt = Date.now()
    saveHistory(history)
  }
  return history
}

/** Полная очистка истории (кнопка «Сбросить историю»). */
export function clearHistory(): void {
  if (typeof window === 'undefined') return
  localStorage.removeItem(HISTORY_KEY)
  dispatchMistakesEvent(0)
}

/** Массив всех записей истории (отсортированный по lastMistakeAt desc). */
export function getHistoryArray(): MistakeRecord[] {
  const history = loadHistory()
  return Object.values(history).sort((a, b) => b.lastMistakeAt - a.lastMistakeAt)
}

/** Количество записей в истории. */
export function getHistoryCount(): number {
  return Object.keys(loadHistory()).length
}

/** Количество НЕИСПРАВЛЕННЫХ записей (активных). */
export function getUnresolvedCount(): number {
  const history = loadHistory()
  return Object.values(history).filter((r) => !r.resolved).length
}

/** Была ли хоть раз ошибка по этому билету. */
export function isInHistory(ticketId: string): boolean {
  return ticketId in loadHistory()
}
