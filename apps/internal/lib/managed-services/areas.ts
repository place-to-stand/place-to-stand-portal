import { MS_GRADED_STATUSES, MS_RATING_VALUES } from './constants'
import type { MsFindingStatus, MsOccurrenceKind, MsRating } from './types'
import { msAwaitsReview } from './finding-tasked'

/**
 * What a report covers and is rated on: three questions. Runs and schedules
 * pick areas; all three is a full report (see run-areas.ts).
 *
 * The runner tags each finding with its area (and, since areas, names the
 * area as its job). Findings recorded before it did are sorted here from
 * their runner job and key, by the same rules.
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
  job: string
  key: string
  area?: string | null
}): MsArea {
  if (isMsArea(area)) return area
  if (isMsArea(job)) return job
  if (job !== 'log_trace') return 'code'
  if (INTRUSION_KEY.test(key)) return 'intrusion'
  if (CHANGE_KEY.test(key)) return 'code'
  return 'health'
}

/**
 * Which of a run's jobs report on an area (whether it ran at all): the area
 * itself, or the runner jobs that covered it before areas.
 */
const AREA_JOBS: Record<MsArea, readonly string[]> = {
  code: ['code', 'security_scan', 'status', 'log_trace'],
  intrusion: ['intrusion', 'log_trace'],
  health: ['health', 'log_trace'],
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
  /** Services the area couldn't reach, which makes it Yellow. */
  unreachable: string[]
  /**
   * Live only: the area's undecided findings (Open, confirmed or flagged),
   * from any report: what the review lists show. `findings` and `flagged`
   * also count Fixed in production, since those still grade.
   */
  toReview?: number
  /**
   * The latest report's own counts: what this report found, decided or not.
   * Its `findings` and `flagged` are what grades now, from any report.
   */
  inRun?: { findings: number; flagged: number }
}

export type MsAreaItem = {
  job: string
  key: string
  area: string | null
  kind: MsOccurrenceKind
  severity: string
  /** The finding's current status (for the live grade). */
  status?: MsFindingStatus
  /** It has a live task: being fixed, so not to review. */
  tasked?: boolean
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
 * decision changes it at once. Only Open and Fixed in production findings
 * count, each rated by the runner's rules; an area that couldn't reach a
 * service is still Yellow. Otherwise (a stale report) as the run rated it.
 * Runs before areas rated jobs, not areas: their scan and status ratings
 * count toward code, and log signals are rated from their findings.
 */
export function msAreaSummaries(
  jobs: readonly {
    job: string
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
    // The ratings that stand beside the findings: the area's own (before
    // areas, code's scan and status jobs). Live, only what they couldn't
    // reach.
    const rated = done.filter(j =>
      isMsArea(j.job)
        ? j.job === area
        : area === 'code' && j.job !== 'log_trace'
    )
    const unreachable = [...new Set(rated.flatMap(j => j.unreachable ?? []))]
    const jobRatings: MsRating[] = live
      ? unreachable.length
        ? ['YELLOW']
        : []
      : rated.flatMap(j => msRating(j.rating) ?? [])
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
      ...(live
        ? {
            toReview: inArea.filter(
              i =>
                i.status !== undefined &&
                msAwaitsReview({ ...i, status: i.status })
            ).length,
          }
        : {}),
    }
  })
}

/**
 * A report's areas: live (graded and counted from what's open now) for the
 * latest report, with its own counts kept in `inRun`; otherwise as it ran.
 */
export function msReportAreas(
  jobs: Parameters<typeof msAreaSummaries>[0],
  own: readonly MsAreaItem[],
  liveItems: readonly MsAreaItem[] | null
): MsAreaSummary[] {
  const mine = msAreaSummaries(jobs, own)
  if (!liveItems) return mine
  return msAreaSummaries(jobs, liveItems, { live: true }).map((a, i) => ({
    ...a,
    inRun: { findings: mine[i].findings, flagged: mine[i].flagged },
  }))
}

/** One area's review counts, as the latest report's two lists split them. */
export type MsAreaReview = {
  /** Findings still in the grade that this report found. */
  thisReport: number
  /** Findings still in the grade only earlier reports found. */
  earlier: number
}

/**
 * The latest report's review queue (every finding still in the grade)
 * counted by area, split as its lists are (this report / earlier reports),
 * so the area counts and the lists below them always add up.
 */
export function msReviewByArea(
  review: readonly {
    job: string
    key: string
    area: string | null
    inRun: boolean
  }[]
): Record<MsArea, MsAreaReview> {
  const out = Object.fromEntries(
    MS_AREA_VALUES.map(a => [a, { thisReport: 0, earlier: 0 }])
  ) as Record<MsArea, MsAreaReview>
  for (const f of review) {
    out[msFindingArea(f)][f.inRun ? 'thisReport' : 'earlier'] += 1
  }
  return out
}
