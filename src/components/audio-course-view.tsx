'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import {
  Headphones, Download, Loader2, CheckCircle2, AlertCircle, Zap,
  Clock, ListOrdered, Volume2, Play, RefreshCw, FileAudio,
} from 'lucide-react'

type SectionStatus = {
  id: number
  ready: boolean
  sizeKb: number
}

type CourseStatus = {
  sections: SectionStatus[]
  fullReady: boolean
  fullSizeKb: number
  summary: {
    totalTickets: number
    totalChunks: number
    totalMinutes6x: number
    sectionCount: number
  }
}

// Локальные данные разделов (для названий)
const SECTION_INFO: { id: number; title: string; short: string }[] = [
  { id: 1, title: 'Интерфейс программы 1С:Бухгалтерия 8', short: 'Интерфейс' },
  { id: 2, title: 'План счетов и аналитический учёт', short: 'План счетов' },
  { id: 3, title: 'Общие сведения, настройка программы', short: 'Настройка' },
  { id: 4, title: 'Учёт денежных средств', short: 'Деньги' },
  { id: 5, title: 'Расчёты с поставщиками и покупателями', short: 'Расчёты' },
  { id: 6, title: 'Покупки и продажи', short: 'Покупки/Продажи' },
  { id: 7, title: 'Учёт ТМЦ', short: 'ТМЦ' },
  { id: 8, title: 'Учёт производственных операций', short: 'Производство' },
  { id: 9, title: 'Учёт ОС и НМА', short: 'ОС и НМА' },
  { id: 10, title: 'Учёт персонала и ЗП', short: 'ЗП' },
  { id: 11, title: 'Учёт НДС', short: 'НДС' },
  { id: 12, title: 'Прочие операции, закрытие месяца, ЕНС', short: 'Прочее' },
  { id: 13, title: 'Отчёты', short: 'Отчёты' },
  { id: 14, title: 'Администрирование', short: 'Админ' },
]

export function AudioCourseView() {
  const [status, setStatus] = useState<CourseStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [generatingSection, setGeneratingSection] = useState<number | null>(null)
  const [generatingFull, setGeneratingFull] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [playingSection, setPlayingSection] = useState<number | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  // Загрузка статуса
  const fetchStatus = useCallback(async () => {
    try {
      const resp = await fetch('/api/audio-course/status')
      if (resp.ok) {
        const data = await resp.json()
        setStatus(data)
      }
    } catch (err) {
      console.error('fetchStatus error:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchStatus()
  }, [fetchStatus])

  // Генерация одного раздела
  const handleGenerateSection = useCallback(
    async (sectionId: number) => {
      setGeneratingSection(sectionId)
      setError(null)
      try {
        const resp = await fetch('/api/audio-course/full', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sectionId }),
        })
        if (!resp.ok) {
          const data = await resp.json().catch(() => null)
          throw new Error(data?.error || `HTTP ${resp.status}`)
        }
        await fetchStatus()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Ошибка генерации раздела')
      } finally {
        setGeneratingSection(null)
      }
    },
    [fetchStatus],
  )

  // Запуск последовательной генерации всех разделов
  const handleGenerateFull = useCallback(async () => {
    setGeneratingFull(true)
    setError(null)
    try {
      // Генерируем разделы по очереди (UI показывает прогресс)
      for (let id = 1; id <= 14; id++) {
        const existing = status?.sections.find((s) => s.id === id)
        if (existing?.ready) continue // пропускаем готовые

        setGeneratingSection(id)
        const resp = await fetch('/api/audio-course/full', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sectionId: id }),
        })
        if (!resp.ok) {
          const data = await resp.json().catch(() => null)
          throw new Error(data?.error || `HTTP ${resp.status} (раздел ${id})`)
        }
        setGeneratingSection(null)
        // Обновляем статус после каждого раздела
        await fetchStatus()
      }

      // Все разделы готовы — запускаем объединение в полный курс
      setGeneratingSection(null)
      const fullResp = await fetch('/api/audio-course/full')
      if (!fullResp.ok) {
        const data = await fullResp.json().catch(() => null)
        throw new Error(data?.error || 'Ошибка объединения')
      }
      await fetchStatus()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка генерации курса')
    } finally {
      setGeneratingFull(false)
      setGeneratingSection(null)
    }
  }, [fetchStatus, status])

  // Воспроизведение раздела
  const handlePlaySection = useCallback((sectionId: number) => {
    if (audioRef.current) {
      audioRef.current.pause()
    }
    setPlayingSection(sectionId)
    // Создаём новый audio element
    const audio = new Audio(`/api/audio-course/section/${sectionId}`)
    audio.playbackRate = 1.0
    audio.onended = () => setPlayingSection(null)
    audio.onerror = () => {
      setError('Ошибка воспроизведения раздела')
      setPlayingSection(null)
    }
    audioRef.current = audio
    void audio.play()
  }, [])

  const handleStopPlayback = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current = null
    }
    setPlayingSection(null)
  }, [])

  const totalReady = status?.sections.filter((s) => s.ready).length || 0
  const totalSections = status?.sections.length || 14
  const progressPercent = (totalReady / totalSections) * 100

  return (
    <div className="space-y-4">
      {/* Заголовок-карточка */}
      <Card className="border-2 border-emerald-200 dark:border-emerald-900 bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/20">
        <CardHeader className="pb-3">
          <div className="flex items-start gap-3">
            <div className="h-12 w-12 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-md flex-shrink-0">
              <Headphones className="h-6 w-6" />
            </div>
            <div className="flex-1 min-w-0">
              <CardTitle className="flex items-center gap-2 flex-wrap">
                Аудио-курс: все 780 вопросов за 19 минут
                <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <Zap className="h-2.5 w-2.5 mr-1" /> 6× скорость
                </Badge>
              </CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Все билеты 14 разделов озвучены и ускорены в 6 раз. Каждый раздел — ~1–4 минуты.
                Скачивайте MP3 и слушайте перед экзаменом.
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* Статистика */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <div className="rounded-lg bg-white/70 dark:bg-background/60 p-2.5 text-center">
              <div className="text-xl font-bold text-emerald-700 dark:text-emerald-300">
                {status?.summary.totalTickets || 780}
              </div>
              <div className="text-[10px] text-muted-foreground uppercase tracking-wide">Вопросов</div>
            </div>
            <div className="rounded-lg bg-white/70 dark:bg-background/60 p-2.5 text-center">
              <div className="text-xl font-bold text-emerald-700 dark:text-emerald-300">
                {status?.summary.sectionCount || 14}
              </div>
              <div className="text-[10px] text-muted-foreground uppercase tracking-wide">Разделов</div>
            </div>
            <div className="rounded-lg bg-white/70 dark:bg-background/60 p-2.5 text-center">
              <div className="text-xl font-bold text-emerald-700 dark:text-emerald-300">
                ≈{(status?.summary.totalMinutes6x || 19).toFixed(0)} мин
              </div>
              <div className="text-[10px] text-muted-foreground uppercase tracking-wide">Длительность</div>
            </div>
            <div className="rounded-lg bg-white/70 dark:bg-background/60 p-2.5 text-center">
              <div className="text-xl font-bold text-emerald-700 dark:text-emerald-300">
                {totalReady}/{totalSections}
              </div>
              <div className="text-[10px] text-muted-foreground uppercase tracking-wide">Готово</div>
            </div>
          </div>

          {/* Прогресс генерации */}
          {generatingFull && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  {generatingSection
                    ? `Генерация раздела ${generatingSection}...`
                    : 'Объединение разделов...'}
                </span>
                <span className="tabular-nums">{Math.round(progressPercent)}%</span>
              </div>
              <Progress value={progressPercent} className="h-2" />
              <p className="text-[10px] text-muted-foreground">
                Генерация идёт последовательно: ~1–4 мин на раздел (облачный TTS + ускорение 6×).
                Уже готово {totalReady} из {totalSections}. Не закрывайте вкладку.
              </p>
            </div>
          )}

          {/* Кнопки управления */}
          <div className="flex flex-wrap gap-2">
            {status?.fullReady ? (
              <>
                <Button asChild className="bg-emerald-600 hover:bg-emerald-700">
                  <a href="/api/audio-course/full" download="1c-pro-audio-course-6x.mp3">
                    <Download className="h-4 w-4 mr-1.5" />
                    Скачать весь курс (MP3)
                  </a>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => window.open('/api/audio-course/full', '_blank')}
                  className="border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-300"
                >
                  <Play className="h-3.5 w-3.5 mr-1" />
                  Слушать онлайн
                </Button>
                <Badge variant="outline" className="text-[10px] h-7 px-2 bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <FileAudio className="h-3 w-3 mr-1" />
                  {status.fullSizeKb > 1024
                    ? `${(status.fullSizeKb / 1024).toFixed(1)} МБ`
                    : `${status.fullSizeKb} КБ`}
                </Badge>
              </>
            ) : (
              <Button
                onClick={handleGenerateFull}
                disabled={generatingFull}
                className="bg-emerald-600 hover:bg-emerald-700"
              >
                {generatingFull ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <Zap className="h-4 w-4 mr-1.5" />
                )}
                {generatingFull ? 'Генерация...' : 'Сгенерировать весь курс'}
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={fetchStatus} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} />
              Обновить
            </Button>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-md bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 px-2.5 py-1.5">
              <AlertCircle className="h-3.5 w-3.5 flex-shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <p className="text-[11px] text-rose-800 dark:text-rose-200">{error}</p>
            </div>
          )}

          {/* Технические детали */}
          <div className="flex items-start gap-1.5 text-[10px] text-muted-foreground/70">
            <AlertCircle className="h-3 w-3 flex-shrink-0 mt-0.5" />
            <p>
              <b>Как это работает:</b> облачный TTS генерирует речь на скорости 2× (максимум SDK),
              затем ffmpeg ускоряет ещё в 3 раза (фильтр <code className="px-0.5 rounded bg-muted">atempo=3.0</code>).
              Итоговая скорость: <b>6×</b>. Каждый раздел кэшируется — повторное скачивание мгновенное.
              Голос: Тонтон (тёплый, дружелюбный).
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Сетка разделов */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ListOrdered className="h-4 w-4" />
            Разделы курса
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Генерируйте разделы по отдельности или все сразу. Кэш сохраняется до перезапуска сервера.
          </p>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-8 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin mr-2" />
              Загрузка статуса...
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SECTION_INFO.map((section) => {
                const stat = status?.sections.find((s) => s.id === section.id)
                const ready = stat?.ready || false
                const isGenerating = generatingSection === section.id
                const isPlaying = playingSection === section.id
                return (
                  <div
                    key={section.id}
                    className={`rounded-lg border p-2.5 transition-colors ${
                      ready
                        ? 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-800 dark:bg-emerald-950/20'
                        : 'border-border bg-background'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <div
                        className={`flex-shrink-0 h-7 w-7 rounded-full flex items-center justify-center text-[11px] font-bold ${
                          ready
                            ? 'bg-emerald-500 text-white'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {ready ? <CheckCircle2 className="h-4 w-4" /> : section.id}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-medium truncate">
                            S{section.id}. {section.short}
                          </span>
                          {ready && stat && (
                            <Badge variant="outline" className="text-[9px] h-4 px-1 py-0 bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300">
                              {stat.sizeKb > 1024
                                ? `${(stat.sizeKb / 1024).toFixed(1)} МБ`
                                : `${stat.sizeKb} КБ`}
                            </Badge>
                          )}
                        </div>
                        <p className="text-[10px] text-muted-foreground line-clamp-1 mt-0.5">
                          {section.title}
                        </p>
                      </div>
                    </div>
                    <Separator className="my-2" />
                    <div className="flex items-center gap-1">
                      {ready ? (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px] border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-300"
                            onClick={() => isPlaying ? handleStopPlayback() : handlePlaySection(section.id)}
                          >
                            {isPlaying ? (
                              <>
                                <Volume2 className="h-3 w-3 mr-1" /> Стоп
                              </>
                            ) : (
                              <>
                                <Play className="h-3 w-3 mr-1" /> Слушать
                              </>
                            )}
                          </Button>
                          <Button asChild size="sm" variant="ghost" className="h-7 text-[11px]">
                            <a href={`/api/audio-course/section/${section.id}`} download>
                              <Download className="h-3 w-3 mr-1" /> MP3
                            </a>
                          </Button>
                        </>
                      ) : isGenerating ? (
                        <Button size="sm" variant="outline" disabled className="h-7 text-[11px]">
                          <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                          Генерация...
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-[11px]"
                          onClick={() => handleGenerateSection(section.id)}
                          disabled={generatingSection !== null}
                        >
                          <Zap className="h-3 w-3 mr-1" />
                          Сгенерировать
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Встроенный аудио-плеер */}
      {playingSection && (
        <Card className="border-2 border-emerald-300 dark:border-emerald-700 bg-emerald-50/60 dark:bg-emerald-950/30">
          <CardContent className="py-3">
            <div className="flex items-center gap-2">
              <Volume2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
              <span className="text-xs font-medium text-emerald-800 dark:text-emerald-200">
                Раздел {playingSection}: {SECTION_INFO.find((s) => s.id === playingSection)?.title}
              </span>
              <Button size="sm" variant="ghost" className="h-6 ml-auto text-[11px]" onClick={handleStopPlayback}>
                Закрыть
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
