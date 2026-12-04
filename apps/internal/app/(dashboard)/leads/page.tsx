import type { Metadata } from 'next'

import { redirect } from 'next/navigation'

import { requirePage } from '@/lib/auth/session'
import {
  fetchLeadAssignees,
  fetchLeadsBoard,
  isArchivedLead,
} from '@/lib/data/leads'
import {
  NEW_SHEET_VALUE,
  UUID_PATTERN,
  parseDuplicateSourceId,
} from '@/lib/sheets/entities'
import { leadHref } from '@/lib/sheets/hrefs'

import { LeadsWorkspace } from './_components/leads-workspace'
import { pageSheetParam } from '@/lib/sheets/stack'

export const metadata: Metadata = {
  title: 'Leads',
}

export default async function LeadsBoardPage({
  searchParams,
}: PageProps<'/leads'>) {
  // permission: leads.manage
  const user = await requirePage('leads.manage')
  const params = await searchParams
  const leadParam = pageSheetParam('lead', params) ?? null
  // The whole board goes to the client whatever `?assignee=` says: it
  // filters what shows in the browser (`resolveLeadAssigneeFilter`), while
  // deep links and drag ranks still see every lead.
  const [fullBoard, assignees] = await Promise.all([
    fetchLeadsBoard(user),
    fetchLeadAssignees(),
  ])

  // Deep-link resolution: the board holds every active lead, so a uuid param
  // that isn't on it is either archived (cross-redirect so shared links keep
  // working) or gone (not-found notice).
  let leadNotFound = false
  if (
    leadParam &&
    leadParam !== NEW_SHEET_VALUE &&
    !parseDuplicateSourceId(leadParam)
  ) {
    if (!UUID_PATTERN.test(leadParam)) {
      leadNotFound = true
    } else {
      const onBoard = fullBoard.some(column =>
        column.leads.some(lead => lead.id === leadParam)
      )
      if (!onBoard) {
        if (await isArchivedLead(user, leadParam)) {
          redirect(leadHref(leadParam, { archived: true }))
        }
        leadNotFound = true
      }
    }
  }

  return (
    <LeadsWorkspace
      initialColumns={fullBoard}
      assignees={assignees}
      canManage
      senderName={user.full_name ?? user.email ?? ''}
      leadNotFound={leadNotFound}
      viewerId={user.id}
    />
  )
}
