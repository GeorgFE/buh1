// Personal notes on question tickets
// Stored in localStorage as a flat Record<string, string>

const NOTES_KEY = '1c-pro-question-notes-v1'

export function loadNotes(): Record<string, string> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = localStorage.getItem(NOTES_KEY)
    if (!raw) return {}
    return JSON.parse(raw)
  } catch {
    return {}
  }
}

export function saveNotes(notes: Record<string, string>): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify(notes))
  } catch {
    // silent
  }
}

export function getNote(ticketId: string): string {
  return loadNotes()[ticketId] ?? ''
}

export function setNote(ticketId: string, note: string): void {
  const notes = loadNotes()
  if (note.trim() === '') {
    delete notes[ticketId]
  } else {
    notes[ticketId] = note
  }
  saveNotes(notes)
}

export function deleteNote(ticketId: string): void {
  const notes = loadNotes()
  delete notes[ticketId]
  saveNotes(notes)
}

export function hasNote(ticketId: string): boolean {
  return getNote(ticketId) !== ''
}
