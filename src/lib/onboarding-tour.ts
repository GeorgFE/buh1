/**
 * Onboarding tour — пошаговый тур по интерфейсу для новых пользователей.
 *
 * Хранит состояние «тур пройден» в localStorage, чтобы не показывать его
 * повторно. Тур можно запустить повторно из кнопки в шапке (Help menu).
 *
 * Каждый шаг описывает:
 * - selector: CSS-селектор элемента, который нужно подсветить
 * - title: короткий заголовок
 * - body: описание (1-3 предложения)
 * - placement: 'bottom' | 'top' | 'center' (если selector нет — показываем по центру)
 * - icon: имя иконки из lucide-react (для визуальной поддержки)
 */

const TOUR_COMPLETED_KEY = '1c-pro-tour-completed-v1'
const TOUR_SKIPPED_KEY = '1c-pro-tour-skipped-v1'

export type TourPlacement = 'bottom' | 'top' | 'center'

export type TourStep = {
  id: string
  selector: string | null  // null = показываем по центру без подсветки
  title: string
  body: string
  placement: TourPlacement
  icon: string  // lucide-react icon name
  accent?: string  // tailwind text color class
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'welcome',
    selector: null,
    title: 'Добро пожаловать в тренажёр 1С:Профессионал!',
    body: 'Короткий тур (6 шагов) познакомит вас с основными возможностями. Нажимайте «Далее» или клавишу Enter для продолжения. Тур можно пропустить — повторить позже можно из меню «?» в шапке.',
    placement: 'center',
    icon: 'GraduationCap',
    accent: 'text-violet-500',
  },
  {
    id: 'header-search',
    selector: 'button[aria-label="Поиск (Cmd+K)"]',
    title: 'Глобальный поиск',
    body: 'Нажмите эту кнопку или сочетание ⌘K / Ctrl+K для мгновенного поиска по всем 780 билетам — по вопросу, ответу, мнемонике или логике. Результаты можно отфильтровать по разделам и перейти прямо к нужному билету.',
    placement: 'bottom',
    icon: 'Search',
    accent: 'text-violet-500',
  },
  {
    id: 'tabs',
    selector: '[role="tablist"]',
    title: '13 вкладок — все режимы обучения',
    body: 'Тест (780 билетов, SM-2 интервальное повторение) · Квиз (с таймером) · Слабые места (отработка ошибок) · Экзамен (имитация финального теста) · Статистика · Ошибки · Избранное · Мнемо (137 приёмов) · Логика (101 блок) · Учебник (14 разделов) · Карта · Дерево · Синхр. Переключайте мышью или Alt+1..0, Alt+Q/W/E/R.',
    placement: 'bottom',
    icon: 'Layers',
    accent: 'text-fuchsia-500',
  },
  {
    id: 'sections-toggle',
    selector: 'button[aria-expanded]',
    title: 'Разделы экзамена',
    body: 'Нажмите эту кнопку, чтобы развернуть список всех 14 разделов с прогрессом по каждому. Бейджи показывают, сколько билетов уже изучено. Зелёная подсветка — раздел пройден полностью.',
    placement: 'bottom',
    icon: 'BookOpen',
    accent: 'text-emerald-500',
  },
  {
    id: 'theme-keyboard',
    selector: 'button[aria-label="Горячие клавиши (?)"]',
    title: 'Тёмная тема и горячие клавиши',
    body: 'Кнопка клавиатуры (?) открывает список всех горячих клавиш: 1-4 для выбора ответа, Enter для «Далее», Alt+цифра для переключения вкладок. Рядом — переключатель темы (Светлая / Тёмная / Системная).',
    placement: 'bottom',
    icon: 'Keyboard',
    accent: 'text-sky-500',
  },
  {
    id: 'sync-cta',
    selector: '#radix-_r_2_-trigger-sync',
    title: 'Сохранение прогресса',
    body: 'Прогресс хранится локально в браузере. Чтобы перенести его на другое устройство, откройте вкладку «Синхр.» и загрузите снимок в облако — получите короткий 8-символьный код. Также доступен экспорт в CSV и базовый токен.',
    placement: 'bottom',
    icon: 'Cloud',
    accent: 'text-cyan-500',
  },
  {
    id: 'final',
    selector: null,
    title: 'Готово! Удачи на экзамене 🎓',
    body: 'Тур окончен. Начните с вкладки «Тест» — ответьте на 10-20 вопросов, чтобы алгоритм SM-2 собрал данные. Потом загляните в «Статистику», чтобы увидеть прогресс, и в «Слабые места» для отработки ошибок. Нажмите «?» в шапке, чтобы повторить этот тур.',
    placement: 'center',
    icon: 'Trophy',
    accent: 'text-amber-500',
  },
]

export function isTourCompleted(): boolean {
  if (typeof window === 'undefined') return false
  return localStorage.getItem(TOUR_COMPLETED_KEY) === '1'
}

export function isTourSkipped(): boolean {
  if (typeof window === 'undefined') return false
  return localStorage.getItem(TOUR_SKIPPED_KEY) === '1'
}

export function markTourCompleted(): void {
  if (typeof window === 'undefined') return
  localStorage.setItem(TOUR_COMPLETED_KEY, '1')
}

export function markTourSkipped(): void {
  if (typeof window === 'undefined') return
  localStorage.setItem(TOUR_SKIPPED_KEY, '1')
}

/** Reset tour state — показываем тур заново при следующем визите. */
export function resetTour(): void {
  if (typeof window === 'undefined') return
  localStorage.removeItem(TOUR_COMPLETED_KEY)
  localStorage.removeItem(TOUR_SKIPPED_KEY)
}

/**
 * Решает, нужно ли автоматически запустить тур при текущем визите.
 * Правила:
 * - Если тур уже пройден или пропущен — не запускаем.
 * - Если у пользователя есть прогресс (cards в localStorage) — не запускаем
 *   (он уже знаком с интерфейсом).
 * - Иначе — запускаем.
 */
export function shouldAutoStartTour(): boolean {
  if (typeof window === 'undefined') return false
  if (isTourCompleted() || isTourSkipped()) return false
  try {
    const raw = localStorage.getItem('1c-pro-progress-v1')
    if (!raw) return true  // нет прогресса → новый пользователь
    const p = JSON.parse(raw)
    // Если уже есть хотя бы 1 карточка — не запускаем
    if (p && p.cards && Object.keys(p.cards).length > 0) return false
    return true
  } catch {
    return true
  }
}
