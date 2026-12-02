'use client'

import type { MouseEvent } from 'react'
import { useRouter } from 'next/navigation'

import { ENTITIES, type AccentEntity } from '@/lib/entity-accents'
import type { SheetEntityKey } from '@/lib/sheets/entities'
import {
  contactSheetHref,
  feedbackHref,
  hourBlockHref,
  invoiceHref,
  leadHref,
  submissionHref,
} from '@/lib/sheets/hrefs'
import { isModifiedClick } from '@/lib/sheets/use-sheet-link'
import { cn } from '@/lib/utils'

import { SheetLink } from './sheet-link'
import type { ToastLink } from './toast'

/** Each sheet's entity in the registry (its name, icon and colour). */
const SHEET_ENTITY: Record<SheetEntityKey, AccentEntity> = {
  task: 'task',
  lead: 'lead',
  contact: 'contact',
  invoice: 'invoice',
  submission: 'submission',
  feedback: 'feedback',
  'hour-block': 'hourBlock',
  project: 'project',
  company: 'company',
  finding: 'finding',
  run: 'run',
  memory: 'memory',
}

/**
 * Where an archived record's sheet opens: its list's archive tab. Companies
 * open archived records anywhere; archived tasks and projects open nowhere,
 * so their archive toasts carry no link.
 */
const ARCHIVED_HREF: Partial<Record<SheetEntityKey, (id: string) => string>> = {
  contact: id => contactSheetHref(id, { archived: true }),
  invoice: id => invoiceHref(id, { archived: true }),
  'hour-block': id => hourBlockHref(id, { archived: true }),
  lead: id => leadHref(id, { archived: true }),
  submission: id => submissionHref(id, { archived: true }),
  feedback: id => feedbackHref(id, { archived: true }),
}

/** "Open task", in the entity's icon and name. */
export function toastLinkLabel(entity: SheetEntityKey) {
  const { icon, label } = ENTITIES[SHEET_ENTITY[entity]]
  return { icon, label: `Open ${label.toLowerCase()}` }
}

/**
 * The look of a toast's record link, shared by the live link and the design system page.
 */
export function ToastRecordLinkContent({
  entity,
  name,
}: {
  entity: SheetEntityKey
  /** The record's name: shown (on one line) in place of "Open task". */
  name?: string
}) {
  const accent = ENTITIES[SHEET_ENTITY[entity]].accent
  const { icon: Icon, label } = toastLinkLabel(entity)
  return (
    <>
      <Icon aria-hidden className={cn('size-4 shrink-0', accent.icon)} />
      {name ? (
        <span className='truncate-link'>{name}</span>
      ) : (
        <span>{label}</span>
      )}
    </>
  )
}

export const toastRecordLinkClass =
  'text-foreground inline-flex w-fit max-w-full min-w-0 cursor-pointer items-center gap-1.5 font-medium underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none'

/**
 * A toast's link to the record it's about: opens that record's sheet over
 * the current page, the way any sheet link does, and closes the toast. A
 * modified click (new tab, new window) follows the plain link instead.
 */
export function ToastRecordLink({
  link,
  name,
  onOpen,
}: {
  link: ToastLink
  /** The record's name, shown as the link (see `ToastRecordLinkContent`). */
  name?: string
  onOpen: () => void
}) {
  const router = useRouter()
  const archivedHref = link.archived
    ? ARCHIVED_HREF[link.entity]?.(link.id)
    : undefined
  const content = <ToastRecordLinkContent entity={link.entity} name={name} />

  if (!link.archived) {
    return (
      <SheetLink
        sheet={{ entity: link.entity, id: link.id }}
        onOpen={onOpen}
        className={toastRecordLinkClass}
        title={name}
      >
        {content}
      </SheetLink>
    )
  }

  if (!archivedHref) {
    return null
  }

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (isModifiedClick(event)) {
      return
    }
    event.preventDefault()
    router.push(archivedHref)
    onOpen()
  }

  return (
    <a
      href={archivedHref}
      onClick={handleClick}
      className={toastRecordLinkClass}
      title={name}
    >
      {content}
    </a>
  )
}
