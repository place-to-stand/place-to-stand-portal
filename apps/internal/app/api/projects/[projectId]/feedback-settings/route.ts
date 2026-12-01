import { NextResponse } from 'next/server'
import { z } from 'zod'

import { authorizeRoute } from '@/lib/auth/guard'
import { fetchProjectFeedbackSettings } from '@/lib/data/feedback'
import { NotFoundError } from '@/lib/errors/http'

/**
 * GET /api/projects/<id>/feedback-settings
 *
 * Feeds the project sheet's Feedback section: whether the project takes
 * feedback, the portal's own included, from which websites, and the linked
 * Vercel domains that are always allowed.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<'/api/projects/[projectId]/feedback-settings'>
) {
  const { user, denied } = await authorizeRoute('feedback.manage')
  if (denied) return denied
  const { projectId } = await params
  if (!z.uuid().safeParse(projectId).success) {
    return NextResponse.json(
      { ok: false, error: 'Project not found' },
      { status: 404 }
    )
  }

  try {
    const settings = await fetchProjectFeedbackSettings(user, projectId)
    return NextResponse.json({ ok: true, data: settings })
  } catch (error) {
    if (error instanceof NotFoundError) {
      return NextResponse.json(
        { ok: false, error: 'Project not found' },
        { status: 404 }
      )
    }
    throw error
  }
}
