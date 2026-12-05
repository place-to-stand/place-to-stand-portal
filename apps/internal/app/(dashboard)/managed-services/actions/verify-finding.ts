'use server'

import { eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { assertCan } from '@/lib/auth/permissions'
import { requireUser } from '@/lib/auth/session'
import { db } from '@/lib/db'
import { managedServiceFindings } from '@/lib/db/schema'
import { msFindingArea } from '@/lib/managed-services/areas'
import { startRun } from '@/lib/queries/managed-services'

/**
 * Starts a run of only the area of a finding being fixed, so its fix is
 * checked now rather than at the next scheduled report. A code check scans
 * the changed files: the fix is a change.
 */
export async function verifyFindingNow(input: {
  id: string
}): Promise<{ runId?: string; error?: string }> {
  const user = await requireUser()
  assertCan(user, 'managed_services.manage')
  const id = z.uuid().safeParse(input.id)
  if (!id.success) return { error: 'This finding no longer exists.' }

  const [finding] = await db
    .select({
      contractId: managedServiceFindings.configId,
      key: managedServiceFindings.key,
      job: managedServiceFindings.job,
      area: managedServiceFindings.area,
      status: managedServiceFindings.status,
    })
    .from(managedServiceFindings)
    .where(eq(managedServiceFindings.id, id.data))
  if (!finding) return { error: 'This finding no longer exists.' }
  if (finding.status !== 'FIXED_IN_PRODUCTION') {
    return {
      error: 'Only a finding marked fixed in production can be checked.',
    }
  }

  const result = await startRun({
    contractId: finding.contractId,
    selection: { areas: [msFindingArea(finding)], codeScan: 'changes' },
    trigger: 'MANUAL',
    requestedBy: user.id,
  })
  revalidatePath('/managed-services', 'layout')
  return result.ok ? { runId: result.runId } : { error: result.error }
}
