// Хук для состояния сворачиваемых секций с сохранением в localStorage
// По умолчанию все секции СВЕРНУТЫ (closed), но при ручном разворачивании
// состояние запоминается и восстанавливается при перезагрузке.

import { useState, useCallback, useEffect } from 'react'

export type CollapseState = {
  // true = секция открыта, false/undefined = закрыта
  // хранится в localStorage под заданным ключом
  openIds: string[]
}

const STORAGE_PREFIX = '1c-pro-collapse-'

export function useCollapseState(storageKey: string) {
  const fullKey = STORAGE_PREFIX + storageKey
  const [openIds, setOpenIds] = useState<Set<string>>(() => {
    if (typeof window === 'undefined') return new Set()
    try {
      const raw = localStorage.getItem(fullKey)
      if (!raw) return new Set() // по умолчанию пусто = всё закрыто
      const arr = JSON.parse(raw) as string[]
      return new Set(arr)
    } catch {
      return new Set()
    }
  })

  // Сохраняем в localStorage при изменении
  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      localStorage.setItem(fullKey, JSON.stringify(Array.from(openIds)))
    } catch {
      // игнорируем ошибки localStorage (приватный режим и т.п.)
    }
  }, [openIds, fullKey])

  const isOpen = useCallback((id: string) => openIds.has(id), [openIds])

  const toggle = useCallback((id: string) => {
    setOpenIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const open = useCallback((id: string) => {
    setOpenIds(prev => {
      if (prev.has(id)) return prev
      const next = new Set(prev)
      next.add(id)
      return next
    })
  }, [])

  const close = useCallback((id: string) => {
    setOpenIds(prev => {
      if (!prev.has(id)) return prev
      const next = new Set(prev)
      next.delete(id)
      return next
    })
  }, [])

  const openAll = useCallback((ids: string[]) => {
    setOpenIds(new Set(ids))
  }, [])

  const closeAll = useCallback(() => {
    setOpenIds(new Set())
  }, [])

  return { isOpen, toggle, open, close, openAll, closeAll, openCount: openIds.size }
}

