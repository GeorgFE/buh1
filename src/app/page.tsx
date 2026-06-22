'use client'

import { useState } from 'react'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { AnkiTrainer } from '@/components/anki-trainer'
import { MnemonicsView } from '@/components/mnemonics-view'
import { AnalysisView } from '@/components/analysis-view'
import { FavoritesView } from '@/components/favorites-view'
import { MistakesView } from '@/components/mistakes-view'
import { TutorialView } from '@/components/tutorial-view'
import { TopicsDiagram } from '@/components/topics-diagram'
import { BigDiagram } from '@/components/big-diagram'
import { SyncView } from '@/components/sync-view'
import { StatsView } from '@/components/stats-view'
import { ExamView } from '@/components/exam-view'
import { WeakSpotsView } from '@/components/weak-spots-view'
import { ThemeToggle } from '@/components/theme-toggle'
import { ALL_TICKETS as TICKETS, SECTIONS } from '@/lib/tickets-data'
import { MNEMONICS } from '@/lib/mnemonics-data'
import { GENERAL_STRATEGY, SECTIONS_ANALYSIS, PURE_MEMORY_TIPS } from '@/lib/analysis-data'
import { Brain, Sparkles, BookOpen, GraduationCap, Lightbulb, Star, AlertCircle, Map, Cloud, Network, BarChart3, Trophy, Target } from 'lucide-react'

export default function Home() {
  const [tab, setTab] = useState('anki')
  const totalAnalysisBlocks = GENERAL_STRATEGY.length + SECTIONS_ANALYSIS.reduce((acc, s) => acc + s.blocks.length, 0)

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="border-b bg-gradient-to-br from-indigo-700 via-indigo-600 to-blue-600 text-white relative overflow-hidden shadow-lg shadow-indigo-900/10">
        {/* Декоративный фоновый узор — двойной слой радиальных градиентов */}
        <div
          className="absolute inset-0 opacity-[0.12] pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 15% 50%, rgba(255,255,255,0.5) 0%, transparent 45%), radial-gradient(circle at 85% 20%, rgba(255,255,255,0.35) 0%, transparent 40%), radial-gradient(circle at 60% 85%, rgba(255,255,255,0.3) 0%, transparent 45%)',
          }}
        />
        {/* Тонкая сетка для текстуры */}
        <div
          className="absolute inset-0 opacity-[0.04] pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
          }}
        />
        <div className="max-w-6xl mx-auto px-4 py-5 md:py-6 relative">
          <div className="flex items-start justify-between gap-3 mb-1">
            <div className="flex items-center gap-3 min-w-0">
              <div className="bg-white/15 backdrop-blur-md text-white rounded-2xl p-2.5 shadow-lg ring-1 ring-white/25 flex-shrink-0">
                <GraduationCap className="w-7 h-7" />
              </div>
              <div className="min-w-0">
                <h1 className="text-xl md:text-3xl font-bold tracking-tight leading-tight">
                  <span className="bg-gradient-to-r from-white via-white to-indigo-100 bg-clip-text text-transparent">1С:Профессионал</span> <span className="text-white/70 font-light">—</span> <span className="bg-gradient-to-r from-indigo-100 to-white bg-clip-text text-transparent">Бухгалтерия</span>
                </h1>
                <p className="text-xs md:text-sm text-white/75 leading-snug mt-0.5">
                  Тренажёр · Тест · Экзамен · Статистика · Мнемотехники · Учебник
                </p>
              </div>
            </div>
            <ThemeToggle />
          </div>
          {/* Бейджи разделов с hover-эффектом */}
          <div className="flex flex-wrap gap-1.5 md:gap-2 mt-3 md:mt-4">
            {SECTIONS.map(s => {
              const count = TICKETS.filter(t => t.section === s.id).length
              const isComplete = count >= s.total
              return (
                <span
                  key={s.id}
                  className={`text-[11px] md:text-xs px-2.5 md:px-3 py-0.5 md:py-1 rounded-full backdrop-blur-sm border transition-all hover:scale-105 hover:bg-white/25 cursor-default ${
                    isComplete
                      ? 'bg-emerald-400/20 border-emerald-300/30 hover:bg-emerald-400/30'
                      : 'bg-white/10 border-white/15 hover:bg-white/20'
                  }`}
                  title={`${s.title}: ${count} из ${s.total} билетов`}
                >
                  <span className="font-mono font-semibold opacity-80">{s.id}</span>
                  <span className="mx-1 opacity-50">·</span>
                  <span>{s.short}</span>
                  <span className="ml-1.5 opacity-60 tabular-nums">{count}/{s.total}</span>
                </span>
              )
            })}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full px-4 py-6">
        <Tabs value={tab} onValueChange={setTab} className="w-full">
          <TabsList className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-12 mb-6 h-auto">
            <TabsTrigger value="anki" className="flex flex-col gap-1 py-3"><div className="flex items-center gap-1.5"><Brain className="w-4 h-4" /><span className="font-medium text-xs">Тест</span></div><span className="text-[10px] text-muted-foreground">{TICKETS.length}</span></TabsTrigger>
            <TabsTrigger value="weak" className="flex flex-col gap-1 py-3"><div className="flex items-center gap-1.5"><Target className="w-4 h-4" /><span className="font-medium text-xs">Слабые</span></div><span className="text-[10px] text-muted-foreground">Отработка</span></TabsTrigger>
            <TabsTrigger value="exam" className="flex flex-col gap-1 py-3"><div className="flex items-center gap-1.5"><Trophy className="w-4 h-4" /><span className="font-medium text-xs">Экзамен</span></div><span className="text-[10px] text-muted-foreground">14 вопр.</span></TabsTrigger>
            <TabsTrigger value="stats" className="flex flex-col gap-1 py-3"><div className="flex items-center gap-1.5"><BarChart3 className="w-4 h-4" /><span className="font-medium text-xs">Статистика</span></div><span className="text-[10px] text-muted-foreground">Прогресс</span></TabsTrigger>
            <TabsTrigger value="mistakes" className="flex flex-col gap-1 py-3"><div className="flex items-center gap-1.5"><AlertCircle className="w-4 h-4" /><span className="font-medium text-xs">Ошибки</span></div><span className="text-[10px] text-muted-foreground">Отработка</span></TabsTrigger>
            <TabsTrigger value="favorites" className="flex flex-col gap-1 py-3"><div className="flex items-center gap-1.5"><Star className="w-4 h-4" /><span className="font-medium text-xs">Избранное</span></div><span className="text-[10px] text-muted-foreground">Закладки</span></TabsTrigger>
            <TabsTrigger value="mnemonics" className="flex flex-col gap-1 py-3"><div className="flex items-center gap-1.5"><Sparkles className="w-4 h-4" /><span className="font-medium text-xs">Мнемо</span></div><span className="text-[10px] text-muted-foreground">{MNEMONICS.length}</span></TabsTrigger>
            <TabsTrigger value="logic" className="flex flex-col gap-1 py-3"><div className="flex items-center gap-1.5"><BookOpen className="w-4 h-4" /><span className="font-medium text-xs">Логика</span></div><span className="text-[10px] text-muted-foreground">{totalAnalysisBlocks}</span></TabsTrigger>
            <TabsTrigger value="tutorial" className="flex flex-col gap-1 py-3"><div className="flex items-center gap-1.5"><GraduationCap className="w-4 h-4" /><span className="font-medium text-xs">Учебник</span></div><span className="text-[10px] text-muted-foreground">14 разд.</span></TabsTrigger>
            <TabsTrigger value="diagram" className="flex flex-col gap-1 py-3"><div className="flex items-center gap-1.5"><Map className="w-4 h-4" /><span className="font-medium text-xs">Карта</span></div><span className="text-[10px] text-muted-foreground">Темы</span></TabsTrigger>
            <TabsTrigger value="bigdiagram" className="flex flex-col gap-1 py-3"><div className="flex items-center gap-1.5"><Network className="w-4 h-4" /><span className="font-medium text-xs">Дерево</span></div><span className="text-[10px] text-muted-foreground">Все темы</span></TabsTrigger>
            <TabsTrigger value="sync" className="flex flex-col gap-1 py-3"><div className="flex items-center gap-1.5"><Cloud className="w-4 h-4" /><span className="font-medium text-xs">Синхр.</span></div><span className="text-[10px] text-muted-foreground">Токен</span></TabsTrigger>
          </TabsList>

          <TabsContent value="anki" className="mt-0"><AnkiTrainer /></TabsContent>
          <TabsContent value="weak" className="mt-0"><WeakSpotsView /></TabsContent>
          <TabsContent value="exam" className="mt-0"><ExamView /></TabsContent>
          <TabsContent value="stats" className="mt-0"><StatsView /></TabsContent>
          <TabsContent value="mistakes" className="mt-0"><MistakesView /></TabsContent>
          <TabsContent value="favorites" className="mt-0"><FavoritesView /></TabsContent>
          <TabsContent value="mnemonics" className="mt-0"><MnemonicsView /></TabsContent>
          <TabsContent value="logic" className="mt-0"><AnalysisView /></TabsContent>
          <TabsContent value="tutorial" className="mt-0"><TutorialView /></TabsContent>
          <TabsContent value="diagram" className="mt-0"><TopicsDiagram /></TabsContent>
          <TabsContent value="bigdiagram" className="mt-0"><BigDiagram /></TabsContent>
          <TabsContent value="sync" className="mt-0"><SyncView /></TabsContent>
        </Tabs>
      </main>

      <footer className="border-t bg-gradient-to-b from-background to-indigo-50/40 dark:from-background dark:to-indigo-950/15 mt-auto">
        <div className="max-w-6xl mx-auto px-4 py-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
            <div className="space-y-2">
              <div className="font-semibold flex items-center gap-2 text-foreground">
                <span className="bg-indigo-100 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 rounded-lg p-1.5">
                  <Brain className="w-4 h-4" />
                </span>
                Тест + Ошибки
              </div>
              <p className="text-muted-foreground text-xs leading-relaxed pl-1">
                {TICKETS.length} вопросов с вариантами ответов. SM-2 алгоритм интервального повторения. Неправильные ответы попадают в «Ошибки» для отработки.
              </p>
            </div>
            <div className="space-y-2">
              <div className="font-semibold flex items-center gap-2 text-foreground">
                <span className="bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 rounded-lg p-1.5">
                  <Lightbulb className="w-4 h-4" />
                </span>
                Мнемотехники + Логика
              </div>
              <p className="text-muted-foreground text-xs leading-relaxed pl-1">
                {MNEMONICS.length} мнемоник + {totalAnalysisBlocks} блоков анализа. {PURE_MEMORY_TIPS.length} билетов только для запоминания.
              </p>
            </div>
            <div className="space-y-2">
              <div className="font-semibold flex items-center gap-2 text-foreground">
                <span className="bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 rounded-lg p-1.5">
                  <Star className="w-4 h-4" />
                </span>
                Избранное + Экзамен
              </div>
              <p className="text-muted-foreground text-xs leading-relaxed pl-1">
                Отмечайте сложные вопросы звёздочкой для повторения перед экзаменом. Тренируйтесь в режиме экзамена с таймером.
              </p>
            </div>
          </div>
          <div className="mt-6 pt-4 border-t text-xs text-muted-foreground text-center flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
            <span className="font-medium">1С:Профессионал по Бухгалтерии 8</span>
            <span className="opacity-40">·</span>
            <span><strong className="text-foreground tabular-nums">{TICKETS.length}</strong> вопросов в базе</span>
            <span className="opacity-40">·</span>
            <span className="text-indigo-600 dark:text-indigo-400">
              <Lightbulb className="w-3 h-3 inline mr-1" />
              Совет: сохраняйте прогресс через вкладку «Синхр.» перед закрытием браузера
            </span>
          </div>
        </div>
      </footer>
    </div>
  )
}
