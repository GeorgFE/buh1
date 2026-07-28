'use client'

import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import {
  Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter,
} from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Clock, BookOpen, Zap, Target, CheckCircle2, AlertTriangle, Lightbulb,
  ChevronDown, ChevronUp, ChevronLeft, ChevronRight, Play, Pause, RotateCcw,
  GraduationCap, Code2, FileText, Table2, ListChecks, Sparkles, Award,
  TimerReset, ArrowRight, Trophy, XCircle,
} from 'lucide-react'
import { EXPRESS_GUIDE, GUIDE_STATS, type GuideBlock, type GuideChapter } from '@/lib/express-guide-data'

const LS_KEY = '1c-pro-express-guide-progress-v1'

type ProgressState = {
  completedChapters: string[]
  readingStartedAt: number | null
  readingElapsedSec: number
  lastVisitedChapter: string | null
  finishedAt: number | null
}

function loadProgress(): ProgressState {
  if (typeof window === 'undefined') {
    return { completedChapters: [], readingStartedAt: null, readingElapsedSec: 0, lastVisitedChapter: null, finishedAt: null }
  }
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (!raw) return { completedChapters: [], readingStartedAt: null, readingElapsedSec: 0, lastVisitedChapter: null, finishedAt: null }
    return JSON.parse(raw)
  } catch {
    return { completedChapters: [], readingStartedAt: null, readingElapsedSec: 0, lastVisitedChapter: null, finishedAt: null }
  }
}

function saveProgress(s: ProgressState) {
  if (typeof window === 'undefined') return
  localStorage.setItem(LS_KEY, JSON.stringify(s))
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
}

export function ExpressGuideView() {
  const [progress, setProgress] = useState<ProgressState>(() => loadProgress())
  const [activeChapterId, setActiveChapterId] = useState<string | null>(
    () => loadProgress().lastVisitedChapter || EXPRESS_GUIDE.chapters[0]?.id || null,
  )
  const [isTimerRunning, setIsTimerRunning] = useState(false)
  const [elapsedSec, setElapsedSec] = useState(0)
  const lastTickRef = useRef<number | null>(null)

  // Load elapsed from saved state on mount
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
        // Persist every 5 seconds
        if (next % 5 === 0) {
          setProgress((p) => {
            const updated = { ...p, readingElapsedSec: next, readingStartedAt: p.readingStartedAt || Date.now() }
            saveProgress(updated)
            return updated
          })
        }
        return next
      })
    }, 1000)
    return () => clearInterval(interval)
  }, [isTimerRunning])

  const totalTargetSec = EXPRESS_GUIDE.totalMinutes * 60
  const timerPercent = Math.min(100, (elapsedSec / totalTargetSec) * 100)
  const isOvertime = elapsedSec > totalTargetSec

  const completedCount = progress.completedChapters.length
  const totalChapters = EXPRESS_GUIDE.chapters.length
  const completionPercent = (completedCount / totalChapters) * 100

  const activeChapter = useMemo(
    () => EXPRESS_GUIDE.chapters.find((c) => c.id === activeChapterId) || null,
    [activeChapterId],
  )

  const activeChapterIdx = useMemo(
    () => EXPRESS_GUIDE.chapters.findIndex((c) => c.id === activeChapterId),
    [activeChapterId],
  )

  const markChapterComplete = useCallback((chapterId: string) => {
    setProgress((p) => {
      if (p.completedChapters.includes(chapterId)) return p
      const updated = { ...p, completedChapters: [...p.completedChapters, chapterId] }
      saveProgress(updated)
      return updated
    })
  }, [])

  const goToChapter = useCallback((chapterId: string) => {
    setActiveChapterId(chapterId)
    setProgress((p) => {
      const updated = { ...p, lastVisitedChapter: chapterId }
      saveProgress(updated)
      return updated
    })
    if (typeof window !== 'undefined') {
      document.getElementById('express-guide-chapter-top')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [])

  const handleStartTimer = useCallback(() => {
    setIsTimerRunning(true)
    setProgress((p) => {
      const updated = { ...p, readingStartedAt: p.readingStartedAt || Date.now(), finishedAt: null }
      saveProgress(updated)
      return updated
    })
  }, [])

  const handlePauseTimer = useCallback(() => {
    setIsTimerRunning(false)
    setProgress((p) => {
      const updated = { ...p, readingElapsedSec: elapsedSec }
      saveProgress(updated)
      return updated
    })
  }, [elapsedSec])

  const handleResetTimer = useCallback(() => {
    if (!confirm('Сбросить таймер и прогресс чтения?')) return
    setIsTimerRunning(false)
    setElapsedSec(0)
    const reset: ProgressState = {
      completedChapters: [],
      readingStartedAt: null,
      readingElapsedSec: 0,
      lastVisitedChapter: EXPRESS_GUIDE.chapters[0]?.id || null,
      finishedAt: null,
    }
    saveProgress(reset)
    setProgress(reset)
    setActiveChapterId(EXPRESS_GUIDE.chapters[0]?.id || null)
  }, [])

  const handleFinish = useCallback(() => {
    setIsTimerRunning(false)
    setProgress((p) => {
      const updated = { ...p, finishedAt: Date.now(), readingElapsedSec: elapsedSec }
      saveProgress(updated)
      return updated
    })
  }, [elapsedSec])

  return (
    <div className="space-y-5">
      {/* HERO */}
      <Card className="overflow-hidden border-violet-200 dark:border-violet-900">
        <div className="bg-gradient-to-br from-violet-600 via-fuchsia-600 to-rose-500 text-white">
          <CardContent className="pt-6 pb-5 space-y-4">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge className="bg-white/20 text-white border-white/30 hover:bg-white/30">
                    <GraduationCap className="w-3 h-3 mr-1" /> 1С-разработчику
                  </Badge>
                  <Badge className="bg-white/20 text-white border-white/30 hover:bg-white/30">
                    <Clock className="w-3 h-3 mr-1" /> {EXPRESS_GUIDE.totalMinutes} мин
                  </Badge>
                  <Badge className="bg-white/20 text-white border-white/30 hover:bg-white/30">
                    <BookOpen className="w-3 h-3 mr-1" /> {GUIDE_STATS.totalChapters} глав
                  </Badge>
                </div>
                <h2 className="text-2xl font-bold leading-tight">{EXPRESS_GUIDE.title}</h2>
                <p className="text-white/90 text-sm">{EXPRESS_GUIDE.subtitle}</p>
                <p className="text-white/80 text-xs">Аудитория: {EXPRESS_GUIDE.audience}</p>
              </div>
              <div className="text-right space-y-1">
                <div className="text-xs uppercase tracking-wide text-white/70">Проходной балл</div>
                <div className="text-lg font-bold">{EXPRESS_GUIDE.passingScore}</div>
                <div className="text-xs text-white/80">{EXPRESS_GUIDE.examFormat}</div>
              </div>
            </div>

            {/* Timer */}
            <div className="bg-white/15 backdrop-blur-sm rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <TimerReset className={`w-5 h-5 ${isOvertime ? 'text-rose-200' : 'text-white'}`} />
                  <div>
                    <div className="text-xs uppercase tracking-wide text-white/70">Таймер чтения</div>
                    <div className={`font-mono text-2xl font-bold ${isOvertime ? 'text-rose-100' : 'text-white'}`}>
                      {formatTime(elapsedSec)}
                      <span className="text-sm font-normal text-white/60 ml-2">/ {formatTime(totalTargetSec)}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {!isTimerRunning ? (
                    <Button size="sm" variant="secondary" onClick={handleStartTimer} disabled={!!progress.finishedAt}>
                      <Play className="w-3.5 h-3.5 mr-1" /> Старт
                    </Button>
                  ) : (
                    <Button size="sm" variant="secondary" onClick={handlePauseTimer}>
                      <Pause className="w-3.5 h-3.5 mr-1" /> Пауза
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" className="text-white hover:bg-white/20" onClick={handleResetTimer}>
                    <RotateCcw className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
              <Progress
                value={timerPercent}
                className="h-2 bg-white/20"
                // override indicator color via style
                style={{ ['--progress-foreground' as string]: isOvertime ? '#fecaca' : '#ffffff'} as React.CSSProperties}
              />
              {isOvertime && (
                <div className="text-xs text-rose-100 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" /> Время вышло. Дочитывай — но постарайся уложиться.
                </div>
              )}
              {progress.finishedAt && (
                <div className="text-xs text-emerald-100 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Методичка пройдена за {formatTime(progress.readingElapsedSec)}.
                  Время до экзамена: открой тренажёр и пройди пробный экзамен!
                </div>
              )}
            </div>

            {/* Progress bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-white/80">
                <span>Прогресс чтения</span>
                <span>{completedCount} / {totalChapters} глав · {Math.round(completionPercent)}%</span>
              </div>
              <Progress value={completionPercent} className="h-2 bg-white/20" />
            </div>
          </CardContent>
        </div>
      </Card>

      {/* STATS ROW */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="border-emerald-200 dark:border-emerald-900">
          <CardContent className="pt-4 pb-4 px-4 flex items-center gap-3">
            <div className="bg-emerald-100 dark:bg-emerald-950/50 rounded-lg p-2">
              <Code2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Ты уже знаешь</div>
              <div className="text-lg font-bold">{GUIDE_STATS.devKnowsBlocks}</div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-rose-200 dark:border-rose-900">
          <CardContent className="pt-4 pb-4 px-4 flex items-center gap-3">
            <div className="bg-rose-100 dark:bg-rose-950/50 rounded-lg p-2">
              <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Ловушек для 1С-ника</div>
              <div className="text-lg font-bold">{GUIDE_STATS.trapBlocks}</div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-violet-200 dark:border-violet-900">
          <CardContent className="pt-4 pb-4 px-4 flex items-center gap-3">
            <div className="bg-violet-100 dark:bg-violet-950/50 rounded-lg p-2">
              <FileText className="w-5 h-5 text-violet-600 dark:text-violet-400" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Проводок разобрано</div>
              <div className="text-lg font-bold">{GUIDE_STATS.entryBlocks}</div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-amber-200 dark:border-amber-900">
          <CardContent className="pt-4 pb-4 px-4 flex items-center gap-3">
            <div className="bg-amber-100 dark:bg-amber-950/50 rounded-lg p-2">
              <Sparkles className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Жёстко запомнить</div>
              <div className="text-lg font-bold">{GUIDE_STATS.rememberBlocks}</div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* CHAPTERS SIDEBAR + CONTENT */}
      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-4">
        {/* Chapters list */}
        <Card className="lg:sticky lg:top-4 h-fit">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <BookOpen className="w-4 h-4" /> Главы методички
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 space-y-1.5 max-h-[60vh] lg:max-h-[70vh] overflow-y-auto pr-1">
            {EXPRESS_GUIDE.chapters.map((ch) => {
              const isActive = ch.id === activeChapterId
              const isDone = progress.completedChapters.includes(ch.id)
              return (
                <button
                  key={ch.id}
                  onClick={() => goToChapter(ch.id)}
                  className={`w-full text-left rounded-lg border px-3 py-2 transition-all ${
                    isActive
                      ? 'border-violet-300 bg-violet-50 dark:bg-violet-950/30 dark:border-violet-800'
                      : 'border-transparent hover:bg-muted/60'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <div
                      className={`flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                        isDone
                          ? 'bg-emerald-500 text-white'
                          : isActive
                            ? 'bg-violet-500 text-white'
                            : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      {isDone ? <CheckCircle2 className="w-3 h-3" /> : ch.number}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className={`text-xs font-medium leading-tight ${isActive ? 'text-violet-700 dark:text-violet-300' : ''}`}>
                        {ch.title}
                      </div>
                      <div className="text-[10px] text-muted-foreground mt-0.5 flex items-center gap-1">
                        <Clock className="w-2.5 h-2.5" /> {ch.readMinutes} мин
                      </div>
                    </div>
                  </div>
                </button>
              )
            })}
          </CardContent>
          {completedCount === totalChapters && !progress.finishedAt && (
            <CardFooter className="pt-0">
              <Button className="w-full" onClick={handleFinish}>
                <Trophy className="w-4 h-4 mr-2" /> Завершить методичку
              </Button>
            </CardFooter>
          )}
        </Card>

        {/* Active chapter content */}
        {activeChapter && (
          <div id="express-guide-chapter-top" className="space-y-4">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <Badge variant="outline" className="font-mono">Глава {activeChapter.number} из {totalChapters}</Badge>
                  <Badge variant="outline" className="bg-violet-50 dark:bg-violet-950/30">
                    <Clock className="w-3 h-3 mr-1" /> {activeChapter.readMinutes} мин
                  </Badge>
                  {progress.completedChapters.includes(activeChapter.id) && (
                    <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300">
                      <CheckCircle2 className="w-3 h-3 mr-1" /> Прочитано
                    </Badge>
                  )}
                </div>
                <CardTitle className="text-xl leading-tight">{activeChapter.title}</CardTitle>
                <CardDescription className="text-sm">{activeChapter.subtitle}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="flex items-start gap-2 p-3 bg-amber-50 dark:bg-amber-950/30 rounded-lg border border-amber-200 dark:border-amber-900">
                  <Target className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-medium text-amber-700 dark:text-amber-300 uppercase tracking-wide">Цель главы</div>
                    <div className="text-sm text-amber-900 dark:text-amber-100 mt-0.5">{activeChapter.goal}</div>
                  </div>
                </div>

                <Separator className="my-3" />

                <div className="space-y-3">
                  {activeChapter.blocks.map((block, idx) => (
                    <BlockRenderer key={idx} block={block} />
                  ))}
                </div>
              </CardContent>
              <CardFooter className="flex flex-col gap-3 items-stretch border-t bg-muted/30 pt-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={activeChapterIdx === 0}
                    onClick={() => {
                      const prev = EXPRESS_GUIDE.chapters[activeChapterIdx - 1]
                      if (prev) goToChapter(prev.id)
                    }}
                  >
                    <ChevronLeft className="w-4 h-4 mr-1" /> Предыдущая
                  </Button>
                  <div className="flex items-center gap-2">
                    {!progress.completedChapters.includes(activeChapter.id) ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => markChapterComplete(activeChapter.id)}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Отметить прочитанным
                      </Button>
                    ) : (
                      <Badge variant="outline" className="text-emerald-600 border-emerald-300">
                        <CheckCircle2 className="w-3 h-3 mr-1" /> Прочитано
                      </Badge>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={activeChapterIdx === totalChapters - 1}
                    onClick={() => {
                      const next = EXPRESS_GUIDE.chapters[activeChapterIdx + 1]
                      if (next) {
                        markChapterComplete(activeChapter.id)
                        goToChapter(next.id)
                      }
                    }}
                  >
                    Следующая <ChevronRight className="w-4 h-4 ml-1" />
                  </Button>
                </div>
                {activeChapterIdx === totalChapters - 1 && completedCount >= totalChapters - 1 && !progress.finishedAt && (
                  <Button className="w-full" onClick={handleFinish}>
                    <Trophy className="w-4 h-4 mr-2" /> Завершить методичку и засечь результат
                  </Button>
                )}
              </CardFooter>
            </Card>
          </div>
        )}
      </div>

      {/* FINAL CTA */}
      {progress.finishedAt && (
        <Card className="border-emerald-300 bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/40 dark:to-teal-950/40 dark:border-emerald-800">
          <CardContent className="pt-6 text-center space-y-3">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-emerald-500 text-white">
              <Award className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold">Методичка пройдена!</h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Время чтения: <strong>{formatTime(progress.readingElapsedSec)}</strong>. Теперь проверь себя —
              открой вкладку «Экзамен» и пройди пробный тест из 14 вопросов.
            </p>
            <div className="text-xs text-muted-foreground">
              Цель: сдать с не более чем 2 ошибками. Если ошибок больше — вернись к главам 7 (НДС) и 4 (Деньги).
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

// ============== BLOCK RENDERER ==============
function BlockRenderer({ block }: { block: GuideBlock }) {
  switch (block.kind) {
    case 'text':
      return (
        <p className="text-sm leading-relaxed text-foreground/90">{block.body}</p>
      )

    case 'devKnows':
      return (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 p-3">
          <div className="flex items-center gap-1.5 mb-1.5">
            <Code2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
              Ты уже знаешь как 1С-ник
            </span>
          </div>
          <div className="text-xs font-medium text-emerald-900 dark:text-emerald-100 mb-1">{block.title}</div>
          <p className="text-sm text-emerald-900/90 dark:text-emerald-100/90 leading-relaxed">{block.body}</p>
        </div>
      )

    case 'trap':
      return (
        <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50/50 dark:bg-rose-950/20 p-3">
          <div className="flex items-center gap-1.5 mb-1.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            <span className="text-xs font-semibold uppercase tracking-wide text-rose-700 dark:text-rose-300">
              Ловушка программиста
            </span>
          </div>
          <div className="text-xs font-medium text-rose-900 dark:text-rose-100 mb-1">{block.title}</div>
          <p className="text-sm text-rose-900/90 dark:text-rose-100/90 leading-relaxed">{block.body}</p>
        </div>
      )

    case 'entry': {
      return (
        <div className="rounded-lg border border-violet-200 dark:border-violet-900 bg-violet-50/40 dark:bg-violet-950/20 p-3">
          <div className="flex items-center gap-1.5 mb-2">
            <FileText className="w-4 h-4 text-violet-600 dark:text-violet-400" />
            <span className="text-xs font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300">
              Проводка
            </span>
          </div>
          <div className="flex items-stretch gap-2 mb-2">
            <div className="flex-1 rounded-md bg-background dark:bg-background/80 border border-violet-200 dark:border-violet-900 p-2.5">
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-0.5">Дебет</div>
              <div className="font-mono text-sm font-semibold text-violet-700 dark:text-violet-300">{block.dt}</div>
            </div>
            <div className="flex items-center text-violet-400">
              <ArrowRight className="w-4 h-4" />
            </div>
            <div className="flex-1 rounded-md bg-background dark:bg-background/80 border border-violet-200 dark:border-violet-900 p-2.5">
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-0.5">Кредит</div>
              <div className="font-mono text-sm font-semibold text-violet-700 dark:text-violet-300">{block.ct}</div>
            </div>
          </div>
          <p className="text-xs text-muted-foreground italic leading-relaxed">{block.comment}</p>
        </div>
      )
    }

    case 'remember':
      return (
        <div className="rounded-lg border-l-4 border-amber-400 bg-amber-50/60 dark:bg-amber-950/20 p-3">
          <div className="flex items-start gap-2">
            <Sparkles className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
            <div>
              <span className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300 block mb-1">
                Запомни жёстко
              </span>
              <p className="text-sm text-amber-900 dark:text-amber-100 leading-relaxed">{block.body}</p>
            </div>
          </div>
        </div>
      )

    case 'table':
      return (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-100 dark:bg-slate-900/60">
                <tr>
                  {block.headers.map((h, i) => (
                    <th key={i} className="text-left font-semibold p-2 border-b border-slate-200 dark:border-slate-800 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, ri) => (
                  <tr key={ri} className="even:bg-slate-50/50 dark:even:bg-slate-900/30">
                    {row.map((cell, ci) => (
                      <td key={ci} className={`p-2 border-b border-slate-100 dark:border-slate-800/60 align-top ${ci === 0 ? 'font-medium' : 'text-muted-foreground'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )

    case 'list':
      return (
        <ul className="space-y-1.5">
          {block.items.map((item, i) => (
            <li key={i} className="text-sm flex items-start gap-2">
              <span className="text-violet-500 mt-0.5 flex-shrink-0">▸</span>
              <span className="leading-relaxed">{item}</span>
            </li>
          ))}
        </ul>
      )

    case 'callout': {
      const toneStyles = {
        info: {
          border: 'border-sky-200 dark:border-sky-900',
          bg: 'bg-sky-50/60 dark:bg-sky-950/20',
          icon: 'Lightbulb',
          iconColor: 'text-sky-600 dark:text-sky-400',
          titleColor: 'text-sky-700 dark:text-sky-300',
          bodyColor: 'text-sky-900/90 dark:text-sky-100/90',
        },
        warn: {
          border: 'border-orange-200 dark:border-orange-900',
          bg: 'bg-orange-50/60 dark:bg-orange-950/20',
          icon: 'AlertTriangle',
          iconColor: 'text-orange-600 dark:text-orange-400',
          titleColor: 'text-orange-700 dark:text-orange-300',
          bodyColor: 'text-orange-900/90 dark:text-orange-100/90',
        },
        success: {
          border: 'border-emerald-200 dark:border-emerald-900',
          bg: 'bg-emerald-50/60 dark:bg-emerald-950/20',
          icon: 'CheckCircle2',
          iconColor: 'text-emerald-600 dark:text-emerald-400',
          titleColor: 'text-emerald-700 dark:text-emerald-300',
          bodyColor: 'text-emerald-900/90 dark:text-emerald-100/90',
        },
      } as const
      const s = toneStyles[block.tone]
      const Icon = block.tone === 'info' ? Lightbulb : block.tone === 'warn' ? AlertTriangle : CheckCircle2
      return (
        <div className={`rounded-lg border ${s.border} ${s.bg} p-3`}>
          <div className="flex items-center gap-1.5 mb-1.5">
            <Icon className={`w-4 h-4 ${s.iconColor}`} />
            <span className={`text-xs font-semibold uppercase tracking-wide ${s.titleColor}`}>{block.title}</span>
          </div>
          <p className={`text-sm ${s.bodyColor} leading-relaxed`}>{block.body}</p>
        </div>
      )
    }

    default:
      return null
  }
}
