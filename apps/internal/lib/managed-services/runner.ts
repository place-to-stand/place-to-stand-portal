import 'server-only'

import { serverEnv } from '@/lib/env.server'

import type { MsRunKind, MsRunProgress } from './types'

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
}

/** Starts a run; returns the runner's workflow run id. */
export async function startRunnerRun(client: RunnerClient, job: MsRunKind) {
  const body = await call('/api/run', {
    method: 'POST',
    body: JSON.stringify({ ...client, job }),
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
  error?: string
  /** While running: each job's progress, from its workflow steps. */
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
  job: MsRunKind
  model?: string
  synthModel?: string
  verifyModel?: string
  coordinatorModel?: string
  costUsd?: number
  headShas?: Record<string, string> | null
  // Single jobs.
  result?: {
    rating: string
    rating_reason: string
    report_markdown: string
    findings: RunnerItem[]
    leads?: RunnerItem[]
    unreachable?: string[]
  }
  // Full report.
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
    /** Services the job couldn't reach (the scan rates Yellow for it). */
    unreachable?: string[]
  }[]
  scanHeadShas?: Record<string, string> | null
  /** The scan's deep-dive verdicts, for the next run's history. */
  verdicts?: unknown[] | null
}

export async function getRunnerRun(workflowRunId: string) {
  return (await call(
    `/api/runs/${encodeURIComponent(workflowRunId)}`
  )) as RunnerRun
}

/**
 * Whether a run's page in the Vercel dashboard still has its data: false
 * once retention deleted it, or when the runner can't tell (including a
 * runner deployed before it could answer).
 */
export async function getRunnerRunViewable(workflowRunId: string) {
  try {
    const body = await call(
      `/api/runs/${encodeURIComponent(workflowRunId)}/viewable`
    )
    return body.viewable === true
  } catch {
    return false
  }
}
