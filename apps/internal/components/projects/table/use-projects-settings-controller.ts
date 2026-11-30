import { useState, useTransition } from 'react'

import {
  restoreProject as restoreProjectAction,
  softDeleteProject,
} from '@/app/(dashboard)/projects/project-sheet-actions'
import { useArchivedToast } from '@/components/table/use-archived-toast'
import { toastLink, type ToastOptions } from '@/components/ui/use-toast'

import type { ProjectWithClient } from './types'

type ToastFn = (props: ToastOptions) => void

type UseProjectsSettingsControllerParams = {
  toast: ToastFn
  onRefresh: () => void
}

type UseProjectsSettingsControllerReturn = {
  sheetOpen: boolean
  selectedProject: ProjectWithClient | null
  pendingDeleteId: string | null
  pendingRestoreId: string | null
  isPending: boolean
  openEdit: (project: ProjectWithClient) => void
  handleSheetOpenChange: (open: boolean) => void
  handleSheetComplete: () => void
  requestDelete: (project: ProjectWithClient) => void
  restoreProject: (project: ProjectWithClient) => void
}

export function useProjectsSettingsController({
  toast,
  onRefresh,
}: UseProjectsSettingsControllerParams): UseProjectsSettingsControllerReturn {
  const archivedToast = useArchivedToast()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [selectedProject, setSelectedProject] =
    useState<ProjectWithClient | null>(null)
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)
  const [pendingRestoreId, setPendingRestoreId] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const openEdit = (project: ProjectWithClient) => {
    setSelectedProject(project)
    setSheetOpen(true)
  }

  const handleSheetOpenChange = (open: boolean) => {
    setSheetOpen(open)
    if (!open) {
      setSelectedProject(null)
    }
  }

  const handleSheetComplete = () => {
    setSheetOpen(false)
    setSelectedProject(null)
    onRefresh()
  }

  const requestDelete = (target: ProjectWithClient) => {
    if (target.deleted_at || isPending) {
      return
    }

    const project = target
    setPendingDeleteId(project.id)

    startTransition(async () => {
      try {
        const result = await softDeleteProject({ id: project.id })

        if (result.error) {
          toast({
            title: 'Unable to delete project',
            description: result.error,
            variant: 'destructive',
            link: toastLink('project', project.id),
          })
          return
        }

        archivedToast({
          entity: 'project',
          ids: [project.id],
          restoredLink: 'project',
          name: project.name,
          title: 'Project archived',
          description: `${project.name} is hidden from active views but remains in historical reporting.`,
          link: toastLink('project', project.id, { archived: true }),
        })
        onRefresh()
      } finally {
        setPendingDeleteId(null)
      }
    })
  }

  const restoreProject = (project: ProjectWithClient) => {
    if (!project.deleted_at || isPending) {
      return
    }

    setPendingRestoreId(project.id)
    startTransition(async () => {
      try {
        const result = await restoreProjectAction({ id: project.id })

        if (result.error) {
          toast({
            title: 'Unable to restore project',
            description: result.error,
            variant: 'destructive',
            link: toastLink('project', project.id),
          })
          return
        }

        toast({
          title: 'Project restored',
          description: `${project.name} is active again.`,
          link: toastLink('project', project.id),
        })
        onRefresh()
      } finally {
        setPendingRestoreId(null)
      }
    })
  }

  return {
    sheetOpen,
    selectedProject,
    pendingDeleteId,
    pendingRestoreId,
    isPending,
    openEdit,
    handleSheetOpenChange,
    handleSheetComplete,
    requestDelete,
    restoreProject,
  }
}
