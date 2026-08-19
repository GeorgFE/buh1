// Синхронизация прогресса через токен (base64)
// Объединяет: прогресс (cards/xp/streak), избранное, ошибки, статистику,
// заморозки серии (streak freeze)

import { loadProgress, saveProgress, type Progress } from './anki-sm2'
import { loadStats, saveStats, type Stats } from './anki-sm2'
import { loadFavorites, saveFavorites, type FavoritesData } from './favorites'
import { loadMistakes, saveMistakes } from './mistakes'
import { loadStreakFreeze, saveStreakFreeze, type StreakFreezeData, DEFAULT_STREAK_FREEZE } from './streak-freeze'

const SETTINGS_KEY = '1c-pro-settings-v1'
const TOKEN_VERSION = 2  // v2 — добавлено поле freezeData

export type Settings = {
  autoNext: boolean
  onlyDue: boolean
  // Подсветка ключевых слов в вопросах и ответах (счета БУ, аббревиатуры,
  // документы 1С, отрицания, лимиты, логические маркеры). По умолчанию вкл.
  highlightKeywords?: boolean
}

const DEFAULT_SETTINGS: Settings = { autoNext: true, onlyDue: false, highlightKeywords: true }

export function loadSettings(): Settings {
  if (typeof window === 'undefined') return { ...DEFAULT_SETTINGS }
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return { ...DEFAULT_SETTINGS }
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(s: Settings) {
  if (typeof window === 'undefined') return
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s))
}

// Полный снимок всего прогресса пользователя
export type FullBackup = {
  version: number
  exportedAt: string // ISO
  progress: Progress
  stats: Stats
  favorites: FavoritesData
  mistakes: string[]
  settings: Settings
  // v2 — заморозки серии (опционально для обратной совместимости с v1)
  freezeData?: StreakFreezeData
}

// Кодирование Unicode-строки в base64 (поддержка кириллицы в notes и ticket id)
function unicodeToBase64(str: string): string {
  // encodeURIComponent + unescape → Latin1 строка, пригодная для btoa
  return btoa(unescape(encodeURIComponent(str)))
}
function base64ToUnicode(b64: string): string {
  // обратное преобразование
  return decodeURIComponent(escape(atob(b64)))
}

// Убираем мусор из base64 (пробелы, переносы,-padding символы)
function cleanToken(input: string): string {
  return input.trim().replace(/\s+/g, '').replace(/^-+|-+$/g, '')
}

// Сгенерировать токен из текущего состояния localStorage
export function generateToken(): string {
  const backup: FullBackup = {
    version: TOKEN_VERSION,
    exportedAt: new Date().toISOString(),
    progress: loadProgress(),
    stats: loadStats(),
    favorites: loadFavorites(),
    mistakes: loadMistakes(),
    settings: loadSettings(),
    freezeData: loadStreakFreeze(),
  }
  const json = JSON.stringify(backup)
  return unicodeToBase64(json)
}

// Применить токен: восстанавливает ВСЕ данные в localStorage
// Возвращает отчёт о применении
export type RestoreResult =
  | { ok: true; backup: FullBackup; summary: { cards: number; xp: number; favorites: number; mistakes: number; studiedDates: number } }
  | { ok: false; error: string }

export function restoreFromToken(rawToken: string): RestoreResult {
  if (typeof window === 'undefined') return { ok: false, error: 'Недоступно на сервере' }
  const token = cleanToken(rawToken)
  if (!token) return { ok: false, error: 'Токен пуст' }

  let backup: FullBackup
  try {
    const json = base64ToUnicode(token)
    backup = JSON.parse(json) as FullBackup
  } catch (e) {
    return { ok: false, error: 'Не удалось разобрать токен. Проверьте, что скопировали его полностью.' }
  }

  if (!backup || typeof backup !== 'object') return { ok: false, error: 'Неверный формат токена' }
  if (backup.version !== TOKEN_VERSION) {
    // Можно добавить миграции в будущем. Пока — предупреждаем, но пытаемся применить.
    console.warn('Версия токена', backup.version, 'ожидается', TOKEN_VERSION)
  }
  if (!backup.progress || !backup.favorites || !Array.isArray(backup.mistakes)) {
    return { ok: false, error: 'Токен не содержит обязательных полей' }
  }

  // Сохраняем всё в localStorage
  try {
    saveProgress(backup.progress)
    if (backup.stats) saveStats(backup.stats)
    saveFavorites(backup.favorites)
    saveMistakes(backup.mistakes)
    if (backup.settings) saveSettings(backup.settings)
    // v2: заморозки серии (если есть в снимке)
    if (backup.freezeData) {
      saveStreakFreeze(backup.freezeData)
    } else if (backup.version < 2) {
      // v1 token — сбрасываем заморозки к дефолту, чтобы не осталось мусора
      saveStreakFreeze({ ...DEFAULT_STREAK_FREEZE })
    }
  } catch (e) {
    return { ok: false, error: 'Ошибка записи в localStorage: ' + (e as Error).message }
  }

  return {
    ok: true,
    backup,
    summary: {
      cards: Object.keys(backup.progress.cards || {}).length,
      xp: backup.progress.xp || 0,
      favorites: backup.favorites.ticketIds?.length || 0,
      mistakes: backup.mistakes.length,
      studiedDates: backup.stats?.studiedDates?.length || 0,
    },
  }
}

// Скачать текстовый файл с токеном (для надёжного сохранения)
export function downloadTokenFile(token: string, filename?: string) {
  if (typeof window === 'undefined') return
  const name = filename || `1c-pro-backup-${new Date().toISOString().slice(0, 10)}.txt`
  const blob = new Blob([`# 1С:Профессионал — Бухгалтерия. Токен прогресса\n# Дата: ${new Date().toISOString()}\n# Скопируйте строку ниже (без комментариев) и вставьте в поле "Восстановить по токену".\n\n${token}\n`], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

// Прочитать токен из файла (.txt)
export function readTokenFromFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const text = String(reader.result || '')
      // Убираем строки-комментарии (начинаются с #) и пустые строки
      const lines = text.split(/\r?\n/).filter(l => l.trim() && !l.trim().startsWith('#'))
      const token = lines.join('').trim()
      resolve(token)
    }
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'))
    reader.readAsText(file, 'utf-8')
  })
}

// Краткая сводка текущего прогресса (для отображения перед экспортом)
export function getCurrentSummary() {
  const progress = loadProgress()
  const favorites = loadFavorites()
  const mistakes = loadMistakes()
  const stats = loadStats()
  return {
    cards: Object.keys(progress.cards).length,
    xp: progress.xp,
    streak: progress.streak,
    favorites: favorites.ticketIds.length,
    mistakes: mistakes.length,
    studiedDates: stats.studiedDates.length,
  }
}

