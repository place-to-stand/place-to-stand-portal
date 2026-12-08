import { CalendarDays, User, Users } from 'lucide-react'

import { Badge } from '@placetostand/ui/badge'
import { LoadMoreButton } from '@/components/ui/load-more-button'
import { MY_TASKS_WIDGET_PAGE_SIZE } from '@/lib/dashboard/types'
import type { AssignedTaskSummary } from '@/lib/data/tasks'
import type { ProjectTypeValue } from '@/lib/types'
import {
  TASK_DUE_TONE_CLASSES,
  getTaskDueMeta,
} from '@/lib/projects/task-due-date'
import {
  getTaskStatusLabel,
  getTaskStatusToken,
} from '@/lib/projects/task-status'
import { cn } from '@/lib/utils'
import { MetaLink } from '@/components/ui/meta-link'
import {
  WidgetRecordRow,
  WidgetRecordRowSeparator,
} from '@/components/ui/widget-record-row'
import { ENTITY_ICONS } from '@/lib/entity-accents'
import { MUTED_STATE_MARK_CLASS } from '@/lib/entity-state-icon'
import { projectTasksHref } from '@/lib/sheets/hrefs'

type TaskListProps = {
  items: AssignedTaskSummary[]
  totalCount: number
  isLoadingMore: boolean
  onLoadMore: () => void
  error: string | null
}

export function TaskList({
  items,
  totalCount,
  isLoadingMore,
  onLoadMore,
  error,
}: TaskListProps) {
  const remaining = Math.max(0, totalCount - items.length)

  return (
    <div className='flex h-full flex-col'>
      <ul className='divide-border flex flex-col divide-y'>
        {items.map(task => (
          <TaskListItem key={task.id} task={task} />
        ))}
      </ul>
      {/*
        Same ghost "Load N more" as the hours widget's log list, sitting under
        a rule so it reads as the list's footer rather than one more row.
      */}
      {error || remaining > 0 ? (
        <div className='border-t px-2 py-1.5'>
          {error ? (
            <p className='text-destructive px-2 pb-1 text-xs'>{error}</p>
          ) : null}
          {remaining > 0 ? (
            <LoadMoreButton
              onClick={onLoadMore}
              loading={isLoadingMore}
              label={`Load ${Math.min(MY_TASKS_WIDGET_PAGE_SIZE, remaining)} more`}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function TaskListItem({ task }: { task: AssignedTaskSummary }) {
  const dueMeta = getTaskDueMeta(task.dueOn, { status: task.status })
  const clientCompanyId = getClientCompanyId(task)
  const projectHref = task.project
    ? projectTasksHref({
        projectSlug: task.project.slug,
        projectType: task.project.type,
        clientSlug: task.client?.slug ?? null,
      })
    : null
  const statusToken = getTaskStatusToken(task.status)
  const statusLabel = getTaskStatusLabel(task.status)
  const clientLabel = getClientDisplayName(task)

  return (
    <WidgetRecordRow
      entity='task'
      title={task.title}
      open={{ sheet: { entity: 'task', id: task.id } }}
      label={`View task: ${task.title}`}
      trailing={
        <Badge variant='outline' className={cn(statusToken)}>
          {statusLabel}
        </Badge>
      }
      subtitle={
        <>
          {task.lead ? (
            <>
              <MetaLink
                sheet={{ entity: 'lead', id: task.lead.id }}
                className={META_LINK_LAYER}
                icon={
                  <ENTITY_ICONS.lead className='size-3 shrink-0' aria-hidden />
                }
              >
                {task.lead.name}
              </MetaLink>
              {task.project ? <WidgetRecordRowSeparator /> : null}
            </>
          ) : null}
          {/* No company to open for internal or personal work. */}
          {clientCompanyId ? (
            <>
              <MetaLink
                sheet={{ entity: 'company', id: clientCompanyId }}
                className={META_LINK_LAYER}
                icon={
                  task.project
                    ? renderProjectTypeIcon(
                        task.project.type,
                        'size-3 shrink-0'
                      )
                    : null
                }
              >
                {clientLabel}
              </MetaLink>
              <WidgetRecordRowSeparator />
            </>
          ) : null}
          {/* A lead task has no project: its lead says where it is. */}
          {!task.project ? null : !projectHref ? (
            <span className='inline-flex min-w-0 items-center gap-1'>
              <ENTITY_ICONS.project className='size-3 shrink-0' aria-hidden />
              <span className='truncate'>{task.project.name}</span>
            </span>
          ) : (
            <MetaLink
              // A project opens its board, not its sheet.
              href={projectHref}
              className={META_LINK_LAYER}
              icon={
                <ENTITY_ICONS.project className='size-3 shrink-0' aria-hidden />
              }
            >
              {task.project.name}
            </MetaLink>
          )}
          {/* No due date is the common case: say nothing. */}
          {task.dueOn ? (
            <>
              {task.lead || clientCompanyId || task.project ? (
                <WidgetRecordRowSeparator />
              ) : null}
              <span
                className={cn(
                  'inline-flex shrink-0 items-center gap-1',
                  TASK_DUE_TONE_CLASSES[dueMeta.tone]
                )}
              >
                <CalendarDays className='size-3 shrink-0' aria-hidden />
                {dueMeta.label}
              </span>
            </>
          ) : null}
        </>
      }
    />
  )
}

/** Links on the detail line sit above the row's own click target. */
const META_LINK_LAYER = 'pointer-events-auto relative z-20'

/** The company to open for a client project's task; none for other work. */
function getClientCompanyId(task: AssignedTaskSummary): string | null {
  const { client, project } = task
  // A client is its company.
  return project?.type === 'CLIENT' && client ? client.id : null
}

function getClientDisplayName(task: AssignedTaskSummary): string {
  if (task.client?.name) {
    return task.client.name
  }

  if (task.project?.type === 'PERSONAL') {
    return 'Personal'
  }

  if (task.project?.type === 'INTERNAL') {
    return 'Internal'
  }

  return 'Unassigned'
}

function renderProjectTypeIcon(
  projectType: ProjectTypeValue,
  className: string
) {
  if (projectType === 'INTERNAL') {
    return <Users className={className} aria-hidden />
  }

  if (projectType === 'PERSONAL') {
    return <User className={className} aria-hidden />
  }

  return (
    <ENTITY_ICONS.client
      className={cn(className, MUTED_STATE_MARK_CLASS)}
      aria-hidden
    />
  )
}
