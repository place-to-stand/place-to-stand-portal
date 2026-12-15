import 'server-only'

import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'

import type { AppUser } from '@/lib/auth/session'
import {
  fetchContractSetup,
  fetchFindingDetail,
  fetchManagedClient,
  fetchManagedClients,
  fetchManagedFindings,
  fetchManagedRuns,
  fetchRunDetail,
} from '@/lib/data/managed-services'
import { NotFoundError } from '@/lib/errors/http'
import { MS_AREA_VALUES, msFindingArea } from '@/lib/managed-services/areas'
import { MS_FINDING_STATUS_VALUES } from '@/lib/managed-services/constants'
import { msAwaitsReview } from '@/lib/managed-services/finding-tasked'
import {
  MS_SOURCE_VALUES,
  msAreasOfKind,
  msSourceOf,
} from '@/lib/managed-services/run-areas'

import { listLimit, page, searchText } from '../output'
import { defineTool } from '../tool'
import {
  contractDetail,
  contractListItem,
  findingDetail,
  findingListItem,
  runDetail,
  runListItem,
} from './managed-services-output'

/**
 * Managed services, read: contracts, their runs and reports, and the
 * findings the runs raised. Admin only. Deciding findings is
 * `managed-findings-decide.ts`, making their tasks
 * `managed-finding-tasks.ts`; running a report and setup stay in the portal. No tool returns a token or any part of one.
 */

const contractSlug = z
  .string()
  .trim()
  .min(1)
  .describe('The contract’s slug, from list_managed_contracts.')

/** Run filter: full reports, or runs that covered an area. */
const RUN_FILTERS = ['full_report', ...MS_AREA_VALUES] as [string, ...string[]]

async function contractOf(user: AppUser, slug: string) {
  const client = await fetchManagedClient(user, slug)
  if (!client) {
    throw new NotFoundError(
      `No contract “${slug}”. list_managed_contracts lists them.`
    )
  }
  return client
}

export function registerManagedServiceTools(server: McpServer) {
  defineTool(server, {
    name: 'list_managed_contracts',
    title: 'List managed-services contracts',
    description:
      'Every managed-services contract (a client company’s, or one for our internal projects): whether it is active or still being set up, its projects, when it last ran and runs next, its latest full report (rating per area: code, intrusion, health; and what needs attention) and its open findings. Use a contract’s slug with the other managed-services tools.',
    effect: 'read',
    input: {},
    run: async (_args, { user }) => ({
      items: (await fetchManagedClients(user)).map(contractListItem),
    }),
  })

  defineTool(server, {
    name: 'get_managed_contract',
    title: 'Get managed-services contract',
    description:
      'One contract in full: its setup checklist (what is left before it can be activated), each service’s state and when its token must be replaced (tokens last 90 days; tokens themselves are never returned), the projects it monitors with their repos, Vercel, Supabase and PostHog projects and Resend domains, its schedules and next runs.',
    effect: 'read',
    input: { contract: contractSlug },
    run: async ({ contract }, { user }) => {
      const client = await contractOf(user, contract)
      const setup = await fetchContractSetup(user, client.contractId)
      if (!setup) throw new NotFoundError(`No contract “${contract}”.`)
      return { contract: contractDetail(client, setup) }
    },
  })

  defineTool(server, {
    name: 'list_managed_runs',
    title: 'List managed-services runs',
    description:
      'A contract’s runs, newest first: each covers some areas (code, intrusion, health; all three is a full report, with a combined report), with its status, rating, cost and how many items it raised. Older runs name a job instead (status, log_trace, security_scan). For the latest full report, each area’s findings and flagged counts are what it is graded on now from any report (Open and Fixed in production; flagged is separate from findings), toReview is its undecided (Open) items from any report, and inRun is everything that report itself found, decided or not. get_managed_run returns a run’s report and items.',
    effect: 'read',
    input: {
      contract: contractSlug,
      kind: z
        .enum(RUN_FILTERS)
        .optional()
        .describe('Only full reports, or only runs that covered this area.'),
      limit: listLimit,
    },
    run: async ({ contract, kind, limit }, { user }) => {
      const client = await contractOf(user, contract)
      const runs = (await fetchManagedRuns(user, client.contractId)).filter(
        r =>
          !kind ||
          (kind === 'full_report'
            ? r.kind === 'full_report'
            : msAreasOfKind(r.kind).some(a => a === kind))
      )
      const { items, hasMore } = page(runs, limit)
      return {
        items: items.map(r => runListItem(client.slug, r)),
        hasMore,
      }
    },
  })

  defineTool(server, {
    name: 'get_managed_run',
    title: 'Get managed-services run',
    description:
      'One run in full: its report (Markdown), overall rating and why, what needs attention, every item it raised (findings and flags, each with its finding id and whether it is new), the coordinator’s follow-ups and the links it drew between findings, and what it cost.',
    effect: 'read',
    input: { runId: z.uuid().describe('Run UUID.') },
    run: async ({ runId }, { user }) => ({
      run: runDetail(await fetchRunDetail(user, runId)),
    }),
  })

  defineTool(server, {
    name: 'list_managed_findings',
    title: 'List managed-services findings',
    description:
      'A contract’s findings, most recently seen first: each issue the runs raised, tracked across runs, with its area (code, intrusion, health), source (scan, status for GitHub activity, vercel, supabase, posthog, resend), severity, status, its task (status and assignee) if one was made, and toReview. status defaults to OPEN. toReview: true lists what still waits for a decision, as the portal’s To review: Open with no task, or with its task Done (to be marked Fixed in production); a finding whose task is underway is being fixed, not to review. totalCount counts every finding matching the filters, not just the ones returned; when hasMore is true, raise limit or narrow the filters. get_managed_finding returns the evidence, suggested fix and history. To decide findings (false positive, accepted risk, fixed in production, reopen), use decide_managed_finding, or decide_managed_findings for several with one reason. To make tasks from findings, or link findings to a task made without the link, use make_finding_tasks (create_task makes no link, so the finding stays in To review).',
    effect: 'read',
    input: {
      contract: contractSlug,
      status: z
        .enum(MS_FINDING_STATUS_VALUES as [string, ...string[]])
        .default('OPEN'),
      area: z.enum(MS_AREA_VALUES as [string, ...string[]]).optional(),
      source: z.enum(MS_SOURCE_VALUES as [string, ...string[]]).optional(),
      severity: z
        .string()
        .trim()
        .min(1)
        .optional()
        .describe('Match the severity exactly, ignoring case (e.g. high).'),
      search: searchText.describe('Match on the title.').optional(),
      toReview: z
        .boolean()
        .optional()
        .describe(
          'true: only findings waiting for a decision (the portal’s To review); status is then ignored.'
        ),
      limit: listLimit,
    },
    run: async (
      { contract, status, area, source, severity, search, toReview, limit },
      { user }
    ) => {
      const client = await contractOf(user, contract)
      const q = search?.toLowerCase()
      const findings = (await fetchManagedFindings(user, client.contractId))
        .filter(
          f =>
            (toReview ? msAwaitsReview(f) : f.status === status) &&
            (!area || msFindingArea(f) === area) &&
            (!source || msSourceOf(f.key) === source) &&
            (!severity ||
              f.severity.toLowerCase() === severity.toLowerCase()) &&
            (!q || f.title.toLowerCase().includes(q))
        )
        .sort((a, b) => (b.lastSeenAt ?? '').localeCompare(a.lastSeenAt ?? ''))
      const { items, hasMore } = page(findings, limit)
      return {
        items: items.map(f => findingListItem(client.slug, f)),
        hasMore,
        totalCount: findings.length,
      }
    },
  })

  defineTool(server, {
    name: 'get_managed_finding',
    title: 'Get managed-services finding',
    description:
      'One finding in full: its evidence and suggested fix, the decision on it (status, note, PR) and every run that saw it. Evidence can quote the client’s code or configuration. Read it before deciding it with decide_managed_finding, or making its task with make_finding_tasks.',
    effect: 'read',
    input: { findingId: z.uuid().describe('Finding UUID.') },
    run: async ({ findingId }, { user }) => ({
      finding: findingDetail(await fetchFindingDetail(user, findingId)),
    }),
  })
}
