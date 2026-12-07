'use client'

import { useId, useMemo, useState, useTransition } from 'react'

import { Button } from '@placetostand/ui/button'
import { ConfirmDialog } from '@placetostand/ui/confirm-dialog'
import {
  companyCalendarDate,
  companyWallTimeToDate,
  describeTimeZone,
  formatCalendarDate,
  getCompanyTimeZone,
} from '@placetostand/ui/dates'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@placetostand/ui/dialog'
import { Input } from '@placetostand/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@placetostand/ui/select'

import { DatePicker } from '@/components/ui/date-picker'
import { DialogForm } from '@/components/ui/dialog-form'
import { useToast } from '@/components/ui/use-toast'
import { MS_TIMESTAMP_STYLE } from '@/lib/managed-services/constants'
import {
  MS_CADENCE_LABELS,
  MS_CADENCE_VALUES,
  type MsCadence,
} from '@/lib/managed-services/schedule'
import { scheduleFormInitial } from '@/lib/managed-services/schedule-form'
import {
  msScheduleLabel,
  msScheduleOverlaps,
  type MsOverlapChoice,
  type MsSchedule,
} from '@/lib/managed-services/schedule-plan'

import { deleteManagedSchedule, saveManagedSchedule } from '../actions/runs'
import { AreaPicker } from './area-picker'
import { ScheduleOverlapField } from './schedule-overlap-field'

/**
 * Adds a schedule (`editing` null) or changes one: how often, when it next
 * runs, which reports. When it shares a job with another schedule, it says
 * which, and asks what happens on days both run.
 */
export function ScheduleDialog({
  contractId,
  schedules,
  editing,
  open,
  onOpenChange,
}: {
  contractId: string
  schedules: MsSchedule[]
  editing: MsSchedule | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { toast } = useToast()
  const id = useId()
  const [state, setState] = useState(() =>
    scheduleFormInitial(editing, schedules)
  )
  const [wasOpen, setWasOpen] = useState(open)
  const [overlapError, setOverlapError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [pending, startTransition] = useTransition()
  const zone = describeTimeZone(getCompanyTimeZone())
  const zoneName = zone?.genericName ?? zone?.offsetLabel ?? 'company time'

  // Start from the schedule being edited (or the defaults) on each open.
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setState(scheduleFormInitial(editing, schedules))
      setOverlapError(null)
    }
  }

  const nextRunAt = useMemo(() => {
    try {
      return companyWallTimeToDate(state.date, state.time).toISOString()
    } catch {
      return null
    }
  }, [state.date, state.time])

  const overlaps = useMemo(
    () =>
      nextRunAt && state.selection.areas.length
        ? msScheduleOverlaps(
            {
              id: editing?.id,
              selection: state.selection,
              cadence: state.cadence,
              nextRunAt,
            },
            schedules
          )
        : [],
    [editing?.id, nextRunAt, schedules, state.cadence, state.selection]
  )
  const overlap: MsOverlapChoice | null =
    !overlaps.length ||
    (state.overlap === 'SKIP' && !overlaps.some(o => o.covers)) ||
    (state.overlap === 'SKIP_OTHER' && !overlaps.some(o => o.coveredByThis))
      ? null
      : state.overlap

  const submit = () =>
    startTransition(async () => {
      if (!nextRunAt) return
      const result = await saveManagedSchedule({
        contractId,
        scheduleId: editing?.id,
        cadence: state.cadence,
        selection: state.selection,
        nextRunAt,
        overlap,
      })
      if (result.error) {
        setOverlapError(result.fieldErrors?.overlap?.[0] ?? null)
        toast({
          title: 'Unable to save schedule',
          description:
            Object.values(result.fieldErrors ?? {})[0]?.[0] ?? result.error,
          variant: 'destructive',
        })
        return
      }
      toast({ title: editing ? 'Schedule saved' : 'Schedule added' })
      onOpenChange(false)
    })

  const remove = () =>
    startTransition(async () => {
      if (!editing) return
      const result = await deleteManagedSchedule({
        contractId,
        scheduleId: editing.id,
      })
      setConfirmDelete(false)
      if (result.error) {
        toast({
          title: 'Unable to delete schedule',
          description: result.error,
          variant: 'destructive',
        })
        return
      }
      toast({ title: 'Schedule deleted' })
      onOpenChange(false)
    })

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing ? 'Edit schedule' : 'New schedule'}
            </DialogTitle>
            <DialogDescription>
              {editing
                ? `Next run ${formatCalendarDate(editing.nextRunAt, MS_TIMESTAMP_STYLE)}. Saving restores any runs you cancelled.`
                : 'Runs reports on their own. A contract can have several schedules, each with its own reports and cadence.'}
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
              <label htmlFor={`${id}-cadence`} className='text-sm font-medium'>
                How often
              </label>
              <Select
                value={state.cadence}
                onValueChange={next =>
                  setState(s => ({ ...s, cadence: next as MsCadence }))
                }
                disabled={pending}
              >
                <SelectTrigger id={`${id}-cadence`} className='w-full'>
                  <SelectValue>{MS_CADENCE_LABELS[state.cadence]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {MS_CADENCE_VALUES.map(c => (
                    <SelectItem key={c} value={c}>
                      {MS_CADENCE_LABELS[c]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className='space-y-2'>
              <label htmlFor={`${id}-date`} className='text-sm font-medium'>
                Next run
              </label>
              <div className='flex gap-2'>
                <DatePicker
                  id={`${id}-date`}
                  value={state.date}
                  onChange={date => setState(s => ({ ...s, date }))}
                  clearable={false}
                  min={companyCalendarDate()}
                  className='flex-1'
                  disabled={pending}
                />
                <Input
                  type='time'
                  aria-label='Time'
                  value={state.time}
                  onChange={e =>
                    setState(s => ({ ...s, time: e.target.value }))
                  }
                  className='w-32'
                  disabled={pending}
                />
              </div>
              <p className='text-muted-foreground text-xs'>
                Then {MS_CADENCE_LABELS[state.cadence].toLowerCase()} at the
                same time, {zoneName}.
              </p>
            </div>
            <div className='space-y-2'>
              <p className='text-sm font-medium'>Areas</p>
              <AreaPicker
                value={state.selection}
                onChange={selection => setState(s => ({ ...s, selection }))}
                disabled={pending}
              />
            </div>
            {overlaps.length ? (
              <ScheduleOverlapField
                overlaps={overlaps}
                value={overlap}
                onChange={next => {
                  setOverlapError(null)
                  setState(s => ({ ...s, overlap: next }))
                }}
                error={overlapError}
                disabled={pending}
              />
            ) : null}
            <DialogFooter className='sm:justify-between'>
              {editing ? (
                <Button
                  type='button'
                  variant='ghost'
                  className='text-destructive hover:text-destructive'
                  onClick={() => setConfirmDelete(true)}
                  disabled={pending}
                >
                  Delete schedule
                </Button>
              ) : (
                <span />
              )}
              <div className='flex gap-2'>
                <Button
                  type='button'
                  variant='outline'
                  onClick={() => onOpenChange(false)}
                  disabled={pending}
                >
                  Cancel
                </Button>
                <Button
                  type='submit'
                  disabled={pending || (overlaps.length > 0 && !overlap)}
                >
                  {pending
                    ? 'Saving…'
                    : editing
                      ? 'Save schedule'
                      : 'Add schedule'}
                </Button>
              </div>
            </DialogFooter>
          </DialogForm>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirmDelete}
        title='Delete this schedule?'
        description={
          editing
            ? `${msScheduleLabel(editing)}. None of its upcoming runs will happen. Reports it already ran stay.`
            : undefined
        }
        confirmLabel='Delete schedule'
        confirmVariant='destructive'
        confirmDisabled={pending}
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  )
}
