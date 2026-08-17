'use client'
import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardFooter } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import {
  CheckCircle2, XCircle, Brain, Sparkles, ChevronRight, AlertCircle, Trophy,
  History, RotateCcw, Filter, Trash2, TrendingDown,
} from 'lucide-react'
import { ALL_TICKETS as TICKETS, SECTIONS } from '@/lib/tickets-data'
import { getShuffledOptions, type QuestionOption } from '@/lib/distractors'
import { loadMistakes, removeMistake, addMistake } from '@/lib/mistakes'
import {
  loadHistory, clearHistory, getHistoryArray, markResolved,
  type MistakeRecord,
} from '@/lib/mistake-history'
import { useProgressSync } from '@/hooks/use-progress-sync'
import { TicketImage } from '@/components/ticket-image'
import { Highlight } from '@/lib/highlight'
import { loadSettings } from '@/lib/sync-data'

type Mode = 'active' | 'history'

export function MistakesView() {
  const [highlightEnabled, setHighlightEnabled] = useState<boolean>(true)
  useEffect(() => { setHighlightEnabled(loadSettings().highlightKeywords ?? true) }, [])

  const [mode, setMode] = useState<Mode>('active')
  const [mistakeIds, setMistakeIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return []
    return loadMistakes()
  })
  const [historyMap, setHistoryMap] = useState<Record<string, MistakeRecord>>(() => {
    if (typeof window === 'undefined') return {}
    return loadHistory()
  })
  const [sectionFilter, setSectionFilter] = useState<number | 'all'>('all')
  const [historyFilter, setHistoryFilter] = useState<'all' | 'unresolved' | 'resolved'>('all')

  const [currentIndex, setCurrentIndex] = useState(0)
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null)
  const [showResult, setShowResult] = useState(false)
  const [currentOptions, setCurrentOptions] = useState<QuestionOption[]>([])
  const [lastWasCorrect, setLastWasCorrect] = useState<boolean | null>(null)
  const [sessionStats, setSessionStats] = useState({ studied: 0, correct: 0, removed: 0 })

  const tick = useProgressSync()
  useEffect(() => {
    setMistakeIds(loadMistakes())
    setHistoryMap(loadHistory())
  }, [tick, mode])

  const loadOptions = (ticketId: string) => {
    const ticket = TICKETS.find((t) => t.id === ticketId)
    if (!ticket) return
    setCurrentOptions(getShuffledOptions(ticket))
    setSelectedAnswer(null)
    setShowResult(false)
    setLastWasCorrect(null)
  }

  // Список билетов в зависимости от режима
  const workingIds = useMemo(() => {
    if (mode === 'active') {
      let ids = [...mistakeIds]
      if (sectionFilter !== 'all') {
        ids = ids.filter((id) => {
          const t = TICKETS.find((tk) => tk.id === id)
          return t?.section === sectionFilter
        })
      }
      return ids
    }
    // history mode
    let records = getHistoryArray()
    if (historyFilter === 'unresolved') {
      records = records.filter((r) => !r.resolved)
    } else if (historyFilter === 'resolved') {
      records = records.filter((r) => r.resolved)
    }
    if (sectionFilter !== 'all') {
      records = records.filter((r) => r.sectionId === sectionFilter)
    }
    return records.map((r) => r.ticketId)
  }, [mode, mistakeIds, sectionFilter, historyFilter, historyMap])

  const currentTicket = workingIds.length > 0
    ? TICKETS.find((t) => t.id === workingIds[currentIndex])
    : undefined

  // Сброс индекса при смене списка
  useEffect(() => {
    if (currentIndex >= workingIds.length) {
      setCurrentIndex(0)
    }
  }, [workingIds.length, currentIndex])

  // Загружаем варианты при смене билета
  useEffect(() => {
    if (currentTicket) {
      loadOptions(currentTicket.id)
    }
  }, [currentTicket?.id])

  const handleAnswer = (optionIndex: number) => {
    if (showResult || !currentOptions[optionIndex] || !currentTicket) return
    setSelectedAnswer(optionIndex)
    setShowResult(true)
    const isCorrect = currentOptions[optionIndex].isCorrect
    setLastWasCorrect(isCorrect)
    setSessionStats({
      studied: sessionStats.studied + 1,
      correct: sessionStats.correct + (isCorrect ? 1 : 0),
      removed: sessionStats.removed + (isCorrect ? 1 : 0),
    })
    if (isCorrect) {
      // Удаляем из активных + помечаем resolved в истории
      const u = removeMistake(currentTicket.id)
      setMistakeIds([...u])
      setHistoryMap(loadHistory())
      // В режиме активных ошибок — двигаемся к следующему
      if (mode === 'active') {
        if (currentIndex >= u.length && u.length > 0) {
          setCurrentIndex(u.length - 1)
        }
      }
    } else {
      // Снова неправильно — добавляем в активные (если ещё не там) + обновляем историю
      const u = addMistake(currentTicket.id)
      setMistakeIds([...u])
      setHistoryMap(loadHistory())
    }
  }

  const goToNext = () => {
    if (workingIds.length === 0) return
    const i = currentIndex < workingIds.length - 1 ? currentIndex + 1 : 0
    const nextId = workingIds[i]
    if (nextId) {
      setCurrentIndex(i)
    }
  }
  const goToPrev = () => {
    if (currentIndex === 0) return
    const nextId = workingIds[currentIndex - 1]
    if (nextId) {
      setCurrentIndex(currentIndex - 1)
    }
  }

  const handleClearHistory = () => {
    if (confirm(
      'Полностью очистить ИСТОРИЮ всех ошибок?\n\n' +
      'Это удалит все записи о когда-либо допущенных ошибках. ' +
      'Действие необратимо.',
    )) {
      clearHistory()
      setHistoryMap({})
    }
  }

  // Сводка по истории
  const historyStats = useMemo(() => {
    const records = Object.values(historyMap)
    return {
      total: records.length,
      unresolved: records.filter((r) => !r.resolved).length,
      resolved: records.filter((r) => r.resolved).length,
    }
  }, [historyMap])

  const activeCount = mistakeIds.length

  // ── Пустое состояние ─────────────────────────────────────────────
  if (workingIds.length === 0) {
    const isHistoryEmpty = mode === 'history' && historyStats.total === 0
    const isFilteredEmpty = mode === 'history' && historyStats.total > 0
    return (
      <div className="space-y-4">
        <ModeSwitcher
          mode={mode}
          setMode={setMode}
          activeCount={activeCount}
          historyCount={historyStats.total}
        />
        <Card className="bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/20 border-emerald-200 dark:border-emerald-900 border-2 overflow-hidden relative">
          <div className="absolute inset-0 opacity-30 pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle at 20% 30%, rgba(16,185,129,0.2) 0%, transparent 40%), radial-gradient(circle at 80% 70%, rgba(20,184,166,0.2) 0%, transparent 40%)' }} />
          <CardContent className="pt-8 pb-8 relative">
            <div className="text-center space-y-4">
              <div className="relative inline-block">
                <div className="absolute inset-0 bg-emerald-400/30 blur-2xl rounded-full" />
                <div className="relative bg-emerald-500 text-white rounded-full p-3 inline-flex">
                  {isHistoryEmpty ? <History className="w-7 h-7" /> : <Trophy className="w-7 h-7" />}
                </div>
              </div>
              <div className="space-y-2">
                {isHistoryEmpty ? (
                  <>
                    <h3 className="text-xl font-semibold text-emerald-900 dark:text-emerald-100">
                      История ошибок пуста
                    </h3>
                    <p className="text-sm text-emerald-800 dark:text-emerald-200 max-w-md mx-auto leading-relaxed">
                      Здесь появятся все билеты, где вы хоть раз ответили неправильно в Тесте,
                      Квизе или Экзамене. История не удаляется при отработке — только помечается
                      как исправленная.
                    </p>
                  </>
                ) : isFilteredEmpty ? (
                  <>
                    <h3 className="text-xl font-semibold text-emerald-900 dark:text-emerald-100">
                      Нет билетов по выбранному фильтру
                    </h3>
                    <p className="text-sm text-emerald-800 dark:text-emerald-200 max-w-md mx-auto leading-relaxed">
                      Попробуйте изменить фильтр по разделу или статусу.
                      Всего в истории: <strong>{historyStats.total}</strong> билетов
                      (исправлено: {historyStats.resolved}, активно: {historyStats.unresolved}).
                    </p>
                  </>
                ) : (
                  <>
                    <h3 className="text-xl font-semibold text-emerald-900 dark:text-emerald-100">
                      🎉 Все активные ошибки исправлены!
                    </h3>
                    <p className="text-sm text-emerald-800 dark:text-emerald-200 max-w-md mx-auto leading-relaxed">
                      В режиме «Вся история» можно посмотреть все билеты, где вы хоть раз
                      ошибались — даже уже исправленные.
                    </p>
                  </>
                )}
              </div>
              {sessionStats.removed > 0 && (
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-sm font-medium">
                  <CheckCircle2 className="w-4 h-4" />
                  За сессию исправлено: <strong>{sessionStats.removed}</strong> ошибок
                </div>
              )}
              {mode === 'history' && historyStats.total > 0 && (
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  <Button size="sm" variant="outline" onClick={() => setHistoryFilter('all')}>
                    Показать все ({historyStats.total})
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setSectionFilter('all')}>
                    Сбросить раздел
                  </Button>
                  <Button size="sm" variant="ghost" onClick={handleClearHistory}>
                    <Trash2 className="w-3.5 h-3.5 mr-1" /> Очистить историю
                  </Button>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  const sectionColor = SECTIONS.find((s) => s.id === currentTicket?.section)?.color || 'bg-slate-500'
  const historyRec = historyMap[currentTicket?.id || '']

  // ── Основной режим ────────────────────────────────────────────────
  return (
    <div className="space-y-4">
      <ModeSwitcher
        mode={mode}
        setMode={setMode}
        activeCount={activeCount}
        historyCount={historyStats.total}
      />

      {/* Сводка по режиму */}
      <Card className={
        mode === 'active'
          ? 'bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900'
          : 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900'
      }>
        <CardContent className="pt-6">
          <div className="flex items-start gap-3">
            <div className={
              mode === 'active'
                ? 'bg-red-500 text-white rounded-full p-2 flex-shrink-0'
                : 'bg-amber-500 text-white rounded-full p-2 flex-shrink-0'
            }>
              {mode === 'active'
                ? <AlertCircle className="w-5 h-5" />
                : <History className="w-5 h-5" />}
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold mb-1">
                {mode === 'active'
                  ? `Работа над ошибками (${workingIds.length})`
                  : `История всех ошибок (${workingIds.length})`}
              </h3>
              <p className="text-sm text-muted-foreground">
                {mode === 'active'
                  ? 'Ответьте правильно — и билет исчезнет из активных ошибок (но останется в истории как исправленный).'
                  : 'Все билеты, где вы хоть раз ошиблись. При правильном ответе помечается как исправленный, но остаётся в списке.'}
              </p>

              {/* Фильтры */}
              <div className="flex flex-wrap items-center gap-2 mt-3">
                {mode === 'history' && (
                  <div className="flex items-center gap-1 p-0.5 rounded-md bg-background/60 border">
                    {(['all', 'unresolved', 'resolved'] as const).map((f) => (
                      <button
                        key={f}
                        onClick={() => setHistoryFilter(f)}
                        className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                          historyFilter === f
                            ? 'bg-amber-500 text-white'
                            : 'text-muted-foreground hover:bg-muted'
                        }`}
                      >
                        {f === 'all' && `Все (${historyStats.total})`}
                        {f === 'unresolved' && `Активные (${historyStats.unresolved})`}
                        {f === 'resolved' && `Исправленные (${historyStats.resolved})`}
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-1">
                  <Filter className="h-3 w-3 text-muted-foreground" />
                  <select
                    value={sectionFilter}
                    onChange={(e) => setSectionFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                    className="text-[11px] border rounded px-1.5 py-0.5 bg-background"
                  >
                    <option value="all">Все разделы</option>
                    {SECTIONS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.id}. {s.short}
                      </option>
                    ))}
                  </select>
                </div>
                {mode === 'history' && (
                  <Button size="sm" variant="ghost" onClick={handleClearHistory} className="h-6 text-[11px]">
                    <Trash2 className="w-3 h-3 mr-1" /> Очистить историю
                  </Button>
                )}
              </div>

              {sessionStats.studied > 0 && (
                <div className="flex gap-4 mt-3 text-sm">
                  <span className="text-muted-foreground">Изучено: <strong>{sessionStats.studied}</strong></span>
                  <span className="text-emerald-600">Верно: <strong>{sessionStats.correct}</strong></span>
                  <span className="text-emerald-600">Исправлено: <strong>{sessionStats.removed}</strong></span>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-2 border-red-200 dark:border-red-900">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge className={sectionColor}>Раздел {currentTicket?.section}</Badge>
              <Badge variant="outline">{currentTicket?.id}</Badge>
              {historyRec && (
                <Badge
                  variant="outline"
                  className={
                    historyRec.resolved
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                      : 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                  }
                  title={`Ошибок: ${historyRec.mistakeCount}\nПервая: ${new Date(historyRec.firstMistakeAt).toLocaleString()}\nПоследняя: ${new Date(historyRec.lastMistakeAt).toLocaleString()}${historyRec.resolvedAt ? `\nИсправлено: ${new Date(historyRec.resolvedAt).toLocaleString()}` : ''}`}
                >
                  {historyRec.resolved
                    ? <><CheckCircle2 className="w-3 h-3 mr-1" />Исправлен</>
                    : <><XCircle className="w-3 h-3 mr-1" />Ошибок: {historyRec.mistakeCount}</>}
                </Badge>
              )}
            </div>
            <span className="text-xs text-muted-foreground">
              {currentIndex + 1} / {workingIds.length}
            </span>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <div className="text-xs text-muted-foreground uppercase tracking-wide mb-2">Вопрос</div>
            <div className="text-lg leading-relaxed">
              {currentTicket && <Highlight text={currentTicket.question} enabled={highlightEnabled} />}
            </div>
          </div>
          {currentTicket?.images && currentTicket.images.length > 0 && (
            <TicketImage images={currentTicket.images} caption="Скриншот из 1С:Бухгалтерия 8 ред. 3.0" />
          )}
          <Separator />
          <div className="space-y-2.5">
            <div className="text-xs text-muted-foreground uppercase tracking-wide">Выберите правильный ответ:</div>
            {currentOptions.map((option, idx) => {
              const isSelected = selectedAnswer === idx
              const showCorrect = showResult && option.isCorrect
              const showWrong = showResult && isSelected && !option.isCorrect
              const isDimmed = showResult && !showCorrect && !showWrong
              const letter = String.fromCharCode(65 + idx)
              // Базовый стиль — жёлтая кнопка 1С
              let btnCls = 'bg-yellow-400 hover:bg-yellow-500 text-black font-bold border-2 border-yellow-600 dark:bg-yellow-500 dark:hover:bg-yellow-400 dark:border-yellow-700 rounded-lg py-4 px-4 sm:px-5 text-left flex items-center gap-3 min-h-[64px] transition w-full'
              let circleCls = 'bg-yellow-600 dark:bg-yellow-700 text-white w-8 h-8 rounded-full flex items-center justify-center font-bold flex-shrink-0'
              if (showCorrect && isSelected) {
                btnCls = 'bg-emerald-500 dark:bg-emerald-600 border-2 border-emerald-700 dark:border-emerald-800 text-white font-bold rounded-lg py-4 px-4 sm:px-5 text-left flex items-center gap-3 min-h-[64px] transition w-full'
                circleCls = 'bg-emerald-700 dark:bg-emerald-800 text-white w-8 h-8 rounded-full flex items-center justify-center font-bold flex-shrink-0'
              } else if (showWrong) {
                btnCls = 'bg-red-500 dark:bg-red-600 border-2 border-red-700 dark:border-red-800 text-white font-bold rounded-lg py-4 px-4 sm:px-5 text-left flex items-center gap-3 min-h-[64px] transition w-full'
                circleCls = 'bg-red-700 dark:bg-red-800 text-white w-8 h-8 rounded-full flex items-center justify-center font-bold flex-shrink-0'
              } else if (showResult && showCorrect && !isSelected) {
                btnCls = 'bg-emerald-500 dark:bg-emerald-600 border-2 border-emerald-700 dark:border-emerald-800 text-white font-bold rounded-lg py-4 px-4 sm:px-5 text-left flex items-center gap-3 min-h-[64px] transition w-full ring-2 ring-emerald-300 dark:ring-emerald-400/50'
                circleCls = 'bg-emerald-700 dark:bg-emerald-800 text-white w-8 h-8 rounded-full flex items-center justify-center font-bold flex-shrink-0'
              } else if (isDimmed) {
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
                    <Highlight text={option.text} enabled={highlightEnabled} />
                  </span>
                  {showCorrect && <CheckCircle2 className="w-5 h-5 text-white flex-shrink-0" />}
                  {showWrong && <XCircle className="w-5 h-5 text-white flex-shrink-0" />}
                </button>
              )
            })}
          </div>
          {showResult && (
            <div className="space-y-3">
              <Separator />
              <div className={`p-3 rounded-lg border-2 ${
                lastWasCorrect
                  ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30'
                  : 'border-red-300 bg-red-50 dark:bg-red-950/30'
              }`}>
                <div className={`text-sm font-medium ${
                  lastWasCorrect ? 'text-emerald-700' : 'text-red-700'
                }`}>
                  {lastWasCorrect
                    ? (mode === 'active'
                      ? '✅ Верно! Билет удалён из активных ошибок (но остался в истории как исправленный).'
                      : '✅ Верно! Билет помечен как исправленный в истории.')
                    : '❌ Снова неправильно! Счётчик ошибок по этому билету увеличен.'}
                </div>
              </div>
              {currentTicket?.logic && (
                <div>
                  <div className="text-xs text-amber-700 dark:text-amber-400 uppercase tracking-wide mb-1 font-medium flex items-center gap-1">
                    <Brain className="w-3 h-3" />Логика
                  </div>
                  <div className="text-sm text-muted-foreground leading-relaxed">
                    <Highlight text={currentTicket.logic} enabled={highlightEnabled} />
                  </div>
                </div>
              )}
              {currentTicket?.mnemonic && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg">
                  <div className="text-xs text-amber-700 uppercase tracking-wide mb-1 font-medium flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />Мнемоника
                  </div>
                  <div className="text-sm text-amber-900 dark:text-amber-100">
                    <Highlight text={currentTicket.mnemonic} enabled={highlightEnabled} />
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
        <CardFooter className="flex justify-between items-center w-full pt-3 border-t">
          <Button variant="outline" size="sm" onClick={goToPrev} disabled={currentIndex === 0}>
            Назад
          </Button>
          <div className="text-xs text-muted-foreground">
            {showResult ? 'Нажми "Далее"' : 'Выбери вариант ответа'}
          </div>
          <Button variant={showResult ? 'default' : 'outline'} size="sm" onClick={goToNext} disabled={!showResult}>
            Далее <ChevronRight className="w-4 h-4 ml-1" />
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}

// ── Переключатель режимов ──────────────────────────────────────────
function ModeSwitcher({
  mode,
  setMode,
  activeCount,
  historyCount,
}: {
  mode: Mode
  setMode: (m: Mode) => void
  activeCount: number
  historyCount: number
}) {
  return (
    <Card>
      <CardContent className="pt-4 pb-4">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingDown className="h-5 w-5 text-muted-foreground" />
            <div>
              <div className="text-sm font-semibold">Отработка ошибок</div>
              <div className="text-xs text-muted-foreground">
                Активные — надо отработать. История — все когда-либо ошибочные.
              </div>
            </div>
          </div>
          <div className="inline-flex rounded-lg border bg-muted/40 p-1 self-start">
            <button
              onClick={() => setMode('active')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${
                mode === 'active'
                  ? 'bg-red-500 text-white shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <AlertCircle className="w-4 h-4" />
              Активные
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                mode === 'active' ? 'bg-white/20' : 'bg-background'
              }`}>
                {activeCount}
              </span>
            </button>
            <button
              onClick={() => setMode('history')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${
                mode === 'history'
                  ? 'bg-amber-500 text-white shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <History className="w-4 h-4" />
              Вся история
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                mode === 'history' ? 'bg-white/20' : 'bg-background'
              }`}>
                {historyCount}
              </span>
            </button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
