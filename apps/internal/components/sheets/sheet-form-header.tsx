'use client'

import { type ReactNode } from 'react'
import { XIcon } from 'lucide-react'

// Relative: the sheet chrome parts are off limits everywhere else (lint).
import { SheetClose, SheetHeader, SheetTitle } from '../ui/sheet'
import {
  ENTITY_ACCENTS,
  ENTITY_ICONS,
  type AccentEntity,
} from '@/lib/entity-accents'
import { cn } from '@/lib/utils'

type SheetFormHeaderProps = {
  /**
   * The record type, which sets the icon and the colored rule. A sheet that
   * isn't a record (the Filters sheet) leaves it out, passes its own
   * `leading` icon and gets a neutral rule.
   */
  entity?: AccentEntity
  /**
   * The record's name when editing; "Create <entity>" when creating. A node
   * when the name carries a muted part (a finding's "#14").
   */
  title: ReactNode
  /**
   * Before the title: the person's avatar, say. Defaults to the entity's
   * icon; pass `null` for none.
   */
  leading?: ReactNode
  /** After the title: a state badge ("Client", a role). */
  badges?: ReactNode
  /** Right of the title, left of close: the record's actions menu. */
  menu?: ReactNode
  /** Rendered full-width below the title (e.g. lead action bar). */
  children?: ReactNode
  /**
   * Who else has the record open (`SheetPresence`). It draws nothing here:
   * its alert lands in the form's `SheetNoticeSlot`, above the first field.
   */
  presence?: ReactNode
  className?: string
}

export function SheetFormHeader({
  entity,
  title,
  leading,
  badges,
  menu,
  children,
  presence,
  className,
}: SheetFormHeaderProps) {
  const EntityIcon = entity ? ENTITY_ICONS[entity] : null
  const lead =
    leading === undefined && EntityIcon && entity ? (
      <EntityIcon
        aria-hidden
        className={cn(ENTITY_ACCENTS[entity].icon, 'size-4 shrink-0')}
      />
    ) : (
      leading
    )
  return (
    <SheetHeader
      className={cn(
        entity ? ENTITY_ACCENTS[entity].sheetHeader : 'border-b-2',
        'relative p-2.5 pr-12',
        className
      )}
    >
      {lead || badges || menu ? (
        <div className='flex min-w-0 items-center gap-2'>
          {lead}
          <SheetTitle className='truncate text-base'>{title}</SheetTitle>
          {badges}
          {menu ? <div className='ml-auto shrink-0'>{menu}</div> : null}
        </div>
      ) : (
        <SheetTitle className='text-base'>{title}</SheetTitle>
      )}
      {children}
      {presence}
      <SheetClose className='text-muted-foreground hover:text-foreground hover:bg-muted/60 focus-visible:ring-ring/50 absolute inset-y-0 right-0 flex w-10 cursor-pointer items-center justify-center transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-inset'>
        <XIcon className='size-4' />
        <span className='sr-only'>Close</span>
      </SheetClose>
    </SheetHeader>
  )
}
