// Streak Freeze System — protects the user's day-streak when they miss a day.
//
// Once per 7-day rolling window, if the user misses a day (didn't answer any
// question), the freeze is automatically consumed to "skip" that day and keep
// the streak alive. Earned freezes are accumulated up to a small maximum.
//
// Storage layout (single localStorage key):
// {
//   freezesAvailable: number,    // currently available freezes (max 2)
//   lastEarnedDate: string|null, // ISO date when the last freeze was earned
//   lastUsedDate: string|null,   // ISO date when a freeze was consumed
//   usedDates: string[],         // history of dates "skipped" by freezes
// }
//
// Earning rules:
// - On every study session day, we check if 7+ days passed since lastEarnedDate.
//   If so, award 1 freeze (capped at MAX_FREEZES).
// - On the very first study session, the user starts with 0 freezes (must earn).
//
// Consumption:
// - When updateStreak detects a missed day (lastStudyDate < yesterday), it
//   checks if freezesAvailable > 0 and consumes one to bridge the gap.
//   The streak continues from the previous value (rather than resetting to 1).

const STREAK_FREEZE_KEY = '1c-pro-streak-freeze-v1'

export const MAX_FREEZES = 2
export const FREEZE_EARN_INTERVAL_DAYS = 7

export type StreakFreezeData = {
  freezesAvailable: number
  lastEarnedDate: string | null
  lastUsedDate: string | null
  usedDates: string[]
}

export const DEFAULT_STREAK_FREEZE: StreakFreezeData = {
  freezesAvailable: 0,
  lastEarnedDate: null,
  lastUsedDate: null,
  usedDates: [],
}

function todayISO(): string {
  const d = new Date()
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

function dateNDaysAgo(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

export function loadStreakFreeze(): StreakFreezeData {
  if (typeof window === 'undefined') return { ...DEFAULT_STREAK_FREEZE }
  try {
    const raw = localStorage.getItem(STREAK_FREEZE_KEY)
    if (!raw) return { ...DEFAULT_STREAK_FREEZE }
    const parsed = JSON.parse(raw) as Partial<StreakFreezeData>
    return {
      freezesAvailable: typeof parsed.freezesAvailable === 'number' ? parsed.freezesAvailable : 0,
      lastEarnedDate: parsed.lastEarnedDate ?? null,
      lastUsedDate: parsed.lastUsedDate ?? null,
      usedDates: Array.isArray(parsed.usedDates) ? parsed.usedDates : [],
    }
  } catch {
    return { ...DEFAULT_STREAK_FREEZE }
  }
}

export function saveStreakFreeze(data: StreakFreezeData): void {
  if (typeof window === 'undefined') return
  localStorage.setItem(STREAK_FREEZE_KEY, JSON.stringify(data))
}

/**
 * Awards a freeze if 7+ days passed since the last earned freeze.
 * Returns the updated data (and whether a new freeze was earned).
 * Should be called whenever the user studies (after updateStreak).
 */
export function maybeAwardFreeze(): { data: StreakFreezeData; earned: boolean } {
  const data = loadStreakFreeze()
  const today = todayISO()
  if (data.freezesAvailable >= MAX_FREEZES) {
    return { data, earned: false }
  }
  // First time: start counting from today, don't award immediately.
  if (!data.lastEarnedDate) {
    const updated = { ...data, lastEarnedDate: today }
    saveStreakFreeze(updated)
    return { data: updated, earned: false }
  }
  // Compute days since last earned
  const [ly, lm, ld] = data.lastEarnedDate.split('-').map(Number)
  const last = new Date(ly, lm - 1, ld)
  const now = new Date()
  const diffMs = now.getTime() - last.getTime()
  const diffDays = Math.floor(diffMs / (24 * 60 * 60 * 1000))
  if (diffDays >= FREEZE_EARN_INTERVAL_DAYS) {
    const updated: StreakFreezeData = {
      ...data,
      freezesAvailable: Math.min(MAX_FREEZES, data.freezesAvailable + 1),
      lastEarnedDate: today,
    }
    saveStreakFreeze(updated)
    return { data: updated, earned: true }
  }
  return { data, earned: false }
}

/**
 * Attempts to consume a freeze to skip the missed `yesterday` date.
 * Returns { consumed: true, data } if a freeze was used, otherwise { consumed: false, data }.
 * The "skipped" date is recorded in usedDates so it appears in the heatmap.
 */
export function tryConsumeFreeze(missedDate: string): { consumed: boolean; data: StreakFreezeData } {
  const data = loadStreakFreeze()
  if (data.freezesAvailable <= 0) {
    return { consumed: false, data }
  }
  const updated: StreakFreezeData = {
    ...data,
    freezesAvailable: data.freezesAvailable - 1,
    lastUsedDate: todayISO(),
    usedDates: [...data.usedDates, missedDate].slice(-365), // cap history
  }
  saveStreakFreeze(updated)
  return { consumed: true, data: updated }
}

/**
 * Returns a friendly summary for UI display.
 */
export function getStreakFreezeSummary(): {
  available: number
  max: number
  nextEarnDate: string | null  // ISO date when next freeze can be earned
  daysUntilNext: number | null
  lastUsed: string | null
  totalUsed: number
} {
  const data = loadStreakFreeze()
  let nextEarnDate: string | null = null
  let daysUntilNext: number | null = null
  if (data.freezesAvailable < MAX_FREEZES && data.lastEarnedDate) {
    const [ly, lm, ld] = data.lastEarnedDate.split('-').map(Number)
    const last = new Date(ly, lm - 1, ld)
    const next = new Date(last)
    next.setDate(next.getDate() + FREEZE_EARN_INTERVAL_DAYS)
    nextEarnDate = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`
    const now = new Date()
    const diffMs = next.getTime() - now.getTime()
    daysUntilNext = Math.max(0, Math.ceil(diffMs / (24 * 60 * 60 * 1000)))
  }
  return {
    available: data.freezesAvailable,
    max: MAX_FREEZES,
    nextEarnDate,
    daysUntilNext,
    lastUsed: data.lastUsedDate,
    totalUsed: data.usedDates.length,
  }
}

/** Resets all freeze data — used by "reset progress". */
export function resetStreakFreeze(): void {
  if (typeof window === 'undefined') return
  localStorage.removeItem(STREAK_FREEZE_KEY)
}

// Export helpers for tests / external use
export { todayISO, dateNDaysAgo }
