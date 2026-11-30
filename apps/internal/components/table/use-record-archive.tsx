'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'

import { toastLink, useToast } from '@/components/ui/use-toast'

import { useArchivedToast } from './use-archived-toast'

type ArchiveTarget = { id: string; name: string }

type UseRecordArchiveArgs = {
  /** The card's record (its sheet key and its list's restore). */
  entity: 'task' | 'lead'
  /** Lower-case noun for the toasts: "task", "lead". */
  noun: string
  /** The server action; resolves to an error message, or null on success. */
  archive: (id: string) => Promise<string | null>
}

/**
 * Archive from a card or row that has no archive flow of its own (board
 * cards): the server action, the toasts (with Undo) and a refresh, in one
 * place. Archive never asks first: the toast's Undo puts it back.
 */
export function useRecordArchive({
  entity,
  noun,
  archive,
}: UseRecordArchiveArgs) {
  const router = useRouter()
  const { toast } = useToast()
  const archivedToast = useArchivedToast()
  const [isPending, startTransition] = useTransition()
  const capitalised = noun.charAt(0).toUpperCase() + noun.slice(1)

  const requestArchive = (target: ArchiveTarget) => {
    startTransition(async () => {
      const error = await archive(target.id)
      if (error) {
        toast({
          variant: 'destructive',
          title: `Unable to archive ${noun}`,
          description: error,
          link: toastLink(entity, target.id),
        })
        return
      }
      archivedToast({
        entity,
        ids: [target.id],
        name: target.name,
        restoredLink: entity,
        title: `${capitalised} archived`,
        description: target.name,
        link: toastLink(entity, target.id, { archived: true }),
      })
      router.refresh()
    })
  }

  return { requestArchive, isPending }
}
