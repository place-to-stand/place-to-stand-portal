import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'

import { authorizeRoute } from '@/lib/auth/guard'
import {
  listViewKeySchema,
  listViewSettingsSchema,
} from '@/lib/list-columns/columns'
import {
  deleteListViewSettings,
  upsertListViewSettings,
} from '@/lib/queries/list-views'

const bodySchema = z.object({
  view: listViewKeySchema,
  // `null` (Reset, or a layout back at the defaults) removes the row.
  settings: listViewSettingsSchema.nullable(),
})

/**
 * Saves the signed-in person's columns for one list page: which show, their
 * order and widths. Only ever touches the caller's own row. A route rather
 * than a server action, so the browser can send it with `keepalive` as the
 * tab closes, and an expired session answers 401 instead of redirecting.
 */
export async function PUT(request: NextRequest) {
  const { user, denied } = await authorizeRoute('portal.sign_in')
  if (denied) return denied

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Invalid columns.' },
      { status: 400 }
    )
  }
  const { view, settings } = parsed.data
  try {
    if (settings === null) await deleteListViewSettings(user.id, view)
    else await upsertListViewSettings(user.id, view, settings)
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Failed to save list columns', error)
    return NextResponse.json(
      { ok: false, error: 'Unable to save your columns.' },
      { status: 500 }
    )
  }
}
