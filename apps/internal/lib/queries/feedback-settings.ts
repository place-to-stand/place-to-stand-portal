import 'server-only'

import { and, eq, isNull, ne, sql } from 'drizzle-orm'

import { db } from '@/lib/db'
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

/** A project's feedback settings, for its Feedback tab. */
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

export async function updateProjectFeedbackSettings(
  projectId: string,
  {
    enabled,
    origins,
    forPortal,
  }: { enabled: boolean; origins: string[]; forPortal: boolean }
): Promise<{ id: string; name: string; companyId: string | null } | null> {
  return db.transaction(async tx => {
    const [live] = await tx
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
      .for('update')
    if (!live) return null
    // One project takes the portal's feedback: picking this one frees the last.
    if (forPortal) {
      await tx
        .update(projects)
        .set({ feedbackForPortal: false, updatedAt: sql`now()` })
        .where(
          and(eq(projects.feedbackForPortal, true), ne(projects.id, projectId))
        )
    }
    const rows = await tx
      .update(projects)
      .set({
        feedbackEnabled: enabled,
        feedbackOrigins: origins,
        feedbackForPortal: forPortal,
        updatedAt: sql`now()`,
      })
      .where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
      .returning({
        id: projects.id,
        name: projects.name,
        companyId: projects.companyId,
      })
    return rows[0] ?? null
  })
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
