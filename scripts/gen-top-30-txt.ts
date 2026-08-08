// Генератор простого plain-text файла «ТОП-30 вопросов по каждому из 14 разделов».
//
// Запуск:  bun run scripts/gen-top-30-txt.ts
// Выход:   download/top-30-questions.txt
//
// Формат: максимально простой, только текст.
//
//   Раздел 1. <название раздела>
//   Вопрос. <текст вопроса>
//   Ответ. <текст правильного ответа>
//
// Никаких рамок, псевдографики, легенд, вариантов A/B/C — только вопрос и ответ.
// Номер вопроса убран — он не нужен в plain-text выгрузке, только мешает чтению.

import { TOP_SECTIONS } from '../src/lib/top-questions-data'
import { writeFileSync, mkdirSync, statSync } from 'fs'
import { resolve, dirname } from 'path'

const OUT_PATH = resolve(process.cwd(), 'download/top-30-questions.txt')

function buildText(): string {
  const lines: string[] = []

  for (const section of TOP_SECTIONS) {
    // Заголовок раздела: "Раздел 1. Название"
    lines.push(`Раздел ${section.id}. ${section.title}`)
    lines.push('') // пустая строка после заголовка

    for (const q of section.questions) {
      // Текст вопроса. correctOption предпочтительнее (без авторских комментариев),
      // иначе берём answer как правильный ответ.
      const answer = (q.correctOption ?? q.answer).trim()

      // "Вопрос." + текст вопроса (вопрос может быть многострочным — сохраняем как есть)
      lines.push(`Вопрос. ${q.question}`)

      // "Ответ." + текст правильного ответа
      lines.push(`Ответ. ${answer}`)

      // Пустая строка между вопросами
      lines.push('')
    }

    // Пустая строка между разделами (дополнительно, если ещё нет)
    if (lines[lines.length - 1] !== '') lines.push('')
  }

  return lines.join('\n')
}

// ── Генерация ───────────────────────────────────────────────────────
const text = buildText()

mkdirSync(dirname(OUT_PATH), { recursive: true })
writeFileSync(OUT_PATH, text, 'utf-8')

const stat = statSync(OUT_PATH)
const lineCount = text.split('\n').length
const questionCount = TOP_SECTIONS.reduce((sum, s) => sum + s.questions.length, 0)

console.log('✓ Файл создан:', OUT_PATH)
console.log(`  Размер: ${(stat.size / 1024).toFixed(1)} KB (${stat.size} байт)`)
console.log(`  Строк: ${lineCount}`)
console.log(`  Разделов: ${TOP_SECTIONS.length}`)
console.log(`  Вопросов: ${questionCount}`)
