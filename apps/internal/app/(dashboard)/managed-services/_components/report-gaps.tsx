import { TriangleAlert } from 'lucide-react'

import { EmptyValue } from '@/components/table/empty-value'
import type { MsIncomplete } from '@/lib/managed-services/run-health'

/**
 * A report's gaps in the reports table: how many checks didn't finish, with
 * their names on hover. None reads as empty, so a gap is what stands out.
 */
export function ReportGaps({ gaps }: { gaps: MsIncomplete[] }) {
  if (!gaps.length) return <EmptyValue />
  const names = gaps
    .map(
      g => `${g.label}: ${g.partial ? 'partial' : 'didn’t run'} (${g.reason})`
    )
    .join('\n')
  return (
    <span
      className='text-warning inline-flex items-center gap-1 font-medium tabular-nums'
      title={names}
    >
      <TriangleAlert className='size-3.5' aria-hidden />
      {gaps.length}
      <span className='sr-only'>
        {gaps.length === 1 ? ' check didn’t finish' : ' checks didn’t finish'}
      </span>
    </span>
  )
}
