import { NextRequest, NextResponse } from 'next/server'
import { generateSectionMp3, sectionCachePath, fileExists } from '@/lib/audio-course-gen'
import { compileSection } from '@/lib/audio-course'

/**
 * GET /api/audio-course/section/[id]
 *
 * Возвращает MP3-файл раздела (6× скорость).
 * Если файл уже в кэше — отдаёт сразу. Иначе генерирует (может занять
 * 1–3 минуты на раздел в зависимости от количества чанков).
 *
 * Query-параметр ?status=1 — возвращает JSON со статусом вместо аудио.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: idStr } = await params
  const sectionId = parseInt(idStr, 10)

  if (!Number.isFinite(sectionId) || sectionId < 1 || sectionId > 14) {
    return NextResponse.json(
      { error: 'Неверный номер раздела (1–14)' },
      { status: 400 },
    )
  }

  const statusOnly = request.nextUrl.searchParams.get('status') === '1'

  // Если запросили только статус — возвращаем JSON
  if (statusOnly) {
    const section = compileSection(sectionId)
    if (!section) {
      return NextResponse.json({ error: 'Раздел не найден' }, { status: 404 })
    }
    const ready = await fileExists(sectionCachePath(sectionId))
    return NextResponse.json({
      sectionId,
      title: section.title,
      ticketCount: section.ticketCount,
      chunks: section.chunks.length,
      estMinutes6x: section.estMinutes6x,
      ready,
    })
  }

  try {
    const mp3Buffer = await generateSectionMp3(sectionId)
    const section = compileSection(sectionId)

    return new NextResponse(mp3Buffer, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': mp3Buffer.length.toString(),
        'Content-Disposition': `inline; filename="section-${sectionId}.mp3"`,
        'Cache-Control': 'public, max-age=86400',
      },
    })
  } catch (err) {
    console.error(`GET /api/audio-course/section/${sectionId} error:`, err)
    const message = err instanceof Error ? err.message : 'Ошибка генерации аудио'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
