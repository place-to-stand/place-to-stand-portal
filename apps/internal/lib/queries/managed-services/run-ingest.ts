import 'server-only'

import { and, eq, inArray, notInArray, sql } from 'drizzle-orm'

import type { DbTx } from '@/lib/db'
import {
  managedServiceFindings,
  managedServiceRunFindings,
  managedServiceRuns,
} from '@/lib/db/schema'
import { isMsArea, msRating } from '@/lib/managed-services/areas'
import type { RunnerItem, RunnerRun } from '@/lib/managed-services/runner'
import type { MsOccurrenceKind } from '@/lib/managed-services/types'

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

/**
 * Records a finished runner run against its portal row. Findings are
 * deduplicated by key; a finding seen again resets its missed count (and
 * reopens if it was resolved). Only people close findings: a run never
 * resolves one, and a dismissal is recorded as history only. Machine updates
 * keep `updated_at`, so they don't look like edits to someone's open sheet.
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
    ? (o.jobs ?? []).map(({ job, ok, error, rating }) => ({
        job,
        ok,
        error,
        rating,
      }))
    : [{ job: run.kind, ok: true, rating: res!.rating }]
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
      costUsd: o.costUsd === undefined ? null : String(o.costUsd),
      costDetail: r.cost ?? null,
      updatedAt: now,
    })
    .where(eq(managedServiceRuns.id, run.id))

  const seen = new Set<string>()
  for (const f of itemsOf(run.kind, r)) {
    if (seen.has(f.key)) continue
    seen.add(f.key)
    const [existing] = await tx
      .select({
        id: managedServiceFindings.id,
        status: managedServiceFindings.status,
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
          firstSeenRunId: run.id,
          lastSeenRunId: run.id,
        })
        .returning({ id: managedServiceFindings.id })
    } else if (f.kind !== 'DISMISSED') {
      const reopen = existing.status === 'RESOLVED'
      await tx
        .update(managedServiceFindings)
        .set({
          ...(isMsArea(f.area) ? { area: f.area } : {}),
          severity: f.severity,
          title: f.title,
          evidence: f.evidence,
          suggestedFix: f.suggested_fix ?? null,
          lastSeenRunId: run.id,
          missedRuns: 0,
          ...(reopen ? { status: 'OPEN' as const, updatedAt: now } : {}),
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

  // Open findings of the jobs this run covered that it didn't report.
  const covered = jobs.filter(j => j.ok).map(j => j.job)
  if (!covered.length) return
  await tx
    .update(managedServiceFindings)
    .set({ missedRuns: sql`${managedServiceFindings.missedRuns} + 1` })
    .where(
      and(
        eq(managedServiceFindings.configId, run.contractId),
        inArray(managedServiceFindings.job, covered),
        eq(managedServiceFindings.status, 'OPEN'),
        seen.size
          ? notInArray(managedServiceFindings.key, [...seen])
          : undefined
      )
    )
}
