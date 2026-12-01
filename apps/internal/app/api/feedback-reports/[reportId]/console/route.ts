import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

import { authorizeRoute } from '@/lib/auth/guard'
import { getFeedbackConsoleLog } from '@/lib/queries/feedback'

const paramsSchema = z.object({ reportId: z.uuid() })

/** A feedback report's console lines, for the Console section of its sheet. */
export async function GET(
  _request: NextRequest,
  context: RouteContext<'/api/feedback-reports/[reportId]/console'>
) {
  const { denied } = await authorizeRoute('feedback.manage')
  if (denied) return denied

  const parsed = paramsSchema.safeParse(await context.params)
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Invalid request.' },
      { status: 400 }
    )
  }

  const entries = await getFeedbackConsoleLog(parsed.data.reportId)
  if (!entries) {
    return NextResponse.json(
      { ok: false, error: 'Report not found.' },
      { status: 404 }
    )
  }
  return NextResponse.json({ ok: true, data: entries })
}
