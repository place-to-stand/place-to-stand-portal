'use client'

import { SegmentedControl } from '@placetostand/ui/segmented-control'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@placetostand/ui/select'

import type { FindingTasksPlan } from '@/app/(dashboard)/managed-services/actions/plan-finding-tasks'

/** How Make tasks splits the findings into tasks. */
export type TaskSplit = 'each' | 'project' | 'all'

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`

/**
 * The split to use: Task per project only means something when the
 * findings are about more than one project (else it's Task for all).
 */
export const effectiveSplit = (
  split: TaskSplit,
  plan: FindingTasksPlan | null
) => (split === 'project' && (plan?.projects.length ?? 0) < 2 ? 'all' : split)

/**
 * Make tasks' choice and what it will make: the projects the findings are
 * about (each with its count), the project for a Task for all when there
 * are several, and the findings it skips. Task per project shows only when
 * the findings span projects.
 */
export function FindingsTaskPlan({
  plan,
  split,
  onSplit,
  projectId,
  onProject,
}: {
  plan: FindingTasksPlan | null
  split: TaskSplit
  onSplit: (split: TaskSplit) => void
  /** Task for all: the project picked (null: the one most are about). */
  projectId: string | null
  onProject: (projectId: string) => void
}) {
  const projects = plan?.projects ?? []
  const several = projects.length > 1
  const current = effectiveSplit(split, plan)
  const target = projects.find(p => p.id === projectId) ?? projects[0]

  const lines =
    current === 'all'
      ? []
      : projects.map(p =>
          current === 'each'
            ? `${p.name}: ${plural(p.count, 'task')}`
            : `${p.name}: 1 task, ${plural(p.count, 'finding')}`
        )
  const notes = [
    plan?.unplaced
      ? current === 'all'
        ? `${plural(plan.unplaced, 'finding')} with no clear project ${plan.unplaced === 1 ? 'goes' : 'go'} in too.`
        : `${plural(plan.unplaced, 'finding')} with no clear project ${plan.unplaced === 1 ? 'is' : 'are'} skipped: open ${plan.unplaced === 1 ? 'it' : 'them'} to pick the project.`
      : null,
    plan?.tasked
      ? `${plural(plan.tasked, 'finding')} already ${plan.tasked === 1 ? 'is a task' : 'are tasks'}, skipped.`
      : null,
  ].filter(Boolean)

  return (
    <div className='flex flex-col gap-3'>
      <SegmentedControl
        aria-label='Tasks to make'
        value={current}
        onValueChange={value => onSplit(value as TaskSplit)}
        options={[
          { value: 'each', label: 'Task per finding' },
          ...(several ? [{ value: 'project', label: 'Task per project' }] : []),
          { value: 'all', label: 'Task for all' },
        ]}
      />
      {current === 'all' && several ? (
        <div className='flex items-center gap-2 text-sm'>
          <span className='text-muted-foreground'>On</span>
          <Select value={target?.id ?? ''} onValueChange={onProject}>
            <SelectTrigger className='w-56' aria-label='Project for the task'>
              <SelectValue placeholder='Pick a project' />
            </SelectTrigger>
            <SelectContent>
              {projects.map(p => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name} ({plural(p.count, 'finding')})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      {current === 'all' && !several && target ? (
        <p className='text-muted-foreground text-sm'>
          One task on {target.name}, with a section per finding.
        </p>
      ) : null}
      {lines.length || notes.length ? (
        <ul className='text-muted-foreground flex flex-col gap-1 text-sm'>
          {lines.map(line => (
            <li key={line}>{line}</li>
          ))}
          {notes.map(note => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
