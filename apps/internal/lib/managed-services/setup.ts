import {
  MS_SERVICE_VALUES,
  MS_SERVICES,
  MS_TOKEN_LIFETIME_DAYS,
  type MsService,
} from './services'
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
  }
  return MS_SERVICE_VALUES.filter(s => has[s])
}

export type MsServiceState =
  | 'connected'
  | 'failing'
  | 'untested'
  | 'missing'
  | 'unused'

export function msServiceState(
  connection: MsConnection | undefined,
  needed: boolean
): MsServiceState {
  if (!connection) return needed ? 'missing' : 'unused'
  if (connection.testError) return 'failing'
  return connection.testedAt ? 'connected' : 'untested'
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
    s => msServiceState(byService.get(s), true) !== 'connected'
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
          ? 'Link a repo, Vercel, Supabase or PostHog project to one of them.'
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
