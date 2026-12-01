import { useEffect, useRef, type ReactNode } from 'react'

/**
 * The open widget sits in the browser's top layer, above anything the site
 * draws.
 *
 * While the panel is open it is a modal `<dialog>`: the page dims and goes
 * inert, so a site's own modal (an open sheet or dialog) can't pull focus
 * back out of the widget, and a click on the dimmed page asks to close.
 *
 * The thank-you note is a popover instead: on top, but the page stays usable.
 */
export function Layer({
  children,
  modal,
  onEscape,
  onOutsideClick,
  onDismissed,
}: {
  children: ReactNode
  modal: boolean
  onEscape?: () => void
  /** A click on the dimmed page, outside the panel. */
  onOutsideClick?: () => void
  /** The browser closed the dialog itself (Escape it wouldn't let us stop). */
  onDismissed?: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  /** The press began on the dimmed page, not in the panel. */
  const pressedOutside = useRef(false)
  const unmounting = useRef(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) {
      dialog.showModal()
      // showModal focuses the first button; the panel names its own start.
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    }
    const popover = popoverRef.current
    try {
      popover?.showPopover()
    } catch {
      // No popover support: it still shows, just under a site's modal.
    }
    unmounting.current = false
    return () => {
      unmounting.current = true
      dialog?.close()
      try {
        popover?.hidePopover()
      } catch {
        // Already gone.
      }
    }
  }, [])

  if (!modal) {
    return (
      <div
        ref={popoverRef}
        popover='manual'
        className='pointer-events-none m-0 size-full max-h-none max-w-none overflow-visible border-0 bg-transparent p-0 text-inherit *:pointer-events-auto'
      >
        {children}
      </div>
    )
  }

  return (
    // oxlint-disable-next-line jsx-a11y-js/no-noninteractive-element-interactions, jsx-a11y-js/click-events-have-key-events -- a click on the dimmed page; Escape and the panel's own buttons do the same
    <dialog
      ref={dialogRef}
      className='animate-in fade-in-0 m-0 size-full max-h-none max-w-none overflow-visible border-0 bg-black/50 p-0 text-inherit duration-200 backdrop:bg-transparent'
      aria-label='Feedback'
      // Escape anywhere in the widget, unless the editor took it first.
      onCancel={event => {
        event.preventDefault()
        onEscape?.()
      }}
      onClose={() => {
        // The close event comes a moment later: ignore it once the dialog
        // is open again (effects re-run) or on its way out with the widget.
        if (!unmounting.current && !dialogRef.current?.open) onDismissed?.()
      }}
      onPointerDown={event => {
        pressedOutside.current = event.target === event.currentTarget
      }}
      onClick={event => {
        // A drag that only ends on the dim (selecting text) doesn't count.
        if (event.target === event.currentTarget && pressedOutside.current) {
          onOutsideClick?.()
        }
        pressedOutside.current = false
      }}
    >
      {children}
    </dialog>
  )
}
