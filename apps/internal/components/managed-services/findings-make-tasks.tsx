'use client'

import { useQuery } from '@tanstack/react-query'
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
import { bulkMakeSharedFindingTasks } from '@/app/(dashboard)/managed-services/actions/bulk-make-shared-finding-tasks'
import { planFindingTasks } from '@/app/(dashboard)/managed-services/actions/plan-finding-tasks'
import type { RunBulkAction } from '@/components/table/bulk-select'
import { DatePicker } from '@/components/ui/date-picker'
import { DialogForm } from '@/components/ui/dialog-form'
import { ENTITY_ICONS } from '@/lib/entity-accents'
import { emitFindingsTasked } from '@/lib/managed-services/finding-tasked-event'

import { FindingTaskAssignee } from './finding-task-assignee'
import {
  effectiveSplit,
  FindingsTaskPlan,
  type TaskSplit,
} from './findings-task-plan'

const TaskIcon = ENTITY_ICONS.task

const SPLIT_HINTS: Record<TaskSplit, string> = {
  each: 'Each finding becomes its own task, on deck in the project it is about.',
  project:
    'The findings on each project share one task, on deck, with a section per finding.',
  all: 'Every finding goes in one task, on deck, with a section per finding.',
}

/**
 * The bulk bar's Make tasks: a small dialog picks a task per finding, per
 * project (when they span projects) or one for all, shows the projects it
 * will make them on, and who gets them and when they're due (one person
 * and one date for all; by default nobody and no date). Findings that are
 * tasks already are skipped.
 */
export function MakeTasksButton({
  run,
  pending,
  count,
  contractId,
  ids,
}: {
  run: RunBulkAction
  pending: boolean
  /** "3 findings". */
  count: string
  contractId: string
  /** The ticked findings, to show which projects their tasks go on. */
  ids: string[]
}) {
  const [open, setOpen] = useState(false)
  const [assigneeId, setAssigneeId] = useState<string | null>(null)
  const [dueOn, setDueOn] = useState('')
  const [split, setSplit] = useState<TaskSplit>('each')
  const [projectId, setProjectId] = useState<string | null>(null)
  const planQuery = useQuery({
    queryKey: ['findingTasksPlan', ids],
    queryFn: () => planFindingTasks({ ids }),
    enabled: open && ids.length > 0,
    staleTime: 10_000,
  })
  const plan = planQuery.data ?? null
  const mode = effectiveSplit(split, plan)
  // Only this button says it's busy, not every control on the bar.
  const [started, setStarted] = useState(false)
  if (started && !pending) setStarted(false)

  const changeOpen = (next: boolean) => {
    if (next) {
      setAssigneeId(null)
      setDueOn('')
      setSplit('each')
      setProjectId(null)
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
        (mode === 'each'
          ? bulkMakeFindingTasks({
              selection,
              assigneeId,
              dueOn: dueOn || null,
            })
          : bulkMakeSharedFindingTasks({
              selection,
              together: mode,
              projectId:
                mode === 'all' ? (projectId ?? plan?.projects[0]?.id) : null,
              assigneeId,
              dueOn: dueOn || null,
            })
        ).then(result => {
          // An open run report shows the new tasks on their rows.
          if (selection.kind === 'ids') emitFindingsTasked(selection.ids)
          return result
        })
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
            <DialogDescription>{SPLIT_HINTS[mode]}</DialogDescription>
          </DialogHeader>
          <DialogForm
            className='flex flex-col gap-4'
            onSubmit={event => {
              event.preventDefault()
              save()
            }}
          >
            <FindingsTaskPlan
              plan={plan}
              split={mode}
              onSplit={setSplit}
              projectId={projectId}
              onProject={setProjectId}
            />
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
