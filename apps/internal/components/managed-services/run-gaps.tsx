import { ExternalLink, Info, TriangleAlert } from 'lucide-react'

import {
  Alert,
  AlertContent,
  AlertDescription,
  AlertTitle,
} from '@placetostand/ui/alert'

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

  return (
    <div className='flex flex-col gap-3'>
      {run.incomplete.length ? (
        <Alert variant='warning'>
          <TriangleAlert />
          <AlertContent>
            <AlertTitle>
              {run.incomplete.length === 1
                ? 'One check didn’t finish'
                : `${run.incomplete.length} checks didn’t finish`}
            </AlertTitle>
            <AlertDescription>
              <ul className='flex flex-col gap-1'>
                {run.incomplete.map(x => (
                  <li key={`${x.area}:${x.part}`}>
                    <span className='font-medium'>{x.label}</span>{' '}
                    {x.partial ? 'only partly ran' : 'didn’t run'}: {x.reason}.
                  </li>
                ))}
              </ul>
              <p className='mt-2'>
                What these cover wasn’t checked this time. Their earlier
                findings stay open.
              </p>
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
