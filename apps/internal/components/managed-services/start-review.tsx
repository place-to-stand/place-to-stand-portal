'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'

import { Button } from '@placetostand/ui/button'

import { startReportReview } from '@/app/(dashboard)/managed-services/actions/start-review'
import { useToast } from '@/components/ui/use-toast'
import { emitSheetRecordSaved } from '@/lib/sheets/record-saved'

/**
 * A New report's line: nobody has picked it up yet. Start review moves it
 * to In review; deciding any finding does the same.
 */
export function StartReview({ runId }: { runId: string }) {
  const router = useRouter()
  const { toast } = useToast()
  const [pending, startTransition] = useTransition()

  const start = () =>
    startTransition(async () => {
      const result = await startReportReview({ runId })
      if (result.error) {
        toast({
          title: 'Unable to start review',
          description: result.error,
          variant: 'destructive',
        })
        return
      }
      emitSheetRecordSaved('run', runId)
      router.refresh()
    })

  return (
    <div className='flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2'>
      <p className='text-muted-foreground text-sm'>
        New: nobody has started reviewing this report.
      </p>
      <Button
        type='button'
        size='sm'
        variant='outline'
        onClick={start}
        disabled={pending}
      >
        {pending ? 'Starting…' : 'Start review'}
      </Button>
    </div>
  )
}
