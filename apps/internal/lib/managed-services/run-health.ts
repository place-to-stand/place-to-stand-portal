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
