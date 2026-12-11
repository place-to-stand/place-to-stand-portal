import { TriangleAlert } from 'lucide-react'

import { EmptyValue } from '@/components/table/empty-value'

/**
 * A report's gaps in the reports table: how many checks or review batches
 * didn't finish, with their names on hover. None reads as empty, so a gap is what stands out.
 */
export function ReportGaps({
  gaps,
}: {
  gaps: { label: string; reason: string }[]
}) {
  if (!gaps.length) return <EmptyValue />
  const names = gaps.map(g => `${g.label}: ${g.reason}`).join('\n')
  return (
    <span
      className='text-warning inline-flex items-center gap-1 font-medium tabular-nums'
      title={names}
    >
      <TriangleAlert className='size-3.5' aria-hidden />
      {gaps.length}
      <span className='sr-only'>{gaps.length === 1 ? ' gap' : ' gaps'}</span>
    </span>
  )
}

/** The Gaps column's ? : about the run's health, not its findings. */
export const GAPS_HELP = {
  label: 'Gaps',
  content: (
    <p>
      How the run went, not what it found: checks that didn’t finish and code it
      couldn’t review.
    </p>
  ),
}
