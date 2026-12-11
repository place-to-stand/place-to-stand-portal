import { msRunHealthOf } from './run-health'

/**
 * What a run couldn't reach, one line each, for the Setup tab. Three
 * sources, best first: the run's coverage gaps for repos it couldn't clone
 * ("not scanned: …"), the status check's "Repository not reachable: <repo>"
 * findings, then the services its areas named as unreachable (no target).
 * Pure: client components import it.
 */

export type MsReachProblem = {
  /** The repo or project; null when the run named only the service. */
  target: string | null
  service: string
  /** Short and lower case: "not reachable", "not scanned (clone failed)". */
  reason: string
}

/** The status check's finding title for a repo it couldn't read. */
const UNREACHABLE_REPO = /^Repository not reachable:\s*(.+)$/i
const NOT_SCANNED = /^not scanned\b:?\s*(.*)$/i

const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v)

/** The repo a status finding names, or null for any other title. */
export const msUnreachableRepo = (title: string) =>
  UNREACHABLE_REPO.exec(title.trim())?.[1]?.trim() || null

export function msReachProblems(run: {
  jobs: unknown
  runHealth: unknown
  /** The run's finding titles (only "Repository not reachable" ones count). */
  findingTitles: readonly string[]
}): MsReachProblem[] {
  const out: MsReachProblem[] = []
  const seen = new Set<string>()
  const add = (p: MsReachProblem) => {
    const key = (p.target ?? p.service).toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    out.push(p)
  }

  for (const gap of msRunHealthOf(run.runHealth)?.coverage?.gaps ?? []) {
    const m = NOT_SCANNED.exec(gap.reason.trim())
    if (!m) continue
    add({
      target: gap.label,
      service: 'GitHub',
      reason: m[1] ? `not scanned (${m[1]})` : 'not scanned',
    })
  }
  for (const title of run.findingTitles) {
    const repo = msUnreachableRepo(title)
    if (repo) add({ target: repo, service: 'GitHub', reason: 'not reachable' })
  }

  // A service already named through one of its targets needs no bare line.
  const named = new Set(out.map(p => p.service.toLowerCase()))
  const jobs = Array.isArray(run.jobs) ? run.jobs.filter(isObject) : []
  for (const j of jobs) {
    if (!Array.isArray(j.unreachable)) continue
    for (const s of j.unreachable) {
      if (typeof s !== 'string' || !s.trim()) continue
      if (named.has(s.trim().toLowerCase())) continue
      add({ target: null, service: s.trim(), reason: 'not reachable' })
    }
  }
  return out
}

/** One line: "acme/web: GitHub, not reachable". */
export const msReachLine = (p: MsReachProblem) =>
  p.target
    ? `${p.target}: ${p.service}, ${p.reason}`
    : `${p.service}: ${p.reason}`
