/**
 * Точно проверяем только 3 голоса: jam, xiaochen, kazi.
 * tongtong/chuichui/douji/luodo уже отвергнуты — читают кириллицу как пиньинь.
 */
import ZAI from 'z-ai-web-dev-sdk'
import * as fs from 'fs'
import * as path from 'path'

const INPUT_DIR = path.join(process.cwd(), 'upload', 'tts-test')
const VOICES = ['jam', 'xiaochen', 'kazi']

function sleep(ms: number) {
  return new Promise(r => setTimeout(r, ms))
}

function hasCyrillic(s: string): boolean {
  return /[А-Яа-яЁё]/.test(s)
}

async function main() {
  const zai = await ZAI.create()

  console.log('Проверяю jam, xiaochen, kazi через ASR (задержка 20 сек)...\n')

  for (const voice of VOICES) {
    const wavPath = path.join(INPUT_DIR, `test-${voice}.wav`)
    try {
      const audioFile = fs.readFileSync(wavPath)
      const base64Audio = audioFile.toString('base64')
      const response = await zai.audio.asr.create({ file_base64: base64Audio })
      const text = response.text || ''
      console.log(`── ${voice} ──`)
      console.log(`  распознано: "${text.substring(0, 250)}"`)
      console.log(`  кириллица: ${hasCyrillic(text) ? 'ДА ✅' : 'НЕТ ❌'}\n`)
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e)
      console.log(`── ${voice} ── ОШИБКА: ${msg.substring(0, 150)}\n`)
    }
    await sleep(20000)
  }
}

main().catch(e => {
  console.error('FATAL:', e)
  process.exit(1)
})
