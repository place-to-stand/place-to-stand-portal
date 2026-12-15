import { MS_AREA_LABELS, MS_AREA_VALUES, isMsArea, type MsArea } from './areas'

/**
 * What a run or schedule covers: areas, not jobs. All three areas is a full
 * report (the runner adds its combined report). Runs and schedules saved
 * before areas name jobs (full_report, security_scan, status, log_trace);
 * these helpers map them, so the rest of the portal only sees areas.
 * Pure: client components import it.
 */

/** The code area's scan: changed files since the last scan, or everything. */
export type MsCodeScan = 'changes' | 'full'
export const MS_CODE_SCAN_VALUES: readonly MsCodeScan[] = ['changes', 'full']
export const MS_CODE_SCAN_LABELS: Record<MsCodeScan, string> = {
  changes: 'Changed files',
  full: 'Full codebase',
}

/** What a run covers: its areas and, with code, how deep the scan goes. */
export type MsSelection = { areas: MsArea[]; codeScan: MsCodeScan }

/** The jobs runs named before areas, and the areas each covered. */
const LEGACY_KINDS: Record<string, readonly MsArea[]> = {
  full_report: MS_AREA_VALUES,
  security_scan: ['code'],
  status: ['code'],
  log_trace: ['intrusion', 'health'],
}

/** Areas in their usual order, without repeats. */
export const msSortAreas = (areas: readonly string[]): MsArea[] =>
  MS_AREA_VALUES.filter(a => areas.includes(a))

export const msIsFullReport = (areas: readonly string[]) =>
  MS_AREA_VALUES.every(a => areas.includes(a))

/** A run's stored kind: full_report, or its areas joined with "+". */
export const msRunKindOf = (areas: readonly MsArea[]) =>
  msIsFullReport(areas) ? 'full_report' : [...areas].sort().join('+')

/** The areas a stored kind covers (a job name before areas, or areas). */
export function msAreasOfKind(kind: string): MsArea[] {
  if (kind in LEGACY_KINDS) return [...LEGACY_KINDS[kind]]
  return msSortAreas(kind.split('+').filter(isMsArea))
}

/** A run's areas: its own column, or read from its kind (older runs). */
export const msRunAreas = (run: { kind: string; areas?: string[] | null }) =>
  run.areas?.length ? msSortAreas(run.areas) : msAreasOfKind(run.kind)

/**
 * A schedule's selection from its stored kinds. Schedules from before areas
 * hold job names: a status check without a scan becomes a code check of the
 * changed files only, so a daily status schedule doesn't turn into a daily
 * full scan.
 */
export function msScheduleSelection(
  kinds: readonly string[],
  codeScan: string
): MsSelection {
  const legacy = kinds.some(k => k in LEGACY_KINDS)
  const areas = msSortAreas(kinds.flatMap(k => msAreasOfKind(k)))
  if (!legacy) {
    return { areas, codeScan: codeScan === 'changes' ? 'changes' : 'full' }
  }
  const scans = kinds.includes('security_scan') || kinds.includes('full_report')
  return { areas, codeScan: scans ? 'full' : 'changes' }
}

/** "Full report", or the areas: "Code", "Intrusion + Health". */
export const msAreasLabel = (areas: readonly MsArea[]) =>
  msIsFullReport(areas)
    ? 'Full report'
    : msSortAreas(areas)
        .map(a => MS_AREA_LABELS[a])
        .join(' + ')

/** e.g. "Code (changed files)"; the scan depth only when code runs. */
export const msSelectionLabel = ({ areas, codeScan }: MsSelection) =>
  areas.includes('code') && codeScan === 'changes'
    ? `${msAreasLabel(areas)} (changed files)`
    : msAreasLabel(areas)

/** Labels for the jobs runs and findings named before areas. */
const LEGACY_LABELS: Record<string, string> = {
  full_report: 'Full report',
  security_scan: 'Security scan',
  status: 'Status',
  log_trace: 'Health & intrusion',
}

/** A run's name from its stored kind (and scan depth, when known). */
export function msRunKindLabel(kind: string, codeScan?: string | null) {
  if (kind !== 'full_report' && kind in LEGACY_LABELS)
    return LEGACY_LABELS[kind]
  const areas = msAreasOfKind(kind)
  return msSelectionLabel({
    areas,
    codeScan: codeScan === 'changes' ? 'changes' : 'full',
  })
}

/** What found a finding: the system its key names. */
export type MsSource =
  | 'scan'
  | 'status'
  | 'vercel'
  | 'supabase'
  | 'posthog'
  | 'resend'
export const MS_SOURCE_VALUES: readonly MsSource[] = [
  'scan',
  'status',
  'vercel',
  'supabase',
  'posthog',
  'resend',
]
export const MS_SOURCE_LABELS: Record<MsSource, string> = {
  scan: 'Code scan',
  status: 'GitHub activity',
  vercel: 'Vercel',
  supabase: 'Supabase',
  posthog: 'PostHog',
  resend: 'Resend',
}

const isSource = (v: string): v is MsSource =>
  (MS_SOURCE_VALUES as readonly string[]).includes(v)

/** A finding's source, from its key (e.g. "scan:owner/repo:rule" → scan). */
export function msSourceOf(key: string): MsSource | null {
  const prefix = key.split(':')[0]
  return isSource(prefix) ? prefix : null
}

export const msSourceLabel = (key: string) => {
  const source = msSourceOf(key)
  return source ? MS_SOURCE_LABELS[source] : 'Unknown'
}

/**
 * One area of a run as the runner reports it in `jobs`: whether it
 * completed, which finding sources it read in full and, for code, the scan
 * depth. Runs before areas name a job instead.
 */
export type MsRunCoverageJob = {
  job: string
  ok: boolean
  sources?: string[]
  scanMode?: string | null
}

/** What a run could have seen again, by area. */
export type MsCoverage = {
  area: MsArea
  /** Sources read in full; null: every source of the area. */
  sources: MsSource[] | null
  /** The code scan only re-read changed files. */
  changedFilesOnly: boolean
}

const LEGACY_JOB_SOURCES: Record<string, MsSource[]> = {
  security_scan: ['scan'],
  status: ['status'],
  log_trace: ['vercel', 'supabase', 'posthog'],
}

/** The areas (and sources) a run's completed jobs covered. */
export function msRunCoverage(jobs: readonly MsRunCoverageJob[]): MsCoverage[] {
  const out = new Map<MsArea, MsCoverage>()
  for (const j of jobs) {
    if (!j.ok) continue
    if (isMsArea(j.job)) {
      out.set(j.job, {
        area: j.job,
        sources: j.sources ? j.sources.filter(isSource) : null,
        changedFilesOnly: j.job === 'code' && j.scanMode === 'changes',
      })
      continue
    }
    // Runs before areas: the job's areas, its own sources only. The log
    // trace also raised the code area's deploy and access changes.
    const sources = LEGACY_JOB_SOURCES[j.job] ?? []
    const areas =
      j.job === 'log_trace' ? MS_AREA_VALUES : (LEGACY_KINDS[j.job] ?? [])
    for (const area of areas) {
      const had = out.get(area)
      out.set(area, {
        area,
        sources: [...new Set([...(had?.sources ?? []), ...sources])],
        changedFilesOnly: false,
      })
    }
  }
  return [...out.values()]
}

/**
 * Whether a run covered a finding: it ran the finding's area and read its
 * source. A changed-files scan didn't re-read every file, so scan findings
 * a model judged (not facts like advisories) aren't covered by it.
 */
export function msCoversFinding(
  coverage: readonly MsCoverage[],
  finding: { area: MsArea; key: string; scanFact: boolean }
) {
  const c = coverage.find(x => x.area === finding.area)
  if (!c) return false
  const source = msSourceOf(finding.key)
  if (c.sources && (!source || !c.sources.includes(source))) return false
  if (c.changedFilesOnly && source === 'scan' && !finding.scanFact) return false
  return true
}
