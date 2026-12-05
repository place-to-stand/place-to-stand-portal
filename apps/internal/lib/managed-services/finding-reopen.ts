import { msRiskReviewBy } from './constants'
import type { MsFindingStatus, MsOccurrenceKind } from './types'

/**
 * When a finding a run sees again goes back to Open, and how long findings
 * that stopped appearing wait before they close by themselves. Pure, so it
 * can be tested; run-ingest applies it.
 */

/** Runs of a finding's job without it before a deterministic one closes. */
export const MS_CLOSE_GONE_AFTER = 2
/** Scans without a finding marked fixed in production before it's resolved. */
export const MS_VERIFY_FIX_AFTER = 1
/** Runs without a flagged, never confirmed item before it's not reproduced. */
export const MS_FLAG_EXPIRES_AFTER = 3

const RANK: Record<string, number> = {
  critical: 5,
  high: 4,
  red: 4,
  medium: 3,
  yellow: 3,
  needs_review: 2,
  low: 1,
}
const rank = (severity: string) => RANK[severity.toLowerCase()] ?? 0

const MAX_NOTE = 2000

type Existing = {
  status: MsFindingStatus
  severity: string
  files: string[] | null
  decidedAt: string | null
  riskExpiresOn?: string | null
  decisionNote: string | null
}

/**
 * Why a finding seen again goes back to Open, or null when it stays as it
 * is. Resolved and not-reproduced findings reopen whenever they're seen. A
 * decided one (accepted risk, false positive) reopens when what was decided
 * changed: it got more severe, spread to another file, or was confirmed
 * after being only flagged. An accepted risk also reopens once it's due for
 * review.
 */
export function reopenReason(
  existing: Existing,
  seen: { severity: string; files?: string[]; kind: MsOccurrenceKind },
  previousKind: MsOccurrenceKind | null,
  now: Date,
  riskDays?: number
): string | null {
  if (existing.status === 'RESOLVED') return 'it was seen again.'
  if (existing.status === 'NOT_REPRODUCED') return 'it was flagged again.'
  if (
    existing.status !== 'ACCEPTED_RISK' &&
    existing.status !== 'FALSE_POSITIVE'
  )
    return null
  if (
    existing.status === 'ACCEPTED_RISK' &&
    existing.decidedAt &&
    msRiskReviewBy(existing.decidedAt, riskDays, existing.riskExpiresOn) <= now
  )
    return `the accepted risk was due for review on ${msRiskReviewBy(existing.decidedAt, riskDays, existing.riskExpiresOn).toISOString().slice(0, 10)}.`
  if (rank(seen.severity) > rank(existing.severity))
    return `its severity went from ${existing.severity} to ${seen.severity}.`
  if (previousKind === 'FLAGGED' && seen.kind === 'FINDING')
    return 'it was only flagged before, and is now confirmed.'
  const before = new Set(existing.files ?? [])
  const added = (seen.files ?? []).filter(f => !before.has(f))
  if (existing.files && added.length)
    return `it now also covers ${added.slice(0, 5).join(', ')}${added.length > 5 ? ` and ${added.length - 5} more` : ''}.`
  return null
}

/**
 * The decision note on a finding a run reopened. It keeps an earlier
 * person's note, not an earlier automatic one.
 */
export function reopenNote(why: string, earlier: string | null) {
  const kept =
    earlier && !/^(Closed|Reopened) automatically:/.test(earlier)
      ? earlier
      : null
  return `Reopened automatically: ${why}${kept ? ` Earlier: ${kept}` : ''}`.slice(
    0,
    MAX_NOTE
  )
}
