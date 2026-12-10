import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { CONCEPT_ICONS } from '@/lib/concept-icons'
import type { MsArea } from '@/lib/managed-services/areas'
import { msFindingRef } from '@/lib/managed-services/constants'
import type { MsJob } from '@/lib/managed-services/types'
import { cn } from '@/lib/utils'
import { HelpTip } from '@/components/ui/help-tip'

/** A runner report (Markdown), styled like the task plan viewer. */
export function MsReportMarkdown({ markdown }: { markdown: string }) {
  return (
    <div className='prose prose-sm dark:prose-invert max-w-none'>
      <Markdown remarkPlugins={[remarkGfm]}>{markdown}</Markdown>
    </div>
  )
}

/** A finding's name with its number before it, muted: "#14 Title". */
export function MsFindingTitle({
  finding,
}: {
  finding: { number: number; title: string }
}) {
  return (
    <>
      <span className='text-muted-foreground me-1.5 font-normal tabular-nums'>
        {msFindingRef(finding.number)}
      </span>{' '}
      {finding.title}
    </>
  )
}

/** Label over value, as on the submission sheet. */
export function MsKv({
  label,
  value,
  wide = false,
  help,
}: {
  label: string
  value: ReactNode
  wide?: boolean
  /** A line or two (or a short list) explaining the label, behind a ?. */
  help?: ReactNode
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', wide && 'sm:col-span-2')}>
      <dt className='text-muted-foreground flex items-center gap-1 text-xs'>
        {label}
        {help ? <HelpTip label={label}>{help}</HelpTip> : null}
      </dt>
      <dd className='min-w-0 text-sm break-words'>{value ?? '—'}</dd>
    </div>
  )
}

export const MS_KV_GRID = 'grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2'

/** Label left, value right: one compact line of a side column's `<dl>`. */
export function MsRow({
  label,
  value,
  help,
}: {
  label: string
  value: ReactNode
  /** A line or two (or a short list) explaining the label, behind a ?. */
  help?: ReactNode
}) {
  return (
    <div className='flex min-w-0 items-baseline justify-between gap-4'>
      <dt className='text-muted-foreground flex shrink-0 items-center gap-1 text-sm'>
        {label}
        {help ? <HelpTip label={label}>{help}</HelpTip> : null}
      </dt>
      <dd className='min-w-0 text-right text-sm break-words tabular-nums'>
        {value ?? '—'}
      </dd>
    </div>
  )
}

/** "user_review" or "verifyModel" as words: "User review", "Verify model". */
export const msHumanize = (key: string) => {
  const words = key
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** "42s" under a minute, "3m 12s" above it. */
export function msDuration(startedAt: string, completedAt: string | null) {
  if (!completedAt) return null
  const total = Math.round(
    (new Date(completedAt).getTime() - new Date(startedAt).getTime()) / 1000
  )
  return total < 60 ? `${total}s` : `${Math.floor(total / 60)}m ${total % 60}s`
}

/** Each runner job's icon (non-entity concepts, so they stay muted). */
export const MS_JOB_ICONS: Record<MsJob, LucideIcon> = {
  status: CONCEPT_ICONS.statusJob,
  log_trace: CONCEPT_ICONS.logTraceJob,
  security_scan: CONCEPT_ICONS.securityScanJob,
}

/** Each report area's icon. */
export const MS_AREA_ICONS: Record<MsArea, LucideIcon> = {
  code: CONCEPT_ICONS.codeArea,
  intrusion: CONCEPT_ICONS.intrusionArea,
  health: CONCEPT_ICONS.logTraceJob,
}

/** One line of runner Markdown (backticks, bold) without a paragraph box. */
export function MsInlineMarkdown({
  text,
  className,
}: {
  text: string
  className?: string
}) {
  return (
    <span
      className={cn(
        'prose prose-sm dark:prose-invert prose-code:text-xs max-w-none',
        className
      )}
    >
      <Markdown components={{ p: ({ children }) => <>{children}</> }}>
        {text}
      </Markdown>
    </span>
  )
}
