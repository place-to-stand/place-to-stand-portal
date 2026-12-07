'use server'

import { requireCrmUser } from '@/lib/auth/session'
import {
  listViewKeySchema,
  listViewSettingsSchema,
} from '@/lib/list-columns/columns'
import {
  deleteListViewSettings,
  upsertListViewSettings,
} from '@/lib/queries/list-views'

type SaveListViewResult = { ok: true } | { ok: false; error: string }

/**
 * Saves the signed-in person's columns for one list page: which show, their
 * order and widths. `null` (Reset, or a layout that matches the page's
 * defaults) removes the saved layout. Only ever touches the caller's own row.
 */
export async function saveListView(
  view: unknown,
  settings: unknown
): Promise<SaveListViewResult> {
  const user = await requireCrmUser()
  const viewKey = listViewKeySchema.safeParse(view)
  if (!viewKey.success) return { ok: false, error: 'Unknown list.' }

  try {
    if (settings === null) {
      await deleteListViewSettings(user.id, viewKey.data)
      return { ok: true }
    }
    const parsed = listViewSettingsSchema.safeParse(settings)
    if (!parsed.success) return { ok: false, error: 'Invalid columns.' }
    await upsertListViewSettings(user.id, viewKey.data, parsed.data)
    return { ok: true }
  } catch (error) {
    console.error('Failed to save list columns', error)
    return { ok: false, error: 'Unable to save your columns.' }
  }
}
