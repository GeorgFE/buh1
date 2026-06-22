'use client'

import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { TUTORIALS } from '@/lib/tutorials-data'
import { ALL_TICKETS as TICKETS, SECTIONS } from '@/lib/tickets-data'
import { useCollapseState } from '@/lib/collapse-state'
import {
  ChevronDown,
  ChevronRight,
  Network,
  ChevronsDownUp,
  ChevronsUpDown,
  CheckCircle2,
  AlertTriangle,
  Lightbulb,
  BookOpen,
  Zap,
  FolderTree,
} from 'lucide-react'

// Цвета разделов — для индикатора-точки слева
const dotColors: Record<number, string> = {
  1: 'bg-rose-500', 2: 'bg-amber-500', 3: 'bg-emerald-500', 4: 'bg-sky-500',
  5: 'bg-violet-500', 6: 'bg-pink-500', 7: 'bg-teal-500', 8: 'bg-orange-500',
  9: 'bg-indigo-500', 10: 'bg-fuchsia-500', 11: 'bg-red-500', 12: 'bg-lime-600',
  13: 'bg-cyan-600', 14: 'bg-slate-600',
}

// Цвета акцента для заголовков разделов
const sectionAccent: Record<number, string> = {
  1: 'text-rose-700 dark:text-rose-300',
  2: 'text-amber-700 dark:text-amber-300',
  3: 'text-emerald-700 dark:text-emerald-300',
  4: 'text-sky-700 dark:text-sky-300',
  5: 'text-violet-700 dark:text-violet-300',
  6: 'text-pink-700 dark:text-pink-300',
  7: 'text-teal-700 dark:text-teal-300',
  8: 'text-orange-700 dark:text-orange-300',
  9: 'text-indigo-700 dark:text-indigo-300',
  10: 'text-fuchsia-700 dark:text-fuchsia-300',
  11: 'text-red-700 dark:text-red-300',
  12: 'text-lime-700 dark:text-lime-300',
  13: 'text-cyan-700 dark:text-cyan-300',
  14: 'text-slate-700 dark:text-slate-300',
}

const borderAccent: Record<number, string> = {
  1: 'border-rose-300 dark:border-rose-800',
  2: 'border-amber-300 dark:border-amber-800',
  3: 'border-emerald-300 dark:border-emerald-800',
  4: 'border-sky-300 dark:border-sky-800',
  5: 'border-violet-300 dark:border-violet-800',
  6: 'border-pink-300 dark:border-pink-800',
  7: 'border-teal-300 dark:border-teal-800',
  8: 'border-orange-300 dark:border-orange-800',
  9: 'border-indigo-300 dark:border-indigo-800',
  10: 'border-fuchsia-300 dark:border-fuchsia-800',
  11: 'border-red-300 dark:border-red-800',
  12: 'border-lime-300 dark:border-lime-800',
  13: 'border-cyan-300 dark:border-cyan-800',
  14: 'border-slate-300 dark:border-slate-800',
}

export function BigDiagram() {
  const sections = useCollapseState('bigdiagram-sections')
  const topics = useCollapseState('bigdiagram-topics')

  const totalTopics = TUTORIALS.reduce((a, t) => a + t.topics.length, 0)
  const totalMustRemember = TUTORIALS.reduce((a, t) => a + t.mustRemember.length, 0)
  const totalTickets = TICKETS.length
  const allSectionIds = TUTORIALS.map(t => `s-${t.sectionId}`)

  return (
    <div className="space-y-6">
      {/* Intro */}
      <Card className="bg-gradient-to-br from-violet-50 to-fuchsia-50 dark:from-violet-950/30 dark:to-fuchsia-950/30 border-violet-200 dark:border-violet-900">
        <CardContent className="pt-6">
          <div className="flex items-start gap-3">
            <div className="bg-violet-500 text-white rounded-full p-2 flex-shrink-0">
              <Network className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <h3 className="font-semibold text-violet-900 dark:text-violet-100 mb-1">
                Большая диаграмма всех разделов и тем
              </h3>
              <p className="text-sm text-violet-800 dark:text-violet-200 leading-relaxed">
                Единое дерево всего экзамена. Кликни на раздел — развернутся его темы.
                Кликни на тему — увидишь ключевые тезисы и частые ошибки. Состояние тоглов
                <strong> запоминается</strong> в браузере: сверни то, что уже выучил,
                и визуально ориентируйся по названиям.
              </p>
              <div className="flex flex-wrap gap-2 mt-3">
                <Badge variant="secondary">14 разделов</Badge>
                <Badge variant="secondary">{totalTopics} тем</Badge>
                <Badge variant="secondary">{totalTickets} билетов</Badge>
                <Badge variant="secondary">{totalMustRemember} обязательных фактов</Badge>
                <Badge variant="outline" className="ml-auto">
                  Открыто разделов: {sections.openCount}/14
                </Badge>
              </div>
              <div className="flex gap-2 mt-3">
                <Button variant="outline" size="sm" onClick={() => sections.openAll(allSectionIds)}>
                  <ChevronsUpDown className="w-3.5 h-3.5 mr-1" />
                  Развернуть все разделы
                </Button>
                <Button variant="outline" size="sm" onClick={() => sections.closeAll()}>
                  <ChevronsDownUp className="w-3.5 h-3.5 mr-1" />
                  Свернуть все
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Дерево */}
      <Card className="overflow-hidden">
        <CardContent className="pt-6 pb-4">
          {/* Корень дерева */}
          <div className="flex items-center gap-2 mb-4 pb-3 border-b">
            <div className="bg-indigo-600 text-white rounded-lg p-1.5">
              <FolderTree className="w-5 h-5" />
            </div>
            <div>
              <div className="font-semibold text-base">1С: Бухгалтерия 8 — Профессионал</div>
              <div className="text-xs text-muted-foreground">Корень · 14 разделов · {totalTopics} тем</div>
            </div>
          </div>

          {/* Разделы — ветви дерева */}
          <div className="space-y-1">
            {TUTORIALS.map(tutorial => {
              const sid = `s-${tutorial.sectionId}`
              const isSectionOpen = sections.isOpen(sid)
              const section = SECTIONS.find(s => s.id === tutorial.sectionId)
              const ticketCount = TICKETS.filter(t => t.section === tutorial.sectionId).length
              const accentColor = sectionAccent[tutorial.sectionId] || 'text-foreground'
              const borderColor = borderAccent[tutorial.sectionId] || 'border-border'
              const dotColor = dotColors[tutorial.sectionId] || 'bg-gray-500'
              const allTopicIds = tutorial.topics.map((_, idx) => `t-${tutorial.sectionId}-${idx}`)

              return (
                <div key={tutorial.sectionId} className={`rounded-lg border ${borderColor} bg-card overflow-hidden`}>
                  {/* Заголовок раздела — тогл */}
                  <button
                    type="button"
                    onClick={() => sections.toggle(sid)}
                    className="w-full px-3 py-2.5 flex items-center gap-2 hover:bg-accent/40 transition-colors text-left cursor-pointer"
                  >
                    {/* Стрелка-тогл */}
                    <span className={`flex-shrink-0 ${isSectionOpen ? 'rotate-0' : 'rotate-0'}`}>
                      {isSectionOpen
                        ? <ChevronDown className={`w-4 h-4 ${accentColor}`} />
                        : <ChevronRight className={`w-4 h-4 ${accentColor}`} />}
                    </span>
                    {/* Цветовая точка-индикатор */}
                    <span className={`w-2.5 h-2.5 rounded-full ${dotColor} flex-shrink-0`} />
                    {/* Номер раздела */}
                    <span className="font-mono text-xs text-muted-foreground flex-shrink-0">
                      {String(tutorial.sectionId).padStart(2, '0')}
                    </span>
                    {/* Название раздела */}
                    <span className={`font-semibold ${accentColor} flex-shrink-0`}>
                      {tutorial.shortTitle}
                    </span>
                    {/* Бейджи */}
                    <div className="flex items-center gap-1 flex-wrap ml-auto">
                      <Badge variant="outline" className="text-[10px] h-5">
                        <BookOpen className="w-2.5 h-2.5 mr-0.5" />
                        {tutorial.topics.length}
                      </Badge>
                      <Badge variant="outline" className="text-[10px] h-5">
                        {ticketCount}/{section?.total}
                      </Badge>
                      <Badge variant="outline" className="text-[10px] h-5">
                        <Zap className="w-2.5 h-2.5 mr-0.5" />
                        {tutorial.mustRemember.length}
                      </Badge>
                    </div>
                  </button>

                  {/* Содержимое раздела — только если развёрнут */}
                  {isSectionOpen && (
                    <div className="px-3 pb-3 pt-1 space-y-3 bg-muted/20">
                      {/* Главная идея */}
                      <div className="flex items-start gap-2 p-2 rounded bg-indigo-50/60 dark:bg-indigo-950/20 border border-indigo-200/50 dark:border-indigo-900/50">
                        <Lightbulb className="w-3.5 h-3.5 text-indigo-500 flex-shrink-0 mt-0.5" />
                        <div>
                          <div className="text-[10px] font-medium text-indigo-700 dark:text-indigo-300 uppercase tracking-wide">
                            Главная идея раздела
                          </div>
                          <div className="text-xs leading-relaxed mt-0.5">{tutorial.bigIdea}</div>
                        </div>
                      </div>

                      {/* Полное название раздела */}
                      <div className="text-[11px] text-muted-foreground">
                        <strong>Полное название:</strong> {tutorial.title}
                      </div>

                      {/* Темы — ветви второго уровня */}
                      <div className="space-y-1 ml-2 pl-3 border-l-2 border-dashed border-current/15">
                        <div className="flex items-center justify-between mb-1">
                          <div className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide flex items-center gap-1">
                            <BookOpen className="w-3 h-3" />
                            Темы ({tutorial.topics.length})
                          </div>
                          <div className="flex gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 text-[10px] px-2"
                              onClick={() => topics.openAll(allTopicIds)}
                            >
                              <ChevronsUpDown className="w-3 h-3 mr-1" />
                              Все
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 text-[10px] px-2"
                              onClick={() => allTopicIds.forEach(id => topics.close(id))}
                            >
                              <ChevronsDownUp className="w-3 h-3 mr-1" />
                              Свернуть
                            </Button>
                          </div>
                        </div>

                        {tutorial.topics.map((topic, idx) => {
                          const tid = `t-${tutorial.sectionId}-${idx}`
                          const isTopicOpen = topics.isOpen(tid)
                          return (
                            <div key={idx} className="rounded border border-current/10 bg-background/50 overflow-hidden">
                              {/* Заголовок темы — тогл */}
                              <button
                                type="button"
                                onClick={() => topics.toggle(tid)}
                                className="w-full px-2.5 py-2 flex items-start gap-2 hover:bg-accent/30 transition-colors text-left cursor-pointer"
                              >
                                <span className="flex-shrink-0 mt-0.5">
                                  {isTopicOpen
                                    ? <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
                                    : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />}
                                </span>
                                <div className="flex-1 min-w-0">
                                  <div className="text-sm font-medium leading-snug">
                                    <span className="text-muted-foreground font-mono text-xs mr-1">{idx + 1}.</span>
                                    {topic.title}
                                  </div>
                                  {!isTopicOpen && (
                                    <div className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                                      {topic.description}
                                    </div>
                                  )}
                                </div>
                                <div className="flex items-center gap-1 flex-shrink-0">
                                  <Badge variant="outline" className="text-[9px] h-4 px-1">
                                    {topic.keyPoints.length}✓
                                  </Badge>
                                  {topic.commonMistakes.length > 0 && (
                                    <Badge variant="outline" className="text-[9px] h-4 px-1 text-red-600 border-red-300">
                                      {topic.commonMistakes.length}✗
                                    </Badge>
                                  )}
                                </div>
                              </button>

                              {/* Содержимое темы — только если развёрнута */}
                              {isTopicOpen && (
                                <div className="px-2.5 pb-2.5 pt-1 space-y-2 border-t border-current/10 bg-muted/10">
                                  <div className="text-[11px] text-muted-foreground italic leading-relaxed">
                                    {topic.description}
                                  </div>

                                  {/* Ключевые тезисы */}
                                  <div>
                                    <div className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300 uppercase tracking-wide mb-1 flex items-center gap-1">
                                      <CheckCircle2 className="w-3 h-3" />
                                      Ключевые тезисы
                                    </div>
                                    <ul className="space-y-0.5 ml-1">
                                      {topic.keyPoints.map((p, i) => (
                                        <li key={i} className="text-[11px] flex items-start gap-1.5 leading-snug">
                                          <span className="text-emerald-500 font-bold flex-shrink-0">✓</span>
                                          <span>{p}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  </div>

                                  {/* Частые ошибки */}
                                  {topic.commonMistakes.length > 0 && (
                                    <div className="p-2 bg-red-50/60 dark:bg-red-950/20 rounded border border-red-200/50 dark:border-red-900/50">
                                      <div className="text-[10px] font-medium text-red-700 dark:text-red-300 uppercase tracking-wide mb-1 flex items-center gap-1">
                                        <AlertTriangle className="w-3 h-3" />
                                        Частые ошибки
                                      </div>
                                      <ul className="space-y-0.5 ml-1">
                                        {topic.commonMistakes.map((m, i) => (
                                          <li key={i} className="text-[11px] text-red-800 dark:text-red-200 flex items-start gap-1.5 leading-snug">
                                            <span className="text-red-500 font-bold flex-shrink-0">✗</span>
                                            <span>{m}</span>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>

                      {/* Обязательные факты */}
                      <div className="p-2.5 rounded bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-900/50">
                        <div className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300 uppercase tracking-wide mb-1 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          Обязательно запомнить ({tutorial.mustRemember.length})
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {tutorial.mustRemember.map((item, i) => (
                            <span
                              key={i}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100/80 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200/50 dark:border-emerald-800/50"
                            >
                              {item}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {/* Подвал дерева */}
          <div className="mt-4 pt-3 border-t text-center text-[11px] text-muted-foreground">
            🌳 Дерево из {TUTORIALS.length} разделов · {totalTopics} тем · {totalTickets} билетов · {totalMustRemember} фактов
            <br />
            <span className="text-[10px]">
              Состояние тоглов сохраняется в localStorage и восстанавливается при перезагрузке
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

