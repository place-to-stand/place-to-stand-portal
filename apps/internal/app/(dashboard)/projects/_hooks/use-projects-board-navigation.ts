'use client'

import { useMemo } from 'react'

import type { ProjectWithRelations } from '@/lib/types'
import { getProjectClientSegment } from '@/lib/projects/board/board-utils'

export type ProjectsBoardNavigation = {
  boardHref: string
  activityHref: string
  archiveHref: string
  timeLogsHref: string
  feedbackReportsHref: string
  activityDisabled: boolean
  archiveDisabled: boolean
  timeLogsDisabled: boolean
  feedbackReportsDisabled: boolean
}

type UseProjectsBoardNavigationArgs = {
  activeProject: ProjectWithRelations | null
  clients: Array<{ id: string; slug: string | null }>
}

export function useProjectsBoardNavigation({
  activeProject,
  clients,
}: UseProjectsBoardNavigationArgs): ProjectsBoardNavigation {
  return useMemo(() => {
    const clientSlugLookup = new Map(
      clients.map(client => [client.id, client.slug ?? null])
    )

    const clientSegment =
      activeProject && getProjectClientSegment(activeProject, clientSlugLookup)

    const projectSlug = activeProject?.slug ?? null
    const projectPathBase =
      clientSegment && projectSlug
        ? `/projects/${clientSegment}/${projectSlug}`
        : null

    const defaultHref = '/projects'

    return {
      boardHref: projectPathBase ? `${projectPathBase}/tasks` : defaultHref,
      activityHref: projectPathBase
        ? `${projectPathBase}/activity`
        : defaultHref,
      archiveHref: projectPathBase ? `${projectPathBase}/archive` : defaultHref,
      timeLogsHref: projectPathBase
        ? `${projectPathBase}/time-logs`
        : defaultHref,
      feedbackReportsHref: projectPathBase
        ? `${projectPathBase}/feedback`
        : defaultHref,
      activityDisabled: !projectPathBase,
      archiveDisabled: !projectPathBase,
      timeLogsDisabled: !projectPathBase,
      feedbackReportsDisabled: !projectPathBase,
    }
  }, [activeProject, clients])
}
