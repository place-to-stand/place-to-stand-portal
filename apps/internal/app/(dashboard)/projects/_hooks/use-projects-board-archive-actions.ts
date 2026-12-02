import { useCallback, useState, useTransition } from 'react'

import { toastLink, type ToastOptions } from '@/components/ui/use-toast'

import { restoreTask } from '../actions'

type UseProjectsBoardArchiveActionsArgs = {
  toast: (options: ToastOptions) => void
}

type UseProjectsBoardArchiveActionsResult = {
  handleRestoreTask: (taskId: string) => void
  /** The task whose restore is saving, if any. */
  restoringTaskId: string | null
}

/** The Archive tab's one action: restore an archived task to the board. */
export function useProjectsBoardArchiveActions({
  toast,
}: UseProjectsBoardArchiveActionsArgs): UseProjectsBoardArchiveActionsResult {
  const [isRestoring, startRestore] = useTransition()
  const [pendingTaskId, setPendingTaskId] = useState<string | null>(null)

  const handleRestoreTask = useCallback(
    (taskId: string) => {
      if (pendingTaskId === taskId) {
        return
      }

      const errorTitle = 'Unable to restore task'
      setPendingTaskId(taskId)
      startRestore(async () => {
        try {
          const result = await restoreTask({ taskId })

          if (result.error) {
            toast({
              variant: 'destructive',
              title: errorTitle,
              description: result.error,
              link: toastLink('task', taskId),
            })
            return
          }

          toast({
            title: 'Task restored',
            description: 'The task has been returned to the project board.',
            link: toastLink('task', taskId),
          })
        } catch (error) {
          console.error('Restore task failed', error)
          toast({
            variant: 'destructive',
            title: errorTitle,
            description: 'An unexpected error occurred.',
            link: toastLink('task', taskId),
          })
        } finally {
          setPendingTaskId(null)
        }
      })
    },
    [pendingTaskId, startRestore, toast]
  )

  return {
    handleRestoreTask,
    restoringTaskId: isRestoring ? pendingTaskId : null,
  }
}
