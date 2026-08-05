import { NextRequest, NextResponse } from 'next/server'
import { checkRateLimit, getClientIP } from '@/lib/rate-limit'

/**
 * POST /api/tts
 * Озвучивание текста через z-ai-web-dev-sdk (Tongtong Speech).
 *
 * Тело запроса:
 *   { "text": string, "voice"?: string, "speed"?: number }
 *
 * Ограничения SDK:
 *   - text ≤ 1024 символов (валидация на сервере — обрезаем до 1000)
 *   - speed: 0.5 .. 2.0 (default 1.0)
 *   - format: mp3 (компактнее для Web-воспроизведения)
 *
 * Ответ:
 *   200 OK — audio/mpeg (бинарный MP3)
 *   400 — нет текста / невалидные параметры
 *   429 — превышен rate limit (20 запросов/мин на IP)
 *   500 — внутренняя ошибка SDK
 */
const MAX_TEXT_LENGTH = 1000 // оставляем запас от лимита SDK в 1024
const RATE_LIMIT = { limit: 20, windowMs: 60 * 1000 }

const ALLOWED_VOICES = new Set([
  'tongtong', 'chuichui', 'xiaochen', 'jam', 'kazi', 'douji', 'luodo',
])

export async function POST(request: NextRequest) {
  try {
    // Rate limit
    const ip = getClientIP(request)
    const rl = checkRateLimit(`tts:post:${ip}`, RATE_LIMIT)
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: `Слишком много запросов на озвучивание (${rl.limit} в минуту). Попробуйте позже.`,
          retryAfter: Math.ceil(rl.resetInMs / 1000),
        },
        {
          status: 429,
          headers: { 'Retry-After': String(Math.ceil(rl.resetInMs / 1000)) },
        },
      )
    }

    const body = await request.json().catch(() => null)
    if (!body || typeof body.text !== 'string' || body.text.trim().length === 0) {
      return NextResponse.json(
        { error: 'Поле "text" обязательно и должно быть непустой строкой' },
        { status: 400 },
      )
    }

    // Нормализуем текст: убираем избыточные пробелы, обрезаем по лимиту
    const rawText = body.text.replace(/\s+/g, ' ').trim()
    const text = rawText.length > MAX_TEXT_LENGTH
      ? rawText.slice(0, MAX_TEXT_LENGTH)
      : rawText

    // Параметры голоса
    let voice = typeof body.voice === 'string' ? body.voice : 'tongtong'
    if (!ALLOWED_VOICES.has(voice)) voice = 'tongtong'

    let speed = typeof body.speed === 'number' ? body.speed : 1.0
    // SDK лимит: 0.5–2.0. Если вне диапазона — приводим к диапазону (clamp),
    // а не сбрасываем к 1.0, чтобы пользователь мог слушать на 2× даже если
    // в UI выбрано 4× (клиентский clamp уже это делает, но дублируем на сервере).
    if (!Number.isFinite(speed)) {
      speed = 1.0
    } else {
      speed = Math.max(0.5, Math.min(2.0, speed))
    }

    // Динамический импорт SDK — он тяжёлый и только серверный
    const ZAIModule = await import('z-ai-web-dev-sdk')
    const ZAICtor = ZAIModule.default ?? ZAIModule
    const zai = await ZAICtor.create()

    const response = await zai.audio.tts.create({
      input: text,
      voice,
      speed,
      response_format: 'wav',
      stream: false,
    })

    const arrayBuffer = await response.arrayBuffer()
    const buffer = Buffer.from(new Uint8Array(arrayBuffer))

    if (buffer.length === 0) {
      return NextResponse.json(
        { error: 'Пустой аудио-ответ от провайдера TTS' },
        { status: 502 },
      )
    }

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'audio/wav',
        'Content-Length': buffer.length.toString(),
        'Cache-Control': 'no-store, max-age=0',
      },
    })
  } catch (err) {
    console.error('POST /api/tts error:', err)
    const message = err instanceof Error ? err.message : 'Внутренняя ошибка сервера при генерации речи'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
