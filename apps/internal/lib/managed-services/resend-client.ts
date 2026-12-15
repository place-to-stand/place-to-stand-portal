/**
 * The only way the portal talks to Resend with a contract's key. The key
 * has Full access (Resend's Sending access can't read emails or domains),
 * so this client is what keeps the portal read-only: it allows GET only, on
 * an explicit allowlist of read paths and query parameters, and throws
 * before any network call on anything else. Never add a write path here,
 * and never call Resend another way with the key (no SDK: it exposes send
 * and write methods). The runner has the same client
 * (pts-managed-services src/collect/resend-client.ts).
 *
 * The portal's own email sending (lib/email, its own RESEND_API_KEY) is
 * separate and doesn't use this.
 */

export const RESEND_API = 'https://api.resend.com'

const ID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'

/** Read paths, and the query parameters each may carry. */
const ALLOWED: { path: RegExp; params: readonly string[] }[] = [
  { path: /^\/emails$/, params: ['limit', 'after', 'before'] },
  { path: new RegExp(`^/emails/${ID}$`), params: [] },
  { path: /^\/domains$/, params: ['limit', 'after', 'before'] },
  { path: new RegExp(`^/domains/${ID}$`), params: [] },
]

const PARAM_VALUE: Record<string, RegExp> = {
  limit: /^(?:[1-9]|[1-9]\d|100)$/,
  after: new RegExp(`^${ID}$`),
  before: new RegExp(`^${ID}$`),
}

export class ResendReadOnlyError extends Error {
  constructor(message: string) {
    super(`Resend client is read-only: ${message}`)
    this.name = 'ResendReadOnlyError'
  }
}

const refuse = (message: string): never => {
  throw new ResendReadOnlyError(message)
}

/**
 * The URL for a read, or a throw. `path` is relative to the API
 * ("/domains?limit=100"); a full URL, another host, an encoded or dotted
 * path, or a parameter not on the list is refused.
 */
export function resendReadUrl(method: string, path: string): URL {
  if (method !== 'GET') refuse(`${method} is not allowed`)
  if (
    !path.startsWith('/') ||
    path.startsWith('//') ||
    /[\\%#]|\.\./.test(path)
  )
    refuse(`path not allowed: ${path}`)
  const url = new URL(path, RESEND_API)
  if (url.origin !== RESEND_API) refuse(`path not allowed: ${path}`)
  const rule = ALLOWED.find(r => r.path.test(url.pathname))
  if (!rule) return refuse(`path not allowed: ${url.pathname}`)
  for (const [key, value] of url.searchParams) {
    if (!rule.params.includes(key) || !PARAM_VALUE[key]?.test(value))
      refuse(`query not allowed: ${key}`)
  }
  if (url.searchParams.has('after') && url.searchParams.has('before'))
    refuse('after and before together')
  return url
}

export type ResendResult =
  | { ok: true; status: number; body: unknown }
  | { ok: false; status: number; error: string }

type Fetch = (url: URL, init: RequestInit) => Promise<Response>

const errorName = (body: unknown, fallback: string) => {
  const b = body as { name?: unknown; message?: unknown } | null
  return String(b?.name ?? b?.message ?? fallback).slice(0, 120)
}

/**
 * A Resend reader for one key. `request` is the single door: anything but
 * a GET on an allowed path throws before fetch is called.
 */
export function resendReader(
  token: string,
  options: { fetch?: Fetch; timeoutMs?: number } = {}
) {
  const doFetch: Fetch = options.fetch ?? ((url, init) => fetch(url, init))

  async function request(method: string, path: string): Promise<ResendResult> {
    const url = resendReadUrl(method, path) // throws before any network call
    let res: Response
    try {
      res = await doFetch(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(options.timeoutMs ?? 10_000),
      })
    } catch {
      return { ok: false, status: 0, error: 'no response' }
    }
    const body: unknown = await res.json().catch(() => null)
    if (!res.ok)
      return {
        ok: false,
        status: res.status,
        error: errorName(body, res.statusText || 'error'),
      }
    return { ok: true, status: res.status, body }
  }

  return { request, get: (path: string) => request('GET', path) }
}

export type ResendReader = ReturnType<typeof resendReader>
