import 'server-only'

import { findingProjectId } from '@/lib/managed-services/finding-task'

import { listAppsForContracts } from './clients'

/**
 * Names each queued finding's project (matched by its repo or service, as the
 * finding sheet does), for the report's list. Null when the contract has one
 * project, where naming it says nothing, or when nothing matches.
 */
export async function withReviewProjects<T extends { key: string }>(
  contractId: string,
  queue: T[]
): Promise<(T & { projectName: string | null })[]> {
  const apps = (await listAppsForContracts([contractId])).map(a => a.app)
  const name = (key: string) => {
    if (apps.length < 2) return null
    const id = findingProjectId(apps, key)
    return apps.find(a => a.projectId === id)?.name ?? null
  }
  return queue.map(f => ({ ...f, projectName: name(f.key) }))
}
