// Генератор подробной методички в Markdown.
// Запуск: bun run scripts/gen-study-guide.ts
// Выходной файл: download/study-guide.md
//
// Структура: 14 разделов, каждый разбит на темы. Каждая тема помечена цветом
// (эмодзи-квадрат + название цвета) — тот же цвет используется в веб-тренажёре
// (вкладки «Топ-30» и «Учебник») для связи вопроса с теорией.

import { TUTORIALS } from '../src/lib/tutorials-data'
import { getTopicColor, PALETTE } from '../src/lib/study-hints'
import { ALL_TICKETS } from '../src/lib/tickets-data'
import { SECTIONS } from '../src/lib/tickets-data'
import { writeFileSync, mkdirSync } from 'fs'
import { dirname } from 'path'

// Эмодзи-квадраты для визуальной цветовой маркировки в MD.
const COLOR_SQUARES: Record<string, string> = {
  red: '🟥', orange: '🟧', amber: '🟨', yellow: '🟡', lime: '🟢',
  emerald: '🟩', teal: '🟦', cyan: '🔷', sky: '💧', blue: '🔵',
  violet: '🟣', purple: '💜', fuchsia: '🟪', pink: '🩷', rose: '🌹', stone: '⬜',
}

function ticketById(id: string) {
  return ALL_TICKETS.find((t) => t.id === id)
}

function genMarkdown(): string {
  const lines: string[] = []
  lines.push('# Методичка 1С:Профессионал — Бухгалтерия 8')
  lines.push('')
  lines.push('### Подробный справочник по 14 разделам с цветовой навигацией')
  lines.push('')
  lines.push('> **Как пользоваться:** Каждый вопрос в тренажёре (вкладка «Топ-30») имеет цветной бейдж-подсказку.')
  lines.push('> Цвет бейджа совпадает с цветом темы в этой методичке. Найди тему нужного цвета — там теория и прямой ответ.')
  lines.push('')
  lines.push('---')
  lines.push('')
  lines.push('## Палитра цветов-подсказок')
  lines.push('')
  lines.push('| Квадрат | Название | HEX |')
  lines.push('|:-------:|:--------|:----:|')
  for (const c of PALETTE) {
    lines.push(`| ${COLOR_SQUARES[c.id] ?? '⬜'} | ${c.name} | \`${c.hex}\` |`)
  }
  lines.push('')
  lines.push('---')
  lines.push('')

  let sectionNum = 0
  for (const tut of TUTORIALS) {
    sectionNum++
    const section = SECTIONS.find((s) => s.id === tut.sectionId)
    const ticketCount = ALL_TICKETS.filter((t) => t.section === tut.sectionId).length
    lines.push(`## Раздел ${tut.sectionId}. ${tut.title}`)
    lines.push('')
    lines.push(`**Сложность:** ${tut.difficulty} · **Время изучения:** ${tut.totalTime} · **Билетов:** ${ticketCount}`)
    lines.push('')
    if (section) {
      lines.push(`*${section.description}*`)
      lines.push('')
    }
    lines.push(`**Цель:** ${tut.goal}`)
    lines.push('')
    lines.push(`> 💡 **Главная идея:** ${tut.bigIdea}`)
    lines.push('')

    // Список тем с цветами
    lines.push(`### Темы раздела (${tut.topics.length})`)
    lines.push('')
    lines.push('| Цвет | № | Тема | Билетов |')
    lines.push('|:----:|:-:|:-----|:-------:|')
    tut.topics.forEach((topic, idx) => {
      const c = getTopicColor(tut.sectionId, idx)
      lines.push(`| ${COLOR_SQUARES[c.id] ?? '⬜'} ${c.name} | ${idx + 1} | ${topic.title} | ${topic.tickets.length} |`)
    })
    lines.push('')

    // Подробное описание каждой темы
    tut.topics.forEach((topic, idx) => {
      const c = getTopicColor(tut.sectionId, idx)
      lines.push(`### ${COLOR_SQUARES[c.id] ?? '⬜'} Тема ${idx + 1}. ${topic.title}`)
      lines.push('')
      lines.push(`> Цвет подсказки: **${c.name}** (\`${c.hex}\`)`)
      lines.push('')
      lines.push(`*${topic.description}*`)
      lines.push('')

      // Ключевые тезисы
      lines.push('**Ключевые тезисы:**')
      lines.push('')
      for (const p of topic.keyPoints) {
        lines.push(`- ✅ ${p}`)
      }
      lines.push('')

      // Частые ошибки
      if (topic.commonMistakes.length > 0) {
        lines.push('**Частые ошибки:**')
        lines.push('')
        for (const m of topic.commonMistakes) {
          lines.push(`- ❌ ${m}`)
        }
        lines.push('')
      }

      // Билеты с ответами
      if (topic.tickets.length > 0) {
        lines.push('**Вопросы по теме с ответами:**')
        lines.push('')
        for (const tid of topic.tickets) {
          const t = ticketById(tid)
          if (!t) continue
          lines.push(`**${tid}.** ${t.question}`)
          lines.push('')
          lines.push(`  > ✅ **Ответ:** ${t.correctOption ?? t.answer}`)
          if (t.logic) {
            lines.push(`  > 🧠 **Логика:** ${t.logic}`)
          }
          if (t.mnemonic) {
            lines.push(`  > 💡 **Мнемоника:** ${t.mnemonic}`)
          }
          lines.push('')
        }
      }
      lines.push('---')
      lines.push('')
    })

    // Стратегия
    lines.push(`### 🎯 Стратегия по разделу`)
    lines.push('')
    lines.push(tut.examStrategy)
    lines.push('')

    // Обязательно запомнить
    lines.push(`### ✅ Обязательно запомнить`)
    lines.push('')
    for (const item of tut.mustRemember) {
      lines.push(`- ${item}`)
    }
    lines.push('')
    lines.push('---')
    lines.push('')
  }

  // Финал
  lines.push('## Об экзамене')
  lines.push('')
  lines.push('- **Формат:** 14 вопросов, 30 минут, без возврата к предыдущим вопросам.')
  lines.push('- **Проходной балл:** 12 из 14 правильных ответов (≥ 86%).')
  lines.push('- **Источники:** 780 билетов, 268 тем, 14 разделов.')
  lines.push('')
  lines.push('---')
  lines.push('')
  lines.push('*Сгенерировано автоматически из базы тренажёра «1С:Профессионал — Бухгалтерия 8».*')
  lines.push('')

  return lines.join('\n')
}

const md = genMarkdown()
const outPath = 'download/study-guide.md'
mkdirSync(dirname(outPath), { recursive: true })
writeFileSync(outPath, md, 'utf-8')
console.log(`✅ Методичка сохранена: ${outPath}`)
console.log(`   Размер: ${(md.length / 1024).toFixed(1)} KB`)
console.log(`   Строк: ${md.split('\n').length}`)
