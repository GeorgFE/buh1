'use client'
import { useState, useMemo, useEffect } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Input } from '@/components/ui/input'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { Star, Search, Trash2, Brain, Sparkles } from 'lucide-react'
import { ALL_TICKETS as TICKETS, SECTIONS, type Ticket } from '@/lib/tickets-data'
import { loadFavorites, toggleFavorite, saveFavorites, type FavoritesData } from '@/lib/favorites'
import { TicketImage } from '@/components/ticket-image'
import { useProgressSync } from '@/hooks/use-progress-sync'
import { useConfirm } from '@/components/confirm-dialog'
import { Highlight } from '@/lib/highlight'
import { loadSettings } from '@/lib/sync-data'

export function FavoritesView() {
  const [highlightEnabled, setHighlightEnabled] = useState<boolean>(true)
  useEffect(() => { setHighlightEnabled(loadSettings().highlightKeywords ?? true) }, [])
  const [favorites, setFavorites] = useState<FavoritesData>(() => { if (typeof window === 'undefined') return { ticketIds: [], notes: {} }; return loadFavorites() })
  const [search, setSearch] = useState('')
  const [sectionFilter, setSectionFilter] = useState<number | 'all'>('all')
  const [expandedTicket, setExpandedTicket] = useState<string | null>(null)
  // Подписка на изменения избранного из других вкладок (например, из Теста).
  const tick = useProgressSync()
  const { confirm, dialogElement } = useConfirm()
  useEffect(() => {
    setFavorites(loadFavorites())
  }, [tick])

  const favoriteTickets = useMemo(() => TICKETS.filter(t => favorites.ticketIds.includes(t.id)).filter(t => {
    if (sectionFilter !== 'all' && t.section !== sectionFilter) return false
    if (search.trim()) { const q = search.toLowerCase(); if (!t.question.toLowerCase().includes(q) && !t.answer.toLowerCase().includes(q)) return false }
    return true
  }), [favorites, search, sectionFilter])

  const sectionStats = useMemo(() => {
    const s: Record<number, number> = {}
    for (const id of favorites.ticketIds) { const t = TICKETS.find(x => x.id === id); if (t) s[t.section] = (s[t.section] || 0) + 1 }
    return s
  }, [favorites])

  const handleRemove = (id: string) => setFavorites({ ...toggleFavorite(id) })
  const handleClearAll = () => {
    confirm({
      title: 'Очистить все избранные?',
      description: 'Все билеты будут удалены из избранного. Действие нельзя отменить.',
      confirmText: 'Очистить',
      variant: 'destructive',
      onConfirm: () => {
        const f: FavoritesData = { ticketIds: [], notes: {} }
        saveFavorites(f)
        setFavorites(f)
      },
    })
  }

  return (
    <div className="space-y-6">
      <Card className="bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900"><CardContent className="pt-6">
        <div className="flex items-start gap-3"><div className="bg-amber-500 text-white rounded-full p-2 flex-shrink-0"><Star className="w-5 h-5 fill-white" /></div>
        <div className="flex-1"><h3 className="font-semibold text-amber-900 dark:text-amber-100 mb-1">Избранные билеты ({favorites.ticketIds.length})</h3>
        <p className="text-sm text-amber-800 dark:text-amber-200">Билеты, отмеченные звёздочкой в тесте.</p>
        {favorites.ticketIds.length > 0 && <div className="flex flex-wrap gap-1 mt-3">{Object.entries(sectionStats).map(([sid, c]) => { const s = SECTIONS.find(x => x.id === Number(sid)); return s ? <Badge key={sid} variant="outline" className="text-[10px]">{s.short}: {c}</Badge> : null })}</div>}</div></div>
      </CardContent></Card>

      {favorites.ticketIds.length === 0 ? (
        <Card className="border-2 border-dashed border-amber-200 dark:border-amber-900 bg-gradient-to-br from-amber-50/50 to-yellow-50/30 dark:from-amber-950/15 dark:to-yellow-950/10">
          <CardContent className="py-16 text-center space-y-4">
            <div className="relative inline-block">
              <div className="absolute inset-0 bg-amber-400/20 blur-2xl rounded-full" />
              <Star className="relative w-16 h-16 text-amber-500/60 mx-auto" />
            </div>
            <div className="space-y-2">
              <h3 className="text-lg font-semibold text-foreground">Пока нет избранных билетов</h3>
              <p className="text-sm text-muted-foreground max-w-md mx-auto leading-relaxed">
                Нажимайте звёздочку <Star className="inline w-3.5 h-3.5 text-amber-500 fill-amber-500 -mt-0.5" /> рядом с вопросом в Тесте, чтобы добавить его сюда для быстрого повторения.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 justify-center pt-2">
              <a href="#" onClick={(e) => { e.preventDefault(); window.dispatchEvent(new KeyboardEvent('keydown', { key: '1', altKey: true })) }} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-sm font-medium transition-colors">
                <Star className="w-4 h-4" />
                Перейти к Тесту
              </a>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card><CardContent className="pt-4 pb-4"><div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div><label className="text-xs text-muted-foreground mb-1 block">Раздел</label>
              <Select value={String(sectionFilter)} onValueChange={(v) => setSectionFilter(v === 'all' ? 'all' : Number(v))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
                <SelectItem value="all">Все ({favorites.ticketIds.length})</SelectItem>
                {Object.entries(sectionStats).map(([sid, c]) => { const s = SECTIONS.find(x => x.id === Number(sid)); return s ? <SelectItem key={sid} value={sid}>{s.id}. {s.short} ({c})</SelectItem> : null })}
              </SelectContent></Select></div>
            <div><label className="text-xs text-muted-foreground mb-1 block">Поиск</label>
              <div className="relative"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Поиск..." className="pl-9" /></div></div>
          </div>
          <div className="flex justify-between items-center mt-3"><Badge variant="secondary">Найдено: {favoriteTickets.length}</Badge><Button variant="ghost" size="sm" onClick={handleClearAll} className="text-red-500"><Trash2 className="w-3 h-3 mr-1" />Очистить всё</Button></div>
          </CardContent></Card>

          <div className="space-y-3">
            {favoriteTickets.map(ticket => {
              const section = SECTIONS.find(s => s.id === ticket.section)
              const isExpanded = expandedTicket === ticket.id
              return (
                <Card key={ticket.id} className="overflow-hidden">
                  <CardHeader className="pb-2 cursor-pointer" onClick={() => setExpandedTicket(isExpanded ? null : ticket.id)}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1"><div className="flex items-center gap-2 mb-1"><Badge className={section?.color}>{ticket.section}</Badge><Badge variant="outline">{ticket.id}</Badge></div>
                      <div className="text-sm font-medium leading-snug"><Highlight text={ticket.question} enabled={highlightEnabled} /></div></div>
                      <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); handleRemove(ticket.id) }} className="text-amber-500"><Star className="w-4 h-4 fill-amber-500" /></Button>
                    </div>
                  </CardHeader>
                  {isExpanded && <CardContent className="pt-0 space-y-3"><Separator />
                    <div><div className="text-xs text-emerald-600 uppercase tracking-wide mb-1 font-medium">✓ Правильный ответ</div><div className="text-sm font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-3 rounded-lg border border-emerald-200 dark:border-emerald-900"><Highlight text={ticket.answer} enabled={highlightEnabled} /></div></div>
                    {ticket.logic && <div><div className="text-xs text-amber-700 dark:text-amber-400 uppercase tracking-wide mb-1 font-medium flex items-center gap-1"><Brain className="w-3 h-3" />Логика</div><div className="text-sm text-muted-foreground leading-relaxed"><Highlight text={ticket.logic} enabled={highlightEnabled} /></div></div>}
                    {ticket.mnemonic && <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg"><div className="text-xs text-amber-700 uppercase tracking-wide mb-1 font-medium flex items-center gap-1"><Sparkles className="w-3 h-3" />Мнемоника</div><div className="text-sm text-amber-900 dark:text-amber-100"><Highlight text={ticket.mnemonic} enabled={highlightEnabled} /></div></div>}
                    {ticket.images && ticket.images.length > 0 && <TicketImage images={ticket.images} caption="Скриншот из 1С:Бухгалтерия 8 ред. 3.0" compact />}
                  </CardContent>}
                </Card>
              )
            })}
          </div>
        </>
      )}
      {dialogElement}
    </div>
  )
}

