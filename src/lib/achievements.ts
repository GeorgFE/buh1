/**
 * Система достижений с уведомлениями.
 *
 * Раньше достижения показывались только в StatsView как заблокированные/открытые
 * бейджи — пользователь мог не заметить, что открыл новое. Теперь при каждом
 * сохранении прогресса мы сравниваем открытый набор с предыдущим и диспатчим
 * событие '1c-pro-achievement-unlocked' для каждого нового достижения.
 *
 * Hook useAchievementNotifier слушает это событие и показывает sonner-toast
 * с иконкой и описанием.
 */

export const ACHIEVEMENT_EVENT = '1c-pro-achievement-unlocked'

export type AchievementId =
  | 'first-step'
  | 'ten-questions'
  | 'fifty-questions'
  | 'hundred-questions'
  | 'level-5'
  | 'level-10'
  | 'streak-3'
  | 'streak-7'
  | 'streak-30'
  | 'learned-100'
  | 'learned-half'
  | 'all-learned'
  | 'quiz-perfect'
  | 'daily-goal-7'

export type Achievement = {
  id: AchievementId
  title: string
  desc: string
  /** Имя иконки из lucide-react (строкой, чтобы сериализовать в localStorage) */
  icon: string
  /** Tailwind-класс цвета иконки */
  color: string
  /** Функция проверки — открыто ли достижение */
  check: (ctx: AchievementContext) => boolean
  /** Человеческое описание цели и текущего прогресса (0..1) */
  progress?: (ctx: AchievementContext) => { current: number; target: number; label: string }
}

export type AchievementContext = {
  /** Кол-во уникальных билетов с хотя бы одним отзывом */
  totalReviewed: number
  /** Кол-во изученных (repetitions >= 2) билетов */
  totalLearned: number
  /** Текущий уровень пользователя */
  level: number
  /** Текущая серия дней подряд */
  streak: number
  /** Кол-во XP */
  xp: number
  /** Кол-во пройденных квизов (из истории квизов в localStorage) */
  quizzesCompleted: number
  /** Кол-во дней подряд, когда цель дня была выполнена */
  dailyGoalStreak: number
}

export const ACHIEVEMENTS: Achievement[] = [
  {
    id: 'first-step',
    title: 'Первый шаг',
    desc: 'Ответить на первый вопрос',
    icon: 'Star',
    color: 'text-amber-500',
    check: (c) => c.totalReviewed >= 1,
    progress: (c) => ({ current: Math.min(c.totalReviewed, 1), target: 1, label: 'Вопросов отвечено' }),
  },
  {
    id: 'ten-questions',
    title: 'Десятка',
    desc: 'Ответить на 10 вопросов',
    icon: 'CheckCircle2',
    color: 'text-emerald-500',
    check: (c) => c.totalReviewed >= 10,
    progress: (c) => ({ current: Math.min(c.totalReviewed, 10), target: 10, label: 'Вопросов отвечено' }),
  },
  {
    id: 'fifty-questions',
    title: 'Полусотня',
    desc: 'Ответить на 50 вопросов',
    icon: 'Zap',
    color: 'text-sky-500',
    check: (c) => c.totalReviewed >= 50,
    progress: (c) => ({ current: Math.min(c.totalReviewed, 50), target: 50, label: 'Вопросов отвечено' }),
  },
  {
    id: 'hundred-questions',
    title: 'Сотня',
    desc: 'Ответить на 100 вопросов',
    icon: 'Trophy',
    color: 'text-orange-500',
    check: (c) => c.totalReviewed >= 100,
    progress: (c) => ({ current: Math.min(c.totalReviewed, 100), target: 100, label: 'Вопросов отвечено' }),
  },
  {
    id: 'level-5',
    title: '5 уровень',
    desc: 'Достичь 5 уровня',
    icon: 'Award',
    color: 'text-violet-500',
    check: (c) => c.level >= 5,
    progress: (c) => ({ current: Math.min(c.level, 5), target: 5, label: 'Текущий уровень' }),
  },
  {
    id: 'level-10',
    title: '10 уровень',
    desc: 'Достичь 10 уровня',
    icon: 'Award',
    color: 'text-fuchsia-500',
    check: (c) => c.level >= 10,
    progress: (c) => ({ current: Math.min(c.level, 10), target: 10, label: 'Текущий уровень' }),
  },
  {
    id: 'streak-3',
    title: 'Серия 3 дня',
    desc: 'Заниматься 3 дня подряд',
    icon: 'Flame',
    color: 'text-red-500',
    check: (c) => c.streak >= 3,
    progress: (c) => ({ current: Math.min(c.streak, 3), target: 3, label: 'Дней подряд' }),
  },
  {
    id: 'streak-7',
    title: 'Неделя',
    desc: 'Заниматься 7 дней подряд',
    icon: 'Calendar',
    color: 'text-fuchsia-500',
    check: (c) => c.streak >= 7,
    progress: (c) => ({ current: Math.min(c.streak, 7), target: 7, label: 'Дней подряд' }),
  },
  {
    id: 'streak-30',
    title: 'Месяц',
    desc: 'Заниматься 30 дней подряд',
    icon: 'Calendar',
    color: 'text-rose-500',
    check: (c) => c.streak >= 30,
    progress: (c) => ({ current: Math.min(c.streak, 30), target: 30, label: 'Дней подряд' }),
  },
  {
    id: 'learned-100',
    title: '100 изучено',
    desc: 'Изучить 100 билетов',
    icon: 'BookOpen',
    color: 'text-teal-500',
    check: (c) => c.totalLearned >= 100,
    progress: (c) => ({ current: Math.min(c.totalLearned, 100), target: 100, label: 'Билетов изучено' }),
  },
  {
    id: 'learned-half',
    title: 'Половина',
    desc: 'Изучить 390 билетов',
    icon: 'Target',
    color: 'text-indigo-500',
    check: (c) => c.totalLearned >= 390,
    progress: (c) => ({ current: Math.min(c.totalLearned, 390), target: 390, label: 'Билетов изучено' }),
  },
  {
    id: 'all-learned',
    title: 'Мастер 1С',
    desc: 'Изучить все 780 билетов',
    icon: 'Trophy',
    color: 'text-yellow-500',
    check: (c) => c.totalLearned >= 780,
    progress: (c) => ({ current: Math.min(c.totalLearned, 780), target: 780, label: 'Билетов изучено' }),
  },
  {
    id: 'quiz-perfect',
    title: 'Идеальный квиз',
    desc: 'Пройти квиз на 100%',
    icon: 'Sparkles',
    color: 'text-violet-500',
    check: (c) => c.quizzesCompleted >= 1,
    progress: (c) => ({ current: Math.min(c.quizzesCompleted, 1), target: 1, label: 'Идеальных квизов' }),
  },
  {
    id: 'daily-goal-7',
    title: 'Неделя целей',
    desc: '7 дней подряд выполнять цель дня',
    icon: 'Target',
    color: 'text-emerald-500',
    check: (c) => c.dailyGoalStreak >= 7,
    progress: (c) => ({ current: Math.min(c.dailyGoalStreak, 7), target: 7, label: 'Дней подряд с целью' }),
  },
]

const UNLOCKED_KEY = '1c-pro-unlocked-achievements-v1'
const SEEN_KEY = '1c-pro-achievements-seen-v1'
const UNLOCK_DATES_KEY = '1c-pro-achievement-unlock-dates-v1'

/** Загружает множество id уже открытых достижений. */
export function loadUnlockedAchievements(): Set<AchievementId> {
  if (typeof window === 'undefined') return new Set()
  try {
    const raw = localStorage.getItem(UNLOCKED_KEY)
    if (!raw) return new Set()
    const arr = JSON.parse(raw) as AchievementId[]
    return new Set(arr)
  } catch {
    return new Set()
  }
}

/** Сохраняет множество id открытых достижений. */
export function saveUnlockedAchievements(ids: Set<AchievementId>) {
  if (typeof window === 'undefined') return
  localStorage.setItem(UNLOCKED_KEY, JSON.stringify(Array.from(ids)))
}

/** Загружает карту: id достижения → ISO-дата открытия. */
export function loadUnlockDates(): Record<string, string> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = localStorage.getItem(UNLOCK_DATES_KEY)
    if (!raw) return {}
    return JSON.parse(raw) as Record<string, string>
  } catch {
    return {}
  }
}

/** Сохраняет карту дат открытия достижений. */
export function saveUnlockDates(dates: Record<string, string>) {
  if (typeof window === 'undefined') return
  localStorage.setItem(UNLOCK_DATES_KEY, JSON.stringify(dates))
}

/**
 * Загружает множество id достижений, которые пользователь уже ВИДЕЛ в Stats.
 * Используется для пометки «NEW» — недавно открытых, но ещё не показанных.
 */
export function loadSeenAchievements(): Set<AchievementId> {
  if (typeof window === 'undefined') return new Set()
  try {
    const raw = localStorage.getItem(SEEN_KEY)
    if (!raw) return new Set()
    const arr = JSON.parse(raw) as AchievementId[]
    return new Set(arr)
  } catch {
    return new Set()
  }
}

/**
 * Сохраняет множество «увиденных» достижений.
 * Вызывается из StatsView после монтирования — «поглощает» все NEW-бейджи.
 */
export function markAllUnlockedAsSeen() {
  if (typeof window === 'undefined') return
  const unlocked = loadUnlockedAchievements()
  localStorage.setItem(SEEN_KEY, JSON.stringify(Array.from(unlocked)))
}

/**
 * Сравнивает текущее состояние с сохранённым множеством открытых достижений.
 * Возвращает массив НОВО открытых (для диспатча уведомлений) и обновлённое множество.
 */
export function detectNewlyUnlocked(ctx: AchievementContext): {
  newlyUnlocked: Achievement[]
  allUnlocked: Set<AchievementId>
} {
  const previouslyUnlocked = loadUnlockedAchievements()
  const allUnlocked = new Set<AchievementId>(previouslyUnlocked)
  const newlyUnlocked: Achievement[] = []

  for (const a of ACHIEVEMENTS) {
    if (a.check(ctx)) {
      if (!previouslyUnlocked.has(a.id)) {
        newlyUnlocked.push(a)
      }
      allUnlocked.add(a.id)
    }
  }

  if (newlyUnlocked.length > 0) {
    saveUnlockedAchievements(allUnlocked)
    // Записываем даты открытия для модалки деталей достижения
    const dates = loadUnlockDates()
    const nowIso = new Date().toISOString()
    for (const a of newlyUnlocked) {
      if (!dates[a.id]) dates[a.id] = nowIso
    }
    saveUnlockDates(dates)
  }

  return { newlyUnlocked, allUnlocked }
}

/**
 * Диспатчит '1c-pro-achievement-unlocked' событие для каждого нового достижения.
 * Вызывается из hook'а useAchievementChecker после каждого сохранения прогресса.
 */
export function dispatchAchievementUnlocked(a: Achievement) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent<Achievement>(ACHIEVEMENT_EVENT, { detail: a }),
  )
}
