import type { ReactNode } from 'react'

import type {
  BulkActionResult,
  BulkSelectionInput,
} from '@/lib/bulk/archive-entities'

import type { BulkVerb } from './bulk-result-toast'
import type { RowSelection } from './use-row-selection'

/**
 * A list's own bulk action beside Archive (Submissions: Mark acknowledged).
 * It runs over the same selection and reports through the same toasts.
 */
export type BulkBarAction = BulkVerb & {
  label: string
  pendingLabel: string
  icon: ReactNode
  run: (selection: BulkSelectionInput) => Promise<BulkActionResult>
}

/**
 * Shows a change before the save lands (a board: archived cards leave, due
 * dates change). Gets the ids about to change and returns what to do once
 * the result is in, so refused ids can be put back.
 */
export type BulkOptimistic = (
  ids: readonly string[]
) => (result: BulkActionResult) => void

/**
 * Runs one bulk action from the bar, for controls a list adds itself (a
 * board's Set assignee and Set due date menus): same chunks, toasts and
 * refresh as the bar's own buttons.
 */
export type RunBulkAction = (
  verb: BulkVerb,
  label: string,
  action: (input: BulkSelectionInput) => Promise<BulkActionResult>,
  optimistic?: BulkOptimistic,
  /**
   * Keeps the rows ticked after the change lands, for an edit that leaves
   * them on screen (a board's Set assignee and Set due date).
   */
  options?: {
    keepSelection?: boolean
    /** An archive: its result toast offers Undo for the rows it changed. */
    undoable?: boolean
  }
) => void

/** What the bar reads of a selection: a list's ticks or a board's cards. */
export type BulkBarSelection = Pick<
  RowSelection,
  | 'ids'
  | 'allMatching'
  | 'count'
  | 'matchingCount'
  | 'active'
  | 'canSelectAllMatching'
  | 'selectAllMatching'
  | 'clear'
>
