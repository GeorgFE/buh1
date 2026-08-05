'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { Slider } from '@/components/ui/slider'
import {
  Volume2, Play, Pause, Square, Loader2, SkipForward, SkipBack,
  Gauge, AudioLines, AlertCircle, Globe, Cloud, Languages, Info,
  Zap, Snail,
} from 'lucide-react'

/**
 * AudioNarration — клиентский плеер для озвучивания длинного текста.
 *
 * Поддерживает ДВА движка озвучивания:
 *
 * 1. «browser» — Web Speech API (speechSynthesis).
 *    Использует голоса операционной системы (Microsoft Irina, Google русский,
 *    Apple Milena, Yandex и т.д.). Нативное русское произношение, без лимитов,
 *    без сети. Доступно, если в ОС установлен хотя бы один ru-RU голос.
 *
 * 2. «cloud» — z-ai-web-dev-sdk через /api/tts.
 *    Облачный TTS с 7 голосами (китайскими/английским). Работает везде,
 *    но произношение русского — с китайским акцентом.
 *
 * Авто-определение: если в браузере есть ru-RU голоса → выбираем «browser».
 * Иначе — «cloud».
 *
 * Текст разбивается на чанки по границам предложений.
 */

type CloudVoice = 'tongtong' | 'chuichui' | 'xiaochen' | 'jam' | 'kazi' | 'douji' | 'luodo'

type Engine = 'browser' | 'cloud'

const CLOUD_VOICES: { value: CloudVoice; label: string; desc: string }[] = [
  { value: 'tongtong', label: 'Тонтон', desc: 'Тёплый, дружелюбный (по умолчанию)' },
  { value: 'xiaochen', label: 'Сяочэнь', desc: 'Спокойный, профессиональный' },
  { value: 'chuichui', label: 'Чуичуи', desc: 'Бодрый, живой' },
  { value: 'kazi', label: 'Кази', desc: 'Чёткий, стандартный' },
  { value: 'douji', label: 'Доуцзи', desc: 'Естественный, плавный' },
  { value: 'luodo', label: 'Луодо', desc: 'Выразительный, эмоциональный' },
  { value: 'jam', label: 'Джем', desc: 'Английское произношение' },
]

// Пресеты скорости: от медленного до очень быстрого.
// Браузерный движок поддерживает 0.1–10, облачный — только 0.5–2.0.
const SPEED_PRESETS = [0.75, 1.0, 1.25, 1.5, 1.75, 2.0, 2.5, 3.0, 3.5, 4.0]

// Размер чанка зависит от движка:
// - browser: speechSynthesis не имеет лимита на длину текста, используем
//   большие чанки чтобы запись воспринималась как единый поток.
// - cloud: z-ai SDK лимит 1024 символа на запрос — оставляем 950.
const CHUNK_SIZE_CLOUD = 950
const CHUNK_SIZE_BROWSER = 4000

// Лимиты движков
const CLOUD_MIN_SPEED = 0.5
const CLOUD_MAX_SPEED = 2.0
const BROWSER_MIN_SPEED = 0.5
const BROWSER_MAX_SPEED = 4.0

/** Возвращает эффективную скорость с учётом лимитов движка */
function clampSpeed(value: number, eng: Engine): number {
  const min = eng === 'cloud' ? CLOUD_MIN_SPEED : BROWSER_MIN_SPEED
  const max = eng === 'cloud' ? CLOUD_MAX_SPEED : BROWSER_MAX_SPEED
  if (!Number.isFinite(value)) return 1.0
  return Math.max(min, Math.min(max, value))
}

const LS_ENGINE_KEY = '1c-pro-tts-engine'
const LS_CLOUD_VOICE_KEY = '1c-pro-tts-cloud-voice'
const LS_BROWSER_VOICE_KEY = '1c-pro-tts-browser-voice'
const LS_SPEED_KEY = '1c-pro-tts-speed'

/** Хэш строки (FNV-1a, 32-битный) — для ключа кэша */
function hashStr(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

/**
 * Разбивает длинный текст на чанки ≤ maxLength символов
 * по границам предложений (для русского языка: .!? в конце).
 */
export function splitIntoChunks(text: string, maxLength = 950): string[] {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= maxLength) return [clean]

  const chunks: string[] = []
  const sentences = clean.match(/[^.!?…]+[.!?…]+|\S+$/g) || [clean]

  let current = ''
  for (const sentence of sentences) {
    const s = sentence.trim()
    if (!s) continue
    if (s.length > maxLength) {
      if (current) {
        chunks.push(current.trim())
        current = ''
      }
      const words = s.split(' ')
      let w = ''
      for (const word of words) {
        if ((w + ' ' + word).trim().length > maxLength) {
          if (w) chunks.push(w.trim())
          w = word
        } else {
          w = (w + ' ' + word).trim()
        }
      }
      if (w) chunks.push(w.trim())
      continue
    }
    if ((current + ' ' + s).trim().length <= maxLength) {
      current = (current + ' ' + s).trim()
    } else {
      if (current) chunks.push(current.trim())
      current = s
    }
  }
  if (current) chunks.push(current.trim())
  return chunks.filter(Boolean)
}

type AudioNarrationProps = {
  /** Полный текст для озвучивания */
  text: string
  /** Заголовок плеера (например, «Озвучка модуля M4») */
  title?: string
  /** compact — компактный режим (одна строка с кнопками) */
  compact?: boolean
  /** className для корневого div */
  className?: string
}

type PlaybackState = 'idle' | 'loading' | 'playing' | 'paused' | 'error'

type BrowserVoiceInfo = {
  name: string
  lang: string
  voiceURI: string
  isLocal: boolean
  isDefault: boolean
}

function loadStored<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function saveStored<T>(key: string, value: T) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // ignore
  }
}

export function AudioNarration({
  text,
  title = 'Озвучка',
  compact = false,
  className,
}: AudioNarrationProps) {
  // ===== Движок и голоса =====
  const [engine, setEngine] = useState<Engine>(() => loadStored<Engine>(LS_ENGINE_KEY, 'cloud'))
  const [browserVoices, setBrowserVoices] = useState<BrowserVoiceInfo[]>([])
  const [cloudVoice, setCloudVoice] = useState<CloudVoice>(() =>
    loadStored<CloudVoice>(LS_CLOUD_VOICE_KEY, 'tongtong'),
  )
  const [browserVoiceURI, setBrowserVoiceURI] = useState<string>(() =>
    loadStored<string>(LS_BROWSER_VOICE_KEY, ''),
  )
  const [speed, setSpeed] = useState<number>(() => loadStored<number>(LS_SPEED_KEY, 1.0))
  const [browserSupported, setBrowserSupported] = useState<boolean>(true)

  // Размер чанка зависит от движка: для браузера — больше (меньше частей),
  // для облака — 950 (лимит API). Чанки пересчитываются при смене движка.
  const chunks = useMemo(
    () => splitIntoChunks(text, engine === 'browser' ? CHUNK_SIZE_BROWSER : CHUNK_SIZE_CLOUD),
    [text, engine],
  )

  const [state, setState] = useState<PlaybackState>('idle')
  const [currentIndex, setCurrentIndex] = useState(0)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Refs для cloud-движка
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const cacheRef = useRef<Map<string, string>>(new Map())
  // Refs для browser-движка
  const currentUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null)

  const mountedRef = useRef(true)
  const abortTokenRef = useRef(0)

  // ===== Загрузка голосов браузера =====
  useEffect(() => {
    mountedRef.current = true

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setBrowserSupported(false)
      // Если выбрал browser, а он не поддерживается — откат
      setEngine((cur) => (cur === 'browser' ? 'cloud' : cur))
      return
    }

    const loadVoices = () => {
      const all = window.speechSynthesis.getVoices()
      // Приоритет: ru-RU сначала, потом любые ru-*, потом en-US как запас
      const ru = all
        .filter((v) => v.lang.toLowerCase().startsWith('ru'))
        .map((v) => ({
          name: v.name,
          lang: v.lang,
          voiceURI: v.voiceURI,
          isLocal: v.localService,
          isDefault: v.default,
        }))
      setBrowserVoices(ru)

      // Авто-выбор движка при первом запуске:
      // если выбранный движок не был сохранён ранее и есть ru-голоса → browser
      const savedEngine = localStorage.getItem(LS_ENGINE_KEY)
      if (!savedEngine) {
        const preferred = ru.length > 0 ? 'browser' : 'cloud'
        setEngine(preferred)
        saveStored(LS_ENGINE_KEY, preferred)
      } else if (savedEngine === '"browser"' && ru.length === 0) {
        // Голосов нет — откат
        setEngine('cloud')
        saveStored(LS_ENGINE_KEY, 'cloud')
      }

      // Авто-выбор голоса по умолчанию
      setBrowserVoiceURI((cur) => {
        if (cur && ru.some((v) => v.voiceURI === cur)) return cur
        // Предпочитаем локальный (не сетевой) голос
        const local = ru.find((v) => v.isLocal)
        const def = ru.find((v) => v.isDefault) || ru[0]
        const chosen = (local || def || ru[0])?.voiceURI || ''
        if (chosen) saveStored(LS_BROWSER_VOICE_KEY, chosen)
        return chosen
      })
    }

    loadVoices()
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices)
    // Иногда getVoices() пустой при первом вызове — пробуем ещё раз
    const retry = setTimeout(loadVoices, 500)

    return () => {
      mountedRef.current = false
      clearTimeout(retry)
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices)
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [])

  // ===== Инициализация HTMLAudioElement (для cloud) =====
  useEffect(() => {
    if (engine !== 'cloud') return
    const audio = new Audio()
    audio.preload = 'auto'
    audioRef.current = audio

    const handleEnded = () => {
      if (!mountedRef.current) return
      setCurrentIndex((prev) => {
        const next = prev + 1
        if (next >= chunks.length) {
          setState('idle')
          return 0
        }
        void playChunkCloud(next)
        return next
      })
    }
    const handleError = () => {
      if (!mountedRef.current) return
      setErrorMsg('Ошибка воспроизведения аудио. Попробуйте другой голос или скорость.')
      setState('error')
    }

    audio.addEventListener('ended', handleEnded)
    audio.addEventListener('error', handleError)

    return () => {
      audio.pause()
      audio.removeEventListener('ended', handleEnded)
      audio.removeEventListener('error', handleError)
    }
  }, [engine])

  // ===== Сброс при смене текста =====
  useEffect(() => {
    stopAll()
    setState('idle')
    setCurrentIndex(0)
    setErrorMsg(null)
  }, [text])

  // ===== Сброс при смене движка/голоса/скорости =====
  useEffect(() => {
    stopAll()
    setState('idle')
    setCurrentIndex(0)
    setErrorMsg(null)
  }, [engine, cloudVoice, browserVoiceURI, speed])

  // Сохраняем выбор пользователя
  useEffect(() => saveStored(LS_ENGINE_KEY, engine), [engine])
  useEffect(() => saveStored(LS_CLOUD_VOICE_KEY, cloudVoice), [cloudVoice])
  useEffect(() => saveStored(LS_BROWSER_VOICE_KEY, browserVoiceURI), [browserVoiceURI])
  useEffect(() => saveStored(LS_SPEED_KEY, speed), [speed])

  // ===== Очистка blob-URL при размонтировании =====
  useEffect(() => {
    return () => {
      cacheRef.current.forEach((url) => URL.revokeObjectURL(url))
      cacheRef.current.clear()
    }
  }, [])

  // ===== Cloud-движок: fetch + playback =====
  // Скорость ограничивается лимитом облачного TTS (0.5–2.0).
  // Если пользователь выбрал >2.0 (доступно только в browser-движке),
  // при использовании cloud автоматически ограничиваем до 2.0.
  const effectiveCloudSpeed = clampSpeed(speed, 'cloud')
  const effectiveBrowserSpeed = clampSpeed(speed, 'browser')

  const fetchChunkCloud = useCallback(
    async (chunk: string, token: number): Promise<string | null> => {
      const cacheKey = `${cloudVoice}:${effectiveCloudSpeed}:${hashStr(chunk)}`
      const cached = cacheRef.current.get(cacheKey)
      if (cached) return cached

      try {
        const resp = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: chunk, voice: cloudVoice, speed: effectiveCloudSpeed }),
        })
        if (token !== abortTokenRef.current) return null
        if (!resp.ok) {
          const data = await resp.json().catch(() => null)
          throw new Error(data?.error || `HTTP ${resp.status}`)
        }
        const blob = await resp.blob()
        const url = URL.createObjectURL(blob)
        cacheRef.current.set(cacheKey, url)
        return url
      } catch (err) {
        if (token !== abortTokenRef.current) return null
        throw err
      }
    },
    [cloudVoice, effectiveCloudSpeed],
  )

  const playChunkCloud = useCallback(
    async (index: number) => {
      if (!audioRef.current || !mountedRef.current) return
      if (index < 0 || index >= chunks.length) return

      const token = ++abortTokenRef.current
      const chunk = chunks[index]
      setCurrentIndex(index)
      // Если следующий чанк ещё не в кэше — показываем loading,
      // иначе воспроизводим сразу (бесшовно).
      const nextKey = `${cloudVoice}:${effectiveCloudSpeed}:${hashStr(chunk)}`
      const isCached = cacheRef.current.has(nextKey)
      setState(isCached ? 'playing' : 'loading')
      setErrorMsg(null)

      try {
        const url = await fetchChunkCloud(chunk, token)
        if (token !== abortTokenRef.current) return
        if (!url) return

        const audio = audioRef.current
        audio.src = url
        await audio.play()
        if (token !== abortTokenRef.current) return
        if (mountedRef.current) setState('playing')

        // ===== Предзагрузка следующего чанка (бесшовное воспроизведение) =====
        // Пока играет текущий чанк, в фоне загружаем следующий,
        // чтобы к моменту окончания текущего следующий был уже в кэше.
        if (index + 1 < chunks.length) {
          const nextChunk = chunks[index + 1]
          const nextCacheKey = `${cloudVoice}:${effectiveCloudSpeed}:${hashStr(nextChunk)}`
          if (!cacheRef.current.has(nextCacheKey)) {
            void fetchChunkCloud(nextChunk, token).catch(() => {
              // Тихо игнорируем ошибку предзагрузки — загрузим при необходимости
            })
          }
        }
      } catch (err) {
        if (token !== abortTokenRef.current) return
        console.error('playChunkCloud error:', err)
        setErrorMsg(err instanceof Error ? err.message : 'Не удалось озвучить текст')
        setState('error')
      }
    },
    [chunks, fetchChunkCloud, cloudVoice, effectiveCloudSpeed],
  )

  // ===== Browser-движок: SpeechSynthesisUtterance =====
  const playChunkBrowser = useCallback(
    (index: number) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
      if (index < 0 || index >= chunks.length) return

      const synth = window.speechSynthesis
      // Отменяем всё, что могло играть
      synth.cancel()

      const token = ++abortTokenRef.current
      const chunk = chunks[index]
      setCurrentIndex(index)
      setState('loading')
      setErrorMsg(null)

      // Небольшая задержка чтобы cancel() успел отработать
      setTimeout(() => {
        if (token !== abortTokenRef.current) return

        const utterance = new SpeechSynthesisUtterance(chunk)
        utterance.lang = 'ru-RU'
        utterance.rate = effectiveBrowserSpeed // 0.1..10, 1.0 = normal (лимит 0.5–4.0)
        utterance.pitch = 1.0
        utterance.volume = 1.0

        // Выбор конкретного голоса
        if (browserVoiceURI) {
          const allVoices = synth.getVoices()
          const match = allVoices.find((v) => v.voiceURI === browserVoiceURI)
          if (match) {
            try {
              utterance.voice = match
            } catch {
              // В некоторых окружениях (например, headless-браузер с моком)
              // объект голоса может не быть настоящим SpeechSynthesisVoice.
              // В этом случае полагаемся на utterance.lang = 'ru-RU'.
            }
          }
        }

        utterance.onstart = () => {
          if (token !== abortTokenRef.current) return
          if (mountedRef.current) setState('playing')
        }
        utterance.onend = () => {
          if (token !== abortTokenRef.current) return
          if (!mountedRef.current) return
          const next = currentIndex + 1
          if (next >= chunks.length) {
            setState('idle')
            setCurrentIndex(0)
            return
          }
          playChunkBrowser(next)
        }
        utterance.onerror = (e) => {
          if (token !== abortTokenRef.current) return
          if (!mountedRef.current) return
          // Если ошибка "interrupted" или "canceled" — это нормально, мы сами отменили
          const errType = (e as SpeechSynthesisErrorEvent).error
          if (errType === 'interrupted' || errType === 'canceled') return
          console.error('speechSynthesis error:', errType)
          setErrorMsg(`Ошибка синтеза речи: ${errType}. Попробуйте другой голос.`)
          setState('error')
        }

        currentUtteranceRef.current = utterance
        synth.speak(utterance)
      }, 50)
    },
    [chunks, effectiveBrowserSpeed, browserVoiceURI, currentIndex],
  )

  // ===== Общие контролы =====
  const stopAll = useCallback(() => {
    abortTokenRef.current++
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.src = ''
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    currentUtteranceRef.current = null
  }, [])

  const playChunk = useCallback(
    (index: number) => {
      if (engine === 'browser') {
        playChunkBrowser(index)
      } else {
        void playChunkCloud(index)
      }
    },
    [engine, playChunkBrowser, playChunkCloud],
  )

  const handlePlayPause = useCallback(() => {
    if (engine === 'browser') {
      const synth = window.speechSynthesis
      if (state === 'playing') {
        synth.pause()
        setState('paused')
        return
      }
      if (state === 'paused') {
        synth.resume()
        setState('playing')
        return
      }
      playChunk(currentIndex)
      return
    }

    // cloud
    const audio = audioRef.current
    if (!audio) return
    if (state === 'playing') {
      audio.pause()
      setState('paused')
      return
    }
    if (state === 'paused') {
      void audio.play().then(() => mountedRef.current && setState('playing'))
      return
    }
    void playChunkCloud(currentIndex)
  }, [engine, state, currentIndex, playChunk, playChunkCloud])

  const handleStop = useCallback(() => {
    stopAll()
    setState('idle')
    setCurrentIndex(0)
    setErrorMsg(null)
  }, [stopAll])

  const handleSkip = useCallback(
    (delta: number) => {
      const next = Math.max(0, Math.min(chunks.length - 1, currentIndex + delta))
      if (next === currentIndex) return
      playChunk(next)
    },
    [currentIndex, chunks.length, playChunk],
  )

  // ===== Кэш-статистика (только для cloud) =====
  const cacheStats = useMemo(() => {
    if (engine !== 'cloud') return { cached: 0, total: chunks.length }
    const total = chunks.length
    const cached = chunks.filter((c) =>
      cacheRef.current.has(`${cloudVoice}:${effectiveCloudSpeed}:${hashStr(c)}`),
    ).length
    return { cached, total }
  }, [chunks, cloudVoice, effectiveCloudSpeed, engine, state])

  // ===== Оценка длительности воспроизведения =====
  // Русская речь ≈ 900 символов в минуту при скорости 1×.
  // Показываем «≈12 мин» вместо «30 частей» — воспринимается как одна запись.
  const estDurationMin = useMemo(() => {
    const effSpeed = engine === 'cloud' ? effectiveCloudSpeed : effectiveBrowserSpeed
    const charsPerMin = 900 * effSpeed
    return Math.max(1, Math.round(text.length / charsPerMin))
  }, [text, engine, effectiveCloudSpeed, effectiveBrowserSpeed])

  if (chunks.length === 0) {
    return null
  }

  const isLoading = state === 'loading'
  const isPlaying = state === 'playing'
  const isPaused = state === 'paused'
  const isError = state === 'error'

  const currentChunkText = chunks[currentIndex] || ''

  // Короткое название выбранного голоса
  const selectedVoiceLabel =
    engine === 'browser'
      ? browserVoices.find((v) => v.voiceURI === browserVoiceURI)?.name || 'По умолчанию'
      : CLOUD_VOICES.find((v) => v.value === cloudVoice)?.label || 'Тонтон'

  // ===== Compact mode =====
  if (compact) {
    return (
      <div className={`flex flex-wrap items-center gap-2 ${className || ''}`}>
        <Button
          size="sm"
          variant="outline"
          onClick={handlePlayPause}
          disabled={isLoading}
          className="h-8 border-violet-300 text-violet-700 hover:bg-violet-50 dark:border-violet-700 dark:text-violet-300 dark:hover:bg-violet-950/30"
        >
          {isLoading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : isPlaying ? (
            <Pause className="h-3.5 w-3.5" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          <span className="ml-1 text-xs">
            {isPlaying ? 'Пауза' : isPaused ? 'Дальше' : 'Слушать'}
          </span>
        </Button>
        {(isPlaying || isPaused || isLoading) && (
          <Badge variant="outline" className="text-[10px] h-5">
            ≈{Math.round(estDurationMin * (currentIndex / chunks.length))}/{estDurationMin} мин
          </Badge>
        )}
        {(isPlaying || isPaused || isLoading) && (
          <Button
            size="sm"
            variant="ghost"
            onClick={handleStop}
            className="h-8 px-2"
            title="Стоп"
          >
            <Square className="h-3 w-3" />
          </Button>
        )}
        {isError && (
          <Badge variant="outline" className="text-[10px] h-5 text-rose-700 border-rose-300">
            <AlertCircle className="h-3 w-3 mr-1" /> Ошибка
          </Badge>
        )}
      </div>
    )
  }

  // ===== Full mode =====
  return (
    <div
      className={`rounded-xl border-2 border-violet-200 dark:border-violet-900 bg-gradient-to-br from-violet-50 to-fuchsia-50 dark:from-violet-950/30 dark:to-fuchsia-950/20 p-4 ${className || ''}`}
    >
      <div className="flex items-start gap-3">
        <div className="flex-shrink-0 mt-0.5">
          <div className="h-9 w-9 rounded-full bg-violet-500 text-white flex items-center justify-center shadow-md">
            <Volume2 className="h-4 w-4" />
          </div>
        </div>
        <div className="flex-1 min-w-0 space-y-2.5">
          {/* Заголовок + счётчики */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-violet-900 dark:text-violet-100">
                {title}
              </span>
              {/* Оценка длительности вместо «N частей» — воспринимается как одна запись */}
              <Badge variant="outline" className="text-[10px] h-5 bg-white/60 dark:bg-background/60">
                <AudioLines className="h-2.5 w-2.5 mr-1" />
                ≈{estDurationMin} мин
              </Badge>
              {/* Индикатор бесшовного воспроизведения */}
              <Badge variant="outline" className="text-[10px] h-5 bg-violet-50/80 text-violet-700 border-violet-300 dark:bg-violet-950/30 dark:text-violet-300">
                Непрерывно
              </Badge>
              {engine === 'cloud' && cacheStats.cached > 0 && (
                <Badge variant="outline" className="text-[10px] h-5 bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/30 dark:text-emerald-300">
                  {cacheStats.cached}/{cacheStats.total} в кэше
                </Badge>
              )}
              <Badge
                variant="outline"
                className={`text-[10px] h-5 ${
                  engine === 'browser'
                    ? 'bg-sky-50 text-sky-700 border-sky-300 dark:bg-sky-950/30 dark:text-sky-300'
                    : 'bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/30 dark:text-amber-300'
                }`}
                title={
                  engine === 'browser'
                    ? 'Браузерный движок: голоса ОС, нативное русское произношение'
                    : 'Облачный движок: z-ai SDK, китайские голоса (русский с акцентом)'
                }
              >
                {engine === 'browser' ? (
                  <>
                    <Globe className="h-2.5 w-2.5 mr-1" /> Браузер
                  </>
                ) : (
                  <>
                    <Cloud className="h-2.5 w-2.5 mr-1" /> Облако
                  </>
                )}
              </Badge>
            </div>

            {/* Выбор голоса — зависит от движка */}
            {engine === 'cloud' ? (
              <Select value={cloudVoice} onValueChange={(v) => setCloudVoice(v as CloudVoice)}>
                <SelectTrigger className="h-7 w-[180px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CLOUD_VOICES.map((v) => (
                    <SelectItem key={v.value} value={v.value} className="text-xs">
                      <div className="flex flex-col">
                        <span>{v.label}</span>
                        <span className="text-[10px] text-muted-foreground">{v.desc}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : browserVoices.length > 0 ? (
              <Select value={browserVoiceURI} onValueChange={setBrowserVoiceURI}>
                <SelectTrigger className="h-7 w-[220px] text-xs">
                  <SelectValue>
                    <span className="flex items-center gap-1 truncate">
                      <Languages className="h-3 w-3 flex-shrink-0" />
                      <span className="truncate">{selectedVoiceLabel}</span>
                    </span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {browserVoices.map((v) => (
                    <SelectItem key={v.voiceURI} value={v.voiceURI} className="text-xs">
                      <div className="flex flex-col">
                        <span className="flex items-center gap-1.5">
                          {v.isLocal && (
                            <Badge variant="outline" className="text-[9px] h-3.5 px-1 py-0 bg-emerald-50 text-emerald-700 border-emerald-300">
                              локал.
                            </Badge>
                          )}
                          {v.name}
                        </span>
                        <span className="text-[10px] text-muted-foreground">{v.lang}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Badge variant="outline" className="text-[10px] h-5 text-rose-700 border-rose-300">
                <AlertCircle className="h-2.5 w-2.5 mr-1" /> Нет русских голосов в ОС
              </Badge>
            )}
          </div>

          {/* Переключатель движка */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1 p-0.5 rounded-md bg-violet-100/60 dark:bg-violet-950/40">
              <button
                onClick={() => browserSupported && setEngine('browser')}
                disabled={!browserSupported || browserVoices.length === 0}
                className={`flex items-center gap-1 px-2 h-6 rounded text-[10px] font-medium transition-colors ${
                  engine === 'browser'
                    ? 'bg-white dark:bg-background text-violet-700 dark:text-violet-300 shadow-sm'
                    : 'text-muted-foreground hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed'
                }`}
                title={
                  !browserSupported
                    ? 'Web Speech API не поддерживается в этом браузере'
                    : browserVoices.length === 0
                    ? 'В ОС не установлены русские голоса. Установите в настройках ОС.'
                    : 'Использовать голоса операционной системы (нативное русское произношение)'
                }
              >
                <Globe className="h-3 w-3" /> Браузер
                {browserVoices.length > 0 && (
                  <span className="text-[9px] opacity-70">({browserVoices.length})</span>
                )}
              </button>
              <button
                onClick={() => setEngine('cloud')}
                className={`flex items-center gap-1 px-2 h-6 rounded text-[10px] font-medium transition-colors ${
                  engine === 'cloud'
                    ? 'bg-white dark:bg-background text-violet-700 dark:text-violet-300 shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
                title="Облачный TTS через z-ai SDK (китайские голоса, работает везде)"
              >
                <Cloud className="h-3 w-3" /> Облако
              </button>
            </div>

            {/* Контролы */}
            <Button
              size="sm"
              variant="default"
              onClick={handlePlayPause}
              disabled={isLoading}
              className="h-8 bg-violet-600 hover:bg-violet-700"
            >
              {isLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : isPlaying ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              <span className="ml-1 text-xs">
                {isPlaying ? 'Пауза' : isPaused ? 'Продолжить' : isLoading ? 'Загрузка…' : 'Слушать'}
              </span>
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={() => handleSkip(-1)}
              disabled={isLoading || currentIndex === 0}
              className="h-8"
              title="Назад"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={() => handleSkip(1)}
              disabled={isLoading || currentIndex >= chunks.length - 1}
              className="h-8"
              title="Вперёд"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </Button>

            <Button
              size="sm"
              variant="ghost"
              onClick={handleStop}
              disabled={state === 'idle'}
              className="h-8"
              title="Стоп"
            >
              <Square className="h-3.5 w-3.5" />
            </Button>

            {/* Скорость — пресеты + слайдер */}
            <div className="flex items-center gap-1.5 ml-1">
              <Gauge className="h-3 w-3 text-muted-foreground flex-shrink-0" />
              <div className="flex gap-0.5 flex-wrap">
                {SPEED_PRESETS.map((sp) => {
                  // В облачном движке скорости >2.0 недоступны (API лимит)
                  const isOverCloudLimit = sp > CLOUD_MAX_SPEED
                  const isDisabled = engine === 'cloud' && isOverCloudLimit
                  // Подсветка только если значение точно совпадает И кнопка не отключена
                  // (если скорость 4× в cloud, кнопка 4× отключена — не подсвечиваем)
                  const isSelected = !isDisabled && Math.abs(speed - sp) < 0.001
                  return (
                    <TooltipProvider key={sp} delayDuration={300}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            onClick={() => !isDisabled && setSpeed(sp)}
                            disabled={isDisabled}
                            className={`px-1.5 h-6 rounded text-[10px] font-mono transition-colors ${
                              isSelected
                                ? 'bg-violet-600 text-white'
                                : isDisabled
                                ? 'bg-muted/40 text-muted-foreground/40 cursor-not-allowed line-through'
                                : 'bg-background text-muted-foreground hover:bg-violet-100 dark:hover:bg-violet-950/40'
                            }`}
                          >
                            {sp}×
                          </button>
                        </TooltipTrigger>
                        {isDisabled && (
                          <TooltipContent side="top" className="text-[10px] max-w-[180px]">
                            Недоступно в облачном движке (лимит 2×). Переключитесь на «Браузер» для скорости до 4×.
                          </TooltipContent>
                        )}
                      </Tooltip>
                    </TooltipProvider>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Слайдер скорости + точное значение */}
          <div className="flex items-center gap-3 px-1">
            <Snail className="h-3 w-3 text-muted-foreground flex-shrink-0" />
            <Slider
              value={[speed]}
              min={BROWSER_MIN_SPEED}
              max={BROWSER_MAX_SPEED}
              step={0.05}
              onValueChange={(vals) => {
                if (vals[0] !== undefined) setSpeed(vals[0])
              }}
              className={`flex-1 min-w-[120px] ${engine === 'cloud' ? '[&_[role=slider]]:border-amber-400' : ''}`}
              aria-label="Скорость воспроизведения"
            />
            <Zap className="h-3 w-3 text-muted-foreground flex-shrink-0" />
            <div className="flex items-center gap-1.5 min-w-[70px] justify-end">
              <span className="text-xs font-mono font-semibold text-violet-700 dark:text-violet-300 tabular-nums">
                {speed.toFixed(2)}×
              </span>
              {engine === 'cloud' && speed > CLOUD_MAX_SPEED && (
                <TooltipProvider delayDuration={200}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Badge variant="outline" className="text-[9px] h-4 px-1 py-0 bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 cursor-help">
                        →{CLOUD_MAX_SPEED}×
                      </Badge>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="text-[10px] max-w-[200px]">
                      Облачный TTS не поддерживает скорость выше {CLOUD_MAX_SPEED}×.
                      При воспроизведении будет использовано {CLOUD_MAX_SPEED}×.
                      Для полной скорости переключитесь на «Браузер».
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </div>
          </div>

          {/* Лимит-индикатор для облачного движка на слайдере */}
          {engine === 'cloud' && (
            <div className="relative h-1 -mt-1.5 mb-0.5 px-1">
              <div
                className="absolute h-1 bg-amber-200/60 dark:bg-amber-900/40 rounded-full"
                style={{
                  left: `calc(0.5rem + ${((CLOUD_MAX_SPEED - BROWSER_MIN_SPEED) / (BROWSER_MAX_SPEED - BROWSER_MIN_SPEED)) * 100}% )`,
                  right: '0.5rem',
                }}
                title={`Зона ограничения облачного движка (> ${CLOUD_MAX_SPEED}×)`}
              />
            </div>
          )}

          {/* Прогресс — бесшовная шкала вместо «Часть X из Y» */}
          {(isPlaying || isPaused || isLoading) && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  {isPlaying && (
                    <span className="flex items-center gap-1 text-violet-600 dark:text-violet-400">
                      <span className="relative flex h-1.5 w-1.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-75" />
                        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-violet-500" />
                      </span>
                      Идёт воспроизведение
                    </span>
                  )}
                  {isPaused && <span>На паузе</span>}
                  {isLoading && <span>Загрузка…</span>}
                </span>
                <span className="tabular-nums">
                  ≈{Math.round(estDurationMin * (currentIndex / chunks.length))} / {estDurationMin} мин
                </span>
              </div>
              <div className="h-2 rounded-full bg-violet-100 dark:bg-violet-950/50 overflow-hidden relative">
                <div
                  className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-500 transition-all duration-500 ease-out"
                  style={{
                    width: `${((currentIndex + (isPlaying ? 1 : 0)) / chunks.length) * 100}%`,
                  }}
                />
                {/* Полосовой индикатор «дышит» при воспроизведении */}
                {isPlaying && (
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-pulse" />
                )}
              </div>
              {currentChunkText && (
                <p className="text-[11px] text-muted-foreground/80 line-clamp-2 italic">
                  «{currentChunkText.slice(0, 160)}{currentChunkText.length > 160 ? '…' : ''}»
                </p>
              )}
            </div>
          )}

          {isError && errorMsg && (
            <div className="flex items-start gap-2 rounded-md bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 px-2.5 py-1.5">
              <AlertCircle className="h-3.5 w-3.5 flex-shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <p className="text-[11px] text-rose-800 dark:text-rose-200">{errorMsg}</p>
            </div>
          )}

          {/* Подсказка про движки */}
          <div className="flex items-start gap-1.5 text-[10px] text-muted-foreground/70">
            <Info className="h-3 w-3 flex-shrink-0 mt-0.5" />
            <p>
              {engine === 'browser' ? (
                <>
                  <b>Браузерный движок</b> — нативное русское произношение через голоса ОС.
                  {!browserSupported && ' Web Speech API не поддерживается в этом браузере.'}
                  {browserSupported && browserVoices.length === 0 && ' В ОС нет русских голосов — установите их в настройках системы или переключитесь на «Облако».'}
                  {browserSupported && browserVoices.length > 0 && ` Без лимитов, без сети. Скорость: 0.5×–${BROWSER_MAX_SPEED}×.`}
                </>
              ) : (
                <>
                  <b>Облачный движок</b> — голоса z-ai SDK (китайские, русский с акцентом).
                  Работает везде, но скорость ограничена 0.5×–{CLOUD_MAX_SPEED}× (лимит API).
                  Для нативного русского и скорости до {BROWSER_MAX_SPEED}× переключитесь на «Браузер», если в ОС есть ru-RU голоса.
                </>
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
