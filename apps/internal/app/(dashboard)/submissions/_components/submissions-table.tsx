'use client'

import { useArchivedToast } from '@/components/table/use-archived-toast'
import { useCallback, useState, useTransition } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Check, Mail, ThumbsDown, ThumbsUp } from 'lucide-react'

import {
  RecordRowAction,
  RecordRowActions,
} from '@/components/table/record-row-action'
import { RecordContextMenu } from '@/components/table/record-context-menu'
import { EmptyValue } from '@/components/table/empty-value'
import { SortableTableHead } from '@/components/table-toolbar/sortable-table-head'
import { Badge } from '@placetostand/ui/badge'
import { DeepLinkNotFoundNotice } from '@/components/table/deep-link-not-found'
import { EmptyState } from '@placetostand/ui/empty-state'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@placetostand/ui/tooltip'
import { PaginationControls } from '@/components/ui/pagination-controls'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@placetostand/ui/table'
import { toastLink, useToast } from '@/components/ui/use-toast'
import { useStartRefresh } from '@/components/layout/list-refresh'
import { useListParams } from '@/hooks/use-list-params'
import {
  useDeepLinkNotFound,
  useSheetParamSelection,
} from '@/lib/sheets/use-sheet-params'
import { cn } from '@/lib/utils'
import { formatCalendarDate, formatRelativeTime } from '@placetostand/ui/dates'
import {
  ATTRIBUTION_CHANNEL_LABELS,
  describeAttribution,
} from '@/lib/form-submissions/attribution'
import {
  ATTRIBUTION_CHANNEL_TOKENS,
  FORM_SUBMISSION_KIND_LABELS,
  FORM_SUBMISSION_KIND_TOKENS,
  FORM_SUBMISSION_STATUS_LABELS,
  FORM_SUBMISSION_STATUS_TOKENS,
  isFormSubmissionKind,
  isFormSubmissionStatus,
} from '@/lib/form-submissions/constants'
import {
  SUBMISSION_STATE_LABELS,
  SUBMISSION_STATE_TOKENS,
  submissionHandledLabel,
  isSubmissionState,
  submissionRowState,
} from '@/lib/form-submissions/state'
import { PersonAvatar } from '@/components/ui/user-avatar'
import {
  isContactFilterValue,
  isSubmissionSortValue,
} from '@/lib/form-submissions/filters'
import { describeSubmissionOutcome } from '@/lib/form-submissions/outcome'
import type { FormSubmissionRecord } from '@/lib/form-submissions/types'
import {
  acknowledgeSubmission,
  unacknowledgeSubmission,
  archiveSubmission,
  bulkAcknowledgeSubmissions,
  restoreSubmission,
} from '../actions'

import { SubmissionDetailSheet } from './submission-detail-sheet'
import { ARCHIVED_ROW_CLASS } from '@/lib/table/archived-row'
import { UNREAD_ROW_CLASS } from '@/lib/table/unread-row'
import {
  BulkActionBar,
  type BulkBarAction,
  RowSelectionProvider,
  SelectAllHead,
  SelectRowCell,
  useRowSelection,
} from '@/components/table/bulk-select'
import {
  CLICKABLE_ROW_CLASS,
  getClickableRowProps,
} from '@/lib/table/clickable-row'
import { PageSheetEntry } from '@/lib/sheets/page-sheet-entry'

type SubmissionsTableMode = 'active' | 'archive'

// Pinned to the company timezone by formatCalendarDate, so the tooltip is the
// same string on the server and in every browser (no hydration mismatch).
const RECEIVED_TITLE_STYLE = {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
} as const

// Width classes for the columns that take a share of the table. The
// archive's extra Archived column (w-32) leaves no room for Company at xl:
// with the active grid, Contact (the column without a width) would shrink to
// ~80px at 1280 and 1440 with the sidebar open. So the archive holds Company
// and the Source detail back until 2xl, gives Outcome a smaller share, and
// narrows Company and Source once they return, which keeps Contact at about
// 175px at 1280, 300px at 1440 and 200px at 1536.
const COLUMN_CLASSES = {
  active: {
    company: 'hidden xl:table-cell xl:w-[12%]',
    companyCell: 'hidden truncate xl:table-cell',
    outcome: 'w-[24%] xl:w-[18%]',
    source: 'w-24 xl:w-[16%]',
    sourceDetail: 'xl:inline',
    table: 'md:min-w-[50rem]',
  },
  archive: {
    company: 'hidden 2xl:table-cell 2xl:w-[12%]',
    companyCell: 'hidden truncate 2xl:table-cell',
    outcome: 'w-[20%] 2xl:w-[16%]',
    source: 'w-24 2xl:w-[12%]',
    sourceDetail: '2xl:inline',
    table: 'md:min-w-[60rem]',
  },
} as const satisfies Record<SubmissionsTableMode, Record<string, string>>

const EMPTY_STATE_COPY: Record<SubmissionsTableMode, string> = {
  active: 'No submissions yet.',
  archive: 'No archived submissions.',
}

type SubmissionsTableProps = {
  submissions: FormSubmissionRecord[]
  totalCount: number
  currentPage: number
  totalPages: number
  pageSize: number
  mode: SubmissionsTableMode
  /** Base path pagination pushes to — '/submissions' or '/submissions/archive'. */
  basePath: string
  /**
   * Row resolved server-side from the `?submission=` share link. May not be
   * in `submissions` when it sits on another page or is filtered out.
   */
  deepLinkedSubmission?: FormSubmissionRecord | null
  /** True when the `?submission=` share link points at a row that no longer exists. */
  deepLinkNotFound?: boolean
}

export function SubmissionsTable({
  submissions,
  totalCount,
  currentPage,
  totalPages,
  pageSize,
  mode,
  basePath,
  deepLinkedSubmission,
  deepLinkNotFound,
}: SubmissionsTableProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { toast } = useToast()
  const archivedToast = useArchivedToast()
  // Selection by id, derived from fresh props: after router.refresh() the
  // open sheet re-renders with the server's latest row instead of a stale
  // snapshot. The shared hook owns the `?submission=` mirroring — local state
  // keeps the sheet opening and closing instantly while the URL catches up,
  // and back/forward is adopted during render.
  const {
    selectedValue: submissionParam,
    selectedId,
    select: selectSubmission,
    clear: clearSubmission,
  } = useSheetParamSelection('submission')
  const showNotFound = useDeepLinkNotFound(
    'submission',
    Boolean(deepLinkNotFound)
  )
  const selected =
    submissions.find(submission => submission.id === selectedId) ??
    (deepLinkedSubmission && deepLinkedSubmission.id === selectedId
      ? deepLinkedSubmission
      : null)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [, startTransition] = useTransition()
  const selection = useRowSelection(
    submissions.map(submission => submission.id),
    totalCount
  )

  // Ticked rows send the version each was rendered at, so one that changed
  // since is refused rather than acknowledged unseen (the row's own guard).
  const acknowledgeAction: BulkBarAction = {
    label: 'Mark as closed',
    pendingLabel: 'Closing…',
    icon: <Check />,
    verb: 'close',
    past: 'closed',
    run: input =>
      bulkAcknowledgeSubmissions({
        selection: input,
        versions: Object.fromEntries(
          submissions.map(submission => [
            submission.id,
            submission.lastActivityAt,
          ])
        ),
      }),
  }

  // The archive tab shows when each row was archived; active mode doesn't.
  const columnCount = mode === 'archive' ? 10 : 9
  const columnClasses = COLUMN_CLASSES[mode]

  // Sort changes route through useListParams so they reset offset paging;
  // row-selection and page pushes keep the local helper.
  const { update: updateListParams, getParam } = useListParams({
    basePath,
    resetKeys: ['page'],
  })
  const rawSort = getParam('sort')
  const sort = rawSort && isSubmissionSortValue(rawSort) ? rawSort : undefined
  // The same sortable headers as Companies and the other lists.
  const sortHead = (field: string, label: string, className: string) => (
    <SortableTableHead
      field={field}
      sort={sort}
      defaultSort='received:desc'
      onSortChange={next => updateListParams({ sort: next })}
      className={className}
    >
      {label}
    </SortableTableHead>
  )

  // Run raw params through the type guards: ?kind=bogus is ignored by
  // the server, so it must not count as an active filter — an unfiltered
  // empty list would otherwise show the wrong message.
  const hasActiveFilter =
    (searchParams.get('q') ?? '').trim().length > 0 ||
    isFormSubmissionKind(searchParams.get('kind') ?? undefined) ||
    isFormSubmissionStatus(searchParams.get('status') ?? undefined) ||
    // oxlint-disable-next-line pts/sheets -- the has-contact filter (yes/no), not a person sheet
    isContactFilterValue(searchParams.get('contact') ?? '') ||
    isSubmissionState(searchParams.get('state') ?? undefined)

  const emptyMessage = hasActiveFilter
    ? 'No submissions match the current filters.'
    : EMPTY_STATE_COPY[mode]

  const startRefresh = useStartRefresh()
  const updateParams = useCallback(
    (
      updates: Record<string, string | undefined>,
      options?: { scroll?: boolean; replace?: boolean }
    ) => {
      const next = new URLSearchParams(searchParams.toString())

      for (const [key, value] of Object.entries(updates)) {
        if (value) {
          next.set(key, value)
        } else {
          next.delete(key)
        }
      }

      const navigate = options?.replace ? router.replace : router.push
      startRefresh(() =>
        navigate(`${basePath}?${next.toString()}`, {
          scroll: options?.scroll ?? true,
        })
      )
    },
    [basePath, router, searchParams, startRefresh]
  )

  const handleSelect = useCallback(
    (id: string) => {
      selectSubmission(id)
    },
    [selectSubmission]
  )

  const handleSheetOpenChange = useCallback(
    (open: boolean) => {
      if (!open) {
        // `clear` closes locally, then replaces the URL (shared convention)
        // so Back doesn't reopen the sheet.
        clearSubmission()
      }
    },
    [clearSubmission]
  )

  // After an action removes the last row of a page > 1, plain refresh would
  // strand the user on an empty out-of-range page — step back instead.
  const refreshAfterAction = useCallback(
    (removesRow: boolean) => {
      if (removesRow && submissions.length === 1 && currentPage > 1) {
        const previousPage = currentPage - 1
        // Also drop the share-link param: `searchParams` may still carry it
        // (sheet-close navigation in flight), and re-pushing it would reopen
        // the sheet for the removed row.
        updateParams(
          {
            page: previousPage === 1 ? undefined : String(previousPage),
            submission: undefined,
          },
          { scroll: false }
        )
        return
      }

      router.refresh()
    },
    [currentPage, router, submissions.length, updateParams]
  )

  const runRowAction = useCallback(
    (
      submission: FormSubmissionRecord,
      run: () => Promise<{ error?: string }>,
      errorTitle: string,
      removesRow: boolean,
      onSuccess?: () => void
    ) => {
      setPendingId(submission.id)
      startTransition(async () => {
        const result = await run()

        setPendingId(null)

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

        onSuccess?.()
        refreshAfterAction(removesRow)
      })
    },
    [refreshAfterAction, router, toast]
  )

  const handleAcknowledge = useCallback(
    (submission: FormSubmissionRecord) =>
      runRowAction(
        submission,
        () =>
          acknowledgeSubmission({
            id: submission.id,
            // Version token: the row as rendered (the stale-view guard).
            expectedLastActivityAt: submission.lastActivityAt,
          }),
        'Unable to close submission',
        // Closing only removes the row when the list shows New ones only.
        searchParams.get('state') === 'new'
      ),
    [runRowAction, searchParams]
  )

  const handleUnacknowledge = useCallback(
    (submission: FormSubmissionRecord) =>
      runRowAction(
        submission,
        () => unacknowledgeSubmission({ id: submission.id }),
        'Unable to reopen submission',
        // Only removes the row when the list shows Closed ones only.
        searchParams.get('state') === 'closed'
      ),
    [runRowAction, searchParams]
  )

  const handleArchive = useCallback(
    (target: FormSubmissionRecord) =>
      runRowAction(
        target,
        () => archiveSubmission({ id: target.id }),
        'Unable to archive submission',
        true,
        () =>
          archivedToast({
            entity: 'submission',
            ids: [target.id],
            restoredLink: 'submission',
            title: 'Submission archived',
            link: toastLink('submission', target.id, { archived: true }),
          })
      ),
    [archivedToast, runRowAction]
  )

  const handleRestore = useCallback(
    (submission: FormSubmissionRecord) =>
      runRowAction(
        submission,
        () => restoreSubmission({ id: submission.id }),
        'Unable to restore submission',
        true
      ),
    [runRowAction]
  )

  return (
    <div className='space-y-4'>
      {showNotFound && submissionParam ? (
        <DeepLinkNotFoundNotice
          entity='submission'
          onDismiss={clearSubmission}
        />
      ) : null}
      <div className='overflow-hidden rounded-lg border'>
        {/* Fixed layout: the predictable columns (relative time, a badge,
            icon buttons) get pixel widths so they never bloat on wide
            screens, the text columns take a share of the table, and Contact
            — the only one without a width — absorbs whatever is left, so the
            sum can never push Actions off the edge. Below xl the Company
            column and the Source detail drop out (both are in the sheet) so
            the values that remain are readable at laptop widths, and the
            min width makes the container scroll instead of crushing columns
            when the window is narrower still. The archive's extra Archived
            column needs a wider floor and holds Company back until 2xl (see
            COLUMN_CLASSES). On a phone the rows stack, led by the contact
            instead of the time. */}
        <RowSelectionProvider selection={selection} entity='submission'>
          <Table
            density='compact'
            layout='fixed'
            stack
            className={columnClasses.table}
          >
            <TableHeader>
              <TableRow className='bg-muted/40'>
                <SelectAllHead />
                {sortHead('received', 'Received', 'w-[13%]')}
                {sortHead('form', 'Form', 'w-[12%]')}
                {/* oxlint-disable-next-line pts/copy -- the visitor's contact details, not a person record */}
                {sortHead('contact', 'Contact', '')}
                {sortHead('company', 'Company', columnClasses.company)}
                {sortHead('outcome', 'Outcome', columnClasses.outcome)}
                {sortHead('source', 'Source', columnClasses.source)}
                <TableHead className='w-32'>State</TableHead>
                {mode === 'archive'
                  ? sortHead('archived', 'Archived', 'w-[13%]')
                  : null}
                <TableHead className='w-20 text-right'>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {submissions.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columnCount} className='p-4'>
                    <EmptyState message={emptyMessage} />
                  </TableCell>
                </TableRow>
              ) : (
                submissions.map(submission => {
                  const state = submissionRowState(submission)
                  const handled = submissionHandledLabel(
                    state,
                    submission.handledByName
                  )
                  const unacknowledged = mode === 'active' && state === 'new'
                  const anonymous =
                    !submission.contactName && !submission.contactEmail
                  const outcome = describeSubmissionOutcome(submission)
                  const source = describeAttribution(submission)

                  return (
                    <RecordContextMenu
                      key={submission.id}
                      entity='submission'
                      id={submission.id}
                      onEdit={() => handleSelect(submission.id)}
                      onArchive={
                        mode === 'active'
                          ? () => handleArchive(submission)
                          : undefined
                      }
                      onRestore={
                        mode === 'active'
                          ? undefined
                          : () => handleRestore(submission)
                      }
                      pending={pendingId === submission.id}
                    >
                      <TableRow
                        {...getClickableRowProps(() =>
                          handleSelect(submission.id)
                        )}
                        data-selected={
                          selection.isSelected(submission.id) || undefined
                        }
                        className={cn(
                          CLICKABLE_ROW_CLASS,
                          unacknowledged && UNREAD_ROW_CLASS,
                          // Anonymous rows are mostly unfinished audits: keep
                          // them, but let identified visitors carry the page.
                          anonymous && 'text-muted-foreground',
                          submission.deletedAt && ARCHIVED_ROW_CLASS
                        )}
                      >
                        <SelectRowCell
                          id={submission.id}
                          label={
                            submission.contactName ??
                            submission.contactEmail ??
                            'anonymous submission'
                          }
                          unread={unacknowledged}
                          unreadLabel='New'
                        />
                        <TableCell
                          className='max-md:first-cell:basis-auto'
                          title={
                            formatCalendarDate(
                              submission.lastActivityAt,
                              RECEIVED_TITLE_STYLE
                            ) ?? undefined
                          }
                        >
                          <span className='block truncate'>
                            {formatRelativeTime(submission.lastActivityAt)}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant='outline'
                            className={cn(
                              FORM_SUBMISSION_KIND_TOKENS[submission.kind]
                            )}
                          >
                            {FORM_SUBMISSION_KIND_LABELS[submission.kind]}
                          </Badge>
                        </TableCell>
                        <TableCell className='max-md:order-first max-md:basis-full'>
                          {submission.contactName || submission.contactEmail ? (
                            // Single line so every row is the same height: the
                            // name truncates, the email collapses to a mailto
                            // icon (address in the tooltip) that never shrinks.
                            // The row click ignores anchors, so the icon doesn't
                            // also open the sheet.
                            <div className='flex min-w-0 items-center gap-1.5'>
                              <span className='min-w-0 truncate'>
                                {submission.contactName ??
                                  submission.contactEmail}
                              </span>
                              {submission.contactEmail ? (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <a
                                      href={`mailto:${submission.contactEmail}`}
                                      aria-label={`Email ${submission.contactEmail}`}
                                      className='text-muted-foreground hover:text-foreground shrink-0 transition'
                                    >
                                      <Mail
                                        className='h-3.5 w-3.5'
                                        aria-hidden
                                      />
                                    </a>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    {submission.contactEmail}
                                  </TooltipContent>
                                </Tooltip>
                              ) : null}
                            </div>
                          ) : (
                            <span className='text-muted-foreground italic'>
                              Anonymous
                            </span>
                          )}
                        </TableCell>
                        <TableCell
                          className={columnClasses.companyCell}
                          title={submission.contactCompany ?? undefined}
                        >
                          {submission.contactCompany ?? <EmptyValue />}
                        </TableCell>
                        <TableCell>
                          {/* Single line so rows keep a uniform height: the
                          badge never shrinks, the detail truncates. */}
                          <div className='flex min-w-0 items-center gap-2'>
                            <Badge
                              variant='outline'
                              className={cn(
                                'shrink-0',
                                FORM_SUBMISSION_STATUS_TOKENS[submission.status]
                              )}
                            >
                              {FORM_SUBMISSION_STATUS_LABELS[submission.status]}
                            </Badge>
                            {outcome ? (
                              <span
                                className='min-w-0 truncate'
                                title={outcome}
                              >
                                {outcome}
                              </span>
                            ) : null}
                            {submission.feedbackHelpful === true ? (
                              <ThumbsUp
                                className='text-success size-3.5 shrink-0'
                                aria-label='Found results helpful'
                              />
                            ) : submission.feedbackHelpful === false ? (
                              <ThumbsDown
                                className='text-destructive size-3.5 shrink-0'
                                aria-label='Did not find results helpful'
                              />
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div
                            className='flex min-w-0 items-center gap-2'
                            title={source.label}
                          >
                            <Badge
                              variant='outline'
                              className={cn(
                                'shrink-0',
                                ATTRIBUTION_CHANNEL_TOKENS[source.channel]
                              )}
                            >
                              {ATTRIBUTION_CHANNEL_LABELS[source.channel]}
                            </Badge>
                            {source.detail ? (
                              <span
                                className={cn(
                                  'text-muted-foreground hidden min-w-0 truncate text-xs',
                                  columnClasses.sourceDetail
                                )}
                              >
                                {source.detail}
                              </span>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell label='State'>
                          {state ? (
                            <span className='flex items-center gap-2'>
                              <Badge
                                variant='outline'
                                className={SUBMISSION_STATE_TOKENS[state]}
                              >
                                {SUBMISSION_STATE_LABELS[state]}
                              </Badge>
                              {handled &&
                              submission.acknowledgedBy &&
                              submission.handledByName ? (
                                <PersonAvatar
                                  userId={submission.acknowledgedBy}
                                  name={submission.handledByName}
                                  hasPhoto={submission.handledByHasPhoto}
                                  ariaLabel={handled}
                                  size='xs'
                                />
                              ) : null}
                            </span>
                          ) : (
                            <EmptyValue />
                          )}
                        </TableCell>
                        {mode === 'archive' ? (
                          <TableCell
                            label='Archived'
                            className='text-muted-foreground text-sm whitespace-nowrap'
                          >
                            {submission.deletedAt ? (
                              formatRelativeTime(submission.deletedAt)
                            ) : (
                              <EmptyValue />
                            )}
                          </TableCell>
                        ) : null}
                        <TableCell className='text-right max-md:ml-auto'>
                          <RecordRowActions>
                            {/* New rows get Mark as closed, closed ones
                                Reopen, as in the sheet; the rest none. */}
                            {mode === 'active' &&
                            (state === 'new' || state === 'closed') ? (
                              <RecordRowAction
                                kind={state === 'new' ? 'close' : 'reopen'}
                                entity='submission'
                                disabled={pendingId === submission.id}
                                onClick={() =>
                                  state === 'new'
                                    ? handleAcknowledge(submission)
                                    : handleUnacknowledge(submission)
                                }
                              />
                            ) : null}
                            {mode === 'archive' ? (
                              <RecordRowAction
                                kind='restore'
                                entity='submission'
                                disabled={pendingId === submission.id}
                                onClick={() => handleRestore(submission)}
                              />
                            ) : null}
                          </RecordRowActions>
                        </TableCell>
                      </TableRow>
                    </RecordContextMenu>
                  )
                })
              )}
            </TableBody>
          </Table>
        </RowSelectionProvider>
      </div>

      <PaginationControls
        mode='paged'
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={totalCount}
        pageSize={pageSize}
        onPageChange={page =>
          updateParams({ page: page === 1 ? undefined : String(page) })
        }
      />

      <BulkActionBar
        selection={selection}
        entity='submission'
        mode={mode}
        actions={mode === 'active' ? [acknowledgeAction] : undefined}
        nameOf={id => {
          const row = submissions.find(submission => submission.id === id)
          return row?.contactName ?? row?.contactEmail ?? undefined
        }}
      />

      <PageSheetEntry entity='submission'>
        <SubmissionDetailSheet
          submission={selected}
          mode={mode}
          onRowRemoved={() => refreshAfterAction(true)}
          onOpenChange={handleSheetOpenChange}
        />
      </PageSheetEntry>
    </div>
  )
}
