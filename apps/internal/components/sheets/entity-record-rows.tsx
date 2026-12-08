'use client'

import type { ComponentProps, ReactNode } from 'react'

import { InvoiceStatusBadge } from '@/app/(dashboard)/invoices/_components/invoice-status-badge'
import { LeadStatusBadge } from '@/components/leads/lead-status-badge'
import { ProjectStatusBadge } from '@/components/projects/project-status-badge'
import { SheetRecordRow } from '@/components/sheets/sheet-record-row'
import type { LeadStatusValue } from '@/lib/leads/constants'
import { formatCalendarDate } from '@placetostand/ui/dates'
import { useSheetParams } from '@/lib/sheets/use-sheet-params'
import { ENTITY_ACCENTS, ENTITY_ICONS } from '@/lib/entity-accents'
import { formatCurrency, formatHours } from '@placetostand/ui/numbers'
import { cn } from '@/lib/utils'

/**
 * One preview row per entity, with the entity's registry icon (ENTITY_ICONS),
 * so a person (or company, lead, project, invoice) looks
 * the same in every sheet list: the same icon, the same detail line, and a
 * click opens its sheet. Callers add only state (a note like "Pending save")
 * and actions.
 */

export type RowExtras = {
  /** Replaces the default detail line (e.g. "Pending save"). */
  note?: ReactNode
  actions?: ReactNode
  /** Form fields on the record, on the card's second line (`RecordRowField`). */
  fields?: ReactNode
  /** False when the viewer can't open this record (non-admins and clients). */
  openable?: boolean
  className?: string
  /** An archived record: the card dims like an archived list row. */
  archived?: boolean
  /** Removed in this sheet, goes on Save: shows Pending removal and Undo. */
  pendingRemoval?: ComponentProps<typeof SheetRecordRow>['pendingRemoval']
}

export function ContactRecordRow({
  contact,
  hasSignIn = false,
  titleAddon,
  note,
  actions,
  fields,
  openable = true,
  className,
  archived,
  pendingRemoval,
}: RowExtras & {
  /** Shown after the name, e.g. the portal-account mark. */
  titleAddon?: ReactNode
  /** Can sign in: the person icon wears the sign-in dot. */
  hasSignIn?: boolean
  contact: {
    id: string
    name: string | null
    email?: string | null
    jobTitle?: string | null
  }
}) {
  const { open } = useSheetParams()
  const name = contact.name || contact.email || 'Unnamed person'
  return (
    <SheetRecordRow
      icon={hasSignIn ? ENTITY_ICONS.user : ENTITY_ICONS.contact}
      title={
        titleAddon ? (
          <span className='flex items-center gap-3'>
            {name}
            {titleAddon}
          </span>
        ) : (
          name
        )
      }
      description={
        note ??
        (contact.jobTitle ||
          (contact.name ? contact.email : null) ||
          'No job title')
      }
      onOpen={openable ? () => open('contact', contact.id) : undefined}
      openLabel={`Open ${name}`}
      actions={actions}
      fields={fields}
      className={className}
      archived={archived}
      pendingRemoval={pendingRemoval}
    />
  )
}

export function CompanyRecordRow({
  company,
  isClient = false,
  titleAddon,
  note,
  actions,
  fields,
  openable = true,
  className,
  archived,
  pendingRemoval,
}: RowExtras & {
  company: { id: string; name: string }
  /** Billed now: the company icon wears the client dot. */
  isClient?: boolean
  /** Shown after the name, e.g. the Client badge. */
  titleAddon?: ReactNode
}) {
  const { open } = useSheetParams()
  return (
    <SheetRecordRow
      icon={isClient ? ENTITY_ICONS.client : ENTITY_ICONS.company}
      title={
        titleAddon ? (
          <span className='flex items-center gap-3'>
            {company.name}
            {titleAddon}
          </span>
        ) : (
          company.name
        )
      }
      description={note ?? (isClient ? 'Client' : 'Company')}
      onOpen={openable ? () => open('company', company.id) : undefined}
      openLabel={`Open ${company.name}`}
      actions={actions}
      fields={fields}
      className={className}
      archived={archived}
      pendingRemoval={pendingRemoval}
    />
  )
}

export function LeadRecordRow({
  lead,
  note,
  actions,
  openable = true,
  className,
  archived,
  pendingRemoval,
}: RowExtras & {
  lead: {
    id: string
    contactName: string
    status: LeadStatusValue
    assigneeName?: string | null
  }
}) {
  const { open } = useSheetParams()
  return (
    <SheetRecordRow
      icon={ENTITY_ICONS.lead}
      title={lead.contactName}
      description={note ?? (lead.assigneeName || 'Unassigned')}
      onOpen={openable ? () => open('lead', lead.id) : undefined}
      openLabel={`Open lead ${lead.contactName}`}
      badge={<LeadStatusBadge status={lead.status} />}
      actions={actions}
      className={className}
      archived={archived}
      pendingRemoval={pendingRemoval}
    />
  )
}

export function ProjectRecordRow({
  project,
  href,
  note,
  actions,
  className,
  archived,
  pendingRemoval,
}: Omit<RowExtras, 'openable'> & {
  project: {
    id: string
    name: string
    status: string
    doneTasks?: number
    totalTasks?: number
  }
  /** Its board. Without one (no slug yet) the row is plain text. */
  href?: string | null
}) {
  const counts =
    project.totalTasks === undefined
      ? 'Project'
      : `${project.doneTasks ?? 0}/${project.totalTasks} tasks`
  return (
    <SheetRecordRow
      icon={ENTITY_ICONS.project}
      title={project.name}
      description={note ?? counts}
      href={href ?? undefined}
      openLabel={href ? `Open ${project.name}` : undefined}
      badge={<ProjectStatusBadge status={project.status} />}
      actions={actions}
      className={className}
      archived={archived}
      pendingRemoval={pendingRemoval}
    />
  )
}

export function InvoiceRecordRow({
  invoice,
  note,
  actions,
  openable = true,
  className,
  archived,
  pendingRemoval,
}: RowExtras & {
  invoice: {
    id: string
    number: string | null
    status: string | null
    total?: number | null
    issuedDate?: string | null
  }
}) {
  const { open } = useSheetParams()
  const title = invoice.number ?? 'Invoice'
  const details = [
    invoice.total == null ? null : formatCurrency(invoice.total),
    invoice.issuedDate
      ? `Issued ${formatCalendarDate(invoice.issuedDate)}`
      : null,
  ].filter(Boolean)
  return (
    <SheetRecordRow
      icon={ENTITY_ICONS.invoice}
      title={title}
      description={
        note ?? (details.length ? details.join(' · ') : 'Not issued yet')
      }
      onOpen={openable ? () => open('invoice', invoice.id) : undefined}
      openLabel={`Open invoice ${title}`}
      badge={
        invoice.status ? <InvoiceStatusBadge status={invoice.status} /> : null
      }
      actions={actions}
      className={className}
      archived={archived}
      pendingRemoval={pendingRemoval}
    />
  )
}

/**
 * An hour block: its name (the invoice line that bought it, else "Hour
 * block"), with hours and amount on the detail line. The icon carries the
 * hour block colour.
 */
export function HourBlockRecordRow({
  hourBlock,
  note,
  actions,
  openable = true,
  className,
  archived,
  pendingRemoval,
}: RowExtras & {
  hourBlock: {
    id: string
    name?: string | null
    hours: number
  }
}) {
  const { open } = useSheetParams()
  const title = hourBlock.name || 'Hour block'
  // Only what the block stores: its hours. (Its price lives on the invoice.)
  const details = [formatHours(hourBlock.hours)]
  return (
    <SheetRecordRow
      leading={
        <ENTITY_ICONS.hourBlock
          className={cn(ENTITY_ACCENTS.hourBlock.icon, 'size-4')}
          aria-hidden
        />
      }
      title={title}
      description={note ?? details.join(' · ')}
      onOpen={openable ? () => open('hour-block', hourBlock.id) : undefined}
      openLabel={`Open hour block ${title}`}
      actions={actions}
      className={className}
      archived={archived}
      pendingRemoval={pendingRemoval}
    />
  )
}
