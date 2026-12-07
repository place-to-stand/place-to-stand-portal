import { ConfirmDialog } from '@placetostand/ui/confirm-dialog'

/** Asked before Cancel throws away a report that has something in it. */
export function DiscardConfirm({
  open,
  onKeep,
  onDiscard,
}: {
  open: boolean
  onKeep: () => void
  onDiscard: () => void
}) {
  return (
    <ConfirmDialog
      open={open}
      title='Discard this report?'
      description='What you wrote and your screenshots will be lost.'
      cancelLabel='Keep editing'
      confirmLabel='Discard'
      confirmVariant='destructive'
      onCancel={onKeep}
      onConfirm={onDiscard}
    />
  )
}
