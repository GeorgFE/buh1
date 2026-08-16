/**
 * Генератор КОМПАКТНЫХ txt-файлов разделов для аудио-тренажёра.
 *
 * Особенности:
 * 1. Группирует билеты с ОДИНАКОВОЙ формулировкой вопроса.
 * 2. Для групп показывает "различающий признак" — какие варианты ответов
 *    уникальны для каждого билета, чтобы на слух различить вопросы.
 * 3. Минимальный текст: только вопрос + правильный ответ + различающий признак.
 * 4. Формат оптимизирован для аудио-воспроизведения (TTS).
 *
 * Запуск: bun run scripts/export-compact-txt.ts
 */

import { ALL_TICKETS as TICKETS, SECTIONS } from '../src/lib/tickets-data'
import * as fs from 'fs'
import * as path from 'path'

const OUTPUT_DIR = path.join(process.cwd(), 'upload', 'compact-txt')

// Нормализация текста для сравнения (lowercase, trim, убираем пунктуацию в конце)
function normalize(s: string): string {
  return s.toLowerCase().trim().replace(/[.?:!,;]+$/, '').trim()
}

// Найти "различающий признак" между двумя билетами с одинаковой формулировкой.
// Возвращает массив уникальных вариантов только первого билета (не во втором).
function findDistinguishingOptions(
  ticketOptions: string[],
  otherOptionsAll: string[]
): string[] {
  const otherNormalized = new Set(otherOptionsAll.map(normalize))
  return ticketOptions.filter(opt => !otherNormalized.has(normalize(opt)))
}

// Краткий правильный ответ (без скобок-пояснений если они есть)
function shortAnswer(answer: string): string {
  // Если есть скобки с пояснением — берём только часть до скобок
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

  // Группируем по нормализованной формулировке вопроса
  const groups = new Map<string, typeof sectionTickets>()
  for (const t of sectionTickets) {
    const key = normalize(t.question)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(t)
  }

  const lines: string[] = []
  lines.push(`РАЗДЕЛ ${sectionId}. ${section.title}`)
  lines.push(`(компактная версия для аудио · ${sectionTickets.length} вопросов)`)
  lines.push('')

  let lineNum = 0
  for (const [questionKey, groupTickets] of groups) {
    if (groupTickets.length === 1) {
      // Одиночный вопрос — компактно
      const t = groupTickets[0]
      lineNum++
      lines.push(`${lineNum}. ${t.question}`)
      lines.push(`   Ответ: ${shortAnswer(t.answer)}`)
      lines.push('')
    } else {
      // Группа одинаковых вопросов — показываем различающий признак
      lineNum++
      lines.push(`${lineNum}. ${groupTickets[0].question}`)
      lines.push(`   ⚠ ВАЖНО: ${groupTickets.length} варианта этого вопроса с РАЗНЫМИ ответами!`)

      // Соберём все варианты всех билетов группы для поиска уникальных
      const allOptions = groupTickets.flatMap(t => t.options || [])

      for (const t of groupTickets) {
        const ticketOpts = t.options || []
        // Найти варианты этого билета, которых нет в других билетах группы
        const otherOptions = groupTickets
          .filter(o => o.id !== t.id)
          .flatMap(o => o.options || [])
        const unique = findDistinguishingOptions(ticketOpts, otherOptions)

        lines.push(`   · Билет ${t.number}: ответ "${shortAnswer(t.answer)}"`)

        // Показать различающий признак (1-3 уникальных варианта)
        if (unique.length > 0) {
          const hint = unique.slice(0, 3).join('; ')
          lines.push(`     отличает: ${hint}`)
        }

        // Если правильный ответ = "всё перечисленное" или "ничего" — показать варианты
        const ans = t.answer.toLowerCase()
        if (ans.includes('все') || ans.includes('ничего') || ans.includes('любой')) {
          const variants = ticketOpts.filter(o => !o.toLowerCase().includes('все') && !o.toLowerCase().includes('ничего') && !o.toLowerCase().includes('любой'))
          if (variants.length > 0) {
            lines.push(`     варианты: ${variants.slice(0, 4).join('; ')}`)
          }
        }
      }
      lines.push('')
    }
  }

  return lines.join('\n')
}

function main() {
  // Создаём директорию
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true })
  }

  let totalQuestions = 0
  let totalGroups = 0
  let totalMultiGroups = 0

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

    console.log(`✓ ${filename}: ${sectionTickets.length} вопросов, ${groups.size} уникальных формулировок, ${multiGroups} дубликатов`)
  }

  console.log('\n=== ИТОГО ===')
  console.log(`Разделов: ${SECTIONS.length}`)
  console.log(`Вопросов: ${totalQuestions}`)
  console.log(`Уникальных формулировок: ${totalGroups}`)
  console.log(`Групп с одинаковыми формулировками: ${totalMultiGroups} вопросов нуждаются в различении`)
  console.log(`\nФайлы сохранены в: ${OUTPUT_DIR}`)
}

main()
