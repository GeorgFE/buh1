import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { checkRateLimit, getClientIP } from '@/lib/rate-limit'

/**
 * PUT /api/progress/[code]
 * Обновляет существующую запись прогресса по syncCode.
 *
 * Тело запроса:
 *   { "data": "<JSON-строка снимка прогресса>" }
 *
 * Ответ:
 *   200 OK: { "syncCode": "...", "updatedAt": "..." }
 *   404 Not Found: { "error": "Код не найден" }
 *   429 Too Many Requests: { "error": "...", "retryAfter": <seconds> }
 *
 * Rate limit: 30 PUT-запросов в минуту на IP.
 */
const MAX_DATA_SIZE = 5 * 1024 * 1024
const PUT_RATE_LIMIT = { limit: 30, windowMs: 60 * 1000 }
const DELETE_RATE_LIMIT = { limit: 10, windowMs: 60 * 1000 }

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    // Rate limit check
    const ip = getClientIP(request)
    const rl = checkRateLimit(`progress:put:${ip}`, PUT_RATE_LIMIT)
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: `Слишком много запросов на обновление (${rl.limit} в минуту). Попробуйте позже.`,
          retryAfter: Math.ceil(rl.resetInMs / 1000),
        },
        {
          status: 429,
          headers: { 'Retry-After': String(Math.ceil(rl.resetInMs / 1000)) },
        },
      )
    }

    const { code } = await params
    if (!/^[A-Z0-9]{8}$/.test(code)) {
      return NextResponse.json(
        { error: 'Код должен состоять из 8 символов (A-Z, 0-9)' },
        { status: 400 }
      )
    }

    const body = await request.json().catch(() => null)
    if (!body || typeof body.data !== 'string') {
      return NextResponse.json(
        { error: 'Тело запроса должно содержать поле "data" (строка)' },
        { status: 400 }
      )
    }
    if (body.data.length > MAX_DATA_SIZE) {
      return NextResponse.json(
        { error: `Снимок прогресса слишком большой (макс ${MAX_DATA_SIZE / 1024 / 1024} МБ)` },
        { status: 400 }
      )
    }

    // Проверяем, что это валидный JSON
    try {
      JSON.parse(body.data)
    } catch {
      return NextResponse.json(
        { error: 'Поле "data" должно быть валидной JSON-строкой' },
        { status: 400 }
      )
    }

    const existing = await db.progressRecord.findUnique({
      where: { syncCode: code },
      select: { syncCode: true },
    })
    if (!existing) {
      return NextResponse.json(
        { error: 'Код не найден. Создайте новую запись через POST /api/progress.' },
        { status: 404 }
      )
    }

    const updated = await db.progressRecord.update({
      where: { syncCode: code },
      data: { data: body.data },
      select: { syncCode: true, updatedAt: true },
    })

    return NextResponse.json(updated)
  } catch (err) {
    console.error('PUT /api/progress/[code] error:', err)
    return NextResponse.json(
      { error: 'Внутренняя ошибка сервера при обновлении записи' },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/progress/[code]
 * Удаляет запись прогресса по syncCode.
 *
 * Ответ:
 *   200 OK: { "deleted": true, "syncCode": "..." }
 *   404 Not Found: { "error": "Код не найден" }
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    // Rate limit check
    const ip = getClientIP(request)
    const rl = checkRateLimit(`progress:delete:${ip}`, DELETE_RATE_LIMIT)
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: `Слишком много запросов на удаление (${rl.limit} в минуту). Попробуйте позже.`,
          retryAfter: Math.ceil(rl.resetInMs / 1000),
        },
        {
          status: 429,
          headers: { 'Retry-After': String(Math.ceil(rl.resetInMs / 1000)) },
        },
      )
    }

    const { code } = await params
    if (!/^[A-Z0-9]{8}$/.test(code)) {
      return NextResponse.json(
        { error: 'Код должен состоять из 8 символов (A-Z, 0-9)' },
        { status: 400 }
      )
    }

    const existing = await db.progressRecord.findUnique({
      where: { syncCode: code },
      select: { syncCode: true },
    })
    if (!existing) {
      return NextResponse.json(
        { error: 'Код не найден' },
        { status: 404 }
      )
    }

    await db.progressRecord.delete({
      where: { syncCode: code },
    })

    return NextResponse.json({ deleted: true, syncCode: code })
  } catch (err) {
    console.error('DELETE /api/progress/[code] error:', err)
    return NextResponse.json(
      { error: 'Внутренняя ошибка сервера при удалении записи' },
      { status: 500 }
    )
  }
}
