import 'server-only'

import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm'

import { db } from '@/lib/db'
import {
  companies,
  managedServiceConfigs,
  managedServiceFindings,
  managedServiceMemories,
  users,
} from '@/lib/db/schema'
import type {
  MsJob,
  MsMemory,
  MsMemoryClient,
  MsMemoryDetail,
  MsMemoryKind,
  MsMemoryScope,
} from '@/lib/managed-services/types'

import { listAppsForCompanies } from './clients'

const memoryFields = () => ({
  id: managedServiceMemories.id,
  companyId: managedServiceMemories.companyId,
  kind: managedServiceMemories.kind,
  title: managedServiceMemories.title,
  scope: managedServiceMemories.scope,
  body: managedServiceMemories.body,
  findingId: managedServiceFindings.id,
  findingTitle: managedServiceFindings.title,
  findingJob: managedServiceFindings.job,
  findingSeverity: managedServiceFindings.severity,
  anchor: managedServiceMemories.anchor,
  createdAt: managedServiceMemories.createdAt,
  createdBy: users.email,
})

type MemoryRow = Awaited<ReturnType<typeof selectMemories>>[number]

const selectMemories = () =>
  db
    .select(memoryFields())
    .from(managedServiceMemories)
    .innerJoin(users, eq(users.id, managedServiceMemories.createdBy))
    .leftJoin(
      managedServiceFindings,
      eq(managedServiceFindings.id, managedServiceMemories.findingId)
    )

const toMemory = (row: MemoryRow): MsMemory => ({
  id: row.id,
  kind: row.kind,
  title: row.title,
  scope: row.scope as MsMemoryScope,
  body: row.body,
  finding:
    row.findingId && row.findingTitle
      ? {
          id: row.findingId,
          title: row.findingTitle,
          job: row.findingJob as MsJob,
          severity: row.findingSeverity ?? '',
        }
      : null,
  pinned: row.anchor !== null,
  createdAt: row.createdAt,
  createdBy: row.createdBy,
})

export async function listMemories(companyId: string): Promise<MsMemory[]> {
  const rows = await selectMemories()
    .where(
      and(
        eq(managedServiceMemories.companyId, companyId),
        isNull(managedServiceMemories.deletedAt)
      )
    )
    .orderBy(desc(managedServiceMemories.createdAt))
  return rows.map(toMemory)
}

export async function getMemoryDetail(
  id: string
): Promise<MsMemoryDetail | null> {
  const [row] = await selectMemories().where(
    and(
      eq(managedServiceMemories.id, id),
      isNull(managedServiceMemories.deletedAt)
    )
  )
  if (!row) return null
  const [company] = await db
    .select({ name: companies.name })
    .from(companies)
    .where(eq(companies.id, row.companyId))
  return {
    ...toMemory(row),
    companyId: row.companyId,
    companyName: company?.name ?? '',
  }
}

/** Monitored clients with their repos and findings, for the memory form. */
export async function listMemoryClients(): Promise<MsMemoryClient[]> {
  const rows = await db
    .select({ id: companies.id, name: companies.name })
    .from(managedServiceConfigs)
    .innerJoin(companies, eq(companies.id, managedServiceConfigs.companyId))
    .where(isNull(managedServiceConfigs.deletedAt))
    .orderBy(asc(companies.name))
  const ids = rows.map(r => r.id)
  if (!ids.length) return []
  const [apps, findings] = await Promise.all([
    listAppsForCompanies(ids),
    db
      .select({
        companyId: managedServiceFindings.companyId,
        id: managedServiceFindings.id,
        key: managedServiceFindings.key,
        title: managedServiceFindings.title,
      })
      .from(managedServiceFindings)
      .where(inArray(managedServiceFindings.companyId, ids))
      .orderBy(asc(managedServiceFindings.title)),
  ])
  return rows.map(r => ({
    ...r,
    repos: [
      ...new Set(
        apps.filter(a => a.companyId === r.id).flatMap(a => a.app.repos)
      ),
    ],
    findings: findings
      .filter(f => f.companyId === r.id)
      .map(f => ({ id: f.id, key: f.key, title: f.title })),
  }))
}

/** Whether a finding belongs to the company (the form can't link another's). */
export async function findingBelongsTo(findingId: string, companyId: string) {
  const [row] = await db
    .select({ id: managedServiceFindings.id, key: managedServiceFindings.key })
    .from(managedServiceFindings)
    .where(
      and(
        eq(managedServiceFindings.id, findingId),
        eq(managedServiceFindings.companyId, companyId)
      )
    )
  return row ?? null
}

export async function isMonitoredCompany(companyId: string) {
  const [row] = await db
    .select({ id: managedServiceConfigs.id })
    .from(managedServiceConfigs)
    .where(
      and(
        eq(managedServiceConfigs.companyId, companyId),
        isNull(managedServiceConfigs.deletedAt)
      )
    )
  return Boolean(row)
}

export async function insertMemory(values: {
  companyId: string
  kind: MsMemoryKind
  title: string
  scope: MsMemoryScope
  findingId: string | null
  body: string
  createdBy: string
}) {
  const [row] = await db
    .insert(managedServiceMemories)
    .values(values)
    .returning({
      id: managedServiceMemories.id,
      updatedAt: managedServiceMemories.updatedAt,
    })
  return row
}
