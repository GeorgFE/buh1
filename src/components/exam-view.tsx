'use client'

import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useConfirm } from '@/components/confirm-dialog'
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Label } from '@/components/ui/label'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import {
  Trophy, Clock, CheckCircle2, XCircle, RotateCcw, Play, Award,
  AlertCircle, Timer, Target, TrendingUp, ChevronRight, ChevronLeft, Medal, BookOpen, Keyboard,
} from 'lucide-react'
import { ALL_TICKETS as TICKETS, SECTIONS, type Ticket } from '@/lib/tickets-data'
import { getShuffledOptions, type QuestionOption } from '@/lib/distractors'
import { TicketImage } from '@/components/ticket-image'
import { Highlight } from '@/lib/highlight'
import { loadSettings } from '@/lib/sync-data'
import { addMistake } from '@/lib/mistakes'

type ExamPhase = 'config' | 'taking' | 'results'

type ExamConfig = {
  questionCount: number // 7, 14, 25, 50
  sectionFilter: number | 'all'
  timeLimit: number // минут, 0 = без лимита
}

type ExamResult = {
  ticket: Ticket
  options: QuestionOption[]
  selectedIndex: number
  isCorrect: boolean
}

type ExamHistory = {
  date: string
  total: number
  correct: number
  percent: number
  durationSec: number
  sectionFilter: string
}

const HISTORY_KEY = '1c-pro-exam-history-v1'

const CONFIGS: { count: number; label: string; desc: string }[] = [
  { count: 7, label: 'Экспресс', desc: '7 вопросов · ~5 мин' },
  { count: 14, label: 'Стандарт', desc: '14 вопросов · ~10 мин' },
  { count: 25, label: 'Тренировка', desc: '25 вопросов · ~20 мин' },
  { count: 50, label: 'Марафон', desc: '50 вопросов · ~40 мин' },
]

function shuffleArray<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function loadHistory(): ExamHistory[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    if (!raw) return []
    return JSON.parse(raw)
  } catch {
    return []
  }
}

function saveHistory(h: ExamHistory[]) {
  if (typeof window === 'undefined') return
  localStorage.setItem(HISTORY_KEY, JSON.stringify(h))
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function ExamView() {
  // Подсветка ключевых слов (настройка из Тренажёра, по умолчанию вкл.)
  const [highlightEnabled, setHighlightEnabled] = useState<boolean>(true)
  useEffect(() => {
    setHighlightEnabled(loadSettings().highlightKeywords ?? true)
  }, [])
  const [phase, setPhase] = useState<ExamPhase>('config')
  const [config, setConfig] = useState<ExamConfig>({ questionCount: 14, sectionFilter: 'all', timeLimit: 15 })
  const [examTickets, setExamTickets] = useState<Ticket[]>([])
  const [examOptions, setExamOptions] = useState<QuestionOption[][]>([])
  const [currentIdx, setCurrentIdx] = useState(0)
  const [answers, setAnswers] = useState<(number | null)[]>([])
  const [startTime, setStartTime] = useState<number>(0)
  const [elapsed, setElapsed] = useState<number>(0)
  const [history, setHistory] = useState<ExamHistory[]>(() => typeof window === 'undefined' ? [] : loadHistory())

  // Неблокирующий confirm-диалог на основе shadcn AlertDialog
  const { confirm, dialogElement } = useConfirm()

  // Реф на актуальную функцию finishExam, чтобы таймер всегда вызывал свежую версию
  const finishExamRef = useRef<() => void>(() => {})

  // Рефы для keyboard-навигации: актуальные значения без пере-подписки
  const currentIdxRef = useRef(currentIdx)
  const answersRef = useRef(answers)
  const examTicketsLenRef = useRef(examTickets.length)
  useEffect(() => { currentIdxRef.current = currentIdx }, [currentIdx])
  useEffect(() => { answersRef.current = answers }, [answers])
  useEffect(() => { examTicketsLenRef.current = examTickets.length }, [examTickets.length])

  const finishExam = useCallback(() => {
    setPhase('results')
    // Сохраняем результат в историю
    const correct = examTickets.filter((t, i) => {
      const ans = answers[i]
      return ans !== null && examOptions[i][ans]?.isCorrect
    }).length
    const total = examTickets.length
    const percent = total > 0 ? Math.round((correct / total) * 100) : 0

    // Регистрируем ошибки: каждый неверный ответ → addMistake (активные + история)
    examTickets.forEach((t, i) => {
      const ans = answers[i]
      const isCorrect = ans !== null && examOptions[i][ans]?.isCorrect
      if (!isCorrect) {
        addMistake(t.id)
      }
    })

    const sectionLabel = config.sectionFilter === 'all'
      ? 'Все разделы'
      : SECTIONS.find(s => s.id === config.sectionFilter)?.short || '?'
    const newEntry: ExamHistory = {
      date: new Date().toISOString(),
      total,
      correct,
      percent,
      durationSec: elapsed,
      sectionFilter: sectionLabel,
    }
    const updated = [newEntry, ...loadHistory()].slice(0, 20)
    saveHistory(updated)
    setHistory(updated)
  }, [examTickets, examOptions, answers, config.sectionFilter, elapsed])

  // Держим реф актуальным
  useEffect(() => {
    finishExamRef.current = finishExam
  }, [finishExam])

  // Таймер — зависит только от phase, startTime и лимита
  useEffect(() => {
    if (phase !== 'taking') return
    const interval = setInterval(() => {
      const e = Math.floor((Date.now() - startTime) / 1000)
      setElapsed(e)
      if (config.timeLimit > 0 && e >= config.timeLimit * 60) {
        finishExamRef.current()
      }
    }, 1000)
    return () => clearInterval(interval)
  }, [phase, startTime, config.timeLimit])

  const startExam = useCallback(() => {
    const pool = config.sectionFilter === 'all'
      ? TICKETS
      : TICKETS.filter(t => t.section === config.sectionFilter)
    const shuffled = shuffleArray(pool).slice(0, Math.min(config.questionCount, pool.length))
    const opts = shuffled.map(t => getShuffledOptions(t))
    setExamTickets(shuffled)
    setExamOptions(opts)
    setAnswers(new Array(shuffled.length).fill(null))
    setCurrentIdx(0)
    setStartTime(Date.now())
    setElapsed(0)
    setPhase('taking')
  }, [config])

  const selectAnswer = (idx: number) => {
    setAnswers(prev => {
      const next = [...prev]
      next[currentIdx] = idx
      return next
    })
  }

  const goToQuestion = (idx: number) => {
    if (idx >= 0 && idx < examTickets.length) setCurrentIdx(idx)
  }

  // ====== KEYBOARD NAVIGATION (1-4 select, ←/→ navigate, Enter finish) ======
  useEffect(() => {
    if (phase !== 'taking') return
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      // Не перехватываем ввод в текстовых полях
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return
      const optsLen = examOptions[currentIdxRef.current]?.length || 0
      // 1-4 — выбор ответа
      if (e.key >= '1' && e.key <= '4') {
        const idx = Number(e.key) - 1
        if (idx < optsLen) {
          selectAnswer(idx)
          e.preventDefault()
        }
        return
      }
      // A-D — то же самое
      if (/^[a-dA-D]$/.test(e.key)) {
        const idx = e.key.toLowerCase().charCodeAt(0) - 97 // a=0, b=1, ...
        if (idx < optsLen) {
          selectAnswer(idx)
          e.preventDefault()
        }
        return
      }
      // ← ArrowLeft — назад
      if (e.key === 'ArrowLeft' && currentIdxRef.current > 0) {
        goToQuestion(currentIdxRef.current - 1)
        e.preventDefault()
        return
      }
      // → ArrowRight — далее (только если отвечен)
      if (e.key === 'ArrowRight' && currentIdxRef.current < examTicketsLenRef.current - 1) {
        if (answersRef.current[currentIdxRef.current] !== null) {
          goToQuestion(currentIdxRef.current + 1)
          e.preventDefault()
        }
        return
      }
      // Enter — на последнем завершает, иначе далее (если отвечен)
      if (e.key === 'Enter') {
        if (answersRef.current[currentIdxRef.current] !== null) {
          if (currentIdxRef.current === examTicketsLenRef.current - 1) {
            confirm({
              title: 'Завершить экзамен?',
              description: 'Вы ответили на все вопросы. Посмотреть результат?',
              confirmText: 'Завершить',
              onConfirm: () => finishExamRef.current(),
            })
          } else {
            goToQuestion(currentIdxRef.current + 1)
          }
          e.preventDefault()
        }
        return
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [phase, examOptions, confirm])

  // ====== ФАЗА: КОНФИГУРАЦИЯ ======
  if (phase === 'config') {
    return (
      <>
      <div className="space-y-6">
        <Card className="border-2 bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/20 dark:to-orange-950/20 border-amber-200 dark:border-amber-800">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-xl">
              <Trophy className="w-6 h-6 text-amber-500" />
              Режим экзамена
            </CardTitle>
            <CardDescription>
              Имитация финального теста 1С:Профессионал. Вопросы идут подряд без подсказок,
              результат — в конце. Минимальный проходной порог: 80%.
            </CardDescription>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2"><Target className="w-5 h-5 text-rose-500" />Количество вопросов</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {CONFIGS.map(c => (
                <button
                  key={c.count}
                  onClick={() => setConfig(prev => ({ ...prev, questionCount: c.count }))}
                  className={`p-4 rounded-lg border-2 text-left transition-all ${
                    config.questionCount === c.count
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 ring-2 ring-amber-500/20'
                      : 'border-border hover:border-amber-300 hover:bg-amber-50/50 dark:hover:bg-amber-950/10'
                  }`}
                >
                  <div className="text-2xl font-bold tabular-nums">{c.count}</div>
                  <div className="text-sm font-medium">{c.label}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{c.desc}</div>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2"><BookOpen className="w-5 h-5 text-amber-500" />Раздел</CardTitle>
              <CardDescription>Из какого раздела брать вопросы</CardDescription>
            </CardHeader>
            <CardContent>
              <Select
                value={String(config.sectionFilter)}
                onValueChange={(v) => setConfig(prev => ({ ...prev, sectionFilter: v === 'all' ? 'all' : Number(v) }))}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Все разделы ({TICKETS.length})</SelectItem>
                  {SECTIONS.map(s => {
                    const count = TICKETS.filter(t => t.section === s.id).length
                    return <SelectItem key={s.id} value={String(s.id)}>{s.id}. {s.short} ({count})</SelectItem>
                  })}
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2"><Timer className="w-5 h-5 text-amber-500" />Лимит времени</CardTitle>
              <CardDescription>0 = без ограничения</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-4 gap-2">
                {[0, 10, 15, 30].map(t => (
                  <button
                    key={t}
                    onClick={() => setConfig(prev => ({ ...prev, timeLimit: t }))}
                    className={`p-3 rounded-lg border-2 text-center transition-all ${
                      config.timeLimit === t
                        ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30'
                        : 'border-border hover:border-amber-300'
                    }`}
                  >
                    <div className="text-lg font-bold">{t === 0 ? '∞' : t}</div>
                    <div className="text-[10px] text-muted-foreground">{t === 0 ? 'без лимита' : 'минут'}</div>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* История экзаменов */}
        {history.length > 0 && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2"><Medal className="w-5 h-5 text-orange-500" />История экзаменов</CardTitle>
              <CardDescription>Последние {history.length} попыток</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {history.slice(0, 10).map((h, i) => {
                  const passed = h.percent >= 80
                  return (
                    <div key={i} className="flex items-center justify-between p-3 rounded-md border bg-card/50 text-sm">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0 ${
                          passed ? 'bg-emerald-500' : 'bg-red-500'
                        }`}>
                          {h.percent}%
                        </div>
                        <div className="min-w-0">
                          <div className="font-medium truncate">
                            {h.correct}/{h.total} верно · {h.sectionFilter}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {new Date(h.date).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                            {' · '}
                            {formatTime(h.durationSec)}
                          </div>
                        </div>
                      </div>
                      <Badge variant={passed ? 'default' : 'destructive'} className="ml-2 flex-shrink-0">
                        {passed ? '✓ Сдан' : '✗ Не сдан'}
                      </Badge>
                    </div>
                  )
                })}
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="mt-3 text-muted-foreground"
                onClick={() => confirm({
                  title: 'Очистить историю экзаменов?',
                  description: 'Будут удалены все записи о прошлых попытках. Это действие нельзя отменить.',
                  confirmText: 'Очистить',
                  variant: 'destructive',
                  onConfirm: () => { saveHistory([]); setHistory([]) },
                })}
              >
                <RotateCcw className="w-3 h-3 mr-1" />Очистить историю
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Подсказка по клавишам */}
        <Card className="bg-muted/30 border-dashed">
          <CardContent className="pt-4 pb-4 flex items-start gap-3 text-xs text-muted-foreground">
            <Keyboard className="w-4 h-4 mt-0.5 flex-shrink-0 text-amber-500" />
            <div className="space-y-1">
              <div className="font-medium text-foreground">Горячие клавиши во время экзамена:</div>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <span><kbd className="px-1.5 py-0.5 rounded border bg-background font-mono text-[10px]">1</kbd>–<kbd className="px-1.5 py-0.5 rounded border bg-background font-mono text-[10px]">4</kbd> или <kbd className="px-1.5 py-0.5 rounded border bg-background font-mono text-[10px]">A</kbd>–<kbd className="px-1.5 py-0.5 rounded border bg-background font-mono text-[10px]">D</kbd> — выбор ответа</span>
                <span><kbd className="px-1.5 py-0.5 rounded border bg-background font-mono text-[10px]">←</kbd>/<kbd className="px-1.5 py-0.5 rounded border bg-background font-mono text-[10px]">→</kbd> — навигация</span>
                <span><kbd className="px-1.5 py-0.5 rounded border bg-background font-mono text-[10px]">Enter</kbd> — далее / завершить</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-center pt-2">
          <Button size="lg" onClick={startExam} className="px-8 text-base h-12 bg-amber-600 hover:bg-amber-700 shadow-lg shadow-amber-600/20">
            <Play className="w-5 h-5 mr-2" />
            Начать экзамен ({config.questionCount} вопр.)
          </Button>
        </div>
      </div>
      {dialogElement}
      </>
    )
  }

  // ====== ФАЗА: ПРОХОЖДЕНИЕ ======
  if (phase === 'taking' && examTickets.length > 0) {
    const ticket = examTickets[currentIdx]
    const options = examOptions[currentIdx]
    const answered = answers.filter(a => a !== null).length
    const progress = ((currentIdx + 1) / examTickets.length) * 100
    const timeRemaining = config.timeLimit > 0 ? Math.max(0, config.timeLimit * 60 - elapsed) : null
    const currentAnswered = answers[currentIdx] !== null

    return (
      <>
      <div className="space-y-6">
        {/* Верхняя панель: прогресс + таймер */}
        <Card className="border-2">
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center justify-between gap-4 flex-wrap mb-3">
              <div className="flex items-center gap-3">
                <Badge variant="outline" className="text-sm px-3 py-1">Вопрос {currentIdx + 1} / {examTickets.length}</Badge>
                <Badge variant="secondary" className="text-xs">Отвечено: {answered}/{examTickets.length}</Badge>
              </div>
              <div className="flex items-center gap-3">
                {timeRemaining !== null && (
                  <div className={`flex items-center gap-1.5 font-mono font-bold tabular-nums px-3 py-1.5 rounded-md ${
                    timeRemaining < 60 ? 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300 animate-pulse' : 'bg-muted'
                  }`}>
                    <Clock className="w-4 h-4" />
                    {formatTime(timeRemaining)}
                  </div>
                )}
                <Button variant="outline" size="sm" onClick={() => confirm({
                  title: 'Завершить экзамен досрочно?',
                  description: 'Результат будет сохранён в историю. Незавершённые вопросы будут отмечены как неотвеченные.',
                  confirmText: 'Завершить',
                  variant: 'destructive',
                  onConfirm: () => finishExamRef.current(),
                })}>
                  Завершить
                </Button>
              </div>
            </div>
            <Progress value={progress} className="h-2" />
          </CardContent>
        </Card>

        {/* Навигация по вопросам (кружки) */}
        <div className="flex flex-wrap gap-1.5 justify-center">
          {examTickets.map((_, i) => {
            const isAnswered = answers[i] !== null
            const isCurrent = i === currentIdx
            return (
              <button
                key={i}
                onClick={() => goToQuestion(i)}
                className={`w-8 h-8 rounded-full text-xs font-medium tabular-nums transition-all ${
                  isCurrent
                    ? 'bg-amber-600 text-white ring-2 ring-amber-600/30 ring-offset-2 ring-offset-background'
                    : isAnswered
                    ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                    : 'bg-muted text-muted-foreground hover:bg-muted/70'
                }`}
                aria-label={`Вопрос ${i + 1}`}
              >
                {i + 1}
              </button>
            )
          })}
        </div>

        {/* Карточка вопроса */}
        <Card className="border-2">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge className={SECTIONS.find(s => s.id === ticket.section)?.color}>
                Раздел {ticket.section}
              </Badge>
              <Badge variant="outline">Вопрос {ticket.number}</Badge>
              <Badge variant="secondary" className="ml-auto">
                {Math.round((currentIdx + 1) / examTickets.length * 100)}%
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="text-lg leading-relaxed"><Highlight text={ticket.question} enabled={highlightEnabled} /></div>
            {ticket.images && ticket.images.length > 0 && (
              <TicketImage images={ticket.images} caption="Скриншот из 1С:Бухгалтерия 8 ред. 3.0" />
            )}
            <Separator />
            <RadioGroup
              value={answers[currentIdx] !== null ? String(answers[currentIdx]) : ''}
              onValueChange={(v) => selectAnswer(Number(v))}
              className="space-y-2.5"
            >
              {options.map((option, idx) => {
                const isSelected = answers[currentIdx] === idx
                const letter = String.fromCharCode(65 + idx)
                const btnCls = isSelected
                  ? 'bg-amber-500 dark:bg-amber-600 border-2 border-amber-700 dark:border-amber-800 text-white font-bold rounded-lg py-4 px-4 sm:px-5 text-left flex items-center gap-3 min-h-[64px] transition w-full cursor-pointer'
                  : 'bg-yellow-400 hover:bg-yellow-500 text-black font-bold border-2 border-yellow-600 dark:bg-yellow-500 dark:hover:bg-yellow-400 dark:border-yellow-700 rounded-lg py-4 px-4 sm:px-5 text-left flex items-center gap-3 min-h-[64px] transition w-full cursor-pointer'
                const circleCls = isSelected
                  ? 'bg-amber-700 dark:bg-amber-800 text-white w-8 h-8 rounded-full flex items-center justify-center font-bold flex-shrink-0'
                  : 'bg-yellow-600 dark:bg-yellow-700 text-white w-8 h-8 rounded-full flex items-center justify-center font-bold flex-shrink-0'
                return (
                  <Label key={idx} htmlFor={`opt-${idx}`} className={btnCls}>
                    <span className={circleCls}>{letter}</span>
                    <span className="text-sm sm:text-base leading-relaxed flex-1 font-semibold">
                      <Highlight text={option.text} enabled={highlightEnabled} />
                    </span>
                    <RadioGroupItem value={String(idx)} id={`opt-${idx}`} className="sr-only" />
                  </Label>
                )
              })}
            </RadioGroup>
          </CardContent>
          <CardFooter className="flex justify-between items-center pt-3 border-t gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => goToQuestion(currentIdx - 1)}
              disabled={currentIdx === 0}
            >
              <ChevronLeft className="w-4 h-4" />Назад
            </Button>
            <div className="text-xs text-muted-foreground text-center flex-1 min-w-0">
              {currentAnswered
                ? <span className="text-emerald-600 dark:text-emerald-400 font-medium">✓ Ответ выбран · <kbd className="px-1 py-0.5 rounded border bg-background font-mono text-[10px]">Enter</kbd> для далее</span>
                : <span>Выберите вариант · <kbd className="px-1 py-0.5 rounded border bg-background font-mono text-[10px]">1</kbd>–<kbd className="px-1 py-0.5 rounded border bg-background font-mono text-[10px]">4</kbd></span>
              }
            </div>
            {currentIdx === examTickets.length - 1 ? (
              <Button size="sm" onClick={() => confirm({
                title: 'Завершить экзамен?',
                description: 'Вы ответили на все вопросы. Посмотреть результат?',
                confirmText: 'Завершить',
                onConfirm: () => finishExamRef.current(),
              })} className="bg-emerald-600 hover:bg-emerald-700">
                Завершить экзамен
                <CheckCircle2 className="w-4 h-4 ml-1" />
              </Button>
            ) : (
              <Button size="sm" onClick={() => goToQuestion(currentIdx + 1)} disabled={!currentAnswered}>
                Далее<ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            )}
          </CardFooter>
        </Card>
      </div>
      {dialogElement}
      </>
    )
  }

  // ====== ФАЗА: РЕЗУЛЬТАТЫ ======
  if (phase === 'results') {
    const correct = examTickets.filter((t, i) => {
      const ans = answers[i]
      return ans !== null && examOptions[i][ans]?.isCorrect
    }).length
    const total = examTickets.length
    const percent = total > 0 ? Math.round((correct / total) * 100) : 0
    const passed = percent >= 80
    const duration = elapsed

    const grade = percent >= 95 ? { label: 'Отлично', color: 'text-emerald-600', emoji: '🏆' }
      : percent >= 80 ? { label: 'Хорошо', color: 'text-amber-600', emoji: '✅' }
      : percent >= 60 ? { label: 'Удовлетворительно', color: 'text-amber-600', emoji: '⚠️' }
      : { label: 'Неудовлетворительно', color: 'text-red-600', emoji: '❌' }

    return (
      <>
      <div className="space-y-6">
        {/* Главный результат */}
        <Card className={`border-2 text-center ${
          passed
            ? 'bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/30 border-emerald-300 dark:border-emerald-800'
            : 'bg-gradient-to-br from-red-50 to-rose-50 dark:from-red-950/30 dark:to-rose-950/30 border-red-300 dark:border-red-800'
        }`}>
          <CardContent className="pt-8 pb-8">
            <div className="text-6xl mb-3">{passed ? '🎉' : '💪'}</div>
            <div className="text-5xl font-bold tabular-nums mb-2">
              {percent}%
            </div>
            <div className={`text-xl font-semibold ${grade.color}`}>{grade.label}</div>
            <div className="text-sm text-muted-foreground mt-2">
              {correct} из {total} правильных ответов
            </div>
            <div className="flex items-center justify-center gap-2 mt-4">
              {passed ? (
                <Badge className="bg-emerald-600"><CheckCircle2 className="w-3 h-3 mr-1" />Экзамен сдан</Badge>
              ) : (
                <Badge variant="destructive"><XCircle className="w-3 h-3 mr-1" />Экзамен не сдан (нужно 80%+)</Badge>
              )}
            </div>
            <div className="mt-4 flex items-center justify-center gap-4 text-sm text-muted-foreground">
              <span className="flex items-center gap-1"><Clock className="w-4 h-4" />{formatTime(duration)}</span>
              <span className="flex items-center gap-1"><TrendingUp className="w-4 h-4" />{total} вопросов</span>
            </div>
          </CardContent>
        </Card>

        {/* Детальный разбор */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2"><AlertCircle className="w-5 h-5 text-amber-500" />Разбор ответов</CardTitle>
            <CardDescription>Проверьте правильные ответы на каждый вопрос</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2">
              {examTickets.map((t, i) => {
                const ans = answers[i]
                const isCorrect = ans !== null && examOptions[i][ans]?.isCorrect
                const correctIdx = examOptions[i].findIndex(o => o.isCorrect)
                return (
                  <div key={t.id} className={`p-3 rounded-lg border-2 ${
                    isCorrect
                      ? 'border-emerald-200 bg-emerald-50/50 dark:bg-emerald-950/20 dark:border-emerald-800'
                      : 'border-red-200 bg-red-50/50 dark:bg-red-950/20 dark:border-red-800'
                  }`}>
                    <div className="flex items-start gap-2 mb-2">
                      <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 ${
                        isCorrect ? 'bg-emerald-500 text-white' : 'bg-red-500 text-white'
                      }`}>
                        {isCorrect ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                      </div>
                      <div className="text-sm font-medium flex-1">
                        <span className="text-xs text-muted-foreground">Вопрос {i + 1} · Раздел {t.section}</span>
                        <div className="mt-0.5"><Highlight text={t.question} enabled={highlightEnabled} /></div>
                      </div>
                    </div>
                    <div className="ml-8 space-y-1 text-xs">
                      <div className="text-emerald-700 dark:text-emerald-300">
                        <strong>✓ Правильно:</strong> <Highlight text={examOptions[i][correctIdx]?.text ?? ''} enabled={highlightEnabled} />
                      </div>
                      {!isCorrect && ans !== null && (
                        <div className="text-red-700 dark:text-red-300">
                          <strong>✗ Ваш ответ:</strong> <Highlight text={examOptions[i][ans]?.text ?? ''} enabled={highlightEnabled} />
                        </div>
                      )}
                      {ans === null && (
                        <div className="text-muted-foreground italic">
                          Не отвечено
                        </div>
                      )}
                      {t.mnemonic && (
                        <div className="mt-1.5 p-2 rounded bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-100 border border-amber-200 dark:border-amber-800">
                          💡 {t.mnemonic}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </CardContent>
          <CardFooter className="flex justify-center gap-3 pt-4 border-t">
            <Button variant="outline" onClick={() => setPhase('config')}>
              <RotateCcw className="w-4 h-4 mr-1" />Новый экзамен
            </Button>
            <Button onClick={() => { setAnswers(new Array(examTickets.length).fill(null)); setCurrentIdx(0); setStartTime(Date.now()); setElapsed(0); setPhase('taking') }}>
              <Play className="w-4 h-4 mr-1" />Повторить эти вопросы
            </Button>
          </CardFooter>
        </Card>
      </div>
      {dialogElement}
      </>
    )
  }

  return null
}
