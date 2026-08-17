'use client'
import { useState, useMemo, useEffect, useRef } from 'react'
import { Card, CardContent, CardHeader, CardFooter } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { Input } from '@/components/ui/input'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { Brain, Zap, Flame, RotateCcw, ChevronRight, Search, Filter, CheckCircle2, XCircle, Clock, Sparkles, Star, AlertCircle, Keyboard, Snowflake, Highlighter, Info, ArrowLeft, ArrowRight, Settings } from 'lucide-react'
import { ALL_TICKETS as TICKETS, SECTIONS } from '@/lib/tickets-data'
import { getShuffledOptions, type QuestionOption } from '@/lib/distractors'
import { createCard, scheduleCard, isDue, xpForRating, levelFromXp, loadProgress, saveProgress, updateStreak, recordStudySession, awardStreakFreezeIfNeeded, type Rating, type Progress } from '@/lib/anki-sm2'
import { loadFavorites, toggleFavorite, type FavoritesData } from '@/lib/favorites'
import { addMistake, removeMistake, loadMistakes } from '@/lib/mistakes'
import { loadSettings, saveSettings } from '@/lib/sync-data'
import { useConfirm } from '@/components/confirm-dialog'
import { toast } from 'sonner'
import { getStreakFreezeSummary } from '@/lib/streak-freeze'
import { TicketImage } from '@/components/ticket-image'
import { Highlight, HighlightLegend } from '@/lib/highlight'

export function AnkiTrainer({ focusTicketId }: { focusTicketId?: string | null }) {
  const initialSettings = typeof window === 'undefined' ? { autoNext: true, onlyDue: false, highlightKeywords: true } : loadSettings()
  const [progress, setProgress] = useState<Progress | null>(() => { if (typeof window === 'undefined') return null; return loadProgress() })
  const [selectedSections, setSelectedSections] = useState<Set<number>>(new Set())
  const [showSectionPanel, setShowSectionPanel] = useState(false)
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [search, setSearch] = useState('')
  const [onlyDue, setOnlyDue] = useState(initialSettings.onlyDue)
  const [autoNext, setAutoNext] = useState(initialSettings.autoNext)
  const [highlightKeywords, setHighlightKeywords] = useState(initialSettings.highlightKeywords ?? true)
  const [showLegend, setShowLegend] = useState(false)

  // When focusTicketId changes (from GlobalSearch), filter to that ticket
  useEffect(() => {
    if (focusTicketId) {
      setSearch(focusTicketId)
      setSelectedSections(new Set())
      setTypeFilter('all')
      setOnlyDue(false)
    }
  }, [focusTicketId])

  // Сохраняем настройки в localStorage при изменении
  useMemo(() => {
    if (typeof window !== 'undefined') saveSettings({ autoNext, onlyDue, highlightKeywords })
  }, [autoNext, onlyDue, highlightKeywords])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [sessionStats, setSessionStats] = useState({ studied: 0, correct: 0, wrong: 0 })
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null)
  const [showResult, setShowResult] = useState(false)
  const [currentOptions, setCurrentOptions] = useState<QuestionOption[]>([])
  const [lastWasCorrect, setLastWasCorrect] = useState<boolean | null>(null)
  const [favorites, setFavorites] = useState<FavoritesData>(() => { if (typeof window === 'undefined') return { ticketIds: [], notes: {} }; return loadFavorites() })
  const [freezeCount, setFreezeCount] = useState(() => getStreakFreezeSummary())
  const [mistakesCount, setMistakesCount] = useState(() => { if (typeof window === 'undefined') return 0; return loadMistakes().length })
  const { confirm, dialogElement } = useConfirm()

  const filteredTickets = useMemo(() => TICKETS.filter(t => {
    if (selectedSections.size > 0 && !selectedSections.has(t.section)) return false
    if (typeFilter !== 'all' && t.answerType !== typeFilter) return false
    if (search.trim()) { const q = search.toLowerCase(); if (!t.question.toLowerCase().includes(q) && !t.answer.toLowerCase().includes(q) && !t.id.toLowerCase().includes(q)) return false }
    if (onlyDue && progress) { const card = progress.cards[t.id]; if (card && !isDue(card)) return false }
    return true
  }), [selectedSections, typeFilter, search, onlyDue])

  const currentTicket = filteredTickets[currentIndex]

  // Загружаем варианты ТОЛЬКО при смене индекса — через функцию, не через useMemo
  const loadOptions = (ticket: typeof currentTicket) => {
    if (!ticket) return
    setCurrentOptions(getShuffledOptions(ticket))
    setSelectedAnswer(null)
    setShowResult(false)
    setLastWasCorrect(null)
  }

  // Загружаем при первом рендере или смене фильтров
  useMemo(() => {
    loadOptions(filteredTickets[0])
    setCurrentIndex(0)
  }, [selectedSections, typeFilter, search, onlyDue])

  // Тоггл раздела в множественном выборе.
  // Семантика:
  //   - пустое множество (size===0) = выбраны ВСЕ разделы (по умолчанию).
  //   - множество с сенсором NONE_SENTINEL (0) = НЕ выбран НИ ОДИН раздел.
  //   - иначе = выбраны конкретные разделы из множества.
  // Если все выбраны (size===0) и кликают по разделу → исключить ТОЛЬКО его
  //   (в set добавляются все остальные, кроме кликнутого).
  // Если выбраны некоторые → обычный toggle add/delete.
  // Если при delete множество стало пустым → возвращаемся к "все выбраны".
  const NONE_SENTINEL = 0 // 0 не является валидным id раздела (разделы 1-14)
  const toggleSection = (sectionId: number) => {
    setSelectedSections(prev => {
      // Режим "ничего не выбрано" (сенсор) → выбираем этот раздел
      if (prev.size === 1 && prev.has(NONE_SENTINEL)) {
        return new Set([sectionId])
      }
      if (prev.size === 0) {
        // Все выбраны → исключить только sectionId
        return new Set(SECTIONS.map(s => s.id).filter(id => id !== sectionId))
      }
      const next = new Set(prev)
      if (next.has(sectionId)) {
        next.delete(sectionId)
        if (next.size === 0) return new Set() // снова "все"
      } else {
        next.add(sectionId)
        if (next.size === SECTIONS.length) return new Set() // схлопываем
      }
      return next
    })
    setCurrentIndex(0)
  }
  const selectAllSections = () => {
    setSelectedSections(new Set())
    setCurrentIndex(0)
  }
  const clearAllSections = () => {
    setSelectedSections(new Set([NONE_SENTINEL]))
    setCurrentIndex(0)
  }
  const isNoneMode = selectedSections.size === 1 && selectedSections.has(0)

  const stats = useMemo(() => {
    if (!progress) return null
    let dueCount = 0, learnedCount = 0
    for (const id of Object.keys(progress.cards)) { const c = progress.cards[id]; if (isDue(c)) dueCount++; if (c.repetitions >= 2) learnedCount++ }
    const level = levelFromXp(progress.xp)
    return { dueCount, learnedCount, xp: progress.xp, level: level.level, streak: progress.streak, levelPercent: level.percent, levelCurrent: level.current, levelNeeded: level.needed }
  }, [progress])

  const handleAnswer = (optionIndex: number) => {
    if (showResult || !currentOptions[optionIndex] || !currentTicket) return
    setSelectedAnswer(optionIndex); setShowResult(true)
    const isCorrect = currentOptions[optionIndex].isCorrect
    setLastWasCorrect(isCorrect)
    if (!progress) return
    const rating: Rating = isCorrect ? 4 : 0
    const existingCard = progress.cards[currentTicket.id] || createCard(currentTicket.id)
    const updatedCard = scheduleCard(existingCard, rating)
    const xp = xpForRating(rating)
    const newProgress: Progress = { ...progress, cards: { ...progress.cards, [currentTicket.id]: updatedCard }, xp: progress.xp + xp }
    // Сохраняем прогресс в localStorage (иначе он теряется при reload)
    const streakProgress = updateStreak(newProgress)
    setProgress(streakProgress)
    saveProgress(streakProgress)
    // Записываем факт изучения для heatmap-статистики
    recordStudySession(1)
    // Проверяем, не заработал ли пользователь заморозку серии
    const freeze = awardStreakFreezeIfNeeded()
    if (freeze.earned) {
      setFreezeCount(getStreakFreezeSummary())
      toast.success('🛡️ Заморозка серии получена!', {
        description: 'Теперь вы можете пропустить 1 день без потери серии. Заморозки сохраняются до 2 штук.',
        duration: 5000,
      })
    }
    setSessionStats({ studied: sessionStats.studied + 1, correct: sessionStats.correct + (isCorrect ? 1 : 0), wrong: sessionStats.wrong + (isCorrect ? 0 : 1) })
    if (isCorrect) { const u = removeMistake(currentTicket.id); setMistakesCount(u.length) } else { const u = addMistake(currentTicket.id); setMistakesCount(u.length) }
    if (isCorrect && autoNext) setTimeout(() => goToNext(), 1200)
  }

  const goToNext = () => {
    const nextIndex = currentIndex < filteredTickets.length - 1 ? currentIndex + 1 : 0
    const t = filteredTickets[nextIndex]
    if (t) { loadOptions(t); setCurrentIndex(nextIndex) }
  }
  const goToPrev = () => {
    if (currentIndex === 0) return
    const t = filteredTickets[currentIndex - 1]
    if (t) { loadOptions(t); setCurrentIndex(currentIndex - 1) }
  }
  const handleReset = () => {
    confirm({
      title: 'Сбросить прогресс?',
      description: 'Все ваши XP, уровень, серия дней и история изучения будут удалены без возможности восстановления. Действие необратимо.',
      confirmText: 'Сбросить',
      variant: 'destructive',
      onConfirm: () => {
        const f: Progress = { cards: {}, xp: 0, streak: 0, lastStudyDate: null }
        setProgress(f); saveProgress(f); setSessionStats({ studied: 0, correct: 0, wrong: 0 }); setCurrentIndex(0)
      },
    })
  }
  const handleToggleFavorite = () => { if (!currentTicket) return; setFavorites({ ...toggleFavorite(currentTicket.id) }) }
  const isCurrentFavorite = currentTicket ? favorites.ticketIds.includes(currentTicket.id) : false

  // --- Keyboard navigation (после определений handleAnswer/goToNext/goToPrev) ---
  // Refs хранят актуальные значения, чтобы обработчик не пере-подписывался.
  const showResultRef = useRef(showResult)
  showResultRef.current = showResult
  const currentOptionsRef = useRef<QuestionOption[]>(currentOptions)
  currentOptionsRef.current = currentOptions
  const handleAnswerRef = useRef(handleAnswer)
  handleAnswerRef.current = handleAnswer
  const goToNextRef = useRef(goToNext)
  goToNextRef.current = goToNext
  const goToPrevRef = useRef(goToPrev)
  goToPrevRef.current = goToPrev

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Игнорируем ввод в полях ввода/textarea/select
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return
      }
      const key = e.key.toLowerCase()
      // z x c v b — выбор ответа (только если ответ ещё не показан)
      const answerKeys = ['z', 'x', 'c', 'v', 'b']
      const optIdx = answerKeys.indexOf(key)
      if (optIdx >= 0) {
        if (!showResultRef.current && currentOptionsRef.current[optIdx]) {
          e.preventDefault()
          handleAnswerRef.current(optIdx)
        }
        return
      }
      if (key === 'enter' || key === ' ') {
        if (showResultRef.current) {
          e.preventDefault()
          goToNextRef.current()
        }
        return
      }
      if (key === 'arrowleft') {
        e.preventDefault()
        goToPrevRef.current()
        return
      }
      if (key === 'arrowright' && showResultRef.current) {
        e.preventDefault()
        goToNextRef.current()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  if (!progress || !stats) return <div className="text-center py-12 text-muted-foreground">Загрузка...</div>

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="card-hover-lift"><CardContent className="pt-4 pb-4"><div className="flex items-center gap-2 mb-1"><Zap className="w-5 h-5 text-amber-500" /><span className="text-xs text-muted-foreground">Уровень</span></div><div className="text-2xl font-bold">{stats.level}</div><div className="text-[11px] text-muted-foreground mt-0.5">XP: {stats.xp}</div></CardContent></Card>
        <Card className="card-hover-lift"><CardContent className="pt-4 pb-4"><div className="flex items-center gap-2 mb-1"><Flame className="w-5 h-5 text-orange-500" /><span className="text-xs text-muted-foreground">Серия дней</span></div><div className="text-2xl font-bold">{stats.streak}</div><div className="text-[11px] text-muted-foreground mt-0.5 flex items-center justify-center gap-1"><Snowflake className="w-3 h-3 text-cyan-500" />{freezeCount.available}/{freezeCount.max} заморозок</div></CardContent></Card>
        <Card className="card-hover-lift"><CardContent className="pt-4 pb-4"><div className="flex items-center gap-2 mb-1"><CheckCircle2 className="w-5 h-5 text-emerald-500" /><span className="text-xs text-muted-foreground">Изучено</span></div><div className="text-2xl font-bold">{stats.learnedCount}</div><div className="text-[11px] text-muted-foreground mt-0.5">из {TICKETS.length}</div></CardContent></Card>
        <Card className="card-hover-lift"><CardContent className="pt-4 pb-4"><div className="flex items-center gap-2 mb-1"><Clock className="w-5 h-5 text-amber-500" /><span className="text-xs text-muted-foreground">На повторение</span></div><div className="text-2xl font-bold">{stats.dueCount}</div><div className="text-[11px] text-muted-foreground mt-0.5">вопросов</div></CardContent></Card>
      </div>

      <Card><CardContent className="pt-6">
        <div className="flex items-center justify-between mb-2 text-sm"><span className="text-muted-foreground">До следующего уровня</span><span className="font-medium">{stats.levelCurrent} / {stats.levelNeeded} XP</span></div>
        <Progress value={stats.levelPercent} className="h-2" />
        <div className="flex items-center justify-between mt-3">
          {mistakesCount > 0 ? <span className="text-red-600 font-medium flex items-center gap-1 text-sm"><AlertCircle className="w-4 h-4" />{mistakesCount} ошибок для исправления</span> : <span />}
          <div className="flex items-center gap-4 flex-wrap">
            <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
              <Checkbox checked={autoNext} onCheckedChange={(v) => setAutoNext(v === true)} />
              <span>Авто-переход при верном ответе</span>
              {autoNext && <Badge variant="secondary" className="text-[10px] bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">вкл</Badge>}
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
              <Checkbox checked={highlightKeywords} onCheckedChange={(v) => setHighlightKeywords(v === true)} />
              <Highlighter className="w-3.5 h-3.5 text-amber-500" />
              <span>Подсветка ключевых слов</span>
              {highlightKeywords && <Badge variant="secondary" className="text-[10px] bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">вкл</Badge>}
            </label>
          </div>
        </div>
      </CardContent></Card>

      {sessionStats.studied > 0 && (
        <Card className="bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900"><CardContent className="pt-4 pb-4">
          <div className="flex items-center justify-between text-sm flex-wrap gap-2">
            <span className="font-medium">📊 Сессия:</span>
            <div className="flex gap-4">
              <span className="text-muted-foreground">Изучено: <strong className="text-foreground">{sessionStats.studied}</strong></span>
              <span className="text-emerald-600">Верно: <strong>{sessionStats.correct}</strong></span>
              <span className="text-red-600">Ошибок: <strong>{sessionStats.wrong}</strong></span>
              <span className="text-muted-foreground">Точность: <strong className="text-foreground">{sessionStats.studied > 0 ? Math.round((sessionStats.correct / sessionStats.studied) * 100) : 0}%</strong></span>
            </div>
          </div>
        </CardContent></Card>
      )}

      <Card><CardHeader className="pb-3"><div className="text-lg font-semibold flex items-center gap-2"><Filter className="w-4 h-4" />Фильтры</div></CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs text-muted-foreground">Разделы</label>
              <button type="button" onClick={() => setShowSectionPanel(v => !v)} className="text-xs text-primary hover:underline flex items-center gap-1">
                {showSectionPanel ? 'Скрыть' : 'Показать'}
                <ChevronRight className={`w-3 h-3 transition-transform ${showSectionPanel ? 'rotate-90' : ''}`} />
              </button>
            </div>
            <div className="text-sm font-medium min-h-9 flex items-center px-3 py-2 rounded-md border bg-background">
              {isNoneMode
                ? 'Разделы не выбраны (0)'
                : selectedSections.size === 0
                  ? 'Все разделы'
                  : selectedSections.size === 1
                    ? `${[...selectedSections][0]}. ${SECTIONS.find(s => s.id === [...selectedSections][0])?.short ?? ''}`
                    : `Выбрано: ${selectedSections.size} из ${SECTIONS.length}`}
            </div>
          </div>
          <div><label className="text-xs text-muted-foreground mb-1 block">Тип ответа</label>
            <Select value={typeFilter} onValueChange={(v) => { setTypeFilter(v); setCurrentIndex(0) }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
              <SelectItem value="all">Все типы</SelectItem>
              <SelectItem value="all-listed">Все перечисленные</SelectItem>
              <SelectItem value="multi-correct">Верны несколько</SelectItem>
              <SelectItem value="any-of-list">Любую из перечисленных</SelectItem>
              <SelectItem value="single-fact">Одиночный факт</SelectItem>
              <SelectItem value="none">Ничего из перечисленного</SelectItem>
              <SelectItem value="calculation">Расчётная</SelectItem>
            </SelectContent></Select></div>
          <div><label className="text-xs text-muted-foreground mb-1 block">Поиск</label>
            <div className="relative"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => { setSearch(e.target.value); setCurrentIndex(0) }} placeholder="Поиск..." className="pl-9" /></div></div>
        </div>
        {showSectionPanel && (
          <div className="border rounded-md p-2 bg-muted/30 space-y-1">
            <div className="flex items-center justify-between mb-1 px-1 gap-2 flex-wrap">
              <span className="text-xs font-medium text-muted-foreground">Выберите разделы галочками:</span>
              <div className="flex items-center gap-3">
                <button type="button" onClick={selectAllSections} className="text-xs text-primary hover:underline">Показать все</button>
                <button type="button" onClick={clearAllSections} className="text-xs text-primary hover:underline">Снять все</button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1 max-h-60 overflow-y-auto">
              {SECTIONS.map(s => {
                const checked = !isNoneMode && (selectedSections.size === 0 || selectedSections.has(s.id))
                const count = TICKETS.filter(t => t.section === s.id).length
                return (
                  <label key={s.id} className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-accent cursor-pointer text-sm select-none">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleSection(s.id)}
                    />
                    <span className="font-mono text-xs text-muted-foreground w-5">{s.id}</span>
                    <span className="flex-1 truncate">{s.short}</span>
                    <Badge variant="secondary" className="text-[10px] ml-auto flex-shrink-0">{count}</Badge>
                  </label>
                )
              })}
            </div>
          </div>
        )}
        <div className="flex items-center gap-2 flex-wrap">
          <label className="flex items-center gap-2 text-sm cursor-pointer"><Checkbox checked={onlyDue} onCheckedChange={(v) => { setOnlyDue(v === true); setCurrentIndex(0) }} />Только на повторение (due)</label>
          <Badge variant="secondary" className="ml-auto">Найдено: {filteredTickets.length}</Badge>
        </div>
        <div className="flex items-center gap-2 flex-wrap text-[11px] text-muted-foreground pt-1 border-t mt-2">
          <Keyboard className="w-3.5 h-3.5" />
          <span>Горячие клавиши:</span>
          <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">Z</kbd>
          <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">X</kbd>
          <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">C</kbd>
          <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">V</kbd>
          <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">B</kbd>
          <span>— выбор ответа,</span>
          <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">Enter</kbd>
          <span>— далее,</span>
          <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">←</kbd>
          <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">→</kbd>
          <span>— навигация</span>
        </div>
      </CardContent></Card>

      {currentTicket ? (
        <Card className="border-2 border-yellow-300 dark:border-yellow-500/40 overflow-hidden">
          {/* ── Жёлтая шапка билета (как в мобильном приложении 1С:Профессионал) ── */}
          <div className="bg-yellow-400 dark:bg-yellow-500/90 text-black px-4 py-3 flex items-center justify-between gap-3 border-b-2 border-yellow-500 dark:border-yellow-400/50">
            <div className="flex items-center gap-2 min-w-0">
              <Settings className="w-4 h-4 text-yellow-800 flex-shrink-0" />
              <span className="text-xs sm:text-sm font-semibold truncate">
                Билет {currentTicket.section}-{currentTicket.number} · Раздел {currentTicket.section}: {SECTIONS.find(s => s.id === currentTicket.section)?.short ?? ''}
              </span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleToggleFavorite}
              className={`h-8 w-8 p-0 hover:bg-yellow-500/40 ${isCurrentFavorite ? 'text-amber-900' : 'text-yellow-900/60'}`}
              aria-label="В избранное"
            >
              <Star className={`w-5 h-5 ${isCurrentFavorite ? 'fill-amber-700 text-amber-700' : ''}`} />
            </Button>
          </div>

          <CardContent className="space-y-4 p-4 sm:p-5">
            {/* ── Белое поле «Тип билета» с серой рамкой ── */}
            <div className="bg-white dark:bg-zinc-900 border-2 border-gray-300 dark:border-zinc-700 rounded-lg px-4 py-2 text-center">
              <span className="text-sm font-semibold text-foreground">
                {(() => {
                  switch (currentTicket.answerType) {
                    case 'all-listed': return 'Все перечисленные'
                    case 'multi-correct': return 'Множественный выбор'
                    case 'any-of-list': return 'Любая из перечисленных'
                    case 'single-fact': return 'Одиночный факт'
                    case 'none': return 'Ничего из перечисленного'
                    case 'calculation': return 'Расчётная'
                    default: return 'Избранный'
                  }
                })()}
              </span>
            </div>

            {/* ── Счётчик «Вопрос N из M» + сам текст вопроса ── */}
            <div className="space-y-2">
              <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Вопрос {currentIndex + 1} из {filteredTickets.length}
              </div>
              <div className="text-base sm:text-lg leading-relaxed text-foreground">
                <Highlight text={currentTicket.question} enabled={highlightKeywords} />
              </div>
            </div>

            {/* ── Скриншот билета из 1С (если есть) ── */}
            {currentTicket.images && currentTicket.images.length > 0 && (
              <TicketImage images={currentTicket.images} caption="Скриншот из 1С:Бухгалтерия 8 ред. 3.0" />
            )}

            <Separator />

            {/* ── БОЛЬШИЕ ЖЁЛТЫЕ кнопки вариантов (1С mobile style) ── */}
            <div className="space-y-2.5">
              <div className="text-xs text-muted-foreground uppercase tracking-wide">Выберите правильный ответ:</div>
              {currentOptions.map((option, idx) => {
                const isSelected = selectedAnswer === idx
                const showCorrect = showResult && option.isCorrect
                const showWrong = showResult && isSelected && !option.isCorrect
                const isDimmed = showResult && !showCorrect && !showWrong
                const answerKeys = ['Z', 'X', 'C', 'V', 'B']
                const letter = String.fromCharCode(65 + idx) // A, B, C, D, E
                // Базовый стиль — жёлтая кнопка 1С
                let btnCls = 'bg-yellow-400 hover:bg-yellow-500 text-black font-bold border-2 border-yellow-600 dark:bg-yellow-500 dark:hover:bg-yellow-400 dark:border-yellow-700 rounded-lg py-4 px-4 sm:px-5 text-left flex items-center gap-3 min-h-[64px] transition w-full'
                let circleCls = 'bg-yellow-600 dark:bg-yellow-700 text-white w-8 h-8 rounded-full flex items-center justify-center font-bold flex-shrink-0'
                if (showCorrect && isSelected) {
                  // Верный выбор → зелёная кнопка
                  btnCls = 'bg-emerald-500 dark:bg-emerald-600 border-2 border-emerald-700 dark:border-emerald-800 text-white font-bold rounded-lg py-4 px-4 sm:px-5 text-left flex items-center gap-3 min-h-[64px] transition w-full'
                  circleCls = 'bg-emerald-700 dark:bg-emerald-800 text-white w-8 h-8 rounded-full flex items-center justify-center font-bold flex-shrink-0'
                } else if (showWrong) {
                  // Неверный выбор → красная кнопка
                  btnCls = 'bg-red-500 dark:bg-red-600 border-2 border-red-700 dark:border-red-800 text-white font-bold rounded-lg py-4 px-4 sm:px-5 text-left flex items-center gap-3 min-h-[64px] transition w-full'
                  circleCls = 'bg-red-700 dark:bg-red-800 text-white w-8 h-8 rounded-full flex items-center justify-center font-bold flex-shrink-0'
                } else if (showResult && showCorrect && !isSelected) {
                  // Правильный вариант, не выбранный → зелёная с ring
                  btnCls = 'bg-emerald-500 dark:bg-emerald-600 border-2 border-emerald-700 dark:border-emerald-800 text-white font-bold rounded-lg py-4 px-4 sm:px-5 text-left flex items-center gap-3 min-h-[64px] transition w-full ring-2 ring-emerald-300 dark:ring-emerald-400/50'
                  circleCls = 'bg-emerald-700 dark:bg-emerald-800 text-white w-8 h-8 rounded-full flex items-center justify-center font-bold flex-shrink-0'
                } else if (isDimmed) {
                  // Приглушённая не-выбранная кнопка
                  btnCls = 'bg-yellow-400/50 dark:bg-yellow-500/30 text-black/60 dark:text-white/50 font-bold border-2 border-yellow-600/40 dark:border-yellow-700/40 rounded-lg py-4 px-4 sm:px-5 text-left flex items-center gap-3 min-h-[64px] transition w-full opacity-60'
                  circleCls = 'bg-yellow-600/60 dark:bg-yellow-700/50 text-white/70 w-8 h-8 rounded-full flex items-center justify-center font-bold flex-shrink-0'
                }
                return (
                  <button
                    key={idx}
                    onClick={() => handleAnswer(idx)}
                    disabled={showResult}
                    aria-pressed={isSelected}
                    className={btnCls}
                  >
                    <span className={circleCls}>{letter}</span>
                    <span className="text-sm sm:text-base leading-relaxed flex-1 font-semibold">
                      <Highlight text={option.text} enabled={highlightKeywords} />
                    </span>
                    {!showResult && (
                      <kbd className="bg-white/30 border border-yellow-700 dark:border-yellow-200/40 text-yellow-900 dark:text-yellow-50 px-2 py-0.5 rounded text-xs font-mono flex-shrink-0">
                        {answerKeys[idx]}
                      </kbd>
                    )}
                    {showCorrect && <CheckCircle2 className="w-5 h-5 text-white flex-shrink-0" />}
                    {showWrong && <XCircle className="w-5 h-5 text-white flex-shrink-0" />}
                  </button>
                )
              })}
            </div>

            {/* ── Блок с разбором (показывается после ответа) ── */}
            {showResult && (
              <div className="space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-300">
                <Separator />
                <div className={`p-3 rounded-lg border-2 ${lastWasCorrect ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30' : 'border-red-300 bg-red-50 dark:bg-red-950/30'}`}>
                  <div className={`text-sm font-medium ${lastWasCorrect ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}`}>{lastWasCorrect ? '✅ Верно!' : '❌ Неправильно!'}</div>
                  <div className="text-xs text-muted-foreground mt-1">{lastWasCorrect ? `+${xpForRating(4)} XP · Следующий показ через ${progress.cards[currentTicket.id]?.interval || 1} дн.` : `+${xpForRating(0)} XP · Вопрос будет показан снова через 10 минут`}</div>
                </div>
                {currentTicket.logic && <div><div className="text-xs text-amber-700 dark:text-amber-400 uppercase tracking-wide mb-1 font-medium flex items-center gap-1"><Brain className="w-3 h-3" />Логика</div><div className="text-sm text-muted-foreground leading-relaxed"><Highlight text={currentTicket.logic} enabled={highlightKeywords} /></div></div>}
                {currentTicket.mnemonic && <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg"><div className="text-xs text-amber-700 uppercase tracking-wide mb-1 font-medium flex items-center gap-1"><Sparkles className="w-3 h-3" />Мнемоника</div><div className="text-sm text-amber-900 dark:text-amber-100"><Highlight text={currentTicket.mnemonic} enabled={highlightKeywords} /></div></div>}
                {highlightKeywords && (
                  <div className="pt-1">
                    <button type="button" onClick={() => setShowLegend(v => !v)} className="text-xs text-amber-700 dark:text-amber-400 hover:underline flex items-center gap-1">
                      <Info className="w-3 h-3" />
                      {showLegend ? 'Скрыть легенду цветов' : 'Что означают цвета?'}
                    </button>
                    {showLegend && <div className="mt-2"><HighlightLegend /></div>}
                  </div>
                )}
              </div>
            )}
          </CardContent>

          {/* ── Жёлтые кнопки навигации «Предыдущий / Следующий» ── */}
          <CardFooter className="flex justify-between items-center w-full pt-3 border-t border-yellow-200 dark:border-yellow-500/30 gap-2">
            <button
              type="button"
              onClick={goToPrev}
              disabled={currentIndex === 0}
              className="inline-flex items-center gap-1.5 bg-yellow-400 hover:bg-yellow-500 dark:bg-yellow-500 dark:hover:bg-yellow-400 text-black font-bold border-2 border-yellow-600 dark:border-yellow-700 rounded-lg py-2 px-3 sm:px-4 text-sm transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Предыдущий</span>
              <span className="sm:hidden">Назад</span>
            </button>
            <div className="text-xs sm:text-sm text-center flex-1 min-w-0">
              {showResult ? (
                lastWasCorrect ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                    Верно! +{xpForRating(4)} XP {autoNext ? '· авто-переход...' : ''}
                  </span>
                ) : (
                  <span className="text-red-600 dark:text-red-400 font-medium">
                    Неверно · правильно: {['A','B','C','D','E'][currentOptions.findIndex(o => o.isCorrect)]}
                  </span>
                )
              ) : (
                <span className="text-muted-foreground">Выбери вариант [Z X C V B]</span>
              )}
            </div>
            <button
              type="button"
              onClick={goToNext}
              disabled={!showResult}
              className="inline-flex items-center gap-1.5 bg-yellow-400 hover:bg-yellow-500 dark:bg-yellow-500 dark:hover:bg-yellow-400 text-black font-bold border-2 border-yellow-600 dark:border-yellow-700 rounded-lg py-2 px-3 sm:px-4 text-sm transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span className="hidden sm:inline">Следующий</span>
              <span className="sm:hidden">Далее</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </CardFooter>
        </Card>
      ) : <Card><CardContent className="py-12 text-center text-muted-foreground">Нет билетов по выбранным фильтрам</CardContent></Card>}

      <div className="flex justify-end"><Button variant="ghost" size="sm" onClick={handleReset} className="text-muted-foreground"><RotateCcw className="w-3 h-3 mr-1" />Сбросить прогресс</Button></div>
      {dialogElement}
    </div>
  )
}

