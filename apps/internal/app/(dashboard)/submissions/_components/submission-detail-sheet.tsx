'use client'

import { useArchivedToast } from '@/components/table/use-archived-toast'
import { EmptyState } from '@placetostand/ui/empty-state'
import { useCallback, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import {
  Check,
  CalendarClock,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  Timer,
  Undo2,
} from 'lucide-react'

import { Badge } from '@placetostand/ui/badge'
import { Button } from '@placetostand/ui/button'
import { Separator } from '@placetostand/ui/separator'
import { Sheet, SheetContent } from '@/components/ui/sheet'
// oxlint-disable-next-line no-restricted-imports -- a read-only sheet: its footer holds actions, not a save
import { SheetFooterBar } from '@/components/sheets/sheet-form-footer'
import { SheetFormHeader } from '@/components/sheets/sheet-form-header'
import { SheetRecordMenu } from '@/components/sheets/sheet-record-menu'
import { SheetSection } from '@/components/sheets/sheet-section'
import {
  ReadOnlySheetBody,
  SheetFact,
  SheetFacts,
  SheetMetaItem,
  SheetMetaList,
} from '@/components/sheets/read-only-sheet'
import { EntityList } from '@/components/sheets/entity-list'
import { LeadRecordRow } from '@/components/sheets/entity-record-rows'
import { toastLink, useToast } from '@/components/ui/use-toast'
import { formatCalendarDate, formatRelativeTime } from '@placetostand/ui/dates'
import { RETRY_MAX_AGE_HOURS } from '@/lib/form-submissions/delivery/constants'
import { cn } from '@/lib/utils'
import {
  ATTRIBUTION_CHANNEL_LABELS,
  describeAttribution,
} from '@/lib/form-submissions/attribution'
import {
  ATTRIBUTION_CHANNEL_TOKENS,
  FORM_SUBMISSION_KIND_LABELS,
  FORM_SUBMISSION_STATUS_LABELS,
  FORM_SUBMISSION_STATUS_TOKENS,
} from '@/lib/form-submissions/constants'
import {
  SUBMISSION_STATE_LABELS,
  SUBMISSION_STATE_TOKENS,
  submissionHandledLabel,
  submissionRowState,
} from '@/lib/form-submissions/state'
import { ENTITY_ICONS } from '@/lib/entity-accents'
import { leadHref } from '@/lib/sheets/hrefs'
import { isSpamReason, SPAM_REASON_LABELS } from '@/lib/form-submissions/spam'
import type { FormSubmissionRecord } from '@/lib/form-submissions/types'
import {
  acknowledgeSubmission,
  archiveSubmission,
  markSubmissionNotSpam,
  markSubmissionSpam,
  restoreSubmission,
  turnSubmissionIntoLead,
  unacknowledgeSubmission,
} from '../actions'

type SubmissionDetailSheetProps = {
  submission: FormSubmissionRecord | null
  mode: 'active' | 'archive'
  onOpenChange: (open: boolean) => void
  /** Called instead of a plain refresh when an action removed the row from the current list (pagination back-step). */
  onRowRemoved?: () => void
}

/** "42s" under a minute, "3m 12s" above it. */
function formatDuration(ms: number): string {
  const total = Math.round(ms / 1000)
  if (total < 60) {
    return `${total}s`
  }
  return `${Math.floor(total / 60)}m ${total % 60}s`
}

const STARTED_STYLE = {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
} as const

const EMAIL_STAMP_STYLE = {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
} as const

/**
 * A null stamp means the retry sweep still owes the email — until the retry
 * window has passed, after which nothing will send it and the copy says so.
 */
function formatEmailStamp(
  sentAt: string | null,
  requestedAt: string,
  { applies }: { applies: boolean }
): string {
  if (!applies) return 'Not applicable'

  const formatted = formatCalendarDate(sentAt, EMAIL_STAMP_STYLE)
  if (formatted) return `Sent ${formatted}`

  const requestedMs = new Date(requestedAt).getTime()
  const expired =
    Number.isFinite(requestedMs) &&
    Date.now() - requestedMs > RETRY_MAX_AGE_HOURS * 60 * 60 * 1000

  return expired ? 'Not sent — retry window passed' : 'Queued for retry'
}

/** Renders `—` for null/empty so empty fields read consistently. */
function value(input: string | number | boolean | null | undefined) {
  if (input === null || input === undefined || input === '') {
    return '—'
  }
  if (typeof input === 'boolean') {
    return input ? 'Yes' : 'No'
  }
  return String(input)
}

function formatAnswer(
  raw: FormSubmissionRecord['responses'][number]
): React.ReactNode {
  if (raw.labels.length > 0) {
    return raw.labels.join(', ')
  }
  if (typeof raw.value === 'string' && raw.value.trim()) {
    return raw.value
  }
  if (Array.isArray(raw.value) && raw.value.length > 0) {
    return raw.value.join(', ')
  }
  return <span className='text-muted-foreground italic'>Unanswered</span>
}

export function SubmissionDetailSheet({
  submission,
  mode,
  onOpenChange,
  onRowRemoved,
}: SubmissionDetailSheetProps) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const archivedToast = useArchivedToast()
  // Acknowledge/unacknowledge keep the sheet open, so the state is
  // lifted optimistically — the `submission` prop is stale only until the
  // parent re-renders from router.refresh() (selection is derived from
  // fresh props in the table).
  const [ackOverride, setAckOverride] = useState<{
    id: string
    acknowledged: boolean
  } | null>(null)
  // Same optimistic pattern for Mark as spam / Not spam.
  const [spamOverride, setSpamOverride] = useState<{
    id: string
    spam: boolean
  } | null>(null)
  const [retainedSubmission, setRetainedSubmission] = useState(submission)
  const [isPending, startTransition] = useTransition()

  // Reconcile the optimistic override: drop it when the sheet closes, a
  // different row is opened, or the refreshed server state confirms it.
  // Without this, re-opening a row after an external change (e.g. a beacon
  // re-flagging it as unread) would replay a stale "acknowledged" override. Uses the
  // adjust-state-during-render pattern (not an effect) so React restarts
  // the render immediately instead of cascading a second commit.
  if (
    ackOverride &&
    (!submission ||
      submission.id !== ackOverride.id ||
      (submission.acknowledgedAt !== null) === ackOverride.acknowledged)
  ) {
    setAckOverride(null)
  }
  if (
    spamOverride &&
    (!submission ||
      submission.id !== spamOverride.id ||
      (submission.spamReason !== null) === spamOverride.spam)
  ) {
    setSpamOverride(null)
  }

  // Keep-open actions: run, then refresh underneath the open sheet.
  const runInlineAction = useCallback(
    (
      run: () => Promise<{ error?: string }>,
      errorTitle: string,
      onSuccess: () => void
    ) => {
      if (!submission) {
        return
      }

      startTransition(async () => {
        const result = await run()

        if (result.error) {
          toast({
            title: errorTitle,
            description: result.error,
            variant: 'destructive',
            link: toastLink('submission', submission.id),
          })
          // The row may have changed underneath us — show the latest.
          router.refresh()
          return
        }

        onSuccess()
        // A lead sheet below may show this submission's card.
        void queryClient.invalidateQueries({ queryKey: ['leadSubmissions'] })
        router.refresh()
      })
    },
    [queryClient, router, submission, toast]
  )

  const handleAcknowledge = useCallback(() => {
    if (!submission) {
      return
    }
    runInlineAction(
      () =>
        acknowledgeSubmission({
          id: submission.id,
          // Version token: the row as rendered (the stale-view guard).
          expectedLastActivityAt: submission.lastActivityAt,
        }),
      'Unable to close submission',
      () => setAckOverride({ id: submission.id, acknowledged: true })
    )
  }, [runInlineAction, submission])

  const handleUnacknowledge = useCallback(() => {
    if (!submission) {
      return
    }
    runInlineAction(
      () => unacknowledgeSubmission({ id: submission.id }),
      'Unable to reopen submission',
      () => setAckOverride({ id: submission.id, acknowledged: false })
    )
  }, [runInlineAction, submission])

  const handleMarkSpam = useCallback(() => {
    if (!submission) {
      return
    }
    runInlineAction(
      () => markSubmissionSpam({ id: submission.id }),
      'Unable to mark submission as spam',
      () => setSpamOverride({ id: submission.id, spam: true })
    )
  }, [runInlineAction, submission])

  const handleMarkNotSpam = useCallback(() => {
    if (!submission) {
      return
    }
    runInlineAction(
      () => markSubmissionNotSpam({ id: submission.id }),
      'Unable to mark submission as not spam',
      () => {
        setSpamOverride({ id: submission.id, spam: false })
        // Not spam re-flags the row as New.
        setAckOverride({ id: submission.id, acknowledged: false })
      }
    )
  }, [runInlineAction, submission])

  // Makes the lead, then opens it.
  const handleTurnIntoLead = useCallback(() => {
    if (!submission) {
      return
    }
    startTransition(async () => {
      const result = await turnSubmissionIntoLead({ id: submission.id })
      if (result.error || !result.leadId) {
        toast({
          title: 'Unable to make the lead',
          description: result.error,
          variant: 'destructive',
          link: toastLink('submission', submission.id),
        })
        router.refresh()
        return
      }
      router.push(leadHref(result.leadId))
    })
  }, [router, submission, toast])

  // Archive/restore CLOSE the sheet — the row leaves the
  // current tab's list.
  const runClosingAction = useCallback(
    (
      action: (input: { id: string }) => Promise<{ error?: string }>,
      errorTitle: string,
      onSuccess?: (id: string) => void
    ) => {
      if (!submission) {
        return
      }

      // Close first, so the URL no longer names the submission when the
      // request goes out. The action re-renders the page for that URL, and a
      // link to a submission on the other tab sends the page there (or
      // reloads it, losing the toast and its Undo). A failure says so, with
      // a link back to it.
      onOpenChange(false)
      startTransition(async () => {
        const result = await action({ id: submission.id })

        if (result.error) {
          toast({
            title: errorTitle,
            description: result.error,
            variant: 'destructive',
            link: toastLink('submission', submission.id),
          })
          return
        }

        onSuccess?.(submission.id)
        void queryClient.invalidateQueries({ queryKey: ['leadSubmissions'] })

        // The row left this tab's list — let the parent step pagination
        // back if that emptied the page.
        if (onRowRemoved) {
          onRowRemoved()
        } else {
          router.refresh()
        }
      })
    },
    [onOpenChange, onRowRemoved, queryClient, router, submission, toast]
  )

  const handleArchive = useCallback(() => {
    runClosingAction(archiveSubmission, 'Unable to archive submission', id =>
      archivedToast({
        entity: 'submission',
        ids: [id],
        restoredLink: 'submission',
        title: 'Submission archived',
        link: toastLink('submission', id, { archived: true }),
      })
    )
  }, [archivedToast, runClosingAction])

  const handleRestore = useCallback(() => {
    runClosingAction(restoreSubmission, 'Unable to restore submission')
  }, [runClosingAction])

  // Retain the last row through the close animation — the parent nulls
  // `submission` on close, and unmounting instantly would skip the sheet's
  // exit transition (adjust-during-render retention).
  if (submission && submission !== retainedSubmission) {
    setRetainedSubmission(submission)
  }
  const displaySubmission = submission ?? retainedSubmission

  if (!displaySubmission) {
    return null
  }

  const override = ackOverride?.id === displaySubmission.id ? ackOverride : null
  const acknowledged = override
    ? override.acknowledged
    : displaySubmission.acknowledgedAt !== null
  const spamOverrideHere =
    spamOverride?.id === displaySubmission.id ? spamOverride : null
  const spamReason = spamOverrideHere
    ? spamOverrideHere.spam
      ? (displaySubmission.spamReason ?? 'marked')
      : null
    : displaySubmission.spamReason
  const isSpam = spamReason !== null
  // New until turned into a lead, closed or marked as spam.
  const state = submissionRowState({
    ...displaySubmission,
    spamReason,
    acknowledgedAt: acknowledged
      ? (displaySubmission.acknowledgedAt ?? 'now')
      : null,
  })
  // An optimistic change is the viewer's own; the name lands on refresh.
  const handled =
    override || spamOverrideHere
      ? null
      : submissionHandledLabel(state, displaySubmission.handledByName)
  const handledAt =
    override || spamOverrideHere ? null : displaySubmission.acknowledgedAt
  const open = mode === 'active' && (state === 'new' || state === 'closed')
  // Only the contact form is checked for spam, so only it can be marked.
  const canMarkSpam = open && displaySubmission.kind === 'contact'
  // A lead needs someone to call: a name or an email.
  const canTurnIntoLead =
    mode === 'active' &&
    state !== 'lead' &&
    state !== 'spam' &&
    Boolean(
      displaySubmission.contactName?.trim() ||
      displaySubmission.contactEmail?.trim()
    )
  const LeadIcon = ENTITY_ICONS.lead

  const isAudit = displaySubmission.kind === 'audit'
  // A mailing-list signup carries an email only: no name, company or note.
  const isSubscribe = displaySubmission.kind === 'subscribe'
  const source = describeAttribution(displaySubmission)
  // Not a hook: the sheet returns early above when nothing is selected. The
  // React Compiler memoises this; the clock read only changes the copy at
  // the 72-hour boundary, which is a fine time for it to change.
  const emailStamps = displaySubmission.deliveryRequestedAt
    ? {
        team: formatEmailStamp(
          displaySubmission.teamNotifiedAt,
          displaySubmission.deliveryRequestedAt,
          { applies: true }
        ),
        confirmation: formatEmailStamp(
          displaySubmission.confirmationSentAt,
          displaySubmission.deliveryRequestedAt,
          // An audit captured without a stored result has nothing to confirm
          // (mirrors the sweep predicate).
          { applies: !isAudit || displaySubmission.result !== null }
        ),
      }
    : null
  const hasFeedback =
    displaySubmission.feedbackHelpful !== null ||
    Boolean(displaySubmission.feedbackComment)
  const hasAttribution = Boolean(
    displaySubmission.utmSource ||
    displaySubmission.utmMedium ||
    displaySubmission.utmCampaign ||
    displaySubmission.utmTerm ||
    displaySubmission.utmContent ||
    displaySubmission.gclid ||
    displaySubmission.referrer ||
    displaySubmission.landingPath
  )

  return (
    <Sheet open={Boolean(submission)} onOpenChange={onOpenChange}>
      <SheetContent
        hideCloseButton
        columns={2}
        className='flex w-full flex-col gap-0 overflow-hidden p-0'
      >
        <SheetFormHeader
          entity='submission'
          title={`${FORM_SUBMISSION_KIND_LABELS[displaySubmission.kind]} submission`}
          menu={
            mode === 'active' ? (
              <SheetRecordMenu
                noun='Submission'
                onRequestArchive={handleArchive}
                archiveDisabled={isPending}
              />
            ) : null
          }
        />

        <ReadOnlySheetBody
          main={
            <>
              <SheetSection title='Contact details'>
                <SheetFacts>
                  {!isSubscribe && (
                    <SheetFact
                      label='Name'
                      value={value(displaySubmission.contactName)}
                    />
                  )}
                  <SheetFact
                    label='Email'
                    value={
                      displaySubmission.contactEmail ? (
                        // The natural post-triage action is emailing the
                        // prospect — make the address actionable.
                        <a
                          href={`mailto:${displaySubmission.contactEmail}`}
                          className='text-primary hover:underline'
                        >
                          {displaySubmission.contactEmail}
                        </a>
                      ) : (
                        '—'
                      )
                    }
                  />
                  {!isSubscribe && (
                    <>
                      <SheetFact
                        label='Company'
                        value={value(displaySubmission.contactCompany)}
                      />
                      <SheetFact
                        label='Website'
                        value={value(displaySubmission.contactWebsite)}
                      />
                    </>
                  )}
                  {displaySubmission.kind === 'contact' && (
                    <SheetFact
                      label='Subject'
                      value={value(displaySubmission.subject)}
                    />
                  )}
                  {!isSubscribe && (
                    <SheetFact
                      label='Heard about us'
                      value={value(displaySubmission.heardFrom)}
                    />
                  )}
                  <SheetFact
                    label='Marketing consent'
                    value={value(displaySubmission.marketingConsent)}
                  />
                  <SheetFact
                    label='Source'
                    value={value(displaySubmission.sourceDetail)}
                  />
                </SheetFacts>
                {displaySubmission.message && (
                  <div className='flex flex-col gap-1'>
                    <span className='text-muted-foreground text-xs'>
                      Message
                    </span>
                    <p className='bg-muted/50 rounded-md p-3 text-sm whitespace-pre-wrap'>
                      {displaySubmission.message}
                    </p>
                  </div>
                )}
              </SheetSection>

              {isAudit && (
                <>
                  <Separator />
                  <SheetSection
                    title='Answers'
                    action={
                      <span className='text-muted-foreground text-xs'>
                        {displaySubmission.answeredCount ?? 0} of{' '}
                        {displaySubmission.questionsTotal ?? 0} answered
                      </span>
                    }
                  >
                    {displaySubmission.responses.length === 0 ? (
                      <EmptyState message='No answers recorded.' />
                    ) : (
                      <ol className='flex flex-col gap-3'>
                        {displaySubmission.responses.map((response, index) => (
                          <li
                            key={`${response.questionId}-${index}`}
                            className='flex flex-col gap-1'
                          >
                            <p className='text-muted-foreground text-xs'>
                              {response.sectionId}
                            </p>
                            <p className='text-sm font-medium'>
                              {response.prompt}
                            </p>
                            <p className='text-sm'>{formatAnswer(response)}</p>
                          </li>
                        ))}
                      </ol>
                    )}
                  </SheetSection>
                </>
              )}

              {displaySubmission.result && (
                <>
                  <Separator />
                  <SheetSection title='Result'>
                    <SheetFacts>
                      <SheetFact
                        label='Phase'
                        value={value(displaySubmission.result.phaseName)}
                      />
                      <SheetFact
                        label='Generated by'
                        value={value(displaySubmission.result.generatedBy)}
                      />
                    </SheetFacts>
                    <p className='text-sm'>
                      {displaySubmission.result.summary}
                    </p>
                    {displaySubmission.result.recommendations.length > 0 && (
                      <ul className='flex flex-col gap-2'>
                        {displaySubmission.result.recommendations.map(rec => (
                          <li
                            key={rec.serviceId}
                            className='rounded-md border p-3 text-sm'
                          >
                            <div className='flex items-center justify-between gap-2'>
                              <span className='font-medium'>
                                {rec.serviceName}
                              </span>
                              <span className='text-muted-foreground text-xs'>
                                score {rec.score}
                              </span>
                            </div>
                            {rec.reasons.length > 0 && (
                              <ul className='text-muted-foreground mt-2 list-disc space-y-1 pl-4 text-xs'>
                                {rec.reasons.map((reason, index) => (
                                  <li key={index}>{reason}</li>
                                ))}
                              </ul>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </SheetSection>
                </>
              )}

              {hasFeedback && (
                <>
                  <Separator />
                  <SheetSection title='Feedback'>
                    <SheetFacts>
                      <SheetFact
                        label='Helpful'
                        value={
                          displaySubmission.feedbackHelpful === null ? (
                            <span className='text-muted-foreground'>—</span>
                          ) : (
                            <span className='inline-flex items-center gap-1.5'>
                              {displaySubmission.feedbackHelpful ? (
                                <ThumbsUp className='text-success size-3.5' />
                              ) : (
                                <ThumbsDown className='text-destructive size-3.5' />
                              )}
                              {displaySubmission.feedbackHelpful ? 'Yes' : 'No'}
                            </span>
                          )
                        }
                      />
                      <SheetFact
                        label='Submitted'
                        value={
                          displaySubmission.feedbackAt
                            ? formatCalendarDate(
                                displaySubmission.feedbackAt,
                                STARTED_STYLE
                              )
                            : '—'
                        }
                      />
                    </SheetFacts>
                    {displaySubmission.feedbackComment && (
                      <div className='flex flex-col gap-1'>
                        <span className='text-muted-foreground text-xs'>
                          Comment
                        </span>
                        <p className='text-sm whitespace-pre-wrap'>
                          {displaySubmission.feedbackComment}
                        </p>
                      </div>
                    )}
                  </SheetSection>
                </>
              )}
            </>
          }
          // Only the submission's own step lives here, on the right like a
          // save; Archive is in the header's Actions menu. A lead's footer
          // would be empty: its card opens the lead.
          footer={
            mode !== 'active' ||
            (state !== null && state !== 'lead') ||
            canTurnIntoLead ? (
              <SheetFooterBar>
                {canMarkSpam ? (
                  <Button
                    type='button'
                    variant='ghost'
                    size='sm'
                    disabled={isPending}
                    onClick={handleMarkSpam}
                  >
                    <ShieldAlert />
                    Mark as spam
                  </Button>
                ) : (
                  <span />
                )}
                <div className='flex items-center gap-2'>
                  {mode !== 'active' ? (
                    <Button
                      type='button'
                      variant='outline'
                      size='sm'
                      disabled={isPending}
                      onClick={handleRestore}
                    >
                      <RefreshCw className='h-4 w-4' />
                      Restore
                    </Button>
                  ) : state === 'spam' ? (
                    <Button
                      type='button'
                      variant='outline'
                      size='sm'
                      disabled={isPending}
                      onClick={handleMarkNotSpam}
                    >
                      <ShieldCheck />
                      Not spam
                    </Button>
                  ) : (
                    <>
                      {state === 'new' ? (
                        <Button
                          type='button'
                          variant='outline'
                          size='sm'
                          disabled={isPending}
                          onClick={handleAcknowledge}
                        >
                          <Check />
                          Mark as closed
                        </Button>
                      ) : state === 'closed' ? (
                        <Button
                          type='button'
                          variant='outline'
                          size='sm'
                          disabled={isPending}
                          onClick={handleUnacknowledge}
                        >
                          <Undo2 />
                          Reopen
                        </Button>
                      ) : null}
                      {canTurnIntoLead ? (
                        <Button
                          type='button'
                          size='sm'
                          disabled={isPending}
                          onClick={handleTurnIntoLead}
                        >
                          <LeadIcon />
                          Turn into lead
                        </Button>
                      ) : null}
                    </>
                  )}
                </div>
              </SheetFooterBar>
            ) : null
          }
          side={
            <>
              {/* The lead it turned into, as an invoice shows its hour
                  blocks. Archived leads open in place too. */}
              {displaySubmission.lead ? (
                <EntityList title='Linked lead' isEmpty={false} emptyMessage=''>
                  <LeadRecordRow
                    lead={displaySubmission.lead}
                    archived={displaySubmission.lead.archived}
                    note={
                      displaySubmission.lead.archived ? 'Archived' : undefined
                    }
                  />
                </EntityList>
              ) : null}
              {/* What it is and when, above the technical trail. */}
              {/* Two deliberate rows — what it is, then when — instead of a
                justify-between pair that wrapped into a ragged second line
                at sheet width. */}
              <div className='flex flex-col gap-3'>
                <div className='flex flex-wrap items-center gap-2'>
                  <Badge
                    variant='outline'
                    className={cn(
                      FORM_SUBMISSION_STATUS_TOKENS[displaySubmission.status]
                    )}
                  >
                    {FORM_SUBMISSION_STATUS_LABELS[displaySubmission.status]}
                  </Badge>
                  {state ? (
                    <Badge
                      variant='outline'
                      className={SUBMISSION_STATE_TOKENS[state]}
                    >
                      {SUBMISSION_STATE_LABELS[state]}
                    </Badge>
                  ) : null}
                  {/* Same summary the table and the team email show, so the
                    answer to "where did this come from" is above the fold
                    instead of eight fields down in Attribution. */}
                  <Badge
                    variant='outline'
                    className={cn(ATTRIBUTION_CHANNEL_TOKENS[source.channel])}
                  >
                    {ATTRIBUTION_CHANNEL_LABELS[source.channel]}
                  </Badge>
                  {source.detail ? (
                    <span className='text-muted-foreground text-sm'>
                      {source.detail}
                    </span>
                  ) : null}
                </div>
                {/* Each fact is its own icon-led item that never breaks
                  internally, so a narrow sheet wraps between facts rather
                  than mid-timestamp. */}
                <SheetMetaList>
                  {/* Company timezone, like the email stamps below — an
                    ambient-TZ format here put two clocks in one sheet. */}
                  <SheetMetaItem icon={CalendarClock}>
                    Started{' '}
                    {formatCalendarDate(
                      displaySubmission.startedAt,
                      STARTED_STYLE
                    )}
                  </SheetMetaItem>
                  {displaySubmission.durationMs !== null ? (
                    <SheetMetaItem icon={Timer}>
                      {formatDuration(displaySubmission.durationMs)} on page
                    </SheetMetaItem>
                  ) : null}
                  {isSpam ? (
                    <SheetMetaItem icon={ShieldAlert}>
                      {isSpamReason(spamReason)
                        ? SPAM_REASON_LABELS[spamReason]
                        : SPAM_REASON_LABELS.marked}
                      {displaySubmission.deliveryRequestedAt
                        ? ''
                        : ' · no emails sent'}
                    </SheetMetaItem>
                  ) : null}
                  {handled ? (
                    <SheetMetaItem icon={Check}>
                      {handled}
                      {handledAt ? ` ${formatRelativeTime(handledAt)}` : ''}
                    </SheetMetaItem>
                  ) : null}
                </SheetMetaList>
              </div>
              {/* Only when the marketing site asked for email. Rows that never
                requested delivery would show an "Emails" block full of
                dashes, which reads as a failure. */}
              {emailStamps ? (
                <>
                  <Separator />
                  <SheetSection title='Emails'>
                    <SheetFacts>
                      <SheetFact
                        label='Team notification'
                        value={emailStamps.team}
                      />
                      <SheetFact
                        label='Visitor confirmation'
                        value={emailStamps.confirmation}
                      />
                    </SheetFacts>
                  </SheetSection>
                </>
              ) : null}

              {hasAttribution && (
                <>
                  <Separator />
                  <SheetSection title='Attribution'>
                    <SheetFacts>
                      <SheetFact
                        label='Source'
                        value={value(displaySubmission.utmSource)}
                      />
                      <SheetFact
                        label='Medium'
                        value={value(displaySubmission.utmMedium)}
                      />
                      <SheetFact
                        label='Campaign'
                        value={value(displaySubmission.utmCampaign)}
                      />
                      <SheetFact
                        label='Term'
                        value={value(displaySubmission.utmTerm)}
                      />
                      <SheetFact
                        label='Content'
                        value={value(displaySubmission.utmContent)}
                      />
                      <SheetFact
                        label='GCLID'
                        value={value(displaySubmission.gclid)}
                      />
                      <SheetFact
                        label='Referrer'
                        value={value(displaySubmission.referrer)}
                      />
                      <SheetFact
                        label='Landing path'
                        value={value(displaySubmission.landingPath)}
                      />
                    </SheetFacts>
                  </SheetSection>
                </>
              )}

              <Separator />
              <SheetSection title='Session'>
                <SheetFacts>
                  <SheetFact
                    label='Viewport'
                    value={value(displaySubmission.viewport)}
                  />
                  <SheetFact
                    label='Screen width'
                    value={
                      displaySubmission.screenWidth
                        ? `${displaySubmission.screenWidth}px`
                        : '—'
                    }
                  />
                  <SheetFact
                    label='Timezone'
                    value={value(displaySubmission.timezone)}
                  />
                  <SheetFact
                    label='Language'
                    value={value(displaySubmission.language)}
                  />
                  <SheetFact
                    label='User agent'
                    value={value(displaySubmission.userAgent)}
                    wide
                  />
                  <SheetFact
                    label='Session key'
                    value={
                      <code className='text-xs'>
                        {displaySubmission.sessionKey}
                      </code>
                    }
                    wide
                  />
                </SheetFacts>
                {displaySubmission.posthogReplayUrl && (
                  <a
                    href={displaySubmission.posthogReplayUrl}
                    target='_blank'
                    rel='noopener noreferrer'
                    className='text-primary inline-flex w-fit items-center gap-1 text-sm hover:underline'
                  >
                    Watch session replay
                    <ExternalLink className='size-3' />
                  </a>
                )}
              </SheetSection>
            </>
          }
        />
      </SheetContent>
    </Sheet>
  )
}
