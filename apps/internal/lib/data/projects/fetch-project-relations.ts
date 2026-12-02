import { personAvatarSql, personNameSql } from '@pts/db/names'
import { and, inArray, isNull, sql } from 'drizzle-orm'

import type {
  ClientCompanyView,
  GitHubRepoLinkSummary,
  ProjectOwner,
} from '@/lib/types'
import { db } from '@/lib/db'
import { users } from '@/lib/db/schema'

import type { MemberWithUser, RawTaskWithRelations } from './types'

import {
  loadClientRows,
  loadMemberRows,
  mapClientRows,
  mapMemberRows,
  type ClientRelationRow,
  type MemberRow,
} from './relations/clients'
import {
  buildAssigneeMap,
  loadTaskRows,
  mapTaskRowsToRaw,
  type LoadedTaskRows,
} from './relations/tasks'
import { getReposForProjects } from '@/lib/data/github-repos'
import { getIntegrationLinksForProjects } from '@/lib/data/project-integration-links'
import {
  toIntegrationLinkSummary,
  type ProjectIntegrationLinkSummary,
} from '@/lib/types/integrations'

type ProjectRelationsFetchArgs = {
  projectIds: string[]
  companyIds: string[]
  ownerIds: string[]
  /**
   * Archived tasks grow without bound and only the project Archive tab and
   * the task sheet need them; every other surface skips the query.
   */
  includeArchivedTasks?: boolean
  /** Only these tasks (see `loadTaskRows`). */
  taskIds?: string[]
  /**
   * Without `includeArchivedTasks`: these archived tasks only, so a link to
   * one from the board still opens its sheet.
   */
  archivedTaskIds?: string[]
}

export type ProjectRelationsFetchResult = {
  clients: ClientCompanyView[]
  owners: ProjectOwner[]
  members: MemberWithUser[]
  tasks: RawTaskWithRelations[]
  archivedTasks: RawTaskWithRelations[]
  githubReposByProject: Map<string, GitHubRepoLinkSummary[]>
  integrationLinksByProject: Map<string, ProjectIntegrationLinkSummary[]>
}

export async function loadOwners(ownerIds: string[]): Promise<ProjectOwner[]> {
  if (ownerIds.length === 0) {
    return []
  }

  const rows = await db
    .select({
      id: users.id,
      // Written table-qualified: drizzle drops the table name from an
      // interpolated column here, so `${users.id}` would bind to contacts.id.
      contact_id: sql<
        string | null
      >`(select c.id from contacts c where c.user_id = "users"."id" and c.deleted_at is null limit 1)`,
      full_name: personNameSql,
      avatar_url: personAvatarSql,
    })
    .from(users)
    .where(and(inArray(users.id, ownerIds), isNull(users.deletedAt)))

  return rows.map(row => ({
    id: row.id,
    contact_id: row.contact_id,
    full_name: row.full_name,
    avatar_url: row.avatar_url,
  }))
}

export async function fetchProjectRelations({
  projectIds,
  companyIds,
  ownerIds,
  includeArchivedTasks = false,
  taskIds,
  archivedTaskIds,
}: ProjectRelationsFetchArgs): Promise<ProjectRelationsFetchResult> {
  const clientDataPromise: Promise<[ClientRelationRow[], MemberRow[]]> =
    Promise.all([loadClientRows(companyIds), loadMemberRows(companyIds)])

  const taskDataPromise: Promise<[LoadedTaskRows, LoadedTaskRows]> =
    Promise.all([
      loadTaskRows(projectIds, { archived: false, taskIds }),
      includeArchivedTasks
        ? loadTaskRows(projectIds, { archived: true, taskIds })
        : archivedTaskIds?.length
          ? loadTaskRows(projectIds, {
              archived: true,
              taskIds: archivedTaskIds,
            })
          : Promise.resolve({ rows: [], assigneeRows: [] }),
    ])

  const githubReposPromise = getReposForProjects(projectIds)
  const integrationLinksPromise = getIntegrationLinksForProjects(projectIds)
  const ownersPromise = loadOwners(ownerIds)

  const [
    [clientRows, memberRows],
    [activeLoaded, archivedLoaded],
    githubReposMap,
    integrationLinksMap,
    owners,
  ] = await Promise.all([
    clientDataPromise,
    taskDataPromise,
    githubReposPromise,
    integrationLinksPromise,
    ownersPromise,
  ])

  const activeTaskRows = activeLoaded.rows
  const archivedTaskRows = archivedLoaded.rows
  const assigneesByTask = buildAssigneeMap([
    ...activeLoaded.assigneeRows,
    ...archivedLoaded.assigneeRows,
  ])

  const clients: ClientCompanyView[] = mapClientRows(clientRows)
  const members: MemberWithUser[] = mapMemberRows(memberRows)

  const tasks: RawTaskWithRelations[] = mapTaskRowsToRaw(
    activeTaskRows,
    assigneesByTask
  )
  const archivedTasks: RawTaskWithRelations[] = mapTaskRowsToRaw(
    archivedTaskRows,
    assigneesByTask
  )

  const githubReposByProject = new Map<string, GitHubRepoLinkSummary[]>()
  githubReposMap.forEach((repos, projectId) => {
    githubReposByProject.set(
      projectId,
      repos.map(repo => ({
        id: repo.id,
        repoFullName: repo.repoFullName,
        defaultBranch: repo.defaultBranch,
      }))
    )
  })

  const integrationLinksByProject = new Map<
    string,
    ProjectIntegrationLinkSummary[]
  >()
  integrationLinksMap.forEach((links, projectId) => {
    integrationLinksByProject.set(
      projectId,
      links.map(toIntegrationLinkSummary)
    )
  })

  return {
    clients,
    owners,
    members,
    tasks,
    archivedTasks,
    githubReposByProject,
    integrationLinksByProject,
  }
}
