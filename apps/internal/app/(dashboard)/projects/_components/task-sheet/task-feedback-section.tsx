'use client'

import { useQuery } from '@tanstack/react-query'

import { formatRelativeTime } from '@placetostand/ui/dates'
import { EntityList } from '@/components/sheets/entity-list'
import { FeedbackRecordRow } from '@/components/sheets/work-record-rows'
import { FEEDBACK_TYPE_LABELS } from '@/lib/feedback/constants'
import type { FeedbackType } from '@/lib/feedback/constants'
import { getJson } from '@/lib/http/get-json'

type TaskFeedbackReport = {
  id: string
  message: string
  type: FeedbackType
  createdAt: string
  archived: boolean
}

/**
 * The feedback reports a task was made from, as an invoice shows its hour
 * blocks. Shows nothing for a task that came from no report.
 */
export function TaskFeedbackSection({
  taskId,
  enabled,
  className,
}: {
  taskId: string
  enabled: boolean
  className?: string
}) {
  const { data } = useQuery({
    queryKey: ['taskFeedbackReports', taskId],
    queryFn: () =>
      getJson<TaskFeedbackReport[]>(`/api/tasks/${taskId}/feedback`),
    enabled,
    // Its sheet above invalidates this key when it archives or restores it.
    staleTime: 0,
  })
  if (!data?.length) return null
  return (
    <EntityList
      className={className}
      title={data.length === 1 ? 'Linked feedback' : 'Linked feedback reports'}
      isEmpty={false}
      emptyMessage=''
    >
      {data.map(report => (
        <FeedbackRecordRow
          key={report.id}
          archived={report.archived}
          report={{
            id: report.id,
            message: report.message,
            description: [
              FEEDBACK_TYPE_LABELS[report.type],
              formatRelativeTime(report.createdAt),
              report.archived ? 'Archived' : null,
            ]
              .filter(Boolean)
              .join(' · '),
          }}
        />
      ))}
    </EntityList>
  )
}
