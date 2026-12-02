import type { TaskWithRelations } from '@/lib/types'

type ProjectsBoardDerivedStateArgs = {
  activeProjectTasks: TaskWithRelations[]
  activeProjectArchivedTasks: TaskWithRelations[]
  tasksByColumn: Map<string, TaskWithRelations[]>
}

type ProjectsBoardDerivedState = {
  tasksByColumnToRender: Map<string, TaskWithRelations[]>
  archivedTasks: TaskWithRelations[]
}

export function useProjectsBoardDerivedState({
  activeProjectArchivedTasks,
  tasksByColumn,
}: ProjectsBoardDerivedStateArgs): ProjectsBoardDerivedState {
  return {
    tasksByColumnToRender: tasksByColumn,
    archivedTasks: activeProjectArchivedTasks,
  }
}
