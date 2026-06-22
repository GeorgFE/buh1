// Система избранного
import { dispatchFavoritesEvent } from '@/lib/progress-events'

const FAVORITES_KEY = '1c-pro-favorites-v1'

export type FavoritesData = { ticketIds: string[]; notes: Record<string, string> }

export function loadFavorites(): FavoritesData {
  if (typeof window === 'undefined') return { ticketIds: [], notes: {} }
  try { const raw = localStorage.getItem(FAVORITES_KEY); if (!raw) return { ticketIds: [], notes: {} }; return JSON.parse(raw) }
  catch { return { ticketIds: [], notes: {} } }
}
export function saveFavorites(data: FavoritesData) {
  if (typeof window !== 'undefined') {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(data))
    dispatchFavoritesEvent(data.ticketIds.length)
  }
}
export function toggleFavorite(ticketId: string): FavoritesData {
  const data = loadFavorites()
  const idx = data.ticketIds.indexOf(ticketId)
  if (idx >= 0) data.ticketIds.splice(idx, 1); else data.ticketIds.push(ticketId)
  saveFavorites(data); return data
}
export function isFavorite(ticketId: string): boolean { return loadFavorites().ticketIds.includes(ticketId) }

