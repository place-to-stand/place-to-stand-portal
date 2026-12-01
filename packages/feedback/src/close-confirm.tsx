import { ConfirmDialog } from '@placetostand/ui/confirm-dialog'

/** Asked before closing loses marks; the message itself is kept. */
export function CloseConfirm({
  open,
  onKeep,
  onClose,
}: {
  open: boolean
  onKeep: () => void
  onClose: () => void
}) {
  return (
    <ConfirmDialog
      open={open}
      title='Close without sending?'
      description='Your marks on the screenshot will be lost. What you wrote stays for next time.'
      cancelLabel='Keep editing'
      confirmLabel='Close'
      confirmVariant='destructive'
      onCancel={onKeep}
      onConfirm={onClose}
    />
  )
}
