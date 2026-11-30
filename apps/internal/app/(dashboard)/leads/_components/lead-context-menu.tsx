'use client'

import type { ReactElement } from 'react'

import {
  RecordContextMenu,
  type CardEdgeMoves,
} from '@/components/table/record-context-menu'
import { useRecordArchive } from '@/components/table/use-record-archive'
import type { LeadRecord } from '@/lib/leads/types'

import { archiveLead } from '../_actions/archive-lead'
import { setLeadAssignee } from '../_actions/set-lead-assignee'

/**
 * Right-click on a lead card: Edit, Duplicate, Set assignee, Send to top /
 * bottom, Archive.
 * Archive acts at once, with Undo in its toast, as the lead sheet does.
 */
export function LeadContextMenu({
  lead,
  onEdit,
  canManage,
  move,
  children,
}: {
  lead: LeadRecord
  onEdit: () => void
  /** Managers drag cards (so no long-press menu); others get no menu. */
  canManage: boolean
  /** Send to top / bottom; the board passes it. */
  move?: CardEdgeMoves
  children: ReactElement<Record<string, unknown>>
}) {
  const { requestArchive, isPending } = useRecordArchive({
    entity: 'lead',
    noun: 'lead',
    archive: async id => {
      const result = await archiveLead({ leadId: id })
      return result.success ? null : (result.error ?? 'Something went wrong.')
    },
  })
  return (
    <>
      <RecordContextMenu
        entity='lead'
        id={lead.id}
        onEdit={onEdit}
        assign={{
          currentId: lead.assigneeId ?? null,
          optionsUrl: '/api/leads/assignee-options',
          set: assigneeId => setLeadAssignee({ leadId: lead.id, assigneeId }),
          name: lead.contactName,
        }}
        move={move ? { ...move, name: lead.contactName } : undefined}
        onArchive={() =>
          requestArchive({ id: lead.id, name: lead.contactName })
        }
        pending={isPending}
        draggable={canManage}
        disabled={!canManage}
      >
        {children}
      </RecordContextMenu>
    </>
  )
}
