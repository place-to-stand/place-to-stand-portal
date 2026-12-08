import { escapeHtml } from '@/lib/cli/markdown'

import { MS_AREA_LABELS, msFindingArea } from './areas'
import { msFindingRef } from './constants'
import { MS_SOURCE_LABELS, msSourceLabel } from './run-areas'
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

/**
 * Where a finding was found, from the same key: the repo ("owner/repo") for
 * code scans and GitHub activity, else the service and its project name
 * ("Supabase: place-to-stand"). Null when the key names neither, or a
 * Supabase ref no app on the contract has.
 */
export function findingFoundIn(apps: MsApp[], key: string): string | null {
  const [service = '', entity = ''] = key.split(':')
  if (!entity) return null
  if (service === 'scan' && entity.startsWith('supabase-')) {
    const ref = entity.slice('supabase-'.length)
    const name = apps.flatMap(a => a.supabase).find(s => s.ref === ref)?.name
    return name ? `${MS_SOURCE_LABELS.supabase}: ${name}` : null
  }
  if (service === 'scan' || service === 'status')
    return entity.includes('/') ? entity : null
  if (service !== 'vercel' && service !== 'supabase' && service !== 'posthog')
    return null
  const name = apps
    .flatMap((a): { name: string }[] => a[service])
    .find(p => slug(p.name) === entity)?.name
  return `${MS_SOURCE_LABELS[service]}: ${name ?? entity}`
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
    | 'number'
    | 'title'
    | 'severity'
    | 'job'
    | 'area'
    | 'key'
    | 'evidence'
    | 'suggestedFix'
  >,
  findingPath: string
): { title: string; description: string } {
  const named = `${msFindingRef(finding.number)} ${finding.title}`
  const title =
    named.length > TITLE_MAX
      ? `${named.slice(0, TITLE_MAX - 1).trimEnd()}…`
      : named
  const meta = [
    `Finding ${msFindingRef(finding.number)}`,
    `Severity: ${escapeHtml(finding.severity.replace('_', ' '))}`,
    `Area: ${MS_AREA_LABELS[msFindingArea(finding)]}`,
    `Source: ${msSourceLabel(finding.key)}`,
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
