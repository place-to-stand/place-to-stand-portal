'use client'

import { useCallback, useState } from 'react'

import { ArchiveConfirmDialog } from '@/components/sheets/archive-confirm-dialog'

type ArchiveConfirmRequest = {
  /** The record type, lower case, or the count for several ("3 people"). */
  entity: string
  /** The record's name, or "these 3 people". */
  name: string
  /** Where it stops showing: "active people". */
  list: string
  /** What Undo can't put back. Required: it's why this asks at all. */
  extra: string
  many?: boolean
  /** The archive itself, run on confirm. */
  run: () => void
}

/**
 * The one exception to "archive never asks first": an archive whose Undo
 * can't put everything back (a person's sign-in switches off; a former
 * client's people lose portal access). `ask` opens the confirm with the
 * consequence; render `dialog` once in the component.
 */
export function useArchiveConfirm() {
  const [request, setRequest] = useState<ArchiveConfirmRequest | null>(null)
  const ask = useCallback((next: ArchiveConfirmRequest) => setRequest(next), [])
  const dialog = (
    <ArchiveConfirmDialog
      open={request !== null}
      entity={request?.entity ?? ''}
      name={request?.name ?? ''}
      list={request?.list ?? ''}
      extra={request?.extra}
      many={request?.many}
      onCancel={() => setRequest(null)}
      onConfirm={() => {
        const run = request?.run
        setRequest(null)
        run?.()
      }}
    />
  )
  return { ask, dialog }
}
