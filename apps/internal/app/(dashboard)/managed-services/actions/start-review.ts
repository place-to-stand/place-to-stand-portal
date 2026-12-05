'use server'

import { and, eq, isNull } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { assertCan } from '@/lib/auth/permissions'
import { requireUser } from '@/lib/auth/session'
import { db } from '@/lib/db'
import { managedServiceRuns } from '@/lib/db/schema'

/**
 * Starts reviewing a report: it moves from New to In review, and records who
 * picked it up. A decision on any finding does the same without this.
 */
export async function startReportReview(input: {
  runId: string
}): Promise<{ error?: string }> {
  const user = await requireUser()
  assertCan(user, 'managed_services.manage')
  const id = z.uuid().safeParse(input.runId)
  if (!id.success) return { error: 'This report no longer exists.' }

  const now = new Date().toISOString()
  const [row] = await db
    .update(managedServiceRuns)
    .set({ reviewStartedAt: now, reviewStartedBy: user.id, updatedAt: now })
    .where(
      and(
        eq(managedServiceRuns.id, id.data),
        eq(managedServiceRuns.kind, 'full_report'),
        eq(managedServiceRuns.status, 'COMPLETED'),
        isNull(managedServiceRuns.reviewStartedAt)
      )
    )
    .returning({ id: managedServiceRuns.id })
  if (!row) return { error: 'This report is already in review.' }
  // The root layout too: the sidebar's New-report badge.
  revalidatePath('/', 'layout')
  return {}
}
