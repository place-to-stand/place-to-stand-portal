import { NextResponse } from 'next/server'
import { z } from 'zod'

import { peopleInAll } from '@/lib/assignees/people-in-all'
import { loadTaskAssigneeOptions } from '@/lib/assignees/options'
import { authorizeRoute } from '@/lib/auth/guard'
import { listAppsForContracts } from '@/lib/queries/managed-services/clients'

const querySchema = z.union([
  z.object({ projectId: z.uuid() }),
  z.object({ contractId: z.uuid() }),
])

/**
 * GET /api/managed-services/assignee-options?projectId= | ?contractId=
 *
 * Who a task made from a finding can go to, by the rule a task save checks
 * (`loadTaskAssigneeOptions`). `projectId`: the finding sheet's Turn into
 * task, on the project picked. `contractId`: the bulk bar's Make tasks,
 * whose tasks land on any of the contract's projects, so only people who
 * can take a task on every one of them.
 */
export async function GET(request: Request) {
  const { denied } = await authorizeRoute('managed_services.manage')
  if (denied) return denied

  const url = new URL(request.url)
  const parsed = querySchema.safeParse(
    Object.fromEntries(url.searchParams.entries())
  )
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Invalid request.' },
      { status: 400 }
    )
  }

  try {
    const projectIds =
      'projectId' in parsed.data
        ? [parsed.data.projectId]
        : (await listAppsForContracts([parsed.data.contractId])).map(
            row => row.app.projectId
          )
    const lists = await Promise.all(
      [...new Set(projectIds)].map(id => loadTaskAssigneeOptions(id))
    )
    return NextResponse.json({ ok: true, data: peopleInAll(lists) })
  } catch (error) {
    console.error('Failed to load finding task assignee options', error)
    return NextResponse.json(
      { ok: false, error: 'Unable to load people.' },
      { status: 500 }
    )
  }
}
