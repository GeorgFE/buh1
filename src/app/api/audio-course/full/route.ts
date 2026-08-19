import { NextRequest, NextResponse } from 'next/server'
import { generateFullCourse, fullCachePath, fileExists, generateSectionMp3 } from '@/lib/audio-course-gen'
import { compileSection } from '@/lib/audio-course'

/**
 * GET /api/audio-course/full
 *
 * Возвращает полный MP3-курс (все 14 разделов, 6× скорость, ~19 мин).
 *
 * Если полный курс уже в кэше — отдаёт сразу.
 * Иначе: генерирует отсутствующие разделы, затем объединяет.
 * Это может занять 10–30 минут при первой генерации.
 *
 * Query-параметры:
 *   ?status=1 — только статус (JSON), не запускать генерацию
 *   ?prepare=1 — запустить фоновую генерацию, но не ждать (возвращает 202)
 */

// Глобальный промис генерации (чтобы несколько запросов не дублировали)
let generationPromise: Promise<Buffer> | null = null

export async function GET(request: NextRequest) {
  const statusOnly = request.nextUrl.searchParams.get('status') === '1'
  const prepareOnly = request.nextUrl.searchParams.get('prepare') === '1'

  // Статус без запуска генерации
  if (statusOnly) {
    const ready = await fileExists(fullCachePath())
    return NextResponse.json({ ready, path: fullCachePath() })
  }

  // Проверяем кэш
  if (await fileExists(fullCachePath())) {
    if (prepareOnly) {
      return NextResponse.json({ ready: true, message: 'Уже готово' })
    }
    // Отдаём файл
    const { readFile } = await import('fs/promises')
    const buffer = await readFile(fullCachePath())
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': buffer.length.toString(),
        'Content-Disposition': 'attachment; filename="1c-pro-audio-course-6x.mp3"',
        'Cache-Control': 'public, max-age=86400',
      },
    })
  }

  // prepare=1 — запускаем фоновую генерацию
  if (prepareOnly) {
    if (!generationPromise) {
      generationPromise = generateFullCourse().finally(() => {
        generationPromise = null
      })
    }
    return NextResponse.json(
      { ready: false, message: 'Генерация запущена в фоне. Опрашивайте /status.' },
      { status: 202 },
    )
  }

  // Полная синхронная генерация (долго!)
  try {
    if (!generationPromise) {
      generationPromise = generateFullCourse().finally(() => {
        generationPromise = null
      })
    }
    const buffer = await generationPromise
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': buffer.length.toString(),
        'Content-Disposition': 'attachment; filename="1c-pro-audio-course-6x.mp3"',
        'Cache-Control': 'public, max-age=86400',
      },
    })
  } catch (err) {
    console.error('GET /api/audio-course/full error:', err)
    const message = err instanceof Error ? err.message : 'Ошибка генерации курса'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

/**
 * POST /api/audio-course/full
 *
 * Принудительно запускает генерацию конкретного раздела в фоне.
 * Тело: { "sectionId": number }
 * Используется UI для пошаговой генерации с прогрессом.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const sectionId = body.sectionId

    if (typeof sectionId === 'number' && sectionId >= 1 && sectionId <= 14) {
      // Генерируем один раздел (использует кэш)
      await generateSectionMp3(sectionId)
      const section = compileSection(sectionId)
      return NextResponse.json({
        ok: true,
        sectionId,
        title: section?.title,
        ready: true,
      })
    }

    return NextResponse.json(
      { error: 'Ожидается { sectionId: 1..14 }' },
      { status: 400 },
    )
  } catch (err) {
    console.error('POST /api/audio-course/full error:', err)
    const message = err instanceof Error ? err.message : 'Ошибка'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
