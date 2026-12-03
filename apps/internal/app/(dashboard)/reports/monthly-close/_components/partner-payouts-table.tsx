'use client'

import { EmptyState } from '@placetostand/ui/empty-state'
import { Fragment, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'

import { Badge } from '@placetostand/ui/badge'
import { RowActionButton } from '@placetostand/ui/row-action-button'
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@placetostand/ui/table'
import { cn } from '@/lib/utils'

import { formatCurrency } from '@placetostand/ui/numbers'
import { PayeeAvatar } from './payee-avatar'
import type { PayoutColumn, PayoutTable } from './payout-rows'
import { PagePanel } from '@/components/layout/page-panel'

type PartnerPayoutsTableProps = {
  table: PayoutTable
  showCloser: boolean
  showProfitShare: boolean
}

const MONEY_HEAD = 'text-muted-foreground w-28 text-right text-xs font-medium'
const MONEY_CELL = 'text-right tabular-nums'
// Breakdown lines are sub-lines of a payee's row, not list rows: they sit
// tight (32px) and alternate a faint tint so each label reads across to its
// amount on a wide screen.
const DETAIL_CELL = 'h-6 py-1'

function Amount({ value }: { value: number }) {
  if (value === 0) {
    return <span className='text-muted-foreground/50'>—</span>
  }
  return <span className='text-foreground/80'>{formatCurrency(value)}</span>
}

export function PartnerPayoutsTable({
  table,
  showCloser,
  showProfitShare,
}: PartnerPayoutsTableProps) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())

  const columns: PayoutColumn[] = [
    'payroll',
    'origination',
    ...(showCloser ? (['closer'] as const) : []),
    ...(showProfitShare ? (['profitShare'] as const) : []),
  ]
  const labels: Record<PayoutColumn, string> = {
    payroll: 'Payroll',
    origination: 'Origination',
    closer: 'Closer',
    profitShare: 'Profit share',
  }

  const toggle = (key: string) =>
    setExpanded(current => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  return (
    <PagePanel
      aria-labelledby='partner-payouts-title'
      flush
      className='overflow-hidden'
    >
      <div className='flex items-center justify-between gap-4 px-5 py-3.5'>
        <h2 id='partner-payouts-title' className='text-base font-semibold'>
          Payouts to send
        </h2>
        <div className='flex items-baseline gap-2'>
          <span className='text-muted-foreground text-xs'>
            {showProfitShare ? 'Including profit share' : 'Total'}
          </span>
          <span className='text-base font-semibold tabular-nums'>
            {formatCurrency(table.totals.total)}
          </span>
        </div>
      </div>

      {table.rows.length === 0 ? (
        <div className='border-t p-5'>
          <EmptyState message='No payouts this month.' />
        </div>
      ) : (
        // A money grid reads across its columns, so on a narrow screen it
        // keeps a floor width and scrolls inside the card rather than
        // squeezing the payee to nothing: 7rem per amount column (w-28), 8rem
        // for Total (w-32) and about 13rem for the payee.
        <Table
          density='compact'
          layout='fixed'
          style={{ minWidth: `${columns.length * 7 + 21}rem` }}
        >
          <TableHeader>
            <TableRow className='bg-muted/50 hover:bg-muted/50 border-t'>
              <TableHead className='text-muted-foreground pl-12 text-xs font-medium'>
                Payee
              </TableHead>
              {columns.map(column => (
                <TableHead key={column} className={MONEY_HEAD}>
                  {labels[column]}
                </TableHead>
              ))}
              <TableHead className={cn(MONEY_HEAD, 'w-32 pr-5')}>
                Total
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {table.rows.map(row => {
              const isOpen = expanded.has(row.key)
              return (
                <Fragment key={row.key}>
                  <TableRow className={cn(isOpen && 'bg-muted/30 border-b-0')}>
                    <TableCell className='pl-3 whitespace-normal'>
                      <div className='flex items-center gap-2'>
                        <RowActionButton
                          type='button'
                          label={`${isOpen ? 'Hide' : 'Show'} ${row.name}'s breakdown`}
                          icon={isOpen ? <ChevronDown /> : <ChevronRight />}
                          className='text-muted-foreground'
                          aria-expanded={isOpen}
                          onClick={() => toggle(row.key)}
                        />
                        <PayeeAvatar
                          kind={row.kind}
                          id={row.id}
                          name={row.name}
                          avatarUpdatedAt={row.avatarUpdatedAt}
                        />
                        <div className='flex min-w-0 flex-col pl-1'>
                          <span className='flex min-w-0 items-center gap-2 font-medium'>
                            <span>{row.name}</span>
                            {row.kind === 'contact' ? (
                              <Badge variant='outline'>External</Badge>
                            ) : null}
                          </span>
                          <span className='text-muted-foreground text-xs tabular-nums'>
                            {row.secondary}
                          </span>
                        </div>
                      </div>
                    </TableCell>
                    {columns.map(column => (
                      <TableCell key={column} className={MONEY_CELL}>
                        <Amount value={row[column]} />
                      </TableCell>
                    ))}
                    <TableCell className={cn(MONEY_CELL, 'pr-5 font-semibold')}>
                      {formatCurrency(row.total)}
                    </TableCell>
                  </TableRow>
                  {isOpen
                    ? row.details.map((line, index) => (
                        <TableRow
                          key={`${line.column}:${index}`}
                          className={cn(
                            'text-muted-foreground text-sm',
                            index % 2 === 0
                              ? 'bg-muted/45 hover:bg-muted/45'
                              : 'bg-muted/30 hover:bg-muted/30',
                            index < row.details.length - 1 && 'border-b-0'
                          )}
                        >
                          <TableCell
                            className={cn(
                              DETAIL_CELL,
                              'pl-23 whitespace-normal'
                            )}
                          >
                            {line.label}
                          </TableCell>
                          {columns.map(column => (
                            <TableCell
                              key={column}
                              className={cn(DETAIL_CELL, MONEY_CELL)}
                            >
                              {column === line.column
                                ? formatCurrency(line.amount)
                                : null}
                            </TableCell>
                          ))}
                          <TableCell className={cn(DETAIL_CELL, 'pr-5')} />
                        </TableRow>
                      ))
                    : null}
                </Fragment>
              )
            })}
          </TableBody>
          <TableFooter>
            <TableRow className='hover:bg-transparent'>
              <TableCell className='pl-12 font-medium'>Total</TableCell>
              {columns.map(column => (
                <TableCell
                  key={column}
                  className={cn(MONEY_CELL, 'font-medium')}
                >
                  {formatCurrency(table.totals[column])}
                </TableCell>
              ))}
              <TableCell className={cn(MONEY_CELL, 'pr-5 font-semibold')}>
                {formatCurrency(table.totals.total)}
              </TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      )}
    </PagePanel>
  )
}
