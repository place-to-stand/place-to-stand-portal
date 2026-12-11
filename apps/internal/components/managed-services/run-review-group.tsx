'use client'

import { useEffect, useMemo, useState } from 'react'

import { EmptyState } from '@placetostand/ui/empty-state'

import { useBoardSelection } from '@/components/board/board-selection'
import { FindingRecordRow } from '@/components/managed-services/ms-record-rows'
import { SheetRecordList } from '@/components/sheets/sheet-record-row'
import {
  MS_OCCURRENCE_LABELS,
  msSeverityRank,
} from '@/lib/managed-services/constants'
import { getFindingTasks } from '@/app/(dashboard)/managed-services/actions/finding-tasks'
import { subscribeFindingDecided } from '@/lib/managed-services/finding-decided'
import { subscribeFindingsTasked } from '@/lib/managed-services/finding-tasked-event'
import { msSourceLabel } from '@/lib/managed-services/run-areas'
import type {
  MsFindingStatus,
  MsFindingTask,
  MsRunDetail,
} from '@/lib/managed-services/types'

import {
  FindingTaskAvatar,
  findingTaskAssignee,
  findingTaskLabel,
} from './finding-task-chip'
import { MsFindingStatusBadge, MsSeverityBadge } from './ms-badges'

/** A Fixed in production finding's note: it still grades until confirmed. */
const FIXED_WAITING = 'Waiting for the next report'

/** Statuses saved since the report loaded, by finding id. */
export type DecidedFindings = Record<string, MsFindingStatus>

/**
 * Decisions saved while the report is open, so their rows can show them in
 * place. The report's lists and ratings stay as loaded until its Refresh,
 * so a row doesn't move or vanish mid-review.
 */
export function useDecidedFindings(run: MsRunDetail) {
  const [decided, setDecided] = useState<DecidedFindings>({})
  // A reloaded report already has them in its lists and ratings.
  const [loaded, setLoaded] = useState(run)
  if (loaded !== run) {
    setLoaded(run)
    setDecided({})
  }
  useEffect(
    () =>
      subscribeFindingDecided(({ id, status }) =>
        setDecided(previous => ({ ...previous, [id]: status }))
      ),
    []
  )
  return decided
}

type ReviewItems = MsRunDetail['review']

/**
 * The report's review queue with tasks made since it loaded (from the
 * finding sheet or Make tasks) shown in place. Tasked findings stay in the
 * lists, so this doesn't move rows; `changed` counts them for Refresh.
 */
export function useTaskedReview(run: MsRunDetail) {
  const [tasks, setTasks] = useState<Record<string, MsFindingTask | null>>({})
  const [loaded, setLoaded] = useState(run)
  if (loaded !== run) {
    setLoaded(run)
    setTasks({})
  }
  useEffect(
    () =>
      subscribeFindingsTasked(ids => {
        const mine = ids.filter(id => run.review.some(f => f.id === id))
        if (!mine.length) return
        void getFindingTasks({ ids: mine })
          .then(found => setTasks(previous => ({ ...previous, ...found })))
          .catch(error => console.error('Failed to load finding tasks', error))
      }),
    [run.review]
  )
  return useMemo(() => {
    const review = run.review.map(f =>
      f.id in tasks ? { ...f, liveTask: tasks[f.id] } : f
    )
    const changed = run.review.filter(
      f => f.id in tasks && Boolean(tasks[f.id]) !== Boolean(f.liveTask)
    ).length
    return { review, changed }
  }, [run.review, tasks])
}

/** Most or least severe first: the order the lists show. */
export type SeverityOrder = 'high-first' | 'low-first'

const bySeverity = (items: ReviewItems, order: SeverityOrder) =>
  [...items].sort(
    (a, b) =>
      (msSeverityRank(a.severity) - msSeverityRank(b.severity)) *
      (order === 'low-first' ? -1 : 1)
  )

/**
 * The open findings picked for a bulk decision. Each list is a board
 * column: Shift-click picks a range down one list, ⌘-click (Ctrl) one
 * finding, a plain click opens it. Only the latest report's lists select.
 */
export function useReviewSelection(
  run: MsRunDetail,
  lists: ReviewItems[],
  order: SeverityOrder
) {
  const columns = useMemo(
    () => lists.map(items => bySeverity(items, order).map(f => f.id)),
    [lists, order]
  )
  return useBoardSelection(columns, run.live)
}

/** A tasked finding's detail-line part: "Task: In progress, Ada Lovelace". */
const taskNote = (f: ReviewItems[number]) =>
  f.liveTask
    ? `Task: ${findingTaskLabel({ ...f, liveTask: f.liveTask })}, ${findingTaskAssignee(f.liveTask)}`
    : null

/**
 * Findings still in the grade, most severe first. Collapsible; starts
 * closed. Every row's badge is its status once decided (Fixed in production,
 * or a decision saved since the report loaded), else its severity; its
 * detail line says when it's unconfirmed ("Code scan · Flagged"), tasked
 * (with the assignee's avatar by the badge), or fixed and waiting for the
 * next report.
 */
export function ReviewGroup({
  items,
  order,
  decided,
  empty,
}: {
  items: ReviewItems
  order: SeverityOrder
  decided: DecidedFindings
  empty?: string
}) {
  return (
    <div className='flex flex-col gap-3'>
      {items.length ? (
        <SheetRecordList>
          {bySeverity(items, order).map(f => {
            const status = decided[f.id] ?? f.status
            const statusBadge =
              status === 'OPEN' ? (
                <MsSeverityBadge severity={f.severity} />
              ) : (
                <MsFindingStatusBadge status={status} />
              )
            return (
              <FindingRecordRow
                key={f.id}
                finding={f}
                noIcon
                note={[
                  f.projectName,
                  msSourceLabel(f.key),
                  f.latestKind === 'FINDING'
                    ? null
                    : MS_OCCURRENCE_LABELS[f.latestKind],
                  f.status === 'FIXED_IN_PRODUCTION' ? FIXED_WAITING : null,
                  taskNote(f),
                ]
                  .filter(Boolean)
                  .join(' · ')}
                badge={
                  f.liveTask ? (
                    <span className='flex items-center gap-1.5'>
                      <FindingTaskAvatar task={f.liveTask} />
                      {statusBadge}
                    </span>
                  ) : status === 'OPEN' ? undefined : (
                    statusBadge
                  )
                }
              />
            )
          })}
        </SheetRecordList>
      ) : (
        <EmptyState message={empty ?? 'Nothing to review.'} />
      )}
    </div>
  )
}
