/**
 * Генератор КОМПАКТНЫХ txt-файлов разделов для аудио-тренажёра (MP3/TTS).
 *
 * Версия 2 — ЧИСТЫЙ ТЕКСТ для TTS-генератора:
 * 1. Группирует билеты с ОДИНАКОВОЙ формулировкой вопроса.
 * 2. Для групп показывает словесное «Внимание: N варианта этого вопроса
 *    с разными ответами» + различающий признак прописью.
 * 3. Удаляет ВСЕ спецсимволы (⚠ · ⋯ → «» "" ; () [] {} и т.д.),
 *    оставляя только буквы (кириллица + латиница), цифры и пробелы.
 * 4. Дефисы заменяются на пробел (читается как пауза), точки/запятые
 *    удаляются (TTS всё равно делает паузы по смыслу), номера билетов
 *    сохраняются цифрами.
 *
 * Запуск: bun run scripts/export-compact-txt.ts
 */

import { ALL_TICKETS as TICKETS, SECTIONS } from '../src/lib/tickets-data'
import * as fs from 'fs'
import * as path from 'path'

const OUTPUT_DIR = path.join(process.cwd(), 'upload', 'compact-txt')

// ──────────────────────────────────────────────────────────────────────
//  ФИНАЛЬНАЯ ОЧИСТКА ПОД TTS — только буквы, цифры и пробелы
// ──────────────────────────────────────────────────────────────────────
function ttsClean(s: string): string {
  return s
    // Словесные замены спецсимволов на понятные TTS фразы
    .replace(/⚠/g, 'Внимание')
    .replace(/·|•/g, ' ') // буллеты → пробел
    .replace(/⋯|\.{2,}|…/g, ' ') // многоточия → пробел
    .replace(/[«»""„"]/g, ' ') // кавычки → пробел
    .replace(/[(){}\[\]]/g, ' ') // скобки → пробел
    .replace(/[;:]/g, ' ') // точка с запятой/двоеточие → пробел
    .replace(/[!?,.]/g, ' ') // знаки препинания → пробел (TTS паузит сам)
    .replace(/[-–—−]/g, ' ') // дефис/тире → пробел
    .replace(/[\/\\|]/g, ' и ') // слэш → «и»
    .replace(/[№#]/g, ' номер ') // номер → словом
    .replace(/%/g, ' процентов ')
    .replace(/[<>≤≥=]/g, ' ')
    .replace(/[+*]/g, ' плюс ')
    .replace(/&/g, ' и ')
    .replace(/@/g, ' собака ')
    // Оставляем только: кириллица, латиница, цифры, пробел
    .replace(/[^0-9A-Za-zА-Яа-яЁё\s]/g, ' ')
    // Схлопываем множественные пробелы в один
    .replace(/\s+/g, ' ')
    .trim()
}

// Нормализация текста для сравнения формулировок (lowercase + trim)
function normalize(s: string): string {
  return s.toLowerCase().trim().replace(/[.?:!,;]+$/, '').trim()
}

// Найти "различающий признак" между билетами с одинаковой формулировкой
function findDistinguishingOptions(
  ticketOptions: string[],
  otherOptionsAll: string[]
): string[] {
  const otherNormalized = new Set(otherOptionsAll.map(normalize))
  return ticketOptions.filter(opt => !otherNormalized.has(normalize(opt)))
}

// Краткий правильный ответ (без скобок-пояснений)
function shortAnswer(answer: string): string {
  const bracketIdx = answer.indexOf('(')
  if (bracketIdx > 0) {
    return answer.substring(0, bracketIdx).trim()
  }
  return answer.replace(/[.]+$/, '').trim()
}

function generateSectionTxt(sectionId: number): string {
  const section = SECTIONS.find(s => s.id === sectionId)
  if (!section) return ''

  const sectionTickets = TICKETS
    .filter(t => t.section === sectionId)
    .sort((a, b) => a.number - b.number)

  // Группировка по нормализованной формулировке вопроса
  const groups = new Map<string, typeof sectionTickets>()
  for (const t of sectionTickets) {
    const key = normalize(t.question)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(t)
  }

  const lines: string[] = []
  lines.push(ttsClean(`Раздел ${sectionId}. ${section.title}`))
  lines.push(ttsClean(`Компактная версия для аудио. ${sectionTickets.length} вопросов.`))
  lines.push('')

  let lineNum = 0
  for (const [questionKey, groupTickets] of groups) {
    if (groupTickets.length === 1) {
      // Одиночный вопрос — компактно
      const t = groupTickets[0]
      lineNum++
      lines.push(ttsClean(`${lineNum}. ${t.question}`))
      lines.push(ttsClean(`Ответ: ${shortAnswer(t.answer)}`))
      lines.push('')
    } else {
      // Группа одинаковых вопросов — словесное предупреждение
      lineNum++
      lines.push(ttsClean(`${lineNum}. ${groupTickets[0].question}`))
      lines.push(
        ttsClean(
          `Внимание: ${groupTickets.length} варианта этого вопроса с разными ответами!`
        )
      )

      for (const t of groupTickets) {
        const ticketOpts = t.options || []
        const otherOptions = groupTickets
          .filter(o => o.id !== t.id)
          .flatMap(o => o.options || [])
        const unique = findDistinguishingOptions(ticketOpts, otherOptions)

        lines.push(
          ttsClean(`Билет ${t.number}: ответ ${shortAnswer(t.answer)}`)
        )

        // Различающий признак — варианты, уникальные для этого билета
        if (unique.length > 0) {
          const hint = unique.slice(0, 3).join(' а также ')
          lines.push(ttsClean(`отличает: ${hint}`))
        }

        // Если ответ = «всё/ничего/любой» — перечислить варианты прописью
        const ans = t.answer.toLowerCase()
        if (ans.includes('все') || ans.includes('ничего') || ans.includes('любой')) {
          const variants = ticketOpts.filter(
            o =>
              !o.toLowerCase().includes('все') &&
              !o.toLowerCase().includes('ничего') &&
              !o.toLowerCase().includes('любой')
          )
          if (variants.length > 0) {
            const variantsStr = variants.slice(0, 4).join(' а также ')
            lines.push(ttsClean(`варианты: ${variantsStr}`))
          }
        }
      }
      lines.push('')
    }
  }

  return lines.join('\n')
}

function main() {
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true })
  }

  let totalQuestions = 0
  let totalGroups = 0
  let totalMultiGroups = 0
  let totalChars = 0

  for (const section of SECTIONS) {
    const txt = generateSectionTxt(section.id)
    const filename = `razdel-${String(section.id).padStart(2, '0')}-${section.short.replace(/[/\\]+/g, '-')}.txt`
    const filepath = path.join(OUTPUT_DIR, filename)
    fs.writeFileSync(filepath, txt, 'utf-8')

    const sectionTickets = TICKETS.filter(t => t.section === section.id)
    const groups = new Set(sectionTickets.map(t => normalize(t.question)))
    const multiGroups = sectionTickets.length - groups.size
    totalQuestions += sectionTickets.length
    totalGroups += groups.size
    totalMultiGroups += multiGroups
    totalChars += txt.length

    console.log(
      `✓ ${filename}: ${sectionTickets.length} вопросов, ${groups.size} уникальных, ${multiGroups} дубликатов, ${txt.length} символов`
    )
  }

  console.log('\n=== ИТОГО ===')
  console.log(`Разделов: ${SECTIONS.length}`)
  console.log(`Вопросов: ${totalQuestions}`)
  console.log(`Уникальных формулировок: ${totalGroups}`)
  console.log(`Вопросов в группах дубликатов: ${totalMultiGroups}`)
  console.log(`Всего символов: ${totalChars}`)
  console.log(`\nФайлы сохранены в: ${OUTPUT_DIR}`)
}

main()
