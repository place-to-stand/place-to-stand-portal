import {
  useCallback,
  useEffect,
  useRef,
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
  /** On the panel itself, to keep it on screen as it or the window changes. */
  attach: (panel: HTMLElement | null) => void
  /** The panel on screen now (the form, or the thank-you). */
  element: HTMLElement | null
}

const isPhone = () => window.matchMedia('(max-width: 639px)').matches
const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), Math.max(min, max))

/**
 * Lets the visitor move the panel out of the way by its header, to reach
 * what's under it. It stays on screen, and where it was put holds until the
 * page reloads. Phones keep it docked at the bottom.
 */
export function usePanelDrag(): PanelDrag {
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [phone, setPhone] = useState(false)
  const [panel, setPanel] = useState<HTMLElement | null>(null)
  const offsetRef = useRef(offset)
  useEffect(() => {
    offsetRef.current = offset
  })

  // A moved panel that grows, or a window that shrinks, would push the
  // header (and Close) off screen: nudge it back in.
  useEffect(() => {
    if (!panel) return
    const keepOnScreen = () => {
      setPhone(isPhone())
      const { x, y } = offsetRef.current
      if (!x && !y) return
      const rect = panel.getBoundingClientRect()
      const dx = clamp(
        0,
        EDGE - rect.left,
        window.innerWidth - EDGE - rect.right
      )
      const dy = clamp(
        0,
        EDGE - rect.top,
        window.innerHeight - EDGE - rect.bottom
      )
      if (dx || dy) setOffset({ x: x + dx, y: y + dy })
    }
    keepOnScreen()
    const observer = new ResizeObserver(keepOnScreen)
    observer.observe(panel)
    window.addEventListener('resize', keepOnScreen)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', keepOnScreen)
    }
  }, [panel])

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (event.button !== 0) return
      if ((event.target as Element).closest(CONTROLS)) return
      if (isPhone()) return
      const panel = event.currentTarget.closest<HTMLElement>('[data-panel]')
      if (!panel) return
      event.preventDefault()
      const handle = event.currentTarget
      const start = { x: event.clientX, y: event.clientY }
      const rect = panel.getBoundingClientRect()
      const from = offset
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
        handle.removeEventListener('lostpointercapture', end)
      }
      handle.setPointerCapture(event.pointerId)
      handle.addEventListener('pointermove', move)
      handle.addEventListener('pointerup', end)
      handle.addEventListener('pointercancel', end)
      handle.addEventListener('lostpointercapture', end)
    },
    [offset]
  )

  return {
    // Phones keep the panel docked at the bottom, wherever it was moved.
    style:
      !phone && (offset.x || offset.y)
        ? { translate: `${offset.x}px ${offset.y}px` }
        : {},
    onPointerDown,
    attach: setPanel,
    element: panel,
  }
}
