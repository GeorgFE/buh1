/**
 * audio-course.ts
 *
 * Компиляция текста для аудио-курса: все 780 билетов (14 разделов)
 * превращаются в связный текст «вопрос → ответ».
 *
 * Текст разбивается по разделам. Каждый раздел → отдельный набор чанков
 * для облачного TTS (лимит 1000 символов на запрос).
 *
 * Итоговая скорость воспроизведения: 6× (облако генерирует 2×, ffmpeg
 * ускоряет ещё в 3 раза через atempo).
 */

import { ALL_TICKETS, SECTIONS, type Ticket } from './tickets-data'

export type SectionText = {
  sectionId: number
  title: string
  short: string
  ticketCount: number
  /** Полный текст раздела (вопросы + ответы) */
  fullText: string
  /** Чанки ≤ 1000 символов для облачного TTS */
  chunks: string[]
  /** Оценка длительности при 6× (мин) */
  estMinutes6x: number
}

/** Превращает билет в текст для озвучки */
function ticketToText(t: Ticket): string {
  const answer = t.correctOption || t.answer
  // Формат: «Вопрос. <текст вопроса>. Ответ. <ответ>.»
  // Номер вопроса убран — в аудио он только мешает восприятию.
  return `Вопрос. ${t.question}. Ответ. ${answer}.`
}

/** Разбивает текст на чанки ≤ maxLength по границам предложений */
export function splitIntoChunks(text: string, maxLength = 1000): string[] {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= maxLength) return [clean]

  const chunks: string[] = []
  const sentences = clean.match(/[^.!?…]+[.!?…]+|\S+$/g) || [clean]

  let current = ''
  for (const sentence of sentences) {
    const s = sentence.trim()
    if (!s) continue
    if (s.length > maxLength) {
      if (current) {
        chunks.push(current.trim())
        current = ''
      }
      const words = s.split(' ')
      let w = ''
      for (const word of words) {
        if ((w + ' ' + word).trim().length > maxLength) {
          if (w) chunks.push(w.trim())
          w = word
        } else {
          w = (w + ' ' + word).trim()
        }
      }
      if (w) chunks.push(w.trim())
      continue
    }
    if ((current + ' ' + s).trim().length <= maxLength) {
      current = (current + ' ' + s).trim()
    } else {
      if (current) chunks.push(current.trim())
      current = s
    }
  }
  if (current) chunks.push(current.trim())
  return chunks.filter(Boolean)
}

/**
 * Компилирует текст для одного раздела.
 * Включает вступление («Раздел N. Название.») и все билеты.
 */
export function compileSection(sectionId: number): SectionText | null {
  const section = SECTIONS.find((s) => s.id === sectionId)
  if (!section) return null

  const tickets = ALL_TICKETS.filter((t) => t.section === sectionId).sort(
    (a, b) => a.number - b.number,
  )

  const intro = `Раздел ${section.id}. ${section.title}. ${tickets.length} вопросов.`
  const ticketsText = tickets.map(ticketToText).join(' ')
  const fullText = `${intro} ${ticketsText}`

  const chunks = splitIntoChunks(fullText, 1000)
  // При 6×: ~5400 символов в минуту (900 × 6)
  const estMinutes6x = Math.max(0.1, fullText.length / 5400)

  return {
    sectionId,
    title: section.title,
    short: section.short,
    ticketCount: tickets.length,
    fullText,
    chunks,
    estMinutes6x,
  }
}

/** Компилирует текст для всех разделов */
export function compileAllSections(): SectionText[] {
  return SECTIONS.map((s) => compileSection(s.id)!).filter(Boolean)
}

/** Сводка по курсу для UI */
export function getCourseSummary() {
  const sections = compileAllSections()
  const totalChunks = sections.reduce((sum, s) => sum + s.chunks.length, 0)
  const totalChars = sections.reduce((sum, s) => sum + s.fullText.length, 0)
  const totalMinutes6x = sections.reduce((sum, s) => sum + s.estMinutes6x, 0)
  const totalTickets = sections.reduce((sum, s) => sum + s.ticketCount, 0)
  return {
    sections,
    totalChunks,
    totalChars,
    totalMinutes6x,
    totalTickets,
    sectionCount: sections.length,
  }
}
