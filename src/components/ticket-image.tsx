'use client'

import { useState, useCallback, useEffect } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { ChevronLeft, ChevronRight, Image as ImageIcon, Maximize2, X } from 'lucide-react'

type TicketImageProps = {
  images: string[]
  /** Заголовок вопроса (для алт-текста и подписи) */
  caption?: string
  /** Компактный режим — без подписи и без увеличенного preview */
  compact?: boolean
  /** Класс для контейнера */
  className?: string
}

/**
 * Компонент для отображения изображений билета.
 * Поддерживает:
 * - Одно или несколько изображений
 * - Кликабельные превью с увеличенным просмотром в диалоге
 * - Навигация между изображениями (стрелки, клавиатура)
 * - Адаптивная высота с сохранением пропорций
 */
export function TicketImage({ images, caption, compact = false, className = '' }: TicketImageProps) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)

  const closeLightbox = useCallback(() => setLightboxIndex(null), [])
  const showPrev = useCallback(() => {
    setLightboxIndex((idx) => (idx === null ? null : (idx - 1 + images.length) % images.length))
  }, [images.length])
  const showNext = useCallback(() => {
    setLightboxIndex((idx) => (idx === null ? null : (idx + 1) % images.length))
  }, [images.length])

  // Клавиатурная навигация в лайтбоксе
  useEffect(() => {
    if (lightboxIndex === null) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLightbox()
      else if (e.key === 'ArrowLeft') showPrev()
      else if (e.key === 'ArrowRight') showNext()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [lightboxIndex, closeLightbox, showPrev, showNext])

  if (!images || images.length === 0) return null

  // Single image — компактный режим
  if (images.length === 1) {
    return (
      <>
        <div className={`ticket-image-single ${className}`}>
          <div className="relative group rounded-lg overflow-hidden border border-amber-200/60 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20">
            <button
              type="button"
              onClick={() => setLightboxIndex(0)}
              className="block w-full cursor-zoom-in"
              aria-label="Увеличить изображение"
              title="Кликните, чтобы увеличить"
            >
              
              <img
                src={images[0]}
                alt={caption || 'Скриншот из 1С:Бухгалтерия 8'}
                className="w-full h-auto max-h-[420px] object-contain bg-white dark:bg-slate-900 transition-transform group-hover:scale-[1.01]"
                loading="lazy"
              />
            </button>
            <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
              <div className="bg-black/60 text-white rounded-md px-2 py-1 text-xs flex items-center gap-1 backdrop-blur-sm">
                <Maximize2 className="h-3 w-3" />
                <span>Увеличить</span>
              </div>
            </div>
            <div className="absolute top-2 left-2">
              <Badge variant="secondary" className="bg-amber-100/90 text-amber-800 dark:bg-amber-950/80 dark:text-amber-200 backdrop-blur-sm text-[10px]">
                <ImageIcon className="h-3 w-3 mr-1" />
                1С:Бухгалтерия 3.0
              </Badge>
            </div>
          </div>
          {!compact && caption && (
            <p className="mt-1.5 text-xs text-muted-foreground italic">
              {caption}
            </p>
          )}
        </div>

        {/* Lightbox */}
        {lightboxIndex !== null && (
          <Dialog open={true} onOpenChange={(o) => !o && closeLightbox()}>
            <DialogContent showCloseButton={false} className="max-w-5xl w-[95vw] p-0 overflow-hidden bg-black/95 border-border">
              <DialogTitle className="sr-only">Просмотр изображения</DialogTitle>
              <DialogDescription className="sr-only">
                Скриншот из 1С:Бухгалтерия 8 ред. 3.0
              </DialogDescription>
              <div className="relative flex items-center justify-center min-h-[60vh] max-h-[88vh]">
                <button
                  onClick={closeLightbox}
                  className="absolute top-3 right-3 z-10 h-9 w-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
                  aria-label="Закрыть"
                >
                  <X className="h-5 w-5" />
                </button>
                
                <img
                  src={images[0]}
                  alt={caption || 'Скриншот из 1С:Бухгалтерия 8'}
                  className="max-w-full max-h-[88vh] object-contain"
                />
              </div>
            </DialogContent>
          </Dialog>
        )}
      </>
    )
  }

  // Multiple images — галерея с миниатюрами
  return (
    <>
      <div className={`ticket-image-gallery ${className}`}>
        <div className="space-y-2">
          {images.map((img, idx) => (
            <div
              key={idx}
              className="relative group rounded-lg overflow-hidden border border-amber-200/60 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20"
            >
              <button
                type="button"
                onClick={() => setLightboxIndex(idx)}
                className="block w-full cursor-zoom-in"
                aria-label={`Изображение ${idx + 1} из ${images.length}`}
                title="Кликните, чтобы увеличить"
              >
                
                <img
                  src={img}
                  alt={`${caption || 'Скриншот из 1С:Бухгалтерия 8'} — вариант ${idx + 1}`}
                  className="w-full h-auto max-h-[420px] object-contain bg-white dark:bg-slate-900 transition-transform group-hover:scale-[1.01]"
                  loading="lazy"
                />
              </button>
              <div className="absolute top-2 left-2">
                <Badge variant="secondary" className="bg-amber-100/90 text-amber-800 dark:bg-amber-950/80 dark:text-amber-200 backdrop-blur-sm text-[10px]">
                  <ImageIcon className="h-3 w-3 mr-1" />
                  Скриншот {idx + 1}/{images.length}
                </Badge>
              </div>
              <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                <div className="bg-black/60 text-white rounded-md px-2 py-1 text-xs flex items-center gap-1 backdrop-blur-sm">
                  <Maximize2 className="h-3 w-3" />
                  <span>Увеличить</span>
                </div>
              </div>
            </div>
          ))}
        </div>
        {!compact && caption && (
          <p className="mt-1.5 text-xs text-muted-foreground italic">
            {caption}
          </p>
        )}
      </div>

      {/* Lightbox с навигацией */}
      {lightboxIndex !== null && (
        <Dialog open={true} onOpenChange={(o) => !o && closeLightbox()}>
          <DialogContent showCloseButton={false} className="max-w-5xl w-[95vw] p-0 overflow-hidden bg-black/95 border-border">
            <DialogTitle className="sr-only">Просмотр изображения</DialogTitle>
            <DialogDescription className="sr-only">
              Скриншот {lightboxIndex + 1} из {images.length}
            </DialogDescription>
            <div className="relative flex items-center justify-center min-h-[60vh] max-h-[88vh]">
              <button
                onClick={closeLightbox}
                className="absolute top-3 right-3 z-10 h-9 w-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
                aria-label="Закрыть"
              >
                <X className="h-5 w-5" />
              </button>
              <button
                onClick={showPrev}
                className="absolute left-3 z-10 h-12 w-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors disabled:opacity-30"
                aria-label="Предыдущее"
                disabled={images.length <= 1}
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button
                onClick={showNext}
                className="absolute right-3 z-10 h-12 w-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors disabled:opacity-30"
                aria-label="Следующее"
                disabled={images.length <= 1}
              >
                <ChevronRight className="h-6 w-6" />
              </button>
              
              <img
                src={images[lightboxIndex]}
                alt={`${caption || 'Скриншот из 1С:Бухгалтерия 8'} — ${lightboxIndex + 1}`}
                className="max-w-full max-h-[88vh] object-contain"
              />
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-black/60 text-white rounded-full px-3 py-1 text-xs backdrop-blur-sm">
                {lightboxIndex + 1} / {images.length}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
