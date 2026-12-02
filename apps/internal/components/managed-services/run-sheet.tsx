'use client'

import { formatCalendarDate } from '@placetostand/ui/dates'
import { EmptyState } from '@placetostand/ui/empty-state'
import { formatCurrency } from '@placetostand/ui/numbers'
import { Separator } from '@placetostand/ui/separator'

import { FindingRecordRow } from '@/components/managed-services/ms-record-rows'
import { SheetFormHeader } from '@/components/sheets/sheet-form-header'
import { SheetRecordList } from '@/components/sheets/sheet-record-row'
import { SheetSection } from '@/components/sheets/sheet-section'
import {
  SHEET_SIDE_COLUMN_CLASSES,
  Sheet,
  SheetContent,
} from '@/components/ui/sheet'
import {
  MS_RUN_KIND_LABELS,
  MS_TIMESTAMP_STYLE,
  msSeverityRank,
} from '@/lib/managed-services/constants'
import type { MsRunDetail } from '@/lib/managed-services/types'
import { cn } from '@/lib/utils'

import { MsOccurrenceBadge, MsRatingBadge } from './ms-badges'
import { MS_KV_GRID, MsKv, msDuration } from './ms-parts'
import { RunReport } from './run-report'

const OCCURRENCE_ORDER = { FINDING: 0, FLAGGED: 1, DISMISSED: 2 } as const

/**
 * A run, read-only: the report on the left (verdict, what needs attention,
 * jobs, follow-ups); what it cost and every finding it reported on the right. Two columns like the submission sheet.
 */
export function RunSheet({
  run,
  open,
  onOpenChange,
}: {
  run: MsRunDetail
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const items = [...run.items].sort(
    (a, b) =>
      OCCURRENCE_ORDER[a.kind] - OCCURRENCE_ORDER[b.kind] ||
      msSeverityRank(a.severity) - msSeverityRank(b.severity)
  )
  const roles = Object.entries(run.costByRole).sort(
    (a, b) => b[1].usd - a[1].usd
  )
  const models = Object.entries(run.models).filter(([, m]) => m)
  const title = `${MS_RUN_KIND_LABELS[run.kind]}, ${formatCalendarDate(run.startedAt, MS_TIMESTAMP_STYLE)}`

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        hideCloseButton
        columns={2}
        className='flex w-full flex-col gap-0 overflow-hidden p-0'
      >
        <SheetFormHeader
          entity='run'
          title={title}
          badges={
            run.kind !== 'full_report' && run.rating ? (
              <MsRatingBadge rating={run.rating} />
            ) : null
          }
        />
        <div className='flex min-h-0 flex-1 max-lg:flex-col max-lg:overflow-y-auto'>
          <div className='flex flex-1 flex-col overflow-hidden max-lg:contents lg:border-r'>
            <div className='flex flex-1 flex-col gap-6 px-6 pt-6 pb-8 lg:overflow-y-auto [&>*]:shrink-0'>
              <RunReport run={run} />
            </div>
          </div>
          <div
            className={cn(
              'bg-muted/20 flex-shrink-0 max-lg:border-t lg:overflow-y-auto',
              SHEET_SIDE_COLUMN_CLASSES.default
            )}
          >
            <div className='flex flex-col gap-6 px-6 pt-6 pb-8'>
              <SheetSection>
                <dl className={MS_KV_GRID}>
                  <MsKv label='Contract' value={run.contractName} />
                  <MsKv
                    label='Took'
                    value={msDuration(run.startedAt, run.completedAt)}
                  />
                  <MsKv
                    label='Cost'
                    value={
                      run.costUsd === null ? null : formatCurrency(run.costUsd)
                    }
                  />
                  <MsKv label='Status' value={run.status.toLowerCase()} />
                  <MsKv
                    label='Started'
                    value={
                      run.trigger === 'SCHEDULED' ? 'On schedule' : 'Manually'
                    }
                  />
                  <MsKv
                    wide
                    label='Workflow run'
                    value={
                      run.workflowRunId ? (
                        <code className='text-xs'>{run.workflowRunId}</code>
                      ) : null
                    }
                  />
                </dl>
              </SheetSection>

              {models.length ? (
                <>
                  <Separator />
                  <SheetSection title='Models'>
                    <dl className={MS_KV_GRID}>
                      {models.map(([role, model]) => (
                        <MsKv
                          key={role}
                          label={role}
                          value={<code className='text-xs'>{model}</code>}
                        />
                      ))}
                    </dl>
                  </SheetSection>
                </>
              ) : null}

              {roles.length ? (
                <>
                  <Separator />
                  <SheetSection title='Cost by role'>
                    <dl className={MS_KV_GRID}>
                      {roles.map(([role, c]) => (
                        <MsKv
                          key={role}
                          label={`${role} (${c.requests})`}
                          value={formatCurrency(c.usd)}
                        />
                      ))}
                    </dl>
                  </SheetSection>
                </>
              ) : null}

              <Separator />
              <SheetSection title={`Findings (${items.length})`} list>
                {items.length ? (
                  <SheetRecordList>
                    {items.map(i => (
                      <FindingRecordRow
                        key={i.findingId}
                        finding={{
                          id: i.findingId,
                          title: i.title,
                          job: i.job,
                          severity: i.severity,
                        }}
                        note={`${MS_RUN_KIND_LABELS[i.job]}${i.isNew ? ' · New in this run' : ''}`}
                        badge={
                          i.kind === 'FINDING' ? undefined : (
                            <MsOccurrenceBadge kind={i.kind} />
                          )
                        }
                      />
                    ))}
                  </SheetRecordList>
                ) : (
                  <EmptyState message='This run reported nothing.' />
                )}
              </SheetSection>
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
