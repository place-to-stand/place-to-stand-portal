import { useEffect, useRef, type ReactNode } from 'react'

/**
 * The open widget sits in a modal `<dialog>`, in the browser's top layer:
 * above anything the site draws, and with the rest of the page inert. That
 * also keeps a site's own modal (an open sheet or dialog) from pulling focus
 * back out of the widget.
 */
export function Layer({
  children,
  onEscape,
}: {
  children: ReactNode
  onEscape: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) {
      dialog.showModal()
      // showModal focuses the first button; the panel names its own start.
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    }
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className='layer'
      aria-label='Feedback'
      // Escape anywhere in the widget, unless the editor took it first.
      onCancel={event => {
        event.preventDefault()
        onEscape()
      }}
    >
      {children}
    </dialog>
  )
}
