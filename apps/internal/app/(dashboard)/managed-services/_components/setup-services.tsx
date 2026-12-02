'use client'

import { useState, useTransition } from 'react'

import { Badge } from '@placetostand/ui/badge'
import { BADGE_TINTS } from '@placetostand/ui/badge-tints'
import { Button } from '@placetostand/ui/button'
import { formatCalendarDate } from '@placetostand/ui/dates'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@placetostand/ui/select'

import { useToast } from '@/components/ui/use-toast'
import { MS_TIMESTAMP_STYLE } from '@/lib/managed-services/constants'
import {
  MS_SERVICE_VALUES,
  MS_SERVICES,
  type MsService,
} from '@/lib/managed-services/services'
import {
  msNeededServices,
  msServiceState,
  msTokenDue,
  msTokenReplaceBy,
  type MsContractSetup,
  type MsReviewPolicy,
  type MsServiceState,
} from '@/lib/managed-services/setup'

import { saveReviewPolicy, testServiceConnection } from '../actions/contracts'
import { ServiceTokenDialog } from './service-token-dialog'

function StateBadge({ state }: { state: MsServiceState }) {
  switch (state) {
    case 'connected':
      return (
        <Badge variant='outline' className={BADGE_TINTS.emerald}>
          Connected
        </Badge>
      )
    case 'failing':
      return <Badge variant='destructive'>Failing</Badge>
    case 'untested':
      return (
        <Badge variant='outline' className={BADGE_TINTS.amber}>
          Not tested
        </Badge>
      )
    case 'missing':
      return (
        <Badge variant='outline' className={BADGE_TINTS.amber}>
          Missing
        </Badge>
      )
    case 'unused':
      return <Badge variant='secondary'>Not needed</Badge>
  }
}

/** A token near or past its replace-by date (tokens live 90 days). */
function ReplaceBadge({ savedAt }: { savedAt: string }) {
  const due = msTokenDue(savedAt)
  if (due === 'ok') return null
  return due === 'due' ? (
    <Badge variant='destructive'>Replace now</Badge>
  ) : (
    <Badge variant='outline' className={BADGE_TINTS.amber}>
      Replace soon
    </Badge>
  )
}

const POLICY_LABELS: Record<MsReviewPolicy, string> = {
  required: 'Required: an unapproved merge is a finding',
  not_required: 'Not required: solo workflow',
}

/** The contract's services: one token each, tested, plus the review policy. */
export function SetupServices({ setup }: { setup: MsContractSetup }) {
  const { toast } = useToast()
  const [editing, setEditing] = useState<MsService | null>(null)
  const [pending, startTransition] = useTransition()
  const needed = msNeededServices(setup.apps)
  const byService = new Map(setup.connections.map(c => [c.service, c]))

  const test = (service: MsService) =>
    startTransition(async () => {
      const result = await testServiceConnection({
        contractId: setup.contractId,
        service,
      })
      const failed = result.error ?? result.testError
      toast(
        failed
          ? {
              title: `${MS_SERVICES[service].label} test failed`,
              description: failed,
              variant: 'destructive',
            }
          : { title: `${MS_SERVICES[service].label} works` }
      )
    })

  const setPolicy = (policy: string) =>
    startTransition(async () => {
      const result = await saveReviewPolicy({
        contractId: setup.contractId,
        policy,
      })
      if (result.error) {
        toast({ title: result.error, variant: 'destructive' })
      }
    })

  return (
    <section className='space-y-2'>
      <h2 className='text-sm font-medium'>Services</h2>
      <ul className='divide-y rounded-lg border'>
        {MS_SERVICE_VALUES.map(service => {
          const meta = MS_SERVICES[service]
          const connection = byService.get(service)
          const state = msServiceState(connection, needed.includes(service))
          return (
            <li
              key={service}
              className='flex flex-wrap items-center justify-between gap-3 p-3'
            >
              <div className='min-w-0 space-y-0.5'>
                <div className='flex items-center gap-2'>
                  <span className='text-sm font-medium'>{meta.label}</span>
                  <StateBadge state={state} />
                  {connection ? (
                    <ReplaceBadge savedAt={connection.tokenSavedAt} />
                  ) : null}
                </div>
                <p className='text-muted-foreground text-xs'>
                  {meta.monitors}
                  {connection
                    ? ` · Token …${connection.tokenHint}, saved ${formatCalendarDate(connection.tokenSavedAt, MS_TIMESTAMP_STYLE)} · Replace by ${formatCalendarDate(msTokenReplaceBy(connection.tokenSavedAt))}`
                    : ''}
                </p>
                {connection?.testError ? (
                  <p className='text-destructive text-xs'>
                    {connection.testError}
                  </p>
                ) : null}
              </div>
              <div className='flex gap-2'>
                {connection ? (
                  <Button
                    size='sm'
                    variant='outline'
                    disabled={pending}
                    onClick={() => test(service)}
                  >
                    Test
                  </Button>
                ) : null}
                <Button
                  size='sm'
                  variant={connection ? 'ghost' : 'outline'}
                  disabled={pending}
                  onClick={() => setEditing(service)}
                >
                  {connection ? 'Replace' : 'Connect'}
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
      <div className='flex flex-wrap items-center gap-2 pt-2 text-sm'>
        <span className='font-medium'>Pull request reviews</span>
        <Select
          value={setup.reviewPolicy}
          onValueChange={setPolicy}
          disabled={pending}
        >
          <SelectTrigger className='w-80' aria-label='Pull request reviews'>
            <SelectValue>{POLICY_LABELS[setup.reviewPolicy]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {(['required', 'not_required'] as const).map(p => (
              <SelectItem key={p} value={p}>
                {POLICY_LABELS[p]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {editing ? (
        <ServiceTokenDialog
          contractId={setup.contractId}
          service={editing}
          replacing={byService.has(editing)}
          open
          onOpenChange={next => !next && setEditing(null)}
        />
      ) : null}
    </section>
  )
}
