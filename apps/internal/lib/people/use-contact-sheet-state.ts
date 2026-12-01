'use client'

import { useArchivedToast } from '@/components/table/use-archived-toast'
import { useOpenRef } from '@/lib/sheets/use-open-ref'
import { useCallback, useEffect, useRef, useState, useTransition } from 'react'
import { useForm } from 'react-hook-form'
import { useQueryClient } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'

import { toastLink, useToast } from '@/components/ui/use-toast'
import { currentMonthStartUtc } from '@/lib/billing/months'
import { useUnsavedChangesWarning } from '@/lib/hooks/use-unsaved-changes-warning'
import { useSaveConflict } from '@/lib/sheets/save-conflict/use-save-conflict'
import {
  savePersonSheetAction,
  softDeleteContact,
} from '@/app/(dashboard)/people/actions'
import { getJson } from '@/lib/http/get-json'
import { CONTACT_OPTIONS_QUERY_KEY } from '@/components/contacts/contact-link-picker'
import type { ContactSheetData } from '@/lib/queries/contacts'
import type { PersonSignInDetails } from '@/lib/people/person-sign-in-details'
import { useViewerAccess } from '@/components/providers/viewer-access-provider'
import type { PortalAccountSummary } from '@/lib/queries/users/portal-account'
import { canSeePortalAccess } from '@/lib/people/portal-visibility'
import { PERSON_WITH_SIGN_IN_ADMIN_ONLY } from '@/lib/people/person-sheet-copy'
import type { RoleMonthOption } from '@/lib/users/role-months'
import { USER_ROLES } from '@/lib/users/user-validation'
import type { ContactsTableContact } from '@/lib/people/use-contacts-table-state'
import { PENDING_REASON } from '@/lib/forms/form-controls'
import type { SheetSaveMode } from '@/lib/sheets/save-mode'
import { useSaveAndStay } from '@/lib/sheets/use-save-and-stay'

/** The record handed to `onCreated` (and to a host picker underneath). */
export type CreatedContact = ContactSheetInput

const contactFormSchema = z.object({
  email: z.union([
    z.string().trim().email({ message: 'Enter a valid email' }),
    z.literal(''),
  ]),
  name: z.string().min(1, 'Name is required').max(160),
  phone: z.string().max(40).optional(),
  linkedinUrl: z.string().max(255).optional(),
  /** Rich text (TipTap HTML), loaded with the sheet. */
  notes: z.string().max(20000).optional(),
  /** Every company they belong to, staged until Save. */
  companies: z.array(
    z.object({
      companyId: z.string().uuid(),
      companyName: z.string(),
      title: z.string().max(160),
      /** Set on the company sheet; shown read-only here. */
      isPrimary: z.boolean(),
      portalAccess: z.boolean(),
      clientCompanyId: z.string().nullable(),
      clientName: z.string().nullable(),
      /** Billed before, not now: its portal access returns if billing restarts. */
      formerClient: z.boolean().optional(),
      billingType: z.enum(['prepaid', 'net_30']).nullable().optional(),
      /** The agency's own company: its people are staff (Access: no client portal). */
      isStaff: z.boolean().optional(),
      /** The company or its client is archived: shown muted, kept on save. */
      archived: z.boolean().optional(),
    })
  ),
  /** Their photo: a staged upload's path, saved with the sheet. */
  avatarPath: z.string().trim().max(255).nullable().optional(),
  avatarRemoved: z.boolean().optional(),
  /** Their sign-in (admins only): can they sign in, and as what. */
  signIn: z
    .object({
      enabled: z.boolean(),
      role: z.enum(USER_ROLES),
      /** The month a role change starts (month start). */
      effectiveFrom: z.string(),
    })
    .optional(),
})

export type ContactCompanyEntry = z.infer<
  typeof contactFormSchema
>['companies'][number]

export type ContactFormData = z.infer<typeof contactFormSchema>

/** Minimal contact data needed for the sheet form */
export type ContactSheetInput = {
  id: string
  email: string | null
  name: string
  phone: string | null
  userId: string | null
  // Sales profile. Optional so older callers (pickers handing back a
  // just-created contact) still type-check; the sheet treats missing as empty.
  jobTitle?: string | null
  linkedinUrl?: string | null
  companyId?: string | null
  companyName?: string | null
}

export type UseContactSheetStateOptions = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onComplete: () => void
  /** Fires once with the new contact after a successful create (not on edit). */
  onCreated?: (contact: CreatedContact) => void
  /** Name prefill for the create sheet (create-from-picker). */
  initialName?: string
  /** Company prefill for the create sheet (only the id; the picker names it). */
  initialCompanyId?: string
  contact?: ContactsTableContact | ContactSheetInput | null
}

export function useContactSheetState({
  open,
  onOpenChange,
  onComplete,
  onCreated,
  initialName,
  initialCompanyId,
  contact,
}: UseContactSheetStateOptions) {
  const [isTransitionPending, startTransition] = useTransition()
  const isPending = isTransitionPending
  // An edit's Companies list arrives after the sheet opens. Until it has,
  // a save leaves their companies alone rather than sending an empty list.
  const [companiesLoaded, setCompaniesLoaded] = useState(false)
  const [companiesLoadFailed, setCompaniesLoadFailed] = useState(false)
  // The person's `updated_at` as loaded: Save sends it back, and the server
  // refuses if someone else saved them since.
  const saveConflict = useSaveConflict()
  // A keep-open save or Load theirs reloads the person from the server
  // (bumps the token); Save waits until that read lands.
  const [reloadToken, setReloadToken] = useState(0)
  const [isReloading, setIsReloading] = useState(false)
  const reloadingRef = useRef(false)
  // Their live sign-in's role as saved (null: they can't sign in). Shown
  // read-only in Access to people who can't change sign-ins.
  const [savedSignInRole, setSavedSignInRole] = useState<
    'ADMIN' | 'SALES' | 'CLIENT' | null
  >(null)

  const { toast } = useToast()
  const archivedToast = useArchivedToast()
  const openRef = useOpenRef(open)
  const queryClient = useQueryClient()
  const isEditing = Boolean(contact?.id)
  // Sign-ins and portal access are for people who manage clients
  // (admins). undefined = loading (or none to load).
  const { role: viewerRole } = useViewerAccess()
  const canManageSignIn = canSeePortalAccess(viewerRole)
  const signInUserId = canManageSignIn ? (contact?.userId ?? null) : null
  const [signInAccount, setSignInAccount] = useState<
    PortalAccountSummary | null | undefined
  >(undefined)
  const [roleMonths, setRoleMonths] = useState<RoleMonthOption[]>([])
  // Someone who can sign in is edited by admins only (the server agrees).
  const readOnly = isEditing && !canManageSignIn && Boolean(contact?.userId)
  const [isAvatarUploading, setIsAvatarUploading] = useState(false)

  const form = useForm<ContactFormData>({
    resolver: zodResolver(contactFormSchema),
    defaultValues: {
      email: '',
      name: '',
      phone: '',
      linkedinUrl: '',
      notes: '',
      companies: [],
    },
  })

  // Opening the sheet changes the URL, so the list re-renders and hands over
  // a new copy of the same person. Key the load on their id, not that copy,
  // or the Companies list clears and reloads while the sheet slides in.
  const contactRef = useRef(contact)
  useEffect(() => {
    contactRef.current = contact
  })
  const contactKey = contact?.id ?? null
  const lastLoad = useRef<{ key: string | null; token: number }>({
    key: null,
    token: 0,
  })

  // Initialize the form and load the person's companies when the sheet opens
  useEffect(() => {
    if (!open) {
      return
    }

    const contact = contactRef.current
    const contactId = contact?.id
    // A keep-open save only re-reads the person: the form already holds
    // what was saved (and anything typed since stays).
    const rereadOnly =
      lastLoad.current.key === contactKey &&
      lastLoad.current.token !== reloadToken
    lastLoad.current = { key: contactKey, token: reloadToken }

    if (!rereadOnly) {
      form.reset({
        avatarPath: null,
        avatarRemoved: false,
        // No sign-in yet: off, and Client if they turn it on. Shown on create
        // too, so a new person can get a sign-in in the same Save.
        signIn: canManageSignIn
          ? {
              enabled: false,
              role: 'CLIENT',
              effectiveFrom: currentMonthStartUtc(),
            }
          : undefined,
        email: contact?.email ?? '',
        name: contact?.name ?? initialName ?? '',
        phone: contact?.phone ?? '',
        linkedinUrl: contact?.linkedinUrl ?? '',
        // Notes come with the sheet's own read below, not the list's copy.
        notes: '',
        // A create from a company (e.g. the lead sheet) starts there; the
        // picker names it.
        companies:
          !contact && initialCompanyId
            ? [
                {
                  companyId: initialCompanyId,
                  companyName: '',
                  title: '',
                  isPrimary: false,
                  portalAccess: false,
                  clientCompanyId: null,
                  clientName: null,
                },
              ]
            : [],
      })

      // Reset state - intentional setState during effect to sync UI with prop changes
      setCompaniesLoaded(!contactId)
      setCompaniesLoadFailed(false)
      saveConflict.seed(null)
      setSavedSignInRole(
        contact && 'signInRole' in contact ? (contact.signInRole ?? null) : null
      )
    }
    if (!contactId) {
      return
    }

    let cancelled = false
    getJson<ContactSheetData>(`/api/contacts/${contactId}/sheet`)
      .then(data => {
        if (cancelled) return
        setCompaniesLoaded(true)
        setIsReloading(false)
        // Load theirs, then typed again while it loaded: keep the edits and
        // the old version, so Save reports the conflict instead.
        const reloading = reloadingRef.current
        reloadingRef.current = false
        if (reloading && form.formState.isDirty) return
        if (data.person) {
          saveConflict.seed(data.person.updatedAt)
          setSavedSignInRole(data.person.signInRole)
          // The sheet opened with the list's copy of their details, which
          // can be older than this read: show the saved ones (the version
          // Save checks against), unless already edited.
          const saved = {
            name: data.person.name,
            email: data.person.email ?? '',
            phone: data.person.phone ?? '',
            linkedinUrl: data.person.linkedinUrl ?? '',
            notes: data.person.notes ?? '',
          }
          for (const key of Object.keys(saved) as (keyof typeof saved)[]) {
            const untouched =
              (form.getValues(key) ?? '') ===
              (form.formState.defaultValues?.[key] ?? '')
            if (untouched) form.resetField(key, { defaultValue: saved[key] })
          }
        }
        form.resetField('avatarPath', { defaultValue: data.avatarUrl })
        // Loaded after the reset: becomes the saved state, not an edit.
        form.resetField('companies', {
          defaultValue: data.memberships.map(membership => ({
            companyId: membership.companyId,
            companyName: membership.companyName,
            title: membership.title ?? '',
            isPrimary: membership.isPrimary,
            portalAccess: membership.portalAccess,
            clientCompanyId: membership.clientCompanyId,
            clientName: membership.clientName,
            formerClient: membership.formerClient,
            billingType: membership.billingType,
            isStaff: membership.isStaff,
            archived: membership.archived,
          })),
        })
      })
      .catch(err => {
        console.error('Failed to fetch contact sheet data:', err)
        if (!cancelled) {
          setCompaniesLoadFailed(true)
          setIsReloading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [
    open,
    contactKey,
    reloadToken,
    form,
    initialName,
    initialCompanyId,
    canManageSignIn,
    saveConflict,
  ])

  // Their sign-in, loaded after the reset like the companies: it becomes
  // the saved state of the Sign-in fields, not an edit.
  const loadSignIn = useCallback(async () => {
    if (!signInUserId) return
    try {
      const { account, roleMonths: months } =
        await getJson<PersonSignInDetails>(`/api/users/${signInUserId}/sign-in`)
      setSignInAccount(account)
      setRoleMonths(months)
      if (account) {
        // The saved state of the Sign-in fields. A whole-form reset (keeping
        // anything already edited): the Sign-in controls mount only once the
        // account is known, and resetField skips fields not yet registered.
        // Built from the saved values, not the current ones: else whatever
        // was typed meanwhile would become "saved" and the sheet could close
        // without asking.
        form.reset(
          {
            ...(structuredClone(
              form.control._defaultValues
            ) as ContactFormData),
            signIn: {
              enabled: !account.disabledAt && !account.deletedAt,
              role: account.role,
              effectiveFrom: currentMonthStartUtc(),
            },
          },
          { keepDirtyValues: true }
        )
      }
    } catch (error) {
      console.error('Failed to load sign-in:', error)
      setSignInAccount(null)
    }
  }, [form, signInUserId])

  // Reload whenever the form is reset (the effect above runs on the same
  // inputs), so a refreshed person never leaves the Sign-in fields at their
  // blank defaults.
  useEffect(() => {
    if (!open || !signInUserId) return
    // oxlint-disable-next-line react-compiler/set-state-in-effect -- clears the sign-in before reloading it for a refreshed person
    setSignInAccount(undefined)
    void loadSignIn()
  }, [
    open,
    contactKey,
    reloadToken,
    initialName,
    initialCompanyId,
    signInUserId,
    loadSignIn,
  ])

  const contactDisplayName = contact?.name || contact?.email || 'this person'
  const sheetTitle = isEditing ? 'Edit person' : 'Create person'

  // Unsaved changes warning
  const { requestConfirmation, dialog: unsavedChangesDialog } =
    useUnsavedChangesWarning({ isDirty: form.formState.isDirty })

  const { stay, isReopening } = useSaveAndStay(
    'contact',
    contact?.id ?? null,
    open
  )
  // Save checks the version the sheet read; until that read lands (or if
  // it failed) there is nothing to check against, so Save waits.
  const notRead = isEditing && !companiesLoaded
  const submitDisabled =
    isPending ||
    isReopening ||
    isReloading ||
    notRead ||
    isAvatarUploading ||
    readOnly
  const submitDisabledReason =
    isPending || isReopening || isReloading
      ? PENDING_REASON
      : notRead
        ? companiesLoadFailed
          ? "This person didn't load. Close the sheet and open it again."
          : PENDING_REASON
        : isAvatarUploading
          ? 'Wait for the photo to finish uploading.'
          : readOnly
            ? PERSON_WITH_SIGN_IN_ADMIN_ONLY
            : null

  const deleteDisabled = isPending || !isEditing
  const deleteDisabledReason = isPending
    ? PENDING_REASON
    : !isEditing
      ? 'Cannot archive a new person.'
      : null

  const handleSheetOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen && isPending) {
        return
      }
      if (!nextOpen) {
        requestConfirmation(() => onOpenChange(false))
      } else {
        onOpenChange(true)
      }
    },
    [isPending, onOpenChange, requestConfirmation]
  )

  const handleFormSubmit = useCallback(
    (data: ContactFormData, mode: SheetSaveMode = 'close') => {
      startTransition(async () => {
        // One Save: the person, their companies, photo and sign-in in one
        // request (one transaction on the server).
        const dirty = form.formState.dirtyFields
        const result = await savePersonSheetAction({
          id: contact?.id || undefined,
          loadedUpdatedAt: contact?.id ? saveConflict.expected() : undefined,
          email: data.email,
          name: data.name,
          phone: data.phone || null,
          linkedinUrl: data.linkedinUrl?.trim() || null,
          // Only when edited: if the sheet's read failed, the empty editor
          // must not clear saved notes.
          notes: dirty.notes ? data.notes?.trim() || null : undefined,
          companies: companiesLoaded
            ? data.companies.map(entry => ({
                companyId: entry.companyId,
                title: entry.title.trim() || null,
                // Portal switches are for people who manage clients; anyone
                // else's save never names portal access.
                ...(canManageSignIn
                  ? { portalAccess: entry.portalAccess }
                  : {}),
              }))
            : undefined,
          avatar:
            dirty.avatarPath || dirty.avatarRemoved
              ? {
                  path: data.avatarPath ?? null,
                  removed: Boolean(data.avatarRemoved),
                }
              : undefined,
          signIn:
            canManageSignIn && data.signIn && dirty.signIn
              ? {
                  enabled: data.signIn.enabled,
                  role: data.signIn.role,
                  effectiveFrom: data.signIn.effectiveFrom,
                }
              : undefined,
        })

        if (saveConflict.catchConflict(result, mode)) return
        if (result.error) {
          toast({
            title: isEditing
              ? 'Unable to save person'
              : 'Unable to create person',
            description: result.error,
            variant: 'destructive',
            link: toastLink('contact', contact?.id),
          })
          return
        }

        saveConflict.saved(result.updatedAt)
        // Person pickers cache their list for 30 seconds; show this save now.
        void queryClient.invalidateQueries({
          queryKey: CONTACT_OPTIONS_QUERY_KEY,
        })

        // Keep open: no toast (stay() makes Save say "Saved"); a warning
        // still toasts.
        if (mode === 'close' || result.warning) {
          toast({
            title: isEditing ? 'Person saved' : 'Person created',
            description: result.warning ?? (data.name || data.email),
            link: toastLink('contact', result.id ?? contact?.id),
          })
        }

        // Call onCreated with the new contact ID if this was a create operation
        if (!isEditing && result.id && onCreated) {
          onCreated({
            id: result.id,
            email: data.email || null,
            name: data.name,
            phone: data.phone || null,
            // The new person; a sign-in made in the same Save isn't needed by pickers.
            userId: null,
          })
        }

        if (mode === 'stay') {
          stay({
            id: result.id ?? contact?.id,
            // Read the person back: their version, companies, photo and
            // sign-in as saved.
            rebaseline: () => {
              // What was saved is the clean state now.
              form.reset(form.getValues())
              if (!contact?.id) return
              setIsReloading(true)
              setReloadToken(token => token + 1)
            },
          })
          return
        }

        onComplete()
      })
    },
    [
      stay,
      contact?.id,
      companiesLoaded,
      saveConflict,
      form,
      canManageSignIn,
      isEditing,
      queryClient,
      toast,
      onComplete,
      onCreated,
    ]
  )

  // Their sign-in, if they have one (`contacts.user_id`).
  const portalUserId = contact?.userId ?? null

  const handleRequestDelete = useCallback(() => {
    const contactId = contact?.id
    const displayName = contact?.name || contact?.email || 'this person'

    if (!contactId || isPending) {
      return
    }
    // Close first, so the URL no longer names the person when the archive
    // request goes out. The action re-renders the page for that URL, and a
    // link to an archived person sends the page to the Archive tab (or reloads
    // it, losing this toast and its Undo). A failure says so, with a link
    // back to it.
    // Closing drops unsaved edits even if the archive is refused, so
    // edits ask to be discarded first.
    requestConfirmation(() => {
      onOpenChange(false)
      startTransition(async () => {
        const result = await softDeleteContact({ id: contactId })

        if (result.error) {
          toast({
            title: 'Unable to archive person',
            description: result.error,
            variant: 'destructive',
            link: toastLink('contact', contactId),
          })
          return
        }

        archivedToast({
          entity: 'contact',
          ids: [contactId],
          name: displayName,
          restoredLink: 'contact',
          title: 'Person archived',
          link: toastLink('contact', contactId, { archived: true }),
        })
        // The sheet closed before the request. If another record's sheet opened
        // since, leave it open: the action's revalidation refreshed the page.
        if (!openRef.current) {
          onComplete()
        }
      })
    })
  }, [
    openRef,
    requestConfirmation,
    archivedToast,
    contact,
    isPending,
    toast,
    onComplete,
    onOpenChange,
  ])

  // Drop the edits and read the person again (the open-time reads re-run).
  const handleLoadTheirs = useCallback(() => {
    reloadingRef.current = true
    form.reset()
    setIsReloading(true)
    setReloadToken(token => token + 1)
  }, [form])

  return {
    form,
    saveConflict,
    handleLoadTheirs,
    isPending,
    isEditing,
    companiesLoaded,
    companiesLoadFailed,
    pendingReason: PENDING_REASON,
    sheetTitle,
    contactDisplayName,
    isReloading,
    submitDisabled,
    submitDisabledReason,
    deleteDisabled,
    deleteDisabledReason,
    portalUserId,
    unsavedChangesDialog,
    handleSheetOpenChange,
    handleFormSubmit,
    handleRequestDelete,
    signInAccount,
    savedSignInRole,
    roleMonths,
    canManageSignIn,
    readOnly,
    setIsAvatarUploading,
  }
}
