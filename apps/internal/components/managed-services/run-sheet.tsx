'use client'

import { useEffect, useState } from 'react'
import { ExternalLink } from 'lucide-react'

import { formatCalendarDate } from '@placetostand/ui/dates'
import { formatCurrency } from '@placetostand/ui/numbers'
import { Separator } from '@placetostand/ui/separator'

import { checkWorkflowRunLink } from '@/app/(dashboard)/managed-services/actions/runs'
import { SheetFormHeader } from '@/components/sheets/sheet-form-header'
import { SheetSection } from '@/components/sheets/sheet-section'
import {
  SHEET_SIDE_COLUMN_CLASSES,
  Sheet,
  SheetContent,
} from '@/components/ui/sheet'
import {
  MS_TIMESTAMP_STYLE,
  msWorkflowRunUrl,
} from '@/lib/managed-services/constants'
import { MS_AREA_LABELS } from '@/lib/managed-services/areas'
import {
  MS_CODE_SCAN_LABELS,
  msRunKindLabel,
} from '@/lib/managed-services/run-areas'
import type { MsRunDetail } from '@/lib/managed-services/types'
import { cn } from '@/lib/utils'

import { MsRatingBadge, MsReportStateBadge } from './ms-badges'
import { MS_KV_GRID, MsKv, msDuration } from './ms-parts'
import { RunReport } from './run-report'
import { RunTraceDetails } from './run-trace'

/**
 * The run's Vercel Workflows page, once the runner confirms it still has
 * its data; null until then, and for good once retention deleted it.
 */
function useWorkflowRunUrl(
  workflowRunId: string | null,
  completedAt: string | null
) {
  const url = workflowRunId
    ? msWorkflowRunUrl(workflowRunId, completedAt)
    : null
  const [checked, setChecked] = useState<{
    id: string
    viewable: boolean
  } | null>(null)
  useEffect(() => {
    if (!workflowRunId || !url) return
    let live = true
    checkWorkflowRunLink({ workflowRunId })
      .then(
        r => live && setChecked({ id: workflowRunId, viewable: r.viewable })
      )
      .catch(() => live && setChecked({ id: workflowRunId, viewable: false }))
    return () => {
      live = false
    }
  }, [workflowRunId, url])
  return checked?.id === workflowRunId && checked.viewable ? url : null
}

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
  const roles = Object.entries(run.costByRole).sort(
    (a, b) => b[1].usd - a[1].usd
  )
  const models = Object.entries(run.models).filter(([, m]) => m)
  const workflowUrl = useWorkflowRunUrl(run.workflowRunId, run.completedAt)
  const title = `${msRunKindLabel(run.kind, run.codeScan)}, ${formatCalendarDate(run.startedAt, MS_TIMESTAMP_STYLE)}`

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
            run.state ? (
              <MsReportStateBadge state={run.state} />
            ) : run.rating ? (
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
                <dl className='grid grid-cols-3 gap-x-4 gap-y-3'>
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
                  <MsKv
                    label='Started'
                    value={
                      run.trigger === 'SCHEDULED' ? 'On schedule' : 'Manually'
                    }
                  />
                </dl>
              </SheetSection>

              <Separator />
              <SheetSection title='Run details'>
                <div className='flex flex-col gap-6'>
                  <dl className={MS_KV_GRID}>
                    <MsKv
                      label='Reports run'
                      value={
                        run.covers.length
                          ? run.covers.map(a => MS_AREA_LABELS[a]).join(', ')
                          : null
                      }
                    />
                    {run.covers.includes('code') ? (
                      <MsKv
                        label='Code scanned'
                        value={
                          run.codeScan
                            ? MS_CODE_SCAN_LABELS[run.codeScan]
                            : 'Not recorded'
                        }
                      />
                    ) : null}
                    <RunTraceDetails run={run} />
                    <MsKv
                      wide
                      label='Workflow run'
                      value={
                        run.workflowRunId ? (
                          workflowUrl ? (
                            <a
                              href={workflowUrl}
                              target='_blank'
                              rel='noopener noreferrer'
                              className='inline-flex items-center gap-1 underline-offset-4 hover:underline'
                            >
                              <code className='text-xs'>
                                {run.workflowRunId}
                              </code>
                              <ExternalLink className='size-3.5' aria-hidden />
                            </a>
                          ) : (
                            <code className='text-xs'>{run.workflowRunId}</code>
                          )
                        ) : null
                      }
                    />
                  </dl>
                  {models.length ? (
                    <>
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
                </div>
              </SheetSection>
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
