import { Buffer } from 'node:buffer'

import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

import { authorizeRoute } from '@/lib/auth/guard'
import { getFeedbackReportById } from '@/lib/queries/feedback'
import { getFeedbackImageFile } from '@/lib/queries/feedback-images'
import { TASK_ATTACHMENT_BUCKET } from '@/lib/storage/task-attachment-constants'
import { getSupabaseServiceClient } from '@/lib/supabase/service'

const paramsSchema = z.object({ reportId: z.uuid() })
/** Which picture: its place in the report's order. The first by default. */
const positionSchema = z.coerce.number().int().min(0).max(99).catch(-1)

/** Only these were ever stored (the intake checks the bytes). */
const SCREENSHOT_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp'])

/** One of a feedback report's pictures (`?n=<position>`), for its sheet. */
export async function GET(
  request: NextRequest,
  context: RouteContext<'/api/storage/feedback-screenshot/[reportId]'>
) {
  const { denied } = await authorizeRoute('feedback.manage')
  if (denied) return denied

  const parsed = paramsSchema.safeParse(await context.params)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }

  const position = positionSchema.parse(
    request.nextUrl.searchParams.get('n') ?? 0
  )
  // The report must exist (archived ones too, as the sheet shows them).
  const report =
    position >= 0 ? await getFeedbackReportById(parsed.data.reportId) : null
  const image = report ? await getFeedbackImageFile(report.id, position) : null
  if (!image || !SCREENSHOT_TYPES.has(image.mimeType)) {
    return NextResponse.json({ error: 'No screenshot.' }, { status: 404 })
  }

  const { data: file, error } = await getSupabaseServiceClient()
    .storage.from(TASK_ATTACHMENT_BUCKET)
    .download(image.storagePath)

  if (error || !file) {
    console.error('Failed to download feedback screenshot', error)
    return NextResponse.json({ error: 'No screenshot.' }, { status: 404 })
  }

  const body = Buffer.from(await file.arrayBuffer())
  return new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': image.mimeType,
      'Content-Length': body.length.toString(),
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': 'sandbox',
    },
  })
}
