// Облачная синхронизация прогресса через серверный API на Prisma.
//
// В отличие от base64-токена (который пользователь копирует вручную),
// облачная синхронизация использует короткий 8-символьный syncCode,
// который проще запомнить и передать. Данные хранятся на сервере в SQLite.
//
// ВАЖНО: API ожидает, что поле `data` — это JSON-строка снимка прогресса
// (не base64-токен). Поэтому мы строим FullBackup напрямую и JSON.stringify.
// При скачивании — парсим JSON и применяем через save* функции.
//
// Логика:
// 1. uploadProgress() — отправляет текущий снимок на сервер, получает syncCode.
//    syncCode сохраняется в localStorage для последующих обновлений.
// 2. downloadProgress(code) — скачивает снимок по коду и применяет локально.
// 3. updateCloudProgress() — обновляет существующую облачную запись (если
//    у пользователя уже есть syncCode в localStorage).

import {
  loadProgress,
  saveProgress,
  loadStats,
  saveStats,
} from './anki-sm2'
import { loadFavorites, saveFavorites } from './favorites'
import { loadMistakes, saveMistakes } from './mistakes'
import { loadStreakFreeze, saveStreakFreeze } from './streak-freeze'
import {
  loadSettings,
  saveSettings,
  type FullBackup,
} from './sync-data'

const CLOUD_CODE_KEY = '1c-pro-cloud-sync-code-v1'
const TOKEN_VERSION = 2

export type CloudSyncResult =
  | { ok: true; syncCode: string; createdAt: string }
  | { ok: false; error: string }

export type CloudDownloadResult =
  | { ok: true; syncCode: string; updatedAt: string }
  | { ok: false; error: string }

export type CloudUpdateResult =
  | { ok: true; syncCode: string; updatedAt: string }
  | { ok: false; error: string }

// Получить сохранённый syncCode из localStorage (или null)
export function getStoredSyncCode(): string | null {
  if (typeof window === 'undefined') return null
  return localStorage.getItem(CLOUD_CODE_KEY)
}

// Сохранить syncCode в localStorage
export function saveSyncCode(code: string): void {
  if (typeof window === 'undefined') return
  localStorage.setItem(CLOUD_CODE_KEY, code)
}

// Очистить сохранённый syncCode
export function clearSyncCode(): void {
  if (typeof window === 'undefined') return
  localStorage.removeItem(CLOUD_CODE_KEY)
}

// Построить JSON-строку снимка прогресса (без base64-кодирования).
// Эта строка отправляется на сервер как поле `data`.
function buildBackupJson(): string {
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
  return JSON.stringify(backup)
}

// Применить JSON-снимок (из облака) локально.
function applyBackupJson(json: string): { ok: true } | { ok: false; error: string } {
  try {
    const backup = JSON.parse(json) as FullBackup
    if (!backup || typeof backup !== 'object') {
      return { ok: false, error: 'Неверный формат снимка' }
    }
    if (!backup.progress || !backup.favorites || !Array.isArray(backup.mistakes)) {
      return { ok: false, error: 'Снимок не содержит обязательных полей' }
    }
    saveProgress(backup.progress)
    if (backup.stats) saveStats(backup.stats)
    saveFavorites(backup.favorites)
    saveMistakes(backup.mistakes)
    if (backup.settings) saveSettings(backup.settings)
    // v2: применяем заморозки серии, если есть в снимке
    if (backup.freezeData) {
      saveStreakFreeze(backup.freezeData)
    }
    return { ok: true }
  } catch (err) {
    return { ok: false, error: 'Не удалось разобрать JSON: ' + (err as Error).message }
  }
}

// Загрузить текущий прогресс в облако (создать новую запись).
export async function uploadProgress(): Promise<CloudSyncResult> {
  if (typeof window === 'undefined') {
    return { ok: false, error: 'Недоступно на сервере' }
  }
  try {
    const data = buildBackupJson()
    const response = await fetch('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data }),
    })
    if (!response.ok) {
      const err = await response.json().catch(() => ({ error: 'Неизвестная ошибка' }))
      return { ok: false, error: err.error || `HTTP ${response.status}` }
    }
    const result = await response.json()
    saveSyncCode(result.syncCode)
    return { ok: true, syncCode: result.syncCode, createdAt: result.createdAt }
  } catch (err) {
    return { ok: false, error: 'Сетевая ошибка: ' + (err as Error).message }
  }
}

// Скачать прогресс из облака по коду и применить локально.
export async function downloadProgress(code: string): Promise<CloudDownloadResult> {
  if (typeof window === 'undefined') {
    return { ok: false, error: 'Недоступно на сервере' }
  }
  const cleanCode = code.trim().toUpperCase()
  if (!/^[A-Z0-9]{8}$/.test(cleanCode)) {
    return { ok: false, error: 'Код должен состоять из 8 символов (A-Z, 0-9)' }
  }
  try {
    const response = await fetch(`/api/progress?code=${encodeURIComponent(cleanCode)}`, {
      method: 'GET',
    })
    if (response.status === 404) {
      return { ok: false, error: 'Код не найден. Проверьте правильность ввода.' }
    }
    if (!response.ok) {
      const err = await response.json().catch(() => ({ error: 'Неизвестная ошибка' }))
      return { ok: false, error: err.error || `HTTP ${response.status}` }
    }
    const result = await response.json()
    // result.data — это JSON-строка снимка, применяем локально
    const apply = applyBackupJson(result.data)
    if (!apply.ok) {
      return { ok: false, error: 'Не удалось применить снимок: ' + apply.error }
    }
    saveSyncCode(result.syncCode)
    return { ok: true, syncCode: result.syncCode, updatedAt: result.updatedAt }
  } catch (err) {
    return { ok: false, error: 'Сетевая ошибка: ' + (err as Error).message }
  }
}

// Обновить существующую облачную запись (если syncCode уже сохранён).
export async function updateCloudProgress(): Promise<CloudUpdateResult> {
  if (typeof window === 'undefined') {
    return { ok: false, error: 'Недоступно на сервере' }
  }
  const code = getStoredSyncCode()
  if (!code) {
    return { ok: false, error: 'Нет привязанного кода. Сначала загрузите прогресс в облако.' }
  }
  try {
    const data = buildBackupJson()
    const response = await fetch(`/api/progress/${encodeURIComponent(code)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data }),
    })
    if (response.status === 404) {
      // Запись была удалена на сервере — очищаем локальный код
      clearSyncCode()
      return { ok: false, error: 'Облачная запись была удалена. Загрузите прогресс заново.' }
    }
    if (!response.ok) {
      const err = await response.json().catch(() => ({ error: 'Неизвестная ошибка' }))
      return { ok: false, error: err.error || `HTTP ${response.status}` }
    }
    const result = await response.json()
    return { ok: true, syncCode: result.syncCode, updatedAt: result.updatedAt }
  } catch (err) {
    return { ok: false, error: 'Сетевая ошибка: ' + (err as Error).message }
  }
}

// Получить информацию о текущем состоянии облачной синхронизации
export function getCloudSyncInfo(): { hasCode: boolean; syncCode: string | null } {
  const syncCode = getStoredSyncCode()
  return { hasCode: !!syncCode, syncCode }
}

// Совместимость: re-export настроек
export { loadSettings, saveSettings }
