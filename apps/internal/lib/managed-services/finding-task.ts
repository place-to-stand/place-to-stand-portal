import { escapeHtml } from '@/lib/cli/markdown'

import { MS_AREA_LABELS, msFindingArea } from './areas'
import { MS_RUN_KIND_LABELS } from './constants'
import type { MsApp, MsFindingDetail } from './types'

/** Turning a finding into a task: which project it goes on, and what it says. */

const TITLE_MAX = 120

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

/**
 * The contract project a finding is about, from the repo or service project
 * in its key (`scan:owner/repo:…`, `vercel:<project>:…`,
 * `scan:supabase-<ref>:…`). A contract with one project gets that one. Null
 * when it can't tell; the person picks.
 */
export function findingProjectId(apps: MsApp[], key: string): string | null {
  const [service = '', entity = ''] = key.split(':')
  const hit = apps.find(a => {
    if (service === 'scan' && entity.startsWith('supabase-'))
      return a.supabase.some(s => s.ref === entity.slice('supabase-'.length))
    if (service === 'scan' || service === 'status')
      return a.repos.includes(entity)
    if (service === 'vercel') return a.vercel.some(v => slug(v.name) === entity)
    if (service === 'supabase')
      return a.supabase.some(s => slug(s.name) === entity)
    if (service === 'posthog')
      return a.posthog.some(p => slug(p.name) === entity)
    return false
  })
  return hit?.projectId ?? (apps.length === 1 ? apps[0].projectId : null)
}

const paragraphs = (text: string) =>
  text
    .split(/\n{2,}/)
    .map(block => block.trim())
    .filter(Boolean)
    .map(
      block =>
        `<p>${block
          .split('\n')
          .map(line => escapeHtml(line))
          .join('<br>')}</p>`
    )
    .join('')

/**
 * The task a finding becomes: its title, and a description with the
 * evidence, the suggested fix and a link back to the finding. The
 * description is the task editor's HTML, so everything the runner wrote is
 * escaped.
 */
export function findingTaskDraft(
  finding: Pick<
    MsFindingDetail,
    'title' | 'severity' | 'job' | 'area' | 'key' | 'evidence' | 'suggestedFix'
  >,
  findingPath: string
): { title: string; description: string } {
  const title =
    finding.title.length > TITLE_MAX
      ? `${finding.title.slice(0, TITLE_MAX - 1).trimEnd()}…`
      : finding.title
  const meta = [
    `Severity: ${escapeHtml(finding.severity.replace('_', ' '))}`,
    `Area: ${MS_AREA_LABELS[msFindingArea(finding)]}`,
    `Found by: ${MS_RUN_KIND_LABELS[finding.job]}`,
  ].join(' · ')
  const description = [
    `<p>${meta}</p>`,
    '<h3>Evidence</h3>',
    paragraphs(finding.evidence),
    ...(finding.suggestedFix
      ? ['<h3>Suggested fix</h3>', paragraphs(finding.suggestedFix)]
      : []),
    `<p><a href="${escapeHtml(findingPath)}">Open the finding</a>. Close it with the PR once this is done.</p>`,
  ].join('')
  return { title, description }
}
