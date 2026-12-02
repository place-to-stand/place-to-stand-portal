'use client'

import { useTransition } from 'react'
import Link from 'next/link'
import { CircleCheck, CircleDashed } from 'lucide-react'

import { Button } from '@placetostand/ui/button'
import { formatCalendarDate } from '@placetostand/ui/dates'

import { useToast } from '@/components/ui/use-toast'
import { MS_TIMESTAMP_STYLE } from '@/lib/managed-services/constants'
import {
  msCanActivate,
  msSetupSteps,
  type MsContractSetup,
} from '@/lib/managed-services/setup'

import {
  activateManagedContract,
  markContractBaseline,
} from '../actions/contracts'

/**
 * Setup's checklist: projects, services, schedule and a reviewed baseline
 * report, then Activate, which starts the schedules.
 */
export function SetupChecklist({
  setup,
  basePath,
}: {
  setup: MsContractSetup
  basePath: string
}) {
  const { toast } = useToast()
  const [pending, startTransition] = useTransition()
  const steps = msSetupSteps(setup)
  const report = setup.latestReport

  const act = (run: () => Promise<{ error?: string }>, success: string) =>
    startTransition(async () => {
      const result = await run()
      if (result.error) {
        toast({
          title: 'Something went wrong',
          description: result.error,
          variant: 'destructive',
        })
        return
      }
      toast({ title: success })
    })

  if (setup.activatedAt) {
    return (
      <section className='flex items-center gap-2 rounded-lg border p-4 text-sm'>
        <CircleCheck className='text-success size-4' aria-hidden />
        Active since {formatCalendarDate(setup.activatedAt, MS_TIMESTAMP_STYLE)}
        . Its schedules run.
      </section>
    )
  }

  return (
    <section className='space-y-3 rounded-lg border p-4'>
      <div>
        <h2 className='text-sm font-medium'>Setting up</h2>
        <p className='text-muted-foreground text-xs'>
          Schedules start once it’s activated. Manual runs work now.
        </p>
      </div>
      <ol className='space-y-2'>
        {steps.map(step => (
          <li key={step.key} className='flex items-start gap-2 text-sm'>
            {step.done ? (
              <CircleCheck
                className='text-success mt-0.5 size-4 shrink-0'
                aria-label='Done'
              />
            ) : (
              <CircleDashed
                className='text-muted-foreground mt-0.5 size-4 shrink-0'
                aria-label='To do'
              />
            )}
            <div className='min-w-0 flex-1'>
              <p>{step.label}</p>
              {step.todo ? (
                <p className='text-muted-foreground text-xs'>{step.todo}</p>
              ) : null}
              {step.key === 'baseline' &&
              !step.done &&
              report?.status === 'COMPLETED' ? (
                <div className='mt-1.5 flex flex-wrap gap-2'>
                  <Button asChild size='sm' variant='outline'>
                    <Link href={`${basePath}/findings`}>Triage findings</Link>
                  </Button>
                  <Button
                    size='sm'
                    variant='outline'
                    disabled={pending}
                    onClick={() =>
                      act(
                        () =>
                          markContractBaseline({
                            contractId: setup.contractId,
                            runId: report.id,
                          }),
                        'Baseline marked reviewed'
                      )
                    }
                  >
                    Mark report of{' '}
                    {formatCalendarDate(
                      report.completedAt ?? '',
                      MS_TIMESTAMP_STYLE
                    )}{' '}
                    reviewed
                  </Button>
                </div>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
      <Button
        disabled={pending || !msCanActivate(setup)}
        onClick={() =>
          act(
            () => activateManagedContract({ contractId: setup.contractId }),
            'Contract activated'
          )
        }
      >
        Activate
      </Button>
    </section>
  )
}
