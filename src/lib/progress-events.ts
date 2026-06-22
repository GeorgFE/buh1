/**
 * Глобальная шина событий для прогресса пользователя.
 *
 * Раньше компоненты (Stats, DailyGoal, WeakSpots) читали localStorage только
 * при монтировании — после ответа в Тест/Квиз/Экзамен данные устаревали до
 * перезагрузки вкладки. Теперь saveProgress/recordStudySession диспатчат
 * кастомные события, а useProgressSync() подписывается на них и обновляет
 * «tick», заставляя компоненты перечитать localStorage.
 *
 * События:
 *  - '1c-pro-progress'  → detail { progress: Progress }     (из saveProgress)
 *  - '1c-pro-stats'     → detail { stats: Stats }           (из saveStats / recordStudySession)
 *  - '1c-pro-favorites' → detail { count: number }          (из toggleFavorite)
 *  - '1c-pro-mistakes'  → detail { count: number }          (из addMistake / removeMistake)
 *
 * Все события — на window, срабатывают синхронно после записи в localStorage.
 * Это работает и в пределах одной вкладки (React-компоненты), и между вкладками
 * (через 'storage' event listener, см. ниже).
 */

export const PROGRESS_EVENT = '1c-pro-progress'
export const STATS_EVENT = '1c-pro-stats'
export const FAVORITES_EVENT = '1c-pro-favorites'
export const MISTAKES_EVENT = '1c-pro-mistakes'

/** Типы detail для событий */
export type ProgressEventDetail = { progress: unknown }
export type StatsEventDetail = { stats: unknown }
export type FavoritesEventDetail = { count: number }
export type MistakesEventDetail = { count: number }

/** Диспатчит событие '1c-pro-progress' на window. */
export function dispatchProgressEvent(progress: unknown) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent<ProgressEventDetail>(PROGRESS_EVENT, { detail: { progress } }),
  )
}

/** Диспатчит событие '1c-pro-stats' на window. */
export function dispatchStatsEvent(stats: unknown) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent<StatsEventDetail>(STATS_EVENT, { detail: { stats } }),
  )
}

/** Диспатчит событие '1c-pro-favorites' на window. */
export function dispatchFavoritesEvent(count: number) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent<FavoritesEventDetail>(FAVORITES_EVENT, { detail: { count } }),
  )
}

/** Диспатчит событие '1c-pro-mistakes' на window. */
export function dispatchMistakesEvent(count: number) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent<MistakesEventDetail>(MISTAKES_EVENT, { detail: { count } }),
  )
}

/**
 * Список всех имён событий прогресса — для useProgressSync, который
 * подписывается на все сразу.
 */
export const ALL_PROGRESS_EVENTS = [
  PROGRESS_EVENT,
  STATS_EVENT,
  FAVORITES_EVENT,
  MISTAKES_EVENT,
  'storage', // cross-tab sync через window.storage event
] as const
