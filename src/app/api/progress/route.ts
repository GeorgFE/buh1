import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

/**
 * POST /api/progress
 * Создаёт новую запись прогресса в облаке и возвращает уникальный syncCode.
 *
 * Тело запроса:
 *   { "data": "<JSON-строка снимка прогресса>" }
 *
 * Ответ:
 *   201 Created: { "syncCode": "ABC12345", "id": "...", "createdAt": "..." }
 *   400 Bad Request: { "error": "..." }
 *
 * syncCode генерируется из 8 символов [A-Z0-9] (без похожих 0/O, 1/I).
 * В случае коллизии делаем до 5 попыток.
 */
const SYNC_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // без 0, O, 1, I
const SYNC_CODE_LENGTH = 8
const MAX_DATA_SIZE = 5 * 1024 * 1024 // 5 MB лимит на снимок

function generateSyncCode(): string {
  let code = ''
  for (let i = 0; i < SYNC_CODE_LENGTH; i++) {
    code += SYNC_CODE_ALPHABET[Math.floor(Math.random() * SYNC_CODE_ALPHABET.length)]
  }
  return code
}

export async function POST(request: NextRequest) {
  try {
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

    // Генерируем уникальный syncCode с retry при коллизии
    let syncCode = ''
    let attempts = 0
    while (attempts < 5) {
      const candidate = generateSyncCode()
      const existing = await db.progressRecord.findUnique({
        where: { syncCode: candidate },
        select: { syncCode: true },
      })
      if (!existing) {
        syncCode = candidate
        break
      }
      attempts++
    }
    if (!syncCode) {
      return NextResponse.json(
        { error: 'Не удалось сгенерировать уникальный код. Попробуйте ещё раз.' },
        { status: 500 }
      )
    }

    const record = await db.progressRecord.create({
      data: {
        syncCode,
        data: body.data,
      },
      select: { id: true, syncCode: true, createdAt: true },
    })

    return NextResponse.json(record, { status: 201 })
  } catch (err) {
    console.error('POST /api/progress error:', err)
    return NextResponse.json(
      { error: 'Внутренняя ошибка сервера при создании записи' },
      { status: 500 }
    )
  }
}

/**
 * GET /api/progress
 * Без параметров — возвращает список всех sync-кодов (только для разработки).
 * С ?code=ABC12345 — возвращает снимок прогресса для указанного кода.
 *
 * Ответ для ?code=:
 *   200 OK: { "syncCode": "...", "data": "...", "updatedAt": "..." }
 *   404 Not Found: { "error": "Код не найден" }
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const code = searchParams.get('code')

    if (!code) {
      // Список всех кодов (только id/syncCode/updatedAt — без data для экономии)
      const records = await db.progressRecord.findMany({
        select: { id: true, syncCode: true, updatedAt: true },
        orderBy: { updatedAt: 'desc' },
        take: 100,
      })
      return NextResponse.json({ records })
    }

    // Валидация формата кода
    if (!/^[A-Z0-9]{8}$/.test(code)) {
      return NextResponse.json(
        { error: 'Код должен состоять из 8 символов (A-Z, 0-9)' },
        { status: 400 }
      )
    }

    const record = await db.progressRecord.findUnique({
      where: { syncCode: code },
      select: { syncCode: true, data: true, updatedAt: true, createdAt: true },
    })

    if (!record) {
      return NextResponse.json(
        { error: 'Код не найден. Проверьте правильность ввода.' },
        { status: 404 }
      )
    }

    return NextResponse.json(record)
  } catch (err) {
    console.error('GET /api/progress error:', err)
    return NextResponse.json(
      { error: 'Внутренняя ошибка сервера при получении записи' },
      { status: 500 }
    )
  }
}
