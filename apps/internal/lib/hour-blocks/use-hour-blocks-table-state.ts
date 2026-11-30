'use client'

import { useArchivedToast } from '@/components/table/use-archived-toast'
import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

import { toastLink, useToast } from '@/components/ui/use-toast'
import { useSheetParamSelection } from '@/lib/sheets/use-sheet-params'
import {
  restoreHourBlock,
  softDeleteHourBlock,
} from '@/app/(dashboard)/hour-blocks/actions'
import type {
  HourBlockClient,
  HourBlockWithClient,
} from '@/lib/hour-blocks/hour-block-form'
import { PENDING_REASON } from '@/lib/forms/form-controls'
import { HOUR_BLOCK_MISSING_CLIENT_REASON } from './hour-block-ui-state'

type UseHourBlocksTableStateArgs = {
  clients: HourBlockClient[]
  /** The page's fresh rows — the open sheet re-resolves from them by id. */
  hourBlocks?: HourBlockWithClient[]
  /**
   * Row resolved server-side from `?hour-block=`, used when the paginated
   * list doesn't contain it.
   */
  deepLinkedHourBlock?: HourBlockWithClient | null
}

const pendingReason = PENDING_REASON

export function useHourBlocksTableState({
  clients,
  hourBlocks,
  deepLinkedHourBlock = null,
}: UseHourBlocksTableStateArgs) {
  const router = useRouter()
  // `?hour-block=` drives the sheet so an open block is a shareable link.
  const { selectedId, isCreating, select, openCreate, clear } =
    useSheetParamSelection('hour-block')
  const selectedBlock: HourBlockWithClient | null = selectedId
    ? (hourBlocks?.find(block => block.id === selectedId) ??
      (deepLinkedHourBlock?.id === selectedId ? deepLinkedHourBlock : null))
    : null
  // Keep the last-opened block rendered while the sheet animates closed.
  const [lastOpenedBlock, setLastOpenedBlock] =
    useState<HourBlockWithClient | null>(null)
  if (isCreating) {
    if (lastOpenedBlock !== null) {
      setLastOpenedBlock(null)
    }
  } else if (selectedBlock && selectedBlock !== lastOpenedBlock) {
    setLastOpenedBlock(selectedBlock)
  }
  const sheetOpen = isCreating || Boolean(selectedBlock)
  const sheetBlock = isCreating ? null : (selectedBlock ?? lastOpenedBlock)
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)
  const [pendingRestoreId, setPendingRestoreId] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const { toast } = useToast()
  const archivedToast = useArchivedToast()

  const sortedClients = useMemo(
    () =>
      [...clients].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
      ),
    [clients]
  )

  const createDisabled = sortedClients.length === 0
  const createDisabledReason = createDisabled
    ? HOUR_BLOCK_MISSING_CLIENT_REASON
    : null

  const openEdit = (block: HourBlockWithClient) => {
    select(block.id)
  }

  const handleSheetOpenChange = (open: boolean) => {
    if (!open) {
      clear()
    }
  }

  const handleComplete = () => {
    clear()
    router.refresh()
  }

  const handleRequestDelete = (target: HourBlockWithClient) => {
    if (target.deleted_at || isPending) {
      return
    }

    const block = target
    setPendingDeleteId(block.id)

    startTransition(async () => {
      try {
        const result = await softDeleteHourBlock({ id: block.id })

        if (result.error) {
          toast({
            title: 'Unable to delete hour block',
            description: result.error,
            variant: 'destructive',
            link: toastLink('hour-block', block.id),
          })
          return
        }

        archivedToast({
          entity: 'hourBlock',
          ids: [block.id],
          restoredLink: 'hour-block',
          title: 'Hour block archived',
          description:
            'The hour block is hidden from active tracking but remains in history.',
          link: toastLink('hour-block', block.id, { archived: true }),
        })
        if (result.warning) {
          toast({
            title: 'Closed month affected',
            description: result.warning,
            variant: 'warning',
            link: toastLink('hour-block', block.id, { archived: true }),
          })
        }
        router.refresh()
      } finally {
        setPendingDeleteId(null)
      }
    })
  }

  const handleRestore = (block: HourBlockWithClient) => {
    if (!block.deleted_at || isPending) {
      return
    }

    setPendingRestoreId(block.id)

    startTransition(async () => {
      try {
        const result = await restoreHourBlock({ id: block.id })

        if (result.error) {
          toast({
            title: 'Unable to restore hour block',
            description: result.error,
            variant: 'destructive',
            link: toastLink('hour-block', block.id),
          })
          return
        }

        toast({
          title: 'Hour block restored',
          description: 'The hour block is active again.',
          link: toastLink('hour-block', block.id),
        })
        if (result.warning) {
          toast({
            title: 'Closed month affected',
            description: result.warning,
            variant: 'warning',
            link: toastLink('hour-block', block.id),
          })
        }
        router.refresh()
      } finally {
        setPendingRestoreId(null)
      }
    })
  }

  return {
    sheetOpen,
    // The sheet renders `sheetBlock` (retained through the close animation);
    // `selectedBlock` is the live selection for callers that need it.
    selectedBlock: sheetBlock,
    sortedClients,
    createDisabled,
    createDisabledReason,
    pendingReason,
    openCreate,
    openEdit,
    handleSheetOpenChange,
    handleComplete,
    isPending,
    pendingDeleteId,
    pendingRestoreId,
    handleRequestDelete,
    handleRestore,
    /** Drop `?hour-block=` (e.g. a link to a missing hour block). */
    clearSelection: clear,
  }
}
