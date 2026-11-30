'use client'

import { Check, RefreshCw, ShieldAlert, ShieldCheck, Undo2 } from 'lucide-react'

import { Button } from '@placetostand/ui/button'
// oxlint-disable-next-line no-restricted-imports -- a read-only sheet: its footer holds actions, not a save
import { SheetFooterBar } from '@/components/sheets/sheet-form-footer'
import { ENTITY_ICONS } from '@/lib/entity-accents'
import type { FeedbackRowState } from '@/lib/feedback/tokens'

import {
  closeFeedback,
  markFeedbackNotSpam,
  markFeedbackSpam,
  reopenFeedback,
  restoreFeedback,
} from '../actions'

export type FeedbackSheetRun = (
  action: (input: { id: string }) => Promise<{ error?: string }>,
  errorTitle: string,
  options?: { closes?: boolean; onSuccess?: () => void }
) => void

/**
 * The sheet's footer: each button saves on its own click. A report is New
 * until it is turned into a task, closed or marked as spam: Mark as spam on
 * the left, Mark as closed (or Reopen) and Turn into task on the right. A task or
 * spam report has only the way back (Not spam), an archived one Restore.
 */
export function FeedbackSheetFooter({
  state,
  archived,
  isPending,
  run,
  onTurnIntoTask,
}: {
  state: FeedbackRowState
  archived: boolean
  isPending: boolean
  run: FeedbackSheetRun
  onTurnIntoTask: () => void
}) {
  const TaskIcon = ENTITY_ICONS.task
  const open = !archived && (state === 'new' || state === 'closed')

  return (
    <SheetFooterBar>
      {open ? (
        <Button
          type='button'
          variant='ghost'
          size='sm'
          disabled={isPending}
          onClick={() =>
            run(markFeedbackSpam, 'Unable to mark the report as spam')
          }
        >
          <ShieldAlert />
          Mark as spam
        </Button>
      ) : (
        <span />
      )}
      <div className='flex items-center gap-2'>
        {archived ? (
          <Button
            type='button'
            variant='outline'
            size='sm'
            disabled={isPending}
            onClick={() =>
              run(restoreFeedback, 'Unable to restore the report', {
                closes: true,
              })
            }
          >
            <RefreshCw />
            Restore
          </Button>
        ) : state === 'spam' ? (
          <Button
            type='button'
            variant='outline'
            size='sm'
            disabled={isPending}
            onClick={() =>
              run(markFeedbackNotSpam, 'Unable to mark the report as not spam')
            }
          >
            <ShieldCheck />
            Not spam
          </Button>
        ) : open ? (
          <>
            {state === 'new' ? (
              <Button
                type='button'
                variant='outline'
                size='sm'
                disabled={isPending}
                onClick={() => run(closeFeedback, 'Unable to close the report')}
              >
                <Check />
                Mark as closed
              </Button>
            ) : (
              <Button
                type='button'
                variant='outline'
                size='sm'
                disabled={isPending}
                onClick={() =>
                  run(reopenFeedback, 'Unable to reopen the report')
                }
              >
                <Undo2 />
                Reopen
              </Button>
            )}
            <Button
              type='button'
              size='sm'
              disabled={isPending}
              onClick={onTurnIntoTask}
            >
              <TaskIcon />
              Turn into task
            </Button>
          </>
        ) : null}
      </div>
    </SheetFooterBar>
  )
}
