import 'server-only'

import { and, asc, eq, isNull } from 'drizzle-orm'

import { db } from '@/lib/db'
import {
  managedServiceConfigs,
  managedServiceConnections,
} from '@/lib/db/schema'
import type { MsService } from '@/lib/managed-services/services'
import type { MsConnection } from '@/lib/managed-services/setup'
import {
  createVaultSecret,
  readVaultSecrets,
  updateVaultSecret,
} from '@/lib/managed-services/vault'

/**
 * A contract's service tokens: the rows say which services are connected
 * and how their last test went; the tokens themselves are in Vault.
 */

const live = (companyId: string) =>
  and(
    eq(managedServiceConfigs.companyId, companyId),
    isNull(managedServiceConfigs.deletedAt),
    isNull(managedServiceConnections.deletedAt)
  )

export async function listConnections(
  companyId: string
): Promise<MsConnection[]> {
  return db
    .select({
      service: managedServiceConnections.service,
      tokenHint: managedServiceConnections.tokenHint,
      tokenSavedAt: managedServiceConnections.tokenSavedAt,
      testedAt: managedServiceConnections.testedAt,
      testError: managedServiceConnections.testError,
    })
    .from(managedServiceConnections)
    .innerJoin(
      managedServiceConfigs,
      eq(managedServiceConfigs.id, managedServiceConnections.configId)
    )
    .where(live(companyId))
    .orderBy(asc(managedServiceConnections.service))
}

/** Stores (or replaces) a service's token; its test result starts over. */
export async function saveConnectionToken(
  companyId: string,
  service: MsService,
  token: string,
  userId: string
) {
  const [config] = await db
    .select({ id: managedServiceConfigs.id })
    .from(managedServiceConfigs)
    .where(
      and(
        eq(managedServiceConfigs.companyId, companyId),
        isNull(managedServiceConfigs.deletedAt)
      )
    )
  if (!config) return false
  const now = new Date().toISOString()
  const values = {
    tokenHint: token.slice(-4),
    tokenSavedAt: now,
    testedAt: null,
    testError: null,
    updatedAt: now,
  }
  await db.transaction(async tx => {
    const [existing] = await tx
      .select({
        id: managedServiceConnections.id,
        vaultSecretId: managedServiceConnections.vaultSecretId,
      })
      .from(managedServiceConnections)
      .where(
        and(
          eq(managedServiceConnections.configId, config.id),
          eq(managedServiceConnections.service, service),
          isNull(managedServiceConnections.deletedAt)
        )
      )
      .for('update')
    if (existing) {
      await updateVaultSecret(tx, existing.vaultSecretId, token)
      await tx
        .update(managedServiceConnections)
        .set(values)
        .where(eq(managedServiceConnections.id, existing.id))
      return
    }
    const vaultSecretId = await createVaultSecret(
      tx,
      token,
      // Vault names are unique: the save time keeps a re-added one apart.
      `managed-services:${config.id}:${service}:${now}`,
      `Managed services ${service} token`
    )
    await tx.insert(managedServiceConnections).values({
      ...values,
      configId: config.id,
      service,
      vaultSecretId,
      createdBy: userId,
    })
  })
  return true
}

/** Records a test: null error means it passed. */
export async function recordConnectionTest(
  companyId: string,
  service: MsService,
  error: string | null
) {
  const now = new Date().toISOString()
  const [config] = await db
    .select({ id: managedServiceConfigs.id })
    .from(managedServiceConfigs)
    .where(
      and(
        eq(managedServiceConfigs.companyId, companyId),
        isNull(managedServiceConfigs.deletedAt)
      )
    )
  if (!config) return
  await db
    .update(managedServiceConnections)
    .set({ testedAt: now, testError: error, updatedAt: now })
    .where(
      and(
        eq(managedServiceConnections.configId, config.id),
        eq(managedServiceConnections.service, service),
        isNull(managedServiceConnections.deletedAt)
      )
    )
}

/** The contract's tokens, by service. Server-side only: test or seal them. */
export async function readContractTokens(companyId: string) {
  const rows = await db
    .select({
      service: managedServiceConnections.service,
      vaultSecretId: managedServiceConnections.vaultSecretId,
    })
    .from(managedServiceConnections)
    .innerJoin(
      managedServiceConfigs,
      eq(managedServiceConfigs.id, managedServiceConnections.configId)
    )
    .where(live(companyId))
  const secrets = await readVaultSecrets(rows.map(r => r.vaultSecretId))
  const tokens: Partial<Record<MsService, string>> = {}
  for (const r of rows) {
    const token = secrets.get(r.vaultSecretId)
    if (token) tokens[r.service] = token
  }
  return tokens
}
