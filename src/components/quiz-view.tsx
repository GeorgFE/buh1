'use client'

import { useState, useMemo, useEffect, useRef, useCallback } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Label } from '@/components/ui/label'
import {
  Timer,
  Play,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Trophy,
  Clock,
  Target,
  Sparkles,
  Brain,
  ChevronRight,
  ChevronLeft,
  Flag,
  Award,
  TrendingUp,
  Layers,
  Zap,
  AlertCircle,
  Download,
  FileJson,
  FileSpreadsheet,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { ALL_TICKETS as TICKETS, SECTIONS, type Ticket } from '@/lib/tickets-data'
import { getShuffledOptions, type QuestionOption } from '@/lib/distractors'
import {
  loadProgress,
  saveProgress,
  updateStreak,
  recordStudySession,
  xpForRating,
  createCard,
  scheduleCard,
  type Rating,
  type Progress,
} from '@/lib/anki-sm2'
import { addMistake, removeMistake } from '@/lib/mistakes'
import { buildQuizResultCsv, buildQuizResultJson, downloadTextFile, recordQuizResult } from '@/lib/quiz-export'
import { playCorrectSound, playWrongSound, playAchievementSound, isSoundsEnabled, setSoundsEnabled } from '@/lib/sound-effects'

type Phase = 'setup' | 'running' | 'results'

type QuizConfig = {
  questionCount: 10 | 20 | 30
  sectionFilter: 'all' | number
  timed: boolean
  minutesPerQuestion: number // 0.5 / 1 / 1.5 / 2
}

type QuizQuestion = {
  ticket: Ticket
  options: QuestionOption[]
  selectedAnswer: number | null
  isCorrect: boolean | null
  timeSpentMs: number
}

export type QuizResult = {
  questions: QuizQuestion[]
  totalTimeMs: number
  config: QuizConfig
  startedAt: number
  endedAt: number
}

const DEFAULT_CONFIG: QuizConfig = {
  questionCount: 10,
  sectionFilter: 'all',
  timed: true,
  minutesPerQuestion: 1,
}

function shuffleArray<T>(arr: T[]): T[] {
  const result = [...arr]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

function formatTime(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export function QuizView() {
  const [phase, setPhase] = useState<Phase>('setup')
  const [config, setConfig] = useState<QuizConfig>(DEFAULT_CONFIG)
  const [questions, setQuestions] = useState<QuizQuestion[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [result, setResult] = useState<QuizResult | null>(null)
  const [showResult, setShowResult] = useState(false)
  const [timeRemainingMs, setTimeRemainingMs] = useState(0)
  const [questionStartedAt, setQuestionStartedAt] = useState(0)
  const [quizStartedAt, setQuizStartedAt] = useState(0)
  const [soundsOn, setSoundsOn] = useState(() => isSoundsEnabled())

  // Refs for timer interval (avoid stale closures)
  const quizStartedAtRef = useRef(0)
  quizStartedAtRef.current = quizStartedAt
  const questionStartedAtRef = useRef(0)
  questionStartedAtRef.current = questionStartedAt
  const configRef = useRef(config)
  configRef.current = config
  const phaseRef = useRef(phase)
  phaseRef.current = phase

  // Pool of available tickets based on section filter
  const availableTickets = useMemo(() => {
    if (config.sectionFilter === 'all') return TICKETS
    return TICKETS.filter((t) => t.section === config.sectionFilter)
  }, [config.sectionFilter])

  const maxQuestions = Math.min(availableTickets.length, 30)

  // ===== Setup → Running =====
  const startQuiz = useCallback(() => {
    const pool = config.sectionFilter === 'all' ? TICKETS : TICKETS.filter((t) => t.section === config.sectionFilter)
    const shuffled = shuffleArray(pool).slice(0, Math.min(config.questionCount, pool.length))
    const quizQuestions: QuizQuestion[] = shuffled.map((ticket) => ({
      ticket,
      options: getShuffledOptions(ticket),
      selectedAnswer: null,
      isCorrect: null,
      timeSpentMs: 0,
    }))
    setQuestions(quizQuestions)
    setCurrentIndex(0)
    setShowResult(false)
    const now = Date.now()
    setQuizStartedAt(now)
    setQuestionStartedAt(now)
    if (config.timed) {
      setTimeRemainingMs(config.minutesPerQuestion * 60 * 1000)
    }
    setResult(null)
    setPhase('running')
  }, [config])

  // ===== Answer handler =====
  const handleAnswer = useCallback(
    (optionIndex: number) => {
      if (showResult || phase !== 'running') return
      const q = questions[currentIndex]
      if (!q || !q.options[optionIndex]) return

      const isCorrect = q.options[optionIndex].isCorrect
      const now = Date.now()
      const timeSpentMs = now - questionStartedAt

      // Update question state
      const updatedQuestions = [...questions]
      updatedQuestions[currentIndex] = {
        ...q,
        selectedAnswer: optionIndex,
        isCorrect,
        timeSpentMs,
      }
      setQuestions(updatedQuestions)
      setShowResult(true)

      // Persist to SM-2 progress (same as AnkiTrainer)
      const progress = loadProgress()
      if (progress) {
        const rating: Rating = isCorrect ? 4 : 0
        const existing = progress.cards[q.ticket.id] || createCard(q.ticket.id)
        const updated = scheduleCard(existing, rating)
        const xp = xpForRating(rating)
        const newProgress: Progress = {
          ...progress,
          cards: { ...progress.cards, [q.ticket.id]: updated },
          xp: progress.xp + xp,
        }
        const streakProgress = updateStreak(newProgress)
        saveProgress(streakProgress)
        recordStudySession(1)
      }
      // Update mistakes list
      if (isCorrect) {
        removeMistake(q.ticket.id)
      } else {
        addMistake(q.ticket.id)
      }

      // Play sound effect
      if (isCorrect) playCorrectSound(); else playWrongSound()
    },
    [showResult, phase, questions, currentIndex, questionStartedAt],
  )

  // ===== Next / Prev / Finish =====
  const goToNext = useCallback(() => {
    if (currentIndex >= questions.length - 1) {
      // Finish quiz
      const endedAt = Date.now()
      const finalResult: QuizResult = {
        questions,
        totalTimeMs: endedAt - quizStartedAt,
        config,
        startedAt: quizStartedAt,
        endedAt,
      }
      setResult(finalResult)
      setPhase('results')
      // Сохраняем в историю квизов (для достижения «Идеальный квиз»).
      recordQuizResult(finalResult)
      // Play achievement sound if >=80% accuracy
      const correctCount = finalResult.questions.filter((qq) => qq.isCorrect).length
      const accuracy = finalResult.questions.length > 0 ? (correctCount / finalResult.questions.length) * 100 : 0
      if (accuracy >= 80) {
        setTimeout(() => playAchievementSound(), 300)
      }
      return
    }
    setCurrentIndex(currentIndex + 1)
    setShowResult(false)
    setQuestionStartedAt(Date.now())
    if (config.timed) {
      setTimeRemainingMs(config.minutesPerQuestion * 60 * 1000)
    }
  }, [currentIndex, questions, quizStartedAt, config])

  const goToPrev = useCallback(() => {
    if (currentIndex === 0) return
    setCurrentIndex(currentIndex - 1)
    setShowResult(true) // previous questions already answered
    setQuestionStartedAt(Date.now())
  }, [currentIndex])

  // ===== Timer tick =====
  useEffect(() => {
    if (phase !== 'running' || !config.timed || showResult) return
    const interval = setInterval(() => {
      const remaining = configRef.current.minutesPerQuestion * 60 * 1000 - (Date.now() - questionStartedAtRef.current)
      if (remaining <= 0) {
        // Time's up — auto-answer as wrong (skip)
        setTimeRemainingMs(0)
        const q = questions[currentIndex]
        if (q && !showResult) {
          const updatedQuestions = [...questions]
          updatedQuestions[currentIndex] = {
            ...q,
            selectedAnswer: -1, // -1 = timeout
            isCorrect: false,
            timeSpentMs: configRef.current.minutesPerQuestion * 60 * 1000,
          }
          setQuestions(updatedQuestions)
          setShowResult(true)
          // Record as mistake
          addMistake(q.ticket.id)
          const progress = loadProgress()
          if (progress) {
            const existing = progress.cards[q.ticket.id] || createCard(q.ticket.id)
            const updated = scheduleCard(existing, 0)
            const newProgress: Progress = {
              ...progress,
              cards: { ...progress.cards, [q.ticket.id]: updated },
              xp: progress.xp + xpForRating(0),
            }
            saveProgress(updateStreak(newProgress))
            recordStudySession(1)
          }
        }
      } else {
        setTimeRemainingMs(remaining)
      }
    }, 100)
    return () => clearInterval(interval)
  }, [phase, config.timed, showResult, currentIndex, questions])

  // ===== Keyboard navigation (1-4 / A-D / Enter) =====
  const showResultRef = useRef(showResult)
  showResultRef.current = showResult
  const questionsRef = useRef(questions)
  questionsRef.current = questions
  const currentIndexRef = useRef(currentIndex)
  currentIndexRef.current = currentIndex
  const handleAnswerRef = useRef(handleAnswer)
  handleAnswerRef.current = handleAnswer
  const goToNextRef = useRef(goToNext)
  goToNextRef.current = goToNext

  useEffect(() => {
    if (phase !== 'running') return
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return
      }
      const key = e.key.toLowerCase()
      const optIdx = ['1', '2', '3', '4', 'a', 'b', 'c', 'd'].indexOf(key)
      if (optIdx >= 0) {
        const idx = optIdx % 4
        const q = questionsRef.current[currentIndexRef.current]
        if (!showResultRef.current && q && q.options[idx]) {
          e.preventDefault()
          handleAnswerRef.current(idx)
        }
        return
      }
      if (key === 'enter' || key === ' ') {
        if (showResultRef.current) {
          e.preventDefault()
          goToNextRef.current()
        }
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [phase])

  // ===== Restart =====
  const restart = () => {
    setPhase('setup')
    setQuestions([])
    setResult(null)
    setShowResult(false)
    setCurrentIndex(0)
  }

  // Compute results section stats (must be before any early return — Rules of Hooks)
  const sectionStats = useMemo(() => {
    if (!result) return []
    const map = new Map<number, { total: number; correct: number; section: (typeof SECTIONS)[number] }>()
    for (const q of result.questions) {
      const sec = SECTIONS.find((s) => s.id === q.ticket.section)!
      const existing = map.get(q.ticket.section) || { total: 0, correct: 0, section: sec }
      existing.total += 1
      if (q.isCorrect) existing.correct += 1
      map.set(q.ticket.section, existing)
    }
    return Array.from(map.values()).sort((a, b) => b.correct / b.total - a.correct / a.total || b.total - a.total)
  }, [result])

  // =====================================================================
  // SETUP PHASE
  // =====================================================================
  if (phase === 'setup') {
    return (
      <div className="space-y-6">
        <Card className="bg-gradient-to-br from-violet-50 via-white to-fuchsia-50 dark:from-violet-950/30 dark:via-card dark:to-fuchsia-950/30 border-violet-200 dark:border-violet-900 overflow-hidden relative">
          <div className="absolute inset-0 opacity-[0.06] pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle at 20% 30%, rgba(139,92,246,0.4) 0%, transparent 50%), radial-gradient(circle at 80% 70%, rgba(217,70,239,0.4) 0%, transparent 50%)' }} />
          <CardContent className="pt-6 relative">
            <div className="flex items-start gap-4">
              <div className="bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white rounded-2xl p-3 shadow-lg shadow-violet-500/30 flex-shrink-0">
                <Timer className="w-7 h-7" />
              </div>
              <div>
                <h2 className="text-2xl font-bold tracking-tight">Режим «Квиз»</h2>
                <p className="text-sm text-muted-foreground mt-1 leading-relaxed max-w-2xl">
                  Быстрая проверка знаний перед экзаменом. Случайные вопросы из всех разделов,
                  таймер (по желанию), разбор результатов по разделам. Идеально для разогрева
                  перед настоящим экзаменом на 14 билетов.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Target className="w-5 h-5 text-violet-500" />
              Настройки квиза
            </CardTitle>
            <CardDescription>Выберите параметры и нажмите «Начать квиз»</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Question count */}
            <div className="space-y-3">
              <Label className="text-sm font-medium flex items-center gap-2">
                <Layers className="w-4 h-4 text-muted-foreground" />
                Количество вопросов
              </Label>
              <div className="grid grid-cols-3 gap-3">
                {([10, 20, 30] as const).map((n) => (
                  <button
                    key={n}
                    onClick={() => setConfig((c) => ({ ...c, questionCount: n }))}
                    disabled={n > maxQuestions}
                    className={`p-4 rounded-xl border-2 transition-all text-center ${
                      config.questionCount === n
                        ? 'border-violet-500 bg-violet-50 dark:bg-violet-950/30 shadow-md shadow-violet-500/10'
                        : 'border-border hover:border-violet-300 hover:bg-violet-50/50 dark:hover:bg-violet-950/20'
                    } ${n > maxQuestions ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
                  >
                    <div className={`text-2xl font-bold ${config.questionCount === n ? 'text-violet-600 dark:text-violet-300' : ''}`}>{n}</div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">вопросов</div>
                  </button>
                ))}
              </div>
              {maxQuestions < 30 && (
                <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  В выбранном разделе всего {maxQuestions} вопросов
                </p>
              )}
            </div>

            <Separator />

            {/* Section filter */}
            <div className="space-y-3">
              <Label className="text-sm font-medium flex items-center gap-2">
                <Brain className="w-4 h-4 text-muted-foreground" />
                Раздел
              </Label>
              <Select
                value={String(config.sectionFilter)}
                onValueChange={(v) => setConfig((c) => ({ ...c, sectionFilter: v === 'all' ? 'all' : Number(v) }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Все разделы ({TICKETS.length} вопросов)</SelectItem>
                  {SECTIONS.map((s) => {
                    const count = TICKETS.filter((t) => t.section === s.id).length
                    return (
                      <SelectItem key={s.id} value={String(s.id)}>
                        {s.id}. {s.short} ({count})
                      </SelectItem>
                    )
                  })}
                </SelectContent>
              </Select>
            </div>

            <Separator />

            {/* Timer toggle */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-medium flex items-center gap-2 cursor-pointer" htmlFor="timer-toggle">
                  <Clock className="w-4 h-4 text-muted-foreground" />
                  Таймер на вопрос
                </Label>
                <Checkbox
                  id="timer-toggle"
                  checked={config.timed}
                  onCheckedChange={(v) => setConfig((c) => ({ ...c, timed: v === true }))}
                />
              </div>
              {config.timed && (
                <div className="space-y-2 pl-6 border-l-2 border-violet-100 dark:border-violet-900/50">
                  <Label className="text-xs text-muted-foreground">Минут на вопрос</Label>
                  <RadioGroup
                    value={String(config.minutesPerQuestion)}
                    onValueChange={(v) => setConfig((c) => ({ ...c, minutesPerQuestion: Number(v) }))}
                    className="flex gap-4 flex-wrap"
                  >
                    {[
                      { v: 0.5, label: '30 сек', desc: 'блиц' },
                      { v: 1, label: '1 мин', desc: 'стандарт' },
                      { v: 1.5, label: '1.5 мин', desc: 'спокойно' },
                      { v: 2, label: '2 мин', desc: 'экзамен' },
                    ].map((opt) => (
                      <div key={opt.v} className="flex items-center gap-2">
                        <RadioGroupItem value={String(opt.v)} id={`t-${opt.v}`} />
                        <Label htmlFor={`t-${opt.v}`} className="text-sm cursor-pointer">
                          <span className="font-medium">{opt.label}</span>
                          <span className="text-[10px] text-muted-foreground ml-1">({opt.desc})</span>
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                </div>
              )}
            </div>
          </CardContent>
          <CardFooter className="border-t bg-muted/30 py-4">
            <div className="w-full space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-medium flex items-center gap-2 cursor-pointer" htmlFor="sounds-toggle">
                  {soundsOn ? <Volume2 className="w-4 h-4 text-violet-500" /> : <VolumeX className="w-4 h-4 text-muted-foreground" />}
                  Звуковые эффекты
                </Label>
                <Checkbox
                  id="sounds-toggle"
                  checked={soundsOn}
                  onCheckedChange={(v) => { const next = v === true; setSoundsOn(next); setSoundsEnabled(next) }}
                />
              </div>
              <Button onClick={startQuiz} size="lg" className="w-full bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-700 hover:to-fuchsia-700 text-white shadow-lg shadow-violet-500/30">
                <Play className="w-5 h-5 mr-2" />
                Начать квиз · {Math.min(config.questionCount, maxQuestions)} вопросов
              </Button>
            </div>
          </CardFooter>
        </Card>

        {/* Tips card */}
        <Card className="bg-amber-50/50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900">
          <CardContent className="pt-6">
            <div className="flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-amber-900 dark:text-amber-100 leading-relaxed">
                <strong>Совет:</strong> Квиз сохраняет прогресс в общую статистику (XP, серия дней,
                ошибки) — как и обычный Тест. Если ответите неверно, билет попадёт в «Ошибки» для
                отработки. Горячие клавиши: <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">1</kbd>–<kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">4</kbd> для ответа, <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">Enter</kbd> для следующего.
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  // =====================================================================
  // RUNNING PHASE
  // =====================================================================
  if (phase === 'running') {
    const q = questions[currentIndex]
    if (!q) return <div className="text-center py-12 text-muted-foreground">Нет вопросов</div>

    const totalProgress = ((currentIndex + (showResult ? 1 : 0)) / questions.length) * 100
    const timerPercent = config.timed ? (timeRemainingMs / (config.minutesPerQuestion * 60 * 1000)) * 100 : 0
    const isTimerCritical = config.timed && timeRemainingMs < 10000 && !showResult
    const isTimeout = q.selectedAnswer === -1

    return (
      <div className="space-y-5">
        {/* Top status bar */}
        <Card className="border-2 border-violet-200 dark:border-violet-900 bg-gradient-to-r from-violet-50/50 to-fuchsia-50/50 dark:from-violet-950/20 dark:to-fuchsia-950/20">
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="flex items-center gap-3">
                <div className="bg-violet-600 text-white rounded-xl p-2 shadow-md shadow-violet-500/30">
                  <Timer className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs text-muted-foreground uppercase tracking-wide">Вопрос</div>
                  <div className="text-xl font-bold tabular-nums">
                    {currentIndex + 1} <span className="text-muted-foreground font-normal text-base">/ {questions.length}</span>
                  </div>
                </div>
              </div>
              {config.timed && (
                <div className={`flex items-center gap-2 px-4 py-2 rounded-xl border-2 transition-colors ${
                  isTimerCritical
                    ? 'border-red-400 bg-red-50 dark:bg-red-950/30 animate-pulse'
                    : showResult
                    ? 'border-muted bg-muted/30'
                    : 'border-violet-300 bg-white dark:bg-card'
                }`}>
                  <Clock className={`w-5 h-5 ${isTimerCritical ? 'text-red-500' : 'text-violet-500'}`} />
                  <div>
                    <div className="text-xs text-muted-foreground uppercase tracking-wide">Осталось</div>
                    <div className={`text-xl font-bold tabular-nums font-mono ${isTimerCritical ? 'text-red-600 dark:text-red-400' : ''}`}>
                      {formatTime(timeRemainingMs)}
                    </div>
                  </div>
                </div>
              )}
              <Button variant="ghost" size="sm" onClick={restart} className="text-muted-foreground">
                <RotateCcw className="w-3.5 h-3.5 mr-1" />
                Прервать
              </Button>
            </div>
            <Progress value={totalProgress} className="h-1.5 mt-3" />
          </CardContent>
        </Card>

        {/* Timer bar (separate from main progress) */}
        {config.timed && !showResult && (
          <div className="h-1 w-full bg-muted rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-100 ease-linear ${
                isTimerCritical ? 'bg-red-500' : timerPercent < 50 ? 'bg-amber-500' : 'bg-violet-500'
              }`}
              style={{ width: `${timerPercent}%` }}
            />
          </div>
        )}

        {/* Question card */}
        <Card className="border-2">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Badge className={SECTIONS.find((s) => s.id === q.ticket.section)?.color}>
                  Раздел {q.ticket.section}
                </Badge>
                <Badge variant="outline">{SECTIONS.find((s) => s.id === q.ticket.section)?.short}</Badge>
                <Badge variant="secondary" className="text-[10px]">№{q.ticket.number}</Badge>
              </div>
              {showResult && (
                <Badge variant={q.isCorrect ? 'default' : 'destructive'} className={q.isCorrect ? 'bg-emerald-600' : ''}>
                  {q.isCorrect ? (
                    <>
                      <CheckCircle2 className="w-3 h-3 mr-1" /> Верно
                    </>
                  ) : (
                    <>
                      <XCircle className="w-3 h-3 mr-1" /> {isTimeout ? 'Время вышло' : 'Неверно'}
                    </>
                  )}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-wide mb-2">Вопрос</div>
              <div className="text-lg leading-relaxed">{q.ticket.question}</div>
            </div>
            <Separator />
            <div className="space-y-2">
              <div className="text-xs text-muted-foreground uppercase tracking-wide mb-2">Выберите правильный ответ:</div>
              {q.options.map((option, idx) => {
                const isSelected = q.selectedAnswer === idx
                const showCorrect = showResult && option.isCorrect
                const showWrong = showResult && isSelected && !option.isCorrect
                let cls = 'border-2 text-left transition-all '
                if (!showResult) cls += 'hover:border-violet-400 hover:bg-violet-50/50 dark:hover:bg-violet-950/20 cursor-pointer '
                else if (showCorrect) cls += 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 '
                else if (showWrong) cls += 'border-red-500 bg-red-50 dark:bg-red-950/30 '
                else cls += 'border-border opacity-60 '
                return (
                  <button
                    key={idx}
                    onClick={() => handleAnswer(idx)}
                    disabled={showResult}
                    className={`w-full p-3 rounded-lg ${cls} flex items-start gap-3`}
                  >
                    <span
                      className={`flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-sm font-bold ${
                        showCorrect
                          ? 'bg-emerald-500 text-white'
                          : showWrong
                          ? 'bg-red-500 text-white'
                          : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      {showCorrect ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : showWrong ? (
                        <XCircle className="w-4 h-4" />
                      ) : (
                        String.fromCharCode(65 + idx)
                      )}
                    </span>
                    <span className="text-sm leading-relaxed flex-1 pt-0.5">{option.text}</span>
                  </button>
                )
              })}
            </div>

            {showResult && (
              <div className="space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-300">
                <Separator />
                <div
                  className={`p-3 rounded-lg border-2 ${
                    q.isCorrect
                      ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30'
                      : 'border-red-300 bg-red-50 dark:bg-red-950/30'
                  }`}
                >
                  <div
                    className={`text-sm font-medium ${
                      q.isCorrect ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'
                    }`}
                  >
                    {q.isCorrect ? '✅ Верно!' : isTimeout ? '⏰ Время вышло!' : '❌ Неправильно!'}
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">
                    {q.isCorrect
                      ? `+${xpForRating(4)} XP · Затрачено ${formatTime(q.timeSpentMs)}`
                      : `+${xpForRating(0)} XP · Правильный ответ отмечен зелёным`}
                  </div>
                </div>
                {q.ticket.logic && (
                  <div>
                    <div className="text-xs text-violet-600 dark:text-violet-400 uppercase tracking-wide mb-1 font-medium flex items-center gap-1">
                      <Brain className="w-3 h-3" />
                      Логика
                    </div>
                    <div className="text-sm text-muted-foreground leading-relaxed">{q.ticket.logic}</div>
                  </div>
                )}
                {q.ticket.mnemonic && (
                  <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg">
                    <div className="text-xs text-amber-700 dark:text-amber-300 uppercase tracking-wide mb-1 font-medium flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      Мнемоника
                    </div>
                    <div className="text-sm text-amber-900 dark:text-amber-100">{q.ticket.mnemonic}</div>
                  </div>
                )}
              </div>
            )}
          </CardContent>
          <CardFooter className="flex justify-between items-center w-full pt-3 border-t">
            <Button variant="outline" size="sm" onClick={goToPrev} disabled={currentIndex === 0 || !showResult}>
              <ChevronLeft className="w-4 h-4 mr-1" />
              Назад
            </Button>
            <div className="text-xs text-muted-foreground">
              {showResult
                ? currentIndex === questions.length - 1
                  ? 'Нажми «Завершить»'
                  : 'Нажми «Далее»'
                : 'Выбери вариант ответа'}
            </div>
            <Button
              variant={showResult ? 'default' : 'outline'}
              size="sm"
              onClick={goToNext}
              disabled={!showResult}
              className={showResult ? 'bg-violet-600 hover:bg-violet-700' : ''}
            >
              {currentIndex === questions.length - 1 ? (
                <>
                  Завершить <Trophy className="w-4 h-4 ml-1" />
                </>
              ) : (
                <>
                  Далее <ChevronRight className="w-4 h-4 ml-1" />
                </>
              )}
            </Button>
          </CardFooter>
        </Card>

        {/* Mini-map of all questions */}
        <Card>
          <CardContent className="pt-5 pb-4">
            <div className="text-xs text-muted-foreground uppercase tracking-wide mb-2">Карта ответов</div>
            <div className="flex flex-wrap gap-1.5">
              {questions.map((qq, i) => {
                let bg = 'bg-muted hover:bg-muted/80'
                if (qq.isCorrect === true) bg = 'bg-emerald-500 hover:bg-emerald-600'
                else if (qq.isCorrect === false) bg = 'bg-red-500 hover:bg-red-600'
                else if (i === currentIndex) bg = 'bg-violet-500 ring-2 ring-violet-300 ring-offset-1'
                return (
                  <button
                    key={i}
                    onClick={() => {
                      if (i < currentIndex || (i === currentIndex && showResult)) {
                        setCurrentIndex(i)
                        setShowResult(qq.isCorrect !== null)
                        setQuestionStartedAt(Date.now())
                      }
                    }}
                    disabled={i > currentIndex}
                    className={`quiz-mini-cell w-7 h-7 rounded text-xs font-bold text-white ${bg} ${
                      i > currentIndex ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer'
                    }`}
                    title={`Вопрос ${i + 1}${qq.isCorrect === true ? ' · верно' : qq.isCorrect === false ? ' · неверно' : ''}`}
                  >
                    {i + 1}
                  </button>
                )
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  // =====================================================================
  // RESULTS PHASE
  // =====================================================================
  if (phase === 'results' && result) {
    const correctCount = result.questions.filter((q) => q.isCorrect).length
    const wrongCount = result.questions.length - correctCount
    const accuracy = result.questions.length > 0 ? Math.round((correctCount / result.questions.length) * 100) : 0
    const avgTimePerQuestion = result.questions.length > 0 ? result.totalTimeMs / result.questions.length : 0

    // Time analysis
    const sortedByTime = [...result.questions].sort((a, b) => b.timeSpentMs - a.timeSpentMs)
    const slowestQuestion = sortedByTime[0]
    const fastestCorrect = [...result.questions].filter((q) => q.isCorrect).sort((a, b) => a.timeSpentMs - b.timeSpentMs)[0]

    // Performance grade
    let grade: { label: string; color: string; icon: typeof Trophy } = { label: 'Попробуйте ещё', color: 'text-red-500', icon: RotateCcw }
    if (accuracy >= 90) grade = { label: 'Отлично!', color: 'text-emerald-500', icon: Award }
    else if (accuracy >= 75) grade = { label: 'Хорошо', color: 'text-violet-500', icon: Trophy }
    else if (accuracy >= 50) grade = { label: 'Неплохо', color: 'text-amber-500', icon: TrendingUp }
    else if (accuracy >= 25) grade = { label: 'Есть над чем поработать', color: 'text-orange-500', icon: Target }

    const GradeIcon = grade.icon

    return (
      <div className="space-y-5">
        {/* Hero results card */}
        <Card className={`border-2 overflow-hidden relative ${accuracy >= 90 ? 'sparkle' : ''}`}>
          <div
            className="absolute inset-0 opacity-[0.08] pointer-events-none"
            style={{
              backgroundImage: `radial-gradient(circle at 30% 30%, ${accuracy >= 75 ? 'rgba(16,185,129,0.5)' : 'rgba(139,92,246,0.5)'} 0%, transparent 50%), radial-gradient(circle at 70% 70%, ${accuracy >= 75 ? 'rgba(16,185,129,0.3)' : 'rgba(217,70,239,0.3)'} 0%, transparent 50%)`,
            }}
          />
          <CardContent className="pt-8 pb-8 relative">
            <div className="text-center">
              <div className={`inline-flex items-center justify-center w-16 h-16 rounded-full bg-gradient-to-br ${accuracy >= 75 ? 'from-emerald-400 to-emerald-600' : 'from-violet-400 to-fuchsia-600'} text-white shadow-lg mb-4`}>
                <GradeIcon className="w-8 h-8" />
              </div>
              <div className={`text-5xl font-bold tabular-nums ${grade.color} mb-1 number-pop`}>{accuracy}%</div>
              <div className={`text-lg font-medium ${grade.color} mb-1`}>{grade.label}</div>
              <div className="text-sm text-muted-foreground">
                {correctCount} из {result.questions.length} верно · {formatTime(result.totalTimeMs)}
              </div>
            </div>

            {/* Stat grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6">
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-center">
                <CheckCircle2 className="w-5 h-5 text-emerald-500 mx-auto mb-1" />
                <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">{correctCount}</div>
                <div className="text-[11px] text-muted-foreground">верных</div>
              </div>
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-center">
                <XCircle className="w-5 h-5 text-red-500 mx-auto mb-1" />
                <div className="text-2xl font-bold text-red-600 dark:text-red-400 tabular-nums">{wrongCount}</div>
                <div className="text-[11px] text-muted-foreground">ошибок</div>
              </div>
              <div className="p-3 rounded-lg bg-violet-50 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-900 text-center">
                <Clock className="w-5 h-5 text-violet-500 mx-auto mb-1" />
                <div className="text-2xl font-bold text-violet-600 dark:text-violet-400 tabular-nums">{formatTime(avgTimePerQuestion)}</div>
                <div className="text-[11px] text-muted-foreground">среднее/вопрос</div>
              </div>
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-center">
                <Zap className="w-5 h-5 text-amber-500 mx-auto mb-1" />
                <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                  +{result.questions.reduce((acc, q) => acc + xpForRating(q.isCorrect ? 4 : 0), 0)}
                </div>
                <div className="text-[11px] text-muted-foreground">XP заработано</div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Actions */}
        <div className="flex gap-3 flex-wrap">
          <Button onClick={startQuiz} size="lg" className="flex-1 min-w-[200px] bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-700 hover:to-fuchsia-700 text-white shadow-lg shadow-violet-500/30">
            <RotateCcw className="w-4 h-4 mr-2" />
            Новый квиз
          </Button>
          <Button onClick={restart} size="lg" variant="outline" className="flex-1 min-w-[200px]">
            <Target className="w-4 h-4 mr-2" />
            Изменить настройки
          </Button>
        </div>

        {/* Export results */}
        <Card className="bg-muted/30 border-dashed">
          <CardContent className="py-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-violet-100 dark:bg-violet-950/40 text-violet-600 dark:text-violet-400 flex items-center justify-center flex-shrink-0">
                  <Download className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium">Сохранить результат квиза</div>
                  <div className="text-xs text-muted-foreground">Все вопросы, ответы, время и итоги — для отслеживания прогресса</div>
                </div>
              </div>
              <div className="flex gap-2 flex-shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const csv = buildQuizResultCsv(result)
                    const ts = new Date(result.endedAt).toISOString().replace(/[:.]/g, '-').slice(0, 19)
                    downloadTextFile(`1c-pro-quiz-${ts}.csv`, csv, 'text/csv;charset=utf-8;')
                  }}
                >
                  <FileSpreadsheet className="w-4 h-4 mr-1.5" />
                  CSV
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const json = buildQuizResultJson(result)
                    const ts = new Date(result.endedAt).toISOString().replace(/[:.]/g, '-').slice(0, 19)
                    downloadTextFile(`1c-pro-quiz-${ts}.json`, json, 'application/json;charset=utf-8;')
                  }}
                >
                  <FileJson className="w-4 h-4 mr-1.5" />
                  JSON
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Section breakdown */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Layers className="w-4 h-4 text-violet-500" />
              Разбор по разделам
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {sectionStats.map(({ section, total, correct }) => {
              const percent = Math.round((correct / total) * 100)
              return (
                <div key={section.id} className="flex items-center gap-3">
                  <Badge className={`${section.color} flex-shrink-0 w-8 justify-center`}>{section.id}</Badge>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-sm font-medium truncate">{section.short}</span>
                      <span className="text-xs text-muted-foreground tabular-nums flex-shrink-0">
                        {correct}/{total} · {percent}%
                      </span>
                    </div>
                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-500 ${
                          percent >= 75 ? 'bg-emerald-500' : percent >= 50 ? 'bg-amber-500' : 'bg-red-500'
                        }`}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>

        {/* Time analysis */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Clock className="w-4 h-4 text-violet-500" />
              Анализ времени
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {slowestQuestion && (
              <div className="flex items-start gap-3 p-3 rounded-lg bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-900">
                <Flag className="w-4 h-4 text-orange-500 flex-shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium text-orange-700 dark:text-orange-300 uppercase tracking-wide">
                    Самый долгий · {formatTime(slowestQuestion.timeSpentMs)}
                  </div>
                  <div className="text-sm mt-1 line-clamp-2">{slowestQuestion.ticket.question}</div>
                  <div className="text-xs text-muted-foreground mt-1">
                    Раздел {slowestQuestion.ticket.section} · {slowestQuestion.isCorrect ? '✅ верно' : '❌ неверно'}
                  </div>
                </div>
              </div>
            )}
            {fastestCorrect && (
              <div className="flex items-start gap-3 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900">
                <Zap className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium text-emerald-700 dark:text-emerald-300 uppercase tracking-wide">
                    Быстрый верный · {formatTime(fastestCorrect.timeSpentMs)}
                  </div>
                  <div className="text-sm mt-1 line-clamp-2">{fastestCorrect.ticket.question}</div>
                  <div className="text-xs text-muted-foreground mt-1">Раздел {fastestCorrect.ticket.section}</div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* All questions review */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Brain className="w-4 h-4 text-violet-500" />
              Все вопросы ({result.questions.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {result.questions.map((q, i) => (
                <div
                  key={i}
                  className={`p-3 rounded-lg border ${
                    q.isCorrect
                      ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/30 dark:bg-emerald-950/10'
                      : 'border-red-200 dark:border-red-900 bg-red-50/30 dark:bg-red-950/10'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <span
                      className={`flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white ${
                        q.isCorrect ? 'bg-emerald-500' : 'bg-red-500'
                      }`}
                    >
                      {i + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm leading-snug line-clamp-2">{q.ticket.question}</div>
                      <div className="text-xs text-muted-foreground mt-1 flex items-center gap-2 flex-wrap">
                        <Badge variant="outline" className="text-[10px] py-0">Раздел {q.ticket.section}</Badge>
                        <span>⏱ {formatTime(q.timeSpentMs)}</span>
                        <span className={q.isCorrect ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
                          {q.isCorrect ? '✓ верно' : '✗ неверно'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  return null
}
