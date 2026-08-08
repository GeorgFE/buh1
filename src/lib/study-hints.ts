// Система цветовых подсказок: связывает вопрос с блоком теории в учебнике.
//
// Каждый билет относится к подтеме учебника (TUTORIALS[].topics[].tickets[]).
// Каждой подтеме назначается детерминированный цвет из палитры 16 цветов.
//
// Логика:
//   1. В режиме «Топ-30» у вопроса показан цветной бейдж с названием подтемы.
//   2. В учебнике та же подтема выделена тем же цветом (левая граница + бейдж).
//   3. Пользователь видит цвет → идёт в учебник → находит блок того же цвета
//      → читает теорию или прямой ответ.
//
// Цвет детерминирован: colorIndex = (sectionId * 7 + topicIdx * 11) % 16
// Шаг 11 (взаимно простой с 16) гарантирует, что соседние подтемы в разделе
// всегда имеют разные цвета.

import { TUTORIALS, type Topic } from './tutorials-data'

export type HintColor = {
  id: string
  name: string        // русское название цвета
  hex: string         // для PDF / инлайн-стилей
  twBg: string        // tailwind: фон-бейдж (light)
  twBgDark: string    // tailwind: фон-бейдж (dark)
  twText: string      // tailwind: текст
  twTextDark: string
  twBorder: string    // tailwind: граница
  twBorderDark: string
  twBar: string       // tailwind: сплошная полоса (left-border / header)
  twDot: string       // tailwind: кружок-индикатор
}

// Палитра 16 различимых цветов.
export const PALETTE: HintColor[] = [
  { id: 'red',     name: 'Красный',     hex: '#dc2626', twBg: 'bg-red-100',     twBgDark: 'dark:bg-red-950/50',     twText: 'text-red-700',     twTextDark: 'dark:text-red-300',     twBorder: 'border-red-300',     twBorderDark: 'dark:border-red-800',     twBar: 'bg-red-500',     twDot: 'bg-red-500' },
  { id: 'orange',  name: 'Оранжевый',   hex: '#ea580c', twBg: 'bg-orange-100',  twBgDark: 'dark:bg-orange-950/50',  twText: 'text-orange-700',  twTextDark: 'dark:text-orange-300',  twBorder: 'border-orange-300',  twBorderDark: 'dark:border-orange-800',  twBar: 'bg-orange-500',  twDot: 'bg-orange-500' },
  { id: 'amber',   name: 'Янтарный',    hex: '#d97706', twBg: 'bg-amber-100',   twBgDark: 'dark:bg-amber-950/50',   twText: 'text-amber-700',   twTextDark: 'dark:text-amber-300',   twBorder: 'border-amber-300',   twBorderDark: 'dark:border-amber-800',   twBar: 'bg-amber-500',   twDot: 'bg-amber-500' },
  { id: 'yellow',  name: 'Жёлтый',      hex: '#ca8a04', twBg: 'bg-yellow-100',  twBgDark: 'dark:bg-yellow-950/50',  twText: 'text-yellow-700',  twTextDark: 'dark:text-yellow-300',  twBorder: 'border-yellow-300',  twBorderDark: 'dark:border-yellow-800',  twBar: 'bg-yellow-500',  twDot: 'bg-yellow-500' },
  { id: 'lime',    name: 'Лаймовый',    hex: '#65a30d', twBg: 'bg-lime-100',    twBgDark: 'dark:bg-lime-950/50',    twText: 'text-lime-700',    twTextDark: 'dark:text-lime-300',    twBorder: 'border-lime-300',    twBorderDark: 'dark:border-lime-800',    twBar: 'bg-lime-500',    twDot: 'bg-lime-500' },
  { id: 'emerald', name: 'Изумрудный',  hex: '#059669', twBg: 'bg-emerald-100', twBgDark: 'dark:bg-emerald-950/50', twText: 'text-emerald-700', twTextDark: 'dark:text-emerald-300', twBorder: 'border-emerald-300', twBorderDark: 'dark:border-emerald-800', twBar: 'bg-emerald-500', twDot: 'bg-emerald-500' },
  { id: 'teal',    name: 'Бирюзовый',   hex: '#0d9488', twBg: 'bg-teal-100',    twBgDark: 'dark:bg-teal-950/50',    twText: 'text-teal-700',    twTextDark: 'dark:text-teal-300',    twBorder: 'border-teal-300',    twBorderDark: 'dark:border-teal-800',    twBar: 'bg-teal-500',    twDot: 'bg-teal-500' },
  { id: 'cyan',    name: 'Голубой',     hex: '#0891b2', twBg: 'bg-cyan-100',    twBgDark: 'dark:bg-cyan-950/50',    twText: 'text-cyan-700',    twTextDark: 'dark:text-cyan-300',    twBorder: 'border-cyan-300',    twBorderDark: 'dark:border-cyan-800',    twBar: 'bg-cyan-500',    twDot: 'bg-cyan-500' },
  { id: 'sky',     name: 'Небесный',    hex: '#0284c7', twBg: 'bg-sky-100',     twBgDark: 'dark:bg-sky-950/50',     twText: 'text-sky-700',     twTextDark: 'dark:text-sky-300',     twBorder: 'border-sky-300',     twBorderDark: 'dark:border-sky-800',     twBar: 'bg-sky-500',     twDot: 'bg-sky-500' },
  { id: 'blue',    name: 'Синий',       hex: '#2563eb', twBg: 'bg-blue-100',    twBgDark: 'dark:bg-blue-950/50',    twText: 'text-blue-700',    twTextDark: 'dark:text-blue-300',    twBorder: 'border-blue-300',    twBorderDark: 'dark:border-blue-800',    twBar: 'bg-blue-500',    twDot: 'bg-blue-500' },
  { id: 'violet',  name: 'Фиолетовый',  hex: '#7c3aed', twBg: 'bg-violet-100',  twBgDark: 'dark:bg-violet-950/50',  twText: 'text-violet-700',  twTextDark: 'dark:text-violet-300',  twBorder: 'border-violet-300',  twBorderDark: 'dark:border-violet-800',  twBar: 'bg-violet-500',  twDot: 'bg-violet-500' },
  { id: 'purple',  name: 'Пурпурный',   hex: '#9333ea', twBg: 'bg-purple-100',  twBgDark: 'dark:bg-purple-950/50',  twText: 'text-purple-700',  twTextDark: 'dark:text-purple-300',  twBorder: 'border-purple-300',  twBorderDark: 'dark:border-purple-800',  twBar: 'bg-purple-500',  twDot: 'bg-purple-500' },
  { id: 'fuchsia', name: 'Фуксия',      hex: '#c026d3', twBg: 'bg-fuchsia-100', twBgDark: 'dark:bg-fuchsia-950/50', twText: 'text-fuchsia-700', twTextDark: 'dark:text-fuchsia-300', twBorder: 'border-fuchsia-300', twBorderDark: 'dark:border-fuchsia-800', twBar: 'bg-fuchsia-500', twDot: 'bg-fuchsia-500' },
  { id: 'pink',    name: 'Розовый',     hex: '#db2777', twBg: 'bg-pink-100',    twBgDark: 'dark:bg-pink-950/50',    twText: 'text-pink-700',    twTextDark: 'dark:text-pink-300',    twBorder: 'border-pink-300',    twBorderDark: 'dark:border-pink-800',    twBar: 'bg-pink-500',    twDot: 'bg-pink-500' },
  { id: 'rose',    name: 'Малиновый',   hex: '#e11d48', twBg: 'bg-rose-100',    twBgDark: 'dark:bg-rose-950/50',    twText: 'text-rose-700',    twTextDark: 'dark:text-rose-300',    twBorder: 'border-rose-300',    twBorderDark: 'dark:border-rose-800',    twBar: 'bg-rose-500',    twDot: 'bg-rose-500' },
  { id: 'stone',   name: 'Серый',       hex: '#78716c', twBg: 'bg-stone-100',   twBgDark: 'dark:bg-stone-950/50',   twText: 'text-stone-700',   twTextDark: 'dark:text-stone-300',   twBorder: 'border-stone-300',   twBorderDark: 'dark:border-stone-800',   twBar: 'bg-stone-500',   twDot: 'bg-stone-500' },
]

const STRIDE = 11 // взаимно простой с 16

/** Цвет подтемы по разделу и индексу. */
export function getTopicColor(sectionId: number, topicIdx: number): HintColor {
  const idx = (sectionId * 7 + topicIdx * STRIDE) % PALETTE.length
  return PALETTE[idx]
}

export type TicketHint = {
  sectionId: number
  topicIdx: number
  topicTitle: string
  topicDescription: string
  color: HintColor
}

// Построение маппинга ticketId →hint из TUTORIALS.
function buildHintMap(): Map<string, TicketHint> {
  const map = new Map<string, TicketHint>()
  for (const tut of TUTORIALS) {
    tut.topics.forEach((topic: Topic, idx: number) => {
      const color = getTopicColor(tut.sectionId, idx)
      const hint: TicketHint = {
        sectionId: tut.sectionId,
        topicIdx: idx,
        topicTitle: topic.title,
        topicDescription: topic.description,
        color,
      }
      for (const tid of topic.tickets) {
        // Не перезаписываем, если уже есть (первая подтема выигрывает).
        if (!map.has(tid)) map.set(tid, hint)
      }
    })
  }
  return map
}

const HINT_MAP = buildHintMap()

/** Подсказка для билета: цвет + название подтемы в учебнике. */
export function getTicketHint(ticketId: string): TicketHint | null {
  return HINT_MAP.get(ticketId) ?? null
}

/** Все подтемы раздела с цветами (для легенды / учебника). */
export function getSectionTopics(sectionId: number) {
  const tut = TUTORIALS.find((t) => t.sectionId === sectionId)
  if (!tut) return []
  return tut.topics.map((topic, idx) => ({
    idx,
    title: topic.title,
    description: topic.description,
    color: getTopicColor(sectionId, idx),
    ticketCount: topic.tickets.length,
  }))
}
