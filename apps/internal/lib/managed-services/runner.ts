import 'server-only'

import { serverEnv } from '@/lib/env.server'

import type { MsIncomplete, MsServiceStatus } from './run-health'
import type { MsArea } from './areas'
import type { MsSelection } from './run-areas'
import type { MsRunProgress } from './types'

/**
 * The managed-services runner's API (pts-managed-services): start a run,
 * read one back. The runner keeps no portal state; the portal records the
 * run and imports its result when it finishes.
 */

export class RunnerError extends Error {}

/** Whether the portal knows where the runner is and how to call it. */
export const runnerConfigured = () =>
  Boolean(
    serverEnv.MANAGED_SERVICES_RUNNER_URL &&
    serverEnv.MANAGED_SERVICES_RUN_SECRET
  )

function runnerConfig() {
  const url = serverEnv.MANAGED_SERVICES_RUNNER_URL
  const secret = serverEnv.MANAGED_SERVICES_RUN_SECRET
  if (!url || !secret) {
    throw new RunnerError(
      'The runner isn’t configured (MANAGED_SERVICES_RUNNER_URL, MANAGED_SERVICES_RUN_SECRET).'
    )
  }
  return { url: url.replace(/\/$/, ''), secret }
}

async function call(path: string, init?: RequestInit) {
  const { url, secret } = runnerConfig()
  const res = await fetch(`${url}${path}`, {
    ...init,
    headers: {
      ...init?.headers,
      Authorization: `Bearer ${secret}`,
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(30_000),
  })
  const body = (await res.json().catch(() => null)) as Record<
    string,
    unknown
  > | null
  if (!res.ok) {
    const reason = typeof body?.error === 'string' ? body.error : res.statusText
    throw new RunnerError(`Runner ${res.status}: ${reason}`)
  }
  return body ?? {}
}

/**
 * Who a run is for: the client's runner key and, for a contract with
 * connected services, its profile and sealed tokens (see seal.ts).
 */
export type RunnerClient = {
  client: string
  profile?: Record<string, unknown>
  sealed?: string
  /** What earlier runs and the team decided (see runner-request.ts). */
  history?: RunnerHistory
}

/**
 * Sent with each run: the keys a person accepted or marked a false positive
 * (the runner leaves them out of ratings; its models only see a count), the
 * contract's memories (context for its models) and the last scan's verdicts
 * (reused when nothing they read changed).
 */
export type RunnerHistory = {
  decided: { key: string; status: 'ACCEPTED_RISK' | 'FALSE_POSITIVE' }[]
  memories: {
    kind: string
    title: string
    body: string
    scope: Record<string, string>
  }[]
  verdicts: unknown[]
  /**
   * Open (and fixed-in-production) scan findings a model judged, so a full
   * scan re-checks each one even when its reviewers don't raise it again.
   */
  open: {
    key: string
    severity: string
    title: string
    evidence: string
    suggested_fix: string
    files: string[]
  }[]
}

/**
 * Starts a run over some areas; returns the runner's workflow run id. With
 * code, `since` (the last scan's commit per repo) lets a changed-files scan
 * read only what changed.
 */
export async function startRunnerRun(
  client: RunnerClient,
  selection: MsSelection,
  since?: Record<string, string> | null
) {
  const code = selection.areas.includes('code')
  const body = await call('/api/run', {
    method: 'POST',
    body: JSON.stringify({
      ...client,
      areas: selection.areas,
      ...(code ? { scanMode: selection.codeScan } : {}),
      ...(code && selection.codeScan === 'changes' && since ? { since } : {}),
    }),
  })
  if (typeof body.runId !== 'string') {
    throw new RunnerError('The runner didn’t return a run id.')
  }
  return body.runId
}

/** A run as the runner reports it (see its GET /api/runs/:id). */
export type RunnerRun = {
  runId: string
  status: string
  createdAt?: string
  completedAt?: string
  output?: RunnerOutput
  cost?: unknown
  /** Once completed: coverage, service impact and phase timings. */
  runHealth?: unknown
  error?: string
  /** While running: each area's progress, from its workflow steps. */
  progress?: MsRunProgress
}

export type RunnerItem = {
  key: string
  job?: string
  /** code | intrusion | health. */
  area?: string
  severity: string
  title: string
  evidence: string
  suggested_fix?: string | null
  verified?: string | null
  related_keys?: string[]
  /** Grouped scan findings: every file behind it. */
  files?: string[]
}

export type RunnerOutput = {
  /** full_report, the areas joined with "+", or (before areas) a job. */
  job: string
  areas?: MsArea[]
  scanMode?: string | null
  model?: string
  synthModel?: string
  verifyModel?: string
  coordinatorModel?: string
  costUsd?: number
  headShas?: Record<string, string> | null
  // Single jobs (runs before areas).
  result?: {
    rating: string
    rating_reason: string
    report_markdown: string
    findings: RunnerItem[]
    leads?: RunnerItem[]
    unreachable?: string[]
  }
  // Every report since areas (and full reports before).
  overall_rating?: string
  overall_reason?: string
  report_markdown?: string
  findings?: RunnerItem[]
  leads?: RunnerItem[]
  connections?: { keys: string[]; why: string }[]
  followups?: { request: string; why: string; outcome: string }[]
  followupsRejected?: { request: string; reason: string }[]
  jobs?: {
    job: string
    ok: boolean
    error?: string
    rating?: string
    /** Services the area couldn't reach (it rates Yellow for it). */
    unreachable?: string[]
    /** Finding sources it read in full (scan, status, vercel, …). */
    sources?: string[]
    /** Code: the scan's depth. */
    scanMode?: string | null
    /** What didn't finish in this area, in plain words. */
    incomplete?: MsIncomplete[]
  }[]
  scanHeadShas?: Record<string, string> | null
  /** What the code scan actually did (see managed_service_runs.scan_trace). */
  scanTrace?: {
    mode?: string
    /** Each repo's comparison basis: "since abc1234", "last 7 days"; null: full. */
    basis?: Record<string, string | null>
    deepDives?: number
    deepDivesReused?: number
    /** Open findings from earlier runs re-checked this run. */
    rechecked?: number
  } | null
  /** The services' public status pages when the run finished. */
  serviceStatus?: MsServiceStatus[] | null
  /** The scan's deep-dive verdicts, for the next run's history. */
  verdicts?: unknown[] | null
}

/** A run; `areas` tells the runner what to report progress on. */
export async function getRunnerRun(
  workflowRunId: string,
  areas?: readonly MsArea[]
) {
  const query = areas?.length ? `?areas=${areas.join(',')}` : ''
  return (await call(
    `/api/runs/${encodeURIComponent(workflowRunId)}${query}`
  )) as RunnerRun
}

/** Asks the runner to cancel a run that hasn't finished. */
export async function cancelRunnerRun(workflowRunId: string, reason: string) {
  await call(`/api/runs/${encodeURIComponent(workflowRunId)}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  })
}

/**
 * Whether a run's page in the Vercel dashboard still has its data: false
 * only once the runner reports retention deleted it (`expiredAt`). When the
 * runner can't tell (it answers `viewable: false` with no `expiredAt` when
 * its own lookup fails, or it's unreachable or too old to answer), assume
 * the page is there; msWorkflowRunUrl's age check covers old runs.
 */
export async function getRunnerRunViewable(workflowRunId: string) {
  try {
    const body = await call(
      `/api/runs/${encodeURIComponent(workflowRunId)}/viewable`
    )
    return body.viewable === true || !body.expiredAt
  } catch {
    return true
  }
}
