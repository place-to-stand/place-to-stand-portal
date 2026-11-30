import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'

import { authorizeRoute } from '@/lib/auth/guard'
import { PALETTE_GROUPS } from '@/lib/command-palette/types'
import { RECENT_ITEMS_LIMIT } from '@/lib/command-palette/recent-items-utils'
import { recentPaletteRecords } from '@/lib/queries/command-palette'

const refSchema = z.object({
  group: z.enum(PALETTE_GROUPS.map(group => group.key)),
  id: z.uuid(),
})

/** `?r=companies:<uuid>,tasks:<uuid>`, newest first. */
const querySchema = z
  .string()
  .max(RECENT_ITEMS_LIMIT * 60)
  .transform(value => (value ? value.split(',') : []))
  .pipe(
    z
      .array(
        z.string().transform(part => {
          const [group, id] = part.split(':')
          return { group, id }
        })
      )
      .max(RECENT_ITEMS_LIMIT)
      .pipe(z.array(refSchema))
  )

export async function GET(request: NextRequest) {
  const { user, denied } = await authorizeRoute('portal.recent_items')
  if (denied) return denied

  const parsed = querySchema.safeParse(
    request.nextUrl.searchParams.get('r') ?? ''
  )
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Invalid request.' },
      { status: 400 }
    )
  }

  try {
    const data = await recentPaletteRecords(user, parsed.data)
    return NextResponse.json({ ok: true, data }, { status: 200 })
  } catch (error) {
    console.error('[command-palette] recent items failed', error)
    return NextResponse.json(
      { ok: false, error: 'Unable to load recent items.' },
      { status: 500 }
    )
  }
}
