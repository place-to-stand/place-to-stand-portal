'use client'

import { useEffect, useState } from 'react'

import { formatCalendarDate } from '@placetostand/ui/dates'
import { formatCurrency } from '@placetostand/ui/numbers'

import { checkWorkflowRunLink } from '@/app/(dashboard)/managed-services/actions/runs'
import { SheetFormHeader } from '@/components/sheets/sheet-form-header'
import { SheetRecordMenu } from '@/components/sheets/sheet-record-menu'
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
import { msRunKindLabel } from '@/lib/managed-services/run-areas'
import type { MsRunDetail } from '@/lib/managed-services/types'
import { cn } from '@/lib/utils'

import { MsRatingBadge, MsReportStateBadge } from './ms-badges'
import { MsKv, msDuration } from './ms-parts'
import { ReportDialog, ReportMenuItem } from './report-download'
import { RunReport } from './run-report'
import { RunSidebar } from './run-sidebar'

/**
 * The run's Vercel Workflows page once the check comes back; null until
 * then, and for good once the runner reports retention deleted it.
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
  const workflowUrl = useWorkflowRunUrl(run.workflowRunId, run.completedAt)
  const [reportOpen, setReportOpen] = useState(false)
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
          menu={
            run.reportMarkdown ? (
              <SheetRecordMenu
                noun='Report'
                items={<ReportMenuItem onOpen={() => setReportOpen(true)} />}
              />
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
            <div className='flex flex-col gap-5 px-6 pt-6 pb-8'>
              <SheetSection title='Run details'>
                <dl className='grid grid-cols-3 gap-x-4 gap-y-3'>
                  <MsKv
                    label='Took'
                    value={msDuration(run.startedAt, run.completedAt)}
                  />
                  <MsKv
                    label='Cost'
                    help={
                      <>
                        <p>AI model spend for this run.</p>
                        <p>
                          Sandbox and compute are billed separately by Vercel.
                        </p>
                      </>
                    }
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

              <RunSidebar run={run} workflowUrl={workflowUrl} />
            </div>
          </div>
        </div>
        {run.reportMarkdown ? (
          <ReportDialog
            open={reportOpen}
            onOpenChange={setReportOpen}
            markdown={run.reportMarkdown}
            contractName={run.contractName}
            startedAt={run.startedAt}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  )
}
