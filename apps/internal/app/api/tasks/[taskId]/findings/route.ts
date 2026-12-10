import { NextResponse } from 'next/server'
import { z } from 'zod'

import { authorizeRoute } from '@/lib/auth/guard'
import { fetchTaskFindings } from '@/lib/queries/managed-services/task-findings'

/**
 * GET /api/tasks/<id>/findings
 *
 * The managed-services findings a task was made from, for the task sheet's
 * Findings cards.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<'/api/tasks/[taskId]/findings'>
) {
  const { denied } = await authorizeRoute('managed_services.manage')
  if (denied) return denied
  const { taskId } = await params
  if (!z.uuid().safeParse(taskId).success) {
    return NextResponse.json(
      { ok: false, error: 'Task not found' },
      { status: 404 }
    )
  }
  return NextResponse.json({ ok: true, data: await fetchTaskFindings(taskId) })
}
