import { NextResponse } from 'next/server'

import { authorizeRoute } from '@/lib/auth/guard'
import { fetchPortalFeedbackProjectId } from '@/lib/data/feedback'

/**
 * GET /api/projects/portal-feedback
 *
 * Which project takes the portal's own feedback, if any. The project sheet
 * offers the switch only while none does (or on that project).
 */
export async function GET() {
  const { denied } = await authorizeRoute('feedback.manage')
  if (denied) return denied
  const projectId = await fetchPortalFeedbackProjectId()
  return NextResponse.json({ ok: true, data: { projectId } })
}
