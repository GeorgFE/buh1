// Генератор ПОЛНОГО дампа всех 780 вопросов и их объяснений в .txt.
//
// Запуск:  bun run scripts/gen-full-dump-txt.ts
// Выход:   download/full-dump.txt
//
// Что попадает в дамп:
//   1. Шапка со статистикой (780 вопросов, 14 разделов, 227 мнемоник).
//   2. Общая стратегия сдачи теста 1С:Профессионал (6 блоков).
//   3. По каждому из 14 разделов:
//      · Заголовок + описание + bigIdea.
//      · Сводная логика раздела (блоки: шаблон, объяснение, как отвечать).
//      · Темы из методички (key points + частые ошибки).
//      · Обязательно запомнить (must-remember).
//      · Стратегия по разделу (examStrategy).
//      · Все билеты раздела:
//          - Текст вопроса
//          - Все варианты ответа (нумерованные)
//          - Правильный ответ (точный текст)
//          - Логика (объяснение)
//          - Мнемоника (приём запоминания)
//          - Изображения (если есть)
//   4. Подвал с итоговой статистикой.
//
// Формат — максимально простой plain-text, без markdown, без псевдографики
// (только =, -, •, ▸). Удобно читать в любом редакторе/мобильном.

import {
  ALL_TICKETS,
  SECTIONS,
  type Ticket,
  type Section,
} from '../src/lib/tickets-data'
import {
  GENERAL_STRATEGY,
  SECTIONS_ANALYSIS,
  type LogicBlock,
} from '../src/lib/analysis-data'
import { TUTORIALS, type SectionTutorial } from '../src/lib/tutorials-data'
import { MNEMONICS } from '../src/lib/mnemonics-data'
import { writeFileSync, mkdirSync, statSync } from 'fs'
import { resolve, dirname } from 'path'

const OUT_PATH = resolve(process.cwd(), 'download/full-dump.txt')

// Разделитель «толстый» (для заголовков разделов)
const HR_HEAVY = '='.repeat(78)
// Разделитель «тонкий» (между вопросами/блоками)
const HR_THIN = '─'.repeat(78)
// Разделитель «средний» (между подразделами внутри раздела)
const HR_MED = '─'.repeat(60)

function line(n = 0): string {
  return ' '.repeat(n)
}

/** Превращает строку в заголовок-«баннер»: ====== TITLE ====== */
function banner(title: string, char = '='): string {
  const total = 78
  const pad = Math.max(2, total - title.length - 2)
  const left = Math.floor(pad / 2)
  const right = pad - left
  return `${char.repeat(left)} ${title} ${char.repeat(right)}`
}

/** Форматирует один билет в блок текста. */
function formatTicket(t: Ticket, section: Section): string[] {
  const out: string[] = []
  const answer = (t.correctOption ?? t.answer).trim()

  out.push(`Вопрос ${t.number}  [ID: ${t.id} · Раздел ${section.id}]`)
  out.push('')
  // Текст вопроса может быть многострочным — сохраняем отступ
  for (const ln of t.question.split('\n')) {
    out.push(`  ${ln}`)
  }
  out.push('')

  // Варианты ответа
  if (t.options && t.options.length > 0) {
    out.push('  Варианты ответа:')
    t.options.forEach((opt, i) => {
      const isCorrect = opt.trim() === answer.trim()
      const marker = isCorrect ? ' ✓' : '  '
      const letter = String.fromCharCode(65 + i) // A, B, C, D...
      out.push(`    ${marker} ${letter}) ${opt}`)
    })
    out.push('')
  }

  // Правильный ответ
  out.push(`  Правильный ответ: ${answer}`)
  out.push('')

  // Тип ответа
  out.push(`  Тип ответа: ${t.answerType}`)
  out.push('')

  // Логика
  if (t.logic) {
    out.push('  Логика:')
    for (const ln of wrapText(t.logic, 72)) {
      out.push(`    ${ln}`)
    }
    out.push('')
  }

  // Мнемоника
  if (t.mnemonic) {
    out.push('  Мнемоника:')
    for (const ln of wrapText(t.mnemonic, 72)) {
      out.push(`    ${ln}`)
    }
    out.push('')
  }

  // Исходный ответ автора (если отличается от correctOption)
  if (t.correctOption && t.answer && t.answer.trim() !== t.correctOption.trim()) {
    out.push(`  Примечание автора: ${t.answer.trim()}`)
    out.push('')
  }

  // Изображения
  if (t.images && t.images.length > 0) {
    out.push(`  Изображения: ${t.images.join(', ')}`)
    out.push('')
  }

  return out
}

/** Перенос текста по ширине с сохранением слов. */
function wrapText(text: string, width: number): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    if (para.trim() === '') {
      out.push('')
      continue
    }
    const words = para.split(/\s+/)
    let cur = ''
    for (const w of words) {
      if ((cur + ' ' + w).trim().length > width) {
        if (cur) out.push(cur)
        cur = w
      } else {
        cur = (cur + ' ' + w).trim()
      }
    }
    if (cur) out.push(cur)
  }
  return out
}

/** Форматирует блок логики из analysis-data. */
function formatLogicBlock(b: LogicBlock): string[] {
  const out: string[] = []
  out.push(`  ▸ ${b.title}`)
  out.push(`    Шаблон: ${b.pattern}`)
  out.push('    Объяснение:')
  for (const ln of wrapText(b.explanation, 70)) {
    out.push(`      ${ln}`)
  }
  out.push('    Как отвечать:')
  for (const ln of wrapText(b.howToAnswer, 70)) {
    out.push(`      ${ln}`)
  }
  if (b.isPureMemory && b.memoryTip) {
    out.push(`    💡 Чистая память: ${b.memoryTip}`)
  }
  if (b.exampleTickets.length > 0) {
    out.push(`    Примеры билетов: ${b.exampleTickets.join(', ')}`)
  }
  out.push('')
  return out
}

/** Главная сборка дампа. */
function buildText(): string {
  const lines: string[] = []

  // ── ШАПКА ────────────────────────────────────────────────────────
  lines.push(HR_HEAVY)
  lines.push(banner('ПОЛНЫЙ ДАМП ВОПРОСОВ И ОБЪЯСНЕНИЙ'))
  lines.push(banner('1С:Профессионал — Бухгалтерия 8', ' '))
  lines.push(HR_HEAVY)
  lines.push('')
  lines.push(`Дата генерации:  ${new Date().toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' })}`)
  lines.push(`Всего разделов:  ${SECTIONS.length}`)
  lines.push(`Всего вопросов:  ${ALL_TICKETS.length}`)
  lines.push(`Всего мнемоник:  ${MNEMONICS.length}`)
  lines.push(`Стратегий сдачи: ${GENERAL_STRATEGY.length} (общих) + ${
    SECTIONS_ANALYSIS.reduce((s, sa) => s + sa.blocks.length, 0)
  } (по разделам)`)
  lines.push('')
  lines.push('Содержание дампа:')
  lines.push('  • Общая стратегия сдачи теста 1С:Профессионал')
  lines.push('  • По каждому из 14 разделов:')
  lines.push('      - Описание и главная идея (bigIdea)')
  lines.push('      - Сводная логика раздела (шаблоны + объяснения)')
  lines.push('      - Темы из методички (ключевые точки + частые ошибки)')
  lines.push('      - Обязательно запомнить')
  lines.push('      - Стратегия по разделу')
  lines.push('      - Все билеты с вариантами, правильным ответом,')
  lines.push('        логикой и мнемоникой')
  lines.push('')
  lines.push('Условные обозначения:')
  lines.push('  ✓ — правильный вариант в списке')
  lines.push('  ▸ — блок логики/стратегии')
  lines.push('  • — пункт списка')
  lines.push('')
  lines.push(HR_HEAVY)
  lines.push('')
  lines.push('')

  // ── ОБЩАЯ СТРАТЕГИЯ ──────────────────────────────────────────────
  lines.push(banner('ОБЩАЯ СТРАТЕГИЯ СДАЧИ ТЕСТА'))
  lines.push('')
  for (const b of GENERAL_STRATEGY) {
    lines.push(...formatLogicBlock(b))
  }
  lines.push(HR_HEAVY)
  lines.push('')
  lines.push('')

  // ── ПО РАЗДЕЛАМ ──────────────────────────────────────────────────
  for (const section of SECTIONS) {
    const tickets = ALL_TICKETS.filter((t) => t.section === section.id).sort(
      (a, b) => a.number - b.number,
    )
    const tutorial = TUTORIALS.find((tu) => tu.sectionId === section.id)
    const analysis = SECTIONS_ANALYSIS.find((sa) => sa.sectionId === section.id)

    // Заголовок раздела
    lines.push(HR_HEAVY)
    lines.push(banner(`РАЗДЕЛ ${section.id}. ${section.title.toUpperCase()}`))
    lines.push(HR_HEAVY)
    lines.push('')
    lines.push(`Короткое имя: ${section.short}`)
    lines.push(`Вопросов в разделе: ${tickets.length} (из ${section.total} по учебнику)`)
    lines.push(`Описание: ${section.description}`)
    lines.push('')

    // Главная идея из методички
    if (tutorial) {
      lines.push('ГЛАВНАЯ ИДЕЯ (bigIdea):')
      for (const ln of wrapText(tutorial.bigIdea, 74)) {
        lines.push(`  ${ln}`)
      }
      lines.push('')
      lines.push(`Цель изучения: ${tutorial.goal}`)
      lines.push(`Сложность: ${tutorial.difficulty} · Время изучения: ${tutorial.totalTime}`)
      lines.push('')
    }

    // Сводная логика раздела (из analysis-data)
    if (analysis && analysis.blocks.length > 0) {
      lines.push(HR_MED)
      lines.push('СВОДНАЯ ЛОГИКА РАЗДЕЛА')
      lines.push(HR_MED)
      lines.push('')
      for (const b of analysis.blocks) {
        lines.push(...formatLogicBlock(b))
      }
    }

    // Темы из методички
    if (tutorial && tutorial.topics.length > 0) {
      lines.push(HR_MED)
      lines.push('ТЕМЫ МЕТОДИЧКИ')
      lines.push(HR_MED)
      lines.push('')
      tutorial.topics.forEach((topic, i) => {
        lines.push(`  Тема ${i + 1}. ${topic.title}`)
        for (const ln of wrapText(topic.description, 72)) {
          lines.push(`    ${ln}`)
        }
        if (topic.keyPoints.length > 0) {
          lines.push('    Ключевые точки:')
          for (const kp of topic.keyPoints) {
            for (const ln of wrapText(`• ${kp}`, 70)) {
              lines.push(`      ${ln}`)
            }
          }
        }
        if (topic.commonMistakes.length > 0) {
          lines.push('    Частые ошибки:')
          for (const m of topic.commonMistakes) {
            for (const ln of wrapText(`✗ ${m}`, 70)) {
              lines.push(`      ${ln}`)
            }
          }
        }
        if (topic.tickets.length > 0) {
          lines.push(`    Билеты: ${topic.tickets.join(', ')}`)
        }
        lines.push('')
      })
    }

    // Обязательно запомнить
    if (tutorial && tutorial.mustRemember.length > 0) {
      lines.push(HR_MED)
      lines.push('ОБЯЗАТЕЛЬНО ЗАПОМНИТЬ')
      lines.push(HR_MED)
      lines.push('')
      for (const item of tutorial.mustRemember) {
        for (const ln of wrapText(`• ${item}`, 74)) {
          lines.push(`  ${ln}`)
        }
      }
      lines.push('')
    }

    // Стратегия по разделу
    if (tutorial) {
      lines.push(HR_MED)
      lines.push('СТРАТЕГИЯ ПО РАЗДЕЛУ')
      lines.push(HR_MED)
      lines.push('')
      for (const ln of wrapText(tutorial.examStrategy, 74)) {
        lines.push(`  ${ln}`)
      }
      lines.push('')
    }

    // Все билеты раздела
    lines.push(HR_MED)
    lines.push(`ВОПРОСЫ РАЗДЕЛА (${tickets.length})`)
    lines.push(HR_MED)
    lines.push('')
    tickets.forEach((t, i) => {
      lines.push(...formatTicket(t, section))
      if (i < tickets.length - 1) {
        lines.push(HR_THIN)
        lines.push('')
      }
    })

    lines.push('')
    lines.push(HR_HEAVY)
    lines.push('')
    lines.push('')
  }

  // ── ПОДВАЛ ───────────────────────────────────────────────────────
  lines.push(HR_HEAVY)
  lines.push(banner('ИТОГИ ДАМПА'))
  lines.push(HR_HEAVY)
  lines.push('')
  lines.push(`Разделов: ${SECTIONS.length}`)
  lines.push(`Вопросов: ${ALL_TICKETS.length}`)
  lines.push(`Мнемоник: ${MNEMONICS.length}`)

  // Подсчёт покрытых объяснений
  const withLogic = ALL_TICKETS.filter((t) => t.logic).length
  const withMnemonic = ALL_TICKETS.filter((t) => t.mnemonic).length
  const withImages = ALL_TICKETS.filter((t) => t.images && t.images.length).length
  const withOptions = ALL_TICKETS.filter((t) => t.options && t.options.length).length
  lines.push(`С объяснением логики: ${withLogic} / ${ALL_TICKETS.length}`)
  lines.push(`С мнемоникой:         ${withMnemonic} / ${ALL_TICKETS.length}`)
  lines.push(`С вариантами ответа:  ${withOptions} / ${ALL_TICKETS.length}`)
  lines.push(`С изображениями:      ${withImages} / ${ALL_TICKETS.length}`)
  lines.push('')
  lines.push('Стратегий ответа:')
  lines.push(`  Общих:              ${GENERAL_STRATEGY.length}`)
  const totalSectionBlocks = SECTIONS_ANALYSIS.reduce(
    (s, sa) => s + sa.blocks.length,
    0,
  )
  lines.push(`  По разделам:        ${totalSectionBlocks}`)
  lines.push(`  Всего:              ${GENERAL_STRATEGY.length + totalSectionBlocks}`)
  lines.push('')
  lines.push('Дамп сгенерирован автоматически из базы тренажёра')
  lines.push('«1С:Профессионал — Бухгалтерия 8».')
  lines.push('')
  lines.push(HR_HEAVY)

  return lines.join('\n')
}

// ── Генерация ───────────────────────────────────────────────────────
const text = buildText()

mkdirSync(dirname(OUT_PATH), { recursive: true })
writeFileSync(OUT_PATH, text, 'utf-8')

const stat = statSync(OUT_PATH)
const lineCount = text.split('\n').length
const questionCount = ALL_TICKETS.length

console.log('✓ Файл создан:', OUT_PATH)
console.log(`  Размер: ${(stat.size / 1024).toFixed(1)} KB (${stat.size} байт)`)
console.log(`  Строк: ${lineCount}`)
console.log(`  Разделов: ${SECTIONS.length}`)
console.log(`  Вопросов: ${questionCount}`)
console.log(`  Мнемоник: ${MNEMONICS.length}`)
