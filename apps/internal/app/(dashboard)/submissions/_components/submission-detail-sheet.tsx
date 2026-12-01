'use client'

import { useArchivedToast } from '@/components/table/use-archived-toast'
import { EmptyState } from '@placetostand/ui/empty-state'
import { useCallback, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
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
import {
  SHEET_SIDE_COLUMN_CLASSES,
  Sheet,
  SheetContent,
} from '@/components/ui/sheet'
// oxlint-disable-next-line no-restricted-imports -- a read-only sheet: its footer holds actions, not a save
import { SheetFooterBar } from '@/components/sheets/sheet-form-footer'
import { SheetFormHeader } from '@/components/sheets/sheet-form-header'
import { SheetRecordMenu } from '@/components/sheets/sheet-record-menu'
import { SheetSection } from '@/components/sheets/sheet-section'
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

type KvProps = {
  label: string
  value: React.ReactNode
  /** Span both columns — for long unbroken values (user agent, keys). */
  wide?: boolean
}

/** One label-over-value cell of a two-column definition grid. */
function Kv({ label, value, wide = false }: KvProps) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', wide && 'sm:col-span-2')}>
      <dt className='text-muted-foreground text-xs'>{label}</dt>
      {/* min-w-0 + break-words let long unbroken tokens (GCLIDs, URLs)
          wrap instead of forcing horizontal overflow. */}
      <dd className='min-w-0 text-sm break-words'>{value ?? '—'}</dd>
    </div>
  )
}

const KV_GRID = 'grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2'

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
        router.refresh()
      })
    },
    [router, submission, toast]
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
        onOpenChange(false)

        // The row left this tab's list — let the parent step pagination
        // back if that emptied the page.
        if (onRowRemoved) {
          onRowRemoved()
        } else {
          router.refresh()
        }
      })
    },
    [onOpenChange, onRowRemoved, router, submission, toast]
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

        {/* Two columns: what the visitor sent on the left (with the
            actions), the technical trail on the right. Below lg they stack
            into one scroll with the footer pinned to the bottom. */}
        <div className='flex min-h-0 flex-1 max-lg:flex-col max-lg:overflow-y-auto'>
          <div className='flex flex-1 flex-col overflow-hidden max-lg:contents lg:border-r'>
            <div className='flex flex-1 flex-col gap-6 px-6 pt-6 pb-8 lg:overflow-y-auto [&>*]:shrink-0'>
              <SheetSection title='Contact details'>
                <dl className={KV_GRID}>
                  {!isSubscribe && (
                    <Kv
                      label='Name'
                      value={value(displaySubmission.contactName)}
                    />
                  )}
                  <Kv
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
                      <Kv
                        label='Company'
                        value={value(displaySubmission.contactCompany)}
                      />
                      <Kv
                        label='Website'
                        value={value(displaySubmission.contactWebsite)}
                      />
                    </>
                  )}
                  {displaySubmission.kind === 'contact' && (
                    <Kv
                      label='Subject'
                      value={value(displaySubmission.subject)}
                    />
                  )}
                  {!isSubscribe && (
                    <Kv
                      label='Heard about us'
                      value={value(displaySubmission.heardFrom)}
                    />
                  )}
                  <Kv
                    label='Marketing consent'
                    value={value(displaySubmission.marketingConsent)}
                  />
                  <Kv
                    label='Source'
                    value={value(displaySubmission.sourceDetail)}
                  />
                </dl>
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
                    <dl className={KV_GRID}>
                      <Kv
                        label='Phase'
                        value={value(displaySubmission.result.phaseName)}
                      />
                      <Kv
                        label='Generated by'
                        value={value(displaySubmission.result.generatedBy)}
                      />
                    </dl>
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
                    <dl className={KV_GRID}>
                      <Kv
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
                      <Kv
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
                    </dl>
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
            </div>
            {/* Only the submission's own step lives here, on the right like
                a save; Archive is in the header's Actions menu. */}
            {/* A lead's footer would be empty: its card opens the lead. */}
            {mode !== 'active' ||
            (state !== null && state !== 'lead') ||
            canTurnIntoLead ? (
              <div className='max-lg:sticky max-lg:bottom-0 max-lg:z-10 max-lg:order-last'>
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
              </div>
            ) : null}
          </div>
          <div
            className={cn(
              'bg-muted/20 flex-shrink-0 max-lg:border-t lg:overflow-y-auto',
              SHEET_SIDE_COLUMN_CLASSES.even
            )}
          >
            <div className='flex flex-col gap-6 px-6 pt-6 pb-8'>
              {/* The lead it turned into, as an invoice shows its hour
                  blocks. Archived leads open in place too. */}
              {displaySubmission.lead ? (
                <EntityList title='Linked lead' isEmpty={false} emptyMessage=''>
                  <LeadRecordRow
                    lead={displaySubmission.lead}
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
                <ul className='text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs'>
                  <li className='flex items-center gap-1.5 whitespace-nowrap'>
                    <CalendarClock
                      className='size-3.5 shrink-0'
                      aria-hidden='true'
                    />
                    {/* Company timezone, like the email stamps below — an
                      ambient-TZ format here put two clocks in one sheet. */}
                    <span>
                      Started{' '}
                      {formatCalendarDate(
                        displaySubmission.startedAt,
                        STARTED_STYLE
                      )}
                    </span>
                  </li>
                  {displaySubmission.durationMs !== null ? (
                    <li className='flex items-center gap-1.5 whitespace-nowrap'>
                      <Timer className='size-3.5 shrink-0' aria-hidden='true' />
                      <span>
                        {formatDuration(displaySubmission.durationMs)} on page
                      </span>
                    </li>
                  ) : null}
                  {isSpam ? (
                    <li className='flex items-center gap-1.5 whitespace-nowrap'>
                      <ShieldAlert
                        className='size-3.5 shrink-0'
                        aria-hidden='true'
                      />
                      <span>
                        {isSpamReason(spamReason)
                          ? SPAM_REASON_LABELS[spamReason]
                          : SPAM_REASON_LABELS.marked}
                        {displaySubmission.deliveryRequestedAt
                          ? ''
                          : ' · no emails sent'}
                      </span>
                    </li>
                  ) : null}
                  {handled ? (
                    <li className='flex items-center gap-1.5 whitespace-nowrap'>
                      <Check className='size-3.5 shrink-0' aria-hidden='true' />
                      <span>
                        {handled}
                        {handledAt ? ` ${formatRelativeTime(handledAt)}` : ''}
                      </span>
                    </li>
                  ) : null}
                </ul>
              </div>
              {/* Only when the marketing site asked for email. Rows that never
                requested delivery would show an "Emails" block full of
                dashes, which reads as a failure. */}
              {emailStamps ? (
                <>
                  <Separator />
                  <SheetSection title='Emails'>
                    <dl className={KV_GRID}>
                      <Kv label='Team notification' value={emailStamps.team} />
                      <Kv
                        label='Visitor confirmation'
                        value={emailStamps.confirmation}
                      />
                    </dl>
                  </SheetSection>
                </>
              ) : null}

              {hasAttribution && (
                <>
                  <Separator />
                  <SheetSection title='Attribution'>
                    <dl className={KV_GRID}>
                      <Kv
                        label='Source'
                        value={value(displaySubmission.utmSource)}
                      />
                      <Kv
                        label='Medium'
                        value={value(displaySubmission.utmMedium)}
                      />
                      <Kv
                        label='Campaign'
                        value={value(displaySubmission.utmCampaign)}
                      />
                      <Kv
                        label='Term'
                        value={value(displaySubmission.utmTerm)}
                      />
                      <Kv
                        label='Content'
                        value={value(displaySubmission.utmContent)}
                      />
                      <Kv
                        label='GCLID'
                        value={value(displaySubmission.gclid)}
                      />
                      <Kv
                        label='Referrer'
                        value={value(displaySubmission.referrer)}
                      />
                      <Kv
                        label='Landing path'
                        value={value(displaySubmission.landingPath)}
                      />
                    </dl>
                  </SheetSection>
                </>
              )}

              <Separator />
              <SheetSection title='Session'>
                <dl className={KV_GRID}>
                  <Kv
                    label='Viewport'
                    value={value(displaySubmission.viewport)}
                  />
                  <Kv
                    label='Screen width'
                    value={
                      displaySubmission.screenWidth
                        ? `${displaySubmission.screenWidth}px`
                        : '—'
                    }
                  />
                  <Kv
                    label='Timezone'
                    value={value(displaySubmission.timezone)}
                  />
                  <Kv
                    label='Language'
                    value={value(displaySubmission.language)}
                  />
                  <Kv
                    label='User agent'
                    value={value(displaySubmission.userAgent)}
                    wide
                  />
                  <Kv
                    label='Session key'
                    value={
                      <code className='text-xs'>
                        {displaySubmission.sessionKey}
                      </code>
                    }
                    wide
                  />
                </dl>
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
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
