/**
 * One-off: saves the area grades (managed_service_runs.area_grades) of
 * completed managed-services runs from before reports saved them at ingest
 * (migration 0163_managed_service_run_area_grades).
 *
 * Each run is graded by the same rule as ingest (msRunGrades), from the
 * contract's findings as they stood when the run's results landed:
 * - which findings existed: those with an occurrence in a run that started
 *   no later than this one;
 * - their kind and severity: from that latest occurrence, not today's;
 * - their status: today's if it was decided (decided_at) before the results
 *   landed, else Open. Only the last decision is stored, so a finding
 *   decided before the run and reopened after it counts as Open (it may
 *   then have been accepted): the approximation this backfill makes.
 * "Landed" is the run's completed_at plus LANDED_AFTER (the sync cron runs
 * every 15 minutes, and ingest closes gone findings then).
 *
 * Runs that already have grades are skipped, so it can be run again. Dry
 * run by default (prints what it would save); --write saves. From
 * apps/internal:
 *
 *   npx tsx scripts/backfill-ms-area-grades.ts             # .env.local
 *   npx tsx scripts/backfill-ms-area-grades.ts .env.prod --write
 *
 * An env file given names the database (its DATABASE_URL wins over the
 * shell's). The connection string is never printed.
 */

import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

import postgres from 'postgres'

import type { MsAreaItem, MsAreaJob } from '@/lib/managed-services/areas'
import { msRunGrades } from '@/lib/managed-services/grades'
import type {
  MsFindingStatus,
  MsOccurrenceKind,
} from '@/lib/managed-services/types'

const LANDED_AFTER = '20 minutes'

const args = process.argv.slice(2)
const write = args.includes('--write')
const envFile = args.find(a => !a.startsWith('--'))

let url: string | undefined
if (envFile) {
  const values = parseEnv(readFileSync(envFile, 'utf8').replace(/^﻿/, ''))
  url = values.DATABASE_URL
  if (!url) throw new Error(`${envFile} has no DATABASE_URL`)
} else {
  for (const file of ['.env.local', '.env']) {
    if (existsSync(file)) process.loadEnvFile(file)
  }
  url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set')
}

// Supabase's pooler: drop Prisma's pgbouncer flag, no prepared statements.
const sql = postgres(
  url.replace(/([?&])pgbouncer=true&?/, '$1').replace(/[?&]$/, ''),
  { max: 1, prepare: false, onnotice: () => {} }
)

type RunRow = {
  id: string
  configId: string
  slug: string
  kind: string
  startedAt: Date
  jobs: MsAreaJob[]
}

type ItemRow = {
  id: string
  job: string
  key: string
  area: string | null
  kind: MsOccurrenceKind
  severity: string
  status: MsFindingStatus
}

async function itemsThen(run: RunRow): Promise<MsAreaItem[]> {
  const rows = await sql<ItemRow[]>`
    select f.id, f.job, f.key, f.area, o.kind, o.severity,
      case
        when f.decided_at is null
          or f.decided_at <= r.completed_at + ${LANDED_AFTER}::interval
        then f.status::text
        else 'OPEN'
      end as status
    from managed_service_findings f
    join managed_service_runs r on r.id = ${run.id}
    cross join lateral (
      select rf.kind::text as kind, rf.severity
      from managed_service_run_findings rf
      join managed_service_runs r2 on r2.id = rf.run_id
      where rf.finding_id = f.id and r2.started_at <= r.started_at
      order by r2.started_at desc
      limit 1
    ) o
    where f.config_id = ${run.configId}`
  return rows.map(r => ({ ...r }))
}

async function main() {
  const runs = await sql<RunRow[]>`
    select r.id, r.config_id as "configId", c.slug, r.kind,
      r.started_at as "startedAt", r.jobs
    from managed_service_runs r
    join managed_service_configs c on c.id = r.config_id
    where r.status = 'COMPLETED' and r.area_grades is null
    order by c.slug, r.started_at`
  console.log(
    `${runs.length} completed run(s) without grades${write ? '' : ' (dry run: add --write to save)'}`
  )
  const gradedAt = new Date().toISOString()
  for (const run of runs) {
    const grades = msRunGrades(
      run.jobs,
      await itemsThen(run),
      'backfill',
      gradedAt
    )
    const summary = grades.areas
      .map(a => `${a.area} ${a.rating ?? '—'} (${a.findingIds.length})`)
      .join(', ')
    console.log(
      `${run.slug} ${run.startedAt.toISOString()} ${run.kind}: ${summary}`
    )
    if (write) {
      await sql`
        update managed_service_runs
        set area_grades = ${sql.json(grades)}
        where id = ${run.id} and area_grades is null`
    }
  }
}

main()
  .catch(error => {
    process.exitCode = 1
    console.error(error instanceof Error ? error.message : error)
  })
  .finally(() => sql.end())
