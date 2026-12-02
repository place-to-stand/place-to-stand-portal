'use client'

import { useMemo } from 'react'

import { useProjectsBoardState } from '@/lib/projects/board/use-projects-board-state'
import { useBoardScrollPersistence } from '@/lib/projects/board/state/use-board-scroll-persistence'
import { useProjectsBoardDerivedState } from '@/lib/projects/board/state/use-projects-board-derived-state'
import { createRenderAssignees } from '@/lib/projects/board/board-selectors'
import { useToast } from '@/components/ui/use-toast'

import { useProjectsBoardArchiveActions } from '../_hooks/use-projects-board-archive-actions'

export type UseProjectsBoardCoreStateArgs = Parameters<
  typeof useProjectsBoardState
>[0]

export function useProjectsBoardCoreState({
  currentView,
  ...props
}: UseProjectsBoardCoreStateArgs) {
  const { toast } = useToast()

  const boardState = useProjectsBoardState({ ...props, currentView })

  const activeProjectId = boardState.activeProject?.id ?? null
  const { boardViewportRef, handleBoardScroll } = useBoardScrollPersistence({
    activeProjectId,
  })

  const derivedState = useProjectsBoardDerivedState({
    activeProjectTasks: boardState.activeProjectTasks,
    activeProjectArchivedTasks: boardState.activeProjectArchivedTasks,
    tasksByColumn: boardState.tasksByColumn,
  })

  const archiveActions = useProjectsBoardArchiveActions({ toast })

  const renderAssignees = useMemo(
    () => createRenderAssignees(boardState.memberDirectory),
    [boardState.memberDirectory]
  )

  return {
    boardState,
    derivedState,
    archiveActions,
    renderAssignees,
    boardViewportRef,
    handleBoardScroll,
  }
}
