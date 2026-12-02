import { NextResponse } from 'next/server'
import { z } from 'zod'

import { authorizeRoute } from '@/lib/auth/guard'
import { fetchTaskFeedbackReports } from '@/lib/data/feedback'

/**
 * GET /api/tasks/<id>/feedback
 *
 * The feedback reports a task was made from, for the task sheet's Linked
 * feedback cards.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<'/api/tasks/[taskId]/feedback'>
) {
  const { user, denied } = await authorizeRoute('feedback.manage')
  if (denied) return denied
  const { taskId } = await params
  if (!z.uuid().safeParse(taskId).success) {
    return NextResponse.json(
      { ok: false, error: 'Task not found' },
      { status: 404 }
    )
  }
  const reports = await fetchTaskFeedbackReports(user, taskId)
  return NextResponse.json({ ok: true, data: reports })
}
