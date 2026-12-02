'use client'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@placetostand/ui/select'

import { MS_RUN_KIND_LABELS } from '@/lib/managed-services/constants'
import type { MsRunKind } from '@/lib/managed-services/types'

/** The full report first; single jobs after it. */
const KINDS: MsRunKind[] = [
  'full_report',
  'security_scan',
  'status',
  'log_trace',
]

export function RunKindSelect({
  id,
  value,
  onChange,
  disabled,
}: {
  id?: string
  value: MsRunKind
  onChange: (value: MsRunKind) => void
  disabled?: boolean
}) {
  return (
    <Select
      value={value}
      onValueChange={next => onChange(next as MsRunKind)}
      disabled={disabled}
    >
      <SelectTrigger id={id} className='w-full'>
        <SelectValue>{MS_RUN_KIND_LABELS[value]}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {KINDS.map(kind => (
          <SelectItem key={kind} value={kind}>
            {kind === 'full_report'
              ? 'Full report (all jobs)'
              : `${MS_RUN_KIND_LABELS[kind]} only`}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
