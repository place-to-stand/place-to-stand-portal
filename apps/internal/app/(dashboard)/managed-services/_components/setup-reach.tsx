import { formatCalendarDate } from '@placetostand/ui/dates'

import { MS_TIMESTAMP_STYLE } from '@/lib/managed-services/constants'
import { msReachLine } from '@/lib/managed-services/reach'
import type { MsContractSetup } from '@/lib/managed-services/setup'

/** What the latest completed run couldn't reach; nothing when it reached all. */
export function SetupReach({ reach }: { reach: MsContractSetup['reach'] }) {
  if (!reach.runAt || !reach.problems.length) return null
  const when = formatCalendarDate(reach.runAt, MS_TIMESTAMP_STYLE)
  return (
    <div className='space-y-1 rounded-lg border p-3'>
      <p className='text-xs font-medium'>The latest run couldn’t reach</p>
      <ul className='text-destructive space-y-0.5 text-xs'>
        {reach.problems.map(p => (
          <li key={`${p.target ?? ''}:${p.service}`}>
            {msReachLine(p)} ({when} run)
          </li>
        ))}
      </ul>
    </div>
  )
}
