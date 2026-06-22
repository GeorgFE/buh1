'use client'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { TUTORIALS } from '@/lib/tutorials-data'
import { ALL_TICKETS as TICKETS, SECTIONS } from '@/lib/tickets-data'
import { useCollapseState } from '@/lib/collapse-state'
import { ChevronDown, ChevronUp, ChevronsDownUp, ChevronsUpDown, BookOpen } from 'lucide-react'

const sectionColors: Record<number, string> = { 1:'border-rose-300 bg-rose-50 dark:bg-rose-950/20', 2:'border-amber-300 bg-amber-50 dark:bg-amber-950/20', 3:'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/20', 4:'border-sky-300 bg-sky-50 dark:bg-sky-950/20', 5:'border-violet-300 bg-violet-50 dark:bg-violet-950/20', 6:'border-pink-300 bg-pink-50 dark:bg-pink-950/20', 7:'border-teal-300 bg-teal-50 dark:bg-teal-950/20', 8:'border-orange-300 bg-orange-50 dark:bg-orange-950/20', 9:'border-indigo-300 bg-indigo-50 dark:bg-indigo-950/20', 10:'border-fuchsia-300 bg-fuchsia-50 dark:bg-fuchsia-950/20', 11:'border-red-300 bg-red-50 dark:bg-red-950/20', 12:'border-lime-300 bg-lime-50 dark:bg-lime-950/20', 13:'border-cyan-300 bg-cyan-50 dark:bg-cyan-950/20', 14:'border-slate-300 bg-slate-50 dark:bg-slate-950/20' }
const headerColors: Record<number, string> = { 1:'bg-rose-500', 2:'bg-amber-500', 3:'bg-emerald-500', 4:'bg-sky-500', 5:'bg-violet-500', 6:'bg-pink-500', 7:'bg-teal-500', 8:'bg-orange-500', 9:'bg-indigo-500', 10:'bg-fuchsia-500', 11:'bg-red-500', 12:'bg-lime-600', 13:'bg-cyan-600', 14:'bg-slate-600' }

export function TopicsDiagram() {
  const totalTopics = TUTORIALS.reduce((a, t) => a + t.topics.length, 0)
  const totalTickets = TICKETS.length
  const totalMustRemember = TUTORIALS.reduce((a, t) => a + t.mustRemember.length, 0)

  // Сворачиваемые разделы (по умолчанию все закрыты)
  const sections = useCollapseState('topics-sections')
  // Сворачиваемые темы внутри раздела (id: sectionId-topicIdx)
  const topics = useCollapseState('topics-topics')

  const allSectionIds = TUTORIALS.map(t => `s-${t.sectionId}`)

  return (
    <div className="space-y-6">
      <Card className="bg-indigo-50 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-900">
        <CardContent className="pt-6">
          <h3 className="font-semibold text-indigo-900 dark:text-indigo-100 mb-2">📊 Карта всех разделов и тем</h3>
          <p className="text-sm text-indigo-800 dark:text-indigo-200">
            Кликни на заголовок раздела, чтобы развернуть его темы. Кликни на тему — чтобы увидеть детали.
            Состояние сворачивания <strong>запоминается</strong> — если ты уже выучил раздел, оставь его свёрнутым и ориентируйся по названию.
          </p>
          <div className="flex flex-wrap gap-2 mt-3">
            <Badge variant="secondary">14 разделов</Badge>
            <Badge variant="secondary">{totalTopics} тем</Badge>
            <Badge variant="secondary">{totalTickets} билетов</Badge>
            <Badge variant="secondary">{totalMustRemember} фактов</Badge>
            <Badge variant="outline" className="ml-auto">
              Открыто разделов: {sections.openCount}/14
            </Badge>
          </div>
          <div className="flex gap-2 mt-3">
            <Button variant="outline" size="sm" onClick={() => sections.openAll(allSectionIds)}>
              <ChevronsUpDown className="w-3.5 h-3.5 mr-1" />
              Развернуть все
            </Button>
            <Button variant="outline" size="sm" onClick={() => sections.closeAll()}>
              <ChevronsDownUp className="w-3.5 h-3.5 mr-1" />
              Свернуть все
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {TUTORIALS.map(tutorial => {
          const section = SECTIONS.find(s => s.id === tutorial.sectionId)
          const ticketCount = TICKETS.filter(t => t.section === tutorial.sectionId).length
          const colorClass = sectionColors[tutorial.sectionId] || 'border-gray-300 bg-gray-50'
          const headerClass = headerColors[tutorial.sectionId] || 'bg-gray-500'
          const sid = `s-${tutorial.sectionId}`
          const isSectionOpen = sections.isOpen(sid)
          return (
            <Card key={tutorial.sectionId} className={`border-2 ${colorClass} overflow-hidden`}>
              {/* Заголовок раздела — кликабельный */}
              <button
                type="button"
                onClick={() => sections.toggle(sid)}
                className={`${headerClass} text-white px-4 py-3 flex items-center justify-between gap-2 flex-wrap w-full text-left hover:brightness-110 transition-all cursor-pointer`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl font-bold font-mono opacity-75">{String(tutorial.sectionId).padStart(2, '0')}</span>
                  <div>
                    <div className="font-semibold text-base">{tutorial.shortTitle}</div>
                    <div className="text-xs opacity-90">{tutorial.title}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="bg-white/20 px-2 py-0.5 rounded">{tutorial.difficulty}</span>
                  <span className="bg-white/20 px-2 py-0.5 rounded">{tutorial.totalTime}</span>
                  <span className="bg-white/20 px-2 py-0.5 rounded">{ticketCount}/{section?.total} билетов</span>
                  <span className="bg-white/20 px-2 py-0.5 rounded">{tutorial.topics.length} тем</span>
                  <span className="ml-1 opacity-90">
                    {isSectionOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </span>
                </div>
              </button>

              {/* Главная идея — видна всегда, как подсказка для свёрнутого раздела */}
              <div className="px-4 py-2 bg-white/50 dark:bg-black/10 border-b border-current/10">
                <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-0.5">💡 Главная идея</div>
                <div className="text-xs leading-relaxed">{tutorial.bigIdea}</div>
              </div>

              {/* Содержимое раздела — только если развёрнут */}
              {isSectionOpen && (
                <div className="p-4 space-y-3">
                  <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2 flex items-center gap-1">
                    <BookOpen className="w-3 h-3" />
                    Темы ({tutorial.topics.length})
                  </div>
                  <div className="space-y-2">
                    {tutorial.topics.map((topic, idx) => {
                      const tid = `t-${tutorial.sectionId}-${idx}`
                      const isTopicOpen = topics.isOpen(tid)
                      return (
                        <div key={idx} className="rounded border border-current/10 bg-white/50 dark:bg-black/10 overflow-hidden">
                          <button
                            type="button"
                            onClick={() => topics.toggle(tid)}
                            className="w-full p-2.5 text-left hover:bg-current/5 transition-colors flex items-start justify-between gap-2 cursor-pointer"
                          >
                            <div className="flex-1">
                              <div className="text-sm font-medium">{idx + 1}. {topic.title}</div>
                              {!isTopicOpen && (
                                <div className="text-[10px] text-muted-foreground line-clamp-1 mt-0.5">{topic.description}</div>
                              )}
                            </div>
                            <div className="flex items-center gap-1 flex-shrink-0">
                              <Badge variant="outline" className="text-[9px] py-0 h-4">{topic.keyPoints.length} тезисов</Badge>
                              <Badge variant="outline" className="text-[9px] py-0 h-4 text-red-600 border-red-300">{topic.commonMistakes.length} ошибок</Badge>
                              {isTopicOpen ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />}
                            </div>
                          </button>
                          {isTopicOpen && (
                            <div className="px-2.5 pb-2.5 space-y-2 border-t border-current/10 pt-2">
                              <div className="text-[11px] text-muted-foreground leading-relaxed">{topic.description}</div>
                              <div>
                                <div className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300 uppercase tracking-wide mb-1">Ключевые тезисы</div>
                                <ul className="space-y-0.5">
                                  {topic.keyPoints.map((p, i) => (
                                    <li key={i} className="text-[11px] flex items-start gap-1.5">
                                      <span className="text-emerald-500 font-bold flex-shrink-0">✓</span>
                                      <span>{p}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                              <div className="p-2 bg-red-50/50 dark:bg-red-950/20 rounded border border-red-200/50">
                                <div className="text-[10px] font-medium text-red-700 dark:text-red-300 uppercase tracking-wide mb-1">Частые ошибки</div>
                                <ul className="space-y-0.5">
                                  {topic.commonMistakes.map((m, i) => (
                                    <li key={i} className="text-[11px] text-red-800 dark:text-red-200 flex items-start gap-1.5">
                                      <span className="text-red-500 font-bold flex-shrink-0">✗</span>
                                      <span>{m}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                  <div className="mt-3 p-2.5 rounded bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/50">
                    <div className="text-xs font-medium text-emerald-700 dark:text-emerald-300 uppercase tracking-wide mb-1">✅ Обязательно запомнить ({tutorial.mustRemember.length})</div>
                    <div className="flex flex-wrap gap-1">
                      {tutorial.mustRemember.map((item, i) => (
                        <span key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100/70 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-200">{item}</span>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </Card>
          )
        })}
      </div>
    </div>
  )
}

