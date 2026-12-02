import { NextResponse, type NextRequest } from 'next/server'

import { serverEnv } from '@/lib/env.server'
import { verifyIntakeToken } from '@/lib/integrations/verify-intake-token'
import {
  claimDueSchedules,
  startRun,
  syncRunningRuns,
} from '@/lib/queries/managed-services'

/**
 * Every 15 minutes (see vercel.json): starts each managed-services schedule
 * that is due, then imports runs that finished.
 *
 * Dedupe: claiming a slot moves the schedule to its next slot under a row
 * lock, so overlapping calls never claim one twice, and a slot's run is
 * unique by (client, kind, due time). A run of the same kind still running
 * makes the slot skip instead of starting a second one.
 *
 * Auth: Vercel sends `Authorization: Bearer ${CRON_SECRET}`.
 */
export async function GET(request: NextRequest) {
  const authFailure = verifyIntakeToken(request, serverEnv.CRON_SECRET, 'Cron')
  if (authFailure) return authFailure

  try {
    const due = await claimDueSchedules()
    const started = []
    for (const slot of due) {
      const result = await startRun({ ...slot, trigger: 'SCHEDULED' })
      started.push({ ...slot, ...result })
    }
    const { finished } = await syncRunningRuns()
    return NextResponse.json({ ok: true, data: { started, finished } })
  } catch (error) {
    console.error('Managed services cron failed', error)
    return NextResponse.json(
      { ok: false, error: 'Unable to run managed services schedules.' },
      { status: 500 }
    )
  }
}
