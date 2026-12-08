'use client'

import { useState } from 'react'
import { OptionalMarker } from '@/components/ui/form'

import { Button } from '@placetostand/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@placetostand/ui/dialog'

import { bulkMakeFindingTasks } from '@/app/(dashboard)/managed-services/actions/bulk-make-finding-tasks'
import type { RunBulkAction } from '@/components/table/bulk-select'
import { DatePicker } from '@/components/ui/date-picker'
import { DialogForm } from '@/components/ui/dialog-form'
import { ENTITY_ICONS } from '@/lib/entity-accents'

import { FindingTaskAssignee } from './finding-task-assignee'

const TaskIcon = ENTITY_ICONS.task

/**
 * The bulk bar's Make tasks: a small dialog picks who gets the tasks and
 * when they're due (one person and one date for all of them; by default
 * nobody and no date), then each selected
 * finding becomes its own task through the sheet's Turn into task.
 */
export function MakeTasksButton({
  run,
  pending,
  count,
  contractId,
}: {
  run: RunBulkAction
  pending: boolean
  /** "3 findings". */
  count: string
  contractId: string
}) {
  const [open, setOpen] = useState(false)
  const [assigneeId, setAssigneeId] = useState<string | null>(null)
  const [dueOn, setDueOn] = useState('')
  // Only this button says it's busy, not every control on the bar.
  const [started, setStarted] = useState(false)
  if (started && !pending) setStarted(false)

  const changeOpen = (next: boolean) => {
    if (next) {
      setAssigneeId(null)
      setDueOn('')
    }
    setOpen(next)
  }
  const save = () => {
    setOpen(false)
    setStarted(true)
    run(
      { verb: 'make tasks from', past: 'turned into tasks' },
      'make-tasks',
      selection =>
        bulkMakeFindingTasks({ selection, assigneeId, dueOn: dueOn || null })
    )
  }

  return (
    <>
      <Button
        type='button'
        variant='outline'
        size='sm'
        disabled={pending}
        onClick={() => changeOpen(true)}
      >
        <TaskIcon />
        {started ? 'Making tasks…' : 'Make tasks'}
      </Button>
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Make tasks from {count}</DialogTitle>
            <DialogDescription>
              Each one becomes its own task, on deck in the project it is about.
              Findings that are tasks already are skipped.
            </DialogDescription>
          </DialogHeader>
          <DialogForm
            className='flex flex-col gap-4'
            onSubmit={event => {
              event.preventDefault()
              save()
            }}
          >
            <div className='flex flex-col gap-2'>
              <p className='text-sm font-medium'>
                Assignee <OptionalMarker />
              </p>
              <FindingTaskAssignee
                scope={{ contractId }}
                value={assigneeId}
                onChange={setAssigneeId}
              />
            </div>
            <div className='flex flex-col gap-2'>
              <p className='text-sm font-medium'>
                Due date <OptionalMarker />
              </p>
              <DatePicker
                value={dueOn}
                onChange={setDueOn}
                placeholder='No due date'
                clearLabel='due date'
              />
            </div>
            <DialogFooter>
              <Button
                type='button'
                variant='outline'
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button type='submit'>Make tasks</Button>
            </DialogFooter>
          </DialogForm>
        </DialogContent>
      </Dialog>
    </>
  )
}
