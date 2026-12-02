/**
 * Canonical sheet deep-link builders. Everything that *generates* a link to
 * an entity sheet (tables, dashboards, cross-module anchors) goes through
 * these so shared URLs always point at the entity's canonical host page.
 * Inside the board, task links go through `buildBoardPath`
 * (lib/projects/board), which resolves client/project slugs and carries the
 * current query along; `boardTaskHref` below is the primitive it lands on,
 * for callers that already hold the slugs.
 */

import { BOARD_VIEW_SEGMENTS } from '@/lib/projects/board/board-constants'
import { PROJECT_SPECIAL_SEGMENTS } from '@/lib/projects/board/board-utils'

/** Links into an archive tab take `{ archived: true }`. */
type ArchiveOption = { archived?: boolean }

const listPath = (path: string, options?: ArchiveOption) =>
  options?.archived ? `${path}/archive` : path

export const contactSheetHref = (id: string, options?: ArchiveOption) =>
  `${listPath('/people', options)}?contact=${id}`

/** A company's sheet. (Old `&tab=` links still open it; the param is ignored.) */
export const companySheetHref = (id: string) => `/companies?company=${id}`

export const invoiceHref = (id: string, options?: ArchiveOption) =>
  `${listPath('/invoices', options)}?invoice=${id}`

export const hourBlockHref = (id: string, options?: ArchiveOption) =>
  `${listPath('/hour-blocks', options)}?hour-block=${id}`

/**
 * A project's task board. `clientSegment` is the client slug, or
 * `internal` / `personal` for those project types — see
 * `getProjectClientSegment` in lib/projects/board.
 */
export const projectBoardHref = (clientSegment: string, projectSlug: string) =>
  `/projects/${clientSegment}/${projectSlug}/${BOARD_VIEW_SEGMENTS.board}`

/** A task sheet on its project board; segments as for `projectBoardHref`. */
export const boardTaskHref = (
  clientSegment: string,
  projectSlug: string,
  taskId: string
) => `${projectBoardHref(clientSegment, projectSlug)}?task=${taskId}`

export const leadHref = (id: string, options?: ArchiveOption) =>
  `${listPath('/leads', options)}?lead=${id}`

/** A lead task's sheet, stacked over its lead's sheet. */
export const leadTaskHref = (leadId: string, taskId: string) =>
  `${leadHref(leadId)}&task=${taskId}`

/** Resolves server-side, so the link keeps working after archive/restore. */
export const submissionHref = (id: string, options?: ArchiveOption) =>
  `${listPath('/submissions', options)}?submission=${id}`

/** A feedback report's sheet over the Feedback list (or its archive). */
export const feedbackHref = (id: string, options?: ArchiveOption) =>
  `${listPath('/feedback', options)}?feedback=${id}`

/**
 * Rebuilds a page's query string for a server-side `redirect()`. Redirects
 * must carry the whole query across — the sheet stack and any filters live
 * there — not just the one param the route happens to care about.
 */
export const buildQuerySuffix = (
  searchParams: Record<string, string | string[] | undefined>
) => {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(searchParams)) {
    if (Array.isArray(value)) {
      value.forEach(entry => params.append(key, entry))
    } else if (value !== undefined) {
      params.set(key, value)
    }
  }
  const query = params.toString()
  return query ? `?${query}` : ''
}

type MyTasksView = 'board' | 'calendar'

export const myTaskHref = (taskId: string, view: MyTasksView = 'board') =>
  `/my/tasks/${view}?task=${taskId}`

/**
 * A project's board (tasks tab) from its slug, type and client slug: the
 * link time-log lists use. Null when the project can't be addressed.
 */
export const projectTasksHref = (project: {
  projectSlug: string | null
  projectType: string
  clientSlug: string | null
}) => {
  if (!project.projectSlug) return null
  if (project.projectType === 'INTERNAL') {
    return `/projects/${PROJECT_SPECIAL_SEGMENTS.INTERNAL}/${project.projectSlug}/tasks`
  }
  if (project.projectType === 'PERSONAL') {
    return `/projects/${PROJECT_SPECIAL_SEGMENTS.PERSONAL}/${project.projectSlug}/tasks`
  }
  if (!project.clientSlug) return null
  return `/projects/${project.clientSlug}/${project.projectSlug}/tasks`
}

/**
 * A project's sheet over the Projects list: for a project whose board can't
 * be addressed (its company isn't billed now, so it has no client slug).
 */
export const projectSheetHref = (id: string) => `/projects?project=${id}`

/** A task's sheet over the Projects list, when its board can't be addressed. */
export const taskSheetHref = (id: string) => `/projects?task=${id}`

/** A task's sheet over its project's board; null as for `projectTasksHref`. */
export const projectTaskHref = (
  project: Parameters<typeof projectTasksHref>[0],
  taskId: string
) => {
  const board = projectTasksHref(project)
  return board ? `${board}?task=${taskId}` : null
}

/** A managed-services contract's reports. */
export const managedContractHref = (slug: string) => `/managed-services/${slug}`

/** A managed-services run's sheet, over its contract's Runs tab. */
export const managedRunHref = (slug: string, id: string) =>
  `${managedContractHref(slug)}/runs?run=${id}`

/** A managed-services finding's sheet, over its contract's Findings tab. */
export const managedFindingHref = (slug: string, id: string) =>
  `${managedContractHref(slug)}/findings?finding=${id}`
