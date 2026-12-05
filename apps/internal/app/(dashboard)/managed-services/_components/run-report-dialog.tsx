'use client'

import { useState, useTransition } from 'react'
import { Play } from 'lucide-react'

import { Button } from '@placetostand/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@placetostand/ui/dialog'

import { ToolbarActionLabel } from '@/components/layout/toolbar-action'
import { DialogForm } from '@/components/ui/dialog-form'
import { toastLink, useToast } from '@/components/ui/use-toast'
import { ConnectedServices } from '@/components/managed-services/connected-services'
import type { MsSelection } from '@/lib/managed-services/run-areas'
import { MS_DEFAULT_SCHEDULE } from '@/lib/managed-services/schedule'
import type { MsApp } from '@/lib/managed-services/types'

import { startManagedRun } from '../actions/runs'
import { AreaPicker } from './area-picker'

/** Starts a one-off run now: a full report unless fewer areas are picked. */
export function RunReportDialog({
  contractId,
  apps,
}: {
  contractId: string
  apps: MsApp[]
}) {
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [selection, setSelection] = useState<MsSelection>(
    MS_DEFAULT_SCHEDULE.selection
  )
  const [pending, startTransition] = useTransition()

  const submit = () =>
    startTransition(async () => {
      const result = await startManagedRun({ contractId, selection })
      if (result.error || !result.runId) {
        toast({
          title: 'Unable to start run',
          description: result.error,
          variant: 'destructive',
        })
        return
      }
      toast({ title: 'Run started', link: toastLink('run', result.runId) })
      setOpen(false)
    })

  return (
    <>
      <Button
        size='sm'
        type='button'
        className='gap-2'
        aria-label='Run report'
        onClick={() => setOpen(true)}
      >
        <Play className='h-4 w-4' />
        <ToolbarActionLabel label='Run report' />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Run a report now?</DialogTitle>
            <DialogDescription>
              Starts a one-off run that doesn’t change the schedule. A full
              report with a full code scan takes about 10 minutes and costs
              around $0.40 in model usage; most of that is the code scan.
            </DialogDescription>
          </DialogHeader>
          <DialogForm
            className='space-y-4'
            onSubmit={event => {
              event.preventDefault()
              submit()
            }}
          >
            <div className='space-y-2'>
              <p className='text-sm font-medium'>Areas</p>
              <AreaPicker
                value={selection}
                onChange={setSelection}
                disabled={pending}
              />
            </div>
            <div className='space-y-2'>
              <p className='text-sm font-medium'>What it reads</p>
              <ConnectedServices apps={apps} areas={selection.areas} />
            </div>
            <DialogFooter>
              <Button
                type='button'
                variant='outline'
                onClick={() => setOpen(false)}
                disabled={pending}
              >
                Cancel
              </Button>
              <Button
                type='submit'
                disabled={pending || !selection.areas.length}
              >
                {pending ? 'Starting…' : 'Run report'}
              </Button>
            </DialogFooter>
          </DialogForm>
        </DialogContent>
      </Dialog>
    </>
  )
}
