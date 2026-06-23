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
import { Brain, Zap, Flame, RotateCcw, ChevronRight, ChevronLeft, Search, Filter, CheckCircle2, XCircle, Clock, Sparkles as SparklesIcon, Star, AlertCircle, Keyboard, Snowflake, Eye, EyeOff, CircleDot, Volume2, VolumeX, MessageSquare } from 'lucide-react'
import { ALL_TICKETS as TICKETS, SECTIONS } from '@/lib/tickets-data'
import { getShuffledOptions, type QuestionOption } from '@/lib/distractors'
import { createCard, scheduleCard, isDue, xpForRating, levelFromXp, loadProgress, saveProgress, updateStreak, recordStudySession, awardStreakFreezeIfNeeded, type Rating, type Progress } from '@/lib/anki-sm2'
import { loadFavorites, toggleFavorite, type FavoritesData } from '@/lib/favorites'
import { addMistake, removeMistake, loadMistakes } from '@/lib/mistakes'
import { loadSettings, saveSettings } from '@/lib/sync-data'
import { useConfirm } from '@/components/confirm-dialog'
import { toast } from 'sonner'
import { getStreakFreezeSummary } from '@/lib/streak-freeze'
import { playCorrectSound, playWrongSound, isSoundsEnabled, setSoundsEnabled } from '@/lib/sound-effects'
import { getNote, setNote as saveNote, hasNote } from '@/lib/question-notes'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { Textarea } from '@/components/ui/textarea'

export function AnkiTrainer({ focusTicketId }: { focusTicketId?: string | null }) {
  const initialSettings = typeof window === 'undefined' ? { autoNext: true, onlyDue: false, flashcardMode: false } : loadSettings()
  const [progress, setProgress] = useState<Progress | null>(() => { if (typeof window === 'undefined') return null; return loadProgress() })
  const [sectionFilter, setSectionFilter] = useState<number | 'all'>('all')
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [search, setSearch] = useState('')
  const [onlyDue, setOnlyDue] = useState(initialSettings.onlyDue)
  const [autoNext, setAutoNext] = useState(initialSettings.autoNext)
  const [flashcardMode, setFlashcardMode] = useState(initialSettings.flashcardMode ?? false)
  const [flashcardRevealed, setFlashcardRevealed] = useState(false)
  const [answerElapsedSeconds, setAnswerElapsedSeconds] = useState(0)
  const timerStartRef = useRef(Date.now())

  // When focusTicketId changes (from GlobalSearch), filter to that ticket
  useEffect(() => {
    if (focusTicketId) {
      setSearch(focusTicketId)
      setSectionFilter('all')
      setTypeFilter('all')
      setOnlyDue(false)
    }
  }, [focusTicketId])

  // Сохраняем настройки в localStorage при изменении
  useEffect(() => {
    saveSettings({ autoNext, onlyDue, flashcardMode })
  }, [autoNext, onlyDue, flashcardMode])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [sessionStats, setSessionStats] = useState({ studied: 0, correct: 0, wrong: 0 })
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null)
  const [showResult, setShowResult] = useState(false)
  const [currentOptions, setCurrentOptions] = useState<QuestionOption[]>([])
  const [lastWasCorrect, setLastWasCorrect] = useState<boolean | null>(null)
  const [favorites, setFavorites] = useState<FavoritesData>(() => { if (typeof window === 'undefined') return { ticketIds: [], notes: {} }; return loadFavorites() })
  const [freezeCount, setFreezeCount] = useState(() => getStreakFreezeSummary())
  const [mistakesCount, setMistakesCount] = useState(() => { if (typeof window === 'undefined') return 0; return loadMistakes().length })
  const [soundsOn, setSoundsOn] = useState(() => isSoundsEnabled())
  const [currentNote, setCurrentNote] = useState('')
  const [noteOpen, setNoteOpen] = useState(false)
  const noteDebounceRef = useRef<ReturnType<typeof setTimeout>>()
  const { confirm, dialogElement } = useConfirm()

  const filteredTickets = useMemo(() => TICKETS.filter(t => {
    if (sectionFilter !== 'all' && t.section !== sectionFilter) return false
    if (typeFilter !== 'all' && t.answerType !== typeFilter) return false
    if (search.trim()) { const q = search.toLowerCase(); if (!t.question.toLowerCase().includes(q) && !t.answer.toLowerCase().includes(q) && !t.id.toLowerCase().includes(q)) return false }
    if (onlyDue && progress) { const card = progress.cards[t.id]; if (card && !isDue(card)) return false }
    return true
  }), [sectionFilter, typeFilter, search, onlyDue])

  const currentTicket = filteredTickets[currentIndex]

  // Update note when ticket changes
  useEffect(() => {
    if (currentTicket) {
      setCurrentNote(getNote(currentTicket.id))
    } else {
      setCurrentNote('')
    }
    setNoteOpen(false)
  }, [currentTicket?.id])

  // Загружаем варианты ТОЛЬКО при смене индекса — через функцию, не через useMemo
  const loadOptions = (ticket: typeof currentTicket) => {
    if (!ticket) return
    setCurrentOptions(getShuffledOptions(ticket))
    setSelectedAnswer(null)
    setShowResult(false)
    setLastWasCorrect(null)
    setFlashcardRevealed(false)
    setAnswerElapsedSeconds(0)
    timerStartRef.current = Date.now()
  }

  // Загружаем при первом рендере или смене фильтров
  useEffect(() => {
    loadOptions(filteredTickets[0])
    setCurrentIndex(0)
  }, [sectionFilter, typeFilter, search, onlyDue])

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
    setAnswerElapsedSeconds(Math.round((Date.now() - timerStartRef.current) / 1000))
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
    if (isCorrect) playCorrectSound(); else playWrongSound()
    if (isCorrect && autoNext) setTimeout(() => goToNext(), 1200)
  }

  const handleRevealFlashcard = () => {
    setFlashcardRevealed(true)
  }

  const handleFlashcardAnswer = (knewIt: boolean) => {
    if (showResult || !currentTicket) return
    setShowResult(true)
    setLastWasCorrect(knewIt)
    setAnswerElapsedSeconds(Math.round((Date.now() - timerStartRef.current) / 1000))
    if (!progress) return
    const rating: Rating = knewIt ? 4 : 0
    const existingCard = progress.cards[currentTicket.id] || createCard(currentTicket.id)
    const updatedCard = scheduleCard(existingCard, rating)
    const xp = xpForRating(rating)
    const newProgress: Progress = { ...progress, cards: { ...progress.cards, [currentTicket.id]: updatedCard }, xp: progress.xp + xp }
    const streakProgress = updateStreak(newProgress)
    setProgress(streakProgress)
    saveProgress(streakProgress)
    recordStudySession(1)
    const freeze = awardStreakFreezeIfNeeded()
    if (freeze.earned) {
      setFreezeCount(getStreakFreezeSummary())
      toast.success('🛡️ Заморозка серии получена!', {
        description: 'Теперь вы можете пропустить 1 день без потери серии. Заморозки сохраняются до 2 штук.',
        duration: 5000,
      })
    }
    setSessionStats({ studied: sessionStats.studied + 1, correct: sessionStats.correct + (knewIt ? 1 : 0), wrong: sessionStats.wrong + (knewIt ? 0 : 1) })
    if (knewIt) { const u = removeMistake(currentTicket.id); setMistakesCount(u.length) } else { const u = addMistake(currentTicket.id); setMistakesCount(u.length) }
    if (knewIt) playCorrectSound(); else playWrongSound()
    if (knewIt && autoNext) setTimeout(() => goToNext(), 1200)
  }

  const handleToggleFlashcard = () => {
    const newMode = !flashcardMode
    setFlashcardMode(newMode)
    if (currentTicket) loadOptions(currentTicket)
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
  const flashcardModeRef = useRef(flashcardMode)
  flashcardModeRef.current = flashcardMode
  const flashcardRevealedRef = useRef(flashcardRevealed)
  flashcardRevealedRef.current = flashcardRevealed
  const handleRevealFlashcardRef = useRef(handleRevealFlashcard)
  handleRevealFlashcardRef.current = handleRevealFlashcard
  const handleFlashcardAnswerRef = useRef(handleFlashcardAnswer)
  handleFlashcardAnswerRef.current = handleFlashcardAnswer

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Игнорируем ввод в полях ввода/textarea/select
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return
      }
      const key = e.key.toLowerCase()

      // Flashcard mode: after reveal, 1 = Знал, 2 = Не знал
      if (flashcardModeRef.current && flashcardRevealedRef.current && !showResultRef.current) {
        if (key === '1' || key === 'y') {
          e.preventDefault()
          handleFlashcardAnswerRef.current(true)
          return
        }
        if (key === '2' || key === 'n') {
          e.preventDefault()
          handleFlashcardAnswerRef.current(false)
          return
        }
      }

      // 1-4 или a-d — выбор ответа (только если ответ ещё не показан и не flashcard mode)
      const optIdx = ['1', '2', '3', '4', 'a', 'b', 'c', 'd'].indexOf(key)
      if (optIdx >= 0 && optIdx < 4) {
        const idx = optIdx % 4
        if (!showResultRef.current && currentOptionsRef.current[idx] && !flashcardModeRef.current) {
          e.preventDefault()
          handleAnswerRef.current(idx)
        }
        return
      }
      if (key === 'enter' || key === ' ') {
        // Flashcard mode: Space/Enter reveals answer
        if (flashcardModeRef.current && !showResultRef.current && !flashcardRevealedRef.current) {
          e.preventDefault()
          handleRevealFlashcardRef.current()
          return
        }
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
        <Card className="card-hover-lift"><CardContent className="pt-4 pb-4"><div className="flex items-center gap-2 mb-1"><Clock className="w-5 h-5 text-sky-500" /><span className="text-xs text-muted-foreground">На повторение</span></div><div className="text-2xl font-bold">{stats.dueCount}</div><div className="text-[11px] text-muted-foreground mt-0.5">вопросов</div></CardContent></Card>
      </div>

      <Card><CardContent className="pt-6">
        <div className="flex items-center justify-between mb-2 text-sm"><span className="text-muted-foreground">До следующего уровня</span><span className="font-medium">{stats.levelCurrent} / {stats.levelNeeded} XP</span></div>
        <Progress value={stats.levelPercent} className="h-2" />
        <div className="flex items-center justify-between mt-3">
          {mistakesCount > 0 ? <span className="text-red-600 font-medium flex items-center gap-1 text-sm"><AlertCircle className="w-4 h-4" />{mistakesCount} ошибок для исправления</span> : <span />}
          <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
            <Checkbox checked={autoNext} onCheckedChange={(v) => setAutoNext(v === true)} />
            <span>Авто-переход при верном ответе</span>
            {autoNext && <Badge variant="secondary" className="text-[10px] bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">вкл</Badge>}
          </label>
        </div>
      </CardContent></Card>

      {sessionStats.studied > 0 && (() => {
        const accuracy = sessionStats.studied > 0 ? Math.round((sessionStats.correct / sessionStats.studied) * 100) : 0
        const ringRadius = 7
        const ringCircumference = 2 * Math.PI * ringRadius
        const ringOffset = ringCircumference - (accuracy / 100) * ringCircumference
        return (
        <Card className="gradient-border-animated bg-violet-50 dark:bg-violet-950/20 border-violet-200 dark:border-violet-900"><CardContent className="pt-4 pb-4">
          <div className="flex items-center justify-between text-sm flex-wrap gap-3">
            <span className="font-medium flex items-center gap-2"><Flame className="w-4 h-4 text-violet-500" />Сессия</span>
            <div className="flex items-center gap-4">
              <span className="text-muted-foreground">Изучено: <strong className="text-foreground text-lg font-bold">{sessionStats.studied}</strong></span>
              <span className="text-emerald-600 flex items-center gap-1"><CircleDot className="w-3 h-3 text-emerald-500 fill-emerald-500" />Верно: <strong className="text-lg font-bold">{sessionStats.correct}</strong></span>
              <span className="text-red-600 flex items-center gap-1"><CircleDot className="w-3 h-3 text-red-500 fill-red-500" />Ошибок: <strong className="text-lg font-bold">{sessionStats.wrong}</strong></span>
              <span className="text-muted-foreground flex items-center gap-2">Точность:
                <svg width="22" height="22" viewBox="0 0 22 22" className="shrink-0">
                  <circle cx="11" cy="11" r={ringRadius} fill="none" stroke="currentColor" strokeWidth="2.5" className="text-violet-200 dark:text-violet-800" />
                  <circle cx="11" cy="11" r={ringRadius} fill="none" stroke="oklch(0.6 0.25 295)" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={ringCircumference} strokeDashoffset={ringOffset} transform="rotate(-90 11 11)" className="accuracy-ring-animated" />
                </svg>
                <strong className="text-foreground text-lg font-bold">{accuracy}%</strong>
              </span>
            </div>
          </div>
        </CardContent></Card>
        )
      })()}

      <Card><CardHeader className="pb-3"><div className="text-lg font-semibold flex items-center gap-2"><Filter className="w-4 h-4" />Фильтры</div></CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div><label className="text-xs text-muted-foreground mb-1 block">Раздел</label>
            <Select value={String(sectionFilter)} onValueChange={(v) => { setSectionFilter(v === 'all' ? 'all' : Number(v)); setCurrentIndex(0) }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
              <SelectItem value="all">Все разделы</SelectItem>
              {SECTIONS.map(s => <SelectItem key={s.id} value={String(s.id)}>{s.id}. {s.short} ({TICKETS.filter(t => t.section === s.id).length})</SelectItem>)}
            </SelectContent></Select></div>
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
        <div className="flex items-center gap-2 flex-wrap">
          <label className="flex items-center gap-2 text-sm cursor-pointer"><Checkbox checked={onlyDue} onCheckedChange={(v) => { setOnlyDue(v === true); setCurrentIndex(0) }} />Только на повторение (due)</label>
          <Button
            variant={flashcardMode ? 'default' : 'outline'}
            size="sm"
            onClick={handleToggleFlashcard}
            className="h-7 gap-1.5 text-xs"
          >
            {flashcardMode ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {flashcardMode ? 'Карточки' : 'Тест'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => { const next = !soundsOn; setSoundsOn(next); setSoundsEnabled(next) }}
            className="h-7 w-7 p-0"
            title={soundsOn ? 'Выключить звуки' : 'Включить звуки'}
          >
            {soundsOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5 text-muted-foreground" />}
          </Button>
          <Badge variant="secondary" className="ml-auto">Найдено: {filteredTickets.length}</Badge>
        </div>
        <div className="flex items-center gap-2 flex-wrap text-[11px] text-muted-foreground pt-1 border-t mt-2">
          <Keyboard className="w-3.5 h-3.5" />
          <span>Горячие клавиши:</span>
          {flashcardMode ? (
            <>
              <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">Space</kbd>
              <span>— показать ответ,</span>
              <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">1</kbd>
              <span>Знал</span>
              <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">2</kbd>
              <span>Не знал,</span>
              <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">Enter</kbd>
              <span>— далее,</span>
              <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">←</kbd>
              <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">→</kbd>
              <span>— навигация</span>
            </>
          ) : (
            <>
              <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">1</kbd>
              <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">2</kbd>
              <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">3</kbd>
              <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">4</kbd>
              <span>— выбор ответа,</span>
              <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">Enter</kbd>
              <span>— далее,</span>
              <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">←</kbd>
              <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">→</kbd>
              <span>— навигация</span>
            </>
          )}
        </div>
      </CardContent></Card>

      {currentTicket ? (() => {
        const currentSection = SECTIONS.find(s => s.id === currentTicket.section)
        const progressRatio = filteredTickets.length > 0 ? ((currentIndex + 1) / filteredTickets.length) * 100 : 0
        return (
        <Card className="border-2 overflow-hidden">
          {/* Mini progress bar at the very top */}
          <div className="w-full bg-muted/50">
            <div className="question-progress-bar" style={{ width: `${progressRatio}%` }} />
          </div>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Badge className={currentSection?.color}>Раздел {currentTicket.section}</Badge>
                <span className="text-xs text-muted-foreground font-medium">{currentSection?.short}</span>
                <Badge variant="outline">Вопрос {currentTicket.number}{showResult ? ` · ${answerElapsedSeconds}с` : ''}</Badge>
              </div>
              <div className="flex items-center gap-1">
                <span className="text-xs text-muted-foreground">{currentIndex + 1} / {filteredTickets.length}</span>
                <Popover open={noteOpen} onOpenChange={setNoteOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="ghost" size="sm" className={`h-8 w-8 p-0 ${currentNote ? 'text-violet-500' : 'text-muted-foreground'}`} title="Заметка">
                      <MessageSquare className={`w-4 h-4 ${currentNote ? 'fill-violet-500' : ''}`} />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-72 p-3" align="end">
                    <div className="space-y-2">
                      <div className="text-xs font-medium text-muted-foreground">Заметка к билету</div>
                      <Textarea
                        value={currentNote}
                        onChange={(e) => {
                          const val = e.target.value
                          setCurrentNote(val)
                          if (noteDebounceRef.current) clearTimeout(noteDebounceRef.current)
                          noteDebounceRef.current = setTimeout(() => {
                            if (currentTicket) saveNote(currentTicket.id, val)
                          }, 500)
                        }}
                        placeholder="Ваша заметка..."
                        className="min-h-[60px] text-sm"
                      />
                    </div>
                  </PopoverContent>
                </Popover>
                <Button variant="ghost" size="sm" onClick={handleToggleFavorite} className={`h-8 w-8 p-0 ${isCurrentFavorite ? 'text-amber-500' : 'text-muted-foreground'}`}>
                  <Star className={`w-5 h-5 ${isCurrentFavorite ? 'fill-amber-500' : ''}`} />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div><div className="text-xs text-muted-foreground uppercase tracking-wide mb-2">Вопрос</div><div className="text-lg leading-relaxed">{currentTicket.question}</div></div>
            <Separator />

            {flashcardMode ? (
              /* ===== Flashcard Mode ===== */
              <div className="space-y-3">
                {!flashcardRevealed ? (
                  <div className="flex flex-col items-center gap-4 py-6">
                    <p className="text-sm text-muted-foreground">Подумайте над ответом, затем нажмите кнопку</p>
                    <Button size="lg" onClick={handleRevealFlashcard} className="gap-2 px-8 bg-gradient-to-r from-violet-500 to-fuchsia-500 hover:from-violet-600 hover:to-fuchsia-600 text-white border-0 shadow-md shadow-violet-500/20">
                      <Eye className="w-5 h-5" />
                      Показать ответ
                    </Button>
                  </div>
                ) : (
                  <div className="flashcard-reveal">
                    <div className="text-xs text-muted-foreground uppercase tracking-wide mb-2">Правильный ответ:</div>
                    <div className="border-2 border-l-4 border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 rounded-lg p-4 flex items-start gap-3 flashcard-border-pulse">
                      <span className="flex-shrink-0 w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center text-sm font-bold">
                        <CheckCircle2 className="w-4 h-4" />
                      </span>
                      <span className="text-sm leading-relaxed flex-1 pt-0.5">{currentTicket.answer}</span>
                    </div>
                    {!showResult && (
                      <div className="flex gap-3 justify-center pt-3">
                        <Button
                          size="lg"
                          variant="outline"
                          className="gap-2 px-8 border-emerald-500 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/30"
                          onClick={() => handleFlashcardAnswer(true)}
                        >
                          <CheckCircle2 className="w-5 h-5" />
                          Знал
                          <Badge variant="secondary" className="text-[10px] bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 ml-1">+8 XP</Badge>
                        </Button>
                        <Button
                          size="lg"
                          variant="outline"
                          className="gap-2 px-8 border-red-400 text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/30"
                          onClick={() => handleFlashcardAnswer(false)}
                        >
                          <XCircle className="w-5 h-5" />
                          Не знал
                          <Badge variant="secondary" className="text-[10px] bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300 ml-1">+0 XP</Badge>
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              /* ===== Normal Multiple-Choice Mode ===== */
              <div className="space-y-2">
                <div className="text-xs text-muted-foreground uppercase tracking-wide mb-2">Выберите правильный ответ:</div>
                {currentOptions.map((option, idx) => {
                  const isSelected = selectedAnswer === idx
                  const showCorrect = showResult && option.isCorrect
                  const showWrong = showResult && isSelected && !option.isCorrect
                  const letter = String.fromCharCode(65 + idx)
                  // Per-letter color classes for badge (not answered state)
                  const letterBadgeColors: Record<number, string> = {
                    0: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300',
                    1: 'bg-sky-100 text-sky-700 dark:bg-sky-950/30 dark:text-sky-300',
                    2: 'bg-amber-100 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300',
                    3: 'bg-violet-100 text-violet-700 dark:bg-violet-950/30 dark:text-violet-300',
                  }
                  // Per-letter option background (not answered, not hovered)
                  const letterBgColors: Record<number, string> = {
                    0: 'bg-emerald-50 dark:bg-emerald-950/10',
                    1: 'bg-sky-50 dark:bg-sky-950/10',
                    2: 'bg-amber-50 dark:bg-amber-950/10',
                    3: 'bg-violet-50 dark:bg-violet-950/10',
                  }
                  const borderAccentClass = `answer-option-${letter.toLowerCase()}`
                  let cls = 'border-2 text-left answer-option-hover '
                  if (!showResult) cls += `${borderAccentClass} ${letterBgColors[idx] ?? ''} hover:border-primary hover:bg-primary/5 `
                  else if (showCorrect) cls += 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 '
                  else if (showWrong) cls += `border-red-500 bg-red-50 dark:bg-red-950/30 ${borderAccentClass} `
                  else cls += `border-border opacity-60 ${borderAccentClass} `
                  return (
                    <button key={idx} onClick={() => handleAnswer(idx)} disabled={showResult} className={`w-full p-3 rounded-lg ${cls} flex items-start gap-3`}>
                      <span className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${showCorrect ? 'bg-emerald-500 text-white' : showWrong ? 'bg-red-500 text-white' : (letterBadgeColors[idx] ?? 'bg-muted text-muted-foreground')}`}>
                        {showCorrect ? <CheckCircle2 className="w-4 h-4" /> : showWrong ? <XCircle className="w-4 h-4" /> : letter}
                      </span>
                      <span className="text-sm leading-relaxed flex-1 pt-1">{option.text}</span>
                    </button>
                  )
                })}
              </div>
            )}

            {showResult && (
              <div className="space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-300">
                <Separator />
                <div className={`p-3 rounded-lg border-2 ${lastWasCorrect ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30' : 'border-red-300 bg-red-50 dark:bg-red-950/30'}`}>
                  <div className={`text-sm font-medium ${lastWasCorrect ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}`}>{lastWasCorrect ? '✅ Верно!' : '❌ Неправильно!'}</div>
                  <div className="text-xs text-muted-foreground mt-1 flex items-center gap-1.5">
                    <Clock className="w-3 h-3" />{answerElapsedSeconds}с
                    <span className="mx-1">·</span>
                    {lastWasCorrect ? `+${xpForRating(4)} XP · Следующий показ через ${progress.cards[currentTicket.id]?.interval || 1} дн.` : `+${xpForRating(0)} XP · Вопрос будет показан снова через 10 минут`}
                  </div>
                </div>
                {currentTicket.logic && <div><div className="text-xs text-violet-600 uppercase tracking-wide mb-1 font-medium flex items-center gap-1"><Brain className="w-3 h-3" />Логика</div><div className="text-sm text-muted-foreground leading-relaxed">{currentTicket.logic}</div></div>}
                {currentTicket.mnemonic && <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg"><div className="text-xs text-amber-700 uppercase tracking-wide mb-1 font-medium flex items-center gap-1"><SparklesIcon className="w-3 h-3" />Мнемоника</div><div className="text-sm text-amber-900 dark:text-amber-100">{currentTicket.mnemonic}</div></div>}
                {currentNote && (() => { const firstLine = currentNote.split('\n')[0]; return <div className="p-3 bg-violet-50 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-900 rounded-lg"><div className="text-xs text-violet-700 uppercase tracking-wide mb-1 font-medium flex items-center gap-1"><MessageSquare className="w-3 h-3" />Заметка</div><div className="text-sm text-violet-900 dark:text-violet-100">{firstLine.length > 80 ? firstLine.slice(0, 80) + '...' : firstLine}</div></div> })()}
              </div>
            )}
          </CardContent>
          <CardFooter className="flex justify-between items-center w-full pt-3 border-t">
            <Button variant="outline" size="sm" onClick={goToPrev} disabled={currentIndex === 0}><ChevronLeft className="w-4 h-4 mr-1" />Назад</Button>
            <div className="text-xs text-muted-foreground">{showResult ? (autoNext && lastWasCorrect ? 'Авто-переход...' : 'Нажми "Далее"') : flashcardMode ? (flashcardRevealed ? 'Знал или Не знал?' : 'Нажми "Показать ответ"') : 'Выбери вариант ответа'}</div>
            <Button variant={showResult ? 'default' : 'outline'} size="sm" onClick={goToNext} disabled={!showResult}>Далее <ChevronRight className="w-4 h-4 ml-1" /></Button>
          </CardFooter>
        </Card>
      )
      })() : <Card><CardContent className="py-12 text-center text-muted-foreground">Нет билетов по выбранным фильтрам</CardContent></Card>}

      <div className="flex justify-end"><Button variant="ghost" size="sm" onClick={handleReset} className="text-muted-foreground"><RotateCcw className="w-3 h-3 mr-1" />Сбросить прогресс</Button></div>
      {dialogElement}
    </div>
  )
}
