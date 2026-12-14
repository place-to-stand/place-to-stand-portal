import { BADGE_TINTS } from '@placetostand/ui/badge-tints'

import type { MsFindingStatus, MsOccurrenceKind, MsRating } from './types'
import { msKeyLabel } from './finding-key'

/**
 * Managed-services labels and badge tints, in one place (README → Color:
 * "map a domain's statuses to hues in one constants file").
 */

/** How people name a finding: its number within the contract, "#14". */
export const msFindingRef = (number: number) => `#${number}`

/** Runs happen several times a day, so their dates carry the time. */
export const MS_TIMESTAMP_STYLE = {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
} as const

export const MS_RATING_VALUES: readonly MsRating[] = ['RED', 'YELLOW', 'GREEN']

export const MS_RATING_LABELS: Record<MsRating, string> = {
  GREEN: 'Green',
  YELLOW: 'Yellow',
  RED: 'Red',
}

export const MS_RATING_TINTS: Record<MsRating, string> = {
  GREEN: BADGE_TINTS.emerald,
  YELLOW: BADGE_TINTS.amber,
  RED: BADGE_TINTS.rose,
}

export const MS_FINDING_STATUS_VALUES: readonly MsFindingStatus[] = [
  'OPEN',
  'ACCEPTED_RISK',
  'FALSE_POSITIVE',
  'RESOLVED',
  'NOT_REPRODUCED',
  'FIXED_IN_PRODUCTION',
]

/** What a person can set; runs set RESOLVED and NOT_REPRODUCED. */
export const MS_DECISION_STATUS_VALUES: readonly MsFindingStatus[] = [
  'OPEN',
  'FIXED_IN_PRODUCTION',
  'ACCEPTED_RISK',
  'FALSE_POSITIVE',
]

/** Set only by runs; a finding that has one can keep it, not choose it. */
export const MS_RUN_SET_STATUSES: readonly MsFindingStatus[] = [
  'RESOLVED',
  'NOT_REPRODUCED',
]

/** Statuses still in the latest report's grade: not yet fixed or judged. */
export const MS_GRADED_STATUSES: readonly MsFindingStatus[] = [
  'OPEN',
  'FIXED_IN_PRODUCTION',
]

/**
 * Default days an accepted risk stays accepted before it reopens for review;
 * each contract can change it (Setup).
 */
export const MS_ACCEPTED_RISK_REVIEW_DAYS = 90
export const MS_ACCEPTED_RISK_DAYS_MAX = 730

/** How long Vercel keeps a workflow run after it finishes. */
export const MS_WORKFLOW_RUN_RETENTION_DAYS = 7

/**
 * A run's page in the runner's Vercel Workflows dashboard, or null once
 * Vercel has deleted it (MS_WORKFLOW_RUN_RETENTION_DAYS after it finished).
 */
export function msWorkflowRunUrl(
  workflowRunId: string,
  completedAt: string | null,
  now = Date.now()
) {
  if (
    completedAt &&
    now - new Date(completedAt).getTime() >
      MS_WORKFLOW_RUN_RETENTION_DAYS * 24 * 60 * 60 * 1000
  )
    return null
  return `https://vercel.com/place-to-stand/pts-managed-services/workflows/runs/${encodeURIComponent(workflowRunId)}?environment=production`
}

/**
 * When an accepted risk decided at `decidedAt` is due for review: its own
 * date (`YYYY-MM-DD`) when one was picked, otherwise the contract's days.
 */
export const msRiskReviewBy = (
  decidedAt: string,
  days: number = MS_ACCEPTED_RISK_REVIEW_DAYS,
  expiresOn?: string | null
) =>
  expiresOn
    ? new Date(`${expiresOn}T00:00:00Z`)
    : new Date(new Date(decidedAt).getTime() + days * 24 * 60 * 60 * 1000)

export const MS_FINDING_STATUS_LABELS: Record<MsFindingStatus, string> = {
  OPEN: 'Open',
  ACCEPTED_RISK: 'Accepted risk',
  FALSE_POSITIVE: 'False positive',
  RESOLVED: 'Resolved',
  NOT_REPRODUCED: 'Not reproduced',
  FIXED_IN_PRODUCTION: 'Fixed in production',
}

export const MS_FINDING_STATUS_TINTS: Record<MsFindingStatus, string> = {
  OPEN: BADGE_TINTS.blue,
  ACCEPTED_RISK: BADGE_TINTS.orange,
  FALSE_POSITIVE: BADGE_TINTS.neutral,
  RESOLVED: BADGE_TINTS.neutral,
  NOT_REPRODUCED: BADGE_TINTS.neutral,
  FIXED_IN_PRODUCTION: BADGE_TINTS.violet,
}

export const MS_OCCURRENCE_VALUES: readonly MsOccurrenceKind[] = [
  'FINDING',
  'FLAGGED',
  'DISMISSED',
]

export const MS_OCCURRENCE_LABELS: Record<MsOccurrenceKind, string> = {
  FINDING: 'Confirmed',
  FLAGGED: 'Flagged',
  DISMISSED: 'Dismissed',
}

export const MS_OCCURRENCE_TINTS: Record<MsOccurrenceKind, string> = {
  FINDING: BADGE_TINTS.rose,
  FLAGGED: BADGE_TINTS.violet,
  DISMISSED: BADGE_TINTS.neutral,
}

/** Jobs report red/yellow; the scan reports critical … low, or needs_review. */
const SEVERITY_ORDER = [
  'critical',
  'red',
  'high',
  'medium',
  'yellow',
  'low',
  'needs_review',
]

export const msSeverityRank = (severity: string) => {
  const i = SEVERITY_ORDER.indexOf(severity.toLowerCase())
  return i === -1 ? SEVERITY_ORDER.length : i
}

export const msSeverityLabel = (severity: string) => {
  const s = severity.toLowerCase().replace('_', ' ')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export const msSeverityTint = (severity: string) => {
  const s = severity.toLowerCase()
  if (s === 'critical' || s === 'red' || s === 'high') return BADGE_TINTS.rose
  if (s === 'medium' || s === 'yellow') return BADGE_TINTS.amber
  if (s === 'low') return BADGE_TINTS.sky
  if (s === 'needs_review') return BADGE_TINTS.violet
  return BADGE_TINTS.neutral
}

/** A coordinator follow-up's result, from the runner's outcome text. */
export type MsFollowupResult =
  | 'CONFIRMED'
  | 'DISMISSED'
  | 'UNCERTAIN'
  | 'DONE'
  | 'FAILED'
  | 'NOT_RUN'

export const MS_FOLLOWUP_RESULT_LABELS: Record<MsFollowupResult, string> = {
  CONFIRMED: 'Confirmed',
  DISMISSED: 'Dismissed',
  UNCERTAIN: 'Still uncertain',
  DONE: 'Done',
  FAILED: 'Failed',
  NOT_RUN: 'Not run',
}

export const MS_FOLLOWUP_RESULT_TINTS: Record<MsFollowupResult, string> = {
  CONFIRMED: BADGE_TINTS.rose,
  DISMISSED: BADGE_TINTS.neutral,
  UNCERTAIN: BADGE_TINTS.amber,
  DONE: BADGE_TINTS.sky,
  FAILED: BADGE_TINTS.neutral,
  NOT_RUN: BADGE_TINTS.neutral,
}

/**
 * Splits the runner's outcome ("dismissed, removed from leads. <why>") into
 * a result and the verifier's explanation.
 */
export function msFollowupOutcome(f: {
  outcome?: string
  reason?: string
  rejected?: boolean
}): { result: MsFollowupResult; detail: string } {
  if (f.rejected) return { result: 'NOT_RUN', detail: f.reason ?? '' }
  const text = f.outcome ?? ''
  const afterFirstSentence = text.includes('. ')
    ? text.slice(text.indexOf('. ') + 2)
    : ''
  if (text.startsWith('confirmed'))
    return { result: 'CONFIRMED', detail: afterFirstSentence }
  if (text.startsWith('dismissed'))
    return { result: 'DISMISSED', detail: afterFirstSentence }
  if (text.startsWith('still uncertain'))
    return { result: 'UNCERTAIN', detail: afterFirstSentence }
  if (text.startsWith('failed')) return { result: 'FAILED', detail: text }
  return { result: 'DONE', detail: text }
}

/** "verify_lead <key>", "read_file <repo> <path>", "commit_diff <repo> <sha> <path>". */
export function msFollowupRequest(
  request: string,
  titleOf: (key: string) => string | undefined
) {
  const [type, ...rest] = request.split(' ')
  if (type === 'verify_lead') {
    const key = rest.join(' ')
    return `Re-verify: ${titleOf(key) ?? msKeyLabel(key)}`
  }
  if (type === 'read_file') return `Read ${rest[1] ?? rest.join(' ')}`
  if (type === 'commit_diff')
    return `Diff of ${rest[2] ?? ''} in ${(rest[1] ?? '').slice(0, 7)}`
  return request
}
