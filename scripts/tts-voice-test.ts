/**
 * Быстрый тест TTS v2: wav формат + задержка между запросами.
 * Проверяем, какой голос корректно читает кириллицу.
 */
import ZAI from 'z-ai-web-dev-sdk'
import * as fs from 'fs'
import * as path from 'path'

const OUTPUT_DIR = path.join(process.cwd(), 'upload', 'tts-test')

const VOICES = ['tongtong', 'xiaochen', 'jam', 'kazi', 'douji', 'luodo', 'chuichui']

const TEST_TEXT =
  'Раздел один. Интерфейс программы один эс Бухгалтерия восемь. Первый вопрос. Выделенная на рисунке область называется. Ответ. Область команд навигации и действий.'

function sleep(ms: number) {
  return new Promise(r => setTimeout(r, ms))
}

async function main() {
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true })
  }

  const zai = await ZAI.create()

  console.log(`Тестовый текст (${TEST_TEXT.length} символов):\n  ${TEST_TEXT}\n`)
  console.log('Генерирую WAV каждым голосом (задержка 8 сек между запросами)...\n')

  const results: { voice: string; size: number; ok: boolean; error?: string }[] = []

  for (const voice of VOICES) {
    const outputPath = path.join(OUTPUT_DIR, `test-${voice}.wav`)
    try {
      const response = await zai.audio.tts.create({
        input: TEST_TEXT,
        voice: voice,
        speed: 1.0,
        response_format: 'wav',
        stream: false,
      })
      const arrayBuffer = await response.arrayBuffer()
      const buffer = Buffer.from(new Uint8Array(arrayBuffer))
      fs.writeFileSync(outputPath, buffer)
      console.log(`✓ ${voice}: ${buffer.length} байт`)
      results.push({ voice, size: buffer.length, ok: true })
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e)
      console.log(`✗ ${voice}: ${msg.substring(0, 120)}`)
      results.push({ voice, size: 0, ok: false, error: msg })
    }
    // Пауза между запросами, чтобы не получить 429
    await sleep(8000)
  }

  console.log('\n=== СВОДКА ===')
  for (const r of results) {
    if (r.ok) {
      console.log(`  ${r.voice.padEnd(10)} ✓ ${r.size} байт`)
    } else {
      console.log(`  ${r.voice.padEnd(10)} ✗ ОШИБКА`)
    }
  }
  console.log(`\nФайлы в: ${OUTPUT_DIR}`)
}

main().catch(e => {
  console.error('FATAL:', e)
  process.exit(1)
})
