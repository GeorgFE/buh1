// Экспорт данных учебника, билетов и цветовой палитры в JSON для PDF-генератора.
//
// Запуск: bun run scripts/export-study-data.ts
// Выходной файл: download/study-data.json
//
// JSON содержит:
//   - palette: 16 цветов { id, name, hex }
//   - sections: 14 разделов, каждый с темами, цветами и билетами
//     (для каждого билета — question, answer, correctOption, logic, mnemonic)

import { TUTORIALS } from '../src/lib/tutorials-data'
import { getTopicColor, PALETTE } from '../src/lib/study-hints'
import { ALL_TICKETS, SECTIONS } from '../src/lib/tickets-data'
import { writeFileSync, mkdirSync } from 'fs'
import { dirname, resolve } from 'path'

const OUT_PATH = resolve(process.cwd(), 'download/study-data.json')

function buildTicketIndex() {
  const map = new Map<string, (typeof ALL_TICKETS)[number]>()
  for (const t of ALL_TICKETS) {
    if (!map.has(t.id)) map.set(t.id, t)
  }
  return map
}

function genJson(): string {
  const ticketIndex = buildTicketIndex()

  const palette = PALETTE.map((c) => ({
    id: c.id,
    name: c.name,
    hex: c.hex,
  }))

  const sections = TUTORIALS.map((tut) => {
    const sectionMeta = SECTIONS.find((s) => s.id === tut.sectionId)
    const totalTicketsInSection = ALL_TICKETS.filter(
      (t) => t.section === tut.sectionId,
    ).length

    const topics = tut.topics.map((topic, idx) => {
      const color = getTopicColor(tut.sectionId, idx)
      const tickets = topic.tickets
        .map((tid) => ticketIndex.get(tid))
        .filter((t): t is NonNullable<typeof t> => Boolean(t))
        .map((t) => ({
          id: t.id,
          number: t.number,
          question: t.question,
          answer: t.answer,
          correctOption: t.correctOption ?? null,
          logic: t.logic ?? null,
          mnemonic: t.mnemonic ?? null,
        }))

      return {
        idx,
        title: topic.title,
        description: topic.description,
        keyPoints: topic.keyPoints,
        commonMistakes: topic.commonMistakes,
        color: {
          id: color.id,
          name: color.name,
          hex: color.hex,
        },
        tickets,
        ticketCount: tickets.length,
      }
    })

    return {
      sectionId: tut.sectionId,
      title: tut.title,
      shortTitle: tut.shortTitle,
      totalTime: tut.totalTime,
      difficulty: tut.difficulty,
      goal: tut.goal,
      bigIdea: tut.bigIdea,
      examStrategy: tut.examStrategy,
      mustRemember: tut.mustRemember,
      sectionAccent: sectionMeta?.color ?? 'bg-stone-500',
      totalTicketsInTutorial: topics.reduce((s, t) => s + t.ticketCount, 0),
      totalTicketsInSection,
      topics,
    }
  })

  return JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      palette,
      sections,
    },
    null,
    2,
  )
}

function main() {
  mkdirSync(dirname(OUT_PATH), { recursive: true })
  const json = genJson()
  writeFileSync(OUT_PATH, json, 'utf8')

  const sections = JSON.parse(json).sections as Array<{
    sectionId: number
    topics: unknown[]
  }>
  const totalTickets = sections.reduce(
    (sum, s) => sum + s.topics.length,
    0,
  )
  const totalTopicTickets = sections.reduce(
    (sum, s) =>
      sum +
      s.topics.reduce(
        (ts: number, t: { tickets?: unknown[] }) =>
          ts + (t.tickets?.length ?? 0),
        0,
      ),
    0,
  )

  console.log(`✓ Wrote ${OUT_PATH}`)
  console.log(
    `  sections: ${sections.length}, topics: ${totalTickets}, topic tickets: ${totalTopicTickets}`,
  )
  console.log(`  file size: ${(Buffer.byteLength(json) / 1024).toFixed(1)} KB`)
}

main()
