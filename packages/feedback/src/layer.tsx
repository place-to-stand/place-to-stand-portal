import { useEffect, useRef, type ReactNode } from 'react'

/**
 * The open widget sits in the browser's top layer, above anything the site
 * draws, including sheets and dialogs it opens later.
 *
 * The panel floats (`modal={false}`): the page stays usable around and under
 * it, so the visitor can open the screens that tell the story. Clicking the
 * page doesn't close it; Close, Cancel and Escape do.
 *
 * The markup editor is modal: a `<dialog>` that dims the page and keeps
 * focus, because it covers the screen.
 */
export function Layer({
  children,
  modal = true,
  onEscape,
  onDismissed,
}: {
  children: ReactNode
  modal?: boolean
  onEscape?: () => void
  /** The browser closed the dialog itself (Escape it wouldn't let us stop). */
  onDismissed?: () => void
}) {
  return modal ? (
    <ModalLayer onEscape={onEscape} onDismissed={onDismissed}>
      {children}
    </ModalLayer>
  ) : (
    <FloatingLayer onEscape={onEscape}>{children}</FloatingLayer>
  )
}

function FloatingLayer({
  children,
  onEscape,
}: {
  children: ReactNode
  onEscape?: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const layer = ref.current
    try {
      layer?.showPopover()
    } catch {
      // No popover support: the panel is still fixed above most of the page.
    }
    layer?.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => {
      try {
        layer?.hidePopover()
      } catch {
        // Already gone.
      }
    }
  }, [])

  return (
    // oxlint-disable-next-line jsx-a11y-js/no-static-element-interactions -- Escape from anywhere inside the panel
    <div
      ref={ref}
      popover='manual'
      className='m-0 size-0 overflow-visible border-0 bg-transparent p-0 text-inherit'
      onKeyDown={event => {
        if (event.key === 'Escape' && !event.defaultPrevented) {
          event.preventDefault()
          onEscape?.()
        }
      }}
    >
      {children}
    </div>
  )
}

function ModalLayer({
  children,
  onEscape,
  onDismissed,
}: {
  children: ReactNode
  onEscape?: () => void
  onDismissed?: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const unmounting = useRef(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) {
      dialog.showModal()
      // showModal focuses the first button; the content names its own start.
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    }
    unmounting.current = false
    return () => {
      unmounting.current = true
      dialog?.close()
    }
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className='animate-in fade-in-0 m-0 size-full max-h-none max-w-none overflow-visible border-0 bg-transparent p-0 text-inherit duration-200 backdrop:bg-transparent'
      aria-label='Feedback'
      onCancel={event => {
        event.preventDefault()
        onEscape?.()
      }}
      onClose={() => {
        // The close event comes a moment later: ignore it once the dialog
        // is open again (effects re-run) or on its way out with the widget.
        if (!unmounting.current && !dialogRef.current?.open) onDismissed?.()
      }}
    >
      {children}
    </dialog>
  )
}
