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
  /** Table floor in px; `extra` covers the select box and Actions columns. */
  minWidth: (extra?: number) => number
  /** Whether anything differs from the page's defaults (Reset shows). */
  customized: boolean
  setWidth: (id: Id, width: number | null) => void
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

  const commit = (next: ResolvedListColumn<Id>[]) => {
    const settings: ListViewSettings = {
      order: next.filter(column => !column.pinned).map(column => column.id),
      visibility: {},
      widths: {},
    }
    for (const column of next) {
      if (column.pinned) continue
      settings.visibility![column.id] = column.visible
      if (column.resized && column.currentWidth !== undefined) {
        settings.widths![column.id] = column.currentWidth
      }
    }
    change(view, isDefaultListView(columns, settings) ? null : settings)
  }

  return {
    view,
    all,
    visible: all.filter(column => column.visible),
    minWidth: extra => listColumnsMinWidth(all, extra),
    customized: saved !== undefined && !isDefaultListView(columns, saved),
    setWidth: (id, width) =>
      commit(
        all.map(column =>
          column.id !== id || column.width === undefined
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
                  resized: true,
                }
        )
      ),
    setVisible: (id, visible) =>
      commit(
        all.map(column =>
          column.id === id && !column.pinned ? { ...column, visible } : column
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
