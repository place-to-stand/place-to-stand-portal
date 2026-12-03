'use client'

import { useId, useState, useTransition } from 'react'

import { Button } from '@placetostand/ui/button'
import { Input } from '@placetostand/ui/input'
import { Label } from '@placetostand/ui/label'

import { useToast } from '@/components/ui/use-toast'
import { MS_ACCEPTED_RISK_DAYS_MAX } from '@/lib/managed-services/constants'
import type { MsContractSetup } from '@/lib/managed-services/setup'

import { saveAcceptedRiskDays } from '../actions/contracts'

/** How findings are handled: how long an accepted risk stays accepted. */
export function SetupFindings({ setup }: { setup: MsContractSetup }) {
  const { toast } = useToast()
  const daysId = useId()
  const [pending, startTransition] = useTransition()
  const [days, setDays] = useState(String(setup.acceptedRiskDays))
  const value = Number(days)
  const changed = value !== setup.acceptedRiskDays
  const valid =
    Number.isInteger(value) && value >= 1 && value <= MS_ACCEPTED_RISK_DAYS_MAX

  const save = () =>
    startTransition(async () => {
      const result = await saveAcceptedRiskDays({
        contractId: setup.contractId,
        days: value,
      })
      toast(
        result.error
          ? { title: result.error, variant: 'destructive' }
          : { title: 'Saved' }
      )
    })

  return (
    <section className='space-y-2'>
      <h2 className='text-sm font-medium'>Findings</h2>
      <div className='flex flex-wrap items-end gap-2 rounded-lg border p-3'>
        <div className='flex flex-col gap-1.5'>
          <Label htmlFor={daysId}>Accepted risk expires after</Label>
          <div className='flex items-center gap-2'>
            <Input
              id={daysId}
              type='number'
              inputMode='numeric'
              min={1}
              max={MS_ACCEPTED_RISK_DAYS_MAX}
              value={days}
              onChange={e => setDays(e.target.value)}
              className='w-24'
              disabled={pending}
            />
            <span className='text-muted-foreground text-sm'>days</span>
          </div>
        </div>
        <Button
          type='button'
          size='sm'
          variant='outline'
          disabled={pending || !changed || !valid}
          onClick={save}
        >
          {pending ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </section>
  )
}
