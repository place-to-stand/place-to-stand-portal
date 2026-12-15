import 'server-only'

import { BadRequestError, NotFoundError } from '@/lib/errors/http'
import { and, eq, isNull } from 'drizzle-orm'

import {
  currentActivityAgent,
  currentAgentName,
} from '@/lib/activity/agent-context'
import type { DbTx } from '@/lib/db'
import { managedServiceFindings, managedServiceMemories } from '@/lib/db/schema'
import { MS_RUN_SET_STATUSES } from '@/lib/managed-services/constants'
import { decisionMemory } from '@/lib/managed-services/decision-memory'
import type { FindingDecisionValues } from '@/lib/managed-services/finding-decision-form'
import type { MsFindingStatus } from '@/lib/managed-services/types'
import { updateFindingDecision } from '@/lib/queries/managed-services'
import {
  lockForSave,
  readSavedVersion,
} from '@/lib/sheets/save-conflict/server'

/**
 * The reason as a memory, scoped to the finding and its repo. Skipped when
 * the finding already has a memory with the same text (a repeat save).
 */
async function saveDecisionMemory(
  tx: DbTx,
  findingId: string,
  status: MsFindingStatus,
  reason: string,
  userId: string
) {
  const [finding] = await tx
    .select({
      configId: managedServiceFindings.configId,
      key: managedServiceFindings.key,
      title: managedServiceFindings.title,
    })
    .from(managedServiceFindings)
    .where(eq(managedServiceFindings.id, findingId))
  if (!finding) return
  const [same] = await tx
    .select({ id: managedServiceMemories.id })
    .from(managedServiceMemories)
    .where(
      and(
        eq(managedServiceMemories.findingId, findingId),
        eq(managedServiceMemories.body, reason),
        isNull(managedServiceMemories.deletedAt)
      )
    )
    .limit(1)
  if (same) return
  const memory = decisionMemory(finding, status, reason)
  await tx.insert(managedServiceMemories).values({
    configId: finding.configId,
    kind: 'DECISION',
    findingId,
    createdBy: userId,
    ...memory,
  })
}

/**
 * The AI app making this decision for its person (an MCP tool call), shown
 * as "via {name}": "MCP" when the app's name couldn't be read. Null when the
 * person decides in the portal.
 */
const decisionAgentName = () =>
  currentActivityAgent() ? (currentAgentName() ?? 'MCP') : null

/**
 * Writes a person's decision on one finding inside the caller's
 * transaction: its status, PR, note and review date, plus the reason as a
 * memory when asked. The finding sheet's Save and the bulk decision both
 * run it, so both follow the same rules. Throws (rolling the transaction
 * back) when the finding is gone, or when it would pick a status only runs
 * set; a stale `expectedUpdatedAt` throws `SaveConflictError`.
 * `keepPr` keeps the finding's PR when the decision gives none (the MCP
 * tools); the portal's sheet and bulk bar send the PR they show.
 */
export async function applyFindingDecision(
  tx: DbTx,
  {
    id,
    values,
    userId,
    expectedUpdatedAt,
    keepPr = false,
  }: {
    id: string
    values: FindingDecisionValues
    userId: string
    expectedUpdatedAt?: string
    keepPr?: boolean
  }
): Promise<string | null> {
  const { status, note, riskExpiresOn, saveAsMemory } = values
  const found = await lockForSave(
    tx,
    managedServiceFindings,
    id,
    expectedUpdatedAt
  )
  if (!found) throw new NotFoundError('This finding no longer exists.')
  const [current] = await tx
    .select({
      status: managedServiceFindings.status,
      prUrl: managedServiceFindings.decisionPrUrl,
    })
    .from(managedServiceFindings)
    .where(eq(managedServiceFindings.id, id))
  // Only runs set Resolved and Not reproduced; a person can keep one, not
  // choose it.
  if (MS_RUN_SET_STATUSES.includes(status)) {
    if (current?.status !== status) {
      throw new BadRequestError(
        'Choose open, fixed in production, accepted risk or false positive.'
      )
    }
  }
  if (
    saveAsMemory &&
    note &&
    (status === 'ACCEPTED_RISK' || status === 'FALSE_POSITIVE')
  ) {
    await saveDecisionMemory(tx, id, status, note, userId)
  }
  const prUrl = values.prUrl || (keepPr ? (current?.prUrl ?? '') : '')
  const decided = status !== 'OPEN' || Boolean(prUrl || note)
  await updateFindingDecision(tx, id, {
    status,
    decisionPrUrl: prUrl || null,
    decisionNote: note || null,
    decidedBy: decided ? userId : null,
    decisionAgentName: decided ? decisionAgentName() : null,
    riskExpiresOn:
      status === 'ACCEPTED_RISK' && riskExpiresOn ? riskExpiresOn : null,
  })
  return readSavedVersion(tx, managedServiceFindings, id)
}
