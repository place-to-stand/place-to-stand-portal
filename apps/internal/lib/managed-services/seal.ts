import 'server-only'

import { createCipheriv, hkdfSync, randomBytes } from 'node:crypto'

import { serverEnv } from '@/lib/env.server'

import type { MsService } from './services'

/**
 * Seals a run's tokens for the runner. The runner records each step's
 * inputs, so tokens travel only as this ciphertext and are opened inside a
 * step (pts-managed-services src/client-ref.ts, which must match): AES-256-GCM
 * with a key derived from the shared run secret, as base64 of
 * iv (12) | auth tag (16) | ciphertext of the JSON {SERVICE: token}.
 */
export function sealTokens(tokens: Partial<Record<MsService, string>>) {
  const secret = serverEnv.MANAGED_SERVICES_RUN_SECRET
  if (!secret) throw new Error('MANAGED_SERVICES_RUN_SECRET is not set.')
  const key = Buffer.from(
    hkdfSync('sha256', secret, '', 'pts-managed-services tokens v1', 32)
  )
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const body = Buffer.concat([
    cipher.update(JSON.stringify(tokens), 'utf8'),
    cipher.final(),
  ])
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64')
}
