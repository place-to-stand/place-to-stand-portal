import 'server-only'

import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'

import type { AppUser } from '@/lib/auth/session'
import { fetchFindingDetail } from '@/lib/data/managed-services'
import { BadRequestError } from '@/lib/errors/http'
import {
  agentDecisionInput,
  MS_AGENT_DECISION_LIMIT,
  type AgentFindingDecision,
} from '@/lib/managed-services/agent-finding-decision'
import { MS_DECISION_STATUS_VALUES } from '@/lib/managed-services/constants'
import { decideFindings } from '@/lib/managed-services/decide-findings'
import { FINDING_DECISION_NOTE_MAX_LENGTH } from '@/lib/managed-services/finding-decision-form'
import type { MsFindingStatus } from '@/lib/managed-services/types'

import { defineTool } from '../tool'
import { decidedFinding } from './managed-services-output'

/**
 * Triage: a decision on managed-services findings, made as the connected
 * user. Both tools go through the portal's own decision save (the finding
 * sheet's rules, the reason as a memory when asked), so a decision here is
 * the same as one made in the portal and is recorded as the caller's.
 */

const STATUS_GUIDE =
  'status: FALSE_POSITIVE when the finding is wrong (the code or setting is fine, or the scan misread it); ACCEPTED_RISK when it is real but we accept it, saying why and what limits the risk; FIXED_IN_PRODUCTION when the fix is live (give the PR in prUrl, or say in reason how it was fixed, e.g. a setting changed; the next scan that no longer sees it marks it Resolved); OPEN to reopen a decided finding, saying why. Resolved and not reproduced are set by runs only. A false positive or accepted risk reopens by itself when a run sees it get more severe or spread to other files, and an accepted risk also when its review date comes (riskExpiresOn, or the contract’s days).'

const decisionFields = {
  status: z
    .enum(MS_DECISION_STATUS_VALUES as [MsFindingStatus, ...MsFindingStatus[]])
    .describe('The decision.'),
  reason: z
    .string()
    .trim()
    .min(1)
    .max(FINDING_DECISION_NOTE_MAX_LENGTH)
    .describe(
      'Why: saved as the decision’s note, which people read in the portal. Plain words, specific to this finding.'
    ),
  prUrl: z
    .string()
    .trim()
    .optional()
    .describe(
      'The full https:// link to the PR that fixed or addressed it. Omitted keeps the PR the finding already has.'
    ),
  riskExpiresOn: z
    .string()
    .optional()
    .describe(
      'ACCEPTED_RISK only: when to review it again (YYYY-MM-DD, after today, up to two years out). Omitted uses the contract’s days.'
    ),
  saveAsMemory: z
    .boolean()
    .optional()
    .describe(
      'ACCEPTED_RISK and FALSE_POSITIVE only: also save the reason as a memory for this finding, so later scans take it into account. Default false.'
    ),
}

/** Decides the findings, then reads each back as it now stands. */
async function decide(
  user: AppUser,
  ids: string[],
  decision: AgentFindingDecision
) {
  const built = agentDecisionInput(ids, decision)
  if ('error' in built) throw new BadRequestError(built.error)
  const result = await decideFindings(user, built.input, {
    nameFinding: true,
    keepPr: true,
  })
  if (result.error) throw new BadRequestError(result.error)
  const unique = [...new Set(ids)]
  return Promise.all(
    unique.map(async id => decidedFinding(await fetchFindingDetail(user, id)))
  )
}

export function registerManagedFindingDecisionTools(server: McpServer) {
  defineTool(server, {
    name: 'decide_managed_finding',
    title: 'Decide managed-services finding',
    description: `Record a decision on one finding, as the connected user, the same as deciding it on its sheet in the portal: its status and the reason (required), plus a PR link. Replaces the finding's earlier note (and its PR, when prUrl is given). The decision is shown in the portal as the user's, via this app. Read it first with get_managed_finding. ${STATUS_GUIDE} Returns the finding as it now stands. For several findings with the same decision, use decide_managed_findings.`,
    effect: 'idempotent-write',
    input: { findingId: z.uuid().describe('Finding UUID.'), ...decisionFields },
    run: async ({ findingId, ...decision }, { user }) => {
      const [finding] = await decide(user, [findingId], decision)
      return { finding }
    },
  })

  defineTool(server, {
    name: 'decide_managed_findings',
    title: 'Decide managed-services findings',
    description: `Record one decision on several findings at once (up to ${MS_AGENT_DECISION_LIMIT}), as the connected user, the same as the portal's bulk Decide: e.g. near-identical false positives with one reason. All of them or none: if one can't take it (an unknown id), nothing is saved and the error names it. ${STATUS_GUIDE} Returns each finding as it now stands.`,
    effect: 'idempotent-write',
    input: {
      findingIds: z
        .array(z.uuid())
        .min(1)
        .max(MS_AGENT_DECISION_LIMIT)
        .describe('Finding UUIDs, from list_managed_findings.'),
      ...decisionFields,
    },
    run: async ({ findingIds, ...decision }, { user }) => {
      const items = await decide(user, findingIds, decision)
      return { decided: items.length, items }
    },
  })
}
