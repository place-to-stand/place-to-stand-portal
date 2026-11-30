'use client'

import { useState, useTransition, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useRouter, useSearchParams } from 'next/navigation'
import { Archive, CheckCheck, Loader2, RefreshCw, X } from 'lucide-react'

import { Button } from '@placetostand/ui/button'
import { RowActionButton } from '@placetostand/ui/row-action-button'
import { useToast } from '@/components/ui/use-toast'
import { useArchiveConfirm } from '@/components/table/use-archive-confirm'
import { useArchivedToast } from '../use-archived-toast'
import {
  BULK_ARCHIVE_ENTITIES,
  countLabel,
  type BulkActionResult,
  type BulkArchiveEntity,
  type BulkSelectionInput,
} from '@/lib/bulk/archive-entities'
import {
  bulkSetArchived,
  resolveBulkMatchingIds,
} from '@/app/(dashboard)/_actions/bulk-archive'

import type { RowSelection } from './use-row-selection'
import { describeBulkResult, type BulkVerb } from './bulk-result-toast'
import { CHUNK_FAILED, runInChunks } from '@/lib/bulk/run-in-chunks'

/** URL params that page the list rather than filter it. */
const NON_FILTER_PARAMS = new Set(['page'])

/**
 * A list's own bulk action beside Archive (Submissions: Mark acknowledged).
 * It runs over the same selection and reports through the same toasts.
 */
export type BulkBarAction = BulkVerb & {
  label: string
  pendingLabel: string
  icon: ReactNode
  run: (selection: BulkSelectionInput) => Promise<BulkActionResult>
}

/**
 * Shows a change before the save lands (a board: archived cards leave, due
 * dates change). Gets the ids about to change and returns what to do once
 * the result is in, so refused ids can be put back.
 */
export type BulkOptimistic = (
  ids: readonly string[]
) => (result: BulkActionResult) => void

/**
 * Runs one bulk action from the bar, for controls a list adds itself (a
 * board's Set assignee and Set due date menus): same chunks, toasts and
 * refresh as the bar's own buttons.
 */
export type RunBulkAction = (
  verb: BulkVerb,
  label: string,
  action: (input: BulkSelectionInput) => Promise<BulkActionResult>,
  optimistic?: BulkOptimistic,
  /**
   * Keeps the rows ticked after the change lands, for an edit that leaves
   * them on screen (a board's Set assignee and Set due date).
   */
  options?: {
    keepSelection?: boolean
    /** An archive: its result toast offers Undo for the rows it changed. */
    undoable?: boolean
  }
) => void

/** What the bar reads of a selection: a list's ticks or a board's cards. */
type BulkBarSelection = Pick<
  RowSelection,
  | 'ids'
  | 'allMatching'
  | 'count'
  | 'matchingCount'
  | 'active'
  | 'canSelectAllMatching'
  | 'selectAllMatching'
  | 'clear'
>

type BulkActionBarProps = {
  selection: BulkBarSelection
  entity: BulkArchiveEntity
  /** The active list archives; its Archive tab restores. */
  mode: 'active' | 'archive'
  /**
   * The page's own set, as list params ("Select all" on /companies/clients
   * means clients): the URL's filters narrow it further.
   */
  presetParams?: Record<string, string>
  /** A list's archive consequences, said in the archived toast. */
  archiveExtra?: string
  /**
   * When some archives can't be fully undone (a sign-in switched off): which
   * ticked rows need a confirm first, and what it says. "All matching"
   * always asks, since its rows aren't on the page. `extra` may depend on
   * whether more than one row is archived.
   */
  archiveConfirm?: {
    needed: (ids: string[]) => boolean
    extra: string | ((many: boolean) => string)
  }
  /** A row's name, for naming refused rows in the result toast. */
  nameOf?: (id: string) => string | undefined
  /** Runs after a bulk change lands (defaults to a router refresh). */
  onDone?: () => void
  /** The list's own actions, shown before Archive or Restore. */
  actions?: BulkBarAction[]
  /**
   * Controls of the list's own, shown before its actions (a board's Set
   * assignee and Set due date menus); `run` runs one like the bar's buttons.
   */
  controls?: (run: RunBulkAction, pending: boolean) => ReactNode
  /** Shows Archive before it saves (a board takes the cards off). */
  optimisticArchive?: BulkOptimistic
  /** Stands in for the server actions (the design system demo). */
  runAction?: typeof bulkSetArchived
  resolveMatching?: typeof resolveBulkMatchingIds
}

/**
 * The bar that appears once rows are ticked: how many, "Select all N" when
 * the whole page is ticked and more rows match, and the bulk actions.
 * Each row runs through its list's own archive or restore, so the same
 * rules apply as the row buttons; refused rows are named in the toast.
 */
export function BulkActionBar({
  selection,
  entity,
  mode,
  presetParams,
  archiveExtra,
  archiveConfirm,
  nameOf,
  onDone,
  actions = [],
  controls,
  optimisticArchive,
  runAction = bulkSetArchived,
  resolveMatching = resolveBulkMatchingIds,
}: BulkActionBarProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { toast } = useToast()
  const archivedToast = useArchivedToast()
  const [isPending, startTransition] = useTransition()
  const [pendingLabel, setPendingLabel] = useState<string | null>(null)
  const confirm = useArchiveConfirm()
  const words = BULK_ARCHIVE_ENTITIES[entity]
  const archive = mode === 'active'

  if (!selection.active) return null

  const selected = countLabel(entity, selection.count)

  const runWith: RunBulkAction = (verb, label, action, optimistic, options) => {
    const params = {
      ...presetParams,
      ...Object.fromEntries(
        [...searchParams.entries()].filter(
          ([key]) => !NON_FILTER_PARAMS.has(key)
        )
      ),
    }
    const allMatching = selection.allMatching
    const pageIds = [...selection.ids]
    const settle = !allMatching && optimistic ? optimistic(pageIds) : null

    setPendingLabel(label)
    startTransition(async () => {
      let result: BulkActionResult
      let actedOn: string[] = pageIds
      try {
        const resolved = allMatching
          ? await resolveMatching({
              entity,
              params,
              archived: mode === 'archive',
            })
          : { ids: pageIds }
        if ('error' in resolved) {
          result = { done: 0, failed: [], warnings: [], error: resolved.error }
        } else {
          actedOn = resolved.ids
          result = await runInChunks(resolved.ids, action)
        }
      } catch {
        result = { done: 0, failed: [], warnings: [], error: CHUNK_FAILED }
      }
      settle?.(result)
      setPendingLabel(null)
      const messages = describeBulkResult({ result, entity, verb, nameOf })
      // An archive that changed rows offers Undo for the rows it changed.
      const undoable =
        options?.undoable && result.done > 0 && !result.error
          ? messages.shift()
          : undefined
      if (undoable) {
        const refused = new Set(result.failed.map(row => row.id))
        archivedToast({
          entity,
          ids: actedOn.filter(id => !refused.has(id)),
          title: undoable.title,
          description: undoable.description ?? archiveExtra,
          variant: undoable.variant,
        })
      }
      for (const message of messages) toast(message)
      // Rows done before a failure changed too, so the list refreshes.
      if (result.done > 0 || result.error === CHUNK_FAILED) {
        if (!options?.keepSelection) selection.clear()
        if (onDone) onDone()
        else router.refresh()
      }
    })
  }

  const run = () =>
    runWith(
      archive
        ? { verb: 'archive', past: 'archived' }
        : { verb: 'restore', past: 'restored' },
      archive ? 'archive' : 'restore',
      input => runAction({ entity, archive, selection: input }),
      archive ? optimisticArchive : undefined,
      { undoable: archive }
    )

  const requestRun = () => {
    if (
      !archive ||
      !archiveConfirm ||
      !(selection.allMatching || archiveConfirm.needed([...selection.ids]))
    ) {
      run()
      return
    }
    const many = selection.count !== 1
    confirm.ask({
      entity: many ? selected : words.singular,
      name: many
        ? selection.allMatching
          ? `all ${selected} matching your filters`
          : `these ${selected}`
        : `this ${words.singular}`,
      list: words.list,
      extra:
        typeof archiveConfirm.extra === 'function'
          ? archiveConfirm.extra(many)
          : archiveConfirm.extra,
      many,
      run,
    })
  }

  // The bar renders into <body>: as the list card's last child it would
  // pick up the card's `space-y-*` gap (Tailwind v4 puts it on the child
  // before) and grow the card while rows are selected.
  return (
    <>
      {confirm.dialog}
      {createPortal(
        <div className='pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center px-4'>
          <div
            role='toolbar'
            aria-label={`Bulk actions for ${words.plural}`}
            className='bg-popover text-popover-foreground pointer-events-auto flex max-w-full flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border py-2 pr-2 pl-4 text-sm shadow-lg'
          >
            <span className='font-medium tabular-nums' aria-live='polite'>
              {selection.allMatching
                ? `All ${selected} selected`
                : `${selected} selected`}
            </span>
            {selection.canSelectAllMatching ? (
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={selection.selectAllMatching}
              >
                <CheckCheck />
                Select all {countLabel(entity, selection.matchingCount)}
              </Button>
            ) : null}
            <div className='flex items-center gap-2'>
              {controls?.(runWith, isPending)}
              {actions.map(action => (
                <Button
                  key={action.label}
                  type='button'
                  variant='outline'
                  size='sm'
                  disabled={isPending}
                  onClick={() => runWith(action, action.label, action.run)}
                >
                  {pendingLabel === action.label ? (
                    <Loader2 className='animate-spin' />
                  ) : (
                    action.icon
                  )}
                  {pendingLabel === action.label
                    ? action.pendingLabel
                    : action.label}
                </Button>
              ))}
              {archive ? (
                <Button
                  type='button'
                  variant='destructive'
                  size='sm'
                  disabled={isPending}
                  onClick={requestRun}
                >
                  {pendingLabel === 'archive' ? (
                    <Loader2 className='animate-spin' />
                  ) : (
                    <Archive />
                  )}
                  {pendingLabel === 'archive' ? 'Archiving…' : 'Archive'}
                </Button>
              ) : (
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  disabled={isPending}
                  onClick={run}
                >
                  {pendingLabel === 'restore' ? (
                    <Loader2 className='animate-spin' />
                  ) : (
                    <RefreshCw />
                  )}
                  {pendingLabel === 'restore' ? 'Restoring…' : 'Restore'}
                </Button>
              )}
              <RowActionButton
                type='button'
                label='Clear selection'
                icon={<X />}
                disabled={isPending}
                onClick={selection.clear}
              />
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  )
}
