'use client'

import Link from 'next/link'
import { ExternalLink } from 'lucide-react'

import { Separator } from '@placetostand/ui/separator'
import { SheetFact, SheetFacts } from '@/components/sheets/read-only-sheet'
import { SheetSection } from '@/components/sheets/sheet-section'
import type { FeedbackReportRecord } from '@/lib/feedback/types'
import { describeUserAgent } from '@/lib/feedback/user-agent'
import { projectTasksHref } from '@/lib/sheets/hrefs'

/** The report's facts: project, client, reporter and page. */
export function FeedbackReportFacts({
  shown,
}: {
  shown: FeedbackReportRecord
}) {
  const projectHref = projectTasksHref(shown)

  return (
    <SheetFacts>
      <SheetFact
        label='Project'
        value={
          projectHref ? (
            <Link href={projectHref} className='text-primary hover:underline'>
              {shown.projectName}
            </Link>
          ) : (
            shown.projectName
          )
        }
      />
      <SheetFact label='Client' value={shown.clientName} />
      <SheetFact
        label='From'
        value={
          shown.reporterName || shown.reporterEmail ? (
            <span className='flex flex-col'>
              {shown.reporterName ? <span>{shown.reporterName}</span> : null}
              {shown.reporterEmail ? (
                <a
                  href={`mailto:${shown.reporterEmail}`}
                  className='text-primary hover:underline'
                >
                  {shown.reporterEmail}
                </a>
              ) : null}
            </span>
          ) : (
            'Anonymous'
          )
        }
      />
      <SheetFact
        label='Page'
        wide
        value={
          shown.pageUrl ? (
            <a
              href={shown.pageUrl}
              target='_blank'
              rel='noopener noreferrer'
              className='text-primary inline-flex items-center gap-1 hover:underline'
            >
              <span className='break-all'>
                {shown.pageTitle || shown.pageUrl}
              </span>
              <ExternalLink className='size-3 shrink-0' />
            </a>
          ) : null
        }
      />
    </SheetFacts>
  )
}

/** What the reporter saw, first: most reports are read from the picture. */
export function FeedbackReportScreenshot({
  shown,
}: {
  shown: FeedbackReportRecord
}) {
  if (!shown.screenshotPath) return null
  return (
    <a
      href={`/api/storage/feedback-screenshot/${shown.id}`}
      target='_blank'
      rel='noopener noreferrer'
      className='bg-muted/50 block overflow-hidden rounded-md border'
    >
      {/* oxlint-disable-next-line next-js/no-img-element -- a private, signed-in image route; next/image can't optimise it */}
      <img
        src={`/api/storage/feedback-screenshot/${shown.id}`}
        alt='What the reporter saw'
        className='h-auto w-full'
      />
    </a>
  )
}

/** The reporter's browser session. */
export function FeedbackReportSession({
  shown,
}: {
  shown: FeedbackReportRecord
}) {
  return (
    <>
      <Separator />
      <SheetSection title='Session'>
        <SheetFacts>
          <SheetFact
            label='Browser'
            value={
              shown.userAgent ? (
                <span title={shown.userAgent}>
                  {describeUserAgent(shown.userAgent) ?? shown.userAgent}
                </span>
              ) : null
            }
          />
          <SheetFact
            label='Screen'
            value={shown.viewport?.replace('x', ' × ')}
          />
          <SheetFact label='Website' value={shown.origin} />
          <SheetFact label='Language' value={shown.language} />
          <SheetFact label='Time zone' value={shown.timezone} />
        </SheetFacts>
        {shown.posthogReplayUrl ? (
          <a
            href={shown.posthogReplayUrl}
            target='_blank'
            rel='noopener noreferrer'
            className='text-primary inline-flex w-fit items-center gap-1 text-sm hover:underline'
          >
            Watch session replay
            <ExternalLink className='size-3' />
          </a>
        ) : null}
      </SheetSection>
    </>
  )
}
