import { MS_GRADED_STATUSES, MS_RATING_VALUES } from './constants'
import type {
  MsFindingStatus,
  MsJob,
  MsOccurrenceKind,
  MsRating,
} from './types'

/**
 * What a report is rated on: three questions, independent of which runner
 * job found what.
 *
 * The runner tags each finding with its area. Findings recorded before it
 * did are sorted here from their job and key, by the same rules.
 */
export type MsArea = 'code' | 'intrusion' | 'health'

export const MS_AREA_VALUES: readonly MsArea[] = ['code', 'intrusion', 'health']

export const MS_AREA_LABELS: Record<MsArea, string> = {
  code: 'Code',
  intrusion: 'Intrusion',
  health: 'Health',
}

/** Log signals about someone getting in. */
const INTRUSION_KEY =
  /:(attack|failed-sign-ins|probe-paths|auth-denied|service-role-from-browser|pg-permission-denied)$/
/** Log signals about who changed what: kept with the code checks. */
const CHANGE_KEY = /:(new-deployer:|team-change:|unattributed-ddl$)/

export const isMsArea = (v: unknown): v is MsArea =>
  (MS_AREA_VALUES as readonly unknown[]).includes(v)

/** Which area a finding belongs to: the runner's tag, else its rules. */
export function msFindingArea({
  job,
  key,
  area,
}: {
  job: MsJob
  key: string
  area?: string | null
}): MsArea {
  if (isMsArea(area)) return area
  if (job !== 'log_trace') return 'code'
  if (INTRUSION_KEY.test(key)) return 'intrusion'
  if (CHANGE_KEY.test(key)) return 'code'
  return 'health'
}

/** Which jobs report on an area (whether it ran at all). */
const AREA_JOBS: Record<MsArea, readonly MsJob[]> = {
  code: ['security_scan', 'status', 'log_trace'],
  intrusion: ['log_trace'],
  health: ['log_trace'],
}

/** A runner rating ("red") as the portal's ("RED"); null if unrated. */
export function msRating(raw: string | null | undefined): MsRating | null {
  const upper = raw?.toUpperCase()
  return upper && (MS_RATING_VALUES as readonly string[]).includes(upper)
    ? (upper as MsRating)
    : null
}

/** A confirmed finding's severity as a rating, as the runner rates jobs. */
const severityRating = (severity: string): MsRating =>
  /^(red|critical|high)$/i.test(severity) ? 'RED' : 'YELLOW'

const worst = (ratings: MsRating[]) =>
  MS_RATING_VALUES.find(r => ratings.includes(r)) ?? null

export type MsAreaSummary = {
  area: MsArea
  /** Whether any job reporting on the area ran. */
  ran: boolean
  /** Whether any of them completed (a rating is only from those that did). */
  ok: boolean
  rating: MsRating | null
  findings: number
  flagged: number
  /** Services a job couldn't reach, which makes the area Yellow. */
  unreachable: string[]
}

export type MsAreaItem = {
  job: MsJob
  key: string
  area: string | null
  kind: MsOccurrenceKind
  severity: string
  /** The finding's current status (for the live grade). */
  status?: MsFindingStatus
}

/** A severity as a rating, by the runner's rules (low is Green). */
const liveSeverityRating = (severity: string): MsRating =>
  /^(red|critical|high)$/i.test(severity)
    ? 'RED'
    : /^low$/i.test(severity)
      ? 'GREEN'
      : 'YELLOW'

/**
 * A report's three areas, from its jobs' results and its findings.
 *
 * Live (the latest report): graded from findings' current statuses, so a
 * decision changes it at once. Only Open and Fixed in production findings count,
 * each rated by the runner's rules; a job that couldn't reach a service
 * still makes its area Yellow. Otherwise (an archived report) as the run
 * rated it.
 */
export function msAreaSummaries(
  jobs: readonly {
    job: MsJob
    ok: boolean
    rating?: string | null
    unreachable?: string[]
  }[],
  items: readonly MsAreaItem[],
  { live = false }: { live?: boolean } = {}
): MsAreaSummary[] {
  return MS_AREA_VALUES.map(area => {
    const mine = jobs.filter(j => AREA_JOBS[area].includes(j.job))
    const done = mine.filter(j => j.ok)
    const inArea = items.filter(
      i =>
        msFindingArea(i) === area &&
        (!live || !i.status || MS_GRADED_STATUSES.includes(i.status))
    )
    const confirmed = inArea.filter(i => i.kind === 'FINDING')
    // Code's scan and status checks: live, only what they couldn't reach;
    // archived, their own job ratings. Log signals are rated from their
    // findings, as the runner rates a job.
    const codeJobs =
      area === 'code' ? done.filter(j => j.job !== 'log_trace') : []
    const unreachable = [...new Set(codeJobs.flatMap(j => j.unreachable ?? []))]
    const jobRatings: MsRating[] = live
      ? unreachable.length
        ? ['YELLOW']
        : []
      : codeJobs.flatMap(j => msRating(j.rating) ?? [])
    const rate = live ? liveSeverityRating : severityRating
    const rating = done.length
      ? (worst([...jobRatings, ...confirmed.map(i => rate(i.severity))]) ??
        'GREEN')
      : null
    return {
      area,
      ran: mine.length > 0,
      ok: done.length > 0,
      rating,
      findings: confirmed.length,
      flagged: inArea.filter(i => i.kind === 'FLAGGED').length,
      unreachable,
    }
  })
}
