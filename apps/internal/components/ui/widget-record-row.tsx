'use client'

import type { ReactNode } from 'react'

import { SheetLink } from '@/components/ui/sheet-link'
import {
  ENTITY_ACCENTS,
  ENTITY_ICONS,
  type AccentEntity,
} from '@/lib/entity-accents'
import type { SheetTarget } from '@/lib/sheets/use-sheet-link'
import { cn } from '@/lib/utils'

/** What clicking the row does: open a record's sheet, or run a handler. */
type WidgetRecordRowOpen =
  | { sheet: SheetTarget }
  | { onClick: () => void; disabled?: boolean }

type WidgetRecordRowProps = {
  /** The record's kind: its icon, in its colour, leads the row. */
  entity: AccentEntity
  title: string
  /**
   * The muted second line. Every row has one, so rows line up. It may hold
   * links (`MetaLink` with `pointer-events-auto relative z-20`): they sit
   * above the row's own click target.
   */
  subtitle: ReactNode
  /** Right-aligned, centred on both lines: a status, hours, days. */
  trailing?: ReactNode
  open: WidgetRecordRowOpen
  /** Names the row for screen readers, e.g. "View task: Ship pricing page". */
  label: string
}

const TARGET_CLASS =
  'hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-ring/50 absolute inset-0 z-0 cursor-pointer transition outline-none focus-visible:ring-[3px] focus-visible:ring-inset disabled:cursor-wait'

/**
 * One record in a Home widget list (My tasks, My aging leads, My time logs,
 * Recent items): the entity icon in its colour, the name, a muted detail line
 * and an optional trailing value. Every widget row is drawn by this, so they
 * share one height and one look. Use inside a `ul` with `divide-y`.
 */
export function WidgetRecordRow({
  entity,
  title,
  subtitle,
  trailing,
  open,
  label,
}: WidgetRecordRowProps) {
  const Icon = ENTITY_ICONS[entity]

  return (
    <li className='relative'>
      {/*
        The click target is an overlay, not a wrapper, so links on the detail
        line stay their own links.
      */}
      {'sheet' in open ? (
        <SheetLink
          sheet={open.sheet}
          className={TARGET_CLASS}
          aria-label={label}
        />
      ) : (
        <button
          type='button'
          onClick={open.onClick}
          disabled={open.disabled}
          className={TARGET_CLASS}
          aria-label={label}
        />
      )}
      <div className='pointer-events-none relative z-10 flex min-w-0 items-center gap-3 px-4 py-2.5'>
        <Icon
          data-accent=''
          aria-hidden
          className={cn('size-4 shrink-0', ENTITY_ACCENTS[entity].icon)}
        />
        <div className='min-w-0 flex-1'>
          <span className='block truncate text-sm font-medium' title={title}>
            {title}
          </span>
          <div className='text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs'>
            {subtitle}
          </div>
        </div>
        {trailing ? <div className='shrink-0'>{trailing}</div> : null}
      </div>
    </li>
  )
}

/** The dot between pieces of a detail line. */
export function WidgetRecordRowSeparator() {
  return (
    <span aria-hidden className='shrink-0 opacity-50'>
      ·
    </span>
  )
}

/** Plain detail text that truncates (when it holds no links). */
export function WidgetRecordRowText({ children }: { children: ReactNode }) {
  return <span className='truncate'>{children}</span>
}
