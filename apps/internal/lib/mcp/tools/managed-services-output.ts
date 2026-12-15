import 'server-only'

import { msSourceOf } from '@/lib/managed-services/run-areas'
import { msFindingArea } from '@/lib/managed-services/areas'
import { msAwaitsReview } from '@/lib/managed-services/finding-tasked'
import { MS_SERVICE_VALUES, MS_SERVICES } from '@/lib/managed-services/services'
import {
  msNeededServices,
  msServiceState,
  msSetupSteps,
  msTokenDue,
  msTokenReplaceBy,
  type MsContractSetup,
} from '@/lib/managed-services/setup'
import type {
  MsApp,
  MsClientRow,
  MsFindingDetail,
  MsFindingRow,
  MsRunDetail,
  MsRunRow,
} from '@/lib/managed-services/types'
import type { ManagedClient } from '@/lib/queries/managed-services'
import {
  managedContractHref,
  managedFindingHref,
  managedRunHref,
} from '@/lib/sheets/hrefs'

/**
 * What the managed-services MCP tools return. Never a token or any part of
 * one: services report their state and dates only. `path` is the portal
 * path to open the record (joined to the portal's address).
 */

/** Timestamps as ISO 8601, as every MCP tool returns them (Postgres text isn't). */
const iso = (value: string | null | undefined) =>
  value ? new Date(value).toISOString() : null

const projectOf = (app: MsApp) => ({
  name: app.name,
  repos: app.repos,
  vercel: app.vercel.map(v => v.name),
  supabase: app.supabase.map(s => s.name),
  posthog: app.posthog.map(p => p.name),
  resend: app.resend.map(d => d.name),
})

export const contractListItem = (c: MsClientRow) => ({
  slug: c.slug,
  name: c.name,
  internal: c.internal,
  state: c.activatedAt ? 'active' : 'setting_up',
  activatedAt: iso(c.activatedAt),
  paused: !c.enabled,
  lastRunAt: iso(c.lastRunAt),
  nextRunAt: iso(c.nextRunAt),
  projects: c.apps.map(a => a.name),
  latestReport: c.latestReport && {
    runId: c.latestReport.id,
    rating: c.latestReport.rating,
    startedAt: iso(c.latestReport.startedAt),
    costUsd: c.latestReport.costUsd,
    areas: c.latestReport.areas,
    attention: c.latestReport.attention,
  },
  openFindings: c.openFindings,
  openFlagged: c.openFlagged,
  path: managedContractHref(c.slug),
})

export function contractDetail(client: ManagedClient, setup: MsContractSetup) {
  const needed = msNeededServices(setup.apps)
  const byService = new Map(setup.connections.map(c => [c.service, c]))
  return {
    slug: client.slug,
    name: client.name,
    internal: !client.companyId,
    state: client.activatedAt ? 'active' : 'setting_up',
    activatedAt: iso(client.activatedAt),
    paused: !client.enabled,
    setup: msSetupSteps(setup).map(s => ({
      step: s.label,
      done: s.done,
      todo: s.todo,
    })),
    services: MS_SERVICE_VALUES.map(service => {
      const c = byService.get(service)
      return {
        service: MS_SERVICES[service].label,
        state: msServiceState(
          c,
          needed.includes(service),
          setup.targetsChangedAt[service]
        ),
        tokenSavedAt: iso(c?.tokenSavedAt),
        replaceBy: c ? msTokenReplaceBy(c.tokenSavedAt).toISOString() : null,
        replace: c ? msTokenDue(c.tokenSavedAt) : null,
        lastTestedAt: iso(c?.testedAt),
        testError: c?.testError ?? null,
      }
    }),
    pullRequestReviews: setup.reviewPolicy,
    projects: setup.apps.map(projectOf),
    schedules: client.schedules.map(s => ({
      areas: s.selection.areas,
      codeScan: s.selection.areas.includes('code')
        ? s.selection.codeScan
        : null,
      cadence: s.cadence,
      nextRunAt: iso(s.nextRunAt),
    })),
    upcoming: client.upcoming.slice(0, 10).map(r => ({
      at: iso(r.at),
      areas: r.selection.areas,
      state: r.state,
    })),
    baselineRunId: setup.baselineRunId,
    path: managedContractHref(client.slug),
  }
}

export const runListItem = (slug: string, r: MsRunRow) => ({
  id: r.id,
  kind: r.kind,
  covers: r.covers,
  codeScan: r.codeScan,
  status: r.status,
  trigger: r.trigger,
  rating: r.rating,
  reason: r.reason,
  startedAt: iso(r.startedAt),
  completedAt: iso(r.completedAt),
  costUsd: r.costUsd,
  areas: r.areas,
  items: r.items,
  newItems: r.newItems,
  path: managedRunHref(slug, r.id),
})

export const runDetail = (r: MsRunDetail) => ({
  id: r.id,
  contract: { slug: r.contractSlug, name: r.contractName },
  kind: r.kind,
  covers: r.covers,
  codeScan: r.codeScan,
  status: r.status,
  trigger: r.trigger,
  error: r.error,
  rating: r.rating,
  reason: r.reason,
  startedAt: iso(r.startedAt),
  completedAt: iso(r.completedAt),
  progress: r.progress,
  attention: r.attention,
  // Parts of the run that didn't finish: what they cover wasn't checked.
  incomplete: r.incomplete,
  // The services' own status pages when the run finished.
  services: r.services,
  report: r.reportMarkdown,
  items: r.items.map(i => ({
    findingId: i.findingId,
    // The finding's number within the contract (#14), how people name it.
    number: i.number,
    title: i.title,
    job: i.job,
    area: msFindingArea(i),
    source: msSourceOf(i.key),
    kind: i.kind,
    severity: i.severity,
    new: i.isNew,
    path: managedFindingHref(r.contractSlug, i.findingId),
  })),
  followups: r.followups,
  connections: r.connections,
  jobs: r.jobs,
  costUsd: r.costUsd,
  costByRole: r.costByRole,
  models: r.models,
  path: managedRunHref(r.contractSlug, r.id),
})

export const findingListItem = (slug: string, f: MsFindingRow) => ({
  id: f.id,
  // Its number within the contract (#14), how people name it.
  number: f.number,
  title: f.title,
  job: f.job,
  area: msFindingArea(f),
  source: msSourceOf(f.key),
  severity: f.severity,
  status: f.status,
  latestKind: f.latestKind,
  timesSeen: f.timesSeen,
  firstSeenAt: iso(f.firstSeenAt),
  lastSeenAt: iso(f.lastSeenAt),
  // Waiting for a decision: Open, with no task or its task Done (then it's
  // to be marked Fixed in production). The portal's To review.
  toReview: msAwaitsReview(f),
  // The task made from it, if any: its status and who has it.
  task: f.liveTask
    ? {
        id: f.liveTask.id,
        status: f.liveTask.status,
        assignee: f.liveTask.assignee?.name ?? null,
        assignees: f.liveTask.assignees,
      }
    : null,
  path: managedFindingHref(slug, f.id),
})

const decisionOf = (f: MsFindingDetail) => ({
  note: f.decisionNote,
  prUrl: f.decisionPrUrl,
  decidedBy: f.decidedBy,
  // The AI app that decided it for them (MCP), or null when they did.
  decidedVia: f.decisionAgentName,
  decidedAt: iso(f.decidedAt),
  // Accepted risk's own review date; null uses the contract's days.
  riskExpiresOn: f.riskExpiresOn,
})

/** A finding after a decision tool saved it: what it is and what was decided. */
export const decidedFinding = (f: MsFindingDetail) => ({
  id: f.id,
  number: f.number,
  title: f.title,
  contract: f.contractSlug,
  status: f.status,
  decision: decisionOf(f),
  toReview: msAwaitsReview(f),
  path: managedFindingHref(f.contractSlug, f.id),
})

export const findingDetail = (f: MsFindingDetail) => ({
  ...findingListItem(f.contractSlug, f),
  key: f.key,
  contract: { slug: f.contractSlug, name: f.contractName },
  evidence: f.evidence,
  suggestedFix: f.suggestedFix,
  missedRuns: f.missedRuns,
  decision: decisionOf(f),
  taskId: f.task?.id ?? null,
  history: f.history.map(h => ({
    runId: h.runId,
    runKind: h.runKind,
    startedAt: iso(h.startedAt),
    kind: h.kind,
    severity: h.severity,
    evidence: h.evidence,
    verified: h.verified,
  })),
})
