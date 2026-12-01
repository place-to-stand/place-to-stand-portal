import 'server-only'

import { eq } from 'drizzle-orm'

import { roleCan } from '@/lib/auth/capabilities'
import type { AppUser } from '@/lib/auth/session'

import { db, uniqueViolation, type DbTx } from '@/lib/db'
import { projects } from '@/lib/db/schema'
import { generateUniqueProjectSlug } from '@/lib/projects/sheet/project-service'

const INSERT_RETRY_LIMIT = 3
export const PROJECT_SLUG_INDEX = 'idx_projects_slug'
/** Two saves took the portal's feedback at once; the second loses. */
export const PORTAL_FEEDBACK_INDEX = 'idx_projects_feedback_for_portal'
export const PORTAL_FEEDBACK_TAKEN =
  'Another project took the portal’s feedback at the same moment. Save again.'

/** The project's own fields as last saved, for the activity diff. */
export async function loadProjectFields(id: string) {
  const [row] = await db
    .select({
      name: projects.name,
      status: projects.status,
      type: projects.type,
      startsOn: projects.startsOn,
      endsOn: projects.endsOn,
      slug: projects.slug,
      ownerId: projects.ownerId,
    })
    .from(projects)
    .where(eq(projects.id, id))
    .limit(1)
  return row ?? null
}

/**
 * Inserts the project and its related rows in one transaction. A slug taken
 * between picking it and inserting rolls the whole transaction back and
 * retries with a fresh slug.
 */
export async function insertProject<Related>(
  values: Omit<typeof projects.$inferInsert, 'slug'>,
  baseSlug: string,
  writeRelated: (tx: DbTx, projectId: string) => Promise<Related>
): Promise<{ projectId: string; related: Related } | { error: string }> {
  for (let attempt = 0; attempt < INSERT_RETRY_LIMIT; attempt += 1) {
    const slug = await generateUniqueProjectSlug(baseSlug)
    try {
      return await db.transaction(async tx => {
        const [inserted] = await tx
          .insert(projects)
          .values({ ...values, slug })
          .returning({ id: projects.id })
        const related = await writeRelated(tx, inserted.id)
        return { projectId: inserted.id, related }
      })
    } catch (error) {
      if (uniqueViolation(error) === PROJECT_SLUG_INDEX) continue
      if (uniqueViolation(error) === PORTAL_FEEDBACK_INDEX) {
        return { error: PORTAL_FEEDBACK_TAKEN }
      }
      console.error('Failed to create project', error)
      return { error: 'Unable to create project.' }
    }
  }
  return { error: 'Could not generate a unique slug. Please try again.' }
}

/**
 * The feedback settings to save: none without `feedback.manage`, and the
 * portal's own feedback only on an internal project.
 */
export function feedbackToSave<T extends { forPortal: boolean }>(
  user: Pick<AppUser, 'role'>,
  input: { feedback?: T; projectType: string }
): T | undefined {
  if (!roleCan(user.role, 'feedback.manage') || !input.feedback) return
  return input.projectType === 'INTERNAL'
    ? input.feedback
    : { ...input.feedback, forPortal: false }
}
