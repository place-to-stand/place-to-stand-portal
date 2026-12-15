import {
  MS_SERVICE_VALUES,
  MS_SERVICES,
  MS_TOKEN_LIFETIME_DAYS,
  type MsService,
} from './services'
import type { MsReachProblem } from './reach'
import type { MsApp, MsRunStatus } from './types'

/**
 * Setting up a contract: which services its projects need, the state of
 * each one's token, and the checklist that ends in Activate. Pure, so the
 * Setup tab and the activate action agree.
 */

export type MsConnection = {
  service: MsService
  tokenHint: string
  tokenSavedAt: string
  testedAt: string | null
  /** Why the last test failed; null when it passed (or never ran). */
  testError: string | null
}

export type MsReviewPolicy = 'required' | 'not_required'

export type MsContractSetup = {
  contractId: string
  activatedAt: string | null
  baselineRunId: string | null
  reviewPolicy: MsReviewPolicy
  /** Days an accepted risk stays accepted before it needs review again. */
  acceptedRiskDays: number
  apps: MsApp[]
  connections: MsConnection[]
  /**
   * When each service's targets last changed: a project added to the
   * contract, or a link (repo, Vercel, Supabase, PostHog, Resend) added to one. A
   * test from before then no longer speaks for every target.
   */
  targetsChangedAt: Partial<Record<MsService, string>>
  /** What the latest completed run couldn't reach (empty when nothing). */
  reach: { runAt: string | null; problems: MsReachProblem[] }
  schedules: number
  /** The latest full report, a candidate baseline. */
  latestReport: {
    id: string
    status: MsRunStatus
    completedAt: string | null
  } | null
}

/** The services the contract's projects have something to monitor in. */
export function msNeededServices(apps: readonly MsApp[]): MsService[] {
  const has: Record<MsService, boolean> = {
    GITHUB: apps.some(a => a.repos.length),
    VERCEL: apps.some(a => a.vercel.length),
    SUPABASE: apps.some(a => a.supabase.length),
    POSTHOG: apps.some(a => a.posthog.length),
    RESEND: apps.some(a => a.resend.length),
  }
  return MS_SERVICE_VALUES.filter(s => has[s])
}

export type MsServiceState =
  | 'connected'
  | 'failing'
  | 'stale'
  | 'untested'
  | 'missing'
  | 'unused'

const time = (at: string) => Date.parse(at)

/**
 * A service's token state. `stale`: it passed, but before its targets last
 * changed (`changedAt`), so it hasn't been tried on all of them.
 */
export function msServiceState(
  connection: MsConnection | undefined,
  needed: boolean,
  changedAt?: string | null
): MsServiceState {
  if (!connection) return needed ? 'missing' : 'unused'
  if (connection.testError) return 'failing'
  if (!connection.testedAt) return 'untested'
  return changedAt && time(changedAt) > time(connection.testedAt)
    ? 'stale'
    : 'connected'
}

type Stamped = { createdAt: string; updatedAt: string }

/**
 * When each service's targets last changed, from the contract's live
 * project rows and their live links: a target counts from when both its
 * project joined the contract and the link was made (or restored). PostHog
 * projects and Resend domains live on the contract's project row, so its
 * update counts.
 */
export function msTargetsChangedAt(
  apps: readonly (Stamped & {
    projectId: string
    posthog: unknown
    resend?: unknown
  })[],
  repos: readonly (Stamped & { projectId: string })[],
  links: readonly (Stamped & { projectId: string; provider: string })[]
): Partial<Record<MsService, string>> {
  const out: Partial<Record<MsService, string>> = {}
  const bump = (service: MsService, ...at: string[]) => {
    for (const a of at) {
      const prev = out[service]
      if (!prev || time(a) > time(prev)) out[service] = a
    }
  }
  const added = new Map(apps.map(a => [a.projectId, a.createdAt]))
  for (const a of apps) {
    if (Array.isArray(a.posthog) && a.posthog.length) {
      bump('POSTHOG', a.createdAt, a.updatedAt)
    }
    if (Array.isArray(a.resend) && a.resend.length) {
      bump('RESEND', a.createdAt, a.updatedAt)
    }
  }
  const linked = (
    service: MsService,
    rows: readonly (Stamped & { projectId: string })[]
  ) => {
    for (const r of rows) {
      const joined = added.get(r.projectId)
      if (joined) bump(service, joined, r.createdAt, r.updatedAt)
    }
  }
  linked('GITHUB', repos)
  for (const s of ['VERCEL', 'SUPABASE'] as const) {
    linked(
      s,
      links.filter(l => l.provider === s)
    )
  }
  return out
}

/** Vercel teams the projects span: the runner reads one team per client. */
export const msVercelTeams = (apps: readonly MsApp[]) => [
  ...new Set(apps.flatMap(a => a.vercel.map(v => v.teamId ?? 'personal'))),
]

export type MsSetupStep = {
  key: 'projects' | 'services' | 'schedule' | 'baseline'
  label: string
  done: boolean
  /** What's left, when not done. */
  todo: string | null
}

export function msSetupSteps(setup: MsContractSetup): MsSetupStep[] {
  const needed = msNeededServices(setup.apps)
  const byService = new Map(setup.connections.map(c => [c.service, c]))
  const notReady = needed.filter(
    s =>
      msServiceState(byService.get(s), true, setup.targetsChangedAt[s]) !==
      'connected'
  )
  const teams = msVercelTeams(setup.apps)
  const report = setup.latestReport
  return [
    {
      key: 'projects',
      label: 'Projects added',
      done: setup.apps.length > 0 && needed.length > 0 && teams.length <= 1,
      todo: !setup.apps.length
        ? 'Add the projects to monitor.'
        : !needed.length
          ? 'Link a repo, Vercel, Supabase or PostHog project, or a Resend domain, to one of them.'
          : teams.length > 1
            ? 'The Vercel projects span more than one team; the runner reads one.'
            : null,
    },
    {
      key: 'services',
      label: 'Services connected and tested',
      done: needed.length > 0 && !notReady.length,
      todo: notReady.length
        ? `Connect and test ${notReady.map(s => MS_SERVICES[s].label).join(', ')}.`
        : null,
    },
    {
      key: 'schedule',
      label: 'Schedule set',
      done: setup.schedules > 0,
      todo: setup.schedules
        ? null
        : 'Add a schedule (it starts on activation).',
    },
    {
      key: 'baseline',
      label: 'Baseline report reviewed',
      done: Boolean(setup.baselineRunId),
      todo: setup.baselineRunId
        ? null
        : report?.status === 'RUNNING'
          ? 'The baseline report is running.'
          : report?.status === 'COMPLETED'
            ? 'Triage the latest full report, then mark it reviewed.'
            : 'Run a full report and triage its findings.',
    },
  ]
}

export const msCanActivate = (setup: MsContractSetup) =>
  !setup.activatedAt && msSetupSteps(setup).every(s => s.done)

const DAY_MS = 24 * 60 * 60 * 1000
/** How early "Replace soon" shows before a token's replace-by date. */
const REPLACE_SOON_DAYS = 14

/** When a token saved at `savedAt` should be replaced. */
export const msTokenReplaceBy = (savedAt: string) =>
  new Date(new Date(savedAt).getTime() + MS_TOKEN_LIFETIME_DAYS * DAY_MS)

/** Whether a token is due for replacing: `due` once past its date. */
export function msTokenDue(
  savedAt: string,
  now = new Date()
): 'ok' | 'soon' | 'due' {
  const left = msTokenReplaceBy(savedAt).getTime() - now.getTime()
  return left <= 0 ? 'due' : left <= REPLACE_SOON_DAYS * DAY_MS ? 'soon' : 'ok'
}
