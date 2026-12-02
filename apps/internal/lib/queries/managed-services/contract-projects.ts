import 'server-only'

import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  isNull,
  notInArray,
} from 'drizzle-orm'

import { db } from '@/lib/db'
import { companies, managedServiceConfigs, projects } from '@/lib/db/schema'

/**
 * Picking a contract's owner and projects. A contract belongs to a client
 * company and monitors its projects, or to no company (`null`) and monitors
 * our internal projects.
 */

type ProjectOption = { id: string; name: string }

/** Where a contract's projects come from: a company's, or internal ones. */
const ownedBy = (companyId: string | null) =>
  companyId ? eq(projects.companyId, companyId) : eq(projects.type, 'INTERNAL')

/**
 * For New contract: companies without a contract, with their projects, and
 * the internal projects (any number of internal contracts can share them).
 */
export async function listContractCandidates() {
  const taken = db
    .select({ id: managedServiceConfigs.companyId })
    .from(managedServiceConfigs)
    .where(
      and(
        isNull(managedServiceConfigs.deletedAt),
        // An internal contract's null would make NOT IN match nothing.
        isNotNull(managedServiceConfigs.companyId)
      )
    )
  const [rows, internalProjects] = await Promise.all([
    db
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
      .orderBy(asc(companies.name), asc(projects.name)),
    listOwnerProjects(null),
  ])
  const byCompany = new Map<
    string,
    { companyId: string; name: string; projects: ProjectOption[] }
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
  return { companies: [...byCompany.values()], internalProjects }
}

/** A company's projects, or the internal ones for `null`. */
export async function listOwnerProjects(
  companyId: string | null
): Promise<ProjectOption[]> {
  return db
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .where(and(ownedBy(companyId), isNull(projects.deletedAt)))
    .orderBy(asc(projects.name))
}

/** The contract's company: `null` for an internal contract. */
export async function contractOwner(contractId: string) {
  const [row] = await db
    .select({ companyId: managedServiceConfigs.companyId })
    .from(managedServiceConfigs)
    .where(
      and(
        eq(managedServiceConfigs.id, contractId),
        isNull(managedServiceConfigs.deletedAt)
      )
    )
  return row ?? null
}

/** The projects a contract can monitor, for its Setup tab. */
export async function listContractProjectOptions(contractId: string) {
  const owner = await contractOwner(contractId)
  return owner ? listOwnerProjects(owner.companyId) : []
}

/** Whether every project is one the owner's contract may monitor. */
export const projectsBelongTo = async (
  companyId: string | null,
  projectIds: string[]
) => {
  if (!projectIds.length) return true
  const rows = await db
    .select({ id: projects.id })
    .from(projects)
    .where(
      and(
        inArray(projects.id, projectIds),
        ownedBy(companyId),
        isNull(projects.deletedAt)
      )
    )
  return rows.length === new Set(projectIds).size
}
