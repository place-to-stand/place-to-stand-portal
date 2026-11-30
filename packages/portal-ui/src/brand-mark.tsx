'use client'

import { useEffect, useRef } from 'react'

import { cn } from '@placetostand/ui/cn'

/**
 * The blueprint mark itself: a solid square frame holding a dot a third its
 * size, as on the marketing site. When the pointer enters the logo (the
 * link or button around the mark, else the `.logo-link` lockup) or it gets keyboard
 * focus, the dot spins a half turn clockwise and the frame a half turn
 * anticlockwise, each overshooting a little before it settles. A square
 * looks the same after a half turn, so the spin always plays to the end:
 * leaving early doesn't snap it back, and hovering again mid-spin doesn't
 * restart it. Keyframes live in portal.css (`.logo-mark.is-spinning`).
 */
export function BlueprintMark({
  size,
  frameClassName,
  dotClassName,
  className,
}: {
  size: number
  frameClassName: string
  dotClassName: string
  className?: string
}) {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const mark = ref.current
    if (!mark) return
    // The link or button around the logo, else the lockup, else the mark.
    const focus = mark.closest<HTMLElement>('a, button')
    const hover = focus ?? mark.closest<HTMLElement>('.logo-link') ?? mark
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

    const spin = (event: Event) => {
      if (reduced.matches || mark.classList.contains('is-spinning')) return
      // A hidden mark (the sidebar holds one per width) never finishes its
      // animation, so it would keep the class and spin once it shows.
      if (mark.getClientRects().length === 0) return
      if (event.type === 'focus' && !focus?.matches(':focus-visible')) return
      mark.classList.add('is-spinning')
    }
    // Both end together; the frame's end (or a cancel, when the mark is
    // hidden mid-spin) clears the spin.
    const done = (event: AnimationEvent) => {
      if (event.target === mark) mark.classList.remove('is-spinning')
    }

    hover.addEventListener('pointerenter', spin)
    focus?.addEventListener('focus', spin)
    mark.addEventListener('animationend', done)
    mark.addEventListener('animationcancel', done)
    return () => {
      hover.removeEventListener('pointerenter', spin)
      focus?.removeEventListener('focus', spin)
      mark.removeEventListener('animationend', done)
      mark.removeEventListener('animationcancel', done)
    }
  }, [])

  const dot = Math.round(size / 3)

  return (
    <span
      ref={ref}
      aria-hidden
      className={cn(
        'logo-mark inline-flex shrink-0 items-center justify-center border-2',
        frameClassName,
        className
      )}
      style={{ width: size, height: size }}
    >
      <span
        className={cn('logo-mark-inner', dotClassName)}
        style={{ width: dot, height: dot }}
      />
    </span>
  )
}
