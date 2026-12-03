/**
 * Managed-services shapes shared by the pages, the sheets and the data
 * layer. Types only: client components import them.
 */

import type { MsAreaSummary } from './areas'
import type { MsReportState } from './report-state'

export type MsRating = 'GREEN' | 'YELLOW' | 'RED'
export type MsJob = 'status' | 'log_trace' | 'security_scan'
export type MsRunKind = MsJob | 'full_report'
export type MsRunStatus = 'RUNNING' | 'COMPLETED' | 'FAILED'
export type MsFindingStatus =
  | 'OPEN'
  | 'RESOLVED'
  | 'ACCEPTED_RISK'
  | 'FALSE_POSITIVE'
  /** Flagged, never confirmed, and later runs stopped raising it. */
  | 'NOT_REPRODUCED'
  /** Being fixed; runs resolve it once they stop finding it. */
  | 'FIXED_IN_PRODUCTION'
/** What one run said about a finding: confirmed, flagged (unconfirmed) or dismissed. */
export type MsOccurrenceKind = 'FINDING' | 'FLAGGED' | 'DISMISSED'

export type MsApp = {
  projectId: string
  name: string
  repos: string[]
  /** Vercel projects (prj_…) and their team (null: a personal scope). */
  vercel: { id: string; name: string; url: string; teamId: string | null }[]
  /** Supabase projects by ref. */
  supabase: { ref: string; name: string; url: string }[]
  posthog: { id: string; name: string }[]
}

export type MsClientRow = {
  contractId: string
  name: string
  /** For our own (internal) projects: no company. */
  internal: boolean
  /** Its company is billed (a client in the portal's sense), for its icon's state dot. */
  isClient: boolean
  /** When any job last ran, and when the next run is due (null: not scheduled). */
  lastRunAt: string | null
  nextRunAt: string | null
  slug: string
  enabled: boolean
  /** Null while the contract is being set up (its schedules don't run). */
  activatedAt: string | null
  apps: MsApp[]
  /**
   * The latest completed full report: its live grade (overall and per
   * area, from findings' current statuses) and its review state.
   */
  latestReport: {
    id: string
    state: 'IN_REVIEW' | 'REVIEWED'
    rating: MsRating | null
    startedAt: string
    costUsd: string | null
    areas: MsAreaSummary[]
    /** What needs attention, most severe first. */
    attention: { job: MsJob | null; text: string }[]
  } | null
  openFindings: number
  openFlagged: number
  /** Findings marked Fixed in production, waiting for a scan to confirm. */
  fixesPending: number
}

export type MsRunJob = {
  job: MsJob
  ok: boolean
  rating?: string
  error?: string
  /** Services the job couldn't reach, e.g. ["Supabase"] (rated Yellow). */
  unreachable?: string[]
}

/** A running job's progress, as the runner reports it. */
export type MsJobProgress = {
  job: MsJob | 'coordinator'
  state: 'pending' | 'running' | 'done' | 'failed'
  /** What it is doing now, e.g. "Checking flags". */
  phase: string | null
  /** Of the current phase's parallel steps: finished, of how many. */
  done?: number
  total?: number
}

export type MsRunProgress = { jobs: MsJobProgress[]; updatedAt: string }

export type MsRunRow = {
  id: string
  kind: MsRunKind
  status: MsRunStatus
  trigger: 'MANUAL' | 'SCHEDULED'
  rating: MsRating | null
  reason: string | null
  startedAt: string
  completedAt: string | null
  costUsd: string | null
  jobs: MsRunJob[]
  /** Its areas' results (full reports); live on the latest report. */
  areas: MsAreaSummary[]
  /** A full report's review state; null for single-job runs. */
  state: MsReportState | null
  items: number
  newItems: number
  /** While running: the latest progress, and how long such runs take. */
  progress: MsRunProgress | null
  expectedMs: number | null
}

export type MsFindingRow = {
  id: string
  key: string
  job: MsJob
  /** The runner's tag; read it through msFindingArea. */
  area: string | null
  severity: string
  title: string
  status: MsFindingStatus
  latestKind: MsOccurrenceKind
  timesSeen: number
  firstSeenAt: string | null
  lastSeenAt: string | null
}

export type MsFindingDetail = MsFindingRow & {
  contractName: string
  contractSlug: string
  /** The contract's accepted-risk expiry, in days. */
  acceptedRiskDays: number
  evidence: string
  suggestedFix: string | null
  missedRuns: number
  /** The finding's version, for the sheet's save conflict check. */
  updatedAt: string
  decisionNote: string | null
  decisionPrUrl: string | null
  /** Who last set the status, and when. */
  decidedBy: string | null
  decidedAt: string | null
  /** The task made from it (Turn into task), if any. */
  task: {
    id: string
    title: string
    status: string
    projectName: string | null
  } | null
  /** Memories written about this finding (live), newest first. */
  memories: { id: string; title: string; kind: MsMemoryKind }[]
  /** The contract's projects, for the task, and the one the finding is about. */
  projects: { id: string; name: string }[]
  suggestedProjectId: string | null
  history: {
    runId: string
    runKind: MsRunKind
    startedAt: string
    kind: MsOccurrenceKind
    severity: string
    evidence: string
    verified: string | null
  }[]
}

export type MsRunDetail = {
  id: string
  contractId: string
  contractName: string
  contractSlug: string
  kind: MsRunKind
  workflowRunId: string | null
  status: MsRunStatus
  /** While running: the latest progress, and how long such runs take. */
  progress: MsRunProgress | null
  expectedMs: number | null
  trigger: 'MANUAL' | 'SCHEDULED'
  error: string | null
  rating: MsRating | null
  reason: string | null
  reportMarkdown: string | null
  /** What needs attention, most severe first (full reports). */
  attention: { job: MsJob | null; text: string }[]
  /** Coordinator follow-ups: what it asked, why, and what came back. */
  followups: {
    request: string
    why: string
    outcome?: string
    reason?: string
    rejected?: boolean
  }[]
  /** Findings from different jobs the coordinator tied together. */
  connections: { keys: string[]; why: string }[]
  startedAt: string
  completedAt: string | null
  costUsd: string | null
  /** Gateway spend by role: `{ role: { usd, requests } }`. */
  costByRole: Record<string, { usd: number; requests: number }>
  models: Record<string, string | null>
  jobs: MsRunJob[]
  items: {
    findingId: string
    key: string
    job: MsJob
    area: string | null
    kind: MsOccurrenceKind
    severity: string
    title: string
    isNew: boolean
    /** The finding's current status (for the live grade). */
    status: MsFindingStatus
  }[]
  /** A full report's review state; null for single-job runs. */
  state: MsReportState | null
  /** The latest report: graded live from findings' current statuses. */
  live: boolean
  /** Each area's grade: live on the latest report, else as it ran. */
  areas: MsAreaSummary[]
  /**
   * The latest report's review queue: every open, undecided finding on the
   * contract, including ones this run didn't report. Empty otherwise.
   */
  review: {
    id: string
    title: string
    job: MsJob
    severity: string
    latestKind: MsOccurrenceKind
    inRun: boolean
  }[]
}

export type MsMemoryKind = 'DECISION' | 'FACT' | 'ANSWER'

/** What a memory applies to; every part optional. */
export type MsMemoryScope = {
  repo?: string
  path?: string
  rule?: string
  findingKey?: string
}

export type MsMemory = {
  id: string
  kind: MsMemoryKind
  title: string
  scope: MsMemoryScope
  body: string
  /** The finding it was written about, if any. */
  finding: { id: string; title: string; job: MsJob; severity: string } | null
  pinned: boolean
  createdAt: string
  createdBy: string
}

export type MsMemoryDetail = MsMemory & {
  contractId: string
  contractName: string
}

/** A contract as the memory form's pickers need it. */
export type MsMemoryClient = {
  id: string
  name: string
  repos: string[]
  findings: { id: string; key: string; title: string }[]
}
