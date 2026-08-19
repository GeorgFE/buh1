// Модуль цветовой подсветки ключевых слов в вопросах и ответах.
//
// Категории с цветами:
//   account  — счета БУ (50, 68.2, 90.3)            → sky/моно        (синий)
//   abbr     — аббревиатуры (НДС, ПКО, НДФЛ)        → violet/жирный   (фиолетовый)
//   document — документы 1С (Платежное поручение)   → emerald         (зелёный)
//   negation — отрицания (не, только, нельзя)       → red/жирный      (красный)
//   limit    — лимиты и сроки (100 000 рублей, 20%) → rose/жирный     (розовый)
//   logical  — логические маркеры (Все перечисленные) → amber         (янтарный)
//
// Подсветка включается/выключается через настройку `highlightKeywords`
// в localStorage (см. src/lib/sync-data.ts). Тумблер находится в Тренажёре.

import React from 'react'

export type HighlightCat = 'account' | 'abbr' | 'document' | 'negation' | 'limit' | 'logical'

const CAT_STYLE: Record<HighlightCat, string> = {
  account:  'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300 font-mono font-semibold px-1 py-0.5 rounded',
  abbr:     'bg-violet-100 text-violet-800 dark:bg-violet-950/50 dark:text-violet-300 font-semibold px-1 py-0.5 rounded',
  document: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 font-medium px-1 py-0.5 rounded',
  negation: 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300 font-bold px-1 py-0.5 rounded',
  limit:    'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300 font-bold px-1 py-0.5 rounded tabular-nums',
  logical:  'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 font-semibold px-1 py-0.5 rounded',
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Счета бухгалтерского учёта и субсчета (включая типовые субсчета).
const ACCOUNTS = [
  // Субсчета (длинные — первыми в alternation)
  '01.01','01.09','08.05','08.04','08.03','08.02','08.01',
  '60.01','60.02','62.01','62.02','68.01','68.02','68.04','68.42',
  '76.АВ','76.2','90.1','90.2','90.3','90.4','91.1','91.2',
  // Счета 1-го порядка
  '01','02','04','05','08','09','10','19','20','25','26','28','29',
  '41','42','43','44','45','50','51','52','55','57','58','59',
  '60','62','68','69','70','71','73','75','76','77','79',
  '80','81','82','83','84','86','90','91','94','96','97','98','99',
]

// Аббревиатуры и термины (заглавные как в тексте).
const ABBRS = [
  // Длинные первыми
  'СЗВ-СТАЖ','СЗВ-М','2-НДФЛ','6-НДФЛ','3-НДФЛ','4-ФСС','ЕФС-1',
  'НДС','НДФЛ','ОС','НМА','ФИФО','ЛИФО','ПКО','РКО','ПБУ','ЕНС','УСН','ОСН','ОСВ',
  'ГТД','УПД','СЗВ','ФСС','ПФР','ИФНС','ФНС','МПЗ','ТМЦ','НЗП','ГСМ','ЕНВД',
  'РСВ','АТТ','НТТ','ККТ','БСО','КУДиР','БИК','ИНН','КПП','ОГРН','ОКВЭД','ОКАТО','СНИЛС',
  'Дт','Кт','СБП','ЕРС','ЕГАИС','МЧЦД',
]

// Документы и объекты 1С (фразы — длинные первыми).
const DOCUMENTS = [
  'Поступление товаров и услуг','Реализация товаров и услуг',
  'Принятие к учету ОС','Принятие к учету НМА',
  'Списание с расчетного счета','Поступление на расчетный счет',
  'Расходный кассовый ордер','Приходный кассовый ордер',
  'Инвентаризация товаров на складе',
  'Формирование записей книги покупок','Формирование записей книги продаж',
  'Переоценка валютных средств',
  'Отчет производства за смену',
  'Корректировка долга','Акт сверки взаиморасчетов',
  'Загрузка выписки','Платежное требование',
  'Платежное поручение','Счет-фактура','Счет-фактуры',
  'Авансовый отчет','Закрытие месяца','Принятие к учету',
  'Инвентаризация','Списание товаров','Перемещение товаров',
  'Этап производства','Выпуск продукции','Регламентная операция',
  'Начисление зарплаты','Начисление отпуска',
  'Отпуск','Увольнение','Прием на работу','Больничный лист','Командировка',
  'Справочник','Документ','Отчет','Регистр','Обработка',
  'Учетная политика','Справка-расчет','Бухгалтерская справка','Ручная операция',
  'Ведомость в банк','Ведомость в кассу','Расчетный лист','Табель',
  'Справка 2-НДФЛ','Акт о списании',
]

// Отрицания, ограничения, обязательность.
// Краткое «не» обрабатывается отдельно (см. NE_WORD_RE).
const NEGATIONS = [
  'нельзя','невозможно','исключительно','обязательно','обязательны','обязателен',
  'запрещено','запрещается','ни в коем случае','ни при каких условиях',
  'не более','не менее','не может','не допускается','не требуется',
  'не входит','не относится','не является','не должно','не могут','не содержит',
  'не допускает','не предусмотрено','не разрешается','не следует',
  'только','всегда','никогда',
]

// Логические маркеры для вариантов ответа.
const LOGICAL = [
  'Все перечисленные','все перечисленные',
  'Все перечисленное','все перечисленное',
  'Ничего из перечисленного','ничего из перечисленного',
  'Любую из перечисленных','любую из перечисленных',
  'Любое из перечисленных','любое из перечисленных',
  'Верны ответы','верны ответы',
  'Верно только','верно только',
  'Верно все','верно все',
  'Только одно','только одно',
  'Ни одно','ни одно',
  'Верны пункты','верны пункты',
  'Только верно','только верно',
  'Верны варианты','верны варианты',
  'Только правильный','только правильный',
]

// Единицы измерения для лимитов.
const LIMIT_UNITS = 'рублей|рубля|руб\\.?|тыс\\.?|млн|млрд|месяцев|месяца|месяц|суток|сутки|дней|дня|день|лет|года|год|кварталов|квартала|квартал|раза|раз|копеек|коп\\.?|тысяч|тысячи|тысяча|процентов|процент|неделя|недели|недель'

const sortByLenDesc = (a: string, b: string) => b.length - a.length
const alt = (words: string[]) => words.slice().sort(sortByLenDesc).map(escapeRe).join('|')

// Совместимые с любыми браузерами границы слова (без lookbehind).
// Левая граница — capture group 1 (может быть пустой при `^`).
// Правая граница — lookahead (поддерживается везде).
const LB = '(^|[^A-Za-zА-Яа-яЁё0-9])'
const RB = '(?=$|[^A-Za-zА-Яа-яЁё0-9])'

// Ограничение для account: НЕ после него единица лимита (иначе это количество).
const NO_LIMIT_AFTER = `(?!\\s*(?:%|${LIMIT_UNITS})${RB})`

// Шаблоны (компилируются один раз).
// Для account: негативный lookahead — после счёта не должно быть цифры или десятичной части (.,NN).
// Но точка в конце предложения допустима (т.е. "19." — это конец предложения, а не "19.5").
const ACCOUNT_RE_SRC = `${LB}(?:${alt(ACCOUNTS)})(?!(?:[.,]\\d|\\d))${RB}${NO_LIMIT_AFTER}`
const ABBR_RE_SRC     = `${LB}(?:${alt(ABBRS)})${RB}`
const DOC_RE_SRC      = `${LB}(?:${alt(DOCUMENTS)})${RB}`
// Negation и Logical — case-insensitive, чтобы ловить «Не допускается», «Только», и т.д.
const NEG_RE_SRC      = `${LB}(?:${alt(NEGATIONS)})${RB}`
const LOG_RE_SRC      = `${LB}(?:${alt(LOGICAL)})${RB}`
// Limit: число (с разделителями тысяч и десятичной частью) + единица.
const LIMIT_RE_SRC    = `${LB}\\d{1,3}(?:[\\s\\u00A0]?\\d{3})*(?:[.,]\\d{1,2})?\\s*(?:%|${LIMIT_UNITS})${RB}`
// Краткое «не» как отдельное слово (НЕ в составе слов типа «неправильный»).
const NE_RE_SRC       = `${LB}не${RB}`

type CompiledCat = { cat: HighlightCat; re: RegExp }
let _compiled: CompiledCat[] | null = null

function getCompiled(): CompiledCat[] {
  if (_compiled) return _compiled
  _compiled = [
    // Порядок важен: более «специфичные» категории первыми.
    { cat: 'logical',  re: new RegExp(LOG_RE_SRC, 'gi') },
    { cat: 'document', re: new RegExp(DOC_RE_SRC, 'g') },
    { cat: 'negation', re: new RegExp(NEG_RE_SRC, 'gi') },
    { cat: 'abbr',     re: new RegExp(ABBR_RE_SRC, 'g') },
    { cat: 'limit',    re: new RegExp(LIMIT_RE_SRC, 'gi') },
    { cat: 'account',  re: new RegExp(ACCOUNT_RE_SRC, 'g') },
    // Отдельное «не» — последним, чтобы не перебить более длинные формы.
    { cat: 'negation', re: new RegExp(NE_RE_SRC, 'gi') },
  ]
  return _compiled
}

type HMatch = { start: number; end: number; text: string; cat: HighlightCat }

function findAllMatches(text: string): HMatch[] {
  const compiled = getCompiled()
  const matches: HMatch[] = []
  for (const { cat, re } of compiled) {
    re.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(text)) !== null) {
      // LB = (^|[^...]) — capture group 1; длина = m[1].length
      const leading = m[1] ? m[1].length : 0
      const start = m.index + leading
      const content = m[0].slice(leading)
      // На случай нулевого матча (теоретически невозможно, но защита от зацикливания)
      if (content.length === 0) {
        re.lastIndex = m.index + 1
        continue
      }
      matches.push({ start, end: start + content.length, text: content, cat })
    }
  }
  return matches
}

function dedupeMatches(matches: HMatch[]): HMatch[] {
  // Сортируем по позиции, при равенстве — более длинный впереди.
  matches.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start))
  const filtered: HMatch[] = []
  let lastEnd = -1
  for (const mt of matches) {
    if (mt.start >= lastEnd) {
      filtered.push(mt)
      lastEnd = mt.end
    }
  }
  return filtered
}

export function Highlight({ text, enabled = true }: { text: string; enabled?: boolean }) {
  if (!enabled || !text) return <>{text}</>

  const matches = dedupeMatches(findAllMatches(text))
  if (matches.length === 0) return <>{text}</>

  const parts: React.ReactNode[] = []
  let pos = 0
  matches.forEach((mt, i) => {
    if (mt.start > pos) parts.push(text.slice(pos, mt.start))
    parts.push(
      <mark key={i} className={CAT_STYLE[mt.cat]}>
        {mt.text}
      </mark>
    )
    pos = mt.end
  })
  if (pos < text.length) parts.push(text.slice(pos))

  return <>{parts}</>
}

export const HIGHLIGHT_CATEGORIES: { cat: HighlightCat; label: string; example: string; style: string }[] = [
  { cat: 'account',  label: 'Счета БУ',                example: '50, 68.2',           style: CAT_STYLE.account },
  { cat: 'abbr',     label: 'Аббревиатуры',            example: 'НДС, ПКО',           style: CAT_STYLE.abbr },
  { cat: 'document', label: 'Документы 1С',            example: 'Платежное поручение',style: CAT_STYLE.document },
  { cat: 'negation', label: 'Отрицания / ограничения', example: 'не, только, нельзя', style: CAT_STYLE.negation },
  { cat: 'limit',    label: 'Лимиты и сроки',          example: '100 000 рублей',     style: CAT_STYLE.limit },
  { cat: 'logical',  label: 'Логические маркеры',      example: 'Все перечисленные',  style: CAT_STYLE.logical },
]

export function HighlightLegend({ className = '', compact = false }: { className?: string; compact?: boolean }) {
  return (
    <div className={`flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] ${compact ? '' : 'p-3 bg-muted/30 rounded-lg border'} ${className}`}>
      {HIGHLIGHT_CATEGORIES.map(c => (
        <div key={c.cat} className="flex items-center gap-1.5">
          <span className={`px-1.5 py-0.5 rounded ${c.style}`}>{c.example}</span>
          <span className="text-muted-foreground">— {c.label}</span>
        </div>
      ))}
    </div>
  )
}
