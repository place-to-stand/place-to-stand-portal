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
  archiveMemoryRow,
  findingBelongsTo,
  getMemoryDetail,
  updateMemoryRow,
} from '@/lib/queries/managed-services'

export type UpdateMemoryResult = {
  ok?: true
  error?: string
  fieldErrors?: Record<string, string[]>
}

/** Changes a memory: kind, title, text and what it applies to. */
export async function updateMemory(
  input: MemoryFormValues & { id: string }
): Promise<UpdateMemoryResult> {
  const user = await requireUser()
  assertCan(user, 'managed_services.manage')

  const id = z.uuid().safeParse(input.id)
  if (!id.success) return { error: 'This memory no longer exists.' }
  const parsed = memoryFormSchema.safeParse(input)
  if (!parsed.success) {
    const { fieldErrors, formErrors } = z.flattenError(parsed.error)
    return {
      error: formErrors[0] ?? 'Please correct the highlighted fields.',
      fieldErrors,
    }
  }
  const memory = await getMemoryDetail(id.data)
  if (!memory) return { error: 'This memory no longer exists.' }
  // A memory stays with its contract.
  const contractId = memory.contractId
  const { kind, title, body, repo, path, findingId } = parsed.data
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
  const saved = await updateMemoryRow(id.data, {
    kind,
    title,
    scope,
    findingId: finding?.id ?? null,
    body,
  })
  if (!saved) return { error: 'This memory no longer exists.' }
  revalidatePath('/managed-services', 'layout')
  return { ok: true }
}

/** Archives a memory, so scans stop getting it. */
export async function archiveMemory(input: {
  id: string
}): Promise<{ ok?: true; error?: string }> {
  const user = await requireUser()
  assertCan(user, 'managed_services.manage')
  const id = z.uuid().safeParse(input.id)
  if (!id.success || !(await archiveMemoryRow(id.data))) {
    return { error: 'This memory no longer exists.' }
  }
  revalidatePath('/managed-services', 'layout')
  return { ok: true }
}
