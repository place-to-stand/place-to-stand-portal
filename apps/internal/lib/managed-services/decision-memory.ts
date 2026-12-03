import { MS_FINDING_STATUS_LABELS } from './constants'
import { MS_MEMORY_TITLE_MAX_LENGTH } from './memory-form'
import type { MsFindingStatus, MsMemoryScope } from './types'

/**
 * The memory a decision's reason becomes: titled by the decision and the
 * finding, scoped to the finding and its repo, so scans get the reason as
 * context for similar findings.
 */
export function decisionMemory(
  finding: { key: string; title: string },
  status: MsFindingStatus,
  reason: string
): { title: string; body: string; scope: MsMemoryScope } {
  const title = `${MS_FINDING_STATUS_LABELS[status]}: ${finding.title}`
  // scan:<owner/repo>:… and status:<owner/repo>:… keys name their repo.
  const repo = finding.key.split(':')[1]
  return {
    title:
      title.length > MS_MEMORY_TITLE_MAX_LENGTH
        ? `${title.slice(0, MS_MEMORY_TITLE_MAX_LENGTH - 1)}…`
        : title,
    body: reason,
    scope: {
      ...(repo?.includes('/') ? { repo } : {}),
      findingKey: finding.key,
    },
  }
}
