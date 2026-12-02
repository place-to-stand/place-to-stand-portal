'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { requireUser } from '@/lib/auth/session'
import { assertCan } from '@/lib/auth/permissions'
import {
  memoryFormSchema,
  type MemoryFormValues,
} from '@/lib/managed-services/memory-form'
import type { MsMemoryScope } from '@/lib/managed-services/types'
import {
  findingBelongsTo,
  insertMemory,
  isMonitoredContract,
} from '@/lib/queries/managed-services'

export type CreateMemoryResult = {
  id?: string
  updatedAt?: string
  error?: string
  fieldErrors?: Record<string, string[]>
}

/**
 * Creates a memory for a monitored client. People write memories; the runner
 * only reads them. Memories aren't pinned to code yet (`anchor` stays empty).
 */
export async function createMemory(
  input: MemoryFormValues
): Promise<CreateMemoryResult> {
  const user = await requireUser()
  assertCan(user, 'managed_services.manage')

  const parsed = memoryFormSchema.safeParse(input)
  if (!parsed.success) {
    const { fieldErrors, formErrors } = z.flattenError(parsed.error)
    return {
      error: formErrors[0] ?? 'Please correct the highlighted fields.',
      fieldErrors,
    }
  }
  const { contractId, kind, title, body, repo, path, findingId } = parsed.data

  if (!(await isMonitoredContract(contractId))) {
    return { fieldErrors: { contractId: ['This contract doesn’t exist.'] } }
  }
  const finding = findingId
    ? await findingBelongsTo(findingId, contractId)
    : null
  if (findingId && !finding) {
    return { fieldErrors: { findingId: ['Pick a finding of this client.'] } }
  }

  const scope: MsMemoryScope = {
    ...(repo ? { repo } : {}),
    ...(path ? { path } : {}),
    ...(finding ? { findingKey: finding.key } : {}),
  }
  const saved = await insertMemory({
    contractId,
    kind,
    title,
    scope,
    findingId: finding?.id ?? null,
    body,
    createdBy: user.id,
  })

  revalidatePath('/managed-services', 'layout')
  return { id: saved.id, updatedAt: saved.updatedAt }
}
