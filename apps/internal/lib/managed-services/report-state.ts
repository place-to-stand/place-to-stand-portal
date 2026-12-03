import { BADGE_TINTS } from '@placetostand/ui/badge-tints'

import type { MsRunStatus } from './types'

/**
 * Where a full report is in its review. Derived, not stored:
 * - Running / Failed: the run's own status.
 * - Archived: a newer completed report exists; frozen as a record.
 * - In review: the latest report, while the contract has findings with no
 *   decision yet (Open, confirmed or flagged).
 * - Reviewed: the latest report, with every finding decided or being fixed.
 */
export type MsReportState =
  | 'RUNNING'
  | 'FAILED'
  | 'IN_REVIEW'
  | 'REVIEWED'
  | 'ARCHIVED'

export const MS_REPORT_STATE_VALUES: readonly MsReportState[] = [
  'IN_REVIEW',
  'REVIEWED',
  'RUNNING',
  'ARCHIVED',
  'FAILED',
]

/** What each state means, for the ? next to the State column. */
export const MS_REPORT_STATE_HELP: Record<MsReportState, string> = {
  RUNNING: 'The run is in progress.',
  IN_REVIEW: 'The latest report. Some findings have no decision.',
  REVIEWED: 'The latest report. Every finding has a decision.',
  ARCHIVED: 'A newer report replaced it. Its grade is as it ran.',
  FAILED: 'The run didn’t complete.',
}

export const MS_REPORT_STATE_LABELS: Record<MsReportState, string> = {
  RUNNING: 'Running',
  FAILED: 'Failed',
  IN_REVIEW: 'In review',
  REVIEWED: 'Reviewed',
  ARCHIVED: 'Archived',
}

export const MS_REPORT_STATE_TINTS: Record<MsReportState, string> = {
  RUNNING: BADGE_TINTS.sky,
  FAILED: BADGE_TINTS.rose,
  IN_REVIEW: BADGE_TINTS.amber,
  REVIEWED: BADGE_TINTS.emerald,
  ARCHIVED: BADGE_TINTS.neutral,
}

export function msReportState(
  run: { id: string; status: MsRunStatus },
  latestReportId: string | null,
  toReview: number
): MsReportState {
  if (run.status === 'RUNNING') return 'RUNNING'
  if (run.status === 'FAILED') return 'FAILED'
  if (run.id !== latestReportId) return 'ARCHIVED'
  return toReview > 0 ? 'IN_REVIEW' : 'REVIEWED'
}

/** The latest completed full report among runs (newest first or not). */
export function msLatestReportId(
  runs: readonly {
    id: string
    kind: string
    status: MsRunStatus
    startedAt: string
  }[]
) {
  let latest: (typeof runs)[number] | null = null
  for (const r of runs) {
    if (r.kind !== 'full_report' || r.status !== 'COMPLETED') continue
    if (!latest || r.startedAt > latest.startedAt) latest = r
  }
  return latest?.id ?? null
}
