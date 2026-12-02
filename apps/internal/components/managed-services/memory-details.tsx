'use client'

import { formatCalendarDate } from '@placetostand/ui/dates'
import { Separator } from '@placetostand/ui/separator'

import { FindingRecordRow } from '@/components/managed-services/ms-record-rows'
import { SheetRecordList } from '@/components/sheets/sheet-record-row'
import { SheetSection } from '@/components/sheets/sheet-section'
import { MS_MEMORY_KIND_LABELS } from '@/lib/managed-services/memory-form'
import type { MsMemoryDetail } from '@/lib/managed-services/types'

import { MS_KV_GRID, MsKv } from './ms-parts'

/** A saved memory, read-only (editing comes later). */
export function MemoryDetails({ memory }: { memory: MsMemoryDetail }) {
  const { scope } = memory
  return (
    <div className='flex-1 overflow-y-auto'>
      <div className='flex flex-col gap-6 px-6 pt-6 pb-8'>
        <SheetSection>
          <p className='text-sm whitespace-pre-wrap'>{memory.body}</p>
          <dl className={MS_KV_GRID}>
            <MsKv label='Contract' value={memory.contractName} />
            <MsKv label='Kind' value={MS_MEMORY_KIND_LABELS[memory.kind]} />
            <MsKv label='Added by' value={memory.createdBy} />
            <MsKv label='Added' value={formatCalendarDate(memory.createdAt)} />
            <MsKv label='Pinned to code' value={memory.pinned ? 'Yes' : 'No'} />
          </dl>
        </SheetSection>
        <Separator />
        <SheetSection title='Applies to'>
          <dl className={MS_KV_GRID}>
            <MsKv
              label='Repo'
              value={
                scope.repo ? (
                  <code className='text-xs'>{scope.repo}</code>
                ) : (
                  'Any'
                )
              }
            />
            <MsKv
              label='Path'
              value={
                scope.path ? (
                  <code className='text-xs'>{scope.path}</code>
                ) : (
                  'Any'
                )
              }
            />
          </dl>
          {memory.finding ? (
            <SheetRecordList>
              <FindingRecordRow finding={memory.finding} />
            </SheetRecordList>
          ) : null}
        </SheetSection>
      </div>
    </div>
  )
}
