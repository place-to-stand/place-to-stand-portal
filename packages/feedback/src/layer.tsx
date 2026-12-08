import { useEffect, useRef, type ReactNode } from 'react'

/**
 * The open widget sits in the browser's top layer, above anything the site
 * draws, including sheets it opens later (but not a native modal `<dialog>`
 * or popover the site opens after it, which the browser puts on top).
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
  onFocusStolen,
}: {
  children: ReactNode
  modal?: boolean
  onEscape?: () => void
  /** The browser closed the dialog itself (Escape it wouldn't let us stop). */
  onDismissed?: () => void
  /**
   * Floating only: the site's own modal (a Radix or similar focus trap)
   * pulled focus straight back out of the panel, so nobody could type in
   * it. The widget then opens modally instead, which such traps can't reach.
   */
  onFocusStolen?: () => void
}) {
  return modal ? (
    <ModalLayer onEscape={onEscape} onDismissed={onDismissed}>
      {children}
    </ModalLayer>
  ) : (
    <FloatingLayer onEscape={onEscape} onFocusStolen={onFocusStolen}>
      {children}
    </FloatingLayer>
  )
}

function FloatingLayer({
  children,
  onEscape,
  onFocusStolen,
}: {
  children: ReactNode
  onEscape?: () => void
  onFocusStolen?: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const onFocusStolenRef = useRef(onFocusStolen)

  useEffect(() => {
    const layer = ref.current
    try {
      layer?.showPopover()
    } catch {
      // No popover support: the panel is still fixed above most of the page.
    }
    const start = layer?.querySelector<HTMLElement>('[data-autofocus]')
    if (layer && start) {
      start.focus()
      watchFocus(layer, onFocusStolenRef.current)
    }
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
      onFocus={event => watchFocus(event.currentTarget, onFocusStolen)}
      onPointerDown={event => {
        if ((event.target as Element).closest(FOCUSABLE)) {
          watchFocus(event.currentTarget, onFocusStolen)
        }
      }}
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

const SITE_DIALOG =
  '[aria-modal="true"], dialog[open], [role="dialog"], [role="alertdialog"]'

const FOCUSABLE =
  'input, textarea, select, button, [contenteditable], [tabindex]'

/**
 * A trap pulls focus back to its own element within a moment, often before
 * the panel ever sees it arrive; a person can't. (A button that went away
 * leaves focus on <body>, which isn't a trap.)
 */
function watchFocus(layer: HTMLElement, onFocusStolen?: () => void) {
  const root = layer.getRootNode()
  setTimeout(() => {
    const now = document.activeElement
    if (
      layer.isConnected &&
      root instanceof ShadowRoot &&
      root.activeElement === null &&
      now !== null &&
      now !== document.body &&
      now !== root.host &&
      // Only a dialog of the site's own takes focus back like that; a page
      // field or menu trigger getting focus is the visitor moving on.
      now.closest(SITE_DIALOG) !== null
    ) {
      onFocusStolen?.()
    }
  }, 50)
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
