'use client'

import { useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Landmark, Lock, RefreshCw, TriangleAlert } from 'lucide-react'

import { Button } from '@placetostand/ui/button'
import { RowActionButton } from '@placetostand/ui/row-action-button'
import { toast } from '@/components/ui/use-toast'
import type { ProfitShareData } from '@/lib/billing/profit-share'
import type { ProfitShareState } from '@/lib/data/reports/types'
import { cn } from '@/lib/utils'

import { addProfitShareAction } from '../actions/add-profit-share'
import { formatCurrency, formatPercent } from '@placetostand/ui/numbers'

import { formatDay, formatDeduction, formatShortDay } from './format'
import { PayeeAvatar } from './payee-avatar'
import { TreeBranch } from './tree-branch'
import { PagePanel } from '@/components/layout/page-panel'

type ProfitShareCardProps = {
  state: Exclude<ProfitShareState, { status: 'inactive' }>
  year: number
  month: number
  displayMonth: string
  lastDayLabel: string
}

function CardShell({
  total,
  children,
}: {
  total: string
  children: React.ReactNode
}) {
  return (
    <PagePanel
      aria-labelledby='profit-share-title'
      flush
      className='overflow-hidden'
    >
      <div className='flex items-center justify-between gap-4 border-b px-5 py-3.5'>
        <div className='flex min-w-0 flex-col gap-0.5'>
          <h2 id='profit-share-title' className='text-base font-semibold'>
            Profit share
          </h2>
          <p className='text-muted-foreground text-xs'>
            Mercury balance after payouts and the minimum, split evenly.
          </p>
        </div>
        <span className='shrink-0 text-base font-semibold tabular-nums'>
          {total}
        </span>
      </div>
      {children}
    </PagePanel>
  )
}

function Line({
  label,
  value,
  className,
}: {
  label: React.ReactNode
  value: string
  className?: string
}) {
  return (
    <div className={cn('flex items-center gap-3 px-5 py-2 text-sm', className)}>
      <span className='text-foreground/80 flex-1'>{label}</span>
      <span className='tabular-nums'>{value}</span>
    </div>
  )
}

/** A balance that can be negative (the credit card owes): "−$189.94". */
function formatSigned(amount: number): string {
  return amount < 0 ? formatDeduction(amount) : formatCurrency(amount)
}

/**
 * Which balance this is. Nothing for a month still running: the summary strip
 * already says "so far", and the accounts are listed right below.
 */
function balanceCaption(
  data: ProfitShareData,
  source: 'live' | 'snapshot'
): string | null {
  const day = formatShortDay(data.asOfDate)
  if (data.addedAfterCloseAt) return `End of day ${day} · added after close`
  if (source === 'snapshot') return `End of day ${day} · saved at close`
  return data.monthComplete ? `End of day ${day}` : null
}

function ReadyBody({
  data,
  source,
}: {
  data: ProfitShareData
  source: 'live' | 'snapshot'
}) {
  const router = useRouter()
  const [isRefreshing, startRefresh] = useTransition()
  const percent = Math.round(100 / Math.max(data.partners.length, 1))
  const leftAfter = data.balance - data.payouts - data.totalAmount
  const caption = balanceCaption(data, source)

  return (
    <>
      {/* Section padding tops up each section's edge rows so every divider
          sits ~24px from the nearest text centre on both sides. */}
      <div className='flex flex-col pt-2 pb-2.5'>
        <div className='flex items-center gap-3 px-5 py-2'>
          <div className='bg-muted text-foreground/80 flex size-8 shrink-0 items-center justify-center rounded-md'>
            {source === 'snapshot' ? (
              <Lock className='size-4' />
            ) : (
              <Landmark className='size-4' />
            )}
          </div>
          <div className='flex min-w-0 flex-1 flex-col'>
            <span className='text-sm font-medium'>Mercury balance</span>
            {caption ? (
              <span className='text-muted-foreground text-xs'>{caption}</span>
            ) : null}
          </div>
          {source === 'live' ? (
            <RowActionButton
              type='button'
              variant='ghost'
              className='text-muted-foreground'
              label='Refresh Mercury balance'
              disabled={isRefreshing}
              onClick={() => startRefresh(() => router.refresh())}
              icon={
                <RefreshCw className={cn(isRefreshing && 'animate-spin')} />
              }
            />
          ) : null}
          <span className='text-sm font-medium tabular-nums'>
            {formatSigned(data.balance)}
          </span>
        </div>
        {data.accounts.map((account, index) => (
          <div
            key={account.id}
            className='text-muted-foreground flex items-center gap-2 py-1 pr-5 pl-16 text-sm'
          >
            <TreeBranch
              first={index === 0}
              last={index === data.accounts.length - 1}
              rowPaddingY={4}
              reachUp={8}
            />
            <span className='flex-1'>{account.name}</span>
            <span className='tabular-nums'>
              {formatSigned(account.balance)}
            </span>
          </div>
        ))}
      </div>
      <div className='border-border/50 flex flex-col border-t py-1.5'>
        <Line
          label='Less partner payouts'
          value={formatDeduction(data.payouts)}
        />
        <Line
          label='Less minimum balance'
          value={formatDeduction(data.minimumBalance)}
        />
      </div>
      <div className='flex flex-col border-t pt-1 pb-1.5'>
        <div className='flex items-start gap-3 px-5 py-2.5 text-sm'>
          <div className='flex flex-1 flex-col'>
            <span className='font-semibold'>Available to share</span>
            {data.shortfall > 0 ? (
              <span className='text-muted-foreground text-xs tabular-nums'>
                {formatCurrency(data.shortfall)} short of the minimum
              </span>
            ) : null}
          </div>
          <span className='font-semibold tabular-nums'>
            {formatCurrency(data.available)}
          </span>
        </div>
        {data.partners.map((partner, index) => (
          <div
            key={partner.userId}
            className='flex items-center gap-3 px-5 py-1.5 text-sm'
          >
            <TreeBranch
              first={index === 0}
              last={index === data.partners.length - 1}
              rowPaddingY={6}
              reachUp={10}
            />
            <PayeeAvatar
              kind='user'
              id={partner.userId}
              name={partner.name}
              avatarUpdatedAt={partner.avatarUpdatedAt}
              size='sm'
            />
            <span className='flex-1'>{partner.name}</span>
            <span className='text-muted-foreground text-xs tabular-nums'>
              {formatPercent(percent / 100)}
            </span>
            <span className='w-28 text-right tabular-nums'>
              {formatCurrency(partner.amount)}
            </span>
          </div>
        ))}
      </div>
      <div className='bg-muted/50 text-foreground/80 flex items-center justify-between gap-3 border-t px-5 py-3 text-sm'>
        <span>Balance left after all payouts</span>
        <span className='text-foreground font-medium tabular-nums'>
          {formatCurrency(leftAfter)}
        </span>
      </div>
      {data.addedAfterCloseAt ? (
        <p className='text-muted-foreground border-t px-5 py-3 text-xs'>
          Added to the close {formatDay(data.addedAfterCloseAt)}, after the
          month was closed.
        </p>
      ) : null}
    </>
  )
}

function UnavailableBody({ message }: { message: string }) {
  const router = useRouter()
  const [isRetrying, startRetry] = useTransition()

  return (
    <div className='flex flex-col gap-3 p-5'>
      <div className='flex items-start gap-2.5'>
        <TriangleAlert className='text-destructive mt-0.5 size-4 shrink-0' />
        <div className='flex flex-col gap-0.5'>
          <span className='text-sm font-medium'>
            Unable to load Mercury balance
          </span>
          <span className='text-muted-foreground text-sm'>
            {message} Profit share can&apos;t be worked out until the balance
            loads.
          </span>
        </div>
      </div>
      <div className='flex gap-2 pl-6'>
        <Button
          type='button'
          variant='outline'
          size='sm'
          disabled={isRetrying}
          onClick={() => startRetry(() => router.refresh())}
        >
          <RefreshCw className={cn(isRetrying && 'animate-spin')} />
          Retry
        </Button>
        <Button variant='ghost' size='sm' asChild>
          <Link href='/settings/integrations'>Open integrations</Link>
        </Button>
      </div>
    </div>
  )
}

function NotSavedBody({
  year,
  month,
  displayMonth,
  lastDayLabel,
}: Omit<ProfitShareCardProps, 'state'>) {
  const [isPending, startTransition] = useTransition()

  const add = () =>
    startTransition(async () => {
      const result = await addProfitShareAction({ year, month })
      if (result.error) {
        toast({
          title: 'Unable to add profit share',
          description: result.error,
          variant: 'destructive',
        })
      } else {
        toast({ title: `Profit share added to ${displayMonth}` })
      }
    })

  return (
    <div className='flex flex-col items-start gap-3 p-5'>
      <p className='text-muted-foreground text-sm'>
        {displayMonth} was closed before profit share was tracked. Adding it
        reads the {lastDayLabel} Mercury balance and uses the payouts saved in
        this close.
      </p>
      <Button
        type='button'
        variant='outline'
        disabled={isPending}
        onClick={add}
      >
        <Landmark />
        {isPending ? 'Adding…' : `Add ${lastDayLabel} balance`}
      </Button>
    </div>
  )
}

export function ProfitShareCard(props: ProfitShareCardProps) {
  const { state } = props

  if (state.status === 'ready') {
    return (
      <CardShell total={formatCurrency(state.data.totalAmount)}>
        <ReadyBody data={state.data} source={state.source} />
      </CardShell>
    )
  }

  if (state.status === 'unavailable') {
    return (
      <CardShell total='—'>
        <UnavailableBody message={state.message} />
      </CardShell>
    )
  }

  return (
    <CardShell total='—'>
      <NotSavedBody {...props} />
    </CardShell>
  )
}
