'use server'

import { z } from 'zod'

import { assertCan } from '@/lib/auth/permissions'
import { requireUser } from '@/lib/auth/session'
import { bulkTaskProject } from '@/lib/managed-services/finding-task'
import { getFindingDetail } from '@/lib/queries/managed-services'

const inputSchema = z.object({ ids: z.array(z.uuid()).min(1).max(200) })

export type FindingTasksPlan = {
  /** The projects the findings are about, most findings first. */
  projects: { id: string; name: string; count: number }[]
  /** Findings whose project it can't tell (they join a task for all). */
  unplaced: number
  /** Findings that are tasks already (skipped). */
  tasked: number
}

/**
 * What Make tasks would do with these findings, for its dialog: the
 * projects they're about and how many on each, before anything is made.
 */
// permission: managed_services.manage
export async function planFindingTasks(input: {
  ids: string[]
}): Promise<FindingTasksPlan | null> {
  const user = await requireUser()
  assertCan(user, 'managed_services.manage')
  const parsed = inputSchema.safeParse(input)
  if (!parsed.success) return null
  const findings = await Promise.all(parsed.data.ids.map(getFindingDetail))
  const byProject = new Map<
    string,
    { id: string; name: string; count: number }
  >()
  let unplaced = 0
  let tasked = 0
  for (const f of findings) {
    if (!f) continue
    if (f.task) {
      tasked += 1
      continue
    }
    const plan = bulkTaskProject(f)
    if ('error' in plan) {
      unplaced += 1
      continue
    }
    const name =
      f.projects.find(p => p.id === plan.projectId)?.name ?? 'Project'
    const entry = byProject.get(plan.projectId) ?? {
      id: plan.projectId,
      name,
      count: 0,
    }
    entry.count += 1
    byProject.set(plan.projectId, entry)
  }
  return {
    projects: [...byProject.values()].sort((a, b) => b.count - a.count),
    unplaced,
    tasked,
  }
}
