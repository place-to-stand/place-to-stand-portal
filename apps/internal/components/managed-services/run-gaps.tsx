import { ExternalLink, Info, TriangleAlert } from 'lucide-react'

import {
  Alert,
  AlertContent,
  AlertDescription,
  AlertTitle,
} from '@placetostand/ui/alert'
import { Badge } from '@placetostand/ui/badge'

import { MS_SERVICE_STATE_LABELS } from '@/lib/managed-services/run-health'
import type { MsRunDetail } from '@/lib/managed-services/types'

/**
 * What a run couldn't check, at the top of its report: the parts that didn't
 * finish, and the services whose own status pages reported a problem when it
 * ran. A check that didn't run must never read like a clean one.
 */
export function RunGaps({ run }: { run: MsRunDetail }) {
  const troubled = run.services.filter(
    s => s.state === 'degraded' || s.state === 'outage'
  )
  if (!run.incomplete.length && !troubled.length) return null
  const keptOpen = run.incomplete.filter(x => x.keepsOpen).map(x => x.label)

  return (
    <div className='flex flex-col gap-3'>
      {run.incomplete.length ? (
        <Alert variant='warning'>
          <TriangleAlert />
          <AlertContent>
            <AlertTitle>
              {run.incomplete.length === 1
                ? '1 check didn’t finish'
                : `${run.incomplete.length} checks didn’t finish`}
            </AlertTitle>
            <AlertDescription>
              <ul className='mt-1 flex flex-col gap-2'>
                {run.incomplete.map(x => (
                  <li
                    key={`${x.area}:${x.part}`}
                    className='flex flex-col gap-1 rounded-md border px-3 py-2.5'
                  >
                    <span className='flex flex-wrap items-center gap-x-2 gap-y-1'>
                      <span className='font-medium'>{x.label}</span>
                      <Badge variant='outline'>
                        {x.partial ? 'Partial' : 'Didn’t run'}
                      </Badge>
                      <span>{x.reason}</span>
                    </span>
                    {x.skipped.length ? (
                      <span className='text-xs'>
                        Skipped: {x.skipped.join(', ')}
                      </span>
                    ) : null}
                    {x.detail ? (
                      <code className='font-mono text-xs break-words opacity-80'>
                        {x.detail}
                      </code>
                    ) : null}
                  </li>
                ))}
              </ul>
              {keptOpen.length ? (
                <p className='mt-2 text-xs'>
                  {keptOpen.length === run.incomplete.length
                    ? 'Earlier findings from these stay open.'
                    : `Earlier findings stay open for: ${keptOpen.join(', ')}.`}
                </p>
              ) : null}
            </AlertDescription>
          </AlertContent>
        </Alert>
      ) : null}
      {troubled.length ? (
        <Alert>
          <Info />
          <AlertContent>
            <AlertTitle>
              {troubled.map(s => s.service).join(' and ')}{' '}
              {troubled.length === 1 ? 'was' : 'were'} having problems when this
              ran
            </AlertTitle>
            <AlertDescription>
              <ul className='flex flex-col gap-1'>
                {troubled.map(s => (
                  <li key={s.service}>
                    <span className='font-medium'>
                      {s.service}: {MS_SERVICE_STATE_LABELS[s.state]}
                    </span>
                    {s.issues.length ? `, ${s.issues.join('; ')}` : ''}
                    {s.url ? (
                      <>
                        {' '}
                        <a
                          href={s.url}
                          target='_blank'
                          rel='noopener noreferrer'
                          className='inline-flex items-center gap-1 underline underline-offset-4'
                        >
                          Status page
                          <ExternalLink className='size-3' aria-hidden />
                        </a>
                      </>
                    ) : null}
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </AlertContent>
        </Alert>
      ) : null}
    </div>
  )
}
