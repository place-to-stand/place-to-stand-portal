import { z } from 'zod'

import { escapeHtml } from '@/lib/cli/markdown'

import { MS_AREA_LABELS, msFindingArea } from './areas'
import { msFindingRef } from './constants'
import { MS_SOURCE_LABELS, msSourceLabel } from './run-areas'
import type { MsApp, MsFindingDetail, MsFoundIn } from './types'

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
 * A project's dashboard link as saved when it was linked to the project
 * (`buildVercelProjectUrl`, `buildSupabaseProjectUrl`). A Vercel link saved
 * without a team or user is bare https://vercel.com, which isn't the project,
 * so it doesn't count.
 */
const dashboardUrl = (url: string | undefined) => {
  if (!url) return undefined
  try {
    const { protocol, pathname } = new URL(url)
    return protocol === 'https:' && pathname.length > 1 ? url : undefined
  } catch {
    return undefined
  }
}

const GITHUB_REPO = /^[\w.-]+\/[\w.-]+$/

/**
 * Where a finding was found, from the same key: the repo ("owner/repo") for
 * code scans and GitHub activity, else the service and its project name
 * ("Supabase: place-to-stand"). Links to the repo on GitHub or the project's
 * Vercel or Supabase dashboard when we have it; PostHog stays text. Null when
 * the key names neither, or a Supabase ref no app on the contract has.
 */
export function findingFoundIn(apps: MsApp[], key: string): MsFoundIn | null {
  const [service = '', entity = ''] = key.split(':')
  if (!entity) return null
  if (service === 'scan' && entity.startsWith('supabase-')) {
    const ref = entity.slice('supabase-'.length)
    const project = apps.flatMap(a => a.supabase).find(s => s.ref === ref)
    return project
      ? {
          label: `${MS_SOURCE_LABELS.supabase}: ${project.name}`,
          href: dashboardUrl(project.url),
        }
      : null
  }
  if (service === 'scan' || service === 'status') {
    if (!entity.includes('/')) return null
    return GITHUB_REPO.test(entity)
      ? { label: entity, href: `https://github.com/${entity}` }
      : { label: entity }
  }
  if (service !== 'vercel' && service !== 'supabase' && service !== 'posthog')
    return null
  const project = apps
    .flatMap((a): { name: string; url?: string }[] => a[service])
    .find(p => slug(p.name) === entity)
  return {
    label: `${MS_SOURCE_LABELS[service]}: ${project?.name ?? entity}`,
    href: dashboardUrl(project?.url),
  }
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

/**
 * One task for several findings on a project (Make tasks, One task per
 * project): "Fix 3 findings: #15 …, #17 …", and a section per finding with
 * its evidence, suggested fix and link. One finding gets its own draft.
 */
export function findingsTaskDraft(
  findings: (Parameters<typeof findingTaskDraft>[0] & { path: string })[]
): { title: string; description: string } {
  if (findings.length === 1) {
    return findingTaskDraft(findings[0], findings[0].path)
  }
  const named = `Fix ${findings.length} findings: ${findings
    .map(f => `${msFindingRef(f.number)} ${f.title}`)
    .join(', ')}`
  const title =
    named.length > TITLE_MAX
      ? `${named.slice(0, TITLE_MAX - 1).trimEnd()}…`
      : named
  const sections = findings.map(f => {
    const meta = [
      `Severity: ${escapeHtml(f.severity.replace('_', ' '))}`,
      `Area: ${MS_AREA_LABELS[msFindingArea(f)]}`,
      `Source: ${msSourceLabel(f.key)}`,
    ].join(' · ')
    return [
      `<h2>${msFindingRef(f.number)} ${escapeHtml(f.title)}</h2>`,
      `<p>${meta}</p>`,
      '<h3>Evidence</h3>',
      paragraphs(f.evidence),
      ...(f.suggestedFix
        ? ['<h3>Suggested fix</h3>', paragraphs(f.suggestedFix)]
        : []),
      `<p><a href="${escapeHtml(f.path)}">Open the finding</a></p>`,
    ].join('')
  })
  return {
    title,
    description: [
      `<p>${findings.length} findings, one task. Close each finding with the PR once it's done.</p>`,
      ...sections,
    ].join(''),
  }
}

/**
 * Where the bulk bar's Make tasks puts a finding's task: the project it is
 * about. A finding that already has a task, or whose project can't be told
 * (the sheet asks the person), is skipped with the reason.
 */
export function bulkTaskProject(finding: {
  task: unknown
  suggestedProjectId: string | null
  projects: { id: string }[]
}): { projectId: string } | { error: string } {
  if (finding.task) return { error: 'It is already a task.' }
  const projectId = finding.suggestedProjectId
  if (!projectId || !finding.projects.some(p => p.id === projectId)) {
    return { error: 'Open it to pick the project for its task.' }
  }
  return { projectId }
}

/**
 * What a person may set on a finding's task (Turn into task, Make tasks):
 * who gets it and when it's due, both optional. The due date is a calendar
 * day (`YYYY-MM-DD`, what the task sheet's date picker gives); empty is none.
 */
export const findingTaskOptionsSchema = z.object({
  assigneeId: z.uuid().nullable().optional(),
  dueOn: z
    .string()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Pick a due date.')
    .nullable()
    .optional(),
})

export type FindingTaskOptions = z.infer<typeof findingTaskOptionsSchema>

/**
 * The task save's fields for those options: the one assignee picked or
 * nobody, the due date or none (the defaults). The task save checks the
 * assignee can take a task on the project.
 */
export const findingTaskFields = ({
  assigneeId,
  dueOn,
}: FindingTaskOptions) => ({
  assigneeIds: assigneeId ? [assigneeId] : [],
  dueOn: dueOn || null,
})
