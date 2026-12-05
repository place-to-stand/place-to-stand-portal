import { z } from 'zod'

import { MS_ACCEPTED_RISK_DAYS_MAX } from './constants'
import type { MsFindingDetail } from './types'

/**
 * A person's decision on a finding. Fixed in production needs the PR that
 * fixed it, or a note saying how (a setting changed, no PR); accepted risk and false positive need a written reason, so
 * every decision says how it was handled. Checked the same way in the sheet
 * and on the server.
 */

export const FINDING_DECISION_NOTE_MAX_LENGTH = 2000

export const FIXED_NEEDS_PR =
  'Link the PR that fixed it, or say how it was fixed.'
export const IGNORED_NEEDS_REASON = 'Say why scans should ignore it.'

const DAY_MS = 24 * 60 * 60 * 1000
/** `YYYY-MM-DD`, `days` from today (UTC). */
const dayFromToday = (days: number, now = Date.now()) =>
  new Date(now + days * DAY_MS).toISOString().slice(0, 10)
/** The range an accepted risk's own review date may take. */
export const riskExpiryBounds = (now = Date.now()) => ({
  min: dayFromToday(1, now),
  max: dayFromToday(MS_ACCEPTED_RISK_DAYS_MAX, now),
})

export const findingDecisionSchema = z
  .object({
    // NOT_REPRODUCED is set by runs; it's accepted here so a sheet on such a
    // finding can save its note without changing the status.
    status: z.enum([
      'OPEN',
      'RESOLVED',
      'ACCEPTED_RISK',
      'FALSE_POSITIVE',
      'NOT_REPRODUCED',
      'FIXED_IN_PRODUCTION',
    ]),
    prUrl: z
      .string()
      .trim()
      .refine(v => v === '' || /^https:\/\/\S+$/.test(v), {
        message: 'Paste the PR’s full https:// link.',
      }),
    note: z
      .string()
      .trim()
      .max(
        FINDING_DECISION_NOTE_MAX_LENGTH,
        `A note must be ${FINDING_DECISION_NOTE_MAX_LENGTH} characters or fewer.`
      ),
    // Accepted risk only: its own review date (`YYYY-MM-DD`); empty uses the
    // contract's default days.
    riskExpiresOn: z
      .string()
      .refine(v => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), {
        message: 'Pick a date.',
      }),
    // Also save the reason as a memory (accepted risk, false positive).
    saveAsMemory: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.status === 'FIXED_IN_PRODUCTION' && !v.prUrl && !v.note) {
      ctx.addIssue({ code: 'custom', path: ['prUrl'], message: FIXED_NEEDS_PR })
    }
    if (
      (v.status === 'ACCEPTED_RISK' || v.status === 'FALSE_POSITIVE') &&
      !v.note
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['note'],
        message: IGNORED_NEEDS_REASON,
      })
    }
    if (v.status === 'ACCEPTED_RISK' && v.riskExpiresOn) {
      const { min, max } = riskExpiryBounds()
      if (v.riskExpiresOn < min || v.riskExpiresOn > max)
        ctx.addIssue({
          code: 'custom',
          path: ['riskExpiresOn'],
          message: `Pick a date after today, at most ${MS_ACCEPTED_RISK_DAYS_MAX} days out.`,
        })
    }
  })

export type FindingDecisionValues = z.infer<typeof findingDecisionSchema>

export const FINDING_DECISION_FIELDS = [
  'status',
  'prUrl',
  'note',
  'riskExpiresOn',
] as const satisfies readonly (keyof FindingDecisionValues)[]

export const buildFindingDecisionDefaults = (
  finding: Pick<
    MsFindingDetail,
    'status' | 'decisionPrUrl' | 'decisionNote' | 'riskExpiresOn'
  >
): FindingDecisionValues => ({
  status: finding.status,
  prUrl: finding.decisionPrUrl ?? '',
  note: finding.decisionNote ?? '',
  riskExpiresOn: finding.riskExpiresOn ?? '',
  saveAsMemory: false,
})
