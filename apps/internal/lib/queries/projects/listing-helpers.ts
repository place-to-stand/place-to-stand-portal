import { clientEndedAtSql } from '@pts/db/client-state'
import { personNameSql } from '@pts/db/names'
import { companies, projects, users } from '@/lib/db/schema'
import type { ProjectStatusValue } from '@/lib/constants'
import type { ProjectTypeValue } from '@/lib/types'
import type { ProjectOwnerSummary } from '@/lib/projects/sheet/project-sheet-form'
export type { ProjectOwnerSummary } from '@/lib/projects/sheet/project-sheet-form'
import type { ParsedSort } from '@/lib/pagination/sort'
import type { ProjectSortField } from './sort'

/** A project row as these queries select it (`projectFields`): every column
 * but the feedback settings, which only the project sheet's Feedback section reads. */
export type SelectProject = Omit<
  typeof projects.$inferSelect,
  'feedbackEnabled' | 'feedbackOrigins' | 'feedbackForPortal'
>

export const projectFields = {
  id: projects.id,
  companyId: projects.companyId,
  name: projects.name,
  status: projects.status,
  type: projects.type,
  startsOn: projects.startsOn,
  endsOn: projects.endsOn,
  slug: projects.slug,
  createdBy: projects.createdBy,
  ownerId: projects.ownerId,
  createdAt: projects.createdAt,
  updatedAt: projects.updatedAt,
  deletedAt: projects.deletedAt,
} as const

export type ProjectClientSummary = {
  id: string
  name: string
  deletedAt: string | null
}

export type ProjectsSettingsListItem = SelectProject & {
  client: ProjectClientSummary | null
  owner: ProjectOwnerSummary | null
}

export type ListProjectsForSettingsInput = {
  status?: 'active' | 'archived'
  search?: string | null
  /** Rows to skip (offset paging: `(page - 1) * limit`). */
  offset?: number | null
  limit?: number | null
  sort?: ParsedSort<ProjectSortField>
}

export type ProjectsSettingsResult = {
  items: ProjectsSettingsListItem[]
  /** Rows matching the active filters/search (drives `Showing N of M`). */
  totalCount: number
  /** Rows on the tab regardless of filters/search (the `M`). */
  unfilteredTotalCount: number
  clients: ProjectClientSummary[]
}

export const projectGroupByColumns = [
  projects.id,
  projects.name,
  projects.status,
  projects.slug,
  projects.companyId,
  projects.type,
  projects.createdBy,
  projects.ownerId,
  projects.startsOn,
  projects.endsOn,
  projects.createdAt,
  projects.updatedAt,
  projects.deletedAt,
  companies.id,
  companies.name,
  clientEndedAtSql,
  users.id,
  personNameSql,
  users.email,
] as const

export const projectSelection = {
  id: projects.id,
  name: projects.name,
  status: projects.status,
  slug: projects.slug,
  companyId: projects.companyId,
  type: projects.type,
  createdBy: projects.createdBy,
  ownerId: projects.ownerId,
  startsOn: projects.startsOn,
  endsOn: projects.endsOn,
  createdAt: projects.createdAt,
  updatedAt: projects.updatedAt,
  deletedAt: projects.deletedAt,
} as const

export type ProjectSelectionResult = {
  id: string
  name: string
  status: ProjectStatusValue
  slug: string | null
  companyId: string | null
  type: ProjectTypeValue
  createdBy: string | null
  ownerId: string | null
  startsOn: string | null
  endsOn: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}
