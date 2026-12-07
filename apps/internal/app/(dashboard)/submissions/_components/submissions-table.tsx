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
import {
  ListColumnCells,
  ListColumnHeads,
  listTableProps,
  useListColumns,
  type ListCells,
} from '@/components/table/list-columns'
import {
  submissionListColumns,
  submissionListView,
  type SubmissionColumnId,
} from '../_lib/list-columns'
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
  archiveSubmission,
  bulkAcknowledgeSubmissions,
  restoreSubmission,
} from '../actions'

import { SubmissionDetailSheet } from './submission-detail-sheet'
import { ARCHIVED_ROW_CLASS } from '@/lib/table/archived-row'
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

  const columns = useListColumns(
    submissionListView(mode),
    submissionListColumns({ mode })
  )

  // Sort changes route through useListParams so they reset offset paging;
  // row-selection and page pushes keep the local helper.
  const { update: updateListParams, getParam } = useListParams({
    basePath,
    resetKeys: ['page'],
  })
  const rawSort = getParam('sort')
  const sort = rawSort && isSubmissionSortValue(rawSort) ? rawSort : undefined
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
        {/* On a phone the rows stack, led by the contact instead of the
            time. */}
        <RowSelectionProvider selection={selection} entity='submission'>
          <Table
            density='compact'
            layout='fixed'
            stack
            {...listTableProps(columns, mode === 'archive' ? 32 + 80 : 32)}
          >
            <TableHeader>
              <TableRow className='bg-muted/40'>
                <SelectAllHead />
                <ListColumnHeads
                  columns={columns}
                  sort={sort}
                  defaultSort='received:desc'
                  onSortChange={next => updateListParams({ sort: next })}
                />
                {mode === 'archive' ? (
                  <TableHead className='w-20 text-right'>Actions</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {submissions.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={
                      columns.visible.length + (mode === 'archive' ? 2 : 1)
                    }
                    className='p-4'
                  >
                    <EmptyState message={emptyMessage} />
                  </TableCell>
                </TableRow>
              ) : (
                submissions.map(submission => {
                  const anonymous =
                    !submission.contactName && !submission.contactEmail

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
                        />
                        <ListColumnCells
                          columns={columns}
                          cells={SUBMISSION_CELLS}
                          row={submission}
                        />
                        {/* State changes live in the sheet and the bulk bar;
                            the only row action left is the Archive's Restore. */}
                        {mode === 'archive' ? (
                          <TableCell className='text-right max-md:ml-auto'>
                            <RecordRowActions>
                              <RecordRowAction
                                kind='restore'
                                entity='submission'
                                disabled={pendingId === submission.id}
                                onClick={() => handleRestore(submission)}
                              />
                            </RecordRowActions>
                          </TableCell>
                        ) : null}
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

/** One cell per column, keyed by column id (`submissionListColumns`). */
const SUBMISSION_CELLS: ListCells<FormSubmissionRecord, SubmissionColumnId> = {
  received: submission => (
    <TableCell
      className='max-md:first-cell:basis-auto'
      title={
        formatCalendarDate(submission.lastActivityAt, RECEIVED_TITLE_STYLE) ??
        undefined
      }
    >
      <span className='block truncate'>
        {formatRelativeTime(submission.lastActivityAt)}
      </span>
    </TableCell>
  ),
  form: submission => (
    <TableCell>
      <Badge
        variant='outline'
        className={cn(FORM_SUBMISSION_KIND_TOKENS[submission.kind])}
      >
        {FORM_SUBMISSION_KIND_LABELS[submission.kind]}
      </Badge>
    </TableCell>
  ),
  contact: submission => (
    <TableCell className='max-md:order-first max-md:basis-full'>
      {submission.contactName || submission.contactEmail ? (
        // Single line so every row is the same height: the name truncates,
        // the email collapses to a mailto icon (address in the tooltip) that
        // never shrinks. The row click ignores anchors, so the icon doesn't
        // also open the sheet.
        <div className='flex min-w-0 items-center gap-1.5'>
          <span className='min-w-0 truncate'>
            {submission.contactName ?? submission.contactEmail}
          </span>
          {submission.contactEmail ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <a
                  href={`mailto:${submission.contactEmail}`}
                  aria-label={`Email ${submission.contactEmail}`}
                  className='text-muted-foreground hover:text-foreground shrink-0 transition'
                >
                  <Mail className='h-3.5 w-3.5' aria-hidden />
                </a>
              </TooltipTrigger>
              <TooltipContent>{submission.contactEmail}</TooltipContent>
            </Tooltip>
          ) : null}
        </div>
      ) : (
        <span className='text-muted-foreground italic'>Anonymous</span>
      )}
    </TableCell>
  ),
  company: submission => (
    // In the sheet; a phone row leaves it out.
    <TableCell
      className='truncate max-md:hidden'
      title={submission.contactCompany ?? undefined}
    >
      {submission.contactCompany ?? <EmptyValue />}
    </TableCell>
  ),
  outcome: submission => {
    const outcome = describeSubmissionOutcome(submission)
    return (
      <TableCell>
        {/* Single line so rows keep a uniform height: the badge never
            shrinks, the detail truncates. */}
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
            <span className='min-w-0 truncate' title={outcome}>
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
    )
  },
  source: submission => {
    const source = describeAttribution(submission)
    return (
      <TableCell>
        <div className='flex min-w-0 items-center gap-2' title={source.label}>
          <Badge
            variant='outline'
            className={cn(
              'shrink-0',
              ATTRIBUTION_CHANNEL_TOKENS[source.channel]
            )}
          >
            {ATTRIBUTION_CHANNEL_LABELS[source.channel]}
          </Badge>
          {/* The detail fills what width the column has, and truncates. */}
          {source.detail ? (
            <span className='text-muted-foreground min-w-0 truncate text-xs max-md:hidden'>
              {source.detail}
            </span>
          ) : null}
        </div>
      </TableCell>
    )
  },
  state: submission => {
    const state = submissionRowState(submission)
    const handled = submissionHandledLabel(state, submission.handledByName)
    return (
      <TableCell label='State'>
        {state ? (
          <span className='flex items-center gap-2'>
            <Badge variant='outline' className={SUBMISSION_STATE_TOKENS[state]}>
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
    )
  },
  archived: submission => (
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
  ),
}
