import { CheckIcon, CircleAlertIcon, XIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'

export type ToastMessage = {
  id: number
  tone: 'ok' | 'error'
  text: string
}

export function useBottomToast(durationMs = 3600) {
  const [toast, setToast] = useState<ToastMessage | null>(null)

  const showToast = useCallback((tone: 'ok' | 'error', text: string) => {
    setToast({ id: Date.now(), tone, text })
  }, [])

  const dismissToast = useCallback(() => {
    setToast(null)
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current))
    }, durationMs)
    return () => window.clearTimeout(timer)
  }, [durationMs, toast])

  return { toast, showToast, dismissToast }
}

export function BottomCenterToast({
  toast,
  onDismiss,
  withBottomNavOffset = true,
}: {
  toast: ToastMessage | null
  onDismiss: () => void
  withBottomNavOffset?: boolean
}) {
  if (!toast || typeof document === 'undefined') return null

  const isError = toast.tone === 'error'
  const content = (
    <div
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      className={cn(
        'fixed left-1/2 z-50 flex w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 animate-in items-center gap-2.5 rounded-full border px-3.5 py-2 shadow-[0_8px_24px_rgba(14,15,12,0.18)] duration-200 fade-in-0 slide-in-from-bottom-3 motion-reduce:animate-none',
        withBottomNavOffset ? 'bottom-20 md:bottom-6' : 'bottom-6',
        isError
          ? 'border-expense/35 bg-expense-soft text-expense'
          : 'border-[#054d28]/25 bg-income-soft text-[#163300] dark:border-income/40 dark:text-secondary-foreground',
      )}
    >
      <span
        className={cn(
          'flex size-7 shrink-0 items-center justify-center rounded-full',
          isError
            ? 'bg-destructive text-destructive-foreground'
            : 'bg-[#163300] text-[#9fe870] dark:bg-primary dark:text-primary-foreground',
        )}
      >
        {isError ? (
          <CircleAlertIcon className="size-4" aria-hidden="true" />
        ) : (
          <CheckIcon className="size-4" aria-hidden="true" />
        )}
      </span>
      <p className="min-w-0 flex-1 text-sm leading-snug font-semibold">{toast.text}</p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Tutup notifikasi"
        className="touch-target inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full opacity-75 transition-opacity hover:opacity-100 focus-visible:outline-none"
      >
        <XIcon className="size-4" aria-hidden="true" />
      </button>
    </div>
  )

  return createPortal(content, document.body)
}
