import { BADGE_TINTS } from '@placetostand/ui/badge-tints'

import type {
  MsFindingStatus,
  MsJob,
  MsOccurrenceKind,
  MsRating,
  MsRunKind,
} from './types'

/**
 * Managed-services labels and badge tints, in one place (README → Color:
 * "map a domain's statuses to hues in one constants file").
 */

/** Runs happen several times a day, so their dates carry the time. */
export const MS_TIMESTAMP_STYLE = {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
} as const

export const MS_JOB_VALUES: readonly MsJob[] = [
  'security_scan',
  'status',
  'log_trace',
]

export const MS_RUN_KIND_LABELS: Record<MsRunKind, string> = {
  full_report: 'Full report',
  security_scan: 'Security scan',
  status: 'Status',
  log_trace: 'Health & intrusion',
}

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
]

export const MS_FINDING_STATUS_LABELS: Record<MsFindingStatus, string> = {
  OPEN: 'Open',
  ACCEPTED_RISK: 'Accepted risk',
  FALSE_POSITIVE: 'False positive',
  RESOLVED: 'Resolved',
}

export const MS_FINDING_STATUS_TINTS: Record<MsFindingStatus, string> = {
  OPEN: BADGE_TINTS.blue,
  ACCEPTED_RISK: BADGE_TINTS.orange,
  FALSE_POSITIVE: BADGE_TINTS.neutral,
  RESOLVED: BADGE_TINTS.neutral,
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
    return `Re-verify: ${titleOf(key) ?? key.split(':').pop()}`
  }
  if (type === 'read_file') return `Read ${rest[1] ?? rest.join(' ')}`
  if (type === 'commit_diff')
    return `Diff of ${rest[2] ?? ''} in ${(rest[1] ?? '').slice(0, 7)}`
  return request
}
