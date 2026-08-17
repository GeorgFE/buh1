'use client'

// Режим «Топ-30 вопросов на раздел» — экспресс-курс за 30 минут.
//
// Цветовая ПОДСКАЗКА: у каждого вопроса — цветной бейдж с названием подтемы
// из учебника. Тот же цвет используется в учебнике (вкладка «Учебник»),
// поэтому по цвету бейджа можно найти теорию или прямой ответ.
//
// Два режима просмотра:
//   1. Флешкарты — карточка с вопросом, клик/Space — раскрыть ответ.
//   2. Список — все 30 вопросов раздела аккордеоном.
//
// Прогресс (отмеченные «знаю» / просмотренные) хранится в localStorage.

import { useState, useEffect, useMemo, useCallback } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  HelpCircle,
  CheckCircle2,
  Search,
  Sparkles,
  Brain,
  RotateCcw,
  List,
  LayoutGrid,
  Lightbulb,
  X,
  CheckCheck,
  BookOpen,
} from 'lucide-react'
import {
  TOP_SECTIONS,
  ALL_TOP_QUESTIONS,
  TOP_TOTAL,
  sectionProgress,
  TOP_STORAGE_KEY,
  TOP_REVIEWED_KEY,
  type TopQuestion,
} from '@/lib/top-questions-data'
import { getTicketHint, getSectionTopics, PALETTE, type TicketHint } from '@/lib/study-hints'
import { TicketImage } from '@/components/ticket-image'

type Mode = 'flash' | 'list'

// Образцы цветов для мини-палитры в hero-блоке (первые 8).
const HINT_SAMPLE_COLORS = PALETTE.slice(0, 8)

function loadSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return new Set()
    const arr = JSON.parse(raw) as string[]
    return new Set(arr)
  } catch {
    return new Set()
  }
}

function saveSet(key: string, set: Set<string>) {
  try {
    localStorage.setItem(key, JSON.stringify([...set]))
  } catch {
    /* noop */
  }
}

export function TopQuestionsView({ onOpenTutorial }: { onOpenTutorial?: (sectionId: number, topicIdx: number) => void } = {}) {
  const [selectedSection, setSelectedSection] = useState<number | null>(null)
  const [mode, setMode] = useState<Mode>('flash')
  const [knownIds, setKnownIds] = useState<Set<string>>(new Set())
  const [reviewedIds, setReviewedIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    setKnownIds(loadSet(TOP_STORAGE_KEY))
    setReviewedIds(loadSet(TOP_REVIEWED_KEY))
  }, [])

  const toggleKnown = useCallback((id: string) => {
    setKnownIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      saveSet(TOP_STORAGE_KEY, next)
      return next
    })
  }, [])

  const markReviewed = useCallback((id: string) => {
    setReviewedIds((prev) => {
      if (prev.has(id)) return prev
      const next = new Set(prev)
      next.add(id)
      saveSet(TOP_REVIEWED_KEY, next)
      return next
    })
  }, [])

  const resetSection = useCallback((sectionId: number) => {
    const sec = TOP_SECTIONS.find((s) => s.id === sectionId)
    if (!sec) return
    if (!confirm(`Сбросить прогресс по разделу «${sec.short}»?`)) return
    const ids = new Set(sec.questions.map((q) => q.id))
    setKnownIds((prev) => {
      const next = new Set(prev)
      ids.forEach((id) => next.delete(id))
      saveSet(TOP_STORAGE_KEY, next)
      return next
    })
    setReviewedIds((prev) => {
      const next = new Set(prev)
      ids.forEach((id) => next.delete(id))
      saveSet(TOP_REVIEWED_KEY, next)
      return next
    })
  }, [])

  if (selectedSection !== null) {
    const sec = TOP_SECTIONS.find((s) => s.id === selectedSection)
    if (!sec) return null
    return (
      <SectionDetail
        section={sec}
        mode={mode}
        setMode={setMode}
        knownIds={knownIds}
        reviewedIds={reviewedIds}
        toggleKnown={toggleKnown}
        markReviewed={markReviewed}
        onBack={() => setSelectedSection(null)}
        onReset={() => resetSection(sec.id)}
        onOpenTutorial={onOpenTutorial}
      />
    )
  }

  return (
    <SectionsGrid
      knownIds={knownIds}
      reviewedIds={reviewedIds}
      onSelect={setSelectedSection}
      onResetAll={() => {
        if (!confirm('Сбросить весь прогресс по топ-30?')) return
        setKnownIds(new Set())
        setReviewedIds(new Set())
        saveSet(TOP_STORAGE_KEY, new Set())
        saveSet(TOP_REVIEWED_KEY, new Set())
      }}
    />
  )
}

/* ───────────────────────── Сетка разделов ───────────────────────── */

function SectionsGrid({
  knownIds,
  reviewedIds,
  onSelect,
  onResetAll,
}: {
  knownIds: Set<string>
  reviewedIds: Set<string>
  onSelect: (id: number) => void
  onResetAll: () => void
}) {
  const totalKnown = ALL_TOP_QUESTIONS.filter((q) => knownIds.has(q.id)).length
  const totalReviewed = ALL_TOP_QUESTIONS.filter((q) => reviewedIds.has(q.id)).length
  const pct = Math.round((totalKnown / TOP_TOTAL) * 100)

  return (
    <div className="space-y-6">
      {/* Hero-блок */}
      <Card className="overflow-hidden border-0 bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-700 text-white shadow-xl shadow-emerald-900/20">
        <div
          className="absolute inset-0 opacity-[0.12] pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 15% 50%, rgba(255,255,255,0.5) 0%, transparent 45%), radial-gradient(circle at 85% 20%, rgba(255,255,255,0.35) 0%, transparent 40%)',
          }}
        />
        <CardContent className="relative p-6 md:p-8">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-5">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="bg-white/20 backdrop-blur-md rounded-xl p-2 ring-1 ring-white/30">
                  <Sparkles className="w-5 h-5" />
                </div>
                <Badge className="bg-white/20 text-white border-white/30 hover:bg-white/30">
                  14 разделов · по 30 топ-вопросов
                </Badge>
              </div>
              <h2 className="text-2xl md:text-3xl font-bold tracking-tight">
                Экспресс-курс за 30 минут
              </h2>
              <p className="text-white/85 text-sm md:text-base max-w-xl leading-relaxed">
                Топ-{TOP_TOTAL} самых важных вопросов. У каждого вопроса —{' '}
                <strong className="text-white">цветной бейдж-подсказка</strong>:
                он указывает на блок теории в учебнике. Найди блок{' '}
                <BookOpen className="inline w-3.5 h-3.5" /> того же цвета во вкладке
                «Учебник» — там теория или прямой ответ.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-1 text-sm">
                <div className="flex items-center gap-1.5">
                  <CheckCheck className="w-4 h-4 text-emerald-200" />
                  <span className="font-semibold tabular-nums">{totalKnown}</span>
                  <span className="text-white/70">/ {TOP_TOTAL} выучено</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Eye className="w-4 h-4 text-cyan-200" />
                  <span className="font-semibold tabular-nums">{totalReviewed}</span>
                  <span className="text-white/70">просмотрено</span>
                </div>
              </div>
            </div>
            {/* Кольцо прогресса */}
            <div className="flex-shrink-0 flex items-center gap-4">
              <ProgressRing value={pct} />
              <Button
                variant="ghost"
                size="sm"
                onClick={onResetAll}
                className="text-white/80 hover:text-white hover:bg-white/15 gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Сброс
              </Button>
            </div>
          </div>
          {/* Мини-палитра цветов подсказок */}
          <div className="mt-5 pt-4 border-t border-white/20">
            <p className="text-xs text-white/70 mb-2 font-medium flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              Цвет бейджа = блок теории в учебнике. Примеры:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {HINT_SAMPLE_COLORS.map((c) => (
                <span
                  key={c.id}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-white/15 border border-white/20"
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${c.twDot}`} />
                  {c.name}
                </span>
              ))}
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] text-white/60">
                …и еще {PALETTE.length - HINT_SAMPLE_COLORS.length} цветов
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Сетка разделов */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {TOP_SECTIONS.map((s) => {
          const known = sectionProgress(s.id, knownIds)
          const reviewed = s.questions.filter((q) => reviewedIds.has(q.id)).length
          const total = s.questions.length
          const secPct = Math.round((known / total) * 100)
          const isDone = known === total
          return (
            <Card
              key={s.id}
              className="group relative overflow-hidden hover:shadow-lg hover:-translate-y-0.5 transition-all cursor-pointer border-border/60"
              onClick={() => onSelect(s.id)}
            >
              {/* Цветная полоса сверху */}
              <div className={`h-1.5 ${s.color}`} />
              <CardContent className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`flex-shrink-0 w-9 h-9 rounded-lg ${s.color} text-white flex items-center justify-center font-bold text-sm shadow-sm`}
                    >
                      {s.id}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-sm leading-tight truncate">{s.short}</h3>
                      <p className="text-[11px] text-muted-foreground truncate">{s.title}</p>
                    </div>
                  </div>
                  {isDone && (
                    <Badge className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-0 flex-shrink-0">
                      <Check className="w-3 h-3 mr-0.5" />
                      Готово
                    </Badge>
                  )}
                </div>

                <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                  {s.description}
                </p>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">
                      Топ-{total} из {s.questions[0]?.poolTotal ?? s.total}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {known}/{total}
                    </span>
                  </div>
                  <Progress value={secPct} className="h-1.5" />
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <Eye className="w-3 h-3" />
                    {reviewed} просмотрено
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs gap-1 opacity-70 group-hover:opacity-100"
                  >
                    Изучать
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}

function ProgressRing({ value }: { value: number }) {
  const r = 34
  const c = 2 * Math.PI * r
  const offset = c - (value / 100) * c
  return (
    <div className="relative w-24 h-24 flex-shrink-0">
      <svg className="w-24 h-24 -rotate-90" viewBox="0 0 80 80">
        <circle cx="40" cy="40" r={r} fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="6" />
        <circle
          cx="40"
          cy="40"
          r={r}
          fill="none"
          stroke="white"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className="transition-all duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold tabular-nums">{value}%</span>
        <span className="text-[10px] text-white/70 -mt-0.5">выучено</span>
      </div>
    </div>
  )
}

/* ───────────────────── Детальный вид раздела ───────────────────── */

function SectionDetail({
  section,
  mode,
  setMode,
  knownIds,
  reviewedIds,
  toggleKnown,
  markReviewed,
  onBack,
  onReset,
  onOpenTutorial,
}: {
  section: (typeof TOP_SECTIONS)[number]
  mode: Mode
  setMode: (m: Mode) => void
  knownIds: Set<string>
  reviewedIds: Set<string>
  toggleKnown: (id: string) => void
  markReviewed: (id: string) => void
  onBack: () => void
  onReset: () => void
  onOpenTutorial?: (sectionId: number, topicIdx: number) => void
}) {
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    if (!query.trim()) return section.questions
    const q = query.toLowerCase()
    return section.questions.filter(
      (t) =>
        t.question.toLowerCase().includes(q) ||
        t.answer.toLowerCase().includes(q) ||
        (t.logic ?? '').toLowerCase().includes(q) ||
        (t.mnemonic ?? '').toLowerCase().includes(q),
    )
  }, [section, query])

  const known = sectionProgress(section.id, knownIds)
  const total = section.questions.length
  const pct = Math.round((known / total) * 100)

  return (
    <div className="space-y-4">
      {/* Шапка раздела */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <Button variant="ghost" size="sm" onClick={onBack} className="gap-1.5 -ml-2">
            <ChevronLeft className="w-4 h-4" />
            Все разделы
          </Button>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 text-sm">
              <Badge variant="outline" className="gap-1">
                <CheckCheck className="w-3 h-3 text-emerald-500" />
                {known}/{total}
              </Badge>
              <span className="text-muted-foreground text-xs">выучено</span>
            </div>
            <Button variant="ghost" size="sm" onClick={onReset} className="gap-1.5 text-xs">
              <RotateCcw className="w-3.5 h-3.5" />
              Сброс
            </Button>
          </div>
        </div>

        <Card className={`overflow-hidden border-0 ${section.color} text-white`}>
          <CardContent className="p-5 flex items-center gap-4">
            <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center font-bold text-lg ring-1 ring-white/30">
              {section.id}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg md:text-xl font-bold leading-tight">{section.title}</h2>
              <p className="text-white/80 text-xs mt-0.5">
                Топ-{total} из {section.questions[0]?.poolTotal ?? section.total} · {section.description}
              </p>
            </div>
            <div className="hidden sm:block text-right flex-shrink-0">
              <div className="text-2xl font-bold tabular-nums">{pct}%</div>
              <Progress value={pct} className="h-1.5 w-24 bg-white/20 [&>div]:bg-white" />
            </div>
          </CardContent>
        </Card>

        {/* Переключатель режима + поиск */}
        <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
          <div className="inline-flex rounded-lg border bg-muted/50 p-0.5 self-start">
            <button
              onClick={() => setMode('flash')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                mode === 'flash'
                  ? 'bg-background shadow-sm text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Флешкарты
            </button>
            <button
              onClick={() => setMode('list')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                mode === 'list'
                  ? 'bg-background shadow-sm text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Список
            </button>
          </div>
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск по вопросам и ответам…"
              className="pl-8 pr-8 h-9 text-sm"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Легенда тем раздела — цвет = блок в учебнике */}
      <SectionTopicLegend sectionId={section.id} onOpenTutorial={onOpenTutorial} />

      {/* Контент */}
      {filtered.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="p-10 text-center text-muted-foreground text-sm">
            <Search className="w-8 h-8 mx-auto mb-2 opacity-40" />
            Ничего не найдено по запросу «{query}»
          </CardContent>
        </Card>
      ) : mode === 'flash' ? (
        <FlashMode
          questions={filtered}
          knownIds={knownIds}
          toggleKnown={toggleKnown}
          markReviewed={markReviewed}
          sectionColor={section.color}
          onOpenTutorial={onOpenTutorial}
        />
      ) : (
        <ListMode
          questions={filtered}
          knownIds={knownIds}
          toggleKnown={toggleKnown}
          markReviewed={markReviewed}
          onOpenTutorial={onOpenTutorial}
        />
      )}
    </div>
  )
}

/* ───────────── Легенда тем раздела (цвет → блок учебника) ───────────── */

function SectionTopicLegend({
  sectionId,
  onOpenTutorial,
}: {
  sectionId: number
  onOpenTutorial?: (sectionId: number, topicIdx: number) => void
}) {
  const topics = getSectionTopics(sectionId)
  if (topics.length === 0) return null
  return (
    <Card className="border-dashed bg-muted/30">
      <CardContent className="p-4">
        <div className="flex items-center gap-1.5 mb-3 text-xs font-semibold text-muted-foreground">
          <BookOpen className="w-3.5 h-3.5" />
          Темы раздела — цвет бейджа у вопроса = цвет блока в учебнике
        </div>
        <div className="flex flex-wrap gap-1.5">
          {topics.map((t) => (
            <button
              key={t.idx}
              onClick={() => onOpenTutorial?.(sectionId, t.idx)}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium border transition-all hover:scale-105 hover:shadow-sm"
              style={undefined}
            >
              <span className={`w-2.5 h-2.5 rounded-full ${t.color.twDot}`} />
              <span className={`${t.color.twText} ${t.color.twTextDark}`}>{t.title}</span>
              <span className="text-muted-foreground/60 tabular-nums">{t.ticketCount}</span>
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

/* ───────────────────────── Режим флешкарт ───────────────────────── */

/** Цветной бейдж-подсказка: показывает к какой теме учебника относится вопрос. */
function HintBadge({
  hint,
  onOpen,
  size = 'md',
}: {
  hint: TicketHint
  onOpen?: (sectionId: number, topicIdx: number) => void
  size?: 'sm' | 'md'
}) {
  const c = hint.color
  return (
    <button
      onClick={() => onOpen?.(hint.sectionId, hint.topicIdx)}
      title={`Теория в учебнике: «${hint.topicTitle}». Клик — открыть.`}
      className={`inline-flex items-center gap-1.5 rounded-md border font-medium transition-all hover:scale-105 hover:shadow-sm ${c.twBg} ${c.twBgDark} ${c.twText} ${c.twTextDark} ${c.twBorder} ${c.twBorderDark} ${
        size === 'sm' ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-1 text-[11px]'
      }`}
    >
      <span className={`w-2.5 h-2.5 rounded-full ${c.twDot} flex-shrink-0`} />
      <span className="truncate max-w-[200px]">{hint.topicTitle}</span>
      <BookOpen className="w-3 h-3 flex-shrink-0 opacity-60" />
    </button>
  )
}

function FlashMode({
  questions,
  knownIds,
  toggleKnown,
  markReviewed,
  sectionColor,
  onOpenTutorial,
}: {
  questions: TopQuestion[]
  knownIds: Set<string>
  toggleKnown: (id: string) => void
  markReviewed: (id: string) => void
  sectionColor: string
  onOpenTutorial?: (sectionId: number, topicIdx: number) => void
}) {
  const [idx, setIdx] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const q = questions[idx]
  const isKnown = q ? knownIds.has(q.id) : false
  const hint = q ? getTicketHint(q.id) : null

  // сброс при смене набора
  useEffect(() => {
    setIdx(0)
    setRevealed(false)
  }, [questions])

  // отметка просмотрено при показе
  useEffect(() => {
    if (q) markReviewed(q.id)
  }, [q?.id])

  const next = useCallback(() => {
    setRevealed(false)
    setIdx((i) => Math.min(i + 1, questions.length - 1))
  }, [questions.length])

  const prev = useCallback(() => {
    setRevealed(false)
    setIdx((i) => Math.max(i - 1, 0))
  }, [])

  const flip = useCallback(() => setRevealed((v) => !v), [])

  // клавиатура: Space=перевернуть, ←→=навигация, K=отметить, Esc
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        flip()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        next()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        prev()
      } else if (e.key.toLowerCase() === 'k' && q) {
        e.preventDefault()
        toggleKnown(q.id)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [flip, next, prev, q, toggleKnown])

  if (!q) return null

  return (
    <div className="space-y-4">
      {/* Прогресс-бар по карточкам + бейдж-подсказка */}
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-sm font-semibold tabular-nums whitespace-nowrap">
          {idx + 1} / {questions.length}
        </span>
        <Progress value={((idx + 1) / questions.length) * 100} className="h-1.5 flex-1 min-w-[100px]" />
        {hint && (
          <HintBadge hint={hint} onOpen={onOpenTutorial} />
        )}
      </div>

      {/* Карточка */}
      <div className="grid gap-4">
        {/* Вопрос */}
        <Card className="border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 overflow-hidden">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold text-amber-700 dark:text-amber-300">
              <span className="flex-shrink-0 w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center">
                <HelpCircle className="w-4 h-4" />
              </span>
              Вопрос
              <Badge variant="outline" className="ml-auto text-[10px] font-mono border-amber-300 text-amber-600 dark:border-amber-800 dark:text-amber-400">
                № {q.number}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <p className="text-base md:text-lg leading-relaxed">
              {q.question}
            </p>
            {q.images && q.images.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-3">
                {q.images.map((src) => (
                  <TicketImage key={src} src={src} alt={`Скриншот к вопросу ${q.id}`} />
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Ответ — раскрывается */}
        <Card
          className={`border-emerald-200 dark:border-emerald-900/60 overflow-hidden transition-all ${
            revealed
              ? 'bg-emerald-50/50 dark:bg-emerald-950/20 opacity-100'
              : 'bg-muted/30 opacity-60'
          }`}
        >
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              <span className="flex-shrink-0 w-7 h-7 rounded-lg bg-emerald-500 text-white flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </span>
              Ответ
              {revealed && isKnown && (
                <Badge className="ml-auto bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-0">
                  <Check className="w-3 h-3 mr-0.5" />
                  Выучено
                </Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {revealed ? (
              <div className="space-y-3">
                <p className="text-base md:text-lg leading-relaxed font-medium">
                  {q.correctOption ?? q.answer}
                </p>
                {q.logic && (
                  <div className="flex gap-2 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50">
                    <Brain className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                    <div className="text-xs leading-relaxed">
                      <span className="font-semibold text-amber-700 dark:text-amber-300">Логика: </span>
                      <span className="text-amber-900/80 dark:text-amber-200/80">{q.logic}</span>
                    </div>
                  </div>
                )}
                {q.mnemonic && (
                  <div className="flex gap-2 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50">
                    <Lightbulb className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                    <div className="text-xs leading-relaxed">
                      <span className="font-semibold text-amber-700 dark:text-amber-300">Мнемоника: </span>
                      <span className="text-amber-900/80 dark:text-amber-200/80">{q.mnemonic}</span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <button
                onClick={flip}
                className="w-full py-4 text-sm text-muted-foreground hover:text-foreground flex items-center justify-center gap-2 rounded-lg hover:bg-muted/50 transition-colors"
              >
                <Eye className="w-4 h-4" />
                Нажмите, чтобы показать ответ
                <kbd className="px-1.5 py-0.5 rounded border bg-background font-mono text-[10px]">Space</kbd>
              </button>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Управление */}
      <div className="flex flex-wrap items-center justify-between gap-2 sticky bottom-3 z-10">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={prev} disabled={idx === 0} className="gap-1.5">
            <ChevronLeft className="w-4 h-4" />
            Назад
          </Button>
          <Button variant="outline" size="sm" onClick={next} disabled={idx === questions.length - 1} className="gap-1.5">
            Вперёд
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={flip}
            className="gap-1.5"
          >
            {revealed ? (
              <>
                <EyeOff className="w-4 h-4" />
                Скрыть
              </>
            ) : (
              <>
                <Eye className="w-4 h-4" />
                Показать ответ
              </>
            )}
          </Button>
          <Button
            size="sm"
            onClick={() => toggleKnown(q.id)}
            className={`gap-1.5 ${
              isKnown
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : ''
            }`}
            variant={isKnown ? 'default' : 'outline'}
          >
            <Check className="w-4 h-4" />
            {isKnown ? 'Выучено' : 'Отметить выученным'}
            <kbd className="hidden md:inline-flex h-4 select-none items-center rounded border border-current/30 px-1 font-mono text-[10px] opacity-70">
              K
            </kbd>
          </Button>
        </div>
      </div>

      {/* Подсказка по горячим клавишам */}
      <p className="text-center text-[11px] text-muted-foreground">
        Горячие клавиши: <kbd className="px-1 py-0.5 rounded border bg-muted font-mono text-[10px]">Space</kbd> —
        показать/скрыть ответ · <kbd className="px-1 py-0.5 rounded border bg-muted font-mono text-[10px]">←</kbd>{' '}
        <kbd className="px-1 py-0.5 rounded border bg-muted font-mono text-[10px]">→</kbd> — листать ·{' '}
        <kbd className="px-1 py-0.5 rounded border bg-muted font-mono text-[10px]">K</kbd> — отметить выученным
      </p>
    </div>
  )
}

/* ───────────────────────── Режим списка ───────────────────────── */

function ListMode({
  questions,
  knownIds,
  toggleKnown,
  markReviewed,
  onOpenTutorial,
}: {
  questions: TopQuestion[]
  knownIds: Set<string>
  toggleKnown: (id: string) => void
  markReviewed: (id: string) => void
  onOpenTutorial?: (sectionId: number, topicIdx: number) => void
}) {
  return (
    <div className="space-y-3">
      <Accordion type="multiple" className="space-y-2.5">
        {questions.map((q, i) => {
          const isKnown = knownIds.has(q.id)
          const hint = getTicketHint(q.id)
          return (
            <AccordionItem
              key={q.id}
              value={q.id}
              className={`border rounded-lg overflow-hidden transition-colors relative ${
                isKnown
                  ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/30 dark:bg-emerald-950/10'
                  : 'border-border/60 bg-card'
              }`}
            >
              {/* Цветная левая полоса — цвет темы учебника */}
              {hint && (
                <div
                  className={`absolute left-0 top-0 bottom-0 w-1 ${hint.color.twBar}`}
                  title={`Тема: ${hint.topicTitle}`}
                />
              )}
              <AccordionTrigger
                className="hover:no-underline px-4 py-3 pl-5 group"
                onClick={() => markReviewed(q.id)}
              >
                <div className="flex items-start gap-3 text-left flex-1 min-w-0 pr-2">
                  <span
                    className={`flex-shrink-0 w-7 h-7 rounded-md flex items-center justify-center text-xs font-bold ${
                      isKnown
                        ? 'bg-emerald-500 text-white'
                        : 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                    }`}
                  >
                    {isKnown ? <Check className="w-4 h-4" /> : i + 1}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm leading-snug line-clamp-2">
                      {q.question}
                    </p>
                    {hint && <HintBadge hint={hint} onOpen={onOpenTutorial} size="sm" />}
                  </div>
                  {isKnown && (
                    <Badge className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-0 flex-shrink-0">
                      <Check className="w-3 h-3 mr-0.5" />
                      OK
                    </Badge>
                  )}
                </div>
              </AccordionTrigger>
              <AccordionContent className="px-4 pb-4 pt-0 space-y-3">
                {/* Ответ */}
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 p-3">
                  <div className="flex items-center gap-1.5 mb-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Ответ
                  </div>
                  <p className="text-sm leading-relaxed font-medium">
                    {q.correctOption ?? q.answer}
                  </p>
                </div>
                {/* Логика */}
                {q.logic && (
                  <div className="flex gap-2 rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 p-3">
                    <Brain className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                    <div className="text-xs leading-relaxed">
                      <span className="font-semibold text-amber-700 dark:text-amber-300">Логика: </span>
                      {q.logic}
                    </div>
                  </div>
                )}
                {/* Мнемоника */}
                {q.mnemonic && (
                  <div className="flex gap-2 rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 p-3">
                    <Lightbulb className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                    <div className="text-xs leading-relaxed">
                      <span className="font-semibold text-amber-700 dark:text-amber-300">Мнемоника: </span>
                      {q.mnemonic}
                    </div>
                  </div>
                )}
                {/* Изображения */}
                {q.images && q.images.length > 0 && (
                  <div className="flex flex-wrap gap-3">
                    {q.images.map((src) => (
                      <TicketImage key={src} src={src} alt={`Скриншот к вопросу ${q.id}`} />
                    ))}
                  </div>
                )}
                {/* Кнопки */}
                <div className="flex justify-end items-center gap-2 pt-1">
                  {hint && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onOpenTutorial?.(hint.sectionId, hint.topicIdx)}
                      className="gap-1.5 h-8 text-xs"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      В учебник
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant={isKnown ? 'default' : 'outline'}
                    onClick={() => toggleKnown(q.id)}
                    className={`gap-1.5 h-8 ${
                      isKnown ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : ''
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    {isKnown ? 'Выучено' : 'Отметить выученным'}
                  </Button>
                </div>
              </AccordionContent>
            </AccordionItem>
          )
        })}
      </Accordion>
    </div>
  )
}
