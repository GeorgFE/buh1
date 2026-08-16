/**
 * Распознаём сгенерированные тестовые WAV через ASR, чтобы понять,
 * какой голос сказал русский текст (а не китайский).
 */
import ZAI from 'z-ai-web-dev-sdk'
import * as fs from 'fs'
import * as path from 'path'

const INPUT_DIR = path.join(process.cwd(), 'upload', 'tts-test')

const VOICES = ['tongtong', 'xiaochen', 'jam', 'kazi', 'douji', 'luodo', 'chuichui']

const EXPECTED =
  'Раздел один. Интерфейс программы один эс Бухгалтерия восемь. Первый вопрос. Выделенная на рисунке область называется. Ответ. Область команд навигации и действий.'

function sleep(ms: number) {
  return new Promise(r => setTimeout(r, ms))
}

// Проверка, содержит ли текст кириллицу
function hasCyrillic(s: string): boolean {
  return /[А-Яа-яЁё]/.test(s)
}

// Подсчёт доли кириллических символов
function cyrillicRatio(s: string): number {
  if (!s) return 0
  const cyr = (s.match(/[А-Яа-яЁё]/g) || []).length
  return cyr / s.length
}

async function main() {
  const zai = await ZAI.create()

  console.log(`Ожидаемый текст:\n  ${EXPECTED}\n`)
  console.log('Распознаю каждый WAV через ASR (задержка 10 сек)...\n')

  const results: {
    voice: string
    recognized: string
    hasCyrillic: boolean
    cyrillicRatio: number
    ok: boolean
    error?: string
  }[] = []

  for (const voice of VOICES) {
    const wavPath = path.join(INPUT_DIR, `test-${voice}.wav`)
    if (!fs.existsSync(wavPath)) {
      console.log(`✗ ${voice}: файл не найден`)
      results.push({ voice, recognized: '', hasCyrillic: false, cyrillicRatio: 0, ok: false, error: 'no file' })
      continue
    }
    try {
      const audioFile = fs.readFileSync(wavPath)
      const base64Audio = audioFile.toString('base64')
      const response = await zai.audio.asr.create({ file_base64: base64Audio })
      const text = response.text || ''
      const cyr = hasCyrillic(text)
      const ratio = cyrillicRatio(text)
      console.log(`✓ ${voice}:`)
      console.log(`    распознано: "${text.substring(0, 200)}"`)
      console.log(`    кириллица: ${cyr ? 'ДА' : 'нет'} (${(ratio * 100).toFixed(0)}%)`)
      results.push({ voice, recognized: text, hasCyrillic: cyr, cyrillicRatio: ratio, ok: true })
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e)
      console.log(`✗ ${voice}: ${msg.substring(0, 150)}`)
      results.push({ voice, recognized: '', hasCyrillic: false, cyrillicRatio: 0, ok: false, error: msg })
    }
    await sleep(10000)
  }

  console.log('\n=== ИТОГОВЫЙ ВЕРДИКТ ===')
  const good = results.filter(r => r.hasCyrillic && r.cyrillicRatio > 0.3)
  if (good.length === 0) {
    console.log('❌ Ни один голос не распознан как русский. Возможно, ASR не поддерживает русский.')
    console.log('   Но это не значит, что аудио на китайском — ASR мог просто не распознать кириллицу.')
    console.log('   Лучший подход: выбрать голос с наибольшей долей кириллицы.')
    results.sort((a, b) => b.cyrillicRatio - a.cyrillicRatio)
    for (const r of results) {
      console.log(`  ${r.voice.padEnd(10)} кириллица: ${(r.cyrillicRatio * 100).toFixed(0)}%`)
    }
  } else {
    console.log(`✅ Голоса, читающие по-русски:`)
    for (const r of good) {
      console.log(`  ${r.voice.padEnd(10)} кириллица: ${(r.cyrillicRatio * 100).toFixed(0)}%`)
    }
  }
}

main().catch(e => {
  console.error('FATAL:', e)
  process.exit(1)
})
