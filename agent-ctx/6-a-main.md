# Task 6-a: Sound Effects + Personal Notes

## Summary
Added two new features to the 1C:Professional exam trainer:

### Feature 1: Sound Effects System
- **New file**: `src/lib/sound-effects.ts` (~95 lines)
  - Web Audio API based, no external dependencies
  - `playCorrectSound()` — ascending C5→E5 two-tone chime (sine wave, 100ms each, with fade)
  - `playWrongSound()` — descending E4→C4 tone (triangle wave, 150ms, with frequency ramp + fade)
  - `playAchievementSound()` — ascending C5→E5→G5 fanfare (sine wave, 80ms each)
  - `playClickSound()` — 1000Hz, 30ms, square wave at low volume
  - `isSoundsEnabled()` / `setSoundsEnabled()` — localStorage key `1c-pro-sounds-enabled-v1`, default: false
  - `getOrCreateAudioContext()` — lazy singleton with suspend/resume handling
  - All play functions wrapped with enabled check; silent fallback if AudioContext unavailable

- **AnkiTrainer integration**:
  - Sound toggle button (Volume2/VolumeX icons) in filters area next to flashcard toggle
  - `playCorrectSound()` on correct answer, `playWrongSound()` on incorrect (both normal and flashcard mode)
  - Sound preference persisted via sound-effects module

- **QuizView integration**:
  - Sound toggle checkbox in setup screen footer (labeled "Звуковые эффекты")
  - `playCorrectSound()` / `playWrongSound()` on answer
  - `playAchievementSound()` on quiz completion with >=80% accuracy (300ms delay)

### Feature 2: Personal Notes on Questions
- **New file**: `src/lib/question-notes.ts` (~50 lines)
  - `loadNotes()` / `saveNotes()` — localStorage key `1c-pro-question-notes-v1`
  - `getNote(ticketId)` / `setNote(ticketId, note)` / `deleteNote(ticketId)` / `hasNote(ticketId)`
  - Empty string deletes the note entry

- **AnkiTrainer integration**:
  - MessageSquare icon button next to favorite star in question header
  - Popover with Textarea for editing notes (debounced 500ms auto-save)
  - Note icon highlighted (filled violet) when a note exists
  - Note preview (first line, truncated at 80 chars) shown below mnemonic area when result is shown
  - Note content resets when ticket changes

- **GlobalSearch integration**:
  - `loadNotes()` called in sidecar useMemo (alongside favorites/mistakes/progress)
  - Small filled violet MessageSquare icon shown next to star in search results if a ticket has a note
  - `hasNote` prop added to TicketItemProps

## Files Changed
1. `src/lib/sound-effects.ts` — NEW
2. `src/lib/question-notes.ts` — NEW
3. `src/components/anki-trainer.tsx` — Modified (sound + notes integration)
4. `src/components/quiz-view.tsx` — Modified (sound integration)
5. `src/components/global-search.tsx` — Modified (notes indicator)

## Lint
All files pass `bun run lint` with 0 errors, 0 warnings.
