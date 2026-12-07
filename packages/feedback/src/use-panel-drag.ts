import {
  useCallback,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'

/** Gap kept between the panel and the edge of the window. */
const EDGE = 8
/** Presses on these do their own thing, not a drag. */
const CONTROLS =
  'button, a, input, textarea, select, label, [role="radio"], [role="tab"], [contenteditable]'

export type PanelDrag = {
  /** Where the panel has been moved to, from its corner. */
  style: CSSProperties
  /** On the panel's header: pressing there and moving drags the panel. */
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void
}

/**
 * Lets the visitor move the panel out of the way by its header, to reach
 * what's under it. It stays on screen, and where it was put holds until the
 * page reloads. Phones keep it docked at the bottom.
 */
export function usePanelDrag(): PanelDrag {
  const [offset, setOffset] = useState({ x: 0, y: 0 })

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (event.button !== 0) return
      if ((event.target as Element).closest(CONTROLS)) return
      if (window.matchMedia('(max-width: 639px)').matches) return
      const panel = event.currentTarget.closest<HTMLElement>('[data-panel]')
      if (!panel) return
      event.preventDefault()
      const handle = event.currentTarget
      const start = { x: event.clientX, y: event.clientY }
      const rect = panel.getBoundingClientRect()
      const from = offset
      const clamp = (value: number, min: number, max: number) =>
        Math.min(Math.max(value, min), Math.max(min, max))
      const move = (next: PointerEvent) => {
        setOffset({
          x:
            from.x +
            clamp(
              next.clientX - start.x,
              EDGE - rect.left,
              window.innerWidth - EDGE - rect.right
            ),
          y:
            from.y +
            clamp(
              next.clientY - start.y,
              EDGE - rect.top,
              window.innerHeight - EDGE - rect.bottom
            ),
        })
      }
      const end = () => {
        handle.removeEventListener('pointermove', move)
        handle.removeEventListener('pointerup', end)
        handle.removeEventListener('pointercancel', end)
      }
      handle.setPointerCapture(event.pointerId)
      handle.addEventListener('pointermove', move)
      handle.addEventListener('pointerup', end)
      handle.addEventListener('pointercancel', end)
    },
    [offset]
  )

  return {
    style:
      offset.x || offset.y ? { translate: `${offset.x}px ${offset.y}px` } : {},
    onPointerDown,
  }
}
