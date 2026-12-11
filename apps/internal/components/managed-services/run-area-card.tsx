import { Badge } from '@placetostand/ui/badge'

import {
  MS_AREA_LABELS,
  type MsAreaSummary,
} from '@/lib/managed-services/areas'

import { MsRatingBadge } from './ms-badges'
import { MS_AREA_ICONS } from './ms-parts'

/**
 * One area's card in a report's Summary, on one line: its name, how many
 * findings it holds and its rating. The latest report counts what's still in
 * the grade (the lists below); an older report, what that run found.
 */
export function RunAreaCard({
  summary,
  open,
}: {
  summary: MsAreaSummary
  /** The latest report's findings still in the grade, for this area. */
  open: number
}) {
  const { area, rating, findings, flagged, inRun } = summary
  const Icon = MS_AREA_ICONS[area]
  const count = inRun ? open : findings + flagged
  return (
    <div className='bg-muted/40 flex items-center gap-2 rounded-lg border px-4 py-2.5'>
      <Icon className='text-muted-foreground size-4 shrink-0' aria-hidden />
      <span className='text-sm font-medium'>{MS_AREA_LABELS[area]}</span>
      <span className='text-muted-foreground text-xs tabular-nums'>
        {count} {inRun ? 'open' : count === 1 ? 'finding' : 'findings'}
      </span>
      <span className='ml-auto'>
        {rating ? (
          <MsRatingBadge rating={rating} />
        ) : (
          <Badge variant='outline'>Did not complete</Badge>
        )}
      </span>
    </div>
  )
}
