import { z } from 'zod'

/**
 * Per-person list columns: each list page names its columns once
 * (`ListColumn[]`), and each person picks which show, in what order and how
 * wide. Their choice is a `ListViewSettings`, saved per list page in
 * `user_view_preferences` and read back through `resolveListColumns`, which
 * drops ids the page no longer has and places columns added since at their
 * default spot, so a stale saved layout never breaks a page.
 *
 * Adding a list page: add its key to `LIST_VIEWS`, define its columns, and
 * render them with `useListColumns` + `ListColumnHeads` + `ListColumnCells`
 * (`components/table/list-columns/`), with `ListColumnsMenu` in its filter bar.
 */
export const LIST_VIEWS = [
  'companies',
  'people',
  'projects',
  'projects-archive',
  'project-archived-tasks',
  'invoices',
  'time-logs',
  'hour-blocks',
  'submissions',
  'submissions-archive',
  'feedback',
  'feedback-archive',
  'project-feedback',
  'project-feedback-archive',
  'leads-archive',
  'managed-findings',
  'managed-reports',
  'managed-runs',
  'managed-memories',
  // Reference → Design system's sample list.
  'design-system',
] as const

export type ListViewKey = (typeof LIST_VIEWS)[number]

export type ListColumnAlign = 'left' | 'center' | 'right'

export type ListColumn<Id extends string = string> = {
  id: Id
  /** The header, and the name in the Columns menu. */
  label: string
  /**
   * Default width in px. Leave it out on the one column that takes the
   * room left over (usually the name); that column can't be resized.
   */
  width?: number
  /**
   * Narrowest a drag can make it (default `MIN_COLUMN_WIDTH`). On the flex
   * column: the room it keeps before the table scrolls sideways (default
   * `FLEX_COLUMN_MIN_WIDTH`).
   */
  minWidth?: number
  align?: ListColumnAlign
  /** The `?sort=` field its header sorts by. No field: the header doesn't sort. */
  sort?: string
  /** Always shown, always first: the column a phone row uses as its title. */
  pinned?: boolean
  /** Hidden until the person turns it on. */
  hiddenByDefault?: boolean
  /** Extra classes on the header cell (padding that matches the cells). */
  headClassName?: string
}

export type ListViewSettings = {
  /** Column ids, in the order the person put them. */
  order?: string[]
  /** Columns shown or hidden on purpose; others follow their default. */
  visibility?: Record<string, boolean>
  /** Widths the person dragged, in px. */
  widths?: Record<string, number>
}

export type ResolvedListColumn<Id extends string = string> = ListColumn<Id> & {
  visible: boolean
  /** Width to draw at: saved, else default. Undefined for the flex column. */
  currentWidth?: number
  /** True when the person has dragged this column's width. */
  resized: boolean
}

export const MIN_COLUMN_WIDTH = 56
export const MAX_COLUMN_WIDTH = 960
/** Room the flex column keeps before the table scrolls sideways. */
export const FLEX_COLUMN_MIN_WIDTH = 200

const MAX_IDS = 60
const columnIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z][a-zA-Z0-9_-]*$/)

const settingsShape = z.object({
  order: z.array(columnIdSchema).max(MAX_IDS).optional(),
  visibility: z
    .record(columnIdSchema, z.boolean())
    .refine(value => Object.keys(value).length <= MAX_IDS)
    .optional(),
  widths: z
    .record(
      columnIdSchema,
      z.number().int().min(MIN_COLUMN_WIDTH).max(MAX_COLUMN_WIDTH)
    )
    .refine(value => Object.keys(value).length <= MAX_IDS)
    .optional(),
})

/** What a save may write: nothing beyond the known fields. */
export const listViewSettingsSchema = settingsShape.strict()

export const listViewKeySchema = z.enum(LIST_VIEWS)

export function clampColumnWidth(column: ListColumn, width: number) {
  const min = Math.max(column.minWidth ?? MIN_COLUMN_WIDTH, MIN_COLUMN_WIDTH)
  return Math.round(Math.min(MAX_COLUMN_WIDTH, Math.max(min, width)))
}

/** Reads a saved value defensively: anything malformed counts as no choice. */
export function parseListViewSettings(value: unknown): ListViewSettings {
  // Not strict: a field a newer version added (during a deploy, or after a
  // rollback) is dropped rather than throwing the whole layout away.
  const parsed = settingsShape.safeParse(value)
  return parsed.success ? parsed.data : {}
}

/**
 * The page's columns in the person's order, each with whether it shows and
 * its width. Pinned columns lead and always show. A column the saved order
 * doesn't name (added since) goes right after the column it follows by
 * default, so new columns land where the page put them.
 */
export function resolveListColumns<Id extends string>(
  columns: readonly ListColumn<Id>[],
  settings: ListViewSettings | undefined
): ResolvedListColumn<Id>[] {
  const byId = new Map(columns.map(column => [column.id as string, column]))
  const pinned = columns.filter(column => column.pinned)
  const movable = columns.filter(column => !column.pinned)

  const ordered: ListColumn<Id>[] = []
  const seen = new Set<string>()
  for (const id of settings?.order ?? []) {
    const column = byId.get(id)
    if (!column || column.pinned || seen.has(id)) continue
    ordered.push(column)
    seen.add(id)
  }
  movable.forEach((column, index) => {
    if (seen.has(column.id)) return
    // After the nearest earlier default neighbour already placed.
    let at = 0
    for (let back = index - 1; back >= 0; back--) {
      const placed = ordered.findIndex(c => c.id === movable[back]?.id)
      if (placed !== -1) {
        at = placed + 1
        break
      }
    }
    ordered.splice(at, 0, column)
    seen.add(column.id)
  })

  return [...pinned, ...ordered].map(column => {
    const saved = settings?.widths?.[column.id]
    const flex = column.width === undefined
    const resized = !flex && saved !== undefined
    return {
      ...column,
      // The pinned column and the one that takes the room left over always
      // show: without the latter, a fixed table spreads the slack over the
      // select box and Actions.
      visible:
        column.pinned || flex
          ? true
          : (settings?.visibility?.[column.id] ?? !column.hiddenByDefault),
      currentWidth: flex
        ? undefined
        : clampColumnWidth(column, resized ? saved : (column.width ?? 0)),
      resized,
    }
  })
}

/**
 * Table floor in px from `md` up: every shown column at its width, the flex
 * column at its minimum, plus `extra` for columns outside the model
 * (select box, Actions). Below it the table scrolls sideways.
 */
export function listColumnsMinWidth(
  columns: readonly ResolvedListColumn[],
  extra = 0
) {
  return columns.reduce(
    (sum, column) =>
      column.visible
        ? sum +
          (column.currentWidth ?? column.minWidth ?? FLEX_COLUMN_MIN_WIDTH)
        : sum,
    extra
  )
}

/** Whether the settings say nothing the defaults don't. */
export function isDefaultListView(
  columns: readonly ListColumn[],
  settings: ListViewSettings
) {
  const resolved = resolveListColumns(columns, settings)
  const defaults = resolveListColumns(columns, undefined)
  return resolved.every((column, index) => {
    const base = defaults[index]
    return (
      base !== undefined &&
      base.id === column.id &&
      base.visible === column.visible &&
      base.currentWidth === column.currentWidth
    )
  })
}

/**
 * A list's column definition with `show: false` on the columns this viewer
 * may not see (a billing column for Sales): those are dropped here, so no
 * saved layout or Columns menu can bring them back.
 */
export function listColumnsFor<Id extends string>(
  columns: readonly (ListColumn<Id> & { show?: boolean })[]
): ListColumn<Id>[] {
  const shown = columns.filter(column => column.show !== false)
  const flex = shown.filter(column => column.width === undefined)
  if (flex.length !== 1) {
    // One column takes the room left over (table.md); a list without one
    // spreads the slack over the select box and Actions.
    throw new Error(
      `A list needs exactly one column without a width, got ${flex.length}: ${shown.map(column => column.id).join(', ')}`
    )
  }
  return shown
}
