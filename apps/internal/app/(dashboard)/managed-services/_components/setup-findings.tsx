'use client'

import { useId, useState, useTransition } from 'react'

import { Button } from '@placetostand/ui/button'
import { Input } from '@placetostand/ui/input'
import { Label } from '@placetostand/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@placetostand/ui/select'

import { useToast } from '@/components/ui/use-toast'
import { MS_ACCEPTED_RISK_DAYS_MAX } from '@/lib/managed-services/constants'
import type {
  MsContractSetup,
  MsReviewPolicy,
} from '@/lib/managed-services/setup'

import { saveAcceptedRiskDays, saveReviewPolicy } from '../actions/contracts'

const POLICY_LABELS: Record<MsReviewPolicy, string> = {
  required: 'Required: an unapproved merge is a finding',
  not_required: 'Not required: solo workflow',
}

/**
 * How findings are handled: how long an accepted risk stays accepted, and
 * whether a merge without an approving review is a finding.
 */
export function SetupFindings({ setup }: { setup: MsContractSetup }) {
  const { toast } = useToast()
  const daysId = useId()
  const policyId = useId()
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
      <h2 className='text-sm font-medium'>Findings</h2>
      <div className='flex flex-col gap-4 rounded-lg border p-3'>
        <div className='flex flex-wrap items-end gap-2'>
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
        <div className='flex flex-col gap-1.5'>
          <Label htmlFor={policyId}>Pull request reviews</Label>
          <Select
            value={setup.reviewPolicy}
            onValueChange={setPolicy}
            disabled={pending}
          >
            <SelectTrigger id={policyId} className='w-80'>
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
      </div>
    </section>
  )
}
