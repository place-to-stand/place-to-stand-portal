'use client'

import type { MouseEvent } from 'react'

import { Checkbox } from '@placetostand/ui/checkbox'

import { useBoardSelectionContext } from '@/components/board/board-selection'
import { cn } from '@/lib/utils'

/**
 * Hidden until the card is hovered or the box focused (always on touch
 * screens), like a list's tick column; once any card is picked every box
 * shows.
 */
const HIDDEN_BOX =
  'opacity-0 transition-opacity group-hover/record:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100'

/**
 * A record row's tick box (`SheetRecordRow select`) for a list that selects
 * like a board (a run report's open findings): a click ticks or unticks
 * the row, shift-click a range, as on a list. Null outside a selection.
 */
export function SelectRecordBox({ id, label }: { id: string; label: string }) {
  const selection = useBoardSelectionContext()
  if (!selection?.enabled) return null
  const checked = selection.isSelected(id)
  return (
    <Checkbox
      aria-label={`Select ${label}`}
      checked={checked}
      onCheckedChange={(_, details) => {
        const event = details.event as unknown as MouseEvent
        // Shift: the board's range, down this list.
        if (event?.shiftKey) selection.click(id, event)
        else selection.toggle(id)
      }}
      className={cn(
        'cursor-pointer',
        !(selection.active || checked) && HIDDEN_BOX
      )}
    />
  )
}
