'use client'

import { useState } from 'react'
import { Repeat } from 'lucide-react'

import { Button } from '@placetostand/ui/button'

import { ToolbarActionLabel } from '@/components/layout/toolbar-action'
import type { MsSchedule } from '@/lib/managed-services/schedule-plan'

import { ScheduleDialog } from './schedule-dialog'

/** The toolbar button that adds a schedule. */
export function NewScheduleButton({
  contractId,
  schedules,
}: {
  contractId: string
  schedules: MsSchedule[]
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        size='sm'
        type='button'
        variant='outline'
        className='gap-2'
        aria-label='Schedule'
        onClick={() => setOpen(true)}
      >
        <Repeat className='h-4 w-4' />
        <ToolbarActionLabel label='Schedule' />
      </Button>
      <ScheduleDialog
        contractId={contractId}
        schedules={schedules}
        editing={null}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  )
}
