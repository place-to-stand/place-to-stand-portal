'use client'

import { TabsContent } from '@placetostand/ui/tabs'
import { ProjectsBoardEmpty } from '../projects-board-empty'
import {
  FEEDBACK_CLASSES,
  NO_SELECTION_MESSAGE,
} from './projects-board-tabs.constants'
import type { ProjectsBoardActiveProject } from './board-tab-content'
import type { TaskWithRelations } from '@/lib/types'
import type { RenderAssigneeFn } from '../../../../../lib/projects/board/board-selectors'
import { PagePanel } from '@/components/layout/page-panel'
import { ArchivedTasksSection } from './archive-tab/archived-tasks-section'

type ArchiveTabContentProps = {
  isActive: boolean
  canManageTasks: boolean
  feedback: string | null
  activeProject: ProjectsBoardActiveProject
  archivedTasks: TaskWithRelations[]
  renderAssignees: RenderAssigneeFn
  onEditTask: (task: TaskWithRelations) => void
  onRestoreTask: (taskId: string) => void
  restoringTaskId: string | null
}

export function ArchiveTabContent(props: ArchiveTabContentProps) {
  const {
    isActive,
    canManageTasks,
    feedback,
    activeProject,
    archivedTasks,
    renderAssignees,
    onEditTask,
    onRestoreTask,
    restoringTaskId,
  } = props

  if (!isActive) {
    return null
  }

  return (
    <TabsContent
      value='archive'
      className='flex min-h-0 flex-1 flex-col gap-4 sm:gap-6'
    >
      {feedback ? <p className={FEEDBACK_CLASSES}>{feedback}</p> : null}
      {!activeProject ? (
        <ProjectsBoardEmpty message={NO_SELECTION_MESSAGE} />
      ) : (
        <PagePanel className='space-y-4'>
          <ArchivedTasksSection
            tasks={archivedTasks}
            canManageTasks={canManageTasks}
            renderAssignees={renderAssignees}
            onEditTask={onEditTask}
            onRestoreTask={onRestoreTask}
            restoringTaskId={restoringTaskId}
          />
        </PagePanel>
      )}
    </TabsContent>
  )
}
