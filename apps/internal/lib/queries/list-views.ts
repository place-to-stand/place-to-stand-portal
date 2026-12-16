import 'server-only'

import { and, eq } from 'drizzle-orm'

import { db } from '@/lib/db'
import { userViewPreferences } from '@/lib/db/schema'
import {
  parseListViewSettings,
  type ListViewKey,
  type ListViewSettings,
} from '@/lib/list-columns/columns'

/** Every list layout this person has saved, by list page. */
export async function fetchListViewSettings(
  userId: string
): Promise<Record<string, ListViewSettings>> {
  const rows = await db
    .select({
      viewKey: userViewPreferences.viewKey,
      settings: userViewPreferences.settings,
    })
    .from(userViewPreferences)
    .where(eq(userViewPreferences.userId, userId))
  return Object.fromEntries(
    rows.map(row => [row.viewKey, parseListViewSettings(row.settings)])
  )
}

export async function upsertListViewSettings(
  userId: string,
  viewKey: ListViewKey,
  settings: ListViewSettings
) {
  await db
    .insert(userViewPreferences)
    .values({ userId, viewKey, settings })
    .onConflictDoUpdate({
      target: [userViewPreferences.userId, userViewPreferences.viewKey],
      set: { settings, updatedAt: new Date().toISOString() },
    })
}

/** Back to the page's defaults: a layout with no choices keeps no row. */
export async function deleteListViewSettings(
  userId: string,
  viewKey: ListViewKey
) {
  await db
    .delete(userViewPreferences)
    .where(
      and(
        eq(userViewPreferences.userId, userId),
        eq(userViewPreferences.viewKey, viewKey)
      )
    )
}
