'use client'

import { useMemo, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import {
  Brain, Lightbulb, AlertCircle, BookOpen, Target, Zap, CheckCircle2, XCircle,
  ChevronDown, ChevronUp, Sparkles, TrendingUp, ChevronsDownUp, ChevronsUpDown
} from 'lucide-react'
import { GENERAL_STRATEGY, SECTIONS_ANALYSIS, PURE_MEMORY_TIPS, type LogicBlock } from '@/lib/analysis-data'
import { SECTIONS, ALL_TICKETS as TICKETS } from '@/lib/tickets-data'
import { useCollapseState } from '@/lib/collapse-state'

export function AnalysisView() {
  const [activeSection, setActiveSection] = useState<number | 'general' | 'memory'>('general')
  // Сворачиваемые блоки логики (по id), по умолчанию закрыты, состояние запоминается
  const blocks = useCollapseState('analysis-blocks')

  // Все id блоков в текущем разделе (для кнопки "развернуть все")
  const currentBlockIds = useMemo(() => {
    if (activeSection === 'general') return GENERAL_STRATEGY.map(b => b.id)
    if (activeSection === 'memory') return []
    const sa = SECTIONS_ANALYSIS.find(s => s.sectionId === activeSection)
    return sa ? sa.blocks.map(b => b.id) : []
  }, [activeSection])

  const toggleBlock = (id: string) => blocks.toggle(id)

  const renderBlock = (block: LogicBlock) => {
    const isExpanded = blocks.isOpen(block.id)
    return (
      <Card key={block.id} className="overflow-hidden">
        <CardHeader className="pb-3 cursor-pointer" onClick={() => toggleBlock(block.id)}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <CardTitle className="text-base leading-snug">{block.title}</CardTitle>
                {block.isPureMemory && (
                  <Badge variant="outline" className="text-orange-600 border-orange-300 bg-orange-50">
                    <AlertCircle className="w-3 h-3 mr-1" />
                    Запоминание
                  </Badge>
                )}
              </div>
              <CardDescription className="text-sm">{block.pattern}</CardDescription>
            </div>
            <Button variant="ghost" size="sm" className="flex-shrink-0">
              {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </Button>
          </div>
        </CardHeader>
        {isExpanded && (
          <CardContent className="pt-0 space-y-4">
            <Separator />
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-wide mb-1 flex items-center gap-1">
                <Brain className="w-3 h-3" /> Объяснение
              </div>
              <div className="text-sm leading-relaxed">{block.explanation}</div>
            </div>
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 rounded-lg">
              <div className="text-xs text-emerald-700 dark:text-emerald-300 uppercase tracking-wide mb-1 flex items-center gap-1">
                <Target className="w-3 h-3" /> Как отвечать
              </div>
              <div className="text-sm text-emerald-900 dark:text-emerald-100 font-medium">{block.howToAnswer}</div>
            </div>
            {block.isPureMemory && block.memoryTip && (
              <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg">
                <div className="text-xs text-amber-700 dark:text-amber-300 uppercase tracking-wide mb-1 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> Совет по запоминанию
                </div>
                <div className="text-sm text-amber-900 dark:text-amber-100">{block.memoryTip}</div>
              </div>
            )}
            {block.exampleTickets.length > 0 && (
              <div>
                <div className="text-xs text-muted-foreground uppercase tracking-wide mb-2">Примеры билетов</div>
                <div className="flex flex-wrap gap-1.5">
                  {block.exampleTickets.map(id => {
                    const t = TICKETS.find(x => x.id === id)
                    if (!t) return null
                    return (
                      <Badge key={id} variant="secondary" className="text-[11px] py-1 px-2 cursor-default">
                        <span className="font-mono">{id}</span>
                        <span className="ml-1 text-muted-foreground">·</span>
                        <span className="ml-1 truncate max-w-[280px]">{t.question.slice(0, 60)}{t.question.length > 60 ? '...' : ''}</span>
                      </Badge>
                    )
                  })}
                </div>
              </div>
            )}
          </CardContent>
        )}
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      {/* Intro */}
      <Card className="bg-gradient-to-br from-amber-50 to-yellow-50 dark:from-amber-950/30 dark:to-yellow-950/30 border-amber-200 dark:border-amber-900">
        <CardContent className="pt-6">
          <div className="flex items-start gap-3">
            <div className="bg-amber-500 text-white rounded-full p-2 flex-shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-amber-900 dark:text-amber-100 mb-1">Зачем нужен этот раздел</h3>
              <p className="text-sm text-amber-800 dark:text-amber-200 leading-relaxed">
                Понимание логики билетов важнее зубрёжки. Здесь разобраны шаблоны вопросов,
                паттерны ответов и стратегии для самых сложных/нелогичных билетов. Если логически объяснить нельзя —
                помечено значком <Badge variant="outline" className="text-orange-600 border-orange-300 bg-orange-50 mx-1">Запоминание</Badge>
                и дан мнемонический совет. Сворачивай блоки, которые уже понял — положение запоминается.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Статистика по разделам */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {SECTIONS.map(s => {
          const inBase = TICKETS.filter(t => t.section === s.id).length
          const percent = Math.round((inBase / s.total) * 100)
          return (
            <Card key={s.id} className="cursor-pointer hover:border-primary transition-colors" onClick={() => setActiveSection(s.id)}>
              <CardContent className="pt-4 pb-4">
                <div className="flex items-center gap-2 mb-1">
                  <div className={`w-2 h-2 rounded-full ${s.color}`} />
                  <span className="text-xs text-muted-foreground">Раздел {s.id}</span>
                </div>
                <div className="font-semibold text-sm leading-tight mb-2">{s.short}</div>
                <div className="text-xs text-muted-foreground">
                  В базе: <strong className="text-foreground">{inBase}</strong> / {s.total}
                </div>
                <div className="text-[10px] text-muted-foreground mt-1">{percent}% покрыто</div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Навигация */}
      <div className="flex flex-wrap gap-2">
        <Button
          variant={activeSection === 'general' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setActiveSection('general')}
        >
          <Zap className="w-4 h-4 mr-1" />
          Общие стратегии ({GENERAL_STRATEGY.length})
        </Button>
        {SECTIONS.map(s => (
          <Button
            key={s.id}
            variant={activeSection === s.id ? 'default' : 'outline'}
            size="sm"
            onClick={() => setActiveSection(s.id)}
          >
            Раздел {s.id}: {s.short}
          </Button>
        ))}
        <Button
          variant={activeSection === 'memory' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setActiveSection('memory')}
        >
          <AlertCircle className="w-4 h-4 mr-1" />
          Только запоминание ({PURE_MEMORY_TIPS.length})
        </Button>
      </div>

      {/* Кнопки свернуть/развернуть все (не для раздела "только запоминание" — там карточки) */}
      {activeSection !== 'memory' && currentBlockIds.length > 0 && (
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <Badge variant="outline">
            Открыто блоков: {currentBlockIds.filter(id => blocks.isOpen(id)).length}/{currentBlockIds.length}
          </Badge>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => blocks.openAll(currentBlockIds)}>
              <ChevronsUpDown className="w-3.5 h-3.5 mr-1" />
              Развернуть все
            </Button>
            <Button variant="outline" size="sm" onClick={() => currentBlockIds.forEach(id => blocks.close(id))}>
              <ChevronsDownUp className="w-3.5 h-3.5 mr-1" />
              Свернуть все
            </Button>
          </div>
        </div>
      )}

      {/* Содержимое */}
      {activeSection === 'general' && (
        <div className="space-y-4">
          <div className="text-sm text-muted-foreground">
            Общие стратегии, применимые ко всем разделам теста 1С:Профессионал.
          </div>
          {GENERAL_STRATEGY.map(renderBlock)}
        </div>
      )}

      {typeof activeSection === 'number' && (
        <div className="space-y-4">
          {SECTIONS_ANALYSIS.filter(sa => sa.sectionId === activeSection).map(sa => (
            <div key={sa.sectionId} className="space-y-4">
              <Card className="bg-muted/30">
                <CardContent className="pt-6">
                  <div className="flex items-start gap-3">
                    <BookOpen className="w-5 h-5 text-muted-foreground flex-shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold mb-1">{sa.title}</div>
                      <div className="text-sm text-muted-foreground leading-relaxed">{sa.bigIdea}</div>
                    </div>
                  </div>
                </CardContent>
              </Card>
              {sa.blocks.map(renderBlock)}
            </div>
          ))}
        </div>
      )}

      {activeSection === 'memory' && (
        <div className="space-y-4">
          <Card className="bg-orange-50 dark:bg-orange-950/30 border-orange-200 dark:border-orange-900">
            <CardContent className="pt-6">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-orange-500 flex-shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-orange-900 dark:text-orange-100 mb-1">Только запоминание</h3>
                  <p className="text-sm text-orange-800 dark:text-orange-200 leading-relaxed">
                    Эти билеты нельзя объяснить логически — они основаны на специфике реализации 1С или требуют
                    знания точных цифр/формул. Просто выучи их.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {PURE_MEMORY_TIPS.map(tip => {
              const t = TICKETS.find(x => x.id === tip.ticketId)
              return (
                <Card key={tip.ticketId}>
                  <CardHeader className="pb-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="font-mono">{tip.ticketId}</Badge>
                      {t && <Badge variant="secondary">Раздел {t.section}</Badge>}
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {t && (
                      <div className="text-sm font-medium leading-snug">{t.question}</div>
                    )}
                    <div className="text-xs p-2 bg-amber-50 dark:bg-amber-950/30 rounded border border-amber-200 dark:border-amber-900">
                      <span className="text-amber-700 dark:text-amber-300 font-medium">Совет: </span>
                      <span className="text-amber-900 dark:text-amber-100">{tip.tip}</span>
                    </div>
                    {t && (
                      <div className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                        ✓ {t.answer}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

