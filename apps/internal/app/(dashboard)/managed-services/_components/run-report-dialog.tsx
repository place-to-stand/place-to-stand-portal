'use client'

import { useId, useState, useTransition } from 'react'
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
import type { MsApp, MsRunKind } from '@/lib/managed-services/types'

import { startManagedRun } from '../actions/runs'
import { RunKindSelect } from './run-kind-select'

/** Starts a one-off run now: a full report unless another job is picked. */
export function RunReportDialog({
  contractId,
  apps,
}: {
  contractId: string
  apps: MsApp[]
}) {
  const { toast } = useToast()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<MsRunKind>('full_report')
  const [pending, startTransition] = useTransition()

  const submit = () =>
    startTransition(async () => {
      const result = await startManagedRun({ contractId, kind })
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
              report takes about 10 minutes and costs around $0.40 in model
              usage.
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
              <label htmlFor={`${id}-kind`} className='text-sm font-medium'>
                Report
              </label>
              <RunKindSelect
                id={`${id}-kind`}
                value={kind}
                onChange={setKind}
                disabled={pending}
              />
            </div>
            <div className='space-y-2'>
              <p className='text-sm font-medium'>What it reads</p>
              <ConnectedServices apps={apps} kind={kind} />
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
              <Button type='submit' disabled={pending}>
                {pending ? 'Starting…' : 'Run report'}
              </Button>
            </DialogFooter>
          </DialogForm>
        </DialogContent>
      </Dialog>
    </>
  )
}
