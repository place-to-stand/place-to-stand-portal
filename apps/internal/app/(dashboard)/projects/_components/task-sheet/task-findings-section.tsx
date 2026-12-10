'use client'

import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'

import { EntityList } from '@/components/sheets/entity-list'
import {
  MsFindingStatusBadge,
  MsSeverityBadge,
} from '@/components/managed-services/ms-badges'
import { FindingRecordRow } from '@/components/managed-services/ms-record-rows'
import { MS_OCCURRENCE_LABELS } from '@/lib/managed-services/constants'
import { subscribeFindingDecided } from '@/lib/managed-services/finding-decided'
import { msSourceLabel } from '@/lib/managed-services/run-areas'
import type { TaskFinding } from '@/lib/queries/managed-services/task-findings'
import { getJson } from '@/lib/http/get-json'

/**
 * The managed-services findings a task was made from, as it shows its
 * feedback reports. Each opens the finding's sheet over the task, to decide
 * it there (Fixed in production once the fix ships). Shows nothing for a
 * task that came from no finding.
 */
export function TaskFindingsSection({
  taskId,
  enabled,
  className,
}: {
  taskId: string
  enabled: boolean
  className?: string
}) {
  const { data, refetch } = useQuery({
    queryKey: ['taskFindings', taskId],
    queryFn: () => getJson<TaskFinding[]>(`/api/tasks/${taskId}/findings`),
    enabled,
    staleTime: 0,
  })
  // A decision saved in the finding's sheet shows on its card at once.
  useEffect(
    () =>
      subscribeFindingDecided(() => {
        void refetch()
      }),
    [refetch]
  )
  if (!data?.length) return null
  return (
    <EntityList
      className={className}
      title={data.length === 1 ? 'Linked finding' : 'Linked findings'}
      isEmpty={false}
      emptyMessage=''
    >
      {data.map(f => (
        <FindingRecordRow
          key={f.id}
          finding={f}
          note={[
            msSourceLabel(f.key),
            f.latestKind === 'FINDING'
              ? null
              : MS_OCCURRENCE_LABELS[f.latestKind],
          ]
            .filter(Boolean)
            .join(' · ')}
          badge={
            f.status === 'OPEN' ? (
              <MsSeverityBadge severity={f.severity} />
            ) : (
              <MsFindingStatusBadge status={f.status} />
            )
          }
        />
      ))}
    </EntityList>
  )
}
