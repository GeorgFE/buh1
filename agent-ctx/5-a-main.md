# Task 5-a: AnkiTrainer — Question Timer + Flashcard Mode

## Agent: Main
## Date: 2025-03-04

## Summary

Added two new features to the AnkiTrainer component:

### Feature 1: Question Timer
- Added `timerStartRef = useRef(Date.now())` to track when a question is shown (set in `loadOptions`)
- Added `answerElapsedSeconds` state, set when the user answers (in `handleAnswer` and `handleFlashcardAnswer`)
- Displayed elapsed time next to question number badge after answering: "Вопрос 5 · 12с"
- Added `Clock` icon with elapsed time in the answer result area (inside the correct/wrong result box)
- Timer starts on question load, stops on answer — no running re-renders

### Feature 2: Flashcard/Quick Review Mode Toggle
- Added `flashcardMode` state (persisted via settings in localStorage)
- Added toggle button in filter bar (next to "Только на повторение") with `Eye`/`EyeOff` icons
- When flashcard mode is ON:
  - Shows only question text, no answer options
  - Shows "Показать ответ" button
  - On reveal: shows correct answer in green-highlighted box
  - Shows "Знал" (+8 XP, SM-2 rating 4) and "Не знал" (+0 XP, SM-2 rating 0) buttons
  - After answering: shows result area with logic/mnemonic, "Далее" button
  - Auto-advance works for "Знал" answers when auto-next is enabled
- When flashcard mode is OFF: normal multiple-choice behavior (unchanged)
- `flashcardRevealed` state controls the reveal/answer flow
- Keyboard shortcuts updated: Space reveals answer, 1=Знал, 2=Не знал (in flashcard mode)
- Number keys 1-4 disabled in flashcard mode for answer selection
- Keyboard hints section updates dynamically based on mode

### Files Modified
1. **`/home/z/my-project/src/lib/sync-data.ts`**:
   - Added `flashcardMode: boolean` to `Settings` type
   - Updated `loadSettings()` defaults to include `flashcardMode: false`

2. **`/home/z/my-project/src/components/anki-trainer.tsx`**:
   - Added `Eye, EyeOff` to lucide-react imports
   - Added states: `flashcardMode`, `flashcardRevealed`, `answerElapsedSeconds`
   - Added `timerStartRef` ref
   - Updated `initialSettings` to include `flashcardMode`
   - Updated settings save effect to include `flashcardMode`
   - Updated `loadOptions` to reset `flashcardRevealed`, `answerElapsedSeconds`, and set `timerStartRef`
   - Updated `handleAnswer` to calculate and store elapsed time
   - Added `handleRevealFlashcard`, `handleFlashcardAnswer`, `handleToggleFlashcard` functions
   - Updated keyboard navigation with flashcard-aware logic and new refs
   - Updated question number badge to show elapsed time after answering
   - Added flashcard toggle button in filter bar
   - Conditionally render flashcard UI vs multiple-choice UI
   - Added Clock icon + elapsed time in result area
   - Updated footer hint text for flashcard mode
   - Updated keyboard shortcuts help section for flashcard mode

### Lint Status
✅ `bun run lint` passes with no errors
