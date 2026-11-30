'use client'

import { useCallback, useState, type ReactNode } from 'react'
import Link from 'next/link'
import type { LucideIcon } from 'lucide-react'

import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '@/components/ui/hover-card'
import { EmptyValue } from '@/components/table/empty-value'
import { SheetLink } from '@/components/ui/sheet-link'
import type { SheetTarget } from '@/lib/sheets/use-sheet-link'
import type { PopupAlign } from '@placetostand/ui/popup-align'
import { cn } from '@/lib/utils'
import { entityIconAccent } from '@/lib/entity-accents'

export type LinkedRecordItem = {
  id: string
  label: string
  sublabel?: string | null
  /** The record: the row opens its sheet over the current page. */
  sheet?: SheetTarget
  /** A page to go to, for records without a sheet. */
  href?: string
  /** For rows that act in place without a sheet. Omit all three for plain text. */
  onSelect?: () => void
  /** Rendered after the label, e.g. a status Badge. */
  trailing?: ReactNode
}

type LinkedRecordsHoverCellProps = {
  count: number
  /** Text after the number, e.g. ' active'. */
  label?: string
  /** Zero-state text; defaults to the shared dash (`EmptyValue`). */
  zeroLabel?: string
  /** Replaces the `count + label` trigger text, e.g. `(4 total)`. */
  triggerLabel?: string
  /**
   * Replaces the text trigger with custom content, e.g. a lone icon for a
   * single linked record (pair with `ariaLabel`).
   */
  trigger?: ReactNode
  items: LinkedRecordItem[]
  icon: LucideIcon
  /**
   * The icon's tint: the record's entity accent (`ENTITY_ACCENTS.*.icon`).
   * Defaults to muted.
   */
  iconClassName?: string
  /** Screen-reader name for the bare-number trigger, e.g. "3 clients". */
  ariaLabel?: string
  /** Controlled open state for coordinated cards (see useCoordinatedHoverCards). */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Tone for the trigger text; defaults to `text-foreground`. */
  triggerClassName?: string
  /** Width overrides for the card; defaults to `w-auto min-w-56`. */
  contentClassName?: string
  align?: PopupAlign
  /**
   * Shows the row icon before the count, as list columns do (Projects on
   * Clients, Contacts on Companies). A zero then shows only a dash.
   */
  withIcon?: boolean
}

/** The dotted-underline look of a hover-card count; TagList's "+N" shares it. */
export const HOVER_COUNT_TRIGGER_CLASS =
  'cursor-pointer border-b border-dotted border-current transition hover:border-solid outline-none focus-visible:rounded-sm focus-visible:ring-ring/50 focus-visible:ring-[3px]'
// align-top on these inline-flex boxes: one led by an icon takes its baseline
// from the icon's bottom edge, which lifts it about 1.5px in a table row.
const ICON_TRIGGER_CLASS =
  'text-muted-foreground hover:text-foreground inline-flex align-top cursor-pointer items-center rounded-sm transition outline-none focus-visible:ring-ring/50 focus-visible:ring-[3px]'
// An icon-led count: the whole pair opens the card, the line sits under the
// number alone.
const ICON_COUNT_TRIGGER_CLASS =
  'group/count inline-flex align-top cursor-pointer items-center gap-2 rounded-sm outline-none focus-visible:ring-ring/50 focus-visible:ring-[3px]'
const ICON_COUNT_TEXT_CLASS =
  'border-b border-dotted border-current transition group-hover/count:border-solid'
const ROW_CLASS = 'flex items-center gap-2 px-3 py-2 text-sm'

/**
 * A count that opens a HoverCard listing the records behind it — linked
 * clients on a contact, projects on a client, assignments on a user. Rows
 * open their record's sheet over the page when they carry a `sheet`. A zero
 * shows the shared dash (or `zeroLabel`) with no card.
 */
export function LinkedRecordsHoverCell({
  count,
  label,
  zeroLabel,
  triggerLabel,
  trigger,
  items,
  icon: Icon,
  iconClassName,
  ariaLabel,
  open,
  onOpenChange,
  triggerClassName,
  contentClassName,
  align,
  withIcon = false,
}: LinkedRecordsHoverCellProps) {
  // A zero is a dash with no icon, like every count column.
  if (count === 0) {
    return zeroLabel ? (
      <span className='text-muted-foreground/50'>{zeroLabel}</span>
    ) : (
      <EmptyValue />
    )
  }

  const icon = withIcon ? (
    <Icon
      className={cn(
        iconClassName ?? entityIconAccent(Icon) ?? 'text-muted-foreground',
        'h-4 w-4 shrink-0'
      )}
      aria-hidden
    />
  ) : null
  const text = trigger ?? triggerLabel ?? `${count}${label ?? ''}`

  // With an icon, the icon opens the card too; only the number is underlined.
  const triggerClass = trigger
    ? cn(ICON_TRIGGER_CLASS, triggerClassName)
    : withIcon
      ? cn(ICON_COUNT_TRIGGER_CLASS, triggerClassName ?? 'text-foreground')
      : cn(HOVER_COUNT_TRIGGER_CLASS, triggerClassName ?? 'text-foreground')

  return (
    <HoverCard open={open} onOpenChange={onOpenChange}>
      <HoverCardTrigger asChild>
        <button type='button' aria-label={ariaLabel} className={triggerClass}>
          {icon}
          {withIcon && !trigger ? (
            <span className={ICON_COUNT_TEXT_CLASS}>{text}</span>
          ) : (
            text
          )}
        </button>
      </HoverCardTrigger>
      <HoverCardContent
        align={align}
        className={cn('w-auto min-w-56 p-0', contentClassName)}
      >
        <ul className='max-h-80 overflow-y-auto py-1'>
          {items.map(item => (
            <li key={item.id}>
              <LinkedRecordRow
                item={item}
                icon={Icon}
                iconClassName={iconClassName}
              />
            </li>
          ))}
        </ul>
      </HoverCardContent>
    </HoverCard>
  )
}

function LinkedRecordRow({
  item,
  icon: Icon,
  iconClassName,
}: {
  item: LinkedRecordItem
  icon: LucideIcon
  iconClassName?: string
}) {
  const content = (
    <>
      <Icon
        className={cn(
          iconClassName ?? entityIconAccent(Icon) ?? 'text-muted-foreground',
          'h-4 w-4 shrink-0'
        )}
      />
      <span className='min-w-0 flex-1'>
        <span className='block truncate'>{item.label}</span>
        {item.sublabel ? (
          <span className='text-muted-foreground block truncate text-xs'>
            {item.sublabel}
          </span>
        ) : null}
      </span>
      {/* A clear gap before the trailing mark (star, status badge); long
          names truncate before it rather than touch it. */}
      {item.trailing ? (
        <span className='ml-2 flex shrink-0 items-center'>{item.trailing}</span>
      ) : null}
    </>
  )

  if (item.sheet) {
    return (
      <SheetLink
        sheet={item.sheet}
        className={cn(ROW_CLASS, 'hover:bg-accent transition-colors')}
      >
        {content}
      </SheetLink>
    )
  }

  if (item.onSelect) {
    return (
      <button
        type='button'
        onClick={item.onSelect}
        className={cn(
          ROW_CLASS,
          'hover:bg-accent w-full cursor-pointer text-left transition-colors'
        )}
      >
        {content}
      </button>
    )
  }

  if (!item.href) {
    return <div className={ROW_CLASS}>{content}</div>
  }

  return (
    <Link
      href={item.href}
      className={cn(ROW_CLASS, 'hover:bg-accent transition-colors')}
    >
      {content}
    </Link>
  )
}

/**
 * Coordinates sibling hover cards so opening one force-closes the other —
 * the wrapper's 50ms open / 200ms close timers would otherwise show both for
 * ~150ms when sliding between adjacent triggers. A close only clears the
 * shared state if that card still owns it, so a stale close from the
 * previous card can't wipe the one that just opened.
 */
export function useCoordinatedHoverCards<Key extends string>() {
  const [openKey, setOpenKey] = useState<Key | null>(null)

  return useCallback(
    (key: Key) => ({
      open: openKey === key,
      onOpenChange: (next: boolean) =>
        setOpenKey(current => (next ? key : current === key ? null : current)),
    }),
    [openKey]
  )
}
