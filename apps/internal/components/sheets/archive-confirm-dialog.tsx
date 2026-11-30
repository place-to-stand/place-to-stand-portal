'use client'

import { ConfirmDialog } from '@placetostand/ui/confirm-dialog'

type ArchiveConfirmDialogProps = {
  open: boolean
  /** The record type, lower case: "project", "lead", "task". */
  entity: string
  /** The record's name, or "this <entity>" when there isn't one. */
  name: string
  /** Where it stops showing: "active projects", "the board". */
  list: string
  /** One more sentence, for consequences beyond hiding it. */
  extra?: string
  /**
   * Several records at once (the bulk bar): `entity` and `name` carry the
   * count ("12 companies", "these 12 companies") and the copy says "them".
   */
  many?: boolean
  /** Disables the confirm button and says "Archiving…". */
  pending?: boolean
  onCancel: () => void
  onConfirm: () => void
}

/**
 * Only for an archive Undo can't fully reverse (`useArchiveConfirm`), or a
 * record with no restore; every other archive acts at once with Undo.
 * The one archive confirmation: "Archive <entity>?", then "Archiving <name>
 * hides it from <list>. Its history stays." Archiving is a soft delete, so
 * nothing is lost and it can be restored.
 */
export function ArchiveConfirmDialog({
  open,
  entity,
  name,
  list,
  extra,
  many = false,
  pending = false,
  onCancel,
  onConfirm,
}: ArchiveConfirmDialogProps) {
  const description = `Archiving ${name} hides ${many ? 'them' : 'it'} from ${list}. ${many ? 'Their' : 'Its'} history stays.${
    extra ? ` ${extra}` : ''
  }`

  return (
    <ConfirmDialog
      open={open}
      title={`Archive ${entity}?`}
      description={description}
      confirmLabel={pending ? 'Archiving…' : `Archive ${entity}`}
      confirmVariant='destructive'
      confirmDisabled={pending}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  )
}
