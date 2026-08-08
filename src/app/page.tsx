'use client'

import { useState, useEffect, useCallback } from 'react'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { AnkiTrainer } from '@/components/anki-trainer'
import { MnemonicsView } from '@/components/mnemonics-view'
import { AnalysisView } from '@/components/analysis-view'
import { FavoritesView } from '@/components/favorites-view'
import { MistakesView } from '@/components/mistakes-view'
import { TutorialView } from '@/components/tutorial-view'
import { TopicsDiagram } from '@/components/topics-diagram'
import { BigDiagram } from '@/components/big-diagram'
import { SyncView } from '@/components/sync-view'
import { StatsView } from '@/components/stats-view'
import { ExamView } from '@/components/exam-view'
import { WeakSpotsView } from '@/components/weak-spots-view'
import { QuizView } from '@/components/quiz-view'
import { ExpressGuideView } from '@/components/express-guide-view'
import { DetailedGuideView } from '@/components/detailed-guide-view'
import { TopQuestionsView } from '@/components/top-questions-view'
import { AudioCourseView } from '@/components/audio-course-view'
import { GlobalSearch } from '@/components/global-search'
import { ThemeToggle } from '@/components/theme-toggle'
import { KeyboardShortcutsHelp, useKeyboardShortcutsHelp } from '@/components/keyboard-shortcuts-help'
import { OnboardingTour } from '@/components/onboarding-tour'
import { WeeklyDigest } from '@/components/weekly-digest'
import { CommandPalette } from '@/components/command-palette'
import { ALL_TICKETS as TICKETS, SECTIONS } from '@/lib/tickets-data'
import { MNEMONICS } from '@/lib/mnemonics-data'
import { GENERAL_STRATEGY, SECTIONS_ANALYSIS, PURE_MEMORY_TIPS } from '@/lib/analysis-data'
import { shouldAutoStartTour } from '@/lib/onboarding-tour'
import { shouldAutoShowDigest } from '@/lib/weekly-digest'
import {
  Brain,
  Sparkles,
  BookOpen,
  GraduationCap,
  Lightbulb,
  Star,
  AlertCircle,
  Map,
  Cloud,
  Network,
  Headphones,
  BarChart3,
  Trophy,
  Target,
  Timer,
  Search,
  ChevronDown,
  ChevronUp,
  Layers,
  Keyboard,
  Compass,
  Calendar,
  Zap,
  RotateCcw,
  Download,
  Flame,
} from 'lucide-react'

export default function Home() {
  const [tab, setTab] = useState('deep')
  const [searchOpen, setSearchOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [focusTicketId, setFocusTicketId] = useState<string | null>(null)
  const [sectionsExpanded, setSectionsExpanded] = useState(false)
  const [tourOpen, setTourOpen] = useState(false)
  const [digestOpen, setDigestOpen] = useState(false)
  const [tutorialFocus, setTutorialFocus] = useState<{ section: number; topic: number } | null>(null)
  const shortcuts = useKeyboardShortcutsHelp()
  const totalAnalysisBlocks =
    GENERAL_STRATEGY.length + SECTIONS_ANALYSIS.reduce((acc, s) => acc + s.blocks.length, 0)

  // Простой обработчик сброса прогресса: подтверждение + очистка localStorage.
  const handleResetProgress = useCallback(() => {
    if (!confirm('Сбросить весь прогресс? Это удалит все карточки, XP, серию, избранное и ошибки. Действие необратимо!')) return
    if (!confirm('Точно? Все достижения и статистика будут потеряны.')) return
    try {
      const keysToKeep = new Set(['1c-pro-tour-completed-v1', '1c-pro-tour-skipped-v1'])
      const toRemove: string[] = []
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)
        if (k && k.startsWith('1c-pro-') && !keysToKeep.has(k)) toRemove.push(k)
      }
      toRemove.forEach((k) => localStorage.removeItem(k))
      window.location.reload()
    } catch (e) {
      console.error('Reset failed', e)
    }
  }, [])

  // Обработчик экспорта CSV из палитры команд.
  const handlePaletteExportCsv = useCallback(() => {
    // Перейти на вкладку статистики и триггерить экспорт.
    setTab('stats')
    setTimeout(() => {
      const btn = document.querySelector('[title="Экспортировать прогресс в CSV"]') as HTMLButtonElement | null
      btn?.click()
    }, 300)
  }, [])

  // Авто-старт onboarding-тура для новых пользователей (1 раз, после 1.5s задержки).
  useEffect(() => {
    if (!shouldAutoStartTour()) return
    const t = setTimeout(() => setTourOpen(true), 1500)
    return () => clearTimeout(t)
  }, [])

  // Авто-показ Weekly Digest в начале новой недели (если есть активность).
  useEffect(() => {
    if (!shouldAutoShowDigest()) return
    const t = setTimeout(() => setDigestOpen(true), 2500)
    return () => clearTimeout(t)
  }, [])

  // Cmd+K / Ctrl+K to open global search
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  // Cmd+P / Ctrl+P to open command palette
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault()
        setPaletteOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  // Alt+1..9, Alt+0 (10th), Alt+Q/W/E/R (11-14) — переключение вкладок.
  // Игнорируем, если фокус в поле ввода / textarea / contenteditable,
  // или если открыта любая модалка (dialog, command palette).
  useEffect(() => {
    const TAB_IDS = [
      'deep', 'guide', 'top', 'anki', 'quiz', 'weak', 'exam', 'stats',
      'mistakes', 'favorites', 'mnemonics', 'logic', 'tutorial',
      'diagram', 'bigdiagram', 'sync',
    ]
    const KEY_MAP: Record<string, number> = {
      '1': 0, '2': 1, '3': 2, '4': 3, '5': 4,
      '6': 5, '7': 6, '8': 7, '9': 8, '0': 9,
      'q': 10, 'w': 11, 'e': 12, 'r': 13,
      't': 14,
    }
    const handler = (e: KeyboardEvent) => {
      if (!e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
      const target = e.target as HTMLElement | null
      if (target) {
        const tag = target.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
          return
        }
      }
      // Если открыта модалка — не переключаем вкладки
      if (document.querySelector('[role="dialog"][data-state="open"], [cmdk-root]')) return
      const key = e.key.toLowerCase()
      if (!(key in KEY_MAP)) return
      const idx = KEY_MAP[key]
      if (idx >= TAB_IDS.length) return
      e.preventDefault()
      setTab(TAB_IDS[idx])
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const handleSelectTicket = useCallback((ticketId: string) => {
    setFocusTicketId(ticketId)
    // Clear focus after a tick so the same ticket can be re-selected later
    setTab('anki')
    setTimeout(() => setFocusTicketId(null), 100)
  }, [])

  // Переход из «Топ-30» в «Учебник»: открыть раздел и прокрутить к теме.
  const handleOpenTutorial = useCallback((sectionId: number, topicIdx: number) => {
    setTutorialFocus({ section: sectionId, topic: topicIdx })
    setTab('tutorial')
    // Сбрасываем, чтобы повторный клик по той же теме снова сработал.
    setTimeout(() => setTutorialFocus(null), 500)
  }, [])

  // Compute section stats for the collapsed badge
  const totalCompleted = SECTIONS.reduce((acc, s) => {
    const count = TICKETS.filter((t) => t.section === s.id).length
    return acc + Math.min(count, s.total)
  }, 0)
  const totalAvailable = SECTIONS.reduce((acc, s) => acc + s.total, 0)

  return (
    <div className="min-h-screen flex flex-col bg-background mesh-bg">
      <header className="border-b bg-gradient-to-br from-violet-700 via-purple-700 to-fuchsia-700 text-white relative overflow-hidden shadow-lg shadow-violet-900/10">
        {/* Декоративный фоновый узор — двойной слой радиальных градиентов */}
        <div
          className="absolute inset-0 opacity-[0.12] pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 15% 50%, rgba(255,255,255,0.5) 0%, transparent 45%), radial-gradient(circle at 85% 20%, rgba(255,255,255,0.35) 0%, transparent 40%), radial-gradient(circle at 60% 85%, rgba(255,255,255,0.3) 0%, transparent 45%)',
          }}
        />
        {/* Тонкая сетка для текстуры */}
        <div
          className="absolute inset-0 opacity-[0.04] pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
          }}
        />
        <div className="max-w-6xl mx-auto px-4 py-5 md:py-6 relative">
          <div className="flex items-start justify-between gap-3 mb-1">
            <div className="flex items-center gap-3 min-w-0">
              <div className="bg-white/15 backdrop-blur-md text-white rounded-2xl p-2.5 shadow-lg ring-1 ring-white/25 flex-shrink-0 brand-glow">
                <GraduationCap className="w-7 h-7" />
              </div>
              <div className="min-w-0">
                <h1 className="text-xl md:text-3xl font-bold tracking-tight leading-tight">
                  <span className="bg-gradient-to-r from-white via-white to-violet-100 bg-clip-text text-transparent">
                    1С:Профессионал
                  </span>{' '}
                  <span className="text-white/70 font-light">—</span>{' '}
                  <span className="bg-gradient-to-r from-violet-100 to-white bg-clip-text text-transparent">
                    Бухгалтерия
                  </span>
                </h1>
                <p className="text-xs md:text-sm text-white/80 leading-snug mt-0.5">
                  Тренажёр · Тест · Квиз · Экзамен · Статистика · Мнемотехники · Учебник
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSearchOpen(true)}
                className="text-white/90 hover:text-white hover:bg-white/15 gap-2 h-9 px-3"
                aria-label="Поиск (Cmd+K)"
              >
                <Search className="w-4 h-4" />
                <span className="hidden sm:inline text-xs">Поиск</span>
                <kbd className="hidden md:inline-flex h-5 select-none items-center gap-0.5 rounded border border-white/30 bg-white/10 px-1.5 font-mono text-[10px] text-white/80">
                  ⌘K
                </kbd>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPaletteOpen(true)}
                className="text-white/90 hover:text-white hover:bg-white/15 gap-2 h-9 px-3"
                aria-label="Палитра команд (Cmd+P)"
                title="Палитра команд (Cmd+P)"
              >
                <Zap className="w-4 h-4" />
                <span className="hidden lg:inline text-xs">Команды</span>
                <kbd className="hidden md:inline-flex h-5 select-none items-center gap-0.5 rounded border border-white/30 bg-white/10 px-1.5 font-mono text-[10px] text-white/80">
                  ⌘P
                </kbd>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setDigestOpen(true)}
                className="text-white/90 hover:text-white hover:bg-white/15 h-9 w-9 p-0"
                aria-label="Итоги недели"
                title="Итоги недели"
              >
                <Calendar className="w-4 h-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => shortcuts.setOpen(true)}
                className="text-white/90 hover:text-white hover:bg-white/15 h-9 w-9 p-0"
                aria-label="Горячие клавиши (?)"
                title="Горячие клавиши (?)"
              >
                <Keyboard className="w-4 h-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setTourOpen(true)}
                className="text-white/90 hover:text-white hover:bg-white/15 h-9 w-9 p-0"
                aria-label="Тур по интерфейсу"
                title="Тур по интерфейсу"
              >
                <Compass className="w-4 h-4" />
              </Button>
              <ThemeToggle />
            </div>
          </div>

          {/* Бейджи разделов — сворачиваемые для уменьшения визуального шума */}
          <div className="mt-3 md:mt-4">
            <button
              onClick={() => setSectionsExpanded((v) => !v)}
              className="flex items-center gap-2 text-xs text-white/80 hover:text-white transition-colors mb-2 group"
              aria-expanded={sectionsExpanded}
            >
              <Layers className="w-3.5 h-3.5" />
              <span className="font-medium">
                Разделы: {totalCompleted} / {totalAvailable} вопросов
              </span>
              <span className="opacity-60">·</span>
              <span className="text-white/60">
                {SECTIONS.filter((s) => {
                  const c = TICKETS.filter((t) => t.section === s.id).length
                  return c >= s.total
                }).length}
                /{SECTIONS.length} готово
              </span>
              {sectionsExpanded ? (
                <ChevronUp className="w-3.5 h-3.5 ml-1 group-hover:translate-y-[-1px] transition-transform" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 ml-1 group-hover:translate-y-[1px] transition-transform" />
              )}
            </button>
            <div
              className={`flex flex-wrap gap-1.5 md:gap-2 transition-all duration-300 overflow-hidden ${
                sectionsExpanded ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'
              }`}
            >
              {SECTIONS.map((s) => {
                const count = TICKETS.filter((t) => t.section === s.id).length
                const isComplete = count >= s.total
                return (
                  <span
                    key={s.id}
                    className={`text-[11px] md:text-xs px-2.5 md:px-3 py-0.5 md:py-1 rounded-full backdrop-blur-sm border transition-all hover:scale-105 hover:bg-white/25 cursor-default ${
                      isComplete
                        ? 'bg-emerald-400/20 border-emerald-300/30 hover:bg-emerald-400/30'
                        : 'bg-white/10 border-white/15 hover:bg-white/20'
                    }`}
                    title={`${s.title}: ${count} из ${s.total} билетов`}
                  >
                    <span className="font-mono font-semibold opacity-80">{s.id}</span>
                    <span className="mx-1 opacity-50">·</span>
                    <span>{s.short}</span>
                    <span className="ml-1.5 opacity-70 tabular-nums">
                      {count}/{s.total}
                    </span>
                  </span>
                )
              })}
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full px-4 py-6">
        <Tabs value={tab} onValueChange={setTab} className="w-full">
          <TabsList className="grid grid-cols-4 sm:grid-cols-8 lg:grid-cols-[repeat(16,minmax(0,1fr))] mb-6 h-auto gap-1 p-1.5 bg-muted/60 backdrop-blur-sm">
            <TabsTrigger value="deep" className="flex flex-col gap-1 py-3 data-[state=active]:bg-gradient-to-b data-[state=active]:from-emerald-50 data-[state=active]:to-teal-50 data-[state=active]:dark:from-emerald-950/40 data-[state=active]:dark:to-teal-950/40 data-[state=active]:shadow-sm data-[state=active]:text-emerald-700 dark:data-[state=active]:text-emerald-300 ring-2 ring-emerald-400/50">
              <div className="flex items-center gap-1.5">
                <GraduationCap className="w-4 h-4" />
                <span className="font-medium text-xs">Подробная</span>
              </div>
              <span className="text-[10px] text-muted-foreground">12 ч</span>
            </TabsTrigger>
            <TabsTrigger value="guide" className="flex flex-col gap-1 py-3 data-[state=active]:bg-gradient-to-b data-[state=active]:from-amber-50 data-[state=active]:to-orange-50 data-[state=active]:dark:from-amber-950/40 data-[state=active]:dark:to-orange-950/40 data-[state=active]:shadow-sm data-[state=active]:text-amber-700 dark:data-[state=active]:text-amber-300 ring-2 ring-amber-300/40">
              <div className="flex items-center gap-1.5">
                <Zap className="w-4 h-4" />
                <span className="font-medium text-xs">Экспресс</span>
              </div>
              <span className="text-[10px] text-muted-foreground">60 мин</span>
            </TabsTrigger>
            <TabsTrigger value="top" className="flex flex-col gap-1 py-3 data-[state=active]:bg-gradient-to-b data-[state=active]:from-orange-50 data-[state=active]:to-red-50 data-[state=active]:dark:from-orange-950/40 data-[state=active]:dark:to-red-950/40 data-[state=active]:shadow-sm data-[state=active]:text-orange-700 dark:data-[state=active]:text-orange-300 ring-2 ring-orange-400/50">
              <div className="flex items-center gap-1.5">
                <Flame className="w-4 h-4" />
                <span className="font-medium text-xs">Топ-30</span>
              </div>
              <span className="text-[10px] text-muted-foreground">30 мин</span>
            </TabsTrigger>
            <TabsTrigger value="anki" className="flex flex-col gap-1 py-3 data-[state=active]:bg-gradient-to-b data-[state=active]:from-violet-50 data-[state=active]:to-fuchsia-50 data-[state=active]:dark:from-violet-950/40 data-[state=active]:dark:to-fuchsia-950/40 data-[state=active]:shadow-sm data-[state=active]:text-violet-700 dark:data-[state=active]:text-violet-300">
              <div className="flex items-center gap-1.5">
                <Brain className="w-4 h-4" />
                <span className="font-medium text-xs">Тест</span>
              </div>
              <span className="text-[10px] text-muted-foreground">{TICKETS.length}</span>
            </TabsTrigger>
            <TabsTrigger value="quiz" className="flex flex-col gap-1 py-3 data-[state=active]:bg-gradient-to-b data-[state=active]:from-violet-50 data-[state=active]:to-fuchsia-50 data-[state=active]:dark:from-violet-950/40 data-[state=active]:dark:to-fuchsia-950/40 data-[state=active]:shadow-sm data-[state=active]:text-violet-700 dark:data-[state=active]:text-violet-300">
              <div className="flex items-center gap-1.5">
                <Timer className="w-4 h-4" />
                <span className="font-medium text-xs">Квиз</span>
              </div>
              <span className="text-[10px] text-muted-foreground">Таймер</span>
            </TabsTrigger>
            <TabsTrigger value="weak" className="flex flex-col gap-1 py-3 data-[state=active]:bg-gradient-to-b data-[state=active]:from-violet-50 data-[state=active]:to-fuchsia-50 data-[state=active]:dark:from-violet-950/40 data-[state=active]:dark:to-fuchsia-950/40 data-[state=active]:shadow-sm data-[state=active]:text-violet-700 dark:data-[state=active]:text-violet-300">
              <div className="flex items-center gap-1.5">
                <Target className="w-4 h-4" />
                <span className="font-medium text-xs">Слабые</span>
              </div>
              <span className="text-[10px] text-muted-foreground">Отработка</span>
            </TabsTrigger>
            <TabsTrigger value="exam" className="flex flex-col gap-1 py-3 data-[state=active]:bg-gradient-to-b data-[state=active]:from-violet-50 data-[state=active]:to-fuchsia-50 data-[state=active]:dark:from-violet-950/40 data-[state=active]:dark:to-fuchsia-950/40 data-[state=active]:shadow-sm data-[state=active]:text-violet-700 dark:data-[state=active]:text-violet-300">
              <div className="flex items-center gap-1.5">
                <Trophy className="w-4 h-4" />
                <span className="font-medium text-xs">Экзамен</span>
              </div>
              <span className="text-[10px] text-muted-foreground">14 вопр.</span>
            </TabsTrigger>
            <TabsTrigger value="stats" className="flex flex-col gap-1 py-3 data-[state=active]:bg-gradient-to-b data-[state=active]:from-violet-50 data-[state=active]:to-fuchsia-50 data-[state=active]:dark:from-violet-950/40 data-[state=active]:dark:to-fuchsia-950/40 data-[state=active]:shadow-sm data-[state=active]:text-violet-700 dark:data-[state=active]:text-violet-300">
              <div className="flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4" />
                <span className="font-medium text-xs">Статистика</span>
              </div>
              <span className="text-[10px] text-muted-foreground">Прогресс</span>
            </TabsTrigger>
            <TabsTrigger value="mistakes" className="flex flex-col gap-1 py-3 data-[state=active]:bg-gradient-to-b data-[state=active]:from-violet-50 data-[state=active]:to-fuchsia-50 data-[state=active]:dark:from-violet-950/40 data-[state=active]:dark:to-fuchsia-950/40 data-[state=active]:shadow-sm data-[state=active]:text-violet-700 dark:data-[state=active]:text-violet-300">
              <div className="flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4" />
                <span className="font-medium text-xs">Ошибки</span>
              </div>
              <span className="text-[10px] text-muted-foreground">Отработка</span>
            </TabsTrigger>
            <TabsTrigger value="favorites" className="flex flex-col gap-1 py-3 data-[state=active]:bg-gradient-to-b data-[state=active]:from-violet-50 data-[state=active]:to-fuchsia-50 data-[state=active]:dark:from-violet-950/40 data-[state=active]:dark:to-fuchsia-950/40 data-[state=active]:shadow-sm data-[state=active]:text-violet-700 dark:data-[state=active]:text-violet-300">
              <div className="flex items-center gap-1.5">
                <Star className="w-4 h-4" />
                <span className="font-medium text-xs">Избранное</span>
              </div>
              <span className="text-[10px] text-muted-foreground">Закладки</span>
            </TabsTrigger>
            <TabsTrigger value="mnemonics" className="flex flex-col gap-1 py-3 data-[state=active]:bg-gradient-to-b data-[state=active]:from-violet-50 data-[state=active]:to-fuchsia-50 data-[state=active]:dark:from-violet-950/40 data-[state=active]:dark:to-fuchsia-950/40 data-[state=active]:shadow-sm data-[state=active]:text-violet-700 dark:data-[state=active]:text-violet-300">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                <span className="font-medium text-xs">Мнемо</span>
              </div>
              <span className="text-[10px] text-muted-foreground">{MNEMONICS.length}</span>
            </TabsTrigger>
            <TabsTrigger value="logic" className="flex flex-col gap-1 py-3 data-[state=active]:bg-gradient-to-b data-[state=active]:from-violet-50 data-[state=active]:to-fuchsia-50 data-[state=active]:dark:from-violet-950/40 data-[state=active]:dark:to-fuchsia-950/40 data-[state=active]:shadow-sm data-[state=active]:text-violet-700 dark:data-[state=active]:text-violet-300">
              <div className="flex items-center gap-1.5">
                <BookOpen className="w-4 h-4" />
                <span className="font-medium text-xs">Логика</span>
              </div>
              <span className="text-[10px] text-muted-foreground">{totalAnalysisBlocks}</span>
            </TabsTrigger>
            <TabsTrigger value="tutorial" className="flex flex-col gap-1 py-3 data-[state=active]:bg-gradient-to-b data-[state=active]:from-violet-50 data-[state=active]:to-fuchsia-50 data-[state=active]:dark:from-violet-950/40 data-[state=active]:dark:to-fuchsia-950/40 data-[state=active]:shadow-sm data-[state=active]:text-violet-700 dark:data-[state=active]:text-violet-300">
              <div className="flex items-center gap-1.5">
                <GraduationCap className="w-4 h-4" />
                <span className="font-medium text-xs">Учебник</span>
              </div>
              <span className="text-[10px] text-muted-foreground">14 разд.</span>
            </TabsTrigger>
            <TabsTrigger value="diagram" className="flex flex-col gap-1 py-3 data-[state=active]:bg-gradient-to-b data-[state=active]:from-violet-50 data-[state=active]:to-fuchsia-50 data-[state=active]:dark:from-violet-950/40 data-[state=active]:dark:to-fuchsia-950/40 data-[state=active]:shadow-sm data-[state=active]:text-violet-700 dark:data-[state=active]:text-violet-300">
              <div className="flex items-center gap-1.5">
                <Map className="w-4 h-4" />
                <span className="font-medium text-xs">Карта</span>
              </div>
              <span className="text-[10px] text-muted-foreground">Темы</span>
            </TabsTrigger>
            <TabsTrigger value="bigdiagram" className="flex flex-col gap-1 py-3 data-[state=active]:bg-gradient-to-b data-[state=active]:from-violet-50 data-[state=active]:to-fuchsia-50 data-[state=active]:dark:from-violet-950/40 data-[state=active]:dark:to-fuchsia-950/40 data-[state=active]:shadow-sm data-[state=active]:text-violet-700 dark:data-[state=active]:text-violet-300">
              <div className="flex items-center gap-1.5">
                <Network className="w-4 h-4" />
                <span className="font-medium text-xs">Дерево</span>
              </div>
              <span className="text-[10px] text-muted-foreground">Все темы</span>
            </TabsTrigger>
            <TabsTrigger value="sync" className="flex flex-col gap-1 py-3 data-[state=active]:bg-gradient-to-b data-[state=active]:from-violet-50 data-[state=active]:to-fuchsia-50 data-[state=active]:dark:from-violet-950/40 data-[state=active]:dark:to-fuchsia-950/40 data-[state=active]:shadow-sm data-[state=active]:text-violet-700 dark:data-[state=active]:text-violet-300">
              <div className="flex items-center gap-1.5">
                <Cloud className="w-4 h-4" />
                <span className="font-medium text-xs">Синхр.</span>
              </div>
              <span className="text-[10px] text-muted-foreground">Токен</span>
            </TabsTrigger>
            <TabsTrigger value="audio" className="flex flex-col gap-1 py-3 data-[state=active]:bg-gradient-to-b data-[state=active]:from-emerald-50 data-[state=active]:to-teal-50 data-[state=active]:dark:from-emerald-950/40 data-[state=active]:dark:to-teal-950/40 data-[state=active]:shadow-sm data-[state=active]:text-emerald-700 dark:data-[state=active]:text-emerald-300 ring-2 ring-emerald-400/50">
              <div className="flex items-center gap-1.5">
                <Headphones className="w-4 h-4" />
                <span className="font-medium text-xs">Аудио</span>
              </div>
              <span className="text-[10px] text-muted-foreground">6× курс</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="deep" className="mt-0">
            <DetailedGuideView />
          </TabsContent>
          <TabsContent value="guide" className="mt-0">
            <ExpressGuideView />
          </TabsContent>
          <TabsContent value="top" className="mt-0">
            <TopQuestionsView onOpenTutorial={handleOpenTutorial} />
          </TabsContent>
          <TabsContent value="anki" className="mt-0">
            <AnkiTrainer focusTicketId={focusTicketId} />
          </TabsContent>
          <TabsContent value="quiz" className="mt-0">
            <QuizView />
          </TabsContent>
          <TabsContent value="weak" className="mt-0">
            <WeakSpotsView />
          </TabsContent>
          <TabsContent value="exam" className="mt-0">
            <ExamView />
          </TabsContent>
          <TabsContent value="stats" className="mt-0">
            <StatsView onOpenDigest={() => setDigestOpen(true)} onStartTicket={handleSelectTicket} />
          </TabsContent>
          <TabsContent value="mistakes" className="mt-0">
            <MistakesView />
          </TabsContent>
          <TabsContent value="favorites" className="mt-0">
            <FavoritesView />
          </TabsContent>
          <TabsContent value="mnemonics" className="mt-0">
            <MnemonicsView />
          </TabsContent>
          <TabsContent value="logic" className="mt-0">
            <AnalysisView />
          </TabsContent>
          <TabsContent value="tutorial" className="mt-0">
            <TutorialView focusSection={tutorialFocus?.section} focusTopic={tutorialFocus?.topic} />
          </TabsContent>
          <TabsContent value="diagram" className="mt-0">
            <TopicsDiagram />
          </TabsContent>
          <TabsContent value="bigdiagram" className="mt-0">
            <BigDiagram />
          </TabsContent>
          <TabsContent value="sync" className="mt-0">
            <SyncView />
          </TabsContent>
          <TabsContent value="audio" className="mt-0">
            <AudioCourseView />
          </TabsContent>
        </Tabs>
      </main>

      <footer className="border-t bg-gradient-to-b from-background to-violet-50/40 dark:from-background dark:to-violet-950/15 mt-auto">
        <div className="max-w-6xl mx-auto px-4 py-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
            <div className="space-y-2">
              <div className="font-semibold flex items-center gap-2 text-foreground">
                <span className="bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 rounded-lg p-1.5">
                  <Zap className="w-4 h-4" />
                </span>
                Методичка за 60 минут
              </div>
              <p className="text-muted-foreground text-xs leading-relaxed pl-1">
                <strong>Стартовая вкладка</strong> для 1С-разработчика: 8 глав, таймер чтения,
                «ты уже знаешь» vs «ловушки программиста», проводки и финальный чек-лист из 20 пунктов.
                Читайте перед экзаменом — проходной 12 из 14.
              </p>
            </div>
            <div className="space-y-2">
              <div className="font-semibold flex items-center gap-2 text-foreground">
                <span className="bg-violet-100 dark:bg-violet-950/50 text-violet-600 dark:text-violet-400 rounded-lg p-1.5">
                  <Brain className="w-4 h-4" />
                </span>
                Тест + Квиз + Ошибки
              </div>
              <p className="text-muted-foreground text-xs leading-relaxed pl-1">
                {TICKETS.length} вопросов с вариантами ответов. SM-2 алгоритм интервального повторения.
                Квиз-режим с таймером для разогрева перед экзаменом. Неправильные ответы попадают в
                «Ошибки» для отработки.
              </p>
            </div>
            <div className="space-y-2">
              <div className="font-semibold flex items-center gap-2 text-foreground">
                <span className="bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 rounded-lg p-1.5">
                  <Lightbulb className="w-4 h-4" />
                </span>
                Мнемотехники + Логика
              </div>
              <p className="text-muted-foreground text-xs leading-relaxed pl-1">
                {MNEMONICS.length} мнемоник + {totalAnalysisBlocks} блоков анализа.{' '}
                {PURE_MEMORY_TIPS.length} билетов только для запоминания.
              </p>
            </div>
            <div className="space-y-2">
              <div className="font-semibold flex items-center gap-2 text-foreground">
                <span className="bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 rounded-lg p-1.5">
                  <Star className="w-4 h-4" />
                </span>
                Поиск + Избранное + Экзамен
              </div>
              <p className="text-muted-foreground text-xs leading-relaxed pl-1">
                Нажмите <kbd className="px-1 py-0.5 rounded border bg-muted font-mono text-[10px]">⌘K</kbd>{' '}
                для мгновенного поиска по всем {TICKETS.length} билетам,{' '}
                <kbd className="px-1 py-0.5 rounded border bg-muted font-mono text-[10px]">⌘P</kbd>{' '}
                для палитры команд,{' '}
                <kbd className="px-1 py-0.5 rounded border bg-muted font-mono text-[10px]">?</kbd>{' '}
                для списка горячих клавиш или{' '}
                <kbd className="px-1 py-0.5 rounded border bg-muted font-mono text-[10px]">Compass</kbd>{' '}
                для тура по интерфейсу.
              </p>
            </div>
          </div>
          <div className="mt-6 pt-4 border-t text-xs text-muted-foreground text-center flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
            <span className="font-medium">1С:Профессионал по Бухгалтерии 8</span>
            <span className="opacity-40">·</span>
            <span>
              <strong className="text-foreground tabular-nums">{TICKETS.length}</strong> вопросов в базе
            </span>
            <span className="opacity-40">·</span>
            <span className="text-violet-600 dark:text-violet-400">
              <Lightbulb className="w-3 h-3 inline mr-1" />
              Совет: сохраняйте прогресс через вкладку «Синхр.» перед закрытием браузера
            </span>
          </div>
        </div>
      </footer>

      <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} onSelectTicket={handleSelectTicket} />
      <KeyboardShortcutsHelp open={shortcuts.open} onOpenChange={shortcuts.setOpen} />
      <OnboardingTour open={tourOpen} onClose={() => setTourOpen(false)} />
      <WeeklyDigest open={digestOpen} onOpenChange={setDigestOpen} />
      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        onNavigate={setTab}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenTour={() => setTourOpen(true)}
        onOpenDigest={() => setDigestOpen(true)}
        onOpenAchievements={() => {
          setTab('stats')
          setTimeout(() => {
            const btn = document.querySelector('[title="Открыть галерею достижений"]') as HTMLButtonElement | null
            btn?.click()
          }, 300)
        }}
        onOpenShortcuts={() => shortcuts.setOpen(true)}
        onExportCsv={handlePaletteExportCsv}
        onResetProgress={handleResetProgress}
      />
    </div>
  )
}
