/**
 * Анализатор: находит во всех 14 разделах вопросы с ОДИНАКОВОЙ формулировкой,
 * но РАЗНЫМИ вариантами ответов (или разным правильным ответом).
 * Выводит карту по разделам: сколько групп, какие номера билетов входят.
 *
 * Запуск: bun run scripts/find-duplicates-map.ts
 */
import { ALL_TICKETS as TICKETS, SECTIONS } from '../src/lib/tickets-data'

function normalize(s: string): string {
  return s.toLowerCase().trim().replace(/[.?:!,;]+$/, '').trim()
}

function main() {
  console.log('═══════════════════════════════════════════════════════════')
  console.log('  КАРТА ВОПРОСОВ С ОДИНАКОВОЙ ФОРМУЛИРОВКОЙ И РАЗНЫМИ ОТВЕТАМИ')
  console.log('═══════════════════════════════════════════════════════════\n')

  let grandTotalGroups = 0
  let grandTotalQuestions = 0
  const summary: { section: number; title: string; groups: number; questions: number }[] = []

  for (const section of SECTIONS) {
    const tickets = TICKETS
      .filter(t => t.section === section.id)
      .sort((a, b) => a.number - b.number)

    // Группировка по нормализованной формулировке
    const groups = new Map<string, typeof tickets>()
    for (const t of tickets) {
      const key = normalize(t.question)
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key)!.push(t)
    }

    // Только группы с >1 билетом
    const multiGroups = [...groups.values()].filter(g => g.length > 1)

    if (multiGroups.length === 0) {
      console.log(`━━━ РАЗДЕЛ ${section.id}. ${section.title} ━━━`)
      console.log(`   Дубликатов формулировок: НЕТ\n`)
      summary.push({ section: section.id, title: section.title, groups: 0, questions: 0 })
      continue
    }

    console.log(`━━━ РАЗДЕЛ ${section.id}. ${section.title} ━━━`)
    console.log(`   Групп с одинаковой формулировкой: ${multiGroups.length}`)
    const totalQ = multiGroups.reduce((s, g) => s + g.length, 0)
    console.log(`   Всего вопросов в этих группах: ${totalQ}\n`)

    multiGroups.forEach((g, i) => {
      const nums = g.map(t => t.number).join(', ')
      const answers = g.map(t => {
        const ans = t.answer.length > 60 ? t.answer.substring(0, 57) + '…' : t.answer
        return `[${t.number}] ${ans}`
      })
      // Проверим, отличаются ли варианты ответов между билетами
      const optsSig = g.map(t => (t.options || []).map(normalize).sort().join('|'))
      const optsDiffer = new Set(optsSig).size > 1
      // Проверим, отличается ли правильный ответ
      const ansSig = g.map(t => normalize(t.answer))
      const ansDiffer = new Set(ansSig).size > 1

      const tag = []
      if (optsDiffer) tag.push('варианты РАЗНЫЕ')
      if (ansDiffer) tag.push('ответ РАЗНЫЙ')
      if (tag.length === 0) tag.push('варианты и ответ ОДИНАКОВЫЕ (полный дубликат)')

      console.log(`   Группа ${i + 1}. Билеты: ${nums} — ${tag.join(' · ')}`)
      console.log(`     Вопрос: ${g[0].question.length > 100 ? g[0].question.substring(0, 97) + '…' : g[0].question}`)
      answers.forEach(a => console.log(`       ${a}`))
      // Показать различающиеся варианты
      if (optsDiffer) {
        g.forEach(t => {
          const opts = (t.options || []).join(' | ')
          console.log(`         [${t.number}] варианты: ${opts.length > 120 ? opts.substring(0, 117) + '…' : opts}`)
        })
      }
      console.log('')
    })

    grandTotalGroups += multiGroups.length
    grandTotalQuestions += totalQ
    summary.push({ section: section.id, title: section.title, groups: multiGroups.length, questions: totalQ })
  }

  console.log('═══════════════════════════════════════════════════════════')
  console.log('  ИТОГО')
  console.log('═══════════════════════════════════════════════════════════')
  console.log('Раздел | Групп | Вопросов в группах')
  console.log('───────┼───────┼──────────────────')
  for (const s of summary) {
    if (s.groups > 0) {
      console.log(
        `  ${String(s.section).padStart(2)}   |  ${String(s.groups).padStart(3)}  |  ${String(s.questions).padStart(3)}  — ${s.title}`
      )
    }
  }
  console.log('───────┼───────┼──────────────────')
  console.log(`ВСЕГО  |  ${String(grandTotalGroups).padStart(3)}  |  ${String(grandTotalQuestions).padStart(3)}`)
  console.log('')
  console.log(`Разделов с дубликатами: ${summary.filter(s => s.groups > 0).length} из ${SECTIONS.length}`)
}

main()
