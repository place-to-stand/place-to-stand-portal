import { createHmac } from 'node:crypto'

/**
 * Acts as an authenticator app for the browser tests. The portal asks for
 * no two-factor step against a local Supabase, so tests only need codes
 * when they set an app up themselves (Account → Security).
 */

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

function base32Bytes(secret: string) {
  let bits = ''
  for (const char of secret.replace(/[=\s]+/g, '').toUpperCase()) {
    const value = BASE32.indexOf(char)
    if (value < 0) throw new Error(`Not a base32 secret: ${char}`)
    bits += value.toString(2).padStart(5, '0')
  }
  const bytes: number[] = []
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2))
  }
  return Buffer.from(bytes)
}

/** The current 6-digit code for a TOTP secret (RFC 6238, SHA-1, 30 s). */
export function totpCode(secret: string, now = Date.now()) {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)))
  const hash = createHmac('sha1', base32Bytes(secret)).update(counter).digest()
  const offset = hash[hash.length - 1] & 15
  const value = (hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000
  return String(value).padStart(6, '0')
}
