'use client'

import * as React from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type ConfirmOptions = {
  title: string
  description?: string
  confirmText?: string
  cancelText?: string
  variant?: 'default' | 'destructive'
  onConfirm: () => void
}

/**
 * Хук для замены window.confirm() неблокирующим shadcn AlertDialog.
 *
 * Возвращает:
 *  - confirm(options) — функция для показа диалога
 *  - dialogElement — React-элемент, который нужно отрендерить в конце компонента
 *
 * Пример:
 *   const { confirm, dialogElement } = useConfirm()
 *   ...
 *   <Button onClick={() => confirm({ title: 'Точно?', onConfirm: () => doStuff() })}>
 *   ...
 *   {dialogElement}
 */
export function useConfirm() {
  const [state, setState] = React.useState<{
    open: boolean
    options: ConfirmOptions | null
  }>({ open: false, options: null })

  const confirm = React.useCallback((options: ConfirmOptions) => {
    setState({ open: true, options })
  }, [])

  const handleConfirm = React.useCallback(() => {
    state.options?.onConfirm()
    setState({ open: false, options: null })
  }, [state.options])

  const handleCancel = React.useCallback(() => {
    setState({ open: false, options: null })
  }, [])

  const dialogElement = (
    <AlertDialog open={state.open} onOpenChange={(open) => {
      if (!open) handleCancel()
    }}>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{state.options?.title}</AlertDialogTitle>
          {state.options?.description && (
            <AlertDialogDescription>{state.options.description}</AlertDialogDescription>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2 sm:gap-2">
          <AlertDialogCancel asChild>
            <button className={cn(buttonVariants({ variant: 'outline' }))}>
              {state.options?.cancelText || 'Отмена'}
            </button>
          </AlertDialogCancel>
          <AlertDialogAction asChild>
            <button
              className={cn(
                buttonVariants({
                  variant: state.options?.variant === 'destructive' ? 'destructive' : 'default',
                })
              )}
              onClick={handleConfirm}
            >
              {state.options?.confirmText || 'Подтвердить'}
            </button>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )

  return { confirm, dialogElement }
}
