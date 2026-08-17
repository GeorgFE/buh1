'use client'

import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import {
  Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter,
} from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Clock, BookOpen, Zap, Target, CheckCircle2, AlertTriangle, Lightbulb,
  ChevronDown, ChevronUp, ChevronLeft, ChevronRight, RotateCcw,
  GraduationCap, Code2, FileText, Table2, ListChecks, Sparkles, Award,
  TimerReset, ArrowRight, Trophy, XCircle, Bookmark, BookmarkCheck, Search,
  Layers, BookMarked, FileQuestion, Settings, Building2, ScanLine,
  Volume2,
} from 'lucide-react'
import { DETAILED_GUIDE, type DetailedBlock, type DetailedModule } from '@/lib/detailed-guide-data'
import { AudioNarration } from '@/components/audio-narration'
import { getTicketHint, getSectionTopics, PALETTE, type HintColor } from '@/lib/study-hints'

// ============================================================
// Цветовые подсказки: каждый билет относится к подтеме учебника.
// Цвет бейджа = цвет блока теории в учебнике (и в методичке PDF).
// ============================================================

/** Компактный цветной бейдж-подсказка для билета. */
function TicketHintBadge({ ticketId }: { ticketId: string }) {
  const hint = getTicketHint(ticketId)
  if (!hint) return null
  const c = hint.color
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${c.twBg} ${c.twBgDark} ${c.twText} ${c.twTextDark} ${c.twBorder} ${c.twBorderDark}`}
      title={`Цвет подсказки: ${c.name} (#${c.hex}). Тема учебника: «${hint.topicTitle}». Кликни в учебник, найди блок того же цвета.`}
    >
      <span className={`h-2 w-2 rounded-full ${c.twDot}`} />
      <span className="truncate max-w-[160px]">{hint.topicTitle}</span>
    </span>
  )
}

/** Линейка цветных точек для списка билетов (entry / trap / remember). */
function TicketsColorDots({ ticketIds }: { ticketIds: string[] }) {
  if (!ticketIds.length) return null
  const hints = ticketIds
    .map((id) => getTicketHint(id))
    .filter((h): h is NonNullable<typeof h> => h !== null)
  if (!hints.length) return null
  // Уникальные цвета по id цвета
  const unique = new Map<string, HintColor>()
  for (const h of hints) unique.set(h.color.id, h.color)
  const colors = Array.from(unique.values())
  return (
    <span className="inline-flex items-center gap-1 ml-1" title="Цвета тем связанных билетов">
      {colors.slice(0, 8).map((c) => (
        <span key={c.id} className={`h-2.5 w-2.5 rounded-full ${c.twDot}`} title={c.name} />
      ))}
      {colors.length > 8 && (
        <span className="text-[10px] text-muted-foreground">+{colors.length - 8}</span>
      )}
    </span>
  )
}

/** Мини-палитра тем раздела (для шапки модуля). */
function SectionTopicStrip({ sectionId }: { sectionId: number }) {
  const topics = getSectionTopics(sectionId)
  if (!topics.length) return null
  return (
    <div className="mt-3 rounded-md border bg-muted/20 p-2">
      <div className="mb-1.5 flex items-center gap-1.5">
        <BookOpen className="h-3 w-3 text-muted-foreground" />
        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Цвета подсказок тем раздела ({topics.length})
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {topics.map((t) => (
          <span
            key={t.idx}
            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] ${t.color.twBg} ${t.color.twBgDark} ${t.color.twText} ${t.color.twTextDark} ${t.color.twBorder} ${t.color.twBorderDark}`}
            title={`${t.color.name} · ${t.title} · ${t.ticketCount} вопр.`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${t.color.twDot}`} />
            <span className="truncate max-w-[110px]">{t.title}</span>
            <span className="opacity-60">·{t.ticketCount}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

/** Компактная палитра тем для сайдбара (только точки). */
function ModulePaletteDots({ sectionId }: { sectionId: number }) {
  const topics = getSectionTopics(sectionId)
  if (!topics.length) return null
  return (
    <div className="mt-1.5 flex items-center gap-0.5 flex-wrap" title={`Тем в разделе: ${topics.length}`}>
      {topics.slice(0, 12).map((t) => (
        <span
          key={t.idx}
          className={`h-1.5 w-1.5 rounded-full ${t.color.twDot}`}
          title={`${t.color.name}: ${t.title}`}
        />
      ))}
      {topics.length > 12 && (
        <span className="text-[9px] text-muted-foreground ml-0.5">+{topics.length - 12}</span>
      )}
    </div>
  )
}

/** Мини-палитра всех 16 цветов (для hero-блока). */
function FullPaletteStrip() {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5">
      <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-800/80 dark:text-emerald-200/80 mr-1">
        Цвет билета = блок теории:
      </span>
      {PALETTE.map((c) => (
        <span
          key={c.id}
          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] ${c.twBg} ${c.twBgDark} ${c.twText} ${c.twTextDark} ${c.twBorder} ${c.twBorderDark}`}
          title={`${c.name} (#${c.hex})`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${c.twDot}`} />
          {c.name}
        </span>
      ))}
    </div>
  )
}

const LS_KEY = '1c-pro-detailed-guide-progress-v2'
const LS_BOOKMARKS = '1c-pro-detailed-guide-bookmarks-v2'

type ProgressState = {
  completedModules: string[]
  readingStartedAt: number | null
  readingElapsedSec: number
  lastVisitedModule: string | null
  finishedAt: number | null
}

function loadProgress(): ProgressState {
  if (typeof window === 'undefined') {
    return { completedModules: [], readingStartedAt: null, readingElapsedSec: 0, lastVisitedModule: null, finishedAt: null }
  }
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (!raw) return { completedModules: [], readingStartedAt: null, readingElapsedSec: 0, lastVisitedModule: null, finishedAt: null }
    return JSON.parse(raw)
  } catch {
    return { completedModules: [], readingStartedAt: null, readingElapsedSec: 0, lastVisitedModule: null, finishedAt: null }
  }
}

function saveProgress(s: ProgressState) {
  if (typeof window === 'undefined') return
  localStorage.setItem(LS_KEY, JSON.stringify(s))
}

function loadBookmarks(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(LS_BOOKMARKS)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveBookmarks(b: string[]) {
  if (typeof window === 'undefined') return
  localStorage.setItem(LS_BOOKMARKS, JSON.stringify(b))
}

function formatTime(sec: number): string {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
}

const DIFFICULTY_COLORS: Record<string, string> = {
  'Лёгкий': 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  'Средний': 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
  'Сложный': 'bg-orange-100 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300',
  'Очень сложный': 'bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
  'Критичный': 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300 ring-2 ring-red-300/50',
}

// ============== Narration helper ==============
// Превращает блоки модуля в связный текст для TTS-озвучивания.
// Возвращает ОДНУ большую строку — компонент AudioNarration сам разрежет
// её на чанки по границам предложений.

function blockToSpeech(block: DetailedBlock): string {
  switch (block.kind) {
    case 'intro':
      return `Цель модуля: ${block.goal}. Что освоишь: ${block.willLearn.join('. ')}.`
    case 'theory':
      return block.body
    case 'platform':
      return `Платформенный механизм 1С. ${block.title}. ${block.body}`
    case 'document': {
      const parts = [
        `Документ: ${block.name}.`,
        `Назначение: ${block.purpose}.`,
        `Виды операций: ${block.operations.join('; ')}.`,
        `Проводки: ${block.entries}.`,
      ]
      if (block.noEntries) parts.push(`Важно: ${block.noEntries}.`)
      parts.push(`Когда используется: ${block.when}.`)
      return parts.join(' ')
    }
    case 'entry':
      return `Проводка. Дебет ${block.dt}, Кредит ${block.ct}. ${block.comment}.`
    case 'trap':
      return `Ловушка экзамена: ${block.title}. ${block.body}`
    case 'ticket': {
      const opts = block.options
        .map((o, i) => `${String.fromCharCode(65 + i)}: ${o}`)
        .join('; ')
      const correctLetter = String.fromCharCode(65 + Math.max(0, block.options.indexOf(block.correct)))
      return [
        `Разбор билета ${block.id}.`,
        `Вопрос: ${block.question}`,
        `Варианты ответа: ${opts}.`,
        `Правильный ответ: ${correctLetter}, ${block.correct}.`,
        `Почему верно: ${block.why}.`,
        block.mnemonic ? `Мнемоника: ${block.mnemonic}.` : '',
      ].filter(Boolean).join(' ')
    }
    case 'table': {
      const head = `Таблица${block.caption ? `: ${block.caption}.` : '.'}`
      const cols = `Колонки: ${block.headers.join(', ')}.`
      const rowsText = block.rows
        .map((row, i) => `Строка ${i + 1}: ${row.join(' — ')}.`)
        .join(' ')
      return `${head} ${cols} ${rowsText}`
    }
    case 'remember':
      return `Запомни жёстко: ${block.body}`
    case 'practice':
      return `Вопрос для самопроверки: ${block.question}. Ответ: ${block.answer}.`
    case 'callout':
      return `${block.title}. ${block.body}`
    default:
      return ''
  }
}

function moduleToNarrationText(module: DetailedModule): string {
  const header = [
    `Модуль ${module.number}: ${module.title}.`,
    module.subtitle + '.',
    `Сложность: ${module.difficulty}, ${module.hours} часа.`,
    `Цель: ${module.goal}`,
  ].join(' ')
  const blocksText = module.blocks
    .map(blockToSpeech)
    .filter(Boolean)
    .join(' ')
  return `${header} ${blocksText}`
}

// ============== Block renderers ==============

function BlockRenderer({
  block,
  blockKey,
  isBookmarked,
  onToggleBookmark,
}: {
  block: DetailedBlock
  blockKey: string
  isBookmarked: boolean
  onToggleBookmark: (k: string) => void
}) {
  switch (block.kind) {
    case 'intro':
      return (
        <Card className="border-amber-200 bg-amber-50/50 dark:border-amber-900 dark:bg-amber-950/20">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base text-amber-900 dark:text-amber-100">
              <Target className="h-4 w-4" /> Цель модуля
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 space-y-3">
            <p className="text-sm text-amber-900/90 dark:text-amber-100/90">{block.goal}</p>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">Что освоишь:</p>
              <ul className="space-y-1">
                {block.willLearn.map((item, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-amber-900/80 dark:text-amber-100/80">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>
      )

    case 'theory':
      return (
        <div className="rounded-lg border-l-4 border-amber-400 bg-amber-50/40 dark:bg-amber-950/15 px-4 py-3">
          <div className="flex items-start gap-2">
            <BookOpen className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="text-sm leading-relaxed text-foreground whitespace-pre-line">{block.body}</div>
          </div>
        </div>
      )

    case 'platform':
      return (
        <Card className="border-teal-200 bg-teal-50/40 dark:border-teal-900 dark:bg-teal-950/20">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm text-teal-900 dark:text-teal-100">
              <Code2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              ⭐ Платформенный механизм 1С
            </CardTitle>
            <CardDescription className="text-xs text-teal-700 dark:text-teal-300">{block.title}</CardDescription>
          </CardHeader>
          <CardContent className="pt-1">
            <div className="text-sm leading-relaxed text-foreground whitespace-pre-line">{block.body}</div>
          </CardContent>
        </Card>
      )

    case 'document':
      return (
        <Card className="border-amber-200 bg-amber-50/30 dark:border-amber-900 dark:bg-amber-950/15">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm text-amber-900 dark:text-amber-100">
              <FileText className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              Документ: {block.name}
            </CardTitle>
            <CardDescription className="text-xs">{block.purpose}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 pt-1 text-sm">
            <div>
              <p className="mb-1 font-semibold text-xs uppercase text-amber-700 dark:text-amber-300">Виды операций:</p>
              <ul className="space-y-0.5">
                {block.operations.map((op, i) => (
                  <li key={i} className="flex items-start gap-2 text-foreground/90">
                    <ArrowRight className="mt-1 h-3 w-3 flex-shrink-0 text-amber-500" />
                    <span>{op}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-md bg-amber-100/50 dark:bg-amber-950/40 px-3 py-2">
              <p className="font-mono text-xs text-amber-900 dark:text-amber-100">
                <span className="font-semibold">Проводки:</span> {block.entries}
              </p>
            </div>
            {block.noEntries && (
              <div className="rounded-md bg-amber-100/50 dark:bg-amber-950/30 px-3 py-2">
                <p className="text-xs text-amber-900 dark:text-amber-100">
                  <AlertTriangle className="mr-1 inline h-3 w-3" />
                  {block.noEntries}
                </p>
              </div>
            )}
            <div className="text-xs text-muted-foreground">
              <span className="font-semibold">Когда:</span> {block.when}
            </div>
          </CardContent>
        </Card>
      )

    case 'entry':
      return (
        <div className="rounded-lg border border-amber-200 dark:border-amber-900 overflow-hidden">
          <div className="bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/30 px-4 py-2 border-b border-amber-200 dark:border-amber-900">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 font-mono text-sm">
                <span className="rounded bg-amber-600 text-white px-2 py-0.5 text-xs font-semibold">Дт</span>
                <span className="font-semibold text-amber-900 dark:text-amber-100">{block.dt}</span>
                <ArrowRight className="h-3 w-3 text-amber-500" />
                <span className="rounded bg-orange-600 text-white px-2 py-0.5 text-xs font-semibold">Кт</span>
                <span className="font-semibold text-orange-900 dark:text-orange-100">{block.ct}</span>
              </div>
              {block.tickets && block.tickets.length > 0 && (
                <div className="flex items-center gap-1">
                  <TicketsColorDots ticketIds={block.tickets} />
                  <Badge variant="outline" className="text-[10px] font-mono">
                    {block.tickets.join(', ')}
                  </Badge>
                </div>
              )}
            </div>
          </div>
          <div className="bg-white dark:bg-background px-4 py-2.5">
            <p className="text-sm leading-relaxed text-foreground/90">{block.comment}</p>
          </div>
        </div>
      )

    case 'trap':
      return (
        <div className="rounded-lg border-l-4 border-rose-400 bg-rose-50/50 dark:bg-rose-950/15 px-4 py-3">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-rose-600 dark:text-rose-400" />
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-sm text-rose-900 dark:text-rose-100">{block.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-foreground/90 whitespace-pre-line">{block.body}</p>
              {block.tickets && block.tickets.length > 0 && (
                <div className="mt-2 flex items-center gap-1 flex-wrap">
                  <TicketsColorDots ticketIds={block.tickets} />
                  <Badge variant="outline" className="text-[10px] font-mono">
                    {block.tickets.join(', ')}
                  </Badge>
                </div>
              )}
            </div>
          </div>
        </div>
      )

    case 'ticket':
      return (
        <Card className="border-amber-300 dark:border-amber-800">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <CardTitle className="flex items-center gap-2 text-sm flex-wrap">
                <ScanLine className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <Badge className="bg-amber-600 text-white font-mono">{block.id}</Badge>
                <TicketHintBadge ticketId={block.id} />
                <span className="text-muted-foreground font-normal">— разбор билета</span>
              </CardTitle>
              <BookmarkButton
                blockKey={blockKey}
                isBookmarked={isBookmarked}
                onToggle={onToggleBookmark}
              />
            </div>
          </CardHeader>
          <CardContent className="space-y-3 pt-1">
            <p className="text-sm font-medium text-foreground">{block.question}</p>
            <div className="space-y-1">
              {block.options.map((opt, i) => {
                const isCorrect = opt === block.correct
                return (
                  <div
                    key={i}
                    className={`flex items-start gap-2 rounded-md px-3 py-1.5 text-sm ${
                      isCorrect
                        ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100 ring-1 ring-emerald-300 dark:ring-emerald-700'
                        : 'bg-muted/40 text-muted-foreground'
                    }`}
                  >
                    <span className="font-mono text-xs font-bold flex-shrink-0">
                      {String.fromCharCode(65 + i)}.
                    </span>
                    <span className="flex-1">{opt}</span>
                    {isCorrect && <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />}
                  </div>
                )
              })}
            </div>
            <div className="space-y-2 rounded-md bg-muted/50 px-3 py-2">
              <p className="text-xs">
                <span className="font-semibold text-emerald-700 dark:text-emerald-300">Почему верно: </span>
                <span className="text-foreground/90">{block.why}</span>
              </p>
              {block.mnemonic && (
                <p className="text-xs">
                  <span className="font-semibold text-amber-700 dark:text-amber-300">💡 Мнемоника: </span>
                  <span className="text-foreground/90">{block.mnemonic}</span>
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )

    case 'table':
      return (
        <Card className="overflow-hidden">
          {block.caption && (
            <CardHeader className="py-2 bg-muted/40">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Table2 className="h-4 w-4 text-muted-foreground" />
                {block.caption}
              </CardTitle>
            </CardHeader>
          )}
          <CardContent className={block.caption ? 'p-0' : 'p-0 pt-3'}>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted/60">
                  <tr>
                    {block.headers.map((h, i) => (
                      <th key={i} className="border-b px-3 py-2 text-left font-semibold text-foreground">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, ri) => (
                    <tr key={ri} className={ri % 2 === 0 ? 'bg-background' : 'bg-muted/20'}>
                      {row.map((cell, ci) => (
                        <td key={ci} className="border-b border-muted/40 px-3 py-1.5 text-foreground/90 align-top">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )

    case 'remember':
      return (
        <div className="rounded-lg border-l-4 border-amber-400 bg-amber-50/60 dark:bg-amber-950/20 px-4 py-3">
          <div className="flex items-start gap-2">
            <Sparkles className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-xs uppercase tracking-wide text-amber-700 dark:text-amber-300 mb-1">
                Запомни жёстко
              </p>
              <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-line">{block.body}</p>
              {block.tickets && block.tickets.length > 0 && (
                <div className="mt-2 flex items-center gap-1 flex-wrap">
                  <TicketsColorDots ticketIds={block.tickets} />
                  <Badge variant="outline" className="text-[10px] font-mono">
                    {block.tickets.join(', ')}
                  </Badge>
                </div>
              )}
            </div>
          </div>
        </div>
      )

    case 'practice':
      return <PracticeBlock block={block} blockKey={blockKey} />

    case 'callout':
      return (
        <div
          className={`rounded-lg border-l-4 px-4 py-3 ${
            block.tone === 'info'
              ? 'border-amber-400 bg-amber-50/60 dark:bg-amber-950/20'
              : block.tone === 'warn'
              ? 'border-orange-400 bg-orange-50/60 dark:bg-orange-950/20'
              : 'border-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/20'
          }`}
        >
          <div className="flex items-start gap-2">
            <div className="flex-shrink-0 mt-0.5">
              {block.tone === 'info' ? (
                <Lightbulb className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              ) : block.tone === 'warn' ? (
                <AlertTriangle className="h-4 w-4 text-orange-600 dark:text-orange-400" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className={`font-semibold text-sm mb-1 ${
                block.tone === 'info'
                  ? 'text-amber-900 dark:text-amber-100'
                  : block.tone === 'warn'
                  ? 'text-orange-900 dark:text-orange-100'
                  : 'text-emerald-900 dark:text-emerald-100'
              }`}>
                {block.title}
              </p>
              <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-line">{block.body}</p>
            </div>
          </div>
        </div>
      )

    default:
      return null
  }
}

function PracticeBlock({
  block,
  blockKey,
}: {
  block: Extract<DetailedBlock, { kind: 'practice' }>
  blockKey: string
}) {
  const [revealed, setRevealed] = useState(false)
  return (
    <Card className="border-dashed border-amber-300 dark:border-amber-800">
      <CardContent className="p-4 space-y-2">
        <div className="flex items-start gap-2">
          <FileQuestion className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-xs uppercase tracking-wide text-amber-700 dark:text-amber-300 mb-1">
              Проверь себя
            </p>
            <p className="text-sm text-foreground font-medium">{block.question}</p>
          </div>
        </div>
        {revealed ? (
          <div className="rounded-md bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-3 py-2">
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 mb-1 flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3" /> Ответ:
            </p>
            <p className="text-sm text-foreground/90 whitespace-pre-line">{block.answer}</p>
          </div>
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setRevealed(true)}
            className="w-full border-amber-300 text-amber-700 hover:bg-amber-50 dark:border-amber-700 dark:text-amber-300 dark:hover:bg-amber-950/30"
          >
            <Lightbulb className="mr-2 h-3 w-3" /> Показать ответ
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

function BookmarkButton({
  blockKey,
  isBookmarked,
  onToggle,
}: {
  blockKey: string
  isBookmarked: boolean
  onToggle: (k: string) => void
}) {
  return (
    <Button
      variant="ghost"
      size="sm"
      className="h-7 w-7 p-0"
      onClick={(e) => {
        e.stopPropagation()
        onToggle(blockKey)
      }}
      title={isBookmarked ? 'Убрать закладку' : 'Добавить в закладки'}
    >
      {isBookmarked ? (
        <BookmarkCheck className="h-4 w-4 text-amber-500" />
      ) : (
        <Bookmark className="h-4 w-4 text-muted-foreground" />
      )}
    </Button>
  )
}

// ============== Main view ==============

export function DetailedGuideView() {
  const [progress, setProgress] = useState<ProgressState>(() => loadProgress())
  const [bookmarks, setBookmarks] = useState<string[]>(() => loadBookmarks())
  const [activeModuleId, setActiveModuleId] = useState<string | null>(
    () => loadProgress().lastVisitedModule || DETAILED_GUIDE.modules[0]?.id || null,
  )
  const [searchQuery, setSearchQuery] = useState('')
  const [isTimerRunning, setIsTimerRunning] = useState(false)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [showBookmarksOnly, setShowBookmarksOnly] = useState(false)
  const lastTickRef = useRef<number | null>(null)
  const contentRef = useRef<HTMLDivElement>(null)

  // Load saved state on mount
  useEffect(() => {
    const saved = loadProgress()
    setElapsedSec(saved.readingElapsedSec)
    if (saved.readingStartedAt && !saved.finishedAt) {
      setIsTimerRunning(true)
    }
  }, [])

  // Timer tick
  useEffect(() => {
    if (!isTimerRunning) {
      lastTickRef.current = null
      return
    }
    lastTickRef.current = Date.now()
    const interval = setInterval(() => {
      setElapsedSec((prev) => {
        const next = prev + 1
        // Save to progress every 5 seconds
        if (next % 5 === 0) {
          setProgress((p) => {
            const updated = { ...p, readingElapsedSec: next }
            saveProgress(updated)
            return updated
          })
        }
        return next
      })
    }, 1000)
    return () => clearInterval(interval)
  }, [isTimerRunning])

  // Save active module
  useEffect(() => {
    if (activeModuleId) {
      setProgress((p) => {
        const updated = { ...p, lastVisitedModule: activeModuleId }
        saveProgress(updated)
        return updated
      })
    }
  }, [activeModuleId])

  const activeModule = useMemo(
    () => DETAILED_GUIDE.modules.find((m) => m.id === activeModuleId) || DETAILED_GUIDE.modules[0],
    [activeModuleId],
  )

  const completedCount = progress.completedModules.length
  const totalModules = DETAILED_GUIDE.modules.length
  const progressPercent = Math.round((completedCount / totalModules) * 100)

  // Filter modules by search
  const filteredModules = useMemo(() => {
    if (!searchQuery.trim()) return DETAILED_GUIDE.modules
    const q = searchQuery.toLowerCase()
    return DETAILED_GUIDE.modules.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.subtitle.toLowerCase().includes(q) ||
        m.goal.toLowerCase().includes(q),
    )
  }, [searchQuery])

  // Filter blocks within active module
  const visibleBlocks = useMemo(() => {
    if (!showBookmarksOnly) return activeModule.blocks
    return activeModule.blocks.map((block, idx) => {
      const key = `${activeModule.id}-b${idx}`
      return bookmarks.includes(key) ? block : null
    }).filter(Boolean) as DetailedBlock[]
  }, [activeModule, showBookmarksOnly, bookmarks])

  const handleToggleBookmark = useCallback((key: string) => {
    setBookmarks((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
      saveBookmarks(next)
      return next
    })
  }, [])

  const handleToggleModuleComplete = useCallback((moduleId: string) => {
    setProgress((p) => {
      const isCompleted = p.completedModules.includes(moduleId)
      const updated = {
        ...p,
        completedModules: isCompleted
          ? p.completedModules.filter((id) => id !== moduleId)
          : [...p.completedModules, moduleId],
        finishedAt: !isCompleted && p.completedModules.length + 1 === totalModules ? Date.now() : p.finishedAt,
      }
      saveProgress(updated)
      return updated
    })
  }, [totalModules])

  const handleReset = useCallback(() => {
    if (confirm('Сбросить весь прогресс методички? Это действие необратимо.')) {
      const fresh: ProgressState = {
        completedModules: [],
        readingStartedAt: null,
        readingElapsedSec: 0,
        lastVisitedModule: DETAILED_GUIDE.modules[0]?.id || null,
        finishedAt: null,
      }
      setProgress(fresh)
      saveProgress(fresh)
      setElapsedSec(0)
      setIsTimerRunning(false)
      setBookmarks([])
      saveBookmarks([])
      setActiveModuleId(DETAILED_GUIDE.modules[0]?.id || null)
    }
  }, [])

  const handleStartTimer = useCallback(() => {
    setProgress((p) => {
      if (p.readingStartedAt) return p
      const updated = { ...p, readingStartedAt: Date.now() }
      saveProgress(updated)
      return updated
    })
    setIsTimerRunning(true)
  }, [])

  const handlePauseTimer = useCallback(() => {
    setIsTimerRunning(false)
  }, [])

  const goToModule = useCallback(
    (delta: number) => {
      const idx = DETAILED_GUIDE.modules.findIndex((m) => m.id === activeModuleId)
      const nextIdx = Math.max(0, Math.min(DETAILED_GUIDE.modules.length - 1, idx + delta))
      const nextModule = DETAILED_GUIDE.modules[nextIdx]
      setActiveModuleId(nextModule.id)
      // Scroll to top of content
      if (contentRef.current) {
        contentRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    },
    [activeModuleId],
  )

  const currentIdx = DETAILED_GUIDE.modules.findIndex((m) => m.id === activeModuleId)
  const isModuleCompleted = activeModule ? progress.completedModules.includes(activeModule.id) : false

  // Stats
  const stats = useMemo(() => {
    let entries = 0, traps = 0, tickets = 0, practices = 0, platforms = 0, tables = 0
    DETAILED_GUIDE.modules.forEach((m) => {
      m.blocks.forEach((b) => {
        if (b.kind === 'entry') entries++
        else if (b.kind === 'trap') traps++
        else if (b.kind === 'ticket') tickets++
        else if (b.kind === 'practice') practices++
        else if (b.kind === 'platform') platforms++
        else if (b.kind === 'table') tables++
      })
    })
    return { entries, traps, tickets, practices, platforms, tables }
  }, [])

  return (
    <div className="space-y-4">
      {/* Hero header */}
      <Card className="border-2 border-emerald-300/50 bg-gradient-to-br from-emerald-50 via-teal-50 to-cyan-50 dark:from-emerald-950/30 dark:via-teal-950/20 dark:to-cyan-950/30">
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <GraduationCap className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
                <CardTitle className="text-xl text-emerald-900 dark:text-emerald-100">
                  {DETAILED_GUIDE.title}
                </CardTitle>
              </div>
              <CardDescription className="text-emerald-800/80 dark:text-emerald-200/80">
                {DETAILED_GUIDE.subtitle}
              </CardDescription>
              <div className="flex flex-wrap gap-2 pt-2">
                <Badge variant="outline" className="bg-white/60 dark:bg-background/60">
                  <Clock className="mr-1 h-3 w-3" /> {DETAILED_GUIDE.totalHours} часов
                </Badge>
                <Badge variant="outline" className="bg-white/60 dark:bg-background/60">
                  <Layers className="mr-1 h-3 w-3" /> {totalModules} модулей
                </Badge>
                <Badge variant="outline" className="bg-white/60 dark:bg-background/60">
                  <Trophy className="mr-1 h-3 w-3" /> {DETAILED_GUIDE.passingScore}
                </Badge>
              </div>
            </div>
            <div className="flex flex-col items-end gap-2">
              <div className="text-right">
                <div className="text-2xl font-mono font-bold text-emerald-700 dark:text-emerald-300">
                  {formatTime(elapsedSec)}
                </div>
                <div className="text-xs text-emerald-700/70 dark:text-emerald-300/70">
                  / {DETAILED_GUIDE.totalHours}:00:00
                </div>
              </div>
              <div className="flex gap-1">
                {!isTimerRunning ? (
                  <Button size="sm" variant="default" onClick={handleStartTimer} className="bg-emerald-600 hover:bg-emerald-700">
                    <Zap className="mr-1 h-3 w-3" /> Старт
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" onClick={handlePauseTimer}>
                    <TimerReset className="mr-1 h-3 w-3" /> Пауза
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={handleReset} title="Сбросить прогресс">
                  <RotateCcw className="h-3 w-3" />
                </Button>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-emerald-900 dark:text-emerald-100">
                Прогресс: {completedCount} / {totalModules} модулей
              </span>
              <span className="text-emerald-700 dark:text-emerald-300 font-mono">{progressPercent}%</span>
            </div>
            <Progress value={progressPercent} className="h-2" />
          </div>
          <div className="mt-4 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
            <StatCard icon={Code2} label="Платформа" value={stats.platforms} color="text-teal-600" />
            <StatCard icon={FileText} label="Документов" value={stats.entries} color="text-amber-600" />
            <StatCard icon={AlertTriangle} label="Ловушек" value={stats.traps} color="text-rose-600" />
            <StatCard icon={ScanLine} label="Разборов" value={stats.tickets} color="text-amber-600" />
            <StatCard icon={Table2} label="Таблиц" value={stats.tables} color="text-amber-600" />
            <StatCard icon={FileQuestion} label="Практик" value={stats.practices} color="text-amber-600" />
          </div>
          <FullPaletteStrip />
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-4">
        {/* Sidebar */}
        <div className="space-y-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <BookOpen className="h-4 w-4" /> Модули
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="relative">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
                <Input
                  placeholder="Поиск модуля..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-7 h-8 text-sm"
                />
              </div>
              <Button
                variant={showBookmarksOnly ? 'default' : 'outline'}
                size="sm"
                className="w-full"
                onClick={() => setShowBookmarksOnly(!showBookmarksOnly)}
              >
                <BookMarked className="mr-1 h-3 w-3" />
                {showBookmarksOnly ? 'Все блоки' : `Закладки (${bookmarks.length})`}
              </Button>
            </CardContent>
          </Card>
          <ScrollArea className="h-[600px] pr-2">
            <div className="space-y-1">
              {filteredModules.map((m) => {
                const isActive = m.id === activeModuleId
                const isCompleted = progress.completedModules.includes(m.id)
                const bookmarkCount = bookmarks.filter((b) => b.startsWith(`${m.id}-`)).length
                return (
                  <button
                    key={m.id}
                    onClick={() => setActiveModuleId(m.id)}
                    className={`w-full text-left rounded-lg border px-3 py-2 transition-all ${
                      isActive
                        ? 'border-emerald-400 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-950/40 shadow-sm'
                        : 'border-border bg-background hover:border-emerald-300 hover:bg-emerald-50/30 dark:hover:bg-emerald-950/20'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <div className="flex-shrink-0 mt-0.5">
                        {isCompleted ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <div className={`h-4 w-4 rounded-full border-2 ${isActive ? 'border-emerald-500' : 'border-muted-foreground/40'}`} />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            M{m.number}
                          </span>
                          <span className={`text-sm font-medium truncate ${isActive ? 'text-emerald-900 dark:text-emerald-100' : ''}`}>
                            {m.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 mt-1 flex-wrap">
                          <Badge variant="outline" className="text-[9px] py-0 h-4">
                            <Clock className="mr-0.5 h-2 w-2" /> {m.hours}ч
                          </Badge>
                          {m.ticketsCount > 0 && (
                            <Badge variant="outline" className="text-[9px] py-0 h-4">
                              {m.ticketsCount} билетов
                            </Badge>
                          )}
                          <span className={`text-[9px] px-1.5 py-0.5 rounded font-medium ${DIFFICULTY_COLORS[m.difficulty]}`}>
                            {m.difficulty}
                          </span>
                          {bookmarkCount > 0 && (
                            <Badge variant="outline" className="text-[9px] py-0 h-4 bg-amber-50 dark:bg-amber-950/30">
                              <Bookmark className="h-2 w-2 mr-0.5 text-amber-600" />
                              {bookmarkCount}
                            </Badge>
                          )}
                        </div>
                        {m.sectionIds.length > 0 && (
                          <ModulePaletteDots sectionId={m.sectionIds[0]} />
                        )}
                      </div>
                    </div>
                  </button>
                )
              })}
              {filteredModules.length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-4">
                  Ничего не найдено
                </p>
              )}
            </div>
          </ScrollArea>
        </div>

        {/* Main content */}
        <div ref={contentRef} className="space-y-4 min-w-0">
          {activeModule && (
            <>
              <Card className="border-emerald-200 dark:border-emerald-900">
                <CardHeader>
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge className="bg-emerald-600 text-white font-mono">M{activeModule.number}</Badge>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${DIFFICULTY_COLORS[activeModule.difficulty]}`}>
                          {activeModule.difficulty}
                        </span>
                        {activeModule.ticketsCount > 0 && (
                          <Badge variant="outline">{activeModule.ticketsCount} билетов</Badge>
                        )}
                        <Badge variant="outline">
                          <Clock className="mr-1 h-3 w-3" /> {activeModule.hours} ч
                        </Badge>
                      </div>
                      <CardTitle className="text-lg">{activeModule.title}</CardTitle>
                      <CardDescription>{activeModule.subtitle}</CardDescription>
                    </div>
                    <Button
                      variant={isModuleCompleted ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => handleToggleModuleComplete(activeModule.id)}
                      className={isModuleCompleted ? 'bg-emerald-600 hover:bg-emerald-700' : ''}
                    >
                      {isModuleCompleted ? (
                        <>
                          <CheckCircle2 className="mr-1 h-3 w-3" /> Прочитано
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="mr-1 h-3 w-3" /> Отметить
                        </>
                      )}
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="rounded-md bg-muted/50 px-3 py-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">
                      🎯 Цель
                    </p>
                    <p className="text-sm text-foreground/90">{activeModule.goal}</p>
                  </div>
                  {activeModule.sectionIds.length > 0 && (
                    <SectionTopicStrip sectionId={activeModule.sectionIds[0]} />
                  )}
                </CardContent>
              </Card>

              {/* Audio narration — озвучка модуля */}
              <AudioNarration
                text={moduleToNarrationText(activeModule)}
                title={`Озвучка модуля M${activeModule.number}: ${activeModule.title}`}
              />

              {/* Blocks */}
              <div className="space-y-3">
                {visibleBlocks.length === 0 && showBookmarksOnly && (
                  <Card>
                    <CardContent className="py-8 text-center">
                      <BookMarked className="h-8 w-8 mx-auto mb-2 text-muted-foreground/40" />
                      <p className="text-sm text-muted-foreground">
                        В этом модуле нет закладок. Добавьте их кнопкой-закладкой на разборах билетов.
                      </p>
                    </CardContent>
                  </Card>
                )}
                {visibleBlocks.map((block, idx) => {
                  const realIdx = activeModule.blocks.indexOf(block)
                  const key = `${activeModule.id}-b${realIdx >= 0 ? realIdx : idx}`
                  const isBookmarked = bookmarks.includes(key)
                  return (
                    <BlockRenderer
                      key={key}
                      block={block}
                      blockKey={key}
                      isBookmarked={isBookmarked}
                      onToggleBookmark={handleToggleBookmark}
                    />
                  )
                })}
              </div>

              {/* Navigation */}
              <div className="flex items-center justify-between gap-2 pt-4 border-t">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => goToModule(-1)}
                  disabled={currentIdx === 0}
                >
                  <ChevronLeft className="mr-1 h-4 w-4" /> Предыдущий
                </Button>
                <span className="text-xs text-muted-foreground">
                  Модуль {currentIdx + 1} из {totalModules}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => goToModule(1)}
                  disabled={currentIdx === totalModules - 1}
                >
                  Следующий <ChevronRight className="ml-1 h-4 w-4" />
                </Button>
              </div>

              {/* Final CTA */}
              {progress.finishedAt && (
                <Card className="border-2 border-emerald-400 bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/30">
                  <CardContent className="py-6 text-center">
                    <Trophy className="h-10 w-10 mx-auto mb-3 text-amber-500" />
                    <p className="text-lg font-semibold text-emerald-900 dark:text-emerald-100">
                      Методичка пройдена!
                    </p>
                    <p className="text-sm text-emerald-700/80 dark:text-emerald-300/80 mt-1">
                      Все {totalModules} модулей изучены. Время: {formatTime(elapsedSec)}.
                      Закладок: {bookmarks.length}. Теперь — вкладка «Экзамен» для практики.
                    </p>
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function StatCard({
  icon: Icon,
  label,
  value,
  color,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: number
  color: string
}) {
  return (
    <div className="rounded-lg border bg-background/60 px-2 py-1.5 text-center">
      <Icon className={`h-3.5 w-3.5 mx-auto mb-0.5 ${color}`} />
      <div className="text-base font-bold text-foreground">{value}</div>
      <div className="text-[9px] uppercase tracking-wide text-muted-foreground">{label}</div>
    </div>
  )
}
