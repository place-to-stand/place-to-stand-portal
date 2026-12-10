'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'

import { Button } from '@placetostand/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@placetostand/ui/select'

import { turnFindingIntoTask } from '@/app/(dashboard)/managed-services/actions/turn-finding-into-task'
import { ENTITY_ICONS } from '@/lib/entity-accents'
import { EntityList } from '@/components/sheets/entity-list'
import { DatePicker } from '@/components/ui/date-picker'
import { SheetSection } from '@/components/sheets/sheet-section'
import { TaskRecordRow } from '@/components/sheets/work-record-rows'
import { toastLink, useToast } from '@/components/ui/use-toast'
import type { MsFindingDetail } from '@/lib/managed-services/types'

import { FindingTaskAssignee } from './finding-task-assignee'
import { emitSheetRecordSaved } from '@/lib/sheets/record-saved'
import { emitFindingsTasked } from '@/lib/managed-services/finding-tasked-event'

/**
 * The task made from a finding, or Turn into task: on the project the
 * finding is about (picked when the contract has several and it can't
 * tell), On deck, with the assignee and due date picked (by default
 * nobody and no date).
 */
export function FindingTaskSection({
  finding,
  disabled,
}: {
  finding: MsFindingDetail
  disabled: boolean
}) {
  const router = useRouter()
  const { toast } = useToast()
  const [pending, startTransition] = useTransition()
  const [projectId, setProjectId] = useState(finding.suggestedProjectId ?? '')
  const [assigneeId, setAssigneeId] = useState<string | null>(null)
  const [dueOn, setDueOn] = useState('')
  const TaskIcon = ENTITY_ICONS.task

  if (finding.task) {
    return (
      <EntityList title='Task' isEmpty={false} emptyMessage=''>
        <TaskRecordRow task={finding.task} />
      </EntityList>
    )
  }
  if (!finding.projects.length) return null

  const create = () =>
    startTransition(async () => {
      const result = await turnFindingIntoTask({
        id: finding.id,
        projectId,
        assigneeId,
        dueOn: dueOn || null,
      })
      if (result.error !== undefined) {
        toast({
          title: 'Unable to turn the finding into a task',
          description: result.error,
          variant: 'destructive',
        })
        return
      }
      toast({
        title: 'Task created',
        description: assigneeId
          ? 'It is on deck in the project.'
          : 'It is on deck in the project, with nobody assigned.',
        link: toastLink('task', result.taskId),
      })
      emitSheetRecordSaved('finding', finding.id)
      emitFindingsTasked([finding.id])
      router.refresh()
    })

  return (
    <SheetSection
      title='Task'
      description='Make a task to fix it, with the evidence and suggested fix.'
    >
      <div className='flex flex-wrap items-center gap-2'>
        {finding.projects.length > 1 ? (
          <Select
            value={projectId}
            onValueChange={next => {
              setProjectId(next)
              // Who can take it depends on the project.
              setAssigneeId(null)
            }}
          >
            <SelectTrigger className='w-56' aria-label='Project'>
              <SelectValue placeholder='Pick a project' />
            </SelectTrigger>
            <SelectContent>
              {finding.projects.map(p => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        <div className='w-56'>
          <FindingTaskAssignee
            scope={projectId ? { projectId } : null}
            value={assigneeId}
            onChange={setAssigneeId}
            disabled={disabled || pending}
          />
        </div>
        <div className='w-44'>
          <DatePicker
            value={dueOn}
            onChange={setDueOn}
            placeholder='No due date'
            clearLabel='due date'
            disabled={disabled || pending}
          />
        </div>
        <Button
          type='button'
          size='sm'
          variant='outline'
          disabled={disabled || pending || !projectId}
          onClick={create}
        >
          <TaskIcon />
          {pending ? 'Creating…' : 'Turn into task'}
        </Button>
      </div>
    </SheetSection>
  )
}
