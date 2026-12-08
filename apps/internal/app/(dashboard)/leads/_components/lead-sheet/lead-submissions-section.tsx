'use client'

import { useQuery } from '@tanstack/react-query'

import { formatRelativeTime } from '@placetostand/ui/dates'
import { EntityList } from '@/components/sheets/entity-list'
import { SubmissionRecordRow } from '@/components/sheets/work-record-rows'
import { FORM_SUBMISSION_KIND_LABELS } from '@/lib/form-submissions/constants'
import type { FormSubmissionKindValue } from '@/lib/form-submissions/types'
import { getJson } from '@/lib/http/get-json'

type LeadSubmission = {
  id: string
  kind: FormSubmissionKindValue
  subject: string | null
  receivedAt: string
  archived: boolean
}

/**
 * The website submissions a lead was made from, as a feedback report's task
 * shows on a task. Shows nothing for a lead made by hand.
 */
export function LeadSubmissionsSection({ leadId }: { leadId: string }) {
  const { data } = useQuery({
    queryKey: ['leadSubmissions', leadId],
    queryFn: () =>
      getJson<LeadSubmission[]>(`/api/leads/${leadId}/submissions`),
    // Its sheet above invalidates this key when it archives or restores it.
    staleTime: 0,
  })
  if (!data?.length) return null
  return (
    <EntityList
      title={data.length === 1 ? 'Linked submission' : 'Linked submissions'}
      isEmpty={false}
      emptyMessage=''
    >
      {data.map(submission => {
        const kind = `${FORM_SUBMISSION_KIND_LABELS[submission.kind]} submission`
        return (
          <SubmissionRecordRow
            key={submission.id}
            archived={submission.archived}
            submission={{
              id: submission.id,
              title: submission.subject?.trim() || kind,
              description: [
                submission.subject?.trim() ? kind : null,
                formatRelativeTime(submission.receivedAt),
                submission.archived ? 'Archived' : null,
              ]
                .filter(Boolean)
                .join(' · '),
            }}
          />
        )
      })}
    </EntityList>
  )
}
