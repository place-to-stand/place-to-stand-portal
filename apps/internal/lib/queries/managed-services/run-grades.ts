import 'server-only'

import { eq } from 'drizzle-orm'

import type { DbTx } from '@/lib/db'
import { managedServiceRuns } from '@/lib/db/schema'
import type { MsAreaJob } from '@/lib/managed-services/areas'
import { msRunGrades } from '@/lib/managed-services/grades'

import { listLiveAreaItems } from './area-items'

/**
 * Saves a run's grade per area as it stands the moment its results land
 * (inside the ingest's transaction, after its findings are recorded and
 * closed): the live grade at that moment, with the findings that counted.
 * Never recomputed, so deciding a finding later doesn't regrade the report.
 */
export async function saveRunGrades(
  tx: DbTx,
  run: { id: string; contractId: string },
  jobs: readonly MsAreaJob[],
  now: string
) {
  const items =
    (await listLiveAreaItems([run.contractId], tx)).get(run.contractId) ?? []
  await tx
    .update(managedServiceRuns)
    .set({ areaGrades: msRunGrades(jobs, items, 'ingest', now) })
    .where(eq(managedServiceRuns.id, run.id))
}
