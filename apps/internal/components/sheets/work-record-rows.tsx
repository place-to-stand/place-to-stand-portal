'use client'

import { Badge } from '@placetostand/ui/badge'
import type { RowExtras } from '@/components/sheets/entity-record-rows'
import { SheetRecordRow } from '@/components/sheets/sheet-record-row'
import { ENTITY_ICONS } from '@/lib/entity-accents'
import {
  getTaskStatusLabel,
  getTaskStatusToken,
} from '@/lib/projects/task-status'
import { useSheetParams } from '@/lib/sheets/use-sheet-params'

/**
 * Preview rows for tasks and leads' sources (feedback reports, website form
 * submissions), in the same shape as the rows in entity-record-rows.
 */
/** A task: its title, project and status. Archived tasks open too. */
export function TaskRecordRow({
  task,
  note,
  actions,
  openable = true,
  className,
  archived,
}: RowExtras & {
  task: {
    id: string
    title: string
    status: string | null
    projectName?: string | null
  }
}) {
  const { open } = useSheetParams()
  return (
    <SheetRecordRow
      icon={ENTITY_ICONS.task}
      title={task.title}
      description={note ?? (task.projectName || 'Task')}
      onOpen={openable ? () => open('task', task.id) : undefined}
      openLabel={`Open task ${task.title}`}
      badge={
        task.status ? (
          <Badge variant='outline' className={getTaskStatusToken(task.status)}>
            {getTaskStatusLabel(task.status)}
          </Badge>
        ) : null
      }
      actions={actions}
      className={className}
      archived={archived}
    />
  )
}

/** A feedback report: its message, with its type and when it came in. */
export function FeedbackRecordRow({
  report,
  note,
  actions,
  openable = true,
  className,
  archived,
}: RowExtras & {
  report: { id: string; message: string; description?: string | null }
}) {
  const { open } = useSheetParams()
  return (
    <SheetRecordRow
      icon={ENTITY_ICONS.feedback}
      title={report.message}
      description={note ?? (report.description || 'Feedback')}
      onOpen={openable ? () => open('feedback', report.id) : undefined}
      openLabel={`Open feedback ${report.message}`}
      actions={actions}
      className={className}
      archived={archived}
    />
  )
}

/** A website form submission: what it was, and when it came in. */
export function SubmissionRecordRow({
  submission,
  note,
  actions,
  openable = true,
  className,
  archived,
}: RowExtras & {
  submission: { id: string; title: string; description?: string | null }
}) {
  const { open } = useSheetParams()
  return (
    <SheetRecordRow
      icon={ENTITY_ICONS.submission}
      title={submission.title}
      description={note ?? (submission.description || 'Submission')}
      onOpen={openable ? () => open('submission', submission.id) : undefined}
      openLabel={`Open submission ${submission.title}`}
      actions={actions}
      className={className}
      archived={archived}
    />
  )
}
