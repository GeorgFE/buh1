// Export quiz results to CSV / JSON for offline analysis.
// CSV uses BOM + semicolon separator for Excel/LibreOffice compatibility.

import type { QuizResult } from '@/components/quiz-view'
import { SECTIONS } from './tickets-data'

function csvEscape(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  const s = String(value)
  if (/[;",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

function sectionLabel(id: number): string {
  return SECTIONS.find((s) => s.id === id)?.short ?? `Раздел ${id}`
}

/** Build a CSV string from a finished quiz result. */
export function buildQuizResultCsv(result: QuizResult): string {
  const header = [
    '№',
    'ID билета',
    'Раздел',
    'Название раздела',
    'Вопрос',
    'Вариант A',
    'Вариант B',
    'Вариант C',
    'Вариант D',
    'Выбранный ответ',
    'Правильный ответ',
    'Верно?',
    'Время (сек)',
    '+XP',
  ]
  const lines: string[] = [header.map(csvEscape).join(';')]

  result.questions.forEach((q, i) => {
    const opts = ['A', 'B', 'C', 'D']
    const optionTexts = opts.map((_, idx) => q.options[idx]?.text ?? '')
    const selectedText = q.selectedAnswer !== null ? q.options[q.selectedAnswer]?.text ?? '' : '— (тайм-аут)'
    const correctIdx = q.options.findIndex((o) => o.isCorrect)
    const correctText = correctIdx >= 0 ? q.options[correctIdx]?.text ?? '' : ''
    const row = [
      i + 1,
      q.ticket.id,
      q.ticket.section,
      sectionLabel(q.ticket.section),
      q.ticket.question,
      ...optionTexts,
      selectedText,
      correctText,
      q.isCorrect ? 'Да' : 'Нет',
      (q.timeSpentMs / 1000).toFixed(1),
      // xp is computed as xpForRating(4) for correct, xpForRating(0) for wrong.
      // We import lazily to avoid circular deps; recompute here.
      q.isCorrect ? 8 : 1,
    ]
    lines.push(row.map(csvEscape).join(';'))
  })

  // Summary footer
  lines.push('')
  lines.push('--- ИТОГИ КВИЗА ---')
  const correctCount = result.questions.filter((q) => q.isCorrect).length
  const totalXp = result.questions.reduce((acc, q) => acc + (q.isCorrect ? 8 : 1), 0)
  const summary: [string, string | number][] = [
    ['Дата прохождения', new Date(result.endedAt).toISOString()],
    ['Кол-во вопросов', result.questions.length],
    ['Верных ответов', correctCount],
    ['Неверных ответов', result.questions.length - correctCount],
    ['Точность (%)', result.questions.length > 0 ? Math.round((correctCount / result.questions.length) * 100) : 0],
    ['Общее время (сек)', (result.totalTimeMs / 1000).toFixed(1)],
    ['Среднее время на вопрос (сек)', result.questions.length > 0 ? (result.totalTimeMs / result.questions.length / 1000).toFixed(1) : '0.0'],
    ['Заработано XP', totalXp],
    ['Фильтр раздела', result.config.sectionFilter === 'all' ? 'Все разделы' : sectionLabel(result.config.sectionFilter)],
    ['Таймер', result.config.timed ? `Да (${result.config.minutesPerQuestion} мин/вопрос)` : 'Нет'],
  ]
  for (const [k, v] of summary) {
    lines.push([csvEscape(k), csvEscape(v)].join(';'))
  }

  return lines.join('\r\n')
}

/** Build a JSON string from a finished quiz result. */
export function buildQuizResultJson(result: QuizResult): string {
  const correctCount = result.questions.filter((q) => q.isCorrect).length
  const payload = {
    schema: '1c-pro-quiz-result/v1',
    exportedAt: new Date().toISOString(),
    quiz: {
      startedAt: new Date(result.startedAt).toISOString(),
      endedAt: new Date(result.endedAt).toISOString(),
      totalTimeMs: result.totalTimeMs,
      config: result.config,
    },
    summary: {
      total: result.questions.length,
      correct: correctCount,
      wrong: result.questions.length - correctCount,
      accuracy: result.questions.length > 0 ? Math.round((correctCount / result.questions.length) * 100) : 0,
      totalXp: result.questions.reduce((acc, q) => acc + (q.isCorrect ? 8 : 1), 0),
    },
    questions: result.questions.map((q, i) => {
      const correctIdx = q.options.findIndex((o) => o.isCorrect)
      return {
        index: i + 1,
        ticketId: q.ticket.id,
        section: q.ticket.section,
        sectionLabel: sectionLabel(q.ticket.section),
        question: q.ticket.question,
        options: q.options.map((o, idx) => ({
          letter: ['A', 'B', 'C', 'D'][idx],
          text: o.text,
          isCorrect: o.isCorrect,
        })),
        selectedAnswer: q.selectedAnswer === null
          ? null
          : {
              letter: ['A', 'B', 'C', 'D'][q.selectedAnswer],
              text: q.options[q.selectedAnswer]?.text ?? '',
            },
        correctAnswer: correctIdx >= 0
          ? {
              letter: ['A', 'B', 'C', 'D'][correctIdx],
              text: q.options[correctIdx]?.text ?? '',
            }
          : null,
        isCorrect: q.isCorrect,
        timeSpentMs: q.timeSpentMs,
      }
    }),
  }
  return JSON.stringify(payload, null, 2)
}

/** Triggers a browser download for a text file. */
export function downloadTextFile(filename: string, content: string, mimeType: string) {
  if (typeof window === 'undefined') return
  // Prepend BOM for CSV so Excel reads UTF-8 correctly
  const blob = new Blob([mimeType.startsWith('text/csv') ? '\uFEFF' + content : content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// ============================================================================
// История квизов — для достижения «Идеальный квиз» и будущей аналитики.
// ============================================================================

const QUIZ_HISTORY_KEY = '1c-pro-quiz-history-v1'
const MAX_QUIZ_HISTORY = 20

export type QuizHistoryEntry = {
  endedAt: number
  totalQuestions: number
  correctCount: number
  percent: number
  totalTimeMs: number
  sectionFilter: 'all' | number
  timed: boolean
}

/** Загружает историю квизов (последние 20). */
export function loadQuizHistory(): QuizHistoryEntry[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(QUIZ_HISTORY_KEY)
    if (!raw) return []
    return JSON.parse(raw) as QuizHistoryEntry[]
  } catch {
    return []
  }
}

/** Добавляет результат квиза в историю (макс. 20 записей). */
export function recordQuizResult(result: QuizResult): QuizHistoryEntry[] {
  if (typeof window === 'undefined') return []
  const history = loadQuizHistory()
  const correctCount = result.questions.filter((q) => q.isCorrect).length
  const percent = result.questions.length > 0
    ? Math.round((correctCount / result.questions.length) * 100)
    : 0
  const entry: QuizHistoryEntry = {
    endedAt: result.endedAt,
    totalQuestions: result.questions.length,
    correctCount,
    percent,
    totalTimeMs: result.totalTimeMs,
    sectionFilter: result.config.sectionFilter,
    timed: result.config.timed,
  }
  history.unshift(entry)
  const trimmed = history.slice(0, MAX_QUIZ_HISTORY)
  if (typeof window !== 'undefined') {
    localStorage.setItem(QUIZ_HISTORY_KEY, JSON.stringify(trimmed))
  }
  return trimmed
}

/** Считает, сколько квизов пройдено на 100%. */
export function countPerfectQuizzes(): number {
  return loadQuizHistory().filter((h) => h.percent >= 100).length
}
