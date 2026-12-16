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
   * Default width in px. Every column has one and every column resizes; the
   * room left over goes to an empty column after the last one, so dragging
   * an edge moves that edge and nothing to its left.
   */
  width: number
  /** Narrowest a drag can make it (default `MIN_COLUMN_WIDTH`). */
  minWidth?: number
  align?: ListColumnAlign
  /** The `?sort=` field its header sorts by. No field: the header doesn't sort. */
  sort?: string
  /**
   * Takes the row's spare room until the person resizes a column (one per
   * list: its name, or what it reads most). The first drag freezes it at
   * the width it shows, so only the dragged edge moves.
   */
  stretch?: boolean
  /**
   * Always shown (still movable): a column a phone card leads with, so
   * hiding it on a wide screen would empty the phone card's top.
   */
  required?: boolean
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
  /** Width to draw at: saved, else default. */
  currentWidth: number
  /** True when the person has dragged this column's width. */
  resized: boolean
}

export const MIN_COLUMN_WIDTH = 56
export const MAX_COLUMN_WIDTH = 960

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
  // Each field stands alone, so one bad entry (a width outside today's
  // range, say) costs only that field, and widths are clamped, not dropped.
  if (typeof value !== 'object' || value === null) return {}
  const raw = value as Record<string, unknown>
  const order = settingsShape.shape.order.safeParse(raw.order).data
  const visibility = settingsShape.shape.visibility.safeParse(
    raw.visibility
  ).data
  const widths = readWidths(raw.widths)
  return {
    ...(order && { order }),
    ...(visibility && { visibility }),
    ...(widths && { widths }),
  }
}

function readWidths(value: unknown): Record<string, number> | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const widths: Record<string, number> = {}
  for (const [id, width] of Object.entries(value).slice(0, MAX_IDS)) {
    if (!columnIdSchema.safeParse(id).success) continue
    if (typeof width !== 'number' || !Number.isFinite(width)) continue
    widths[id] = Math.round(
      Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, width))
    )
  }
  return Object.keys(widths).length > 0 ? widths : undefined
}

/**
 * The page's columns in the person's order, each with whether it shows and
 * its width. Every column moves; the first shown one is frozen when the
 * list scrolls sideways and titles a phone card. A column the saved order
 * doesn't name (added since) goes right after the column it follows by
 * default, so new columns land where the page put them.
 */
export function resolveListColumns<Id extends string>(
  columns: readonly ListColumn<Id>[],
  settings: ListViewSettings | undefined
): ResolvedListColumn<Id>[] {
  const byId = new Map(columns.map(column => [column.id as string, column]))
  const movable = columns

  const ordered: ListColumn<Id>[] = []
  const seen = new Set<string>()
  for (const id of settings?.order ?? []) {
    const column = byId.get(id)
    if (!column || seen.has(id)) continue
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

  const resolved = ordered.map(column => {
    const saved = settings?.widths?.[column.id]
    const resized = saved !== undefined
    return {
      ...column,
      visible: column.required
        ? true
        : (settings?.visibility?.[column.id] ?? !column.hiddenByDefault),
      currentWidth: clampColumnWidth(column, resized ? saved : column.width),
      resized,
    }
  })
  // A list always shows at least one column (a saved layout that hid them
  // all, or a list whose shown ones another role can't see).
  const first = resolved[0]
  if (first && !resolved.some(column => column.visible)) first.visible = true
  return resolved
}

/**
 * Table floor in px from `md` up: every shown column at its width, plus
 * `extra` for columns outside the model (select box, Actions). Below it the
 * table scrolls sideways; above it the spare room goes to the empty column
 * after the last one.
 */
export function listColumnsMinWidth(
  columns: readonly ResolvedListColumn[],
  extra = 0
) {
  return columns.reduce(
    (sum, column) => (column.visible ? sum + column.currentWidth : sum),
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
  return columns.filter(column => column.show !== false)
}
