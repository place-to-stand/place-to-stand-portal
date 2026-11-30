'use client'

import { useArchivedToast } from '@/components/table/use-archived-toast'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Star } from 'lucide-react'

import { EmptyState } from '@placetostand/ui/empty-state'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@placetostand/ui/table'
import {
  RecordRowAction,
  RecordRowActions,
} from '@/components/table/record-row-action'
import { RecordContextMenu } from '@/components/table/record-context-menu'
import { EmptyValue } from '@/components/table/empty-value'
import { LinkedRecordsHoverCell } from '@/components/ui/linked-records-hover-cell'
import { LeadStatusBadge } from '@/components/leads/lead-status-badge'
import { SortableTableHead } from '@/components/table-toolbar/sortable-table-head'
import { useListParams } from '@/hooks/use-list-params'
import { toastLink, useToast } from '@/components/ui/use-toast'
import type { CompanyListItem } from '@/lib/companies/types'
import { archiveCompanyExtra } from '../_lib/archive-copy'
import { useArchiveConfirm } from '@/components/table/use-archive-confirm'
import { archiveCompany, restoreCompany } from '../actions'
import { useSheetParams } from '@/lib/sheets/use-sheet-params'
import { ARCHIVED_ROW_CLASS } from '@/lib/table/archived-row'
import {
  CLICKABLE_ROW_CLASS,
  getClickableRowProps,
} from '@/lib/table/clickable-row'
import { cn } from '@/lib/utils'
import { formatHours } from '@placetostand/ui/numbers'
import { BALANCE_TONE_CLASS, balanceTone } from '@/lib/billing/balance-tone'
import { BillingTypeBadge } from '@/components/billing/billing-type-badge'
import { ClientBadge } from '@/components/companies/client-badge'
import { CompanyIcon } from '@/components/companies/company-icon'
import { PersonAvatar } from '@/components/ui/user-avatar'
import { useViewerAccess } from '@/components/providers/viewer-access-provider'
import { ENTITY_ACCENTS, ENTITY_ICONS } from '@/lib/entity-accents'
import {
  BulkActionBar,
  RowSelectionProvider,
  SelectAllHead,
  SelectRowCell,
  useRowSelection,
} from '@/components/table/bulk-select'
import { projectBoardHref } from '@/lib/sheets/hrefs'
import { TagList } from '@/components/tags/tag-list'

const BULK_ARCHIVE_EXTRA =
  'Their people and leads stay as they are. People at former clients lose portal access, and restoring the company doesn’t give it back.'

export function CompaniesTable({
  companies,
  matchingCount,
  emptyMessage,
  sort,
  basePath,
  mode,
  bulkPreset,
}: {
  companies: CompanyListItem[]
  /** Rows matching the filters across every page ("Select all N"). */
  matchingCount: number
  emptyMessage: string
  /** Validated `?sort=`, or undefined for the default (name A–Z). */
  sort: string | undefined
  basePath: string
  mode: 'active' | 'archive'
  /** The page's own set for "Select all" (Clients: `type=client`). */
  bulkPreset?: Record<string, string>
}) {
  const { open } = useSheetParams()
  // Billing and commission columns are for people who manage clients.
  const { isAdmin: seesBilling } = useViewerAccess()
  const router = useRouter()
  const { toast } = useToast()
  const archivedToast = useArchivedToast()
  const [isPending, startTransition] = useTransition()
  const [pendingId, setPendingId] = useState<string | null>(null)

  const runAction = (
    company: CompanyListItem,
    action: 'archive' | 'restore'
  ) => {
    setPendingId(company.id)
    startTransition(async () => {
      const result =
        action === 'archive'
          ? await archiveCompany(company.id)
          : await restoreCompany(company.id)
      setPendingId(null)
      if (!result.ok) {
        toast({
          variant: 'destructive',
          title: `Unable to ${action} company`,
          description: result.error,
          link: toastLink('company', company.id),
        })
        return
      }
      const done = {
        description: company.name,
        link: toastLink('company', company.id),
      }
      if (action === 'archive') {
        archivedToast({
          entity: 'company',
          ids: [company.id],
          name: company.name,
          restoredLink: 'company',
          title: 'Company archived',
          ...done,
        })
      } else {
        toast({ title: 'Company restored', ...done })
      }
      router.refresh()
    })
  }
  // A former client's people lose portal access on archive, which Undo
  // can't give back, so that archive asks first.
  const archiveConfirm = useArchiveConfirm()
  const requestArchive = (company: CompanyListItem) => {
    if (!company.formerClient) {
      runAction(company, 'archive')
      return
    }
    archiveConfirm.ask({
      entity: 'company',
      name: company.name,
      list: 'active companies',
      extra: archiveCompanyExtra(true),
      run: () => runAction(company, 'archive'),
    })
  }
  const selection = useRowSelection(
    companies.map(company => company.id),
    matchingCount
  )
  const { update } = useListParams({ basePath, resetKeys: ['page'] })
  const sortHead = (
    field: string,
    label: string,
    className: string,
    align?: 'center'
  ) => (
    <SortableTableHead
      field={field}
      sort={sort}
      defaultSort='name:asc'
      onSortChange={next => update({ sort: next })}
      className={className}
      align={align}
    >
      {label}
    </SortableTableHead>
  )

  return (
    <div className='overflow-hidden rounded-lg border'>
      <RowSelectionProvider selection={selection} entity='company'>
        <Table
          density='compact'
          layout='fixed'
          stack
          className='md:min-w-[72rem]'
        >
          <TableHeader>
            <TableRow className='bg-muted/40'>
              <SelectAllHead />
              {/* Unsized on purpose: in a fixed layout the one auto column absorbs the
              slack, so the select and Actions columns keep their widths. */}
              {sortHead('name', 'Company', '')}
              {/* Narrower beside the billing columns, so the name keeps room. */}
              {sortHead('tags', 'Tags', seesBilling ? 'w-[12%]' : 'w-[20%]')}
              {seesBilling ? sortHead('client', 'Billing type', 'w-28') : null}
              {seesBilling ? sortHead('hours', 'Hours', 'w-40') : null}
              {/* The count and person columns hold a few characters: fixed
                  widths, so a wide screen gives its room to the name. */}
              {sortHead('people', 'People', 'w-20', 'center')}
              {sortHead('leads', 'Leads', 'w-20', 'center')}
              {sortHead('projects', 'Projects', 'w-20', 'center')}
              {seesBilling ? (
                <>
                  {sortHead('origination', 'Origination', 'w-24', 'center')}
                  {sortHead('closer', 'Closer', 'w-20', 'center')}
                </>
              ) : null}
              {/* Archive is in the right-click menu and the bulk bar; only the
                  Archive tab keeps a row button (Restore). */}
              {mode === 'archive' ? (
                <TableHead className='w-16 text-right'>Actions</TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {companies.map(company => {
              return (
                <RecordContextMenu
                  key={company.id}
                  entity='company'
                  id={company.id}
                  onEdit={() => open('company', company.id)}
                  onArchive={
                    mode === 'active'
                      ? () => requestArchive(company)
                      : undefined
                  }
                  onRestore={
                    mode === 'archive'
                      ? () => runAction(company, 'restore')
                      : undefined
                  }
                  archiveDisabledReason={company.archiveRefusal}
                  pending={isPending && pendingId === company.id}
                >
                  <TableRow
                    {...getClickableRowProps(() => open('company', company.id))}
                    data-selected={
                      selection.isSelected(company.id) || undefined
                    }
                    className={cn(
                      CLICKABLE_ROW_CLASS,
                      company.deletedAt && ARCHIVED_ROW_CLASS
                    )}
                  >
                    <SelectRowCell id={company.id} label={company.name} />
                    <TableCell>
                      <div className='flex min-w-0 items-center gap-2'>
                        {/* Billed now: the company icon wears the client dot. */}
                        <CompanyIcon isClient={Boolean(company.companyId)} />
                        <span
                          className='truncate font-medium'
                          title={company.name}
                        >
                          {company.name}
                        </span>
                        {/* Billed now: the Client badge, for everyone (billing
                        details stay admin-only). */}
                        {company.companyId ? (
                          <ClientBadge className='shrink-0' />
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell label='Tags'>
                      {company.tags.length ? (
                        <TagList
                          names={company.tags}
                          max={seesBilling ? 1 : 2}
                        />
                      ) : (
                        <EmptyValue />
                      )}
                    </TableCell>
                    {seesBilling ? (
                      <TableCell label='Billing type'>
                        {/* Billed now: Prepaid / Net 30. Not billed: the dash. */}
                        {company.companyId && company.billingType ? (
                          <BillingTypeBadge billingType={company.billingType} />
                        ) : (
                          <EmptyValue />
                        )}
                      </TableCell>
                    ) : null}
                    {seesBilling ? (
                      <TableCell label='Hours' className='text-sm tabular-nums'>
                        {company.hours ? (
                          <span className='flex w-fit items-center gap-1.5 whitespace-nowrap'>
                            <ENTITY_ICONS.timeLog
                              className={cn(
                                ENTITY_ACCENTS.timeLog.icon,
                                'size-4 shrink-0'
                              )}
                              aria-hidden
                            />
                            <span
                              className={cn(
                                'font-medium',
                                BALANCE_TONE_CLASS[
                                  balanceTone(company.hours.remaining)
                                ]
                              )}
                            >
                              {formatHours(company.hours.remaining)} left
                            </span>
                            <span className='text-muted-foreground'>
                              ({formatHours(company.hours.purchased)} total)
                            </span>
                          </span>
                        ) : (
                          <EmptyValue />
                        )}
                      </TableCell>
                    ) : null}
                    <TableCell
                      label='People'
                      className='text-sm tabular-nums md:text-center'
                    >
                      <LinkedRecordsHoverCell
                        count={company.contactCount}
                        withIcon
                        icon={ENTITY_ICONS.contact}
                        iconClassName={ENTITY_ACCENTS.contact.icon}
                        ariaLabel={`${company.contactCount} ${company.contactCount === 1 ? 'person' : 'people'}`}
                        items={company.people.map(person => ({
                          id: person.id,
                          label: person.name,
                          sublabel: person.jobTitle ?? person.email,
                          sheet: { entity: 'contact', id: person.id },
                          // The primary contact, starred as on the company sheet.
                          trailing: person.isPrimary ? (
                            <Star
                              className='text-warning size-3.5 shrink-0 fill-current'
                              aria-label='Primary contact'
                            />
                          ) : null,
                        }))}
                      />
                    </TableCell>
                    <TableCell
                      label='Leads'
                      className='text-sm tabular-nums md:text-center'
                    >
                      <LinkedRecordsHoverCell
                        count={company.leadCount}
                        withIcon
                        icon={ENTITY_ICONS.lead}
                        iconClassName={ENTITY_ACCENTS.lead.icon}
                        ariaLabel={`${company.leadCount} ${company.leadCount === 1 ? 'lead' : 'leads'}`}
                        contentClassName='min-w-72'
                        items={company.leads.map(lead => ({
                          id: lead.id,
                          label: lead.contactName,
                          sheet: { entity: 'lead', id: lead.id },
                          trailing: <LeadStatusBadge status={lead.status} />,
                        }))}
                      />
                    </TableCell>
                    <TableCell
                      label='Projects'
                      className='text-sm tabular-nums md:text-center'
                    >
                      <LinkedRecordsHoverCell
                        count={company.projects.length}
                        withIcon
                        icon={ENTITY_ICONS.project}
                        iconClassName={ENTITY_ACCENTS.project.icon}
                        ariaLabel={`${company.projects.length} ${company.projects.length === 1 ? 'project' : 'projects'}`}
                        items={company.projects.map(project => ({
                          id: project.id,
                          label: project.name,
                          // A project opens its board, not its sheet.
                          href:
                            company.slug && project.slug
                              ? projectBoardHref(company.slug, project.slug)
                              : undefined,
                        }))}
                      />
                    </TableCell>
                    {seesBilling ? (
                      <>
                        <TableCell
                          label='Origination'
                          className='md:text-center'
                        >
                          {company.origination ? (
                            <PersonAvatar
                              name={company.origination.name}
                              userId={company.origination.userId ?? undefined}
                              contactId={
                                company.origination.contactId ?? undefined
                              }
                              ariaLabel={`Originated by ${company.origination.name}`}
                            />
                          ) : (
                            <EmptyValue />
                          )}
                        </TableCell>
                        <TableCell label='Closer' className='md:text-center'>
                          {company.closers.length ? (
                            <span className='inline-flex -space-x-1.5 [&>span]:rounded-full [&>span]:ring-2 [&>span]:ring-[var(--card)]'>
                              {company.closers.map(closer => (
                                <PersonAvatar
                                  key={`${closer.kind}:${closer.id}`}
                                  name={closer.name}
                                  userId={
                                    closer.kind === 'user'
                                      ? closer.id
                                      : undefined
                                  }
                                  contactId={
                                    closer.kind === 'contact'
                                      ? closer.id
                                      : undefined
                                  }
                                  ariaLabel={`Closed by ${closer.name}`}
                                />
                              ))}
                            </span>
                          ) : (
                            <EmptyValue />
                          )}
                        </TableCell>
                      </>
                    ) : null}
                    {mode === 'archive' ? (
                      <TableCell className='text-right max-md:ml-auto'>
                        <RecordRowActions>
                          <RecordRowAction
                            kind='restore'
                            entity='company'
                            disabled={
                              Boolean(company.archiveRefusal) ||
                              (isPending && pendingId === company.id)
                            }
                            disabledReason={company.archiveRefusal}
                            onClick={() => runAction(company, 'restore')}
                          />
                        </RecordRowActions>
                      </TableCell>
                    ) : null}
                  </TableRow>
                </RecordContextMenu>
              )
            })}
            {companies.length === 0 ? (
              <TableRow>
                <TableCell colSpan={13} className='p-4'>
                  <EmptyState message={emptyMessage} />
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </RowSelectionProvider>
      {archiveConfirm.dialog}
      <BulkActionBar
        selection={selection}
        entity='company'
        mode={mode}
        presetParams={bulkPreset}
        archiveConfirm={{
          needed: ids =>
            ids.some(
              id => companies.find(company => company.id === id)?.formerClient
            ),
          extra: many =>
            many ? BULK_ARCHIVE_EXTRA : archiveCompanyExtra(true),
        }}
        nameOf={id => companies.find(company => company.id === id)?.name}
      />
    </div>
  )
}
