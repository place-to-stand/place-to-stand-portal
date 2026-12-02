'use client'

import { ProjectsBoardTabs } from './projects-board-tabs'
import type { ProjectsBoardTabsProps } from './projects-board-tabs'

type NavigationProps = Pick<
  ProjectsBoardTabsProps,
  | 'boardHref'
  | 'activityHref'
  | 'archiveHref'
  | 'timeLogsHref'
  | 'feedbackReportsHref'
  | 'activityDisabled'
  | 'archiveDisabled'
  | 'timeLogsDisabled'
  | 'feedbackReportsDisabled'
>

type BoardProps = Pick<
  ProjectsBoardTabsProps,
  | 'feedback'
  | 'activeProject'
  | 'canManageTasks'
  | 'renderAssignees'
  | 'tasksByColumn'
  | 'onEditTask'
  | 'onCreateTask'
  | 'activeSheetTaskId'
  | 'activityTargetClientId'
  | 'doneWeeks'
  | 'hiddenDoneCount'
  | 'onWidenDoneWindow'
  | 'boardPeople'
  | 'currentUserId'
>

type DragProps = Pick<
  ProjectsBoardTabsProps,
  | 'sensors'
  | 'onDragStart'
  | 'onTaskDrop'
  | 'isPending'
  | 'boardViewportRef'
  | 'onBoardScroll'
>

type ArchiveProps = Pick<
  ProjectsBoardTabsProps,
  'archivedTasks' | 'onRestoreTask' | 'restoringTaskId'
>

type DropProps = Pick<ProjectsBoardTabsProps, 'recentlyMovedTaskId'>

type TimeLogsProps = Pick<
  ProjectsBoardTabsProps,
  'timeLogsList' | 'feedbackReportsList'
>

export type ProjectsBoardTabsSectionProps = {
  initialTab: ProjectsBoardTabsProps['initialTab']
  navigation: NavigationProps
  board: BoardProps
  drag: DragProps
  archive: ArchiveProps
  drop: DropProps
  timeLogs: TimeLogsProps
}

type ProjectsBoardTabsSectionComponentProps = ProjectsBoardTabsSectionProps & {
  /** Project members see the Tasks tab only. */
  tasksOnly?: boolean
  projectActions: ProjectsBoardTabsProps['projectActions']
  onProjectStatusChange: ProjectsBoardTabsProps['onProjectStatusChange']
}

export function ProjectsBoardTabsSection({
  initialTab,
  navigation,
  board,
  drag,
  archive,
  drop,
  timeLogs,
  tasksOnly = false,
  projectActions,
  onProjectStatusChange,
}: ProjectsBoardTabsSectionComponentProps) {
  return (
    <ProjectsBoardTabs
      initialTab={initialTab}
      {...navigation}
      {...board}
      {...drag}
      {...archive}
      {...drop}
      {...timeLogs}
      tasksOnly={tasksOnly}
      projectActions={projectActions}
      onProjectStatusChange={onProjectStatusChange}
    />
  )
}
