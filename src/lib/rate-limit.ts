// Простой in-memory rate limiter для защиты API-эндпоинтов.
// Хранит скользящее окно запросов на IP-адрес.
// Не использует Redis/внешние хранилища — подходит для single-instance dev-сервера.

type RateLimitOptions = {
  /** Максимальное количество запросов в окне. */
  limit: number
  /** Размер окна в миллисекундах. */
  windowMs: number
}

type Bucket = {
  /** Timestamps запросов в текущем окне. */
  hits: number[]
}

// Map: identifier (обычно IP) → Bucket
const buckets = new Map<string, Bucket>()

// Периодическая очистка устаревших корзин, чтобы память не утекала.
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000 // 5 минут
let lastCleanup = Date.now()

function cleanupStaleBuckets(now: number, windowMs: number) {
  if (now - lastCleanup < CLEANUP_INTERVAL_MS) return
  lastCleanup = now
  const cutoff = now - windowMs
  for (const [key, bucket] of buckets.entries()) {
    bucket.hits = bucket.hits.filter(ts => ts > cutoff)
    if (bucket.hits.length === 0) {
      buckets.delete(key)
    }
  }
}

export type RateLimitResult = {
  /** true — запрос разрешён, false — превышен лимит. */
  allowed: boolean
  /** Сколько запросов уже сделано в окне (включая текущий). */
  current: number
  /** Лимит запросов в окне. */
  limit: number
  /** Сколько миллисекунд до сброса окна. */
  resetInMs: number
}

/**
 * Проверяет, разрешён ли запрос с указанным идентификатором (обычно IP).
 * Побочный эффект: добавляет timestamp запроса в корзину, если разрешено.
 */
export function checkRateLimit(
  identifier: string,
  options: RateLimitOptions,
): RateLimitResult {
  const now = Date.now()
  cleanupStaleBuckets(now, options.windowMs)

  const bucket = buckets.get(identifier) ?? { hits: [] }
  // Оставляем только запросы в текущем окне
  const cutoff = now - options.windowMs
  bucket.hits = bucket.hits.filter(ts => ts > cutoff)

  if (bucket.hits.length >= options.limit) {
    // Самый старый запрос в окне — когда он «выпадет», лимит сбросится
    const oldest = bucket.hits[0] ?? now
    return {
      allowed: false,
      current: bucket.hits.length,
      limit: options.limit,
      resetInMs: Math.max(0, oldest + options.windowMs - now),
    }
  }

  bucket.hits.push(now)
  buckets.set(identifier, bucket)

  return {
    allowed: true,
    current: bucket.hits.length,
    limit: options.limit,
    resetInMs: options.windowMs,
  }
}

/**
 * Извлекает IP-адрес клиента из входящего запроса Next.js.
 * Учитывает заголовки X-Forwarded-For и X-Real-IP, которые выставляет Caddy.
 */
export function getClientIP(request: Request): string {
  const xff = request.headers.get('x-forwarded-for')
  if (xff) {
    // X-Forwarded-For: client, proxy1, proxy2 — берём первый
    return xff.split(',')[0].trim()
  }
  const xri = request.headers.get('x-real-ip')
  if (xri) return xri.trim()
  return 'unknown'
}
