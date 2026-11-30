'use client'

import { useEffect, useState } from 'react'
import { CircleX, Globe, SquareTerminal, TriangleAlert } from 'lucide-react'

import { Separator } from '@placetostand/ui/separator'
import { SheetSection } from '@/components/sheets/sheet-section'
import {
  summarizeConsoleLog,
  type ConsoleLevel,
  type ConsoleLogEntry,
} from '@/lib/feedback/console-log'
import type { FeedbackReportRecord } from '@/lib/feedback/types'
import { getJson } from '@/lib/http/get-json'
import { cn } from '@/lib/utils'

const LEVELS: Record<
  ConsoleLevel,
  { icon: typeof CircleX; label: string; className: string }
> = {
  error: { icon: CircleX, label: 'Error', className: 'text-destructive' },
  warn: { icon: TriangleAlert, label: 'Warning', className: 'text-warning' },
  request: {
    icon: Globe,
    label: 'Failed request',
    className: 'text-muted-foreground',
  },
}

type Loaded =
  | { id: string; entries: ConsoleLogEntry[] }
  | { id: string; error: string }

function ConsoleLine({ entry }: { entry: ConsoleLogEntry }) {
  const level = LEVELS[entry.level]
  const Icon = level.icon
  return (
    <li className='flex gap-2 py-2'>
      <Icon
        className={cn('mt-0.5 size-4 shrink-0', level.className)}
        aria-label={level.label}
      />
      <div className='min-w-0 flex-1'>
        <p className='font-mono text-sm break-words whitespace-pre-wrap'>
          {entry.message}
          {entry.count > 1 ? (
            <span className='text-muted-foreground ml-2'>×{entry.count}</span>
          ) : null}
        </p>
        {entry.stack ? (
          <details className='mt-1'>
            <summary className='text-muted-foreground cursor-pointer text-sm'>
              Stack
            </summary>
            <pre className='bg-muted/50 mt-1 overflow-x-auto rounded-md p-2 font-mono text-xs'>
              {entry.stack}
            </pre>
          </details>
        ) : null}
      </div>
    </li>
  )
}

/**
 * What went wrong on the reporter's page before they sent a bug: console
 * errors and warnings and failed requests, oldest first. Loaded when the
 * sheet opens, since the list leaves them out.
 */
export function FeedbackReportConsole({
  shown,
}: {
  shown: FeedbackReportRecord
}) {
  const { errors, warnings, requests } = shown.consoleCounts
  const any = errors + warnings + requests > 0
  const [loaded, setLoaded] = useState<Loaded | null>(null)

  useEffect(() => {
    if (!any) return
    let cancelled = false
    getJson<ConsoleLogEntry[]>(`/api/feedback-reports/${shown.id}/console`)
      .then(entries => {
        if (!cancelled) setLoaded({ id: shown.id, entries })
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoaded({
            id: shown.id,
            error:
              error instanceof Error ? error.message : 'Could not load it.',
          })
        }
      })
    return () => {
      cancelled = true
    }
  }, [any, shown.id])

  if (!any) return null
  const current = loaded?.id === shown.id ? loaded : null
  const summary =
    current && 'entries' in current
      ? summarizeConsoleLog(current.entries)
      : null

  return (
    <>
      <Separator />
      <SheetSection
        title='Console'
        icon={SquareTerminal}
        description={
          summary ??
          [
            errors && `${errors} ${errors === 1 ? 'error' : 'errors'}`,
            warnings &&
              `${warnings} ${warnings === 1 ? 'warning' : 'warnings'}`,
            requests &&
              `${requests} failed ${requests === 1 ? 'request' : 'requests'}`,
          ]
            .filter(Boolean)
            .join(', ')
        }
      >
        {!current ? (
          <p className='text-muted-foreground text-sm'>Loading…</p>
        ) : 'error' in current ? (
          <p className='text-destructive text-sm'>{current.error}</p>
        ) : (
          <ul className='divide-y'>
            {current.entries.map((entry, index) => (
              <ConsoleLine key={index} entry={entry} />
            ))}
          </ul>
        )}
      </SheetSection>
    </>
  )
}
