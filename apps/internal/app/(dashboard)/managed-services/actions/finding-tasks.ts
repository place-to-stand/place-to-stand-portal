'use server'

import { z } from 'zod'

import { assertCan } from '@/lib/auth/permissions'
import { requireUser } from '@/lib/auth/session'
import type { MsFindingTask } from '@/lib/managed-services/types'
import { listFindingLiveTasks } from '@/lib/queries/managed-services/findings'

const inputSchema = z.object({ ids: z.array(z.uuid()).min(1).max(500) })

/**
 * Findings' live tasks by id (null: none), for a run report to show tasks
 * made while it's open without reloading.
 */
// permission: managed_services.manage
export async function getFindingTasks(input: {
  ids: string[]
}): Promise<Record<string, MsFindingTask | null>> {
  const user = await requireUser()
  assertCan(user, 'managed_services.manage')
  const parsed = inputSchema.safeParse(input)
  if (!parsed.success) return {}
  return listFindingLiveTasks(parsed.data.ids)
}
