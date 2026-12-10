'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

import { Button } from '@placetostand/ui/button'
import { ConfirmDialog } from '@placetostand/ui/confirm-dialog'

import { cancelManagedRun } from '@/app/(dashboard)/managed-services/actions/runs'
import { useToast } from '@/components/ui/use-toast'
import { emitSheetRecordSaved } from '@/lib/sheets/record-saved'

/**
 * Stops a running run after a confirm: the runner cancels its workflow and
 * the run is recorded as cancelled by you. Nothing it found is kept.
 */
export function CancelRun({ runId }: { runId: string }) {
  const router = useRouter()
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()

  const cancel = () =>
    startTransition(async () => {
      const result = await cancelManagedRun({ runId })
      setOpen(false)
      if (result.error) {
        toast({
          title: 'Unable to cancel the run',
          description: result.error,
          variant: 'destructive',
        })
        return
      }
      emitSheetRecordSaved('run', runId)
      router.refresh()
    })

  return (
    <>
      <Button
        type='button'
        size='sm'
        variant='outline'
        onClick={() => setOpen(true)}
        disabled={pending}
      >
        {pending ? 'Cancelling…' : 'Cancel run'}
      </Button>
      <ConfirmDialog
        open={open}
        title='Cancel this run?'
        description='It stops now and nothing it found so far is kept. You can start another run any time.'
        confirmLabel='Cancel run'
        cancelLabel='Keep running'
        confirmVariant='destructive'
        confirmDisabled={pending}
        onConfirm={cancel}
        onCancel={() => setOpen(false)}
      />
    </>
  )
}
