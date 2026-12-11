'use client'

import type { ComponentProps, MouseEvent } from 'react'

import { useSheetLink, type SheetTarget } from '@/lib/sheets/use-sheet-link'

/**
 * The look of a linked record's name in a list cell (the Client on an hour
 * block, the Company on a person): the cell's text, underlined on hover. The
 * label truncates without clipping the underline.
 */
export const cellLinkClass =
  'hover:text-foreground truncate-link transition hover:underline'

/**
 * A link to a record that opens its sheet over the page you're on, stacked
 * like any sheet, instead of going to the record's list. Every link to a
 * record with a sheet is one of these (list cells, hover-card rows, card and
 * widget meta lines, toasts). A new-tab click opens the same view in a tab.
 * Rows ignore clicks on anchors, so it never also opens the row's sheet.
 * Resting the pointer on it loads the sheet's data, so the click opens it
 * at once.
 */
export function SheetLink({
  sheet,
  className = cellLinkClass,
  onClick,
  onOpen,
  onPointerMove,
  onPointerLeave,
  onPointerDown,
  onFocus,
  onBlur,
  children,
  ...props
}: Omit<ComponentProps<'a'>, 'href'> & {
  sheet: SheetTarget
  /** Runs first on every click (e.g. to keep a drag card from seeing it). */
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void
  /** Runs after a plain click opened the sheet (e.g. to close a toast). */
  onOpen?: () => void
}) {
  const link = useSheetLink(sheet, onOpen)
  return (
    // Other props pass through, so an `asChild` trigger (a tooltip)
    // can wrap it.
    <a
      {...props}
      href={link.href}
      onClick={event => {
        onClick?.(event)
        link.onClick(event)
      }}
      // A tooltip trigger hands its own handlers in: keep both.
      onPointerMove={event => {
        onPointerMove?.(event)
        link.onPointerMove(event)
      }}
      onPointerLeave={event => {
        onPointerLeave?.(event)
        link.onPointerLeave()
      }}
      onPointerDown={event => {
        onPointerDown?.(event)
        link.onPointerDown(event)
      }}
      onFocus={event => {
        onFocus?.(event)
        link.onFocus(event)
      }}
      onBlur={event => {
        onBlur?.(event)
        link.onBlur()
      }}
      className={className}
    >
      {children}
    </a>
  )
}
