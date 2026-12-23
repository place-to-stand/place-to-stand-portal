/**
 * Managed-services shapes shared by the pages, the sheets and the data
 * layer. Types only: client components import them.
 */

import type { MsArea, MsAreaSummary } from './areas'
import type { MsReportState } from './report-state'
import type { MsCodeScan } from './run-areas'
import type { MsIncomplete, MsServiceStatus } from './run-health'

export type MsRating = 'GREEN' | 'YELLOW' | 'RED'
/** The runner jobs runs named before areas (old runs and findings). */
export type MsJob = 'status' | 'log_trace' | 'security_scan'
/**
 * A run's stored kind: full_report, its areas joined with "+" (code,
 * health+intrusion), or a job name (runs before areas). Read it through
 * run-areas.ts.
 */
export type MsRunKind = string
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

/** Where a finding was found, and a link to it (GitHub, Vercel, Supabase) when we have one. */
export type MsFoundIn = { label: string; href?: string }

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
    state: 'NEW' | 'IN_REVIEW' | 'REVIEWED'
    rating: MsRating | null
    startedAt: string
    costUsd: string | null
    areas: MsAreaSummary[]
    /** What needs attention, most severe first. */
    attention: { job: string | null; text: string }[]
  } | null
  openFindings: number
  openFlagged: number
  /** Findings marked Fixed in production, waiting for a scan to confirm. */
  fixesPending: number
}

/** One area of a run (before areas: one runner job). */
export type MsRunJob = {
  job: string
  ok: boolean
  rating?: string
  error?: string
  /** Services the job couldn't reach, e.g. ["Supabase"] (rated Yellow). */
  unreachable?: string[]
}

/** A running job's progress, as the runner reports it. */
export type MsJobProgress = {
  /** An area (before areas: a runner job), or the coordinator. */
  job: string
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
  /** The areas it ran (all three: a full report). */
  covers: MsArea[]
  codeScan: MsCodeScan | null
  status: MsRunStatus
  trigger: 'MANUAL' | 'SCHEDULED'
  rating: MsRating | null
  reason: string | null
  startedAt: string
  completedAt: string | null
  costUsd: string | null
  jobs: MsRunJob[]
  /**
   * Its areas' results (full reports): each rated as the report saved it
   * when it landed (null: none saved, e.g. failed); the latest report's
   * counts are live.
   */
  areas: MsAreaSummary[]
  /** A full report's review state; null for single-job runs. */
  state: MsReportState | null
  items: number
  newItems: number
  /** The latest report only: items waiting for a decision. Null otherwise. */
  toReview: number | null
  /**
   * Full reports: findings closed as resolved or not reproduced while this
   * was the latest report (from its start until the next report's start).
   */
  resolvedItems: number
  /** What the run didn't check: parts that didn't finish, review batches that didn't. */
  gaps: { label: string; reason: string }[]
  /** While running: the latest progress, and how long such runs take. */
  progress: MsRunProgress | null
  expectedMs: number | null
}

/**
 * The live task made from a finding (Turn into task, Make tasks): its
 * status and its first assignee. Several findings may share one task.
 */
export type MsFindingTask = {
  id: string
  /** The task's status: ON_DECK, IN_PROGRESS, BLOCKED or DONE. */
  status: string
  /** Its first assignee; null when nobody has it. */
  assignee: { userId: string; name: string | null; hasPhoto: boolean } | null
  /** How many people have it. */
  assignees: number
}

export type MsFindingRow = {
  id: string
  /** Its number within the contract, shown as #14. */
  number: number
  key: string
  /** The area that found it (before areas: the runner job). */
  job: string
  /** The runner's tag; read it through msFindingArea. */
  area: string | null
  severity: string
  title: string
  status: MsFindingStatus
  latestKind: MsOccurrenceKind
  timesSeen: number
  firstSeenAt: string | null
  lastSeenAt: string | null
  /** Its live task, if it has one: then it's being fixed, not waiting for review. */
  liveTask: MsFindingTask | null
}

export type MsFindingDetail = MsFindingRow & {
  contractName: string
  contractSlug: string
  /** The contract's accepted-risk expiry, in days. */
  acceptedRiskDays: number
  /** This finding's own accepted-risk review date (`YYYY-MM-DD`), if picked. */
  riskExpiresOn: string | null
  evidence: string
  suggestedFix: string | null
  missedRuns: number
  /** The finding's version, for the sheet's save conflict check. */
  updatedAt: string
  decisionNote: string | null
  decisionPrUrl: string | null
  /** Who last set the status, and when. */
  decidedBy: string | null
  /** The AI app that made the decision for them ("via Claude"), if any. */
  decisionAgentName: string | null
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
  /** Where it was found: the repo, or the service and its project. */
  foundIn: MsFoundIn | null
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

/** How to trace a run back (the run sheet's details). */
export type MsRunTrace = {
  /** Who started a manual run. */
  requestedBy: string | null
  /** Their sign-in, for the avatar. */
  requester: { userId: string; hasPhoto: boolean } | null
  /** The schedule slot a scheduled run filled. */
  scheduledFor: string | null
  /** The commit each repo's scan read. */
  commits: { repo: string; sha: string }[]
  /**
   * Changed-files scans, per repo: the commit it was compared against (null:
   * none) and the runner's basis ("since abc1234", "last 7 days"; null when
   * not reported). Null for full scans.
   */
  since: { repo: string; sha: string | null; basis: string | null }[] | null
  /** Deep-dive verdicts, and how many were reused from the last scan. */
  verdicts: { total: number; reused: number } | null
  /** Open findings from earlier runs this full scan re-checked; null before it. */
  rechecked: number | null
  /**
   * Runs from before scan_trace: `since` and `verdicts` are worked out from
   * the previous run, not saved with this one.
   */
  estimated: { since: boolean; verdicts: boolean }
}

export type MsRunDetail = {
  id: string
  contractId: string
  contractName: string
  contractSlug: string
  /** The contract's accepted-risk expiry, in days (the bulk decision). */
  acceptedRiskDays: number
  kind: MsRunKind
  /** The areas it ran (all three: a full report). */
  covers: MsArea[]
  codeScan: MsCodeScan | null
  workflowRunId: string | null
  status: MsRunStatus
  /** While running: the latest progress, and how long such runs take. */
  progress: MsRunProgress | null
  expectedMs: number | null
  trigger: 'MANUAL' | 'SCHEDULED'
  trace: MsRunTrace
  /** Parts of the run that didn't finish (empty when everything ran). */
  incomplete: MsIncomplete[]
  /**
   * How the run itself went (coverage, gaps, phase timings), from the runner.
   * Null for runs before it; the sheet then hides Run health and Timeline.
   */
  runHealth: MsRunHealth | null
  /** The services' status pages when it finished (empty before it). */
  services: MsServiceStatus[]
  error: string | null
  rating: MsRating | null
  reason: string | null
  reportMarkdown: string | null
  /** What needs attention, most severe first (full reports). */
  attention: { job: string | null; text: string }[]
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
    number: number
    key: string
    job: string
    area: string | null
    kind: MsOccurrenceKind
    severity: string
    title: string
    isNew: boolean
    /** The finding's current status (for the live grade). */
    status: MsFindingStatus
    liveTask: MsFindingTask | null
  }[]
  /** A full report's review state; null for single-job runs. */
  state: MsReportState | null
  /** The latest report: graded live from findings' current statuses. */
  live: boolean
  /** Each area's grade: live on the latest report, else the one it saved. */
  areas: MsAreaSummary[]
  /**
   * The latest report's review queue: every finding on the contract still
   * in the grade (Open, or Fixed in production waiting for a report),
   * including ones this run didn't report. Empty otherwise.
   */
  review: {
    id: string
    number: number
    title: string
    key: string
    job: string
    area: string | null
    severity: string
    /** Open (undecided) or Fixed in production (waiting for a report). */
    status: MsFindingStatus
    latestKind: MsOccurrenceKind
    inRun: boolean
    /** Its live task: an Open finding with one is tasked, not to review. */
    liveTask: MsFindingTask | null
    /** The project it's in, when the contract has more than one. */
    projectName: string | null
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
  /** The finding it was written about, if any (gone findings read null). */
  finding: {
    id: string
    number: number
    title: string
    job: string
    severity: string
  } | null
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

/** How a run itself went, as the runner would report it. */
export type MsRunHealth = {
  /** The code scan's reach; null when the run didn't scan code. */
  coverage: {
    files: { done: number; total: number }
    /** Review batches that didn't finish, files skipped over budget. */
    gaps: { label: string; reason: string }[]
    /** Files left out of the total because they had nothing to review. */
    notes: string[]
  } | null
  /** Each phase's span, in ms from the run's first step. */
  phases: { name: string; startMs: number; endMs: number; note?: string }[]
  /** What a troubled service cost this run, by service name. */
  serviceImpact: Record<string, string>
}
