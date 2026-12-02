'use client'

import type { ReactNode } from 'react'

import { formatCalendarDate } from '@placetostand/ui/dates'

import { MsSeverityBadge } from '@/components/managed-services/ms-badges'
import type { RowExtras } from '@/components/sheets/entity-record-rows'
import { SheetRecordRow } from '@/components/sheets/sheet-record-row'
import { ENTITY_ICONS } from '@/lib/entity-accents'
import {
  MS_RUN_KIND_LABELS,
  MS_TIMESTAMP_STYLE,
} from '@/lib/managed-services/constants'
import type { MsJob, MsRunKind } from '@/lib/managed-services/types'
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
  run: { id: string; kind: MsRunKind; startedAt: string }
  /** The row's badge: the run's rating, or what it said about a finding. */
  badge?: ReactNode
}) {
  const { open } = useSheetParams()
  const title = `${MS_RUN_KIND_LABELS[run.kind]}, ${formatCalendarDate(run.startedAt, MS_TIMESTAMP_STYLE)}`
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
 * A managed-services finding: its title, its job on the detail line, its
 * severity as the badge. The icon carries the finding colour.
 */
export function FindingRecordRow({
  finding,
  note,
  badge,
  className,
}: Pick<RowExtras, 'note' | 'className'> & {
  finding: { id: string; title: string; job: MsJob; severity: string }
  badge?: ReactNode
}) {
  const { open } = useSheetParams()
  return (
    <SheetRecordRow
      icon={ENTITY_ICONS.finding}
      title={finding.title}
      description={note ?? MS_RUN_KIND_LABELS[finding.job]}
      onOpen={() => open('finding', finding.id)}
      openLabel={`Open finding ${finding.title}`}
      badge={badge ?? <MsSeverityBadge severity={finding.severity} />}
      className={className}
    />
  )
}
