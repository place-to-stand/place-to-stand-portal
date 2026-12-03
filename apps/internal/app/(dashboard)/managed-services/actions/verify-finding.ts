'use server'

import { eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { assertCan } from '@/lib/auth/permissions'
import { requireUser } from '@/lib/auth/session'
import { db } from '@/lib/db'
import { managedServiceFindings } from '@/lib/db/schema'
import type { MsRunKind } from '@/lib/managed-services/types'
import { startRun } from '@/lib/queries/managed-services'

/**
 * Starts a run of only the job that found a finding being fixed, so its fix
 * is checked now rather than at the next scheduled report.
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
      job: managedServiceFindings.job,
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
    kind: finding.job as MsRunKind,
    trigger: 'MANUAL',
    requestedBy: user.id,
  })
  revalidatePath('/managed-services', 'layout')
  return result.ok ? { runId: result.runId } : { error: result.error }
}
