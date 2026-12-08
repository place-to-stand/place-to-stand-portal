'use client'

import { EmptyState } from '@placetostand/ui/empty-state'
import { Loader2, User, Users } from 'lucide-react'

import { LoadMoreButton } from '@/components/ui/load-more-button'
import { formatCalendarDate } from '@placetostand/ui/dates'
import { formatHours } from '@placetostand/ui/numbers'
import type { DashboardTimeLogEntry } from '@/lib/dashboard/types'

import { MetaLink } from '@/components/ui/meta-link'
import {
  WidgetRecordRow,
  WidgetRecordRowSeparator,
} from '@/components/ui/widget-record-row'
import { ENTITY_ICONS } from '@/lib/entity-accents'
import { MUTED_STATE_MARK_CLASS } from '@/lib/entity-state-icon'
import { cn } from '@/lib/utils'
import { projectTasksHref } from '@/lib/sheets/hrefs'

type TimeLogListProps = {
  items: DashboardTimeLogEntry[]
  totalCount: number
  isLoadingMore: boolean
  onLoadMore: () => void
  onOpenEntry: (entryId: string) => void
  /** Id of the row whose edit context is currently being fetched. */
  openingEntryId: string | null
  error: string | null
}

export function TimeLogList({
  items,
  totalCount,
  isLoadingMore,
  onLoadMore,
  onOpenEntry,
  openingEntryId,
  error,
}: TimeLogListProps) {
  const remaining = Math.max(0, totalCount - items.length)

  if (!items.length) {
    return <EmptyState className='mt-3' message='No time logged this month.' />
  }

  return (
    <div className='flex flex-col'>
      {/*
        The label keeps its quiet uppercase treatment; separation comes from
        whitespace alone -- a rule here on top of the row dividers below would
        make the widget read as a stack of boxes.
      */}
      <div className='flex items-center justify-between pt-4 pb-2'>
        <h3 className='text-muted-foreground text-overline font-semibold tracking-wide uppercase'>
          My time logs
        </h3>
        <span className='text-muted-foreground text-xs tabular-nums'>
          {items.length} of {totalCount}
        </span>
      </div>
      {/*
        -mx-4 runs each row edge to edge, like every other widget list; the
        row's own px-4 keeps its text in line with the stat cards above.
      */}
      <ul className='divide-border -mx-4 divide-y'>
        {items.map(entry => (
          <TimeLogRow
            key={entry.id}
            entry={entry}
            onOpen={onOpenEntry}
            isOpening={openingEntryId === entry.id}
          />
        ))}
      </ul>
      {error ? <p className='text-destructive pt-2 text-xs'>{error}</p> : null}
      {/*
        Pulls out of the card's px-4/py-3 so the rule runs edge to edge and
        the button sits 8px in with 6px above and below -- the same footer
        the My Tasks widget draws.
      */}
      {remaining > 0 ? (
        <div className='-mx-4 -mb-3 border-t px-2 py-1.5'>
          <LoadMoreButton
            onClick={onLoadMore}
            loading={isLoadingMore}
            label={`Load ${Math.min(5, remaining)} more`}
          />
        </div>
      ) : null}
    </div>
  )
}

function TimeLogRow({
  entry,
  onOpen,
  isOpening,
}: {
  entry: DashboardTimeLogEntry
  onOpen: (entryId: string) => void
  isOpening: boolean
}) {
  const projectHref = projectTasksHref(entry)
  // A log can span several tasks; the first names the row and the rest
  // collapse into a count so the primary line stays one line.
  const [firstTask, ...otherTasks] = entry.taskTitles
  const label = firstTask ?? entry.note ?? 'Untitled time log'
  const dateLabel = formatCalendarDate(entry.loggedOn, {
    month: 'short',
    day: 'numeric',
  })

  return (
    <WidgetRecordRow
      entity='timeLog'
      title={label}
      titleSuffix={otherTasks.length ? `+${otherTasks.length} more` : undefined}
      open={{ onClick: () => onOpen(entry.id), disabled: isOpening }}
      label={`Edit time log: ${label}, ${dateLabel}`}
      trailing={
        <span className='inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums'>
          {isOpening ? (
            <Loader2 className='size-3.5 animate-spin' aria-hidden />
          ) : null}
          {formatHours(entry.hours)}
        </span>
      }
      subtitle={
        <>
          {/* When it happened, then where it landed. */}
          <span className='shrink-0 tabular-nums'>{dateLabel}</span>
          <WidgetRecordRowSeparator />
          {entry.clientName ? (
            <>
              {entry.companyId ? (
                <MetaLink
                  sheet={{ entity: 'company', id: entry.companyId }}
                  className={META_LINK_LAYER}
                  icon={renderProjectTypeIcon(entry.projectType)}
                >
                  {entry.clientName}
                </MetaLink>
              ) : (
                <span className='inline-flex min-w-0 items-center gap-1'>
                  {renderProjectTypeIcon(entry.projectType)}
                  <span className='truncate'>{entry.clientName}</span>
                </span>
              )}
              <WidgetRecordRowSeparator />
            </>
          ) : null}
          {projectHref ? (
            <MetaLink
              // A project opens its board, not its sheet.
              href={projectHref}
              className={META_LINK_LAYER}
              icon={
                <>
                  {entry.clientName
                    ? null
                    : renderProjectTypeIcon(entry.projectType)}
                  <ENTITY_ICONS.project
                    className='size-3 shrink-0'
                    aria-hidden
                  />
                </>
              }
            >
              {entry.projectName}
            </MetaLink>
          ) : (
            <span className='inline-flex min-w-0 items-center gap-1'>
              {entry.clientName
                ? null
                : renderProjectTypeIcon(entry.projectType)}
              <ENTITY_ICONS.project className='size-3 shrink-0' aria-hidden />
              <span className='truncate'>{entry.projectName}</span>
            </span>
          )}
        </>
      }
    />
  )
}

/** Links on the detail line sit above the row's own click target. */
const META_LINK_LAYER = 'pointer-events-auto relative z-20'

function renderProjectTypeIcon(projectType: string) {
  const className = 'size-3 shrink-0'

  if (projectType === 'INTERNAL') {
    return <Users className={className} aria-hidden />
  }

  if (projectType === 'PERSONAL') {
    return <User className={className} aria-hidden />
  }

  if (projectType === 'CLIENT') {
    return (
      <ENTITY_ICONS.client
        className={cn(className, MUTED_STATE_MARK_CLASS)}
        aria-hidden
      />
    )
  }

  return <ENTITY_ICONS.project className={className} aria-hidden />
}
