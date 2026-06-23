'use client'

import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import {
  Keyboard,
  Search,
  ArrowRight,
  CornerDownLeft,
  ArrowLeftRight,
  X,
  HelpCircle,
  Timer,
  Brain,
  Layers,
  Zap,
} from 'lucide-react'

type KeyboardShortcutsHelpProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

type Shortcut = {
  keys: string[]
  description: string
  icon: typeof Search
  context?: string
}

const SHORTCUTS: Shortcut[] = [
  // Global
  { keys: ['⌘', 'K'], description: 'Открыть глобальный поиск по всем билетам', icon: Search, context: 'Везде' },
  { keys: ['⌘', 'P'], description: 'Открыть палитру команд (навигация, инструменты, настройки)', icon: Zap, context: 'Везде' },
  { keys: ['?'], description: 'Открыть это окно со списком горячих клавиш', icon: HelpCircle, context: 'Везде' },
  { keys: ['Esc'], description: 'Закрыть диалог / окно', icon: X, context: 'Везде' },
  // Tab navigation
  { keys: ['Alt', '1'], description: 'Перейти на вкладку «Тест»', icon: Layers, context: 'Навигация' },
  { keys: ['Alt', '2'], description: 'Перейти на вкладку «Квиз»', icon: Layers, context: 'Навигация' },
  { keys: ['Alt', '3'], description: 'Перейти на вкладку «Слабые места»', icon: Layers, context: 'Навигация' },
  { keys: ['Alt', '4'], description: 'Перейти на вкладку «Экзамен»', icon: Layers, context: 'Навигация' },
  { keys: ['Alt', '5'], description: 'Перейти на вкладку «Статистика»', icon: Layers, context: 'Навигация' },
  { keys: ['Alt', '6–9'], description: 'Перейти на вкладки Ошибки / Избранное / Мнемо / Логика', icon: Layers, context: 'Навигация' },
  { keys: ['Alt', '0'], description: 'Перейти на вкладку «Учебник» (10-я)', icon: Layers, context: 'Навигация' },
  { keys: ['Alt', 'Q/W/E/R'], description: 'Перейти на Карта / Дерево / Синхр. (11–13)', icon: Layers, context: 'Навигация' },
  // Test (Anki)
  { keys: ['1', '2', '3', '4'], description: 'Выбрать вариант ответа A / B / C / D', icon: Brain, context: 'Тест, Квиз, Экзамен' },
  { keys: ['A', 'B', 'C', 'D'], description: 'Альтернативный выбор варианта ответа', icon: Brain, context: 'Тест, Квиз, Экзамен' },
  { keys: ['Enter'], description: 'Перейти к следующему вопросу (после ответа)', icon: CornerDownLeft, context: 'Тест, Квиз, Экзамен' },
  { keys: ['Space'], description: 'То же, что Enter — следующий вопрос', icon: CornerDownLeft, context: 'Тест, Квиз, Экзамен' },
  { keys: ['←', '→'], description: 'Переход назад / вперёд по вопросам квиза', icon: ArrowLeftRight, context: 'Квиз' },
  // Tabs
  { keys: ['Tab'], description: 'Переход между вкладками интерфейса', icon: ArrowRight, context: 'Везде' },
]

export function KeyboardShortcutsHelp({ open, onOpenChange }: KeyboardShortcutsHelpProps) {
  // Group shortcuts by context for nicer display
  const globalShortcuts = SHORTCUTS.filter((s) => s.context === 'Везде')
  const navShortcuts = SHORTCUTS.filter((s) => s.context === 'Навигация')
  const testShortcuts = SHORTCUTS.filter((s) => s.context === 'Тест, Квиз, Экзамен')
  const quizShortcuts = SHORTCUTS.filter((s) => s.context === 'Квиз')

  const renderShortcut = (s: Shortcut, idx: number) => {
    const Icon = s.icon
    return (
      <div
        key={idx}
        className="flex items-center gap-3 py-2.5 px-3 rounded-lg hover:bg-muted/50 transition-colors stagger-item"
        style={{ animationDelay: `${idx * 30}ms` }}
      >
        <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-violet-100 dark:bg-violet-950/40 text-violet-600 dark:text-violet-400 flex items-center justify-center">
          <Icon className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm leading-snug">{s.description}</div>
          {s.context && s.context !== 'Везде' && (
            <Badge variant="outline" className="text-[10px] py-0 px-1.5 mt-0.5">
              {s.context}
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          {s.keys.map((k, i) => (
            <span key={i} className="inline-flex">
              {i > 0 && <span className="mx-1 text-muted-foreground text-xs">или</span>}
              <kbd className="min-w-[2rem] justify-center">{k}</kbd>
            </span>
          ))}
        </div>
      </div>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white flex items-center justify-center">
              <Keyboard className="w-4 h-4" />
            </div>
            Горячие клавиши
          </DialogTitle>
          <DialogDescription>
            Управляйте тренажёром без мыши — это быстрее. Все сочетания работают в любом режиме.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 max-h-[60vh] overflow-y-auto pr-1">
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2 flex items-center gap-1.5">
              <Search className="w-3 h-3" />
              Глобальные
            </h3>
            <div className="space-y-1">{globalShortcuts.map(renderShortcut)}</div>
          </section>

          <Separator />

          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2 flex items-center gap-1.5">
              <Layers className="w-3 h-3" />
              Навигация по вкладкам
            </h3>
            <div className="space-y-1">{navShortcuts.map(renderShortcut)}</div>
          </section>

          <Separator />

          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2 flex items-center gap-1.5">
              <Brain className="w-3 h-3" />
              В режиме ответов (Тест · Квиз · Экзамен)
            </h3>
            <div className="space-y-1">{testShortcuts.map(renderShortcut)}</div>
          </section>

          {quizShortcuts.length > 0 && (
            <>
              <Separator />
              <section>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2 flex items-center gap-1.5">
                  <Timer className="w-3 h-3" />
                  Только в Квизе
                </h3>
                <div className="space-y-1">{quizShortcuts.map(renderShortcut)}</div>
              </section>
            </>
          )}
        </div>

        <div className="mt-2 pt-3 border-t text-xs text-muted-foreground text-center flex items-center justify-center gap-1.5">
          <HelpCircle className="w-3 h-3" />
          Нажмите <kbd className="px-1.5 py-0">?</kbd> в любой момент, чтобы открыть это окно снова
        </div>
      </DialogContent>
    </Dialog>
  )
}

/**
 * Hook that listens for the `?` key and toggles the help dialog.
 * Skips when focus is in an input/textarea/contenteditable to avoid
 * interfering with typing.
 */
export function useKeyboardShortcutsHelp() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Ignore when modifier keys are held (so Cmd+? etc. don't trigger)
      if (e.metaKey || e.ctrlKey || e.altKey) return
      // Ignore when typing in a form field
      const target = e.target as HTMLElement | null
      if (target) {
        const tag = target.tagName.toLowerCase()
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable) {
          return
        }
      }
      if (e.key === '?') {
        e.preventDefault()
        setOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  return { open, setOpen }
}
