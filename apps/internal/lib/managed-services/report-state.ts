import { BADGE_TINTS } from '@placetostand/ui/badge-tints'

import type { MsRunStatus } from './types'

/**
 * Where a full report is in its review. Derived, not stored:
 * - Running / Failed: the run's own status.
 * - Stale: a newer completed report exists; frozen as a record.
 * - New: the latest report, with findings to review, before anyone started
 *   (Start review, or a decision on any finding since it ran).
 * - In review: the latest report, while the contract has findings with no
 *   decision yet (Open, confirmed or flagged).
 * - Reviewed: the latest report, with every finding decided or being fixed.
 */
export type MsReportState =
  | 'RUNNING'
  | 'FAILED'
  | 'NEW'
  | 'IN_REVIEW'
  | 'REVIEWED'
  | 'STALE'

export const MS_REPORT_STATE_VALUES: readonly MsReportState[] = [
  'NEW',
  'IN_REVIEW',
  'REVIEWED',
  'RUNNING',
  'STALE',
  'FAILED',
]

/** What each state means, for the ? next to the State column. */
export const MS_REPORT_STATE_HELP: Record<MsReportState, string> = {
  RUNNING: 'The run is in progress.',
  NEW: 'The latest report. Nobody has started reviewing it yet.',
  IN_REVIEW: 'The latest report. Some findings have no decision.',
  REVIEWED: 'The latest report. Every finding has a decision.',
  STALE: 'A newer report replaced it. Its rating stays as it ran.',
  FAILED: 'The run didn’t complete.',
}

export const MS_REPORT_STATE_LABELS: Record<MsReportState, string> = {
  RUNNING: 'Running',
  FAILED: 'Failed',
  NEW: 'New',
  IN_REVIEW: 'In review',
  REVIEWED: 'Reviewed',
  STALE: 'Stale',
}

export const MS_REPORT_STATE_TINTS: Record<MsReportState, string> = {
  RUNNING: BADGE_TINTS.sky,
  FAILED: BADGE_TINTS.rose,
  NEW: BADGE_TINTS.violet,
  IN_REVIEW: BADGE_TINTS.amber,
  REVIEWED: BADGE_TINTS.emerald,
  STALE: BADGE_TINTS.neutral,
}

export function msReportState(
  run: { id: string; status: MsRunStatus },
  latestReportId: string | null,
  toReview: number,
  /** Someone started reviewing it (Start review, or a decision since it ran). */
  reviewStarted = true
): MsReportState {
  if (run.status === 'RUNNING') return 'RUNNING'
  if (run.status === 'FAILED') return 'FAILED'
  if (run.id !== latestReportId) return 'STALE'
  if (toReview === 0) return 'REVIEWED'
  return reviewStarted ? 'IN_REVIEW' : 'NEW'
}

/**
 * Whether someone started reviewing a report: Start review, or a person
 * deciding any of the contract's findings since it finished.
 */
export function msReviewStarted(
  run: { reviewStartedAt: string | null; completedAt: string | null },
  lastDecidedAt: string | null
) {
  if (run.reviewStartedAt) return true
  if (!lastDecidedAt || !run.completedAt) return false
  return new Date(lastDecidedAt) >= new Date(run.completedAt)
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
