// Генератор plain-text файла «ТОП-30 вопросов по каждому из 14 разделов».
//
// Запуск:  bun run scripts/gen-top-30-txt.ts
// Выход:   download/top-30-questions.txt
//
// Формат: чистый UTF-8 текст с псевдографикой (═ ─ █ ■ ● ✓),
// читается в любом текстовом редакторе (Блокнот, Notepad++, vim, nano, VSCode).
//
// Структура:
//   • Шапка с легендой из 16 цветов палитры
//   • 14 разделов с заголовками (█ фон)
//   • Каждый вопрос: цветовая подсказка, текст, варианты A-F,
//     правильный ответ с буквой и полным текстом, ЛОГИКА, МНЕМОНИКА

import { TOP_SECTIONS, TOP_TOTAL } from '../src/lib/top-questions-data'
import { getTicketHint, PALETTE } from '../src/lib/study-hints'
import { writeFileSync, mkdirSync, statSync } from 'fs'
import { resolve, dirname } from 'path'

const OUT_PATH = resolve(process.cwd(), 'download/top-30-questions.txt')

// ── Константы оформления ────────────────────────────────────────────
const W = 63 // ширина разделителей (как в ТЗ)
const THIN = '─'.repeat(W)
const THICK = '═'.repeat(W)
const BLOCK = '█'.repeat(W)
const LETTERS = 'ABCDEFGHIJ'
const MAX_LINE = 72 // целевая ширина строки для переноса текста

// ── Перенос длинного текста по словам ───────────────────────────────
// Первая строка начинается с `prefix`, продолжения — с `indent`.
function wrap(
  text: string,
  prefix: string,
  indent: string,
  width = MAX_LINE,
): string {
  const words = text.split(/\s+/).filter(Boolean)
  if (words.length === 0) return prefix.trimEnd()
  const avail = Math.max(20, width - prefix.length)
  const out: string[] = []
  let line = ''
  for (const w of words) {
    if (!line) line = w
    else if ((line + ' ' + w).length > avail) {
      out.push(line)
      line = w
    } else line += ' ' + w
  }
  if (line) out.push(line)
  return out.map((l, i) => (i === 0 ? prefix + l : indent + l)).join('\n')
}

// ── Легенда палитры (16 цветов в 2 колонки) ─────────────────────────
function paletteLegend(): string {
  const lines: string[] = []
  lines.push(THIN)
  lines.push('ПАЛИТРА ЦВЕТОВЫХ ПОДСКАЗОК (16 цветов):')
  lines.push(THIN)
  const half = Math.ceil(PALETTE.length / 2) // 8
  for (let i = 0; i < half; i++) {
    const left = PALETTE[i]
    const right = PALETTE[i + half]
    // ■ <name>(11) <hex>(9)  = 23 символа + 5-значный префикс = 28
    const leftStr = `  ■ ${left.name.padEnd(11)} (${left.hex})`
    const rightStr = right
      ? `     ■ ${right.name.padEnd(11)} (${right.hex})`
      : ''
    lines.push(leftStr + rightStr)
  }
  lines.push(THIN)
  lines.push('')
  return lines.join('\n')
}

// ── Заголовок раздела ───────────────────────────────────────────────
function sectionHeader(sec: (typeof TOP_SECTIONS)[number]): string {
  const lines: string[] = []
  lines.push('')
  lines.push(BLOCK)
  lines.push(`█ РАЗДЕЛ ${sec.id}. ${sec.title}`)
  lines.push(BLOCK)
  lines.push('')
  lines.push(`  Всего билетов в разделе: ${sec.total}`)
  lines.push(
    `  В подборке топ-30: ${sec.questions.length} вопрос${
      sec.questions.length === 1
        ? ''
        : sec.questions.length < 5
        ? 'а'
        : 'ов'
    }`,
  )
  lines.push(wrap(sec.description, '  Описание: ', '            '))
  lines.push('')
  return lines.join('\n')
}

// ── Поиск буквы правильного ответа среди options[] ──────────────────
function findCorrectLetter(
  options: string[] | undefined,
  correctText: string,
): { letter: string; text: string; idx: number } | null {
  if (!options || options.length === 0) return null
  // 1) Точное совпадение
  const exact = options.findIndex((o) => o === correctText)
  if (exact >= 0) {
    return { letter: LETTERS[exact], text: options[exact], idx: exact }
  }
  // 2) Без учёта регистра и trailing-пунктуации
  const norm = (s: string) =>
    s.trim().toLowerCase().replace(/[.\u2026,!?:;]+$/g, '').trim()
  const target = norm(correctText)
  const fuzzy = options.findIndex((o) => norm(o) === target)
  if (fuzzy >= 0) {
    return { letter: LETTERS[fuzzy], text: options[fuzzy], idx: fuzzy }
  }
  // 3) answer является частью option (или наоборот)
  const partial = options.findIndex(
    (o) => norm(o).includes(target) || target.includes(norm(o)),
  )
  if (partial >= 0) {
    return { letter: LETTERS[partial], text: options[partial], idx: partial }
  }
  return null
}

// ── Один вопрос ─────────────────────────────────────────────────────
function questionBlock(
  secId: number,
  qNum: number,
  q: (typeof TOP_SECTIONS)[number]['questions'][number],
): string {
  const lines: string[] = []
  const qid = `${secId}.${qNum}`

  // Цветовая подсказка (если есть)
  const hint = getTicketHint(q.id)
  const hintStr = hint
    ? `  [Цвет: ${hint.color.name} ●  Тема: «${hint.topicTitle}»]`
    : ''

  lines.push(THIN)
  lines.push(`ВОПРОС ${qid}${hintStr}`)
  lines.push(THIN)
  lines.push('')

  // Текст вопроса
  lines.push(wrap(q.question, '  Q: ', '     '))
  lines.push('')

  // Варианты ответов
  const correctText = q.correctOption ?? q.answer
  let options = q.options
  if ((!options || options.length === 0) && correctText) {
    // Запасной вариант: генерируем A/B/C/D-плейсхолдеры из answer
    options = [correctText]
    if (q.answerType === 'all-listed') options.push('Все перечисленные')
    options.push('Ничего из перечисленного')
  }
  const correct = findCorrectLetter(options, correctText)

  if (options && options.length > 0) {
    options.forEach((opt, i) => {
      const letter = LETTERS[i] ?? String(i + 1)
      const isCorrect = correct && correct.idx === i
      const marker = isCorrect ? ' ✓' : ''
      lines.push(wrap(opt, `     ${letter}.${marker} `, '        '))
    })
  } else {
    // Совсем нет данных — пишем что есть
    lines.push(wrap(correctText, '     A. ', '        '))
  }
  lines.push('')

  // Правильный ответ
  if (correct) {
    lines.push(`  ✓ ПРАВИЛЬНЫЙ ОТВЕТ: ${correct.letter}`)
  } else {
    lines.push('  ✓ ПРАВИЛЬНЫЙ ОТВЕТ:')
  }
  lines.push('')
  lines.push(wrap(correctText, '     ', '     '))
  lines.push('')

  // Логика
  if (q.logic) {
    lines.push(wrap(q.logic, '  ЛОГИКА: ', '          '))
    lines.push('')
  }

  // Мнемоника
  if (q.mnemonic) {
    lines.push(wrap(q.mnemonic, '  МНЕМОНИКА: ', '             '))
    lines.push('')
  }

  return lines.join('\n')
}

// ── Полная сборка документа ─────────────────────────────────────────
function generate(): string {
  const out: string[] = []

  // Шапка
  out.push(THICK)
  out.push('  1С:Профессионал — Бухгалтерия 8')
  out.push('  ТОП-30 ВОПРОСОВ ПО КАЖДОМУ ИЗ 14 РАЗДЕЛОВ')
  out.push('  С ответами, объяснениями и цветовыми подсказками тем')
  out.push(THICK)
  out.push('')
  out.push(
    `  Всего вопросов: ${TOP_TOTAL} (30 × 14 разделов, для разделов 2/3/14 — все билеты)`,
  )
  out.push(
    '  Цветовая подсказка: цвет бейджа ↔ цвет блока теории в методичке',
  )
  out.push('')
  out.push('  КАК ПОЛЬЗОВАТЬСЯ:')
  out.push('  • Цвет маркера вопроса = цвет раздела в методичке')
  out.push(
    '  • Найдите раздел того же цвета в методичке (download/study-guide.pdf)',
  )
  out.push('  • Там будет теория и прямой ответ на этот вопрос')
  out.push('')
  out.push(paletteLegend())

  // 14 разделов
  let total = 0
  for (const sec of TOP_SECTIONS) {
    out.push(sectionHeader(sec))
    sec.questions.forEach((q, i) => {
      out.push(questionBlock(sec.id, i + 1, q))
      total++
    })
  }

  // Финальный счётчик
  out.push('')
  out.push(THICK)
  out.push(`  ВСЕГО ВОПРОСОВ В ФАЙЛЕ: ${total}`)
  out.push(`  Разделов: ${TOP_SECTIONS.length}`)
  out.push(
    '  Источник данных: src/lib/top-questions-data.ts + study-hints.ts',
  )
  out.push(THICK)
  out.push('')

  return out.join('\n')
}

// ── main ────────────────────────────────────────────────────────────
function main() {
  mkdirSync(dirname(OUT_PATH), { recursive: true })
  const content = generate()
  writeFileSync(OUT_PATH, content, 'utf-8')

  const stat = statSync(OUT_PATH)
  const lineCount = content.split('\n').length
  const kb = (stat.size / 1024).toFixed(1)

  console.log('✓ Файл создан:', OUT_PATH)
  console.log('  Размер:    ', stat.size, 'байт (' + kb + ' KB)')
  console.log('  Строк:     ', lineCount)
  console.log('  Вопросов:  ', TOP_TOTAL)
}

main()
