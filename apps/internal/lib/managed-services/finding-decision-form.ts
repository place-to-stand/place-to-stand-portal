import { z } from 'zod'

import type { MsFindingDetail } from './types'

/**
 * A person's decision on a finding. Closing it (resolved, accepted risk,
 * false positive) needs the PR that addressed it or a written reason, so
 * every closed finding says how it was handled. Checked the same way in the
 * sheet and on the server.
 */

export const FINDING_DECISION_NOTE_MAX_LENGTH = 2000

export const CLOSE_NEEDS_PR_OR_REASON =
  'Link the PR that addressed it, or say why it’s closed.'

export const findingDecisionSchema = z
  .object({
    status: z.enum(['OPEN', 'RESOLVED', 'ACCEPTED_RISK', 'FALSE_POSITIVE']),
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
  })
  .superRefine((v, ctx) => {
    if (v.status !== 'OPEN' && !v.prUrl && !v.note) {
      ctx.addIssue({
        code: 'custom',
        path: ['note'],
        message: CLOSE_NEEDS_PR_OR_REASON,
      })
    }
  })

export type FindingDecisionValues = z.infer<typeof findingDecisionSchema>

export const FINDING_DECISION_FIELDS = [
  'status',
  'prUrl',
  'note',
] as const satisfies readonly (keyof FindingDecisionValues)[]

export const buildFindingDecisionDefaults = (
  finding: Pick<MsFindingDetail, 'status' | 'decisionPrUrl' | 'decisionNote'>
): FindingDecisionValues => ({
  status: finding.status,
  prUrl: finding.decisionPrUrl ?? '',
  note: finding.decisionNote ?? '',
})
