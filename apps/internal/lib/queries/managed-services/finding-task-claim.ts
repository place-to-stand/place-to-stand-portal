import 'server-only'

import { and, eq, inArray, isNull, notExists, or } from 'drizzle-orm'

import { db } from '@/lib/db'
import { managedServiceFindings, tasks } from '@/lib/db/schema'

/**
 * Points findings at a new task, skipping any that has a live task already
 * (someone just made one, or its earlier task is still live). Returns the
 * ids it claimed; the caller archives the task when it claimed none.
 */
export async function claimFindingsForTask(
  findingIds: string[],
  taskId: string
): Promise<string[]> {
  if (!findingIds.length) return []
  const liveTask = db
    .select({ id: tasks.id })
    .from(tasks)
    .where(
      and(eq(tasks.id, managedServiceFindings.taskId), isNull(tasks.deletedAt))
    )
  const claimed = await db
    .update(managedServiceFindings)
    .set({ taskId })
    .where(
      and(
        inArray(managedServiceFindings.id, findingIds),
        or(isNull(managedServiceFindings.taskId), notExists(liveTask))
      )
    )
    .returning({ id: managedServiceFindings.id })
  return claimed.map(c => c.id)
}
