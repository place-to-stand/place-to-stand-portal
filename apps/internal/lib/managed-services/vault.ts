import 'server-only'

import { sql } from 'drizzle-orm'

import { db, type DbTx } from '@/lib/db'

/**
 * Contract tokens in Supabase Vault: stored encrypted by the database,
 * readable only server-side through `vault.decrypted_secrets`. The portal
 * keeps the secret's id; the token never goes back to a browser.
 */

/** Stores a token; returns its Vault id. */
export async function createVaultSecret(
  tx: DbTx,
  token: string,
  name: string,
  description: string
) {
  const [row] = await tx.execute<{ id: string }>(
    sql`select vault.create_secret(${token}, ${name}, ${description}) as id`
  )
  if (!row?.id) throw new Error('Vault didn’t return a secret id.')
  return row.id
}

/** Replaces a stored token. */
export async function updateVaultSecret(tx: DbTx, id: string, token: string) {
  await tx.execute(sql`select vault.update_secret(${id}::uuid, ${token})`)
}

/** Reads stored tokens by id: id → token. */
export async function readVaultSecrets(ids: string[]) {
  if (!ids.length) return new Map<string, string>()
  const rows = await db.execute<{ id: string; secret: string | null }>(
    sql`select id, decrypted_secret as secret from vault.decrypted_secrets where id in ${ids}`
  )
  return new Map(
    rows.flatMap(r => (r.secret === null ? [] : [[r.id, r.secret] as const]))
  )
}
