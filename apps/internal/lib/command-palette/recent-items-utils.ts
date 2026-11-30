import type { SheetEntityKey } from '@/lib/sheets/entities'

import type { PaletteGroupKey } from './types'

/**
 * Recent items: the records someone opened lately, newest first. Kept in the
 * browser (no table), per signed-in person, so they don't follow you to
 * another device. Only ids are stored: names, links and whether the record
 * is still live come from the server each time (`/api/command-palette/recent`).
 */
export const RECENT_ITEMS_LIMIT = 12

export type RecentRef = { group: PaletteGroupKey; id: string }

/**
 * Which palette group a sheet's records belong to. Feedback reports have no
 * palette group, so they aren't remembered.
 */
export const RECENT_GROUP_BY_SHEET: Partial<
  Record<SheetEntityKey, PaletteGroupKey>
> = {
  company: 'companies',
  contact: 'people',
  lead: 'leads',
  submission: 'submissions',
  project: 'projects',
  task: 'tasks',
  invoice: 'invoices',
  'hour-block': 'hourBlocks',
}

/** The query string the recent-items route reads. */
export const recentRefsParam = (refs: RecentRef[]) =>
  refs.map(ref => `${ref.group}:${ref.id}`).join(',')
