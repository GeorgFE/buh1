// Daily Goal tracking — keeps a per-day target of questions answered
// and counts today's progress toward that target.
//
// Stored under a single localStorage key as a small JSON document:
// {
//   target: number,         // user-configured daily target (questions)
//   history: { [isoDate]: number } // answered count per day (last 365 d)
// }
//
// The "answered today" count is also fed from stats.dailyCounts[today]
// so manual study sessions (Test / Quiz / Weak spots / Exam) all count.

const DAILY_GOAL_KEY = '1c-pro-daily-goal-v1'

export type DailyGoalData = {
  target: number
  history: Record<string, number>
}

export const DAILY_GOAL_PRESETS: number[] = [10, 20, 30, 50]

export const DEFAULT_DAILY_GOAL: DailyGoalData = {
  target: 20,
  history: {},
}

export function loadDailyGoal(): DailyGoalData {
  if (typeof window === 'undefined') return { ...DEFAULT_DAILY_GOAL }
  try {
    const raw = localStorage.getItem(DAILY_GOAL_KEY)
    if (!raw) return { ...DEFAULT_DAILY_GOAL }
    const parsed = JSON.parse(raw) as Partial<DailyGoalData>
    return {
      target: typeof parsed.target === 'number' && parsed.target > 0
        ? parsed.target
        : DEFAULT_DAILY_GOAL.target,
      history: parsed.history && typeof parsed.history === 'object'
        ? parsed.history
        : {},
    }
  } catch {
    return { ...DEFAULT_DAILY_GOAL }
  }
}

export function saveDailyGoal(data: DailyGoalData): void {
  if (typeof window === 'undefined') return
  // Trim history to last 365 days to control size
  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - 365)
  const cutoffIso = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`
  const trimmedHistory: Record<string, number> = {}
  for (const [date, count] of Object.entries(data.history)) {
    if (date >= cutoffIso) trimmedHistory[date] = count
  }
  localStorage.setItem(DAILY_GOAL_KEY, JSON.stringify({ target: data.target, history: trimmedHistory }))
}

export function setDailyGoalTarget(target: number): DailyGoalData {
  const data = loadDailyGoal()
  data.target = target
  saveDailyGoal(data)
  return data
}

// Today's answered count comes from stats.dailyCounts (single source of truth).
// We expose this helper so the widget doesn't have to re-read stats itself.
export function todayAnsweredCount(dailyCounts: Record<string, number> | undefined): number {
  const today = todayISO()
  return dailyCounts?.[today] ?? 0
}

export function todayISO(): string {
  const d = new Date()
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

// Last N days of goal completion (for streak / weekly chart)
export function lastNDaysGoalStatus(
  data: DailyGoalData,
  dailyCounts: Record<string, number> | undefined,
  n: number,
): { date: string; label: string; answered: number; target: number; met: boolean }[] {
  const out: { date: string; label: string; answered: number; target: number; met: boolean }[] = []
  const today = new Date()
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today)
    d.setDate(d.getDate() - i)
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const label = `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`
    const answered = dailyCounts?.[iso] ?? 0
    // For past days, target is what was set then (we don't track historical target,
    // so we use current target as a reasonable proxy).
    out.push({ date: iso, label, answered, target: data.target, met: answered >= data.target })
  }
  return out
}

// Current daily goal streak (consecutive days up to & including today where
// the target was met). Today counts even if not yet met IF it was met yesterday
// — but the streak itself only increments on met days.
export function dailyGoalStreak(
  data: DailyGoalData,
  dailyCounts: Record<string, number> | undefined,
): number {
  let streak = 0
  const today = new Date()
  for (let i = 0; i < 365; i++) {
    const d = new Date(today)
    d.setDate(d.getDate() - i)
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const answered = dailyCounts?.[iso] ?? 0
    if (answered >= data.target) {
      streak++
    } else {
      // Allow today to be "in progress" without breaking the streak
      if (i === 0) continue
      break
    }
  }
  return streak
}
