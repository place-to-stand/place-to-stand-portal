import {
  MS_AREA_VALUES,
  isMsArea,
  msFindingArea,
  msGradeArea,
  msInGrade,
  msRating,
  type MsArea,
  type MsAreaItem,
  type MsAreaJob,
  type MsAreaSummary,
} from './areas'
import type { MsRating } from './types'

/** One area's grade as a report saved it (managed_service_runs.area_grades). */
export type MsAreaGrade = {
  area: MsArea
  /** Null: no job reporting on the area completed. */
  rating: MsRating | null
  /** The findings that counted toward it (confirmed, still in the grade). */
  findingIds: string[]
  /** The runner's own rating for the area, kept for reference. */
  runnerRating: MsRating | null
  /** Services the area couldn't reach (they make it Yellow). */
  unreachable: string[]
}

/**
 * A report's grades, saved once: `ingest` when its results landed, or
 * `backfill` for reports from before (scripts/backfill-ms-area-grades.ts),
 * rebuilt from findings as they stood then.
 */
export type MsSavedGrades = {
  source: 'ingest' | 'backfill'
  gradedAt: string
  areas: MsAreaGrade[]
}

/**
 * A run's grades from its jobs and the contract's findings at that moment
 * (`items`: every finding with its status and latest occurrence then, from
 * any report, as the live grade reads them).
 */
export function msRunGrades(
  jobs: readonly MsAreaJob[],
  items: readonly MsAreaItem[],
  source: MsSavedGrades['source'],
  gradedAt: string
): MsSavedGrades {
  return {
    source,
    gradedAt,
    areas: MS_AREA_VALUES.map(area => {
      const inArea = items.filter(
        i => msFindingArea(i) === area && msInGrade(i)
      )
      const { rating, counted, runnerRating, unreachable } = msGradeArea(
        area,
        jobs,
        inArea
      )
      return {
        area,
        rating,
        findingIds: counted.flatMap(i => (i.id ? [i.id] : [])),
        runnerRating,
        unreachable,
      }
    }),
  }
}

/** A stored `area_grades` value, or null when there is none (or it's malformed). */
export function msSavedGrades(raw: unknown): MsSavedGrades | null {
  if (!raw || typeof raw !== 'object') return null
  const { source, gradedAt, areas } = raw as Partial<MsSavedGrades>
  if (!Array.isArray(areas) || typeof gradedAt !== 'string') return null
  return {
    source: source === 'backfill' ? 'backfill' : 'ingest',
    gradedAt,
    areas: areas.flatMap(a =>
      a && isMsArea(a.area)
        ? [
            {
              area: a.area,
              rating: msRating(a.rating),
              findingIds: Array.isArray(a.findingIds) ? a.findingIds : [],
              runnerRating: msRating(a.runnerRating),
              unreachable: Array.isArray(a.unreachable) ? a.unreachable : [],
            },
          ]
        : []
    ),
  }
}

/**
 * Areas with the ratings their report saved: what a report's grade shows
 * once it is saved, so a later decision never regrades it. Without saved
 * grades (a failed run) every rating is null, shown as "—".
 */
export function msWithSavedGrades(
  areas: readonly MsAreaSummary[],
  saved: MsSavedGrades | null
): MsAreaSummary[] {
  return areas.map(a => ({
    ...a,
    rating: saved?.areas.find(g => g.area === a.area)?.rating ?? null,
  }))
}
