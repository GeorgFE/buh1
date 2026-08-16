import ZAI from 'z-ai-web-dev-sdk'
import * as fs from 'fs'

async function main() {
  const zai = await ZAI.create()
  const audioFile = fs.readFileSync('upload/mp3/test-ru.wav')
  const base64Audio = audioFile.toString('base64')
  const response = await zai.audio.asr.create({ file_base64: base64Audio })
  const text = response.text || ''
  console.log('espeak-ng ru распознано:')
  console.log(`  "${text}"`)
  console.log(`  кириллица: ${/[А-Яа-яЁё]/.test(text) ? 'ДА ✅ РУССКИЙ' : 'НЕТ ❌'}`)
}
main().catch(e => console.error('ОШИБКА:', e.message.substring(0, 200)))
