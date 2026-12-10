'use server'

import { renamePersonForUser } from '@/lib/users/services/person'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { requireCrmUser, type AppUser } from '@/lib/auth/session'
import { logActivity } from '@/lib/activity/logger'
import {
  userPasswordChangedEvent,
  userUpdatedEvent,
} from '@/lib/activity/events'
import { sendPasswordChangedEmail } from '@/lib/email/auth-emails'
import { getSupabaseServerClient } from '@/lib/supabase/server'
import { getSupabaseServiceClient } from '@/lib/supabase/service'
import { clearMustResetPassword } from '@/lib/auth/must-reset-password'
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_TOO_LONG,
  PASSWORD_TOO_SHORT,
} from '@pts/portal-ui/auth-shell'
import { db } from '@/lib/db'
import { contacts } from '@/lib/db/schema'
import { and, eq, isNull } from 'drizzle-orm'
import { resolveAvatarUpdate } from '@/lib/users/user-service'

type UpdateProfileInput = {
  fullName: string
  email?: string | null
  password?: string | null
  avatarPath?: string | null
  avatarRemoved?: boolean
}

type UpdateProfileResult = {
  error?: string
  emailConfirmationSent?: boolean
}

const updateProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, 'Full name is required')
    .max(120, 'Full name must be 120 characters or fewer'),
  email: z
    .string()
    .trim()
    .email('Please enter a valid email address')
    .max(255, 'Email must be 255 characters or fewer')
    .optional(),
  password: z
    .string()
    .trim()
    .min(PASSWORD_MIN_LENGTH, PASSWORD_TOO_SHORT)
    .max(PASSWORD_MAX_LENGTH, PASSWORD_TOO_LONG)
    .optional(),
  avatarPath: z.string().trim().min(1).max(255).optional(),
  avatarRemoved: z.boolean().optional(),
})

export async function updateProfile(
  input: UpdateProfileInput
): Promise<UpdateProfileResult> {
  const user = await requireCrmUser()

  const cleanedInput = {
    fullName: input.fullName?.trim() ?? '',
    email: input.email?.trim() ? input.email.trim() : undefined,
    password: input.password?.trim() ? input.password.trim() : undefined,
    avatarPath: input.avatarPath?.trim() ? input.avatarPath.trim() : undefined,
    avatarRemoved: input.avatarRemoved ?? false,
  }

  const parsed = updateProfileSchema.safeParse(cleanedInput)

  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ?? 'Invalid profile update payload.',
    }
  }

  const { fullName, email, password, avatarPath, avatarRemoved } = parsed.data
  const isEmailChange =
    email && email.toLowerCase() !== user.email.toLowerCase()
  const supabase = getSupabaseServerClient()
  const supabaseAdmin = getSupabaseServiceClient()

  const avatarResolution = await resolveAvatarUpdate({
    client: supabaseAdmin,
    userId: user.id,
    currentAvatarPath: user.avatar_url ?? null,
    incomingAvatarPath: avatarPath ?? null,
    removeRequested: avatarRemoved,
  })

  if (avatarResolution.error) {
    return { error: avatarResolution.error }
  }

  const nextAvatarPath = avatarResolution.nextAvatarPath

  try {
    await db.transaction(async tx => {
      // Your photo is your person's.
      await tx
        .update(contacts)
        .set({ avatarUrl: nextAvatarPath, updatedAt: new Date().toISOString() })
        .where(and(eq(contacts.userId, user.id), isNull(contacts.deletedAt)))
      // Your name is your person's (contact's) name.
      await renamePersonForUser(tx, user.id, fullName)
    })
  } catch (error) {
    console.error('Failed to update profile row', error)
    return { error: 'Unable to persist profile changes.' }
  }

  const userMetadata = { full_name: fullName, avatar_url: nextAvatarPath }

  const { error: authError } = await supabase.auth.updateUser({
    data: userMetadata,
    ...(password ? { password } : {}),
    ...(isEmailChange ? { email } : {}),
  })

  if (authError) {
    console.error('Failed to update auth profile', authError)
    return { error: authError.message }
  }

  // A new password also settles a pending forced reset; refresh the session
  // so the proxy, which reads the token, sees the flag gone.
  if (password) {
    try {
      await clearMustResetPassword(user.id)
      await supabase.auth.refreshSession()
    } catch (error) {
      console.error('Failed to clear the password reset flag', error)
    }
  }

  await logProfileActivity({
    user,
    fullName,
    email: isEmailChange ? email : undefined,
    nextAvatarPath,
    passwordChanged: Boolean(password),
  })

  // Goes to the address on file, not `email`: a new address is unconfirmed at
  // this point, so notifying it would tell whoever owns it about a change to an
  // account that isn't theirs yet — and leave the real owner unaware.
  if (password) {
    try {
      await sendPasswordChangedEmail(user.email)
    } catch (error) {
      console.error('Failed to send password changed email', error)
    }
  }

  revalidatePath('/people')
  revalidatePath('/people/users')

  return { emailConfirmationSent: Boolean(isEmailChange) }
}

type ProfileActivityArgs = {
  user: AppUser
  fullName: string
  /** Only set when the address actually changed. */
  email: string | undefined
  nextAvatarPath: string | null
  passwordChanged: boolean
}

/**
 * One row per semantic change: profile fields land on USER_UPDATED (same
 * shape as the person sheet's sign-in save) and a password change gets its
 * own USER_PASSWORD_CHANGED row. Avatar is recorded as a presence flag, never
 * the storage path.
 */
async function logProfileActivity(args: ProfileActivityArgs) {
  const { user } = args
  const changedFields: string[] = []
  const before: Record<string, unknown> = {}
  const after: Record<string, unknown> = {}

  const previousFullName = user.full_name ?? null
  if (previousFullName !== args.fullName) {
    changedFields.push('name')
    before.fullName = previousFullName
    after.fullName = args.fullName
  }

  if (args.email) {
    changedFields.push('email')
    before.email = user.email
    after.email = args.email
  }

  const previousAvatar = user.avatar_url ?? null
  if (previousAvatar !== args.nextAvatarPath) {
    changedFields.push('avatar')
    before.hasAvatar = Boolean(previousAvatar)
    after.hasAvatar = Boolean(args.nextAvatarPath)
  }

  const displayName = args.fullName || previousFullName || user.email

  if (changedFields.length > 0) {
    const event = userUpdatedEvent({
      fullName: displayName,
      changedFields,
      details: { before, after },
    })

    await logActivity({
      actorId: user.id,
      actorRole: user.role,
      verb: event.verb,
      summary: event.summary,
      targetType: 'USER',
      targetId: user.id,
      metadata: event.metadata,
    })
  }

  if (args.passwordChanged) {
    const event = userPasswordChangedEvent({
      fullName: displayName,
      context: 'profile',
    })

    await logActivity({
      actorId: user.id,
      actorRole: user.role,
      verb: event.verb,
      summary: event.summary,
      targetType: 'USER',
      targetId: user.id,
      metadata: event.metadata,
    })
  }
}
