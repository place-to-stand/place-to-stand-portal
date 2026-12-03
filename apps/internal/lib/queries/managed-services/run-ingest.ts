import 'server-only'

import { and, desc, eq, inArray, notInArray, sql } from 'drizzle-orm'

import type { DbTx } from '@/lib/db'
import {
  managedServiceConfigs,
  managedServiceFindings,
  managedServiceRunFindings,
  managedServiceRuns,
} from '@/lib/db/schema'
import { isMsArea, msRating } from '@/lib/managed-services/areas'
import type { RunnerItem, RunnerRun } from '@/lib/managed-services/runner'
import type { MsOccurrenceKind } from '@/lib/managed-services/types'

import { reopenNote, reopenReason } from '@/lib/managed-services/finding-reopen'

import { closeGoneFindings } from './finding-carry'

type Item = RunnerItem & { job: string; kind: MsOccurrenceKind }

/** The coordinator's "Needs attention" bullets (`- **job**: text`), as data. */
function attentionOf(markdown: string) {
  const start = markdown.indexOf('## Needs attention')
  if (start === -1) return []
  const out: { job: string | null; text: string }[] = []
  for (const line of markdown.slice(start).split('\n').slice(1)) {
    if (line.startsWith('## ')) break
    // Bullets come as "- " or "* ", the job bold or plain.
    const m =
      line.match(/^[-*] \*\*(\w+)\*\*:\s*(.*)$/) ??
      line.match(/^[-*] (\w+):\s*(.*)$/)
    if (m) out.push({ job: m[1], text: m[2] })
    else if (/^[-*] /.test(line)) out.push({ job: null, text: line.slice(2) })
  }
  return out
}

/** What a run reported: findings, flagged items and dismissed follow-ups. */
function itemsOf(kind: string, r: RunnerRun): Item[] {
  const o = r.output!
  const full = kind === 'full_report'
  const tag = (list: RunnerItem[] | undefined, k: MsOccurrenceKind) =>
    (list ?? []).map(f => ({ ...f, job: f.job ?? kind, kind: k }))
  const items = full
    ? [...tag(o.findings, 'FINDING'), ...tag(o.leads, 'FLAGGED')]
    : [
        ...tag(o.result?.findings, 'FINDING'),
        ...tag(o.result?.leads, 'FLAGGED'),
      ]
  if (full)
    for (const fu of o.followups ?? []) {
      if (!fu.request.startsWith('verify_lead ')) continue
      if (!fu.outcome.startsWith('dismissed')) continue
      const key = fu.request.slice('verify_lead '.length)
      items.push({
        key,
        job: 'security_scan',
        area: 'code',
        kind: 'DISMISSED',
        severity: 'needs_review',
        title: key.split(':').pop() ?? key,
        evidence: fu.outcome,
      })
    }
  return items
}

const filesOf = (f: Item) =>
  Array.isArray(f.files)
    ? f.files.filter((x): x is string => typeof x === 'string').slice(0, 200)
    : null

/** The kind of a finding's latest occurrence before this run. */
async function previousKind(tx: DbTx, findingId: string) {
  const [row] = await tx
    .select({ kind: managedServiceRunFindings.kind })
    .from(managedServiceRunFindings)
    .innerJoin(
      managedServiceRuns,
      eq(managedServiceRuns.id, managedServiceRunFindings.runId)
    )
    .where(eq(managedServiceRunFindings.findingId, findingId))
    .orderBy(desc(managedServiceRuns.startedAt))
    .limit(1)
  return row?.kind ?? null
}

/**
 * Records a finished runner run against its portal row. Findings are
 * deduplicated by key; a finding seen again resets its missed count, and
 * reopens when it was closed or what was decided about it changed (see
 * finding-carry.ts). Findings that stopped appearing close by themselves
 * when they're computed in code or were only ever flagged; confirmed scan
 * findings wait for a person. A dismissal is recorded as history only.
 * Machine updates keep `updated_at` unless they change the status, so they
 * don't look like edits to someone's open sheet.
 */
export async function ingestRunnerRun(
  tx: DbTx,
  run: { id: string; contractId: string; kind: string },
  r: RunnerRun
) {
  const now = new Date().toISOString()
  const completedAt = r.completedAt
    ? new Date(r.completedAt).toISOString()
    : now
  const o = r.output
  const full = run.kind === 'full_report'
  if (r.status !== 'completed' || !o || (!full && !o.result)) {
    await tx
      .update(managedServiceRuns)
      .set({
        status: 'FAILED',
        completedAt,
        error: r.error ?? `The runner reported “${r.status}”.`,
        costDetail: r.cost ?? null,
        updatedAt: now,
      })
      .where(eq(managedServiceRuns.id, run.id))
    return
  }

  const res = o.result
  const jobs = full
    ? (o.jobs ?? []).map(({ job, ok, error, rating, unreachable }) => ({
        job,
        ok,
        error,
        rating,
        ...(unreachable?.length ? { unreachable } : {}),
      }))
    : [
        {
          job: run.kind,
          ok: true,
          rating: res!.rating,
          ...(res!.unreachable?.length
            ? { unreachable: res!.unreachable }
            : {}),
        },
      ]
  const markdown = (full ? o.report_markdown : res!.report_markdown) ?? null
  await tx
    .update(managedServiceRuns)
    .set({
      status: 'COMPLETED',
      completedAt,
      overallRating: msRating(full ? o.overall_rating : res!.rating),
      overallReason: (full ? o.overall_reason : res!.rating_reason) ?? null,
      reportMarkdown: markdown,
      attention: full && markdown ? attentionOf(markdown) : [],
      jobs,
      followups: full
        ? [
            ...(o.followups ?? []),
            ...(o.followupsRejected ?? []).map(x => ({ ...x, rejected: true })),
          ]
        : [],
      connections: full ? (o.connections ?? []) : [],
      models: {
        model: o.model ?? null,
        synthModel: o.synthModel ?? null,
        verifyModel: o.verifyModel ?? null,
        coordinatorModel: o.coordinatorModel ?? null,
      },
      headShas: o.scanHeadShas ?? o.headShas ?? null,
      verdicts: Array.isArray(o.verdicts) ? o.verdicts : null,
      costUsd: o.costUsd === undefined ? null : String(o.costUsd),
      costDetail: r.cost ?? null,
      updatedAt: now,
    })
    .where(eq(managedServiceRuns.id, run.id))

  const seen = new Set<string>()
  const [contract] = await tx
    .select({ riskDays: managedServiceConfigs.acceptedRiskDays })
    .from(managedServiceConfigs)
    .where(eq(managedServiceConfigs.id, run.contractId))
  for (const f of itemsOf(run.kind, r)) {
    if (seen.has(f.key)) continue
    seen.add(f.key)
    const [existing] = await tx
      .select({
        id: managedServiceFindings.id,
        status: managedServiceFindings.status,
        severity: managedServiceFindings.severity,
        files: managedServiceFindings.files,
        decidedAt: managedServiceFindings.decidedAt,
        decisionNote: managedServiceFindings.decisionNote,
      })
      .from(managedServiceFindings)
      .where(
        and(
          eq(managedServiceFindings.configId, run.contractId),
          eq(managedServiceFindings.key, f.key)
        )
      )
    let findingId = existing?.id
    if (!findingId) {
      // A flag dismissed in the run that raised it was never a finding.
      if (f.kind === 'DISMISSED') continue
      ;[{ id: findingId }] = await tx
        .insert(managedServiceFindings)
        .values({
          configId: run.contractId,
          key: f.key,
          job: f.job,
          area: isMsArea(f.area) ? f.area : null,
          severity: f.severity,
          title: f.title,
          evidence: f.evidence,
          suggestedFix: f.suggested_fix ?? null,
          files: filesOf(f),
          firstSeenRunId: run.id,
          lastSeenRunId: run.id,
        })
        .returning({ id: managedServiceFindings.id })
    } else if (f.kind !== 'DISMISSED') {
      const why = reopenReason(
        existing,
        { severity: f.severity, files: f.files, kind: f.kind },
        await previousKind(tx, existing.id),
        new Date(now),
        contract?.riskDays
      )
      await tx
        .update(managedServiceFindings)
        .set({
          ...(isMsArea(f.area) ? { area: f.area } : {}),
          severity: f.severity,
          title: f.title,
          evidence: f.evidence,
          suggestedFix: f.suggested_fix ?? null,
          files: filesOf(f),
          lastSeenRunId: run.id,
          missedRuns: 0,
          ...(why
            ? {
                status: 'OPEN' as const,
                decisionNote: reopenNote(why, existing.decisionNote),
                decidedBy: null,
                decidedAt: now,
                updatedAt: now,
              }
            : {}),
        })
        .where(eq(managedServiceFindings.id, findingId))
    }
    await tx
      .insert(managedServiceRunFindings)
      .values({
        runId: run.id,
        findingId,
        kind: f.kind,
        severity: f.severity,
        title: f.title,
        evidence: f.evidence,
        verified: f.verified ?? null,
        relatedKeys: f.related_keys ?? [],
      })
      .onConflictDoNothing()
  }

  // Open and fixed-in-production findings of the jobs this run covered that it
  // didn't report.
  const covered = jobs.filter(j => j.ok).map(j => j.job)
  if (!covered.length) return
  await tx
    .update(managedServiceFindings)
    .set({ missedRuns: sql`${managedServiceFindings.missedRuns} + 1` })
    .where(
      and(
        eq(managedServiceFindings.configId, run.contractId),
        inArray(managedServiceFindings.job, covered),
        inArray(managedServiceFindings.status, ['OPEN', 'FIXED_IN_PRODUCTION']),
        seen.size
          ? notInArray(managedServiceFindings.key, [...seen])
          : undefined
      )
    )
  await closeGoneFindings(tx, run.contractId, covered, now)
}
