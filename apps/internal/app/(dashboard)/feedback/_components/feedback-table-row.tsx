'use client'

import { Badge } from '@placetostand/ui/badge'
import { formatCalendarDate, formatRelativeTime } from '@placetostand/ui/dates'
import { TableCell, TableRow } from '@placetostand/ui/table'
import { EmptyValue } from '@/components/table/empty-value'
import { PersonAvatar } from '@/components/ui/user-avatar'
import { SelectRowCell } from '@/components/table/bulk-select'
import { RecordContextMenu } from '@/components/table/record-context-menu'
import {
  RecordRowAction,
  RecordRowActions,
} from '@/components/table/record-row-action'
import { FEEDBACK_TYPE_LABELS } from '@/lib/feedback/constants'
import {
  FEEDBACK_STATE_LABELS,
  FEEDBACK_STATE_TOKENS,
  FEEDBACK_TYPE_TOKENS,
  feedbackHandledLabel,
  feedbackRowState,
} from '@/lib/feedback/tokens'
import type { FeedbackReportRecord } from '@/lib/feedback/types'
import { ARCHIVED_ROW_CLASS } from '@/lib/table/archived-row'
import {
  CLICKABLE_ROW_CLASS,
  getClickableRowProps,
} from '@/lib/table/clickable-row'
import { cn } from '@/lib/utils'
import {
  ListColumnCells,
  type ListCells,
  type ListColumnsState,
} from '@/components/table/list-columns'
import type { FeedbackColumnId } from '../_lib/list-columns'

const RECEIVED_TITLE_STYLE = {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
} as const

/** One report in the Feedback table; a click opens its sheet. */
export function FeedbackTableRow({
  report,
  mode,
  columns,
  pending,
  onOpen,
  onArchive,
  onRestore,
}: {
  report: FeedbackReportRecord
  mode: 'active' | 'archive'
  columns: ListColumnsState<FeedbackColumnId>
  pending: boolean
  onOpen: () => void
  onArchive: () => void
  onRestore: () => void
}) {
  const state = feedbackRowState(report)
  return (
    <RecordContextMenu
      entity='feedback'
      id={report.id}
      onEdit={onOpen}
      onArchive={mode === 'active' ? onArchive : undefined}
      onRestore={mode === 'archive' ? onRestore : undefined}
      pending={pending}
    >
      <TableRow
        {...getClickableRowProps(onOpen)}
        className={cn(
          CLICKABLE_ROW_CLASS,
          state === 'spam' && 'text-muted-foreground',
          report.deletedAt && ARCHIVED_ROW_CLASS
        )}
      >
        <SelectRowCell id={report.id} label={report.message} />
        <ListColumnCells columns={columns} cells={CELLS} row={report} />
        {/* State changes live in the sheet and the bulk bar; the only
            row action left is the Archive's Restore. */}
        {mode === 'archive' ? (
          <TableCell className='text-right max-md:ml-auto'>
            <RecordRowActions>
              <RecordRowAction
                kind='restore'
                entity='report'
                disabled={pending}
                onClick={onRestore}
              />
            </RecordRowActions>
          </TableCell>
        ) : null}
      </TableRow>
    </RecordContextMenu>
  )
}

/** One cell per column, keyed by column id. */
const CELLS: ListCells<FeedbackReportRecord, FeedbackColumnId> = {
  received: report => (
    <TableCell
      className='max-md:first-cell:basis-auto'
      title={
        formatCalendarDate(report.createdAt, RECEIVED_TITLE_STYLE) ?? undefined
      }
    >
      <span className='block truncate'>
        {formatRelativeTime(report.createdAt)}
      </span>
    </TableCell>
  ),
  type: report => (
    <TableCell>
      <Badge variant='outline' className={FEEDBACK_TYPE_TOKENS[report.type]}>
        {FEEDBACK_TYPE_LABELS[report.type]}
      </Badge>
    </TableCell>
  ),
  message: report => (
    <TableCell className='max-md:order-first max-md:basis-full'>
      <span className='block truncate' title={report.message}>
        {report.message}
      </span>
    </TableCell>
  ),
  project: report => (
    <TableCell className='truncate max-md:hidden' title={report.projectName}>
      {report.projectName}
    </TableCell>
  ),
  from: report => (
    <TableCell className='truncate'>
      {report.reporterName ?? report.reporterEmail ?? <EmptyValue />}
    </TableCell>
  ),
  state: report => <StateCell report={report} />,
  archived: report => (
    <TableCell
      label='Archived'
      className='text-muted-foreground text-sm whitespace-nowrap'
    >
      {report.deletedAt ? formatRelativeTime(report.deletedAt) : <EmptyValue />}
    </TableCell>
  ),
}

function StateCell({ report }: { report: FeedbackReportRecord }) {
  const state = feedbackRowState(report)
  const handled = feedbackHandledLabel(state, report.handledByName)
  return (
    <TableCell>
      <span className='flex items-center gap-2'>
        <Badge variant='outline' className={FEEDBACK_STATE_TOKENS[state]}>
          {FEEDBACK_STATE_LABELS[state]}
        </Badge>
        {handled && report.handledById && report.handledByName ? (
          <PersonAvatar
            userId={report.handledById}
            name={report.handledByName}
            hasPhoto={report.handledByHasPhoto}
            ariaLabel={handled}
            size='xs'
          />
        ) : null}
      </span>
    </TableCell>
  )
}
