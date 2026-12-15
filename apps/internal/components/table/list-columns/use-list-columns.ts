'use client'

import {
  clampColumnWidth,
  isDefaultListView,
  listColumnsMinWidth,
  resolveListColumns,
  type ListColumn,
  type ListViewKey,
  type ListViewSettings,
  type ResolvedListColumn,
} from '@/lib/list-columns/columns'

import { useListColumnsContext } from './list-columns-provider'

export type ListColumnsState<Id extends string = string> = {
  view: ListViewKey
  /** Every column the viewer may see, in their order, shown or not. */
  all: ResolvedListColumn<Id>[]
  /** The columns to draw, in order. */
  visible: ResolvedListColumn<Id>[]
  /**
   * Table columns the model draws: the shown ones plus the empty one after
   * them that takes the spare room. Add the table's own (select box,
   * Actions) for a full-width row's `colSpan`.
   */
  span: number
  /** Table floor in px; `extra` covers the select box and Actions columns. */
  minWidth: (extra?: number) => number
  /** Whether anything differs from the page's defaults (Reset shows). */
  customized: boolean
  /**
   * The column that takes the spare room while nothing shown is resized
   * (its `stretch` column, if shown), or null: then every column keeps its
   * width and the spare room sits after the last one.
   */
  stretch: Id | null
  /**
   * New widths by column; null puts a column back to its default. A width
   * equal to the default counts as no change, except for the stretching
   * column, whose any width freezes it.
   */
  setWidths: (widths: Partial<Record<Id, number | null>>) => void
  setVisible: (id: Id, visible: boolean) => void
  /** The non-pinned column ids in their new order. */
  reorder: (ids: Id[]) => void
  reset: () => void
}

/**
 * One list page's columns as this person has them. `columns` is the page's
 * definition already narrowed to what the viewer may see (a billing column
 * for Sales is never passed in), so a saved layout can't show it either.
 * The filter bar's Columns menu and the table call this with the same view
 * and columns, and share the state through `ListColumnsProvider`.
 */
export function useListColumns<Id extends string>(
  view: ListViewKey,
  columns: readonly ListColumn<Id>[]
): ListColumnsState<Id> {
  const { settingsFor, change } = useListColumnsContext()
  const saved = settingsFor(view)
  const all = resolveListColumns(columns, saved)
  const visible = all.filter(column => column.visible)
  const stretch = visible.some(column => column.resized)
    ? null
    : (visible.find(column => column.stretch)?.id ?? null)

  /**
   * Saves only what differs from the page's defaults, so a later change to
   * a default (a column's order, or one hidden at first) still reaches
   * people who changed something else. Ids this page doesn't show (a
   * column only another role sees) keep their saved values.
   */
  const commit = (next: ResolvedListColumn<Id>[]) => {
    const here = new Set<string>(columns.map(column => column.id))
    const keep = <T>(record: Record<string, T> | undefined) =>
      Object.fromEntries(
        Object.entries(record ?? {}).filter(([id]) => !here.has(id))
      ) as Record<string, T>
    const visibility = keep(saved?.visibility)
    const widths = keep(saved?.widths)
    for (const column of next) {
      // A pinned or required column always shows, but its width is the
      // person's.
      if (
        !column.pinned &&
        !column.required &&
        column.visible === Boolean(column.hiddenByDefault)
      ) {
        visibility[column.id] = column.visible
      }
      if (column.resized) {
        widths[column.id] = column.currentWidth
      }
    }
    const order = next.filter(column => !column.pinned).map(column => column.id)
    const defaultOrder = columns
      .filter(column => !column.pinned)
      .map(column => column.id)
    const settings: ListViewSettings = {
      ...(order.join() !== defaultOrder.join() && { order }),
      ...(Object.keys(visibility).length > 0 && { visibility }),
      ...(Object.keys(widths).length > 0 && { widths }),
    }
    change(view, Object.keys(settings).length === 0 ? null : settings)
  }

  return {
    view,
    all,
    visible,
    span: visible.length + 1,
    minWidth: extra => listColumnsMinWidth(all, extra),
    customized: saved !== undefined && !isDefaultListView(columns, saved),
    stretch,
    setWidths: widths =>
      commit(
        all.map(column => {
          const width = widths[column.id]
          return width === undefined
            ? column
            : width === null
              ? {
                  ...column,
                  currentWidth: clampColumnWidth(column, column.width),
                  resized: false,
                }
              : {
                  ...column,
                  currentWidth: clampColumnWidth(column, width),
                  // Dragged back to the default width is no change at all,
                  // unless the column was stretching: then it is frozen.
                  resized:
                    column.id === stretch ||
                    clampColumnWidth(column, width) !==
                      clampColumnWidth(column, column.width),
                }
        })
      ),
    setVisible: (id, visible) =>
      commit(
        all.map(column =>
          column.id === id && !column.pinned && !column.required
            ? { ...column, visible }
            : column
        )
      ),
    reorder: ids => {
      const byId = new Map(all.map(column => [column.id, column]))
      const moved = ids
        .map(id => byId.get(id))
        .filter(
          (column): column is ResolvedListColumn<Id> =>
            column !== undefined && !column.pinned
        )
      const rest = all.filter(
        column => !column.pinned && !ids.includes(column.id)
      )
      commit([...all.filter(column => column.pinned), ...moved, ...rest])
    },
    reset: () => change(view, null),
  }
}
