'use client'
import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Clock, Target, Lightbulb, AlertTriangle, CheckCircle2, BookOpen, ChevronDown, ChevronUp, GraduationCap, Zap, ChevronsDownUp, ChevronsUpDown } from 'lucide-react'
import { TUTORIALS } from '@/lib/tutorials-data'
import { ALL_TICKETS as TICKETS } from '@/lib/tickets-data'
import { useCollapseState } from '@/lib/collapse-state'

const difficultyColors: Record<string, string> = {
  'Лёгкий': 'bg-emerald-100 text-emerald-700 border-emerald-200',
  'Средний': 'bg-amber-100 text-amber-700 border-amber-200',
  'Сложный': 'bg-orange-100 text-orange-700 border-orange-200',
  'Очень сложный': 'bg-red-100 text-red-700 border-red-200',
}

export function TutorialView() {
  const [activeSection, setActiveSection] = useState<number | null>(null)
  // Сворачиваемые темы (id: sectionId-topicIdx), по умолчанию закрыты
  const topics = useCollapseState('tutorial-topics')

  const getTicketCount = (sid: number) => TICKETS.filter(t => t.section === sid).length

  if (activeSection !== null) {
    const tutorial = TUTORIALS.find(t => t.sectionId === activeSection)
    if (!tutorial) return null
    const allTopicIds = tutorial.topics.map((_, idx) => `${tutorial.sectionId}-${idx}`)
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <Button variant="ghost" size="sm" onClick={() => setActiveSection(null)}>← Назад</Button>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => topics.openAll(allTopicIds)}>
              <ChevronsUpDown className="w-3.5 h-3.5 mr-1" />
              Развернуть все
            </Button>
            <Button variant="outline" size="sm" onClick={() => topics.closeAll()}>
              <ChevronsDownUp className="w-3.5 h-3.5 mr-1" />
              Свернуть все
            </Button>
          </div>
        </div>
        <Card className="bg-indigo-50 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-900">
          <CardContent className="pt-6 space-y-4">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Badge variant="outline" className="font-mono">Раздел {tutorial.sectionId}</Badge>
                  <Badge variant="outline" className={difficultyColors[tutorial.difficulty]}>{tutorial.difficulty}</Badge>
                  <Badge variant="outline" className="text-xs"><Clock className="w-3 h-3 mr-1" />{tutorial.totalTime}</Badge>
                </div>
                <h2 className="text-xl font-bold mb-2">{tutorial.title}</h2>
                <div className="flex items-start gap-2 text-sm"><Target className="w-4 h-4 text-indigo-500 flex-shrink-0 mt-0.5" /><span className="text-muted-foreground"><strong>Цель:</strong> {tutorial.goal}</span></div>
              </div>
            </div>
            <Separator />
            <div className="p-3 bg-indigo-100/50 dark:bg-indigo-950/50 rounded-lg">
              <div className="text-xs font-medium text-indigo-700 dark:text-indigo-300 uppercase tracking-wide mb-1 flex items-center gap-1"><Lightbulb className="w-3 h-3" /> Главная идея</div>
              <div className="text-sm leading-relaxed">{tutorial.bigIdea}</div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary"><BookOpen className="w-3 h-3 mr-1" />{tutorial.topics.length} тем</Badge>
              <Badge variant="secondary"><Zap className="w-3 h-3 mr-1" />{tutorial.mustRemember.length} фактов</Badge>
              <Badge variant="outline" className="ml-auto">Открыто тем: {topics.openCount}/{tutorial.topics.length}</Badge>
            </div>
          </CardContent>
        </Card>
        <div className="space-y-3">
          <h3 className="text-lg font-semibold flex items-center gap-2"><BookOpen className="w-5 h-5" />Темы</h3>
          {tutorial.topics.map((topic, idx) => {
            const tid = `${tutorial.sectionId}-${idx}`; const isExp = topics.isOpen(tid)
            return (
              <Card key={tid}>
                <CardHeader className="pb-3 cursor-pointer" onClick={() => topics.toggle(tid)}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1">
                      <CardTitle className="text-base leading-snug">{idx + 1}. {topic.title}</CardTitle>
                      <CardDescription className="text-xs mt-1 line-clamp-2">{topic.description}</CardDescription>
                    </div>
                    <Button variant="ghost" size="sm" className="flex-shrink-0">{isExp ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}</Button>
                  </div>
                </CardHeader>
                {isExp && <CardContent className="pt-0 space-y-4">
                  <Separator />
                  <div><div className="text-xs font-medium text-emerald-700 dark:text-emerald-300 uppercase tracking-wide mb-2 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Ключевые тезисы</div>
                    <ul className="space-y-1.5">{topic.keyPoints.map((p, i) => <li key={i} className="text-sm flex items-start gap-2"><span className="text-emerald-500 font-bold">✓</span><span>{p}</span></li>)}</ul></div>
                  <div className="p-3 bg-red-50 dark:bg-red-950/30 rounded-lg border border-red-200 dark:border-red-900"><div className="text-xs font-medium text-red-700 dark:text-red-300 uppercase tracking-wide mb-2 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> Частые ошибки</div>
                    <ul className="space-y-1.5">{topic.commonMistakes.map((m, i) => <li key={i} className="text-sm text-red-800 dark:text-red-200 flex items-start gap-2"><span className="text-red-500 font-bold">✗</span><span>{m}</span></li>)}</ul></div>
                </CardContent>}
              </Card>
            )
          })}
        </div>
        <Card className="bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900"><CardContent className="pt-6"><div className="flex items-start gap-3"><Target className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" /><div><h4 className="font-semibold text-amber-900 dark:text-amber-100 mb-1">Стратегия</h4><p className="text-sm text-amber-800 dark:text-amber-200">{tutorial.examStrategy}</p></div></div></CardContent></Card>
        <Card className="bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900"><CardContent className="pt-6"><div className="flex items-start gap-3"><CheckCircle2 className="w-5 h-5 text-emerald-500 flex-shrink-0 mt-0.5" /><div className="flex-1"><h4 className="font-semibold text-emerald-900 dark:text-emerald-100 mb-2">Обязательно запомнить</h4>
          <ul className="space-y-1.5">{tutorial.mustRemember.map((item, i) => <li key={i} className="text-sm text-emerald-800 dark:text-emerald-200 flex items-start gap-2"><span className="text-emerald-500 font-bold">✓</span><span>{item}</span></li>)}</ul></div></div></CardContent></Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <Card className="bg-indigo-50 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-900"><CardContent className="pt-6"><div className="flex items-start gap-3"><div className="bg-indigo-500 text-white rounded-full p-2 flex-shrink-0"><GraduationCap className="w-5 h-5" /></div><div><h3 className="font-semibold text-indigo-900 dark:text-indigo-100 mb-1">Учебник по 14 разделам</h3><p className="text-sm text-indigo-800 dark:text-indigo-200">Каждый раздел: главная идея, темы с тезисами и ошибками, стратегия и обязательные факты. Сворачивай темы, которые уже освоил — положение запоминается.</p></div></div></CardContent></Card>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {TUTORIALS.map(t => (
          <Card key={t.sectionId} className="cursor-pointer hover:shadow-md hover:border-primary transition-all flex flex-col" onClick={() => setActiveSection(t.sectionId)}>
            <CardHeader className="pb-3"><div className="flex items-start justify-between gap-2"><div className="flex items-center gap-2"><Badge variant="outline" className="font-mono">{t.sectionId}</Badge><Badge variant="outline" className={difficultyColors[t.difficulty]}>{t.difficulty}</Badge></div><div className="flex items-center gap-1 text-xs text-muted-foreground"><Clock className="w-3 h-3" />{t.totalTime}</div></div>
            <CardTitle className="text-base leading-snug mt-2">{t.shortTitle}</CardTitle><CardDescription className="text-xs line-clamp-2">{t.goal}</CardDescription></CardHeader>
            <CardContent className="flex-1 pb-3"><div className="text-xs text-muted-foreground mb-2"><strong>Главная идея:</strong> {t.bigIdea.slice(0, 100)}...</div>
            <div className="flex flex-wrap gap-1 mt-2"><Badge variant="secondary" className="text-[10px]"><BookOpen className="w-3 h-3 mr-1" />{t.topics.length} тем</Badge><Badge variant="secondary" className="text-[10px]"><Zap className="w-3 h-3 mr-1" />{t.mustRemember.length} фактов</Badge><Badge variant="secondary" className="text-[10px]">{getTicketCount(t.sectionId)} билетов</Badge></div></CardContent>
            <CardFooter className="pt-0"><Button variant="ghost" size="sm" className="w-full text-primary">Открыть →</Button></CardFooter>
          </Card>
        ))}
      </div>
    </div>
  )
}

