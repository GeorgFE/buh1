/**
 * export-sections-txt.ts
 *
 * Перегенерирует файлы upload/sections-txt/razdel-{01..14}.txt
 * из актуальных данных билетов (ALL_TICKETS = разделы 1-8 + 9-14).
 *
 * Формат файла (UTF-8 text):
 *
 *   Раздел N. <title>
 *
 *
 *   Вопрос. <question>
 *   Ответ. <correctOption || answer>
 *
 *   Вопрос. ...
 *   Ответ. ...
 *   ...
 *
 * Запуск:
 *   bun run scripts/export-sections-txt.ts
 */

import { ALL_TICKETS, SECTIONS } from '../src/lib/tickets-data'
import { writeFileSync, mkdirSync } from 'fs'
import { resolve } from 'path'

const OUT_DIR = resolve(process.cwd(), 'upload/sections-txt')

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function buildSectionText(sectionId: number): string {
  const section = SECTIONS.find((s) => s.id === sectionId)
  if (!section) {
    throw new Error(`Section ${sectionId} not found in SECTIONS`)
  }

  const tickets = ALL_TICKETS.filter((t) => t.section === sectionId).sort(
    (a, b) => a.number - b.number,
  )

  const lines: string[] = []
  lines.push(`Раздел ${section.id}. ${section.title}`)
  lines.push('')
  lines.push('')

  for (const t of tickets) {
    const answer = t.correctOption || t.answer
    lines.push(`Вопрос. ${t.question}`)
    lines.push(`Ответ. ${answer}`)
    lines.push('')
  }

  // Убираем последний пустой элемент (лишний разделитель)
  if (lines[lines.length - 1] === '') lines.pop()

  return lines.join('\n') + '\n'
}

function main() {
  mkdirSync(OUT_DIR, { recursive: true })

  let totalLines = 0
  let totalBytes = 0
  let totalTickets = 0

  console.log('============================================================')
  console.log(' export-sections-txt.ts — генерация upload/sections-txt/')
  console.log('============================================================')

  for (const section of SECTIONS) {
    const text = buildSectionText(section.id)
    const fileName = `razdel-${pad2(section.id)}.txt`
    const filePath = resolve(OUT_DIR, fileName)
    writeFileSync(filePath, text, 'utf-8')

    const lineCount = text.split('\n').length
    const ticketCount = ALL_TICKETS.filter((t) => t.section === section.id).length
    const bytes = Buffer.byteLength(text, 'utf-8')

    totalLines += lineCount
    totalBytes += bytes
    totalTickets += ticketCount

    console.log(
      `  ✓ ${fileName} — ${lineCount} строк, ${bytes} байт, ${ticketCount} вопросов`,
    )
  }

  console.log('------------------------------------------------------------')
  console.log(
    `ИТОГО: 14 файлов, ${totalTickets} вопросов, ${totalLines} строк, ${totalBytes} байт.`,
  )
  console.log('✓ Готово.')
}

main()
