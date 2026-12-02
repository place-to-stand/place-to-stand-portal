import 'server-only'

import { and, eq, isNull } from 'drizzle-orm'

import { db } from '@/lib/db'
import {
  companies,
  managedServiceApps,
  managedServiceConfigs,
} from '@/lib/db/schema'
import { toProjectSlug } from '@/lib/projects/sheet/project-service'

/** Models a new contract starts with (AI Gateway ids), as PTS's own runs. */
const DEFAULT_MODELS = {
  worker: 'zai/glm-5.3-flash',
  verify: 'google/gemini-3.8-flash',
  coordinator: 'google/gemini-3.8-flash',
}

/** A slug no live contract uses: `base`, else `base-2`, `base-3`, … */
async function uniqueContractSlug(base: string) {
  const used = new Set(
    (
      await db
        .select({ slug: managedServiceConfigs.slug })
        .from(managedServiceConfigs)
        // A handful of contracts: no need to narrow by prefix.
        .where(isNull(managedServiceConfigs.deletedAt))
    ).map(r => r.slug)
  )
  let slug = base
  for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`
  return slug
}

/**
 * Starts a contract (Setting up) with the projects to monitor, for a
 * client company or, with `companyId: null`, for our internal projects.
 * Returns its slug, or null when the company is gone or already has one.
 */
export async function createContract(input: {
  companyId: string | null
  name: string
  projectIds: string[]
}) {
  let name = input.name.trim()
  let base = toProjectSlug(name)
  if (input.companyId) {
    const [company] = await db
      .select({ name: companies.name, slug: companies.slug })
      .from(companies)
      .where(
        and(eq(companies.id, input.companyId), isNull(companies.deletedAt))
      )
    if (!company) return null
    name ||= company.name
    base = company.slug ?? toProjectSlug(company.name)
  }
  if (!name) return null
  const slug = await uniqueContractSlug(base)
  return db.transaction(async tx => {
    const [config] = await tx
      .insert(managedServiceConfigs)
      .values({
        name,
        slug,
        companyId: input.companyId,
        // The runner's name for the contract: in its finding keys and costs.
        runnerKey: slug,
        models: DEFAULT_MODELS,
        reviewPolicy: { reviewPolicy: 'required' },
      })
      .onConflictDoNothing()
      .returning({ id: managedServiceConfigs.id })
    if (!config) return null
    await tx
      .insert(managedServiceApps)
      .values(
        input.projectIds.map(projectId => ({ configId: config.id, projectId }))
      )
    return slug
  })
}
