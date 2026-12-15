import 'server-only'

import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm'

import { db } from '@/lib/db'
import {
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

import { listAppsForContracts } from './clients'

const memoryFields = () => ({
  id: managedServiceMemories.id,
  contractId: managedServiceMemories.configId,
  kind: managedServiceMemories.kind,
  title: managedServiceMemories.title,
  scope: managedServiceMemories.scope,
  body: managedServiceMemories.body,
  findingId: managedServiceFindings.id,
  findingNumber: managedServiceFindings.number,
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
    row.findingId && row.findingNumber !== null && row.findingTitle
      ? {
          id: row.findingId,
          number: row.findingNumber,
          title: row.findingTitle,
          job: row.findingJob as MsJob,
          severity: row.findingSeverity ?? '',
        }
      : null,
  pinned: row.anchor !== null,
  createdAt: row.createdAt,
  createdBy: row.createdBy,
})

export async function listMemories(contractId: string): Promise<MsMemory[]> {
  const rows = await selectMemories()
    .where(
      and(
        eq(managedServiceMemories.configId, contractId),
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
  const [contract] = await db
    .select({ name: managedServiceConfigs.name })
    .from(managedServiceConfigs)
    .where(eq(managedServiceConfigs.id, row.contractId))
  return {
    ...toMemory(row),
    contractId: row.contractId,
    contractName: contract?.name ?? '',
  }
}

/** Contracts with their repos and findings, for the memory form. */
export async function listMemoryClients(): Promise<MsMemoryClient[]> {
  const rows = await db
    .select({ id: managedServiceConfigs.id, name: managedServiceConfigs.name })
    .from(managedServiceConfigs)
    .where(isNull(managedServiceConfigs.deletedAt))
    .orderBy(asc(managedServiceConfigs.name))
  const ids = rows.map(r => r.id)
  if (!ids.length) return []
  const [apps, findings] = await Promise.all([
    listAppsForContracts(ids),
    db
      .select({
        contractId: managedServiceFindings.configId,
        id: managedServiceFindings.id,
        key: managedServiceFindings.key,
        title: managedServiceFindings.title,
      })
      .from(managedServiceFindings)
      .where(inArray(managedServiceFindings.configId, ids))
      .orderBy(asc(managedServiceFindings.title)),
  ])
  return rows.map(r => ({
    ...r,
    repos: [
      ...new Set(
        apps.filter(a => a.contractId === r.id).flatMap(a => a.app.repos)
      ),
    ],
    findings: findings
      .filter(f => f.contractId === r.id)
      .map(f => ({ id: f.id, key: f.key, title: f.title })),
  }))
}

/** Whether a finding belongs to the contract (the form can't link another's). */
export async function findingBelongsTo(findingId: string, contractId: string) {
  const [row] = await db
    .select({ id: managedServiceFindings.id, key: managedServiceFindings.key })
    .from(managedServiceFindings)
    .where(
      and(
        eq(managedServiceFindings.id, findingId),
        eq(managedServiceFindings.configId, contractId)
      )
    )
  return row ?? null
}

export async function isMonitoredContract(contractId: string) {
  const [row] = await db
    .select({ id: managedServiceConfigs.id })
    .from(managedServiceConfigs)
    .where(
      and(
        eq(managedServiceConfigs.id, contractId),
        isNull(managedServiceConfigs.deletedAt)
      )
    )
  return Boolean(row)
}

export async function insertMemory({
  contractId,
  ...rest
}: {
  contractId: string
  kind: MsMemoryKind
  title: string
  scope: MsMemoryScope
  findingId: string | null
  body: string
  createdBy: string
}) {
  const [row] = await db
    .insert(managedServiceMemories)
    .values({ ...rest, configId: contractId })
    .returning({
      id: managedServiceMemories.id,
      updatedAt: managedServiceMemories.updatedAt,
    })
  return row
}

/** Changes a live memory; its contract stays. False if it's gone. */
export async function updateMemoryRow(
  id: string,
  values: {
    kind: MsMemoryKind
    title: string
    scope: MsMemoryScope
    findingId: string | null
    body: string
  }
) {
  const rows = await db
    .update(managedServiceMemories)
    .set({ ...values, updatedAt: new Date().toISOString() })
    .where(
      and(
        eq(managedServiceMemories.id, id),
        isNull(managedServiceMemories.deletedAt)
      )
    )
    .returning({ id: managedServiceMemories.id })
  return rows.length > 0
}

/** Archives a memory: scans stop getting it. */
export async function archiveMemoryRow(id: string) {
  const now = new Date().toISOString()
  const rows = await db
    .update(managedServiceMemories)
    .set({ deletedAt: now, updatedAt: now })
    .where(
      and(
        eq(managedServiceMemories.id, id),
        isNull(managedServiceMemories.deletedAt)
      )
    )
    .returning({ id: managedServiceMemories.id })
  return rows.length > 0
}
