import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@placetostand/ui/alert-dialog'
import { Button } from '@placetostand/ui/button'
import { ConfirmDialog } from '@placetostand/ui/confirm-dialog'

/**
 * Asked when a click outside would leave the mark-up with changes: save them
 * or discard them. Escape or a click outside keeps editing.
 */
export function EditorLeaveDialog({
  open,
  onKeep,
  onDiscard,
  onSave,
}: {
  open: boolean
  onKeep: () => void
  onDiscard: () => void
  onSave: () => void
}) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={next => {
        if (!next) onKeep()
      }}
    >
      <AlertDialogContent onBackdropClick={onKeep}>
        <AlertDialogHeader>
          <AlertDialogTitle>Save your changes?</AlertDialogTitle>
          <AlertDialogDescription>
            Keep your marks on the screenshot, or discard them.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button type='button' variant='ghost' onClick={onKeep}>
            Keep editing
          </Button>
          <Button type='button' variant='outline' onClick={onDiscard}>
            Discard
          </Button>
          <Button type='button' onClick={onSave}>
            Save
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** Asked by Discard (or Escape) when there are changes to lose. */
export function EditorDiscardDialog({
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
      title='Discard your changes?'
      description='Your marks on this screenshot will be lost.'
      cancelLabel='Keep editing'
      confirmLabel='Discard'
      confirmVariant='destructive'
      onCancel={onKeep}
      onConfirm={onDiscard}
    />
  )
}
