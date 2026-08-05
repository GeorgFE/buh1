/**
 * audio-course-gen.ts
 *
 * Серверная генерация MP3 для аудио-курса.
 *
 * Стратегия:
 *   1. Для каждого чанка текста вызываем облачный TTS (z-ai SDK) со speed=2.0
 *      (максимум SDK). Получаем WAV.
 *   2. ffmpeg ускоряет WAV в 3 раза (atempo=3.0) и конвертирует в MP3.
 *      Итоговая скорость: 2.0 × 3.0 = 6.0×.
 *   3. Все MP3-чанки раздела конкатенируются в один файл section-N.mp3.
 *   4. Результат кэшируется на диске (/tmp/audio-course/).
 *
 * Кэш позволяет генерировать разделы один раз и быстро отдавать потом.
 */

import { spawn } from 'child_process'
import { mkdir, writeFile, readFile, stat } from 'fs/promises'
import { existsSync } from 'fs'
import path from 'path'
import { compileSection, type SectionText } from '@/lib/audio-course'

const CACHE_DIR = '/tmp/audio-course'
const CHUNK_DIR = path.join(CACHE_DIR, 'chunks')

// Глобальные блокировки по разделам (чтобы не генерировать один раздел дважды)
const sectionLocks = new Map<number, Promise<Buffer>>()

/** Голос по умолчанию для курса */
const COURSE_VOICE = 'tongtong'
/** Скорость облачного TTS (максимум SDK = 2.0) */
const TTS_SPEED = 2.0
/** Дополнительное ускорение ffmpeg (2.0 × 3.0 = 6.0× итоговая) */
const FFMPEG_ATEMPO = 3.0

/**
 * Глобальный троттлинг: минимум MIN_REQUEST_GAP мс между запросами к облаку.
 * Лимит облака жёстче заявленных 20/мин — держим ~7/мин для надёжности.
 */
const MIN_REQUEST_GAP = 8000
let lastRequestTime = 0
let queueTail: Promise<void> = Promise.resolve()

/** Сериализует запросы к облаку с троттлингом (chain of promises) */
function throttle(): Promise<void> {
  const prev = queueTail
  const next = prev.then(async () => {
    const now = Date.now()
    const elapsed = now - lastRequestTime
    if (elapsed < MIN_REQUEST_GAP) {
      await new Promise((r) => setTimeout(r, MIN_REQUEST_GAP - elapsed))
    }
    lastRequestTime = Date.now()
  })
  // Обновляем хвост очереди, но не позволяем одной ошибке сломать всю цепочку
  queueTail = next.catch(() => {})
  return next
}

export function sectionCachePath(sectionId: number): string {
  return path.join(CACHE_DIR, `section-${sectionId}.mp3`)
}

export function fullCachePath(): string {
  return path.join(CACHE_DIR, 'full-course.mp3')
}

export async function fileExists(p: string): Promise<boolean> {
  try {
    await stat(p)
    return true
  } catch {
    return false
  }
}

/** Вызывает облачный TTS с retry при 429 (rate limit) */
async function generateTTSChunk(text: string): Promise<Buffer> {
  const MAX_RETRIES = 4
  let lastError: unknown = null

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    await throttle()

    try {
      const ZAIModule = await import('z-ai-web-dev-sdk')
      const ZAICtor = ZAIModule.default ?? ZAIModule
      const zai = await ZAICtor.create()

      const response = await zai.audio.tts.create({
        input: text.slice(0, 1000),
        voice: COURSE_VOICE,
        speed: TTS_SPEED,
        response_format: 'wav',
        stream: false,
      })

      const arrayBuffer = await response.arrayBuffer()
      const buffer = Buffer.from(new Uint8Array(arrayBuffer))
      if (buffer.length > 0) return buffer
      throw new Error('Пустой ответ от TTS')
    } catch (err) {
      lastError = err
      const msg = err instanceof Error ? err.message : String(err)
      // 429 — rate limit, ждём дольше
      if (msg.includes('429') || msg.toLowerCase().includes('too many requests')) {
        const backoff = 10000 * (attempt + 1) // 10с, 20с, 30с, 40с
        console.warn(`TTS 429 rate limit, retry ${attempt + 1}/${MAX_RETRIES} after ${backoff}ms`)
        await new Promise((r) => setTimeout(r, backoff))
        continue
      }
      // Другие ошибки — retry с коротким backoff
      if (attempt < MAX_RETRIES - 1) {
        await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)))
        continue
      }
      throw err
    }
  }
  throw lastError instanceof Error ? lastError : new Error('TTS failed after retries')
}

/**
 * Ускоряет WAV в FFMPEG_ATEMPO раз и конвертирует в MP3.
 * atempo=3.0: 2.0× → 6.0× итоговая скорость.
 */
function speedUpAndEncode(wavBuffer: Buffer, outputPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const ffmpeg = spawn('ffmpeg', [
      '-y', // overwrite
      '-i', 'pipe:0', // input from stdin
      '-filter:a', `atempo=${FFMPEG_ATEMPO}`,
      '-codec:a', 'libmp3lame',
      '-b:a', '64k', // низкий битрейт — речь, не музыка
      '-ar', '22050', // достаточно для речи
      outputPath,
    ])

    ffmpeg.stdin.write(wavBuffer)
    ffmpeg.stdin.end()

    let stderr = ''
    ffmpeg.stderr.on('data', (d) => {
      stderr += d.toString()
    })

    ffmpeg.on('error', (err) => reject(err))
    ffmpeg.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`ffmpeg exited ${code}: ${stderr.slice(-500)}`))
    })
  })
}

/** Конкатенирует MP3-файлы в один через ffmpeg concat demuxer */
async function concatMp3s(chunkPaths: string[], outputPath: string): Promise<void> {
  if (chunkPaths.length === 0) {
    throw new Error('No chunks to concatenate')
  }
  if (chunkPaths.length === 1) {
    // Просто копируем единственный чанк
    const data = await readFile(chunkPaths[0])
    await writeFile(outputPath, data)
    return
  }

  // Создаём list-файл для concat demuxer
  const listPath = outputPath + '.list'
  const listContent = chunkPaths.map((p) => `file '${p}'`).join('\n')
  await writeFile(listPath, listContent)

  return new Promise((resolve, reject) => {
    const ffmpeg = spawn('ffmpeg', [
      '-y',
      '-f', 'concat',
      '-safe', '0',
      '-i', listPath,
      '-c', 'copy',
      outputPath,
    ])

    let stderr = ''
    ffmpeg.stderr.on('data', (d) => {
      stderr += d.toString()
    })

    ffmpeg.on('error', (err) => reject(err))
    ffmpeg.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`ffmpeg concat exited ${code}: ${stderr.slice(-500)}`))
    })
  })
}

/**
 * Генерирует MP3 для одного раздела.
 * Если уже есть в кэше — возвращает сразу.
 * Использует блокировку, чтобы не генерировать один раздел параллельно.
 */
export async function generateSectionMp3(sectionId: number): Promise<Buffer> {
  const cachePath = sectionCachePath(sectionId)

  // Проверяем кэш
  if (await fileExists(cachePath)) {
    return readFile(cachePath)
  }

  // Проверяем/создаём блокировку
  if (sectionLocks.has(sectionId)) {
    return sectionLocks.get(sectionId)!
  }

  const promise = (async () => {
    const section: SectionText | null = compileSection(sectionId)
    if (!section) throw new Error(`Section ${sectionId} not found`)

    // Создаём директории
    await mkdir(CACHE_DIR, { recursive: true })
    await mkdir(CHUNK_DIR, { recursive: true })

    const chunkPaths: string[] = []
    const chunkCacheKey = `${COURSE_VOICE}:${TTS_SPEED}:${FFMPEG_ATEMPO}`

    for (let i = 0; i < section.chunks.length; i++) {
      const chunk = section.chunks[i]
      // Кэш чанка по хэшу текста + параметров
      const crypto = await import('crypto')
      const hash = crypto.createHash('md5').update(chunk).digest('hex').slice(0, 12)
      const chunkPath = path.join(CHUNK_DIR, `${chunkCacheKey.replace(/[:]/g, '_')}_${hash}.mp3`)

      if (await fileExists(chunkPath)) {
        chunkPaths.push(chunkPath)
        continue
      }

      // Генерируем: TTS (WAV) → ffmpeg (atempo + mp3)
      const wavBuffer = await generateTTSChunk(chunk)
      await speedUpAndEncode(wavBuffer, chunkPath)
      chunkPaths.push(chunkPath)
    }

    // Конкатенируем все чанки раздела
    await concatMp3s(chunkPaths, cachePath)

    return readFile(cachePath)
  })()

  sectionLocks.set(sectionId, promise)
  try {
    const result = await promise
    return result
  } finally {
    sectionLocks.delete(sectionId)
  }
}

/**
 * Генерирует полный курс: все 14 разделов → один MP3.
 * Возвращает прогресс через колбэк.
 */
export async function generateFullCourse(
  onProgress?: (sectionId: number, done: number, total: number) => void,
): Promise<Buffer> {
  const cachePath = fullCachePath()
  if (await fileExists(cachePath)) {
    return readFile(cachePath)
  }

  await mkdir(CACHE_DIR, { recursive: true })

  // Генерируем каждый раздел (использует кэш)
  const sectionIds = Array.from({ length: 14 }, (_, i) => i + 1)
  const sectionPaths: string[] = []

  let done = 0
  for (const id of sectionIds) {
    await generateSectionMp3(id)
    sectionPaths.push(sectionCachePath(id))
    done++
    onProgress?.(id, done, 14)
  }

  // Конкатенируем все разделы
  await concatMp3s(sectionPaths, cachePath)
  return readFile(cachePath)
}

/** Возвращает статус кэша всех разделов */
export async function getCacheStatus(): Promise<{
  sections: { id: number; ready: boolean; sizeKb: number }[]
  fullReady: boolean
  fullSizeKb: number
}> {
  const sections = []
  for (let id = 1; id <= 14; id++) {
    const p = sectionCachePath(id)
    let ready = false
    let sizeKb = 0
    try {
      const s = await stat(p)
      ready = true
      sizeKb = Math.round(s.size / 1024)
    } catch {
      // not ready
    }
    sections.push({ id, ready, sizeKb })
  }

  let fullReady = false
  let fullSizeKb = 0
  try {
    const s = await stat(fullCachePath())
    fullReady = true
    fullSizeKb = Math.round(s.size / 1024)
  } catch {
    // not ready
  }

  return { sections, fullReady, fullSizeKb }
}
