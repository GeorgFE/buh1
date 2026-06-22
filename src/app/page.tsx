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
import { ThemeToggle } from '@/components/theme-toggle'
import { ALL_TICKETS as TICKETS, SECTIONS } from '@/lib/tickets-data'
import { MNEMONICS } from '@/lib/mnemonics-data'
import { GENERAL_STRATEGY, SECTIONS_ANALYSIS, PURE_MEMORY_TIPS } from '@/lib/analysis-data'
import { Brain, Sparkles, BookOpen, GraduationCap, Lightbulb, Star, AlertCircle, Map, Cloud, Network, BarChart3, Trophy } from 'lucide-react'

export default function Home() {
  const [tab, setTab] = useState('anki')
  const totalAnalysisBlocks = GENERAL_STRATEGY.length + SECTIONS_ANALYSIS.reduce((acc, s) => acc + s.blocks.length, 0)

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="border-b bg-gradient-to-r from-indigo-600 to-blue-600 text-white relative overflow-hidden">
        {/* Декоративный фоновый узор */}
        <div
          className="absolute inset-0 opacity-10 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 50%, rgba(255,255,255,0.4) 0%, transparent 50%), radial-gradient(circle at 80% 20%, rgba(255,255,255,0.3) 0%, transparent 40%), radial-gradient(circle at 60% 80%, rgba(255,255,255,0.25) 0%, transparent 45%)',
          }}
        />
        <div className="max-w-6xl mx-auto px-4 py-6 relative">
          <div className="flex items-start justify-between gap-3 mb-2">
            <div className="flex items-center gap-3">
              <div className="bg-white/15 backdrop-blur-sm text-white rounded-2xl p-2.5 shadow-lg ring-1 ring-white/20">
                <GraduationCap className="w-7 h-7" />
              </div>
              <div>
                <h1 className="text-2xl md:text-3xl font-bold tracking-tight">1С:Профессионал — Бухгалтерия</h1>
                <p className="text-sm text-white/80">Тренажёр · Тест · Экзамен · Ошибки · Избранное · Мнемотехники · Логика · Учебник · Статистика · Синхронизация</p>
              </div>
            </div>
            <ThemeToggle />
          </div>
          <div className="flex flex-wrap gap-2 mt-4">
            {SECTIONS.map(s => {
              const count = TICKETS.filter(t => t.section === s.id).length
              return <span key={s.id} className="text-xs px-3 py-1 rounded-full bg-white/10 backdrop-blur-sm border border-white/15 hover:bg-white/20 transition-colors">{s.id}: {s.short} · {count}/{s.total}</span>
            })}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full px-4 py-6">
        <Tabs value={tab} onValueChange={setTab} className="w-full">
          <TabsList className="grid grid-cols-3 md:grid-cols-11 mb-6 h-auto">
            <TabsTrigger value="anki" className="flex flex-col gap-1 py-3"><div className="flex items-center gap-1.5"><Brain className="w-4 h-4" /><span className="font-medium text-xs">Тест</span></div><span className="text-[10px] text-muted-foreground">{TICKETS.length}</span></TabsTrigger>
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

      <footer className="border-t bg-indigo-50/50 dark:bg-indigo-950/10 mt-auto">
        <div className="max-w-6xl mx-auto px-4 py-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div className="space-y-2"><div className="font-medium flex items-center gap-2"><Brain className="w-4 h-4 text-indigo-500" />Тест + Ошибки</div><p className="text-muted-foreground text-xs leading-relaxed">{TICKETS.length} вопросов с вариантами ответов. SM-2 алгоритм. Неправильные ответы попадают в «Ошибки».</p></div>
            <div className="space-y-2"><div className="font-medium flex items-center gap-2"><Lightbulb className="w-4 h-4 text-amber-500" />Мнемотехники + Логика</div><p className="text-muted-foreground text-xs leading-relaxed">{MNEMONICS.length} мнемоник + {totalAnalysisBlocks} блоков анализа. {PURE_MEMORY_TIPS.length} билетов только для запоминания.</p></div>
            <div className="space-y-2"><div className="font-medium flex items-center gap-2"><Star className="w-4 h-4 text-amber-500" />Избранное</div><p className="text-muted-foreground text-xs leading-relaxed">Отмечайте сложные вопросы звёздочкой для повторения перед экзаменом.</p></div>
          </div>
          <div className="mt-4 pt-4 border-t text-xs text-muted-foreground text-center">1С:Профессионал по Бухгалтерии 8 · {TICKETS.length} вопросов в базе · <span className="text-indigo-600 dark:text-indigo-400">Совет: сохраняйте прогресс через вкладку «Синхр.» перед закрытием браузера</span></div>
        </div>
      </footer>
    </div>
  )
}
