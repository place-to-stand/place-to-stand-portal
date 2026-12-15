import type { ResendReader, ResendResult } from './resend-client'

/**
 * The setup test for a Resend key: it reads the account's domains and one
 * email (the two reads the runner makes), through the read-only client, and
 * checks every domain set on the contract is in that account. Null when it
 * passes, else what's wrong. Pure apart from the reader, for tests.
 */
export async function testResendKey(
  reader: ResendReader,
  domains: readonly string[]
): Promise<string | null> {
  if (!domains.length) return 'No project links anything for this service.'
  const list = await reader.get('/domains?limit=100')
  if (!list.ok) return refusal(list)
  const emails = await reader.get('/emails?limit=1')
  if (!emails.ok) {
    if (emails.status === 401 || emails.status === 403) return refusal(emails)
    return `Can’t read Resend: missing Emails (HTTP ${emails.status || 'no response'}).`
  }
  const data = (list.body as { data?: { name?: unknown }[] } | null)?.data
  const known = new Set(
    (Array.isArray(data) ? data : []).map(d => String(d.name).toLowerCase())
  )
  const missing = domains.filter(d => !known.has(d.toLowerCase()))
  return missing.length
    ? `Can’t read ${missing.map(d => `${d}: not in this Resend account`).join('; ')}.`
    : null
}

function refusal(r: Extract<ResendResult, { ok: false }>) {
  if (/restricted/i.test(r.error))
    return 'Resend: the key has Sending access, which can’t read emails or domains. Create one with Full access.'
  if (r.status === 401 || r.status === 403)
    return 'Resend: the key was rejected.'
  if (r.status === 0) return 'Resend didn’t respond.'
  return `Can’t read Resend: domains (HTTP ${r.status}).`
}
