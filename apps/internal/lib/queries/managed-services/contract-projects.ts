import 'server-only'

import { and, asc, eq, inArray, isNull, notInArray } from 'drizzle-orm'

import { db } from '@/lib/db'
import { companies, managedServiceConfigs, projects } from '@/lib/db/schema'

/** Picking a contract's company and projects. */

/** Companies without a contract, with their projects, for New contract. */
export async function listContractCandidates() {
  const taken = db
    .select({ id: managedServiceConfigs.companyId })
    .from(managedServiceConfigs)
    .where(isNull(managedServiceConfigs.deletedAt))
  const rows = await db
    .select({
      companyId: companies.id,
      companyName: companies.name,
      projectId: projects.id,
      projectName: projects.name,
    })
    .from(projects)
    .innerJoin(companies, eq(companies.id, projects.companyId))
    .where(
      and(
        isNull(projects.deletedAt),
        isNull(companies.deletedAt),
        notInArray(companies.id, taken)
      )
    )
    .orderBy(asc(companies.name), asc(projects.name))
  const byCompany = new Map<
    string,
    {
      companyId: string
      name: string
      projects: { id: string; name: string }[]
    }
  >()
  for (const r of rows) {
    const c = byCompany.get(r.companyId) ?? {
      companyId: r.companyId,
      name: r.companyName,
      projects: [],
    }
    c.projects.push({ id: r.projectId, name: r.projectName })
    byCompany.set(r.companyId, c)
  }
  return [...byCompany.values()]
}

/** The company's projects, for picking which to monitor. */
export async function listCompanyProjects(companyId: string) {
  return db
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .where(and(eq(projects.companyId, companyId), isNull(projects.deletedAt)))
    .orderBy(asc(projects.name))
}

export const projectsBelongTo = async (
  companyId: string,
  projectIds: string[]
) => {
  if (!projectIds.length) return true
  const rows = await db
    .select({ id: projects.id })
    .from(projects)
    .where(
      and(
        inArray(projects.id, projectIds),
        eq(projects.companyId, companyId),
        isNull(projects.deletedAt)
      )
    )
  return rows.length === new Set(projectIds).size
}
