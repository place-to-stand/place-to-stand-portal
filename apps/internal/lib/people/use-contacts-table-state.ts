'use client'

import { useArchivedToast } from '@/components/table/use-archived-toast'
import { useArchiveConfirm } from '@/components/table/use-archive-confirm'
import { ARCHIVE_SIGN_IN_EXTRA } from './archive-copy'
import type { ContactProfile } from '@/lib/queries/contacts/selectors'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

import { toastLink, useToast } from '@/components/ui/use-toast'
import {
  restoreContact,
  softDeleteContact,
} from '@/app/(dashboard)/people/actions'
import type { LinkedClient } from '@/lib/queries/contacts'
import type { ContactCompanyItem } from '@/lib/queries/contacts/settings/types'
import { useSheetParamSelection } from '@/lib/sheets/use-sheet-params'

import type { ContactSheetInput } from './use-contact-sheet-state'
import { PENDING_REASON } from '@/lib/forms/form-controls'
export type ContactsTableContact = ContactProfile & {
  id: string
  email: string | null
  name: string
  phone: string | null
  userId: string | null
  /** They have a photo (shown beside their name). */
  userHasPhoto?: boolean
  /** Their sign-in's role while they can sign in. */
  signInRole?: 'ADMIN' | 'SALES' | 'CLIENT' | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  /** Every company they belong to, main company first. */
  companies: ContactCompanyItem[]
  metrics: {
    totalClients: number
    clients: LinkedClient[]
  }
}

/** What the contact sheet can be handed: a table row or the minimal row. */
type ContactSheetRecord = ContactsTableContact | ContactSheetInput

type UseContactsTableStateArgs = {
  /** The page's fresh rows — the open sheet re-resolves from them by id. */
  contacts: ContactsTableContact[]
  /**
   * Row resolved server-side from `?contact=<id>`. The list is paginated, so
   * a shared link can point at a contact this page doesn't render.
   */
  deepLinkedContact?: ContactSheetInput | null
}

export function useContactsTableState({
  contacts,
  deepLinkedContact = null,
}: UseContactsTableStateArgs) {
  const router = useRouter()
  // `?contact=` drives which sheet is open, so an open sheet is a shareable
  // link; local state keeps it opening instantly while the URL catches up.
  const { selectedId, isCreating, select, openCreate, clear } =
    useSheetParamSelection('contact')

  const selectedContact: ContactSheetRecord | null = selectedId
    ? (contacts.find(contact => contact.id === selectedId) ??
      (deepLinkedContact?.id === selectedId ? deepLinkedContact : null))
    : null

  // `?contact=new` opens the create sheet; an id that resolves to nothing (a
  // deleted row) keeps the sheet closed — the table shows the notice instead.
  const resolvedContact = isCreating ? null : selectedContact
  const sheetOpen = isCreating || selectedContact !== null

  // Keep the last-rendered record mounted after close so the sheet's exit
  // animation can play; only `open` toggles.
  const [lastContact, setLastContact] = useState<ContactSheetRecord | null>(
    null
  )
  if (sheetOpen && resolvedContact !== lastContact) {
    setLastContact(resolvedContact)
  }

  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)
  const [pendingRestoreId, setPendingRestoreId] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const { toast } = useToast()
  const archivedToast = useArchivedToast()
  const archiveConfirm = useArchiveConfirm()

  const pendingReason = PENDING_REASON

  const openEdit = (contact: ContactsTableContact) => {
    select(contact.id)
  }

  const handleSheetOpenChange = (open: boolean) => {
    if (!open) {
      clear()
    }
  }

  const handleSheetComplete = () => {
    clear()
    router.refresh()
  }

  /**
   * The row is about to leave this tab — drop `?contact=` first so the
   * refresh can't reopen a stale sheet or trip the not-found notice.
   */
  const clearIfSelected = (contactId: string) => {
    if (selectedId === contactId) {
      clear()
    }
  }

  // Undo can't switch a sign-in back on, so that archive asks first.
  const handleRequestDelete = (target: ContactsTableContact) => {
    if (target.deletedAt || isPending) return
    if (!target.userId) {
      archiveNow(target)
      return
    }
    archiveConfirm.ask({
      entity: 'person',
      name: target.name || target.email || 'this person',
      list: 'active people',
      extra: ARCHIVE_SIGN_IN_EXTRA,
      run: () => archiveNow(target),
    })
  }

  const archiveNow = (target: ContactsTableContact) => {
    if (target.deletedAt || isPending) {
      return
    }

    const contact = target
    setPendingDeleteId(contact.id)

    startTransition(async () => {
      try {
        const result = await softDeleteContact({ id: contact.id })

        if (result.error) {
          toast({
            title: 'Unable to archive person',
            description: result.error,
            variant: 'destructive',
            link: toastLink('contact', contact.id),
          })
          return
        }

        archivedToast({
          entity: 'contact',
          ids: [contact.id],
          name: contact.name || contact.email || undefined,
          restoredLink: 'contact',
          title: 'Person archived',
          link: toastLink('contact', contact.id, { archived: true }),
        })
        clearIfSelected(contact.id)
        router.refresh()
      } finally {
        setPendingDeleteId(null)
      }
    })
  }

  const handleRestore = (contact: ContactsTableContact) => {
    if (!contact.deletedAt || isPending) {
      return
    }

    setPendingRestoreId(contact.id)
    startTransition(async () => {
      try {
        const result = await restoreContact({ id: contact.id })

        if (result.error) {
          toast({
            title: 'Unable to restore person',
            description: result.error,
            variant: 'destructive',
            link: toastLink('contact', contact.id),
          })
          return
        }

        toast({
          title: 'Person restored',
          description: `${contact.name || contact.email} is active again.`,
          link: toastLink('contact', contact.id),
        })
        clearIfSelected(contact.id)
        router.refresh()
      } finally {
        setPendingRestoreId(null)
      }
    })
  }

  return {
    sheetOpen,
    selectedContact: sheetOpen ? resolvedContact : lastContact,
    isPending,
    pendingReason,
    pendingDeleteId,
    pendingRestoreId,
    openCreate,
    openEdit,
    clearSelection: clear,
    handleSheetOpenChange,
    handleSheetComplete,
    handleRequestDelete,
    archiveConfirmDialog: archiveConfirm.dialog,
    handleRestore,
  }
}
