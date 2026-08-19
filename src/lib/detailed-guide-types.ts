// Типы подробной методички на 12 часов
// Аудитория: 1С-разработчик с 2 годами опыта (админ/программист), НЕ бухгалтер
// Цель: глубокое изучение бухгалтерии + платформенных механизмов 1С:Бухгалтерия 8 ред. 3.0

export type DetailedBlock =
  // Цель модуля + что будешь уметь
  | { kind: 'intro'; goal: string; outcomes: string[] }
  // Бухгалтерская теория
  | { kind: 'theory'; body: string }
  // ⭐ Платформенный механизм 1С (объекты метаданных, регистры, формы)
  | { kind: 'platform'; title: string; body: string }
  // Карточка документа 1С: назначение, виды операций, проводки, чего НЕ делает
  | {
      kind: 'document'
      name: string
      purpose: string
      operations?: string[]
      postings?: { dt: string; ct: string; comment: string }[]
      doesNot?: string[]
      where?: string
    }
  // Проводка с разбором: что произошло, почему эти счета
  | { kind: 'entry'; dt: string; ct: string; comment: string; why?: string }
  // Ловушка экзамена (типовая ошибка программиста)
  | { kind: 'trap'; title: string; body: string }
  // Разбор конкретного билета с трассировкой
  | {
      kind: 'ticket'
      id: string
      question: string
      options: string[]
      correct: string
      explanation: string
      mnemonic?: string
    }
  // Сводная таблица
  | { kind: 'table'; headers: string[]; rows: string[][] }
  // «Запомни жёстко»
  | { kind: 'remember'; body: string }
  // Вопрос для самопроверки (с ответом)
  | { kind: 'practice'; question: string; answer: string; hint?: string }
  // Информационный блок
  | {
      kind: 'callout'
      tone: 'info' | 'warn' | 'success' | 'platform'
      title: string
      body: string
    }
  // Маркированный список
  | { kind: 'list'; items: string[] }

export type DetailedGuideModule = {
  id: string
  number: number
  title: string
  subtitle: string
  sectionLabel: string // "Раздел 4" или "Разделы 13+14" или "Введение"
  hours: number
  ticketsCount: number
  difficulty: 'Лёгкий' | 'Средний' | 'Сложный' | 'Очень сложный' | 'Критичный'
  goal: string
  blocks: DetailedBlock[]
}

export type DetailedGuide = {
  title: string
  subtitle: string
  totalHours: number
  audience: string
  passingScore: string
  examFormat: string
  modules: DetailedGuideModule[]
}
