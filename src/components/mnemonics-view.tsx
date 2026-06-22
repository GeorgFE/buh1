'use client'

import { useMemo, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Separator } from '@/components/ui/separator'
import { Search, Sparkles, Lightbulb, ArrowRight, Eye, EyeOff } from 'lucide-react'
import { MNEMONICS, MNEMONIC_CATEGORIES, type Mnemonic } from '@/lib/mnemonics-data'
import { ALL_TICKETS as TICKETS, SECTIONS } from '@/lib/tickets-data'

export function MnemonicsView() {
  const [search, setSearch] = useState('')
  const [activeCategory, setActiveCategory] = useState<string>('all')
  const [activeSection, setActiveSection] = useState<number | 'all'>('all')
  const [revealed, setRevealed] = useState<Set<string>>(new Set())

  const sectionCounts = useMemo(() => {
    const counts: Record<number, number> = {}
    for (const m of MNEMONICS) {
      if (!m.tickets) continue
      const sections = new Set<number>()
      for (const ticketId of m.tickets) { const ticket = TICKETS.find(t => t.id === ticketId); if (ticket) sections.add(ticket.section) }
      for (const s of sections) counts[s] = (counts[s] || 0) + 1
    }
    return counts
  }, [])

  const filtered = useMemo(() => {
    return MNEMONICS.filter(m => {
      if (activeCategory !== 'all' && m.category !== activeCategory) return false
      if (search.trim()) {
        const q = search.toLowerCase()
        if (!m.title.toLowerCase().includes(q) && !m.trigger.toLowerCase().includes(q) && !m.hook.toLowerCase().includes(q) && !m.explanation.toLowerCase().includes(q)) return false
      }
      if (activeSection !== 'all') {
        if (!m.tickets) return false
        const hasTicketInSection = m.tickets.some(ticketId => { const ticket = TICKETS.find(t => t.id === ticketId); return ticket?.section === activeSection })
        return hasTicketInSection
      }
      return true
    })
  }, [search, activeCategory, activeSection])

  const toggleReveal = (id: string) => {
    setRevealed(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  // Группировка по категориям для обзора
  const byCategory = useMemo(() => {
    const groups: Record<string, Mnemonic[]> = {}
    for (const m of MNEMONICS) {
      if (!groups[m.category]) groups[m.category] = []
      groups[m.category].push(m)
    }
    return groups
  }, [])

  return (
    <div className="space-y-6">
      {/* Intro */}
      <Card className="bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/30 border-amber-200 dark:border-amber-900">
        <CardContent className="pt-6">
          <div className="flex items-start gap-3">
            <div className="bg-amber-500 text-white rounded-full p-2 flex-shrink-0">
              <Lightbulb className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-amber-900 dark:text-amber-100 mb-1">Как пользоваться мнемотехниками</h3>
              <p className="text-sm text-amber-800 dark:text-amber-200 leading-relaxed">
                Закрой ответ рукой, посмотри на триггер (что запускает воспоминание) и попробуй вспомнить "крючок".
                Потом нажми <strong>"Показать"</strong> и проверь себя. Повторяй, пока не запомнишь автоматически.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Поиск */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Поиск мнемотехник..."
          className="pl-9"
        />
      </div>

      {/* Категории */}
      <div className="flex flex-wrap gap-2">
        <Button variant={activeCategory === 'all' ? 'default' : 'outline'} size="sm" onClick={() => setActiveCategory('all')}>Все ({MNEMONICS.length})</Button>
        {MNEMONIC_CATEGORIES.map(cat => <Button key={cat.id} variant={activeCategory === cat.id ? 'default' : 'outline'} size="sm" onClick={() => setActiveCategory(cat.id)}>{cat.title} ({byCategory[cat.id]?.length || 0})</Button>)}
      </div>

      {/* Фильтр по разделам */}
      <div className="flex flex-wrap gap-2 items-center">
        <span className="text-xs text-muted-foreground font-medium">Раздел:</span>
        <Button variant={activeSection === 'all' ? 'secondary' : 'ghost'} size="sm" className="h-7 text-xs" onClick={() => setActiveSection('all')}>Все</Button>
        {SECTIONS.map(s => { const count = sectionCounts[s.id] || 0; if (count === 0) return null; return <Button key={s.id} variant={activeSection === s.id ? 'secondary' : 'ghost'} size="sm" className="h-7 text-xs" onClick={() => setActiveSection(s.id)}>{s.id}. {s.short} ({count})</Button> })}
      </div>

      {/* Сетка карточек */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map(m => {
          const isRevealed = revealed.has(m.id)
          const catMeta = MNEMONIC_CATEGORIES.find(c => c.id === m.category)
          return (
            <Card key={m.id} className="overflow-hidden flex flex-col">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2 mb-1">
                  {catMeta && (
                    <Badge variant="outline" className={catMeta.color}>
                      {catMeta.title}
                    </Badge>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleReveal(m.id)}
                    className="text-xs h-7"
                  >
                    {isRevealed ? <EyeOff className="w-3 h-3 mr-1" /> : <Eye className="w-3 h-3 mr-1" />}
                    {isRevealed ? 'Скрыть' : 'Показать'}
                  </Button>
                </div>
                <CardTitle className="text-base leading-snug">{m.title}</CardTitle>
              </CardHeader>
              <CardContent className="flex-1 space-y-3">
                <div>
                  <div className="text-[10px] text-muted-foreground uppercase tracking-wide mb-1">Триггер</div>
                  <div className="text-sm font-medium">{m.trigger}</div>
                </div>
                {isRevealed ? (
                  <>
                    <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-lg border border-amber-200 dark:border-amber-900">
                      <div className="text-[10px] text-amber-700 dark:text-amber-300 uppercase tracking-wide mb-1 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" /> Крючок
                      </div>
                      <div className="text-sm font-medium text-amber-900 dark:text-amber-100">{m.hook}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-muted-foreground uppercase tracking-wide mb-1">Объяснение</div>
                      <div className="text-sm text-muted-foreground leading-relaxed">{m.explanation}</div>
                    </div>
                    {m.tickets && m.tickets.length > 0 && (
                      <div className="pt-2 border-t">
                        <div className="text-[10px] text-muted-foreground uppercase tracking-wide mb-1.5">Связанные билеты</div>
                        <div className="flex flex-wrap gap-1">
                          {m.tickets.slice(0, 8).map(id => {
                            const t = TICKETS.find(x => x.id === id)
                            return (
                              <Badge key={id} variant="secondary" className="text-[10px]">
                                {id}
                                {t ? `: ${t.question.slice(0, 50)}${t.question.length > 50 ? '...' : ''}` : ''}
                              </Badge>
                            )
                          })}
                          {m.tickets.length > 8 && (
                            <Badge variant="outline" className="text-[10px]">+{m.tickets.length - 8}</Badge>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-sm text-muted-foreground italic py-4 text-center bg-muted/30 rounded-lg">
                    Нажми "Показать" чтобы увидеть мнемонику
                  </div>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>

      {filtered.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Ничего не найдено
          </CardContent>
        </Card>
      )}
    </div>
  )
}

