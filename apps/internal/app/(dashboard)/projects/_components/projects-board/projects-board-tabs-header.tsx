import Link from 'next/link'
import { Pencil } from 'lucide-react'

import { Button } from '@placetostand/ui/button'
import { DisabledFieldTooltip } from '@/components/ui/disabled-field-tooltip'
import { TabsList, TabsTrigger } from '@placetostand/ui/tabs'
import {
  TOOLBAR_TAB_CLASS,
  TOOLBAR_TABS_LIST_CLASS,
  useOptimisticTab,
} from '@/components/layout/tabs-nav'
import { ToolbarTabsMenu } from '@/components/layout/toolbar-tabs-menu'
import {
  TOOLBAR_ACTIONS_CLASS,
  ToolbarActionLabel,
} from '@/components/layout/toolbar-action'
import { startBoardTabInteraction } from '@/lib/projects/board/board-tab-interaction'
import { ProjectStatusCell } from '@/components/projects/project-status-cell'
import type { ProjectStatusValue } from '@/lib/constants'
import { cn } from '@/lib/utils'

import type { ProjectActionControls } from './projects-board-tabs'

type ProjectsBoardTabsHeaderProps = {
  initialTab: 'board' | 'activity' | 'archive' | 'timeLogs' | 'feedback'
  boardHref: string
  activityHref: string
  archiveHref: string
  timeLogsHref: string
  feedbackReportsHref: string
  activityDisabled: boolean
  archiveDisabled: boolean
  timeLogsDisabled: boolean
  feedbackReportsDisabled: boolean
  /** Project members see the Tasks tab only. */
  tasksOnly?: boolean
  projectActions: ProjectActionControls
  activeProjectId: string | null
  activeProjectStatus: string | null
  onProjectStatusChange: (
    projectId: string,
    status: ProjectStatusValue
  ) => Promise<void>
}

export function ProjectsBoardTabsHeader(props: ProjectsBoardTabsHeaderProps) {
  const {
    initialTab,
    boardHref,
    activityHref,
    archiveHref,
    timeLogsHref,
    feedbackReportsHref,
    activityDisabled,
    archiveDisabled,
    timeLogsDisabled,
    feedbackReportsDisabled,
    tasksOnly = false,
    projectActions,
    activeProjectId,
    activeProjectStatus,
    onProjectStatusChange,
  } = props

  const [shownTab, setShownTab] = useOptimisticTab(initialTab)
  const menuTabs = [
    { value: 'board', label: 'Tasks', href: boardHref },
    ...(tasksOnly
      ? []
      : [
          {
            value: 'timeLogs',
            label: 'Time logs',
            href: timeLogsHref,
            disabled: timeLogsDisabled,
          },
          {
            value: 'feedback',
            label: 'Feedback',
            href: feedbackReportsHref,
            disabled: feedbackReportsDisabled,
          },
          {
            value: 'archive',
            label: 'Archive',
            href: archiveHref,
            disabled: archiveDisabled,
          },
          {
            value: 'activity',
            label: 'Activity',
            href: activityHref,
            disabled: activityDisabled,
          },
        ]),
  ]

  return (
    // One row, as in PageShell: on phones the tabs fold into a menu. The
    // actions wrap under it on phones only when they still don't fit.
    <div className='flex flex-wrap items-center justify-between gap-2 sm:flex-nowrap sm:gap-3'>
      <ToolbarTabsMenu
        className='sm:hidden'
        tabs={menuTabs}
        activeTab={shownTab}
        onSelect={value => {
          setShownTab(value)
          startBoardTabInteraction(initialTab, value)
        }}
      />
      <TabsList
        className={cn(TOOLBAR_TABS_LIST_CLASS, 'hidden min-w-0 sm:flex')}
      >
        <TabsTrigger value='board' className={TOOLBAR_TAB_CLASS} asChild>
          <Link
            href={boardHref}
            prefetch={false}
            onClick={() => startBoardTabInteraction(initialTab, 'board')}
          >
            Tasks
          </Link>
        </TabsTrigger>
        {tasksOnly ? null : (
          <>
            <TabsTrigger
              value='timeLogs'
              className={TOOLBAR_TAB_CLASS}
              asChild
              disabled={timeLogsDisabled}
            >
              <Link
                href={timeLogsHref}
                prefetch={false}
                aria-disabled={timeLogsDisabled}
                tabIndex={timeLogsDisabled ? -1 : undefined}
                onClick={event => {
                  if (timeLogsDisabled) {
                    event.preventDefault()
                    return
                  }
                  startBoardTabInteraction(initialTab, 'timeLogs')
                }}
                className={
                  timeLogsDisabled
                    ? 'pointer-events-none opacity-50'
                    : undefined
                }
              >
                Time logs
              </Link>
            </TabsTrigger>
            <TabsTrigger
              value='feedback'
              className={TOOLBAR_TAB_CLASS}
              asChild
              disabled={feedbackReportsDisabled}
            >
              <Link
                href={feedbackReportsHref}
                prefetch={false}
                aria-disabled={feedbackReportsDisabled}
                tabIndex={feedbackReportsDisabled ? -1 : undefined}
                onClick={event => {
                  if (feedbackReportsDisabled) {
                    event.preventDefault()
                    return
                  }
                  startBoardTabInteraction(initialTab, 'feedback')
                }}
                className={
                  feedbackReportsDisabled
                    ? 'pointer-events-none opacity-50'
                    : undefined
                }
              >
                Feedback
              </Link>
            </TabsTrigger>
            <TabsTrigger
              value='archive'
              className={TOOLBAR_TAB_CLASS}
              asChild
              disabled={archiveDisabled}
            >
              <Link
                href={archiveHref}
                prefetch={false}
                aria-disabled={archiveDisabled}
                tabIndex={archiveDisabled ? -1 : undefined}
                onClick={event => {
                  if (archiveDisabled) {
                    event.preventDefault()
                    return
                  }
                  startBoardTabInteraction(initialTab, 'archive')
                }}
                className={
                  archiveDisabled ? 'pointer-events-none opacity-50' : undefined
                }
              >
                Archive
              </Link>
            </TabsTrigger>
            <TabsTrigger
              value='activity'
              className={TOOLBAR_TAB_CLASS}
              asChild
              disabled={activityDisabled}
            >
              <Link
                href={activityHref}
                prefetch={false}
                aria-disabled={activityDisabled}
                tabIndex={activityDisabled ? -1 : undefined}
                onClick={event => {
                  if (activityDisabled) {
                    event.preventDefault()
                    return
                  }
                  startBoardTabInteraction(initialTab, 'activity')
                }}
                className={
                  activityDisabled
                    ? 'pointer-events-none opacity-50'
                    : undefined
                }
              >
                Activity
              </Link>
            </TabsTrigger>
          </>
        )}
      </TabsList>
      {projectActions ? (
        <div
          className={cn(
            'ml-auto flex items-center justify-end gap-1.5 pr-1 sm:gap-2',
            TOOLBAR_ACTIONS_CLASS
          )}
        >
          {activeProjectId && activeProjectStatus ? (
            <ProjectStatusCell
              projectId={activeProjectId}
              status={activeProjectStatus}
              onStatusChange={onProjectStatusChange}
              disabled={!projectActions.canEdit}
              variant='standalone'
            />
          ) : null}
          {/* Toolbar actions are size sm (32px), level with the tabs and
              pickers on the row, as on every page. */}
          <DisabledFieldTooltip
            disabled={!projectActions.canEdit}
            reason={projectActions.editDisabledReason}
          >
            <Button
              variant='outline'
              size='sm'
              onClick={projectActions.onEdit}
              disabled={!projectActions.canEdit}
              aria-label='Edit project'
            >
              <Pencil />
              <ToolbarActionLabel label='Edit project' />
            </Button>
          </DisabledFieldTooltip>
        </div>
      ) : null}
    </div>
  )
}
