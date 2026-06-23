'use client'

/**
 * Command Palette — палитра команд (Cmd+P / Ctrl+P).
 *
 * Содержит быстрые действия:
 *  - Перейти на вкладку (Тест, Квиз, Слабые, Экзамен, Статистика, …)
 *  - Открыть поиск (Cmd+K)
 *  - Открыть тур по интерфейсу
 *  - Открыть итоги недели
 *  - Открыть галерею достижений
 *  - Открыть горячие клавиши
 *  - Переключить тему
 *  - Экспорт CSV
 *  - Сбросить прогресс (с подтверждением)
 *
 * Состоит из shadcn Command (cmdk). В отличие от GlobalSearch, который ищет
 * билеты — этот компонент содержит АКЦИИ.
 */

import { useMemo, useState, useEffect } from 'react'
import {
  Command, CommandInput, CommandList, CommandEmpty,
  CommandGroup, CommandItem, CommandSeparator,
} from '@/components/ui/command'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import {
  Brain, Timer, Target, Trophy, BarChart3, AlertCircle, Star,
  Sparkles, BookOpen, Map, Network, Cloud, Search, Compass,
  Calendar, Keyboard, Sun, Moon, Download, RotateCcw,
  ArrowRight, Zap, Award, Settings, Home, CornerDownLeft, Monitor,
} from 'lucide-react'
import { useTheme } from 'next-themes'

type Action = {
  id: string
  label: string
  hint?: string
  keywords?: string
  icon: React.ComponentType<{ className?: string }>
  group: 'navigation' | 'tools' | 'settings'
  shortcut?: string
  run: () => void
}

export type CommandPaletteProps = {
  open: boolean
  onOpenChange: (v: boolean) => void
  onNavigate: (tab: string) => void
  onOpenSearch: () => void
  onOpenTour: () => void
  onOpenDigest: () => void
  onOpenAchievements: () => void
  onOpenShortcuts: () => void
  onExportCsv: () => void
  onResetProgress: () => void
}

export function CommandPalette({
  open, onOpenChange,
  onNavigate, onOpenSearch, onOpenTour, onOpenDigest,
  onOpenAchievements, onOpenShortcuts, onExportCsv, onResetProgress,
}: CommandPaletteProps) {
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const actions = useMemo<Action[]>(() => {
    const tabs: { id: string; label: string; icon: React.ComponentType<{ className?: string }>; keywords: string }[] = [
      { id: 'anki', label: 'Тест', icon: Brain, keywords: 'anki trainer билеты sm2' },
      { id: 'quiz', label: 'Квиз', icon: Timer, keywords: 'quiz таймер разогрев' },
      { id: 'weak', label: 'Слабые места', icon: Target, keywords: 'weak отработка ошибки' },
      { id: 'exam', label: 'Экзамен', icon: Trophy, keywords: 'exam экзамен 14' },
      { id: 'stats', label: 'Статистика', icon: BarChart3, keywords: 'stats статистика прогресс' },
      { id: 'mistakes', label: 'Ошибки', icon: AlertCircle, keywords: 'mistakes ошибки отработка' },
      { id: 'favorites', label: 'Избранное', icon: Star, keywords: 'favorites закладки' },
      { id: 'mnemonics', label: 'Мнемотехники', icon: Sparkles, keywords: 'mnemonics мнемо запоминание' },
      { id: 'logic', label: 'Логика', icon: BookOpen, keywords: 'logic анализ логика' },
      { id: 'tutorial', label: 'Учебник', icon: BookOpen, keywords: 'tutorial учебник' },
      { id: 'diagram', label: 'Карта тем', icon: Map, keywords: 'diagram карта темы' },
      { id: 'bigdiagram', label: 'Дерево тем', icon: Network, keywords: 'bigdiagram дерево темы' },
      { id: 'sync', label: 'Синхронизация', icon: Cloud, keywords: 'sync синхронизация токен' },
    ]
    const navActions: Action[] = tabs.map((t, idx) => ({
      id: `nav-${t.id}`,
      label: `Перейти: ${t.label}`,
      icon: t.icon,
      group: 'navigation',
      keywords: t.keywords,
      shortcut: idx < 9 ? `Alt+${idx + 1}` : idx === 9 ? 'Alt+0' : undefined,
      run: () => onNavigate(t.id),
    }))
    const toolActions: Action[] = [
      {
        id: 'search',
        label: 'Поиск по билетам',
        hint: 'Открыть глобальный поиск',
        icon: Search,
        group: 'tools',
        keywords: 'search find поиск билеты',
        shortcut: '⌘K',
        run: onOpenSearch,
      },
      {
        id: 'tour',
        label: 'Тур по интерфейсу',
        hint: 'Запустить онбординг',
        icon: Compass,
        group: 'tools',
        keywords: 'tour onboarding тур онбординг',
        run: onOpenTour,
      },
      {
        id: 'digest',
        label: 'Итоги недели',
        hint: 'Открыть дайджест',
        icon: Calendar,
        group: 'tools',
        keywords: 'digest weekly итоги неделя',
        run: onOpenDigest,
      },
      {
        id: 'achievements',
        label: 'Галерея достижений',
        hint: 'Все достижения',
        icon: Award,
        group: 'tools',
        keywords: 'achievements достижения трофеи',
        run: onOpenAchievements,
      },
      {
        id: 'shortcuts',
        label: 'Горячие клавиши',
        hint: 'Список шорткатов',
        icon: Keyboard,
        group: 'tools',
        keywords: 'shortcuts hotkey клавиши',
        shortcut: '?',
        run: onOpenShortcuts,
      },
      {
        id: 'export-csv',
        label: 'Экспорт CSV',
        hint: 'Скачать прогресс в CSV',
        icon: Download,
        group: 'tools',
        keywords: 'export csv скачать выгрузить',
        run: onExportCsv,
      },
    ]
    const settingsActions: Action[] = [
      {
        id: 'toggle-theme',
        label: mounted
          ? (theme === 'dark' ? 'Светлая тема' : 'Тёмная тема')
          : 'Переключить тему',
        hint: 'Сменить оформление',
        icon: mounted ? (theme === 'dark' ? Sun : Moon) : Monitor,
        group: 'settings',
        keywords: 'theme dark light тема тёмная светлая',
        run: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
      },
      {
        id: 'reset-progress',
        label: 'Сбросить прогресс',
        hint: 'Удалить все данные',
        icon: RotateCcw,
        group: 'settings',
        keywords: 'reset clear сброс удалить',
        run: onResetProgress,
      },
    ]
    return [...navActions, ...toolActions, ...settingsActions]
  }, [theme, mounted, onNavigate, onOpenSearch, onOpenTour, onOpenDigest, onOpenAchievements, onOpenShortcuts, onExportCsv, onResetProgress, setTheme])

  const grouped: { navigation: Action[]; tools: Action[]; settings: Action[] } = {
    navigation: actions.filter((a) => a.group === 'navigation'),
    tools: actions.filter((a) => a.group === 'tools'),
    settings: actions.filter((a) => a.group === 'settings'),
  }

  const handleRun = (action: Action) => {
    onOpenChange(false)
    // Дать диалогу закрыться перед запуском действия
    setTimeout(() => action.run(), 50)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 overflow-hidden max-w-2xl gap-0" aria-describedby={undefined}>
        <DialogTitle className="sr-only">Палитра команд</DialogTitle>
        <Command className="rounded-lg">
          <div className="flex items-center gap-2 border-b px-3 py-2.5 bg-gradient-to-r from-violet-50 to-fuchsia-50 dark:from-violet-950/30 dark:to-fuchsia-950/30">
            <Zap className="w-4 h-4 text-violet-500 flex-shrink-0" />
            <CommandInput
              placeholder="Введите команду или поищите действие…"
              className="flex-1 bg-transparent border-0 focus:ring-0 placeholder:text-muted-foreground/70"
            />
            <kbd className="hidden md:inline-flex h-5 select-none items-center gap-0.5 rounded border border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-950/40 px-1.5 font-mono text-[10px] text-violet-600 dark:text-violet-400">
              ESC
            </kbd>
          </div>
          <CommandList className="max-h-[400px] palette-scroll">
            <CommandEmpty>Ничего не найдено</CommandEmpty>
            <CommandGroup heading="Навигация" className="text-xs">
              {grouped.navigation.map((a) => (
                <CommandItem
                  key={a.id}
                  value={`${a.label} ${a.keywords || ''}`}
                  onSelect={() => handleRun(a)}
                  className="gap-2 py-2"
                >
                  <div className="w-7 h-7 rounded-md bg-violet-100 dark:bg-violet-950/40 flex items-center justify-center flex-shrink-0">
                    <a.icon className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                  </div>
                  <span className="flex-1 text-sm">{a.label}</span>
                  {a.shortcut && (
                    <kbd className="text-[10px] text-muted-foreground font-mono border border-border rounded px-1 py-0.5">
                      {a.shortcut}
                    </kbd>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup heading="Инструменты" className="text-xs">
              {grouped.tools.map((a) => (
                <CommandItem
                  key={a.id}
                  value={`${a.label} ${a.hint || ''} ${a.keywords || ''}`}
                  onSelect={() => handleRun(a)}
                  className="gap-2 py-2"
                >
                  <div className="w-7 h-7 rounded-md bg-emerald-100 dark:bg-emerald-950/40 flex items-center justify-center flex-shrink-0">
                    <a.icon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm">{a.label}</div>
                    {a.hint && <div className="text-[10px] text-muted-foreground truncate">{a.hint}</div>}
                  </div>
                  {a.shortcut && (
                    <kbd className="text-[10px] text-muted-foreground font-mono border border-border rounded px-1 py-0.5">
                      {a.shortcut}
                    </kbd>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup heading="Настройки" className="text-xs">
              {grouped.settings.map((a) => (
                <CommandItem
                  key={a.id}
                  value={`${a.label} ${a.hint || ''} ${a.keywords || ''}`}
                  onSelect={() => handleRun(a)}
                  className="gap-2 py-2"
                >
                  <div className={`w-7 h-7 rounded-md flex items-center justify-center flex-shrink-0 ${
                    a.id === 'reset-progress'
                      ? 'bg-rose-100 dark:bg-rose-950/40'
                      : 'bg-amber-100 dark:bg-amber-950/40'
                  }`}>
                    <a.icon className={`w-4 h-4 ${
                      a.id === 'reset-progress'
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className={`text-sm ${a.id === 'reset-progress' ? 'text-rose-600 dark:text-rose-400' : ''}`}>
                      {a.label}
                    </div>
                    {a.hint && <div className="text-[10px] text-muted-foreground truncate">{a.hint}</div>}
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
            <div className="px-3 py-2 border-t bg-muted/30 flex items-center justify-between text-[10px] text-muted-foreground">
              <span className="flex items-center gap-1">
                <CornerDownLeft className="w-3 h-3" />
                выбрать
              </span>
              <span className="flex items-center gap-1">
                <ArrowRight className="w-3 h-3" />
                навигация
              </span>
              <span>Поиск: ⌘K · Команды: ⌘P</span>
            </div>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
