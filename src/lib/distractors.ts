// Генератор дистракторов (неправильных вариантов ответов)
import { ALL_TICKETS as TICKETS, type Ticket } from './tickets-data'

const distractorCache = new Map<string, string[]>()

function getSectionPool(section: number): string[] {
  return TICKETS.filter(t => t.section === section).map(t => t.answer).filter(a => a.length > 10 && a.length < 200)
}

const templateDistractors: Record<string, string[]> = {
  'all-listed': ['Ничего из перечисленного', 'Только первое из перечисленного', 'Верны ответы 1 и 3'],
  'none': ['Все перечисленное', 'Верны ответы 1 и 2', 'Только первое из перечисленного'],
  'multi-correct': ['Все перечисленные', 'Ничего из перечисленного', 'Только первый из перечисленных'],
  'any-of-list': ['Только первую из перечисленных', 'Ни одну из перечисленных', 'Все перечисленные'],
  'single-fact': ['Ничего из перечисленного', 'Все перечисленное', 'Верны ответы 1 и 2'],
  'calculation': ['Невозможно определить', 'Результат равен нулю', 'Для расчёта не хватает данных'],
}

const specificDistractors: { match: RegExp; distractors: string[] }[] = [
  { match: /Не формирует.*проводок|Не делает.*проводок|БЕЗ проводок/i, distractors: ['Формирует проводки всегда', 'Формирует проводки только в НУ', 'Формирует проводки при определённых условиях'] },
  { match: /Все перечислен/i, distractors: ['Ничего из перечисленного', 'Только первое из перечисленного', 'Верны ответы 2 и 3'] },
  { match: /Ничего из перечисленного/i, distractors: ['Все перечисленное', 'Верны ответы 1 и 2', 'Только первое из перечисленного'] },
  { match: /в Плане счетов/i, distractors: ['В Параметрах учёта', 'В настройке функциональности', 'В настройке учётной политики'] },
  { match: /в функциональности/i, distractors: ['В Параметрах учёта', 'В Плане счетов', 'В учётной политике'] },
  { match: /В настройке.*налогов и отчет/i, distractors: ['В настройке учётной политики', 'В Параметрах учёта', 'В функциональности программы'] },
  { match: /В уч.*политик/i, distractors: ['В Параметрах учёта', 'В функциональности программы', 'В Плане счетов'] },
  { match: /Закрытие месяца/i, distractors: ['При проведении документа', 'Вручную операцией', 'При вводе остатков'] },
  { match: /ручн.*операци/i, distractors: ['Регламентной операцией', 'Автоматически при проведении', 'Через помощник'] },
  { match: /ОТЧЁТ|Отчёт(?! о)/i, distractors: ['Документ', 'Справочник', 'Регистр сведений'] },
  { match: /Справочник/i, distractors: ['Документ', 'Отчёт', 'Регистр сведений'] },
  { match: /Документ(?!ы)/i, distractors: ['Справочник', 'Отчёт', 'Регистр накопления'] },
  { match: /РЕГИСТР|Регистр/i, distractors: ['Справочник', 'Документ', 'План счетов'] },
  { match: /Не предназначен|Не делает|Не формирует|Не ведётся|Не поддержива/i, distractors: ['Да, всегда', 'Да, но только в НУ', 'Да, при определённых условиях'] },
  { match: /Невозможно/i, distractors: ['Возможно без ограничений', 'Возможно при настройке', 'Возможно только в ПРОФ'] },
  { match: /Всегда/i, distractors: ['Только при определённых условиях', 'Никогда', 'Только в НУ'] },
]

function generateDistractors(ticket: Ticket): string[] {
  const result: string[] = []
  const correct = ticket.answer
  for (const { match, distractors } of specificDistractors) {
    if (match.test(correct) || match.test(ticket.question)) {
      for (const d of distractors) { if (d !== correct && !result.includes(d)) result.push(d) }
      if (result.length >= 3) break
    }
  }
  if (result.length < 3) {
    const templates = templateDistractors[ticket.answerType] || templateDistractors['single-fact']
    for (const d of templates) { if (result.length >= 3) break; if (d !== correct && !result.includes(d)) result.push(d) }
  }
  if (result.length < 3) {
    const pool = getSectionPool(ticket.section).sort(() => Math.random() - 0.5)
    for (const ans of pool) {
      if (result.length >= 3) break
      if (ans !== correct && !result.includes(ans) && ans.length > 10 && ans.length < 150 && correct.slice(0, 20).toLowerCase() !== ans.slice(0, 20).toLowerCase()) result.push(ans)
    }
  }
  while (result.length < 3) { const f = ['Определяется настройками программы', 'Зависит от версии конфигурации', 'Только для ПРОФ и КОРП'][result.length] || `Вариант ${result.length + 1}`; if (f !== correct && !result.includes(f)) result.push(f); else result.push(`Вариант ${result.length + 1}`) }
  return result.slice(0, 3)
}

export function getDistractors(ticket: Ticket): string[] {
  if (!distractorCache.has(ticket.id)) distractorCache.set(ticket.id, generateDistractors(ticket))
  return distractorCache.get(ticket.id)!
}

export type QuestionOption = { text: string; isCorrect: boolean }

export function getShuffledOptions(ticket: Ticket): QuestionOption[] {
  const distractors = getDistractors(ticket)
  const options: QuestionOption[] = [{ text: ticket.answer, isCorrect: true }, ...distractors.map(d => ({ text: d, isCorrect: false }))]
  return options.sort(() => Math.random() - 0.5)
}

