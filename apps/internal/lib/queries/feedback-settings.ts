import 'server-only'

import { and, eq, isNull, ne, sql } from 'drizzle-orm'

import { db, type DbTx } from '@/lib/db'
import { projectIntegrationLinks, projects } from '@/lib/db/schema'

/** The one row the intake reads: is this project taking feedback, from where. */
export async function getFeedbackIntakeProject(projectId: string) {
  const [project] = await db
    .select({
      id: projects.id,
      enabled: projects.feedbackEnabled,
      origins: projects.feedbackOrigins,
      forPortal: projects.feedbackForPortal,
    })
    .from(projects)
    .where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
    .limit(1)

  if (!project) return null

  const links = await db
    .select({
      productionDomain: sql<
        string | null
      >`${projectIntegrationLinks.metadata} ->> 'productionDomain'`,
    })
    .from(projectIntegrationLinks)
    .where(
      and(
        eq(projectIntegrationLinks.projectId, projectId),
        eq(projectIntegrationLinks.provider, 'VERCEL'),
        isNull(projectIntegrationLinks.deletedAt)
      )
    )

  return {
    ...project,
    productionDomains: links.map(link => link.productionDomain),
  }
}

/** A project's feedback settings, for the project sheet. */
export async function getProjectFeedbackSettings(projectId: string) {
  const project = await getFeedbackIntakeProject(projectId)
  if (!project) return null
  return {
    enabled: project.enabled,
    origins: project.origins,
    forPortal: project.forPortal,
    productionDomains: project.productionDomains.filter(
      (domain): domain is string => Boolean(domain)
    ),
  }
}

export type ProjectFeedbackSettings = {
  enabled: boolean
  origins: string[]
  forPortal: boolean
}

/**
 * Writes a project's feedback settings inside the project sheet's save
 * transaction. Taking the portal's own feedback frees the project that had
 * it, so only one ever does. Returns the settings it replaced, or null when
 * the project is gone.
 */
export async function writeProjectFeedbackSettings(
  tx: DbTx,
  projectId: string,
  { enabled, origins, forPortal }: ProjectFeedbackSettings
): Promise<ProjectFeedbackSettings | null> {
  const [before] = await tx
    .select({
      enabled: projects.feedbackEnabled,
      origins: projects.feedbackOrigins,
      forPortal: projects.feedbackForPortal,
    })
    .from(projects)
    .where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
    .for('update')
  if (!before) return null
  if (forPortal && !before.forPortal) {
    await tx
      .update(projects)
      .set({ feedbackForPortal: false, updatedAt: sql`now()` })
      .where(
        and(eq(projects.feedbackForPortal, true), ne(projects.id, projectId))
      )
  }
  await tx
    .update(projects)
    .set({
      feedbackEnabled: enabled,
      feedbackOrigins: origins,
      feedbackForPortal: forPortal,
    })
    .where(eq(projects.id, projectId))
  return before
}

/** The project the portal's own Send feedback files into, when one is on. */
export async function getPortalFeedbackProjectId(): Promise<string | null> {
  const [row] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(
      and(
        eq(projects.feedbackForPortal, true),
        eq(projects.feedbackEnabled, true),
        isNull(projects.deletedAt)
      )
    )
    .limit(1)
  return row?.id ?? null
}
