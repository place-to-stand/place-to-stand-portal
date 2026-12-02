'use server'

import { revalidatePath } from 'next/cache'
import { ensureClientCompany } from '@/lib/companies/billing/ensure-client-company'
import { eq } from 'drizzle-orm'

import { creatableProjectTypes, roleCan } from '@/lib/auth/capabilities'
import { type AppUser, requirePage } from '@/lib/auth/session'
import { logActivity } from '@/lib/activity/logger'
import { projectCreatedEvent, projectUpdatedEvent } from '@/lib/activity/events'
import { trackSettingsServerInteraction } from '@/lib/posthog/server'
import { db, uniqueViolation, type DbTx } from '@/lib/db'
import { projects } from '@/lib/db/schema'
import type { ProjectFeedbackSettings } from '@/lib/queries/feedback-settings'
import {
  assertValidProjectMemberIds,
  InvalidProjectMemberError,
  logProjectMembersChanged,
  writeProjectMembers,
} from '@/lib/projects/members'
import {
  logProjectFeedbackChanges,
  writeProjectFeedbackChanges,
} from '@/lib/projects/sheet/project-feedback-changes'
import { diffProjectFields } from '@/lib/projects/sheet/project-field-changes'
import {
  logProjectLinkChanges,
  prepareProjectLinkChanges,
  writeProjectLinkChanges,
  type PreparedLinkChanges,
  type WrittenLinkChanges,
} from '@/lib/projects/sheet/project-link-changes'
import {
  projectSchema,
  projectSlugExists,
  PROJECT_SAVED_ELSEWHERE,
  toProjectSlug,
  type ProjectActionResult,
  type ProjectInput,
} from '@/lib/projects/sheet/project-service'

import {
  describeSaveConflict,
  lockForSave,
  readSavedVersion,
  SaveConflictError,
} from '@/lib/sheets/save-conflict/server'

import {
  insertProject,
  loadProjectFields,
  PORTAL_FEEDBACK_INDEX,
  PORTAL_FEEDBACK_TAKEN,
  PROJECT_SLUG_INDEX,
  feedbackToSave,
} from './save-project-rows'
import {
  revalidateProjectDetailRoutes,
  revalidateProjectSettings,
} from './shared'

type RelatedWrites = {
  members: { added: string[]; removed: string[] }
  links: WrittenLinkChanges
  /** The feedback settings saved, when they changed. */
  feedback: ProjectFeedbackSettings | null
}

/**
 * Saves the whole project sheet — the project row, its members, GitHub repo
 * links and Vercel/Supabase links — in one database transaction. Every
 * outside check (GitHub, Vercel, Supabase) runs before the transaction opens;
 * activity rows are written after it commits.
 */
export async function saveProject(
  input: ProjectInput
): Promise<ProjectActionResult> {
  const user = await requirePage('projects.view_member')
  const parsed = projectSchema.safeParse(input)
  const canManage = roleCan(user.role, 'projects.manage')

  if (!parsed.success) {
    const { fieldErrors, formErrors } = parsed.error.flatten()
    const message =
      formErrors[0] ??
      // The Feedback section checks the same rules before it sends.
      fieldErrors.feedback?.[0] ??
      'Please correct the highlighted fields.'

    return { error: message, fieldErrors }
  }

  const {
    id,
    name,
    companyId: pickedCompanyId,
    projectType,
    status,
    startsOn,
    endsOn,
    slug,
  } = parsed.data

  // Without `projects.manage` the sheet can only create a project of a type
  // the role may create, owned by the user: no edits, client, members or
  // links.
  if (!canManage) {
    const allowed = creatableProjectTypes(user.role, [projectType])
    if (id || allowed.length === 0) {
      return { error: 'You can’t create that kind of project.' }
    }
  }
  const ownerId = canManage ? parsed.data.ownerId : user.id
  const memberIds = canManage ? parsed.data.memberIds : undefined
  const repoLinks = canManage ? parsed.data.repoLinks : undefined
  const integrationLinks = canManage ? parsed.data.integrationLinks : undefined
  const feedback = feedbackToSave(user, parsed.data)

  if (memberIds !== undefined) {
    try {
      await assertValidProjectMemberIds(memberIds)
    } catch (error) {
      if (error instanceof InvalidProjectMemberError) {
        return { error: error.message }
      }
      throw error
    }
  }

  const trimmedName = name.trim()
  const providedSlug = slug?.trim() ? toProjectSlug(slug.trim()) : null

  if (providedSlug && providedSlug.length < 3) {
    return { error: 'Slug must be at least 3 characters.' }
  }

  if (!trimmedName) {
    return { error: 'Project name is required.' }
  }

  const companyId = projectType === 'CLIENT' ? pickedCompanyId : null
  if (projectType === 'CLIENT') {
    const notClient = await ensureClientCompany(companyId)
    if (notClient)
      return { error: notClient, fieldErrors: { companyId: [notClient] } }
  }
  const fields = {
    name: trimmedName,
    companyId,
    status,
    type: projectType,
    startsOn: startsOn ?? null,
    endsOn: endsOn ?? null,
    ownerId: ownerId ?? null,
    // Only an internal project takes the portal's feedback, sent or not.
    ...(projectType === 'INTERNAL' ? {} : { feedbackForPortal: false }),
  }

  const result = await trackSettingsServerInteraction<ProjectActionResult>(
    {
      entity: 'project',
      mode: id ? 'edit' : 'create',
      targetId: id ?? null,
      metadata: { companyId, status },
    },
    async () => {
      // Reads and outside calls first: nothing is written until the
      // transaction, so a failed check leaves no half-saved project.
      const existing = id ? await loadProjectFields(id) : null
      if (id && !existing) {
        return { error: 'Project not found.' }
      }
      if (id && providedSlug) {
        if (await projectSlugExists(providedSlug, { excludeId: id })) {
          return { error: 'Another project already uses this slug.' }
        }
      }

      const links = await prepareProjectLinkChanges({
        user,
        projectId: id ?? null,
        companyId,
        repoLinks,
        integrationLinks,
      })
      if ('error' in links) {
        return { error: links.error }
      }

      const writeRelated = (tx: DbTx, projectId: string) =>
        writeRelatedRows(
          tx,
          projectId,
          user.id,
          memberIds,
          links.prepared,
          feedback
        )

      if (!id) {
        const created = await insertProject(
          { ...fields, createdBy: user.id },
          providedSlug ?? toProjectSlug(trimmedName),
          writeRelated
        )
        if ('error' in created) return created

        const event = projectCreatedEvent({ name: trimmedName, status })
        await logActivity({
          actorId: user.id,
          actorRole: user.role,
          verb: event.verb,
          summary: event.summary,
          targetType: 'PROJECT',
          targetId: created.projectId,
          targetProjectId: created.projectId,
          targetCompanyId: companyId,
          metadata: event.metadata,
        })
        await logRelatedChanges(user, created.projectId, created.related, {
          name: trimmedName,
          companyId,
        })
        return { projectId: created.projectId }
      }

      if (!existing) {
        return { error: 'Project not found.' }
      }

      let related: RelatedWrites
      let savedVersion: string | null
      try {
        ;({ related, savedVersion } = await db.transaction(async tx => {
          await lockForSave(tx, projects, id, parsed.data.expectedUpdatedAt)
          await tx
            .update(projects)
            // updatedAt moves the version even when only members or
            // links changed (the row itself may be unchanged).
            .set({
              ...fields,
              slug: providedSlug,
              updatedAt: new Date().toISOString(),
            })
            .where(eq(projects.id, id))
          const written = await writeRelated(tx, id)
          return {
            related: written,
            savedVersion: await readSavedVersion(tx, projects, id),
          }
        }))
      } catch (error) {
        if (error instanceof SaveConflictError) {
          return {
            error: PROJECT_SAVED_ELSEWHERE,
            conflict: await describeSaveConflict(
              user,
              'PROJECT',
              id,
              error,
              parsed.data.expectedUpdatedAt
            ),
          }
        }
        if (uniqueViolation(error) === PROJECT_SLUG_INDEX) {
          return { error: 'Another project already uses this slug.' }
        }
        if (uniqueViolation(error) === PORTAL_FEEDBACK_INDEX) {
          return { error: PORTAL_FEEDBACK_TAKEN }
        }
        console.error('Failed to update project', error)
        return { error: 'Unable to update project.' }
      }

      const { changedFields, details } = diffProjectFields(existing, {
        ...fields,
        slug: providedSlug,
      })
      if (changedFields.length > 0) {
        const event = projectUpdatedEvent({
          name: trimmedName,
          changedFields,
          details,
        })
        await logActivity({
          actorId: user.id,
          actorRole: user.role,
          verb: event.verb,
          summary: event.summary,
          targetType: 'PROJECT',
          targetId: id,
          targetProjectId: id,
          targetCompanyId: companyId,
          metadata: event.metadata,
        })
      }
      await logRelatedChanges(user, id, related, {
        name: trimmedName,
        companyId,
      })
      return { projectId: id, updatedAt: savedVersion ?? undefined }
    }
  )

  if (!result.error) {
    await revalidateProjectSettings()
    await revalidateProjectDetailRoutes()
    // The layout reads which project takes the portal's own feedback.
    if (feedback) revalidatePath('/', 'layout')
  }

  return result
}

/** Members (when the sheet sent them) and link changes, in the save's tx. */
async function writeRelatedRows(
  tx: DbTx,
  projectId: string,
  actorId: string,
  memberIds: string[] | undefined,
  prepared: PreparedLinkChanges,
  feedback: ProjectFeedbackSettings | undefined
): Promise<RelatedWrites> {
  // An omitted member list leaves the current members untouched.
  const members =
    memberIds === undefined
      ? { added: [], removed: [] }
      : await writeProjectMembers(tx, { actorId, projectId, memberIds })
  const links = await writeProjectLinkChanges(tx, projectId, prepared, actorId)
  return {
    members,
    links,
    feedback: await writeProjectFeedbackChanges(tx, projectId, feedback),
  }
}

async function logRelatedChanges(
  actor: Pick<AppUser, 'id' | 'role'>,
  projectId: string,
  related: RelatedWrites,
  project: { name: string; companyId: string | null }
) {
  await logProjectMembersChanged({ actor, projectId, ...related.members })
  await logProjectLinkChanges(actor, projectId, related.links)
  await logProjectFeedbackChanges(actor, projectId, related.feedback, project)
}
