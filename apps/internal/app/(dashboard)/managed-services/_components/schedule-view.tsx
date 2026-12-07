'use client'

import { useState } from 'react'

import { Badge } from '@placetostand/ui/badge'
import { BADGE_TINTS } from '@placetostand/ui/badge-tints'
import { formatCalendarDate } from '@placetostand/ui/dates'
import { EmptyState } from '@placetostand/ui/empty-state'
import { msSelectionLabel } from '@/lib/managed-services/run-areas'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@placetostand/ui/table'

import { MS_TIMESTAMP_STYLE } from '@/lib/managed-services/constants'
import { MS_CADENCE_LABELS } from '@/lib/managed-services/schedule'
import {
  msNextRun,
  type MsPlannedRun,
  type MsSchedule,
} from '@/lib/managed-services/schedule-plan'
import {
  CLICKABLE_ROW_CLASS,
  getClickableRowProps,
} from '@/lib/table/clickable-row'
import { cn } from '@/lib/utils'

import { ScheduleDialog } from './schedule-dialog'
import { ScheduledRunDialog } from './scheduled-run-dialog'

const when = (s: string) => formatCalendarDate(s, MS_TIMESTAMP_STYLE)

const OVERLAP_LABELS = {
  RUN_BOTH: 'Runs both',
  SKIP: 'Skips',
} as const

/** A planned run's state, as a badge. */
function RunStateBadge({ run }: { run: MsPlannedRun }) {
  if (run.state === 'cancelled') {
    return <Badge variant='secondary'>Cancelled</Badge>
  }
  if (run.state === 'skipped') return <Badge variant='secondary'>Skipped</Badge>
  if (run.conflict) {
    return (
      <Badge variant='outline' className={BADGE_TINTS.amber}>
        Conflict
      </Badge>
    )
  }
  if (run.state === 'duplicate')
    return <Badge variant='outline'>Runs once</Badge>
  return (
    <Badge variant='outline'>{run.forced ? 'Runs anyway' : 'Scheduled'}</Badge>
  )
}

/**
 * A client's schedules, then every schedule's next runs together. A
 * schedule opens to edit; a run opens to cancel or restore it, or to run it
 * although its overlap rule skips it.
 */
export function ScheduleView({
  contractId,
  schedules,
  undecided,
  upcoming,
}: {
  contractId: string
  schedules: MsSchedule[]
  undecided: string[]
  upcoming: MsPlannedRun[]
}) {
  const [editing, setEditing] = useState<MsSchedule | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [open, setOpen] = useState<MsPlannedRun | null>(null)
  const byId = new Map(schedules.map(s => [s.id, s]))
  const names = (ids: string[]) =>
    ids
      .map(id =>
        byId.get(id) ? msSelectionLabel(byId.get(id)!.selection) : ''
      )
      .join(', ')

  const edit = (schedule: MsSchedule | undefined) => {
    if (!schedule) return
    setOpen(null)
    setEditing(schedule)
    setEditOpen(true)
  }

  return (
    <div className='space-y-6'>
      <section className='space-y-2'>
        <h2 className='text-sm font-medium'>Schedules</h2>
        <div className='overflow-hidden rounded-lg border'>
          <Table density='compact' layout='fixed' stack>
            <TableHeader>
              <TableRow className='bg-muted/40'>
                <TableHead>Reports</TableHead>
                <TableHead className='w-[20%]'>How often</TableHead>
                <TableHead className='w-[22%]'>Next run</TableHead>
                <TableHead className='w-[20%]'>Same-day overlap</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {schedules.length ? (
                schedules.map(s => (
                  <TableRow
                    key={s.id}
                    {...getClickableRowProps(() => edit(s))}
                    className={CLICKABLE_ROW_CLASS}
                  >
                    <TableCell className='truncate font-medium'>
                      {msSelectionLabel(s.selection)}
                    </TableCell>
                    <TableCell>{MS_CADENCE_LABELS[s.cadence]}</TableCell>
                    <TableCell className='text-muted-foreground'>
                      {(() => {
                        const next = msNextRun([s])
                        return next ? when(next) : '—'
                      })()}
                    </TableCell>
                    <TableCell>
                      {undecided.includes(s.id) ? (
                        <Badge variant='outline' className={BADGE_TINTS.amber}>
                          Undecided
                        </Badge>
                      ) : s.overlap ? (
                        <span className='text-muted-foreground'>
                          {OVERLAP_LABELS[s.overlap]}
                        </span>
                      ) : (
                        <span className='text-muted-foreground'>—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={4} className='p-4'>
                    <EmptyState message='No schedules. Add one to run reports on their own.' />
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </section>

      {schedules.length ? (
        <section className='space-y-2'>
          <h2 className='text-sm font-medium'>Upcoming</h2>
          <div className='overflow-hidden rounded-lg border'>
            <Table density='compact' layout='fixed' stack>
              <TableHeader>
                <TableRow className='bg-muted/40'>
                  <TableHead className='w-[20%]'>Date</TableHead>
                  <TableHead>Reports</TableHead>
                  <TableHead className='w-[20%]'>Schedule</TableHead>
                  <TableHead className='w-[16%]'>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {upcoming.map(run => {
                  const off =
                    run.state === 'cancelled' || run.state === 'skipped'
                  return (
                    <TableRow
                      key={`${run.scheduleId}:${run.at}`}
                      {...getClickableRowProps(() => setOpen(run))}
                      className={CLICKABLE_ROW_CLASS}
                    >
                      <TableCell
                        className={cn(
                          'text-muted-foreground',
                          off && 'line-through'
                        )}
                      >
                        {when(run.at)}
                      </TableCell>
                      <TableCell>
                        <span className='block truncate'>
                          {msSelectionLabel(run.selection)}
                        </span>
                        {run.overlaps.length && run.state !== 'cancelled' ? (
                          <span className='text-muted-foreground block truncate text-xs'>
                            {run.state === 'skipped'
                              ? `Covered by ${names(run.overlaps)}`
                              : `Same day as ${names(run.overlaps)}`}
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell className='text-muted-foreground'>
                        {byId.get(run.scheduleId)
                          ? MS_CADENCE_LABELS[byId.get(run.scheduleId)!.cadence]
                          : '—'}
                      </TableCell>
                      <TableCell>
                        <RunStateBadge run={run} />
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </section>
      ) : null}

      <ScheduledRunDialog
        contractId={contractId}
        run={open}
        schedules={schedules}
        onClose={() => setOpen(null)}
        onEdit={edit}
      />

      <ScheduleDialog
        contractId={contractId}
        schedules={schedules}
        editing={editing}
        open={editOpen}
        onOpenChange={setEditOpen}
      />
    </div>
  )
}
