'use client'

import { useState, useMemo } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem, CommandSeparator } from '@/components/ui/command'
import { Badge } from '@/components/ui/badge'
import { Search, CornerDownLeft, Filter, Hash, Star, XCircle, ArrowRight, MessageSquare } from 'lucide-react'
import { ALL_TICKETS as TICKETS, SECTIONS } from '@/lib/tickets-data'
import { loadFavorites } from '@/lib/favorites'
import { loadMistakes } from '@/lib/mistakes'
import { loadProgress } from '@/lib/anki-sm2'
import { loadNotes } from '@/lib/question-notes'

type GlobalSearchProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelectTicket: (ticketId: string) => void
}

export function GlobalSearch({ open, onOpenChange, onSelectTicket }: GlobalSearchProps) {
  const [query, setQuery] = useState('')
  const [sectionFilter, setSectionFilter] = useState<number | 'all'>('all')

  // Compute sidecar data (favorites, mistakes, learned) reactively when dialog opens.
  // useMemo recomputes only when `open` changes — no setState-in-effect needed.
  const sidecar = useMemo(() => {
    if (!open || typeof window === 'undefined') {
      return { favorites: [] as string[], mistakes: [] as string[], learnedIds: new Set<string>(), notesIds: new Set<string>() }
    }
    const favs = loadFavorites().ticketIds
    const mists = loadMistakes()
    const progress = loadProgress()
    const learned = new Set<string>()
    if (progress) {
      for (const id of Object.keys(progress.cards)) {
        const card = progress.cards[id]
        if (card.repetitions >= 2) learned.add(id)
      }
    }
    const notesMap = loadNotes()
    const notesIds = new Set(Object.keys(notesMap).filter((k) => notesMap[k] && notesMap[k].trim() !== ''))
    return { favorites: favs, mistakes: mists, learnedIds: learned, notesIds }
  }, [open])

  const { favorites, mistakes, learnedIds, notesIds } = sidecar

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    let filtered = TICKETS
    if (sectionFilter !== 'all') {
      filtered = filtered.filter((t) => t.section === sectionFilter)
    }
    if (!q) {
      const favTickets = filtered.filter((t) => favorites.includes(t.id)).slice(0, 5)
      const mistakeTickets = filtered.filter((t) => mistakes.includes(t.id)).slice(0, 5)
      return {
        favorites: favTickets,
        mistakes: mistakeTickets,
        search: [] as typeof TICKETS,
      }
    }
    const matched = filtered.filter((t) => {
      return (
        t.question.toLowerCase().includes(q) ||
        t.answer.toLowerCase().includes(q) ||
        (t.logic?.toLowerCase().includes(q) ?? false) ||
        (t.mnemonic?.toLowerCase().includes(q) ?? false) ||
        t.id.toLowerCase().includes(q)
      )
    })
    matched.sort((a, b) => {
      const aq = a.question.toLowerCase().includes(q) ? 0 : 1
      const bq = b.question.toLowerCase().includes(q) ? 0 : 1
      if (aq !== bq) return aq - bq
      const af = favorites.includes(a.id) ? 0 : 1
      const bf = favorites.includes(b.id) ? 0 : 1
      return af - bf
    })
    return {
      favorites: [] as typeof TICKETS,
      mistakes: [] as typeof TICKETS,
      search: matched.slice(0, 50),
    }
  }, [query, sectionFilter, favorites, mistakes])

  const handleSelect = (ticketId: string) => {
    onSelectTicket(ticketId)
    onOpenChange(false)
    // Reset query after selection (deferred to next tick so it doesn't interfere with dialog close)
    setTimeout(() => {
      setQuery('')
      setSectionFilter('all')
    }, 300)
  }

  const sectionLabel = (id: number) => SECTIONS.find((s) => s.id === id)?.short ?? `Раздел ${id}`

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 overflow-hidden max-w-2xl gap-0">
        <DialogHeader className="sr-only">
          <DialogTitle>Поиск по билетам</DialogTitle>
          <DialogDescription>Найдите любой из {TICKETS.length} вопросов и перейдите к нему</DialogDescription>
        </DialogHeader>
        <Command shouldFilter={false} className="rounded-none">
          <div className="flex items-center border-b px-3 relative">
            <Search className="w-4 h-4 mr-2 text-muted-foreground flex-shrink-0" />
            <CommandInput
              placeholder={`Поиск по ${TICKETS.length} билетам: вопрос, ответ, логика, мнемоника...`}
              value={query}
              onValueChange={setQuery}
              className="flex-1 border-0 outline-none bg-transparent py-4 text-base placeholder:text-muted-foreground/70"
              autoFocus
            />
            <kbd className="hidden md:inline-flex h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] text-muted-foreground">
              ESC
            </kbd>
          </div>

          {/* Section filter chips */}
          <div className="flex items-center gap-1.5 px-3 py-2 border-b overflow-x-auto bg-muted/30">
            <Filter className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
            <button
              onClick={() => setSectionFilter('all')}
              className={`text-xs px-2 py-1 rounded-full whitespace-nowrap transition-colors ${
                sectionFilter === 'all'
                  ? 'bg-violet-600 text-white'
                  : 'bg-background hover:bg-violet-100 dark:hover:bg-violet-950/40'
              }`}
            >
              Все ({TICKETS.length})
            </button>
            {SECTIONS.map((s) => {
              const count = TICKETS.filter((t) => t.section === s.id).length
              return (
                <button
                  key={s.id}
                  onClick={() => setSectionFilter(s.id)}
                  className={`text-xs px-2 py-1 rounded-full whitespace-nowrap transition-colors ${
                    sectionFilter === s.id
                      ? 'bg-violet-600 text-white'
                      : 'bg-background hover:bg-violet-100 dark:hover:bg-violet-950/40'
                  }`}
                >
                  {s.id}·{s.short} ({count})
                </button>
              )
            })}
          </div>

          <CommandList className="max-h-[50vh]">
            <CommandEmpty className="py-8 text-center text-sm text-muted-foreground">
              {query.trim() ? (
                <>
                  <XCircle className="w-8 h-8 mx-auto mb-2 opacity-30" />
                  Ничего не найдено по запросу «{query}»
                </>
              ) : (
                <>
                  <Search className="w-8 h-8 mx-auto mb-2 opacity-30" />
                  Начните вводить запрос
                </>
              )}
            </CommandEmpty>

            {/* Favorites section (when no query) */}
            {!query.trim() && results.favorites.length > 0 && (
              <CommandGroup heading="Избранные билеты">
                {results.favorites.map((t) => (
                  <TicketItem
                    key={t.id}
                    ticket={t}
                    isFavorite
                    isLearned={learnedIds.has(t.id)}
                    isMistake={mistakes.includes(t.id)}
                    hasNote={notesIds.has(t.id)}
                    sectionLabel={sectionLabel(t.section)}
                    onSelect={() => handleSelect(t.id)}
                  />
                ))}
              </CommandGroup>
            )}

            {/* Mistakes section (when no query) */}
            {!query.trim() && results.mistakes.length > 0 && (
              <>
                <CommandSeparator />
                <CommandGroup heading="Билеты с ошибками">
                  {results.mistakes.map((t) => (
                    <TicketItem
                      key={t.id}
                      ticket={t}
                      isFavorite={favorites.includes(t.id)}
                      isLearned={learnedIds.has(t.id)}
                      isMistake
                      hasNote={notesIds.has(t.id)}
                      sectionLabel={sectionLabel(t.section)}
                      onSelect={() => handleSelect(t.id)}
                    />
                  ))}
                </CommandGroup>
              </>
            )}

            {/* Search results */}
            {query.trim() && results.search.length > 0 && (
              <CommandGroup heading={`Найдено: ${results.search.length}${results.search.length === 50 ? '+' : ''}`}>
                {results.search.map((t) => (
                  <TicketItem
                    key={t.id}
                    ticket={t}
                    query={query.trim().toLowerCase()}
                    isFavorite={favorites.includes(t.id)}
                    isLearned={learnedIds.has(t.id)}
                    isMistake={mistakes.includes(t.id)}
                    hasNote={notesIds.has(t.id)}
                    sectionLabel={sectionLabel(t.section)}
                    onSelect={() => handleSelect(t.id)}
                  />
                ))}
              </CommandGroup>
            )}
          </CommandList>

          {/* Footer */}
          <div className="border-t px-3 py-2 bg-muted/30 flex items-center justify-between text-[11px] text-muted-foreground">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1">
                <CornerDownLeft className="w-3 h-3" />
                открыть
              </span>
              <span className="flex items-center gap-1">
                <kbd className="px-1 py-0.5 rounded border bg-background font-mono text-[9px]">↑↓</kbd>
                навигация
              </span>
            </div>
            <span className="flex items-center gap-1">
              <ArrowRight className="w-3 h-3" />
              переход в раздел «Тест»
            </span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  )
}

type TicketItemProps = {
  ticket: (typeof TICKETS)[number]
  query?: string
  isFavorite: boolean
  isLearned: boolean
  isMistake: boolean
  hasNote: boolean
  sectionLabel: string
  onSelect: () => void
}

function TicketItem({ ticket, query, isFavorite, isLearned, isMistake, hasNote, sectionLabel, onSelect }: TicketItemProps) {
  // Highlight matching text
  const highlight = (text: string, q?: string) => {
    if (!q) return text
    const idx = text.toLowerCase().indexOf(q)
    if (idx === -1) return text
    return (
      <>
        {text.slice(0, idx)}
        <mark className="bg-amber-200 dark:bg-amber-900/60 text-inherit rounded px-0.5">
          {text.slice(idx, idx + q.length)}
        </mark>
        {text.slice(idx + q.length)}
      </>
    )
  }

  return (
    <CommandItem
      value={ticket.id}
      onSelect={onSelect}
      className="flex items-start gap-3 py-2.5 px-3 cursor-pointer"
    >
      <div className="flex-shrink-0 flex items-center gap-1 mt-0.5">
        <Hash className="w-3 h-3 text-muted-foreground" />
        <span className="text-[10px] font-mono text-muted-foreground tabular-nums">{ticket.id}</span>
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm leading-snug line-clamp-2">{highlight(ticket.question, query)}</div>
        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
          <Badge variant="outline" className="text-[10px] py-0 px-1.5">{sectionLabel}</Badge>
          {isLearned && (
            <Badge variant="secondary" className="text-[10px] py-0 px-1.5 bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
              изучено
            </Badge>
          )}
          {isMistake && (
            <Badge variant="secondary" className="text-[10px] py-0 px-1.5 bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300">
              ошибка
            </Badge>
          )}
          {isFavorite && (
            <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
          )}
          {hasNote && (
            <MessageSquare className="w-3 h-3 text-violet-500 fill-violet-500" />
          )}
        </div>
      </div>
    </CommandItem>
  )
}
