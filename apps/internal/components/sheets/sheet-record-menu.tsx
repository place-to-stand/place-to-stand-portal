'use client'

import type { ReactNode } from 'react'

import { Archive, ChevronDown, Copy } from 'lucide-react'

import { Button } from '@placetostand/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@placetostand/ui/dropdown-menu'

type SheetRecordMenuProps = {
  /** The record's kind in words, for the button's name ("task actions"). */
  noun: string
  /**
   * Open a new create sheet filled in from this record's saved values.
   * Left out for records that can't be copied.
   */
  onDuplicate?: () => void
  /** Left out where the record can't be archived here (an archived one). */
  onRequestArchive?: () => void
  archiveDisabled?: boolean
  /** Why Archive is off, shown under it ("Stop billing first."). */
  archiveDisabledReason?: string | null
  /** The record's own items, first (a run's "Download report"). */
  items?: ReactNode
}

/**
 * The Actions menu in an edit sheet's header: the record's own actions,
 * Duplicate then Archive, in the same order and with the same icons as the
 * right-click menu on its rows. The footer only saves. Pass it as
 * `SheetFormHeader`'s `menu`; create sheets have none.
 */
export function SheetRecordMenu({
  noun,
  onDuplicate,
  onRequestArchive,
  archiveDisabled = false,
  archiveDisabledReason = null,
  items,
}: SheetRecordMenuProps) {
  if (!items && !onDuplicate && !onRequestArchive) {
    return null
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {/* Labelled, like the Notifications button: the same outline xs
            look, so the header's controls read as one set. */}
        <Button
          type='button'
          variant='outline'
          size='xs'
          aria-label={`${noun} actions`}
          className='has-[>svg]:px-2 [&_svg]:size-3.5'
        >
          Actions
          <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end'>
        {items}
        {items && (onDuplicate || onRequestArchive) ? (
          <DropdownMenuSeparator />
        ) : null}
        {onDuplicate ? (
          <DropdownMenuItem onClick={onDuplicate}>
            <Copy />
            Duplicate
          </DropdownMenuItem>
        ) : null}
        {onDuplicate && onRequestArchive ? <DropdownMenuSeparator /> : null}
        {onRequestArchive ? (
          <DropdownMenuItem
            variant='destructive'
            disabled={archiveDisabled}
            onClick={onRequestArchive}
          >
            <Archive />
            Archive
          </DropdownMenuItem>
        ) : null}
        {onRequestArchive && archiveDisabled && archiveDisabledReason ? (
          <p className='text-muted-foreground max-w-64 px-1.5 py-1 text-xs'>
            {archiveDisabledReason}
          </p>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
