import type { BulkFindingDecisionInput } from './bulk-finding-decision'
import type { MsFindingStatus } from './types'

/**
 * A decision an agent (the MCP tools) makes on findings, turned into the
 * bulk bar's input so it is checked and written by the same code. Unlike
 * the sheet, every decision carries a reason, and the fields that only
 * apply to some statuses are refused on others instead of being dropped.
 */

/** Findings one agent call may decide at once. */
export const MS_AGENT_DECISION_LIMIT = 25

export type AgentFindingDecision = {
  status: MsFindingStatus
  reason: string
  prUrl?: string
  riskExpiresOn?: string
  saveAsMemory?: boolean
}

export const RISK_DATE_ACCEPTED_ONLY =
  'riskExpiresOn applies to ACCEPTED_RISK only.'
export const MEMORY_IGNORED_ONLY =
  'saveAsMemory applies to ACCEPTED_RISK and FALSE_POSITIVE only.'

export function agentDecisionInput(
  ids: string[],
  d: AgentFindingDecision
): { input: BulkFindingDecisionInput } | { error: string } {
  if (d.riskExpiresOn && d.status !== 'ACCEPTED_RISK') {
    return { error: RISK_DATE_ACCEPTED_ONLY }
  }
  if (
    d.saveAsMemory &&
    d.status !== 'ACCEPTED_RISK' &&
    d.status !== 'FALSE_POSITIVE'
  ) {
    return { error: MEMORY_IGNORED_ONLY }
  }
  return {
    input: {
      selection: { kind: 'ids', ids },
      decision: {
        status: d.status,
        prUrl: d.prUrl ?? '',
        note: d.reason,
        riskExpiresOn: d.riskExpiresOn ?? '',
        saveAsMemory: d.saveAsMemory ?? false,
      },
    },
  }
}
