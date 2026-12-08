'use client'

import { msRunKindLabel, msSourceLabel } from '@/lib/managed-services/run-areas'
import type { ReactNode } from 'react'

import { formatCalendarDate } from '@placetostand/ui/dates'

import { MsSeverityBadge } from '@/components/managed-services/ms-badges'
import type { RowExtras } from '@/components/sheets/entity-record-rows'
import { SheetRecordRow } from '@/components/sheets/sheet-record-row'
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
 */
export function FindingRecordRow({
  finding,
  note,
  badge,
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
}) {
  const { open } = useSheetParams()
  return (
    <SheetRecordRow
      icon={ENTITY_ICONS.finding}
      title={<MsFindingTitle finding={finding} />}
      description={
        note ??
        (finding.key ? msSourceLabel(finding.key) : msRunKindLabel(finding.job))
      }
      onOpen={() => open('finding', finding.id)}
      openLabel={`Open finding ${msFindingRef(finding.number)} ${finding.title}`}
      badge={badge ?? <MsSeverityBadge severity={finding.severity} />}
      className={className}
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
