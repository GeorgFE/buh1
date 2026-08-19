// Утилиты для экспорта прогресса пользователя в CSV.
// CSV совместим с Excel/LibreOffice/Google Sheets — использует точку с запятой
// как разделитель и \r\n как перевод строки (стандарт Windows/Office).

import { ALL_TICKETS as TICKETS, SECTIONS } from './tickets-data'
import type { Progress, Stats } from './anki-sm2'

/** Экранирует значение для CSV: оборачивает в кавычки, удваивает внутренние кавычки. */
function csvEscape(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  const s = String(value)
  // Если есть запятая, точка с запятой, кавычка или перенос — экранируем
  if (/[;",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

export type CsvExportData = {
  progress: Progress
  stats: Stats
}

/** Строит содержимое CSV-файла со статистикой по каждому билету. */
export function buildProgressCsv({ progress, stats }: CsvExportData): string {
  const header = [
    'ID билета',
    'Раздел',
    'Название раздела',
    'Номер вопроса',
    'Вопрос',
    'Правильный ответ',
    'Тип ответа',
    'Всего попыток',
    'Правильных попыток',
    'Неправильных попыток',
    'Точность (%)',
    'Повторений подряд',
    'Интервал (дн.)',
    'Ease factor',
    'Последний раз отвечал',
    'Следующий показ',
    'Избранное',
  ]
  const lines: string[] = [header.map(csvEscape).join(';')]

  for (const ticket of TICKETS) {
    const card = progress.cards[ticket.id]
    const section = SECTIONS.find(s => s.id === ticket.section)
    const totalReviews = card?.totalReviews ?? 0
    const correctReviews = card?.correctReviews ?? 0
    const wrongReviews = totalReviews - correctReviews
    const accuracy = totalReviews > 0
      ? Math.round((correctReviews / totalReviews) * 100)
      : 0
    const lastReviewed = card?.lastReviewed
      ? new Date(card.lastReviewed).toISOString().split('T')[0]
      : ''
    const due = card?.due
      ? new Date(card.due).toISOString().split('T')[0]
      : ''
    const row = [
      ticket.id,
      ticket.section,
      section?.short ?? '',
      ticket.number,
      ticket.question,
      ticket.answer,
      ticket.answerType,
      totalReviews,
      correctReviews,
      wrongReviews,
      accuracy,
      card?.repetitions ?? 0,
      card?.interval ?? 0,
      card ? card.ease.toFixed(2) : '',
      lastReviewed,
      due,
      // Избранное — нужно проверить, но мы не передаём favorites сюда.
      // Можно добавить позже, пока оставим пустым.
      '',
    ]
    lines.push(row.map(csvEscape).join(';'))
  }

  // Сводный блок в конце
  lines.push('')
  lines.push('--- СВОДКА ---')
  const totalReviewed = Object.values(progress.cards).reduce((acc, c) => acc + c.totalReviews, 0)
  const totalCorrect = Object.values(progress.cards).reduce((acc, c) => acc + c.correctReviews, 0)
  const learnedCount = Object.values(progress.cards).filter(c => c.repetitions >= 2).length
  const overallAccuracy = totalReviewed > 0 ? Math.round((totalCorrect / totalReviewed) * 100) : 0
  const summaryRows: [string, string | number][] = [
    ['Дата экспорта', new Date().toISOString()],
    ['Всего билетов в базе', TICKETS.length],
    ['Изучено (repetitions >= 2)', learnedCount],
    ['Всего попыток', totalReviewed],
    ['Правильных попыток', totalCorrect],
    ['Общая точность (%)', overallAccuracy],
    ['XP', progress.xp],
    ['Серия дней', progress.streak],
    ['Дней с занятиями', stats.studiedDates.length],
    ['Всего вопросов за 365 дней', Object.values(stats.dailyCounts ?? {}).reduce((a, b) => a + b, 0)],
  ]
  for (const [k, v] of summaryRows) {
    lines.push([csvEscape(k), csvEscape(v)].join(';'))
  }

  return lines.join('\r\n')
}

/** Триггерит скачивание CSV-файла в браузере. */
export function downloadCsv(filename: string, content: string) {
  if (typeof window === 'undefined') return
  // Добавляем BOM для корректного открытия в Excel (UTF-8)
  const blob = new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  // Освобождаем память через короткую задержку
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
