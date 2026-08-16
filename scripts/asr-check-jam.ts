/**
 * Проверяем только jam (английский голос) через ASR.
 */
import ZAI from 'z-ai-web-dev-sdk'
import * as fs from 'fs'
import * as path from 'path'

const INPUT_DIR = path.join(process.cwd(), 'upload', 'tts-test')

async function main() {
  const zai = await ZAI.create()
  const wavPath = path.join(INPUT_DIR, 'test-jam.wav')
  try {
    const audioFile = fs.readFileSync(wavPath)
    const base64Audio = audioFile.toString('base64')
    const response = await zai.audio.asr.create({ file_base64: base64Audio })
    const text = response.text || ''
    console.log('── jam ──')
    console.log(`  распознано: "${text}"`)
    console.log(`  кириллица: ${/[А-Яа-яЁё]/.test(text) ? 'ДА ✅' : 'НЕТ ❌'}\n`)
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e)
    console.log(`ОШИБКА: ${msg.substring(0, 200)}`)
  }
}

main().catch(e => {
  console.error('FATAL:', e)
  process.exit(1)
})
