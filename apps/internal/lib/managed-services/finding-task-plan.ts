import { bulkTaskProject } from './finding-task'

/**
 * Make tasks (the bulk bar, and Claude's make_finding_tasks): which task
 * each finding goes in. No database here, so it can be tested.
 */

/** `'project'`: a task per project. `'all'`: one task for them all. */
export type FindingTasksTogether = 'project' | 'all'

export const FINDING_TASKS_TOGETHER: FindingTasksTogether[] = ['all', 'project']

/** A finding as the plan reads it (`MsFindingDetail` has these). */
export type PlannableFinding = {
  id: string
  task: unknown
  suggestedProjectId: string | null
  projects: { id: string }[]
}

export type FindingTaskPlan<F extends PlannableFinding> = {
  /** A task to make: its project and the findings it is for. */
  groups: { projectId: string; findings: F[] }[]
  /** Findings no task is made for, with why. */
  failed: { id: string; error: string }[]
}

/**
 * Groups findings into tasks. `together: 'project'`: one task per project
 * (a task belongs to one project, so findings on two projects make two
 * tasks). `'all'`: one task on `projectId` when they're about it, else on
 * the project most of them are about (the first one listed on a tie);
 * findings whose project it can't tell go in too. Findings that are gone or
 * have a live task, or whose project it can't tell when tasks go by
 * project, are left out with the reason. `details[i]` is `ids[i]`'s finding,
 * null when it no longer exists.
 */
export function planFindingTasks<F extends PlannableFinding>(
  ids: string[],
  details: (F | null)[],
  together: FindingTasksTogether,
  projectId?: string | null
): FindingTaskPlan<F> {
  const failed: FindingTaskPlan<F>['failed'] = []
  const byProject = new Map<string, F[]>()
  // One task for all: findings whose project it can't tell wait to join it.
  const unplaced: F[] = []
  details.forEach((finding, index) => {
    const id = ids[index]
    if (!finding) {
      failed.push({ id, error: 'This finding no longer exists.' })
      return
    }
    const plan = bulkTaskProject(finding)
    if ('error' in plan) {
      if (together === 'all' && !finding.task) unplaced.push(finding)
      else failed.push({ id, error: plan.error })
      return
    }
    byProject.set(plan.projectId, [
      ...(byProject.get(plan.projectId) ?? []),
      finding,
    ])
  })
  if (together === 'project') {
    return {
      groups: [...byProject].map(([id, findings]) => ({
        projectId: id,
        findings,
      })),
      failed,
    }
  }

  const groups = [...byProject.entries()]
  // The project picked, if they're about it; else the one most of them are
  // about (the first one listed on a tie).
  const picked = groups.some(([id]) => id === projectId) ? projectId : null
  const [chosen] = picked
    ? [picked]
    : (groups.sort(([, a], [, b]) => b.length - a.length)[0] ?? [])
  if (!chosen) {
    for (const f of unplaced) {
      failed.push({
        id: f.id,
        error: 'Open it to pick the project for its task.',
      })
    }
    return { groups: [], failed }
  }
  return {
    groups: [
      {
        projectId: chosen,
        findings: [...groups.flatMap(([, f]) => f), ...unplaced],
      },
    ],
    failed,
  }
}

/**
 * Whether `projectId` is one the findings are about, so `together: 'all'`
 * would put the task there (Claude names a project; the bulk bar offers
 * only these).
 */
export function findingsAreAbout(
  details: (PlannableFinding | null)[],
  projectId: string
) {
  return details.some(f => {
    if (!f) return false
    const plan = bulkTaskProject(f)
    return 'projectId' in plan && plan.projectId === projectId
  })
}
