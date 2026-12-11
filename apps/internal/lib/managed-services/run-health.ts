import type { MsRunHealth } from './types'

/**
 * How healthy a run itself was: the parts that didn't finish, and the status
 * pages of the services it relies on when it ran. Both come from the runner;
 * these helpers read them from a run's stored JSON. Pure: client components
 * import it.
 */

/** A part of a run that didn't finish (see the runner's src/jobs/incomplete.ts). */
export type MsIncomplete = {
  area: string
  part: string
  /** The check's name: "Code scan", "GitHub activity", "Health". */
  label: string
  /** A short phrase: "AI answer unreadable", "Timed out". */
  reason: string
  /** It ran, but not all of it. */
  partial: boolean
  /** What a partial run left out: "summary", "shipped list". */
  skipped: string[]
  /** Its earlier findings stay open this run. */
  keepsOpen: boolean
  /** The raw error, when it failed with one. */
  detail: string
}

export type MsServiceState = 'operational' | 'degraded' | 'outage' | 'unknown'

/** A service's public status page when the run finished. */
export type MsServiceStatus = {
  service: string
  state: MsServiceState
  description: string
  issues: string[]
  url: string
}

const STATES: readonly MsServiceState[] = [
  'operational',
  'degraded',
  'outage',
  'unknown',
]

const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v)

const text = (v: unknown) => (typeof v === 'string' ? v : '')

/** Every part that didn't finish, from a run's stored `jobs`. */
export function msIncompleteOf(jobs: unknown): MsIncomplete[] {
  if (!Array.isArray(jobs)) return []
  return jobs.flatMap(j =>
    isObject(j) && Array.isArray(j.incomplete)
      ? j.incomplete.filter(isObject).map(x => {
          const partial = x.partial === true
          return {
            area: text(x.area),
            part: text(x.part),
            // Runs before short labels named the area too ("Code: Code scan").
            label:
              text(x.label).replace(/^Code: /, '') || text(x.part) || 'A check',
            reason: text(x.reason) || 'Failed',
            partial,
            skipped: Array.isArray(x.skipped)
              ? x.skipped.map(text).filter(Boolean)
              : [],
            keepsOpen:
              typeof x.keepsOpen === 'boolean' ? x.keepsOpen : !partial,
            detail: text(x.detail),
          }
        })
      : []
  )
}

/** The services' status, from a run's stored `service_status`. */
export function msServiceStatusOf(value: unknown): MsServiceStatus[] {
  if (!Array.isArray(value)) return []
  return value.filter(isObject).map(s => ({
    service: text(s.service) || 'A service',
    state: STATES.includes(s.state as MsServiceState)
      ? (s.state as MsServiceState)
      : 'unknown',
    description: text(s.description),
    issues: Array.isArray(s.issues) ? s.issues.map(text).filter(Boolean) : [],
    url: text(s.url),
  }))
}

export const MS_SERVICE_STATE_LABELS: Record<MsServiceState, string> = {
  operational: 'Normal',
  degraded: 'Degraded',
  outage: 'Outage',
  unknown: 'Unknown',
}

const num = (v: unknown) =>
  typeof v === 'number' && Number.isFinite(v) ? v : 0

/**
 * The repos a run couldn't scan at all (the runner's clone failed), from
 * its coverage gaps: "not scanned: …".
 */
export function msUnscannedRepos(health: MsRunHealth | null): string[] {
  return (health?.coverage?.gaps ?? [])
    .filter(g => g.reason.startsWith('not scanned'))
    .map(g => g.label)
}

/**
 * Under a report's area cards, for an area whose services couldn't all be
 * reached: what wasn't checked, without restating its rating (findings can
 * make it worse than the Yellow this alone gives).
 */
export function msUnreachableNote(
  area: { area: string; unreachable: string[] },
  label: string,
  unscanned: string[]
) {
  const repos =
    area.area === 'code' && area.unreachable.includes('GitHub') ? unscanned : []
  return repos.length
    ? `${label}: GitHub couldn’t reach ${repos.join(', ')}, so ${repos.length === 1 ? 'it wasn’t' : 'they weren’t'} scanned.`
    : `${label}: ${area.unreachable.join(' and ')} couldn’t be reached, so part of it wasn’t checked.`
}

/** How a run itself went, from its stored `run_health`; null when absent. */
export function msRunHealthOf(value: unknown): MsRunHealth | null {
  if (!isObject(value)) return null
  const c = isObject(value.coverage) ? value.coverage : null
  const files = c && isObject(c.files) ? c.files : null
  const impact = isObject(value.serviceImpact) ? value.serviceImpact : {}
  return {
    coverage: c
      ? {
          files: { done: num(files?.done), total: num(files?.total) },
          gaps: Array.isArray(c.gaps)
            ? c.gaps.filter(isObject).map(g => ({
                label: text(g.label) || 'A review batch',
                reason: text(g.reason) || 'Failed',
              }))
            : [],
          notes: Array.isArray(c.notes)
            ? c.notes.map(text).filter(Boolean)
            : [],
        }
      : null,
    phases: Array.isArray(value.phases)
      ? value.phases.filter(isObject).map(p => ({
          name: text(p.name),
          startMs: num(p.startMs),
          endMs: num(p.endMs),
          ...(text(p.note) ? { note: text(p.note) } : {}),
        }))
      : [],
    serviceImpact: Object.fromEntries(
      Object.entries(impact).flatMap(([k, v]) =>
        text(v) ? [[k, text(v)]] : []
      )
    ),
  }
}

/**
 * What a run didn't check, for the reports table: parts that didn't finish
 * and code review batches that didn't, each with a short reason.
 */
export function msRunGaps(jobs: unknown, runHealth: unknown) {
  return [
    ...msIncompleteOf(jobs).map(x => ({
      label: x.label,
      reason: `${x.partial ? 'partial' : 'didn’t run'} (${x.reason})`,
    })),
    ...(msRunHealthOf(runHealth)?.coverage?.gaps ?? []),
  ]
}
