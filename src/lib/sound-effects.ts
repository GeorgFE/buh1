// Sound effects system using Web Audio API
// Synthesized audio feedback — no external dependencies needed

const SOUNDS_KEY = '1c-pro-sounds-enabled-v1'

let audioCtx: AudioContext | null = null

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!audioCtx) {
    try {
      audioCtx = new AudioContext()
    } catch {
      return null
    }
  }
  // Resume if suspended (browser autoplay policy)
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

export function isSoundsEnabled(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return localStorage.getItem(SOUNDS_KEY) === 'true'
  } catch {
    return false
  }
}

export function setSoundsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(SOUNDS_KEY, String(enabled))
  } catch {
    // silent
  }
}

function playTone(
  frequency: number,
  durationMs: number,
  type: OscillatorType,
  volume: number,
  startOffsetMs: number = 0,
): void {
  const ctx = getOrCreateAudioContext()
  if (!ctx) return
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.value = frequency
  const startTime = ctx.currentTime + startOffsetMs / 1000
  const endTime = startTime + durationMs / 1000
  gain.gain.setValueAtTime(volume, startTime)
  gain.gain.exponentialRampToValueAtTime(0.001, endTime)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(startTime)
  osc.stop(endTime + 0.01)
}

export function playCorrectSound(): void {
  if (!isSoundsEnabled()) return
  // Ascending two-tone chime: C5 -> E5
  playTone(523.25, 100, 'sine', 0.15, 0)
  playTone(659.25, 100, 'sine', 0.15, 100)
}

export function playWrongSound(): void {
  if (!isSoundsEnabled()) return
  // Descending tone: E4 -> C4
  const ctx = getOrCreateAudioContext()
  if (!ctx) return
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = 'triangle'
  osc.frequency.setValueAtTime(329.63, ctx.currentTime)
  osc.frequency.exponentialRampToValueAtTime(261.63, ctx.currentTime + 0.15)
  gain.gain.setValueAtTime(0.12, ctx.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(ctx.currentTime)
  osc.stop(ctx.currentTime + 0.16)
}

export function playAchievementSound(): void {
  if (!isSoundsEnabled()) return
  // Three-note ascending fanfare: C5 -> E5 -> G5
  playTone(523.25, 80, 'sine', 0.18, 0)
  playTone(659.25, 80, 'sine', 0.18, 80)
  playTone(783.99, 120, 'sine', 0.18, 160)
}

export function playClickSound(): void {
  if (!isSoundsEnabled()) return
  // Very short click: 1000Hz, 30ms, square wave at low volume
  playTone(1000, 30, 'square', 0.04, 0)
}
