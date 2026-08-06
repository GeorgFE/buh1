'use client'
import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardFooter } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { CheckCircle2, XCircle, Brain, Sparkles, ChevronRight, AlertCircle, Trophy } from 'lucide-react'
import { ALL_TICKETS as TICKETS, SECTIONS } from '@/lib/tickets-data'
import { getShuffledOptions, type QuestionOption } from '@/lib/distractors'
import { loadMistakes, removeMistake } from '@/lib/mistakes'
import { useProgressSync } from '@/hooks/use-progress-sync'
import { TicketImage } from '@/components/ticket-image'
import { Highlight } from '@/lib/highlight'
import { loadSettings } from '@/lib/sync-data'

export function MistakesView() {
  const [highlightEnabled, setHighlightEnabled] = useState<boolean>(true)
  useEffect(() => { setHighlightEnabled(loadSettings().highlightKeywords ?? true) }, [])
  const [mistakeIds, setMistakeIds] = useState<string[]>(() => { if (typeof window === 'undefined') return []; return loadMistakes() })
  const [currentIndex, setCurrentIndex] = useState(0)
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null)
  const [showResult, setShowResult] = useState(false)
  const [currentOptions, setCurrentOptions] = useState<QuestionOption[]>([])
  const [lastWasCorrect, setLastWasCorrect] = useState<boolean | null>(null)
  const [sessionStats, setSessionStats] = useState({ studied: 0, correct: 0, removed: 0 })
  // Подписка на изменения ошибок в других вкладках/компонентах.
  const tick = useProgressSync()
  useEffect(() => {
    setMistakeIds(loadMistakes())
  }, [tick])

  const loadOptions = (ticket: typeof currentTicket) => {
    if (!ticket) return
    setCurrentOptions(getShuffledOptions(ticket))
    setSelectedAnswer(null); setShowResult(false); setLastWasCorrect(null)
  }

  // При смене списка ошибок — загружаем первый
  const mistakeTickets = useMemo(() => TICKETS.filter(t => mistakeIds.includes(t.id)), [mistakeIds])
  const currentTicket = mistakeTickets[currentIndex]
  if (mistakeTickets.length > 0 && !currentTicket) { setCurrentIndex(0) }

  const handleAnswer = (optionIndex: number) => {
    if (showResult || !currentOptions[optionIndex] || !currentTicket) return
    setSelectedAnswer(optionIndex); setShowResult(true)
    const isCorrect = currentOptions[optionIndex].isCorrect; setLastWasCorrect(isCorrect)
    setSessionStats({ studied: sessionStats.studied + 1, correct: sessionStats.correct + (isCorrect ? 1 : 0), removed: sessionStats.removed + (isCorrect ? 1 : 0) })
    if (isCorrect) { const u = removeMistake(currentTicket.id); setMistakeIds([...u]); if (currentIndex >= u.length && u.length > 0) setCurrentIndex(u.length - 1) }
  }

  const goToNext = () => {
    if (mistakeTickets.length === 0) return
    const i = currentIndex < mistakeTickets.length - 1 ? currentIndex + 1 : 0
    const t = mistakeTickets[i]
    if (t) { loadOptions(t); setCurrentIndex(i) }
  }
  const goToPrev = () => { if (currentIndex === 0) return; const t = mistakeTickets[currentIndex - 1]; if (t) { loadOptions(t); setCurrentIndex(currentIndex - 1) } }

  if (mistakeTickets.length === 0) return (
    <Card className="bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/20 border-emerald-200 dark:border-emerald-900 border-2 overflow-hidden relative">
      <div className="absolute inset-0 opacity-30 pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle at 20% 30%, rgba(16,185,129,0.2) 0%, transparent 40%), radial-gradient(circle at 80% 70%, rgba(20,184,166,0.2) 0%, transparent 40%)' }} />
      <CardContent className="pt-8 pb-8 relative">
        <div className="text-center space-y-4">
          <div className="relative inline-block">
            <div className="absolute inset-0 bg-emerald-400/30 blur-2xl rounded-full" />
            <div className="relative bg-emerald-500 text-white rounded-full p-3 inline-flex">
              <Trophy className="w-7 h-7" />
            </div>
          </div>
          <div className="space-y-2">
            <h3 className="text-xl font-semibold text-emerald-900 dark:text-emerald-100">🎉 Все ошибки исправлены!</h3>
            <p className="text-sm text-emerald-800 dark:text-emerald-200 max-w-md mx-auto leading-relaxed">
              Когда вы ответите неправильно в Тесте, Квизе или Экзамене, билет автоматически попадёт сюда для отработки.
            </p>
          </div>
          {sessionStats.removed > 0 && (
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-sm font-medium">
              <CheckCircle2 className="w-4 h-4" />
              За сессию исправлено: <strong>{sessionStats.removed}</strong> ошибок
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )

  return (
    <div className="space-y-6">
      <Card className="bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900"><CardContent className="pt-6">
        <div className="flex items-start gap-3"><div className="bg-red-500 text-white rounded-full p-2 flex-shrink-0"><AlertCircle className="w-5 h-5" /></div>
        <div className="flex-1"><h3 className="font-semibold text-red-900 dark:text-red-100 mb-1">Работа над ошибками ({mistakeTickets.length})</h3>
        <p className="text-sm text-red-800 dark:text-red-200">Ответьте правильно — и билет исчезнет из списка.</p>
        {sessionStats.studied > 0 && <div className="flex gap-4 mt-3 text-sm"><span className="text-muted-foreground">Изучено: <strong>{sessionStats.studied}</strong></span><span className="text-emerald-600">Верно: <strong>{sessionStats.correct}</strong></span><span className="text-emerald-600">Исправлено: <strong>{sessionStats.removed}</strong></span></div>}</div></div>
      </CardContent></Card>

      <Card className="border-2 border-red-200 dark:border-red-900">
        <CardHeader className="pb-3"><div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2"><Badge className={SECTIONS.find(s => s.id === currentTicket.section)?.color}>Раздел {currentTicket.section}</Badge><Badge variant="outline">{currentTicket.id}</Badge></div>
          <span className="text-xs text-muted-foreground">{currentIndex + 1} / {mistakeTickets.length}</span></div></CardHeader>
        <CardContent className="space-y-4">
          <div><div className="text-xs text-muted-foreground uppercase tracking-wide mb-2">Вопрос</div><div className="text-lg leading-relaxed"><Highlight text={currentTicket.question} enabled={highlightEnabled} /></div></div>
          {currentTicket.images && currentTicket.images.length > 0 && (
            <TicketImage images={currentTicket.images} caption="Скриншот из 1С:Бухгалтерия 8 ред. 3.0" />
          )}
          <Separator />
          <div className="space-y-2"><div className="text-xs text-muted-foreground uppercase tracking-wide mb-2">Выберите правильный ответ:</div>
          {currentOptions.map((option, idx) => {
            const isSelected = selectedAnswer === idx; const showCorrect = showResult && option.isCorrect; const showWrong = showResult && isSelected && !option.isCorrect
            let cls = 'border-2 text-left transition-all '
            if (!showResult) cls += 'hover:border-primary hover:bg-primary/5 '; else if (showCorrect) cls += 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 '; else if (showWrong) cls += 'border-red-500 bg-red-50 dark:bg-red-950/30 '; else cls += 'border-border opacity-60 '
            return <button key={idx} onClick={() => handleAnswer(idx)} disabled={showResult} className={`w-full p-3 rounded-lg ${cls} flex items-start gap-3`}>
              <span className={`flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-sm font-bold ${showCorrect ? 'bg-emerald-500 text-white' : showWrong ? 'bg-red-500 text-white' : 'bg-muted text-muted-foreground'}`}>{showCorrect ? <CheckCircle2 className="w-4 h-4" /> : showWrong ? <XCircle className="w-4 h-4" /> : String.fromCharCode(65 + idx)}</span>
              <span className="text-sm leading-relaxed flex-1 pt-0.5"><Highlight text={option.text} enabled={highlightEnabled} /></span></button>
          })}</div>
          {showResult && <div className="space-y-3"><Separator />
            <div className={`p-3 rounded-lg border-2 ${lastWasCorrect ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30' : 'border-red-300 bg-red-50 dark:bg-red-950/30'}`}><div className={`text-sm font-medium ${lastWasCorrect ? 'text-emerald-700' : 'text-red-700'}`}>{lastWasCorrect ? '✅ Верно! Билет удалён из ошибок.' : '❌ Снова неправильно! Билет останется.'}</div></div>
            {currentTicket.logic && <div><div className="text-xs text-violet-600 uppercase tracking-wide mb-1 font-medium flex items-center gap-1"><Brain className="w-3 h-3" />Логика</div><div className="text-sm text-muted-foreground leading-relaxed"><Highlight text={currentTicket.logic} enabled={highlightEnabled} /></div></div>}
            {currentTicket.mnemonic && <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg"><div className="text-xs text-amber-700 uppercase tracking-wide mb-1 font-medium flex items-center gap-1"><Sparkles className="w-3 h-3" />Мнемоника</div><div className="text-sm text-amber-900 dark:text-amber-100"><Highlight text={currentTicket.mnemonic} enabled={highlightEnabled} /></div></div>}
          </div>}
        </CardContent>
        <CardFooter className="flex justify-between items-center w-full pt-3 border-t">
          <Button variant="outline" size="sm" onClick={goToPrev} disabled={currentIndex === 0}>Назад</Button>
          <div className="text-xs text-muted-foreground">{showResult ? 'Нажми "Далее"' : 'Выбери вариант ответа'}</div>
          <Button variant={showResult ? 'default' : 'outline'} size="sm" onClick={goToNext} disabled={!showResult}>Далее <ChevronRight className="w-4 h-4 ml-1" /></Button>
        </CardFooter>
      </Card>
    </div>
  )
}

