'use client'

import { useArchivedToast } from '@/components/table/use-archived-toast'

import { useCallback, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'

import { Badge } from '@placetostand/ui/badge'
import { CalendarClock, Check, ShieldAlert } from 'lucide-react'

import { formatCalendarDate, formatRelativeTime } from '@placetostand/ui/dates'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { SheetFormHeader } from '@/components/sheets/sheet-form-header'
import { SheetRecordMenu } from '@/components/sheets/sheet-record-menu'
import { EntityList } from '@/components/sheets/entity-list'
import { TaskRecordRow } from '@/components/sheets/work-record-rows'
import {
  ReadOnlySheetBody,
  SheetMetaItem,
  SheetMetaList,
} from '@/components/sheets/read-only-sheet'
import { SheetSection } from '@/components/sheets/sheet-section'
import { toastLink, useToast } from '@/components/ui/use-toast'
import { LinkedText } from '@/components/ui/linked-text'
import { emitSheetRecordSaved } from '@/lib/sheets/record-saved'
import { FEEDBACK_TYPE_LABELS } from '@/lib/feedback/constants'
import { feedbackHeadline } from '@/lib/feedback/task-draft'
import {
  FEEDBACK_STATE_LABELS,
  FEEDBACK_STATE_TOKENS,
  FEEDBACK_TYPE_TOKENS,
  feedbackHandledLabel,
  feedbackRowState,
} from '@/lib/feedback/tokens'
import type { FeedbackReportRecord } from '@/lib/feedback/types'
import { isSpamReason, SPAM_REASON_LABELS } from '@/lib/form-submissions/spam'

import { archiveFeedback, turnFeedbackIntoTask } from '../actions'
import { FeedbackReportConsole } from './feedback-sheet-console'
import {
  FeedbackReportFacts,
  FeedbackReportScreenshot,
  FeedbackReportSession,
} from './feedback-sheet-details'
import {
  FeedbackSheetFooter,
  type FeedbackSheetRun,
} from './feedback-sheet-footer'

const RECEIVED_STYLE = {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
} as const

type FeedbackSheetProps = {
  report: FeedbackReportRecord | null
  onOpenChange: (open: boolean) => void
  /** Called after an action moved the report off the current list. */
  onRowRemoved?: () => void
}

/**
 * One feedback report: what the reporter wrote, their screenshot, the page
 * and the session. Read-only; each action in the footer saves on its own
 * click. Turn into task is the main step; Archive is in the header menu.
 */
export function FeedbackSheet({
  report,
  onOpenChange,
  onRowRemoved,
}: FeedbackSheetProps) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [isPending, startTransition] = useTransition()
  const archivedToast = useArchivedToast()
  const [retained, setRetained] = useState(report)

  // Keep the last report through the close animation.
  if (report && report !== retained) setRetained(report)
  const shown = report ?? retained

  const run: FeedbackSheetRun = useCallback(
    (
      action: (input: { id: string }) => Promise<{ error?: string }>,
      errorTitle: string,
      {
        closes = false,
        onSuccess,
      }: { closes?: boolean; onSuccess?: () => void } = {}
    ) => {
      if (!shown) return
      startTransition(async () => {
        const result = await action({ id: shown.id })
        if (result.error) {
          toast({
            title: errorTitle,
            description: result.error,
            variant: 'destructive',
            link: toastLink('feedback', shown.id),
          })
          router.refresh()
          return
        }
        onSuccess?.()
        // A task sheet below may show this report's card.
        void queryClient.invalidateQueries({
          queryKey: ['taskFeedbackReports'],
        })
        if (closes) {
          onOpenChange(false)
          if (onRowRemoved) {
            onRowRemoved()
            return
          }
        } else {
          // A sheet the SheetHost serves holds its own copy: reload it.
          emitSheetRecordSaved('feedback', shown.id)
        }
        router.refresh()
      })
    },
    [onOpenChange, onRowRemoved, queryClient, router, shown, toast]
  )

  const handleTurnIntoTask = useCallback(() => {
    if (!shown) return
    startTransition(async () => {
      const result = await turnFeedbackIntoTask({ id: shown.id })
      if (result.error !== undefined) {
        toast({
          title: 'Unable to turn the report into a task',
          description: result.error,
          variant: 'destructive',
          link: toastLink('feedback', shown.id),
        })
        router.refresh()
        return
      }
      toast({
        title: 'Task created',
        description: 'It is on deck in the project, with nobody assigned.',
        link: toastLink('task', result.taskId),
      })
      emitSheetRecordSaved('feedback', shown.id)
      void queryClient.invalidateQueries({ queryKey: ['taskFeedbackReports'] })
      router.refresh()
    })
  }, [queryClient, router, shown, toast])

  if (!shown) return null

  const archived = shown.deletedAt !== null
  const state = feedbackRowState(shown)
  const isSpam = state === 'spam'
  const headline = feedbackHeadline(shown.message)
  const handled = feedbackHandledLabel(state, shown.handledByName)

  return (
    <Sheet open={Boolean(report)} onOpenChange={onOpenChange}>
      <SheetContent
        hideCloseButton
        columns={2}
        className='flex w-full flex-col gap-0 overflow-hidden p-0'
      >
        <SheetFormHeader
          entity='feedback'
          title={headline || `${FEEDBACK_TYPE_LABELS[shown.type]} report`}
          menu={
            archived ? null : (
              <SheetRecordMenu
                noun='Report'
                onRequestArchive={() =>
                  run(archiveFeedback, 'Unable to archive the report', {
                    closes: true,
                    onSuccess: () =>
                      archivedToast({
                        entity: 'feedback',
                        ids: [shown.id],
                        restoredLink: 'feedback',
                        title: 'Report archived',
                        description: headline || undefined,
                        name: headline || undefined,
                        link: toastLink('feedback', shown.id, {
                          archived: true,
                        }),
                      }),
                  })
                }
                archiveDisabled={isPending}
              />
            )
          }
        />

        <ReadOnlySheetBody
          main={
            <>
              <SheetSection title='Report'>
                {/* What the reporter saw first: most reports are read from
                    the picture. Same gap between the parts as between the
                    facts. */}
                <FeedbackReportScreenshot shown={shown} />
                <FeedbackReportFacts shown={shown} />
                <div className='flex flex-col gap-1'>
                  <span className='text-muted-foreground text-xs'>Message</span>
                  <p className='bg-muted/50 rounded-md p-3 text-sm whitespace-pre-wrap'>
                    <LinkedText text={shown.message} />
                  </p>
                </div>
              </SheetSection>
              <FeedbackReportConsole shown={shown} />
            </>
          }
          // A task's footer would be empty: its card opens the task.
          footer={
            archived || (state !== 'task' && state !== 'done') ? (
              <FeedbackSheetFooter
                state={state}
                archived={archived}
                isPending={isPending}
                run={run}
                onTurnIntoTask={handleTurnIntoTask}
              />
            ) : null
          }
          side={
            <>
              {/* The task it turned into, as an invoice shows its hour
                  blocks. Archived tasks open too. */}
              {shown.taskId ? (
                <EntityList title='Linked task' isEmpty={false} emptyMessage=''>
                  <TaskRecordRow
                    task={{
                      id: shown.taskId,
                      title: shown.taskTitle ?? 'Task',
                      status: shown.taskStatus,
                      projectName: shown.projectName,
                    }}
                    archived={shown.taskArchived}
                    note={shown.taskArchived ? 'Archived' : undefined}
                  />
                </EntityList>
              ) : null}
              {/* What it is and when, above the technical trail. */}
              <div className='flex flex-col gap-3'>
                <div className='flex flex-wrap items-center gap-2'>
                  <Badge
                    variant='outline'
                    className={FEEDBACK_TYPE_TOKENS[shown.type]}
                  >
                    {FEEDBACK_TYPE_LABELS[shown.type]}
                  </Badge>
                  <Badge
                    variant='outline'
                    className={FEEDBACK_STATE_TOKENS[state]}
                  >
                    {FEEDBACK_STATE_LABELS[state]}
                  </Badge>
                </div>
                <SheetMetaList>
                  <SheetMetaItem icon={CalendarClock}>
                    Received{' '}
                    {formatCalendarDate(shown.createdAt, RECEIVED_STYLE)}
                  </SheetMetaItem>
                  {isSpam ? (
                    <SheetMetaItem icon={ShieldAlert}>
                      {shown.spamReason && isSpamReason(shown.spamReason)
                        ? SPAM_REASON_LABELS[shown.spamReason]
                        : SPAM_REASON_LABELS.marked}
                    </SheetMetaItem>
                  ) : null}
                  {handled && shown.handledAt ? (
                    <SheetMetaItem icon={Check}>
                      {handled} {formatRelativeTime(shown.handledAt)}
                    </SheetMetaItem>
                  ) : null}
                </SheetMetaList>
              </div>
              <FeedbackReportSession shown={shown} />
            </>
          }
        />
      </SheetContent>
    </Sheet>
  )
}
