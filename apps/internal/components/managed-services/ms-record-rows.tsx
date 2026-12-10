'use client'

import { msRunKindLabel, msSourceLabel } from '@/lib/managed-services/run-areas'
import type { ReactNode } from 'react'

import { formatCalendarDate } from '@placetostand/ui/dates'

import { MsSeverityBadge } from '@/components/managed-services/ms-badges'
import type { RowExtras } from '@/components/sheets/entity-record-rows'
import { SelectRecordBox } from '@/components/sheets/select-record-box'
import { SheetRecordRow } from '@/components/sheets/sheet-record-row'
import {
  BOARD_CARD_SELECTED_CLASS,
  useBoardSelectionContext,
  useSelectableCard,
} from '@/components/board/board-selection'
import { cn } from '@/lib/utils'
import { ENTITY_ICONS } from '@/lib/entity-accents'
import { MsFindingTitle } from '@/components/managed-services/ms-parts'
import {
  MS_TIMESTAMP_STYLE,
  msFindingRef,
} from '@/lib/managed-services/constants'
import { MS_MEMORY_KIND_LABELS } from '@/lib/managed-services/memory-form'
import type { MsMemoryKind, MsRunKind } from '@/lib/managed-services/types'
import { useSheetParams } from '@/lib/sheets/use-sheet-params'

/** Managed-services preview rows, built like the ones in entity-record-rows. */
/**
 * A managed-services run: its kind and when, the rating as the badge. The
 * icon carries the run colour.
 */
export function RunRecordRow({
  run,
  note,
  badge,
  className,
}: Pick<RowExtras, 'note' | 'className'> & {
  run: {
    id: string
    kind: MsRunKind
    codeScan?: string | null
    startedAt: string
  }
  /** The row's badge: the run's rating, or what it said about a finding. */
  badge?: ReactNode
}) {
  const { open } = useSheetParams()
  const title = `${msRunKindLabel(run.kind, run.codeScan)}, ${formatCalendarDate(run.startedAt, MS_TIMESTAMP_STYLE)}`
  return (
    <SheetRecordRow
      icon={ENTITY_ICONS.run}
      title={title}
      description={note ?? 'Managed services run'}
      onOpen={() => open('run', run.id)}
      openLabel={`Open run ${title}`}
      badge={badge}
      className={className}
    />
  )
}

/**
 * A managed-services finding: its title, its source (or area) on the detail
 * line, its severity as the badge. The icon carries the finding colour.
 * Inside a `BoardSelectionProvider` (a run report's open findings) it
 * selects like a board card: Shift or ⌘-click picks it, a plain click opens,
 * and a tick box before it picks it too.
 */
export function FindingRecordRow({
  finding,
  note,
  badge,
  noIcon = false,
  className,
}: Pick<RowExtras, 'note' | 'className'> & {
  finding: {
    id: string
    number: number
    title: string
    key?: string
    job: string
    severity: string
  }
  badge?: ReactNode
  /** Leave out the finding icon where a Findings heading already shows it. */
  noIcon?: boolean
}) {
  const { open } = useSheetParams()
  const selectable = useBoardSelectionContext()?.enabled
  const card = useSelectableCard(
    finding.id,
    () => open('finding', finding.id),
    undefined
  )
  return (
    <SheetRecordRow
      icon={noIcon ? undefined : ENTITY_ICONS.finding}
      title={
        // One line, ending in … when the row is too narrow; hover for all of it.
        <span className='block truncate' title={finding.title}>
          <MsFindingTitle finding={finding} />
        </span>
      }
      description={
        note ??
        (finding.key ? msSourceLabel(finding.key) : msRunKindLabel(finding.job))
      }
      select={
        selectable ? (
          <SelectRecordBox
            id={finding.id}
            label={`${msFindingRef(finding.number)} ${finding.title}`}
          />
        ) : undefined
      }
      onOpen={card.props.onClick}
      // Screen readers hear that it's selected (the label replaces the text).
      openLabel={`Open finding ${msFindingRef(finding.number)} ${finding.title}${card.selected ? ', selected' : ''}`}
      badge={badge ?? <MsSeverityBadge severity={finding.severity} />}
      className={cn(card.selected && BOARD_CARD_SELECTED_CLASS, className)}
    />
  )
}

export function MemoryRecordRow({
  memory,
  className,
}: Pick<RowExtras, 'className'> & {
  memory: { id: string; title: string; kind: MsMemoryKind }
}) {
  const { open } = useSheetParams()
  return (
    <SheetRecordRow
      icon={ENTITY_ICONS.memory}
      title={memory.title}
      description={MS_MEMORY_KIND_LABELS[memory.kind]}
      onOpen={() => open('memory', memory.id)}
      openLabel={`Open memory ${memory.title}`}
      className={className}
    />
  )
}
