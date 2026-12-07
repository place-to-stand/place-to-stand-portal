'use client'

import { useTransition } from 'react'

import { Button } from '@placetostand/ui/button'
import { formatCalendarDate } from '@placetostand/ui/dates'
import { msSelectionLabel } from '@/lib/managed-services/run-areas'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@placetostand/ui/dialog'

import { useToast } from '@/components/ui/use-toast'
import { MS_TIMESTAMP_STYLE } from '@/lib/managed-services/constants'
import {
  type MsPlannedRun,
  type MsSchedule,
} from '@/lib/managed-services/schedule-plan'

import { updateScheduledRun } from '../actions/runs'

/**
 * One upcoming run: cancel it (the schedule carries on), restore it, or run
 * it although its overlap rule skips it; or go to its schedule.
 */
export function ScheduledRunDialog({
  contractId,
  run,
  schedules,
  onClose,
  onEdit,
}: {
  contractId: string
  run: MsPlannedRun | null
  schedules: MsSchedule[]
  onClose: () => void
  onEdit: (schedule: MsSchedule | undefined) => void
}) {
  const { toast } = useToast()
  const [pending, startTransition] = useTransition()
  const byId = new Map(schedules.map(s => [s.id, s]))
  const names = (ids: string[]) =>
    ids
      .map(id =>
        byId.get(id) ? msSelectionLabel(byId.get(id)!.selection) : ''
      )
      .join(', ')
  const schedule = run ? byId.get(run.scheduleId) : undefined
  const what = run
    ? `${formatCalendarDate(run.at, MS_TIMESTAMP_STYLE)}: ${msSelectionLabel(run.selection)}.`
    : ''

  const change = (
    target: MsPlannedRun,
    action: 'cancel' | 'restore' | 'runAnyway' | 'skipAgain',
    done: string
  ) =>
    startTransition(async () => {
      const result = await updateScheduledRun({
        contractId,
        scheduleId: target.scheduleId,
        slot: target.at,
        change: action,
      })
      if (result.error) {
        toast({
          title: 'Unable to change run',
          description: result.error,
          variant: 'destructive',
        })
        return
      }
      toast({ title: done })
      onClose()
    })

  return (
    <Dialog open={run !== null} onOpenChange={next => !next && onClose()}>
      <DialogContent>
        {run?.state === 'cancelled' ? (
          <>
            <DialogHeader>
              <DialogTitle>Restore this run?</DialogTitle>
              <DialogDescription>
                {what} It was cancelled; restoring it runs it as scheduled.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                type='button'
                variant='outline'
                onClick={() => onClose()}
                disabled={pending}
              >
                Keep cancelled
              </Button>
              <Button
                type='button'
                onClick={() => change(run, 'restore', 'Run restored')}
                disabled={pending}
              >
                Restore run
              </Button>
            </DialogFooter>
          </>
        ) : run?.state === 'skipped' ? (
          <>
            <DialogHeader>
              <DialogTitle>Run this one anyway?</DialogTitle>
              <DialogDescription>
                {what} {names(run.overlaps)} already runs everything it does
                that day, and this schedule skips overlap days.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                type='button'
                variant='outline'
                onClick={() => onEdit(schedule)}
                disabled={pending}
              >
                Edit schedule
              </Button>
              <Button
                type='button'
                onClick={() => change(run, 'runAnyway', 'Run will happen')}
                disabled={pending}
              >
                Run anyway
              </Button>
            </DialogFooter>
          </>
        ) : run ? (
          <>
            <DialogHeader>
              <DialogTitle>Cancel this scheduled run?</DialogTitle>
              <DialogDescription>
                {what}{' '}
                {run.conflict
                  ? `It shares a job with ${names(run.overlaps)} that day, and neither schedule says what happens. Edit a schedule to decide. `
                  : run.state === 'duplicate'
                    ? 'Another schedule runs the same reports at the same time, so they run once. '
                    : ''}
                Cancelling skips this run; the schedule carries on.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              {run.forced ? (
                <Button
                  type='button'
                  variant='outline'
                  onClick={() => change(run, 'skipAgain', 'Run skipped')}
                  disabled={pending}
                >
                  Skip as usual
                </Button>
              ) : null}
              <Button
                type='button'
                variant='outline'
                onClick={() => onEdit(schedule)}
                disabled={pending}
              >
                Edit schedule
              </Button>
              <Button
                type='button'
                variant='destructive'
                onClick={() => change(run, 'cancel', 'Run cancelled')}
                disabled={pending}
              >
                Cancel this run
              </Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
