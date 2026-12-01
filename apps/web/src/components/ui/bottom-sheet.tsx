import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { Dialog, type DialogProps } from '@/components/ui/dialog'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'

const emptySubscribe = () => () => {}

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )
}

const DRAG_SLOP_PX = 4
const CLOSE_VELOCITY_PX_MS = 0.11
const MAX_UPWARD_GIVE_PX = 32

function upwardRubberBand(rawDelta: number): number {
  const distance = Math.abs(rawDelta)
  return -(1 - 1 / ((distance * 0.55) / MAX_UPWARD_GIVE_PX + 1)) * MAX_UPWARD_GIVE_PX
}

export type BottomSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children?: ReactNode
  footer?: ReactNode
  className?: string
  initialFocusRef?: RefObject<HTMLElement | null>
  role?: 'dialog' | 'alertdialog'
  dismissible?: boolean
}

/**
 * Draggable mobile bottom sheet following tactile mobile guidelines:
 * 14px top corners, tactile grab handle above the top edge, safe-area inset,
 * upward rubber-band give, and downward pull/flick dismissal.
 */
export function BottomSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
  initialFocusRef,
  role = 'dialog',
  dismissible = true,
}: BottomSheetProps) {
  const titleId = useId()
  const descriptionId = useId()
  const mounted = useIsClient()
  const sheetRef = useRef<HTMLDivElement | null>(null)
  const scrollBodyRef = useRef<HTMLDivElement | null>(null)
  const [dragOffset, setDragOffset] = useState(0)
  const [isDragging, setIsDragging] = useState(false)

  const dragStateRef = useRef<{
    active: boolean
    startedFromHandle: boolean
    pointerId: number
    startY: number
    currentY: number
    samples: Array<{ y: number; t: number }>
    capturing: boolean
  }>({
    active: false,
    startedFromHandle: false,
    pointerId: -1,
    startY: 0,
    currentY: 0,
    samples: [],
    capturing: false,
  })

  const [cachedContent, setCachedContent] = useState<{
    title: string
    description?: string
    children?: ReactNode
    footer?: ReactNode
  } | null>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) {
        setDragOffset(0)
        setIsDragging(false)
        setCachedContent({ title, description, children, footer })
      }
    })
    return () => {
      cancelled = true
    }
  }, [open, title, description, children, footer])

  const canDrag = dismissible && role !== 'alertdialog'

  const resetDragState = () => {
    dragStateRef.current.active = false
    dragStateRef.current.capturing = false
    dragStateRef.current.samples = []
    setIsDragging(false)
    setDragOffset(0)
  }

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!canDrag || event.button > 0) return
    const target = event.target as HTMLElement | null
    const startedFromHandle = Boolean(target?.closest('[data-sheet-handle="true"]'))

    if (!startedFromHandle && scrollBodyRef.current && scrollBodyRef.current.contains(target)) {
      if (scrollBodyRef.current.scrollTop > 0) return
    }

    const now = performance.now()
    dragStateRef.current = {
      active: true,
      startedFromHandle,
      pointerId: event.pointerId,
      startY: event.clientY,
      currentY: event.clientY,
      samples: [{ y: event.clientY, t: now }],
      capturing: false,
    }

    if (startedFromHandle) {
      try {
        event.currentTarget.setPointerCapture(event.pointerId)
        dragStateRef.current.capturing = true
      } catch {
        // Ignore pointer capture errors on synthetic events.
      }
      setIsDragging(true)
    }
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current
    if (!state.active || event.pointerId !== state.pointerId) return

    const deltaY = event.clientY - state.startY
    if (!state.capturing) {
      if (Math.abs(deltaY) <= DRAG_SLOP_PX) return
      if (!state.startedFromHandle && deltaY < 0 && scrollBodyRef.current) {
        state.active = false
        return
      }
      if (
        !state.startedFromHandle &&
        scrollBodyRef.current &&
        scrollBodyRef.current.contains(event.target as Node) &&
        scrollBodyRef.current.scrollTop > 0
      ) {
        state.active = false
        return
      }
      try {
        event.currentTarget.setPointerCapture(event.pointerId)
        state.capturing = true
      } catch {
        // Ignore capture failures.
      }
      setIsDragging(true)
    }

    state.currentY = event.clientY
    const now = performance.now()
    state.samples.push({ y: event.clientY, t: now })
    const cutoff = now - 100
    while (state.samples.length > 2 && state.samples[0] && state.samples[0].t < cutoff) {
      state.samples.shift()
    }

    setDragOffset(deltaY < 0 ? upwardRubberBand(deltaY) : deltaY)
  }

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current
    if (!state.active || event.pointerId !== state.pointerId) return

    const deltaY = state.currentY - state.startY
    const wasHandleTap = state.startedFromHandle && Math.abs(deltaY) <= DRAG_SLOP_PX

    if (state.capturing) {
      try {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId)
        }
      } catch {
        // Ignore release errors.
      }
    }

    const firstSample = state.samples[0]
    const lastSample = state.samples[state.samples.length - 1]
    const dt = firstSample && lastSample ? lastSample.t - firstSample.t : 0
    const velocity = dt > 0 && firstSample && lastSample ? (lastSample.y - firstSample.y) / dt : 0
    const sheetHeight = sheetRef.current?.offsetHeight ?? 400
    const closeDistance = Math.min(64, sheetHeight * 0.15)

    resetDragState()

    if (wasHandleTap || deltaY > closeDistance || velocity > CLOSE_VELOCITY_PX_MS) {
      onOpenChange(false)
    }
  }

  const handleLostPointerCapture = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return
    if (dragStateRef.current.active) {
      resetDragState()
    }
  }

  const displayTitle = open ? title : (cachedContent?.title ?? title)
  const displayDescription = open ? description : (cachedContent?.description ?? description)
  const displayChildren = open ? children : (cachedContent?.children ?? children)
  const displayFooter = open ? footer : (cachedContent?.footer ?? footer)

  const sheetBody = (
    <>
      {canDrag ? (
        <button
          type="button"
          data-sheet-handle="true"
          aria-label="Tutup"
          onClick={() => onOpenChange(false)}
          className="group/handle absolute -top-7 left-1/2 flex h-11 w-22 -translate-x-1/2 cursor-pointer items-center justify-center focus-visible:outline-none"
        >
          <span
            aria-hidden="true"
            className="h-1.25 w-9 rounded-full bg-white shadow-[inset_0_-0.5px_0_rgba(0,0,0,0.08),0_0_0_0.5px_rgba(0,0,0,0.12),0_1px_2px_rgba(0,0,0,0.28)] transition-transform duration-150 ease-out group-focus-visible/handle:ring-2 group-focus-visible/handle:ring-ring group-focus-visible/handle:ring-offset-2 group-active/handle:scale-94"
          />
        </button>
      ) : null}

      <div className="shrink-0 px-5 pt-5 pb-2">
        <h2
          id={titleId}
          className="font-display text-xl leading-7 font-bold tracking-tight text-foreground"
        >
          {displayTitle}
        </h2>
        {displayDescription ? (
          <p id={descriptionId} className="mt-1 text-sm leading-5 text-muted-foreground">
            {displayDescription}
          </p>
        ) : null}
      </div>

      {displayChildren ? (
        <div
          ref={scrollBodyRef}
          data-slot="sheet-body"
          className="min-h-0 flex-1 scrollbar-none overflow-y-auto px-5 py-3 [&::-webkit-scrollbar]:hidden"
        >
          {displayChildren}
        </div>
      ) : null}

      {displayFooter ? (
        <div
          data-slot="sheet-footer"
          className="flex shrink-0 flex-col-reverse gap-2 border-t border-border/60 px-5 pt-3 [&>*]:w-full"
        >
          {displayFooter}
        </div>
      ) : null}
    </>
  )

  const sheetSurfaceClass = cn(
    'relative flex max-h-[calc(100dvh-env(safe-area-inset-top)-24px)] w-full touch-none flex-col rounded-t-[14px] border-t border-border/70 bg-popover pb-[max(24px,calc(12px+env(safe-area-inset-bottom)))] text-popover-foreground shadow-[0_-4px_18px_rgba(14,15,12,0.14)] outline-none select-none after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-50 after:bg-popover',
    className,
  )

  if (!mounted) {
    if (!open) return null
    return (
      <div className="fixed inset-0 z-50 flex items-end justify-center">
        <div className="fixed inset-0 bg-foreground/30 backdrop-blur-[2px] dark:bg-black/85" />
        <div
          role={role}
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={description ? descriptionId : undefined}
          className={sheetSurfaceClass}
        >
          {sheetBody}
        </div>
      </div>
    )
  }

  return (
    <DialogPrimitive.Root
      open={open}
      disablePointerDismissal={!dismissible || role === 'alertdialog'}
      onOpenChange={(nextOpen) => onOpenChange(nextOpen)}
      onOpenChangeComplete={(nextOpen) => {
        if (!nextOpen) {
          setCachedContent(null)
          resetDragState()
        }
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop
          data-slot="sheet-overlay"
          className={cn(
            'fixed inset-0 z-50 bg-foreground/30 backdrop-blur-[2px] transition-opacity duration-200 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0 dark:bg-black/85',
            canDrag && 'cursor-pointer',
          )}
        />
        <DialogPrimitive.Viewport className="fixed inset-0 z-50 flex items-end justify-center">
          <DialogPrimitive.Popup
            ref={sheetRef}
            data-slot="sheet-content"
            role={role}
            aria-labelledby={titleId}
            aria-describedby={description ? descriptionId : undefined}
            initialFocus={initialFocusRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            onLostPointerCapture={handleLostPointerCapture}
            style={{
              translate: dragOffset !== 0 ? `0 ${dragOffset}px` : undefined,
              transition: isDragging
                ? 'none'
                : 'transform 320ms cubic-bezier(0.23, 1, 0.32, 1), translate 320ms cubic-bezier(0.23, 1, 0.32, 1)',
            }}
            className={cn(
              sheetSurfaceClass,
              'data-ending-style:translate-y-[calc(100%+48px)] data-ending-style:duration-200 data-starting-style:translate-y-[calc(100%+48px)] motion-reduce:transition-opacity motion-reduce:data-ending-style:translate-y-0 motion-reduce:data-ending-style:opacity-0 motion-reduce:data-starting-style:translate-y-0 motion-reduce:data-starting-style:opacity-0',
            )}
          >
            {sheetBody}
          </DialogPrimitive.Popup>
        </DialogPrimitive.Viewport>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

export type ResponsiveModalProps = DialogProps & {
  dismissible?: boolean
}

/** Renders a centered Dialog on desktop (>= 768px) and a draggable BottomSheet on phone (< 768px). */
export function ResponsiveModal({ dismissible = true, ...props }: ResponsiveModalProps) {
  const isMobile = useIsMobile()

  if (isMobile) {
    return <BottomSheet {...props} dismissible={dismissible} />
  }

  return <Dialog {...props} />
}

export const ResponsiveDialog = ResponsiveModal
