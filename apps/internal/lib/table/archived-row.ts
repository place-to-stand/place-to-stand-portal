/**
 * Dimming for archived table rows. The fade is applied per-cell rather than
 * to the row so the trailing Actions cell can opt back out: restore
 * controls are the whole point of an archive view and must stay legible.
 *
 * The leading select box stays sharp too, for bulk restore.
 *
 * Every archive table renders Actions as its last column; the empty-state
 * row never carries this class, so `td:last-child` is unambiguous.
 */
export const ARCHIVED_ROW_CLASS =
  // `archived-row` lets a frozen first cell (styles/list-table.css) dim its
  // content instead of going see-through.
  'archived-row [&>td]:opacity-60 [&>td:last-child]:opacity-100 [&>td[data-slot=table-select-cell]]:opacity-100'

/**
 * Dimming for an archived record's card in a sheet list (`SheetRecordRow`'s
 * `archived`): the same strength as `ARCHIVED_ROW_CLASS`, on the whole card,
 * since a card's only actions open it.
 */
export const ARCHIVED_RECORD_CLASS = 'opacity-60'
