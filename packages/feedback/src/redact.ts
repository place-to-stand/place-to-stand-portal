/** Query keys that tend to carry secrets (sign-in links, signed files). */
export const SECRET_PARAM =
  /token|code|key|secret|password|passwd|auth|session|sig|signature|credential|otp|nonce|state/i

const JWT = /\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}/g
const BEARER = /\b(Bearer|Basic)\s+[\w.~+/=-]{8,}/gi
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g
/** Names in text (`token=…`, `"password": …`): narrower than for URLs. */
const SECRET_NAME =
  'token|secret|password|passwd|api[_-]?key|access[_-]?key|private[_-]?key|authorization|session[_-]?id|signature|credential|otp'
const SECRET_PAIR = new RegExp(
  `((?:[\\w-]*(?:${SECRET_NAME})[\\w-]*)["']?\\s*[=:]\\s*)("[^"]*"|'[^']*'|[^\\s&#,;"'}]+)`,
  'gi'
)

/**
 * Text with likely secrets and email addresses taken out: tokens, bearer
 * headers, and values whose names suggest a secret (`token=…`, `"key": …`).
 */
export function redactText(text: string): string {
  return text
    .replace(JWT, '[token]')
    .replace(BEARER, '$1 [removed]')
    .replace(SECRET_PAIR, '$1[removed]')
    .replace(EMAIL, '[email]')
}

/**
 * A page address with anything that may be a secret taken out: the
 * fragment (OAuth tokens ride there) and query values whose names suggest
 * one. `pathOnly` keeps just origin and path (for failed requests).
 */
export function safeUrl(href: string, { pathOnly = false } = {}): string {
  try {
    const url = new URL(href)
    url.hash = ''
    if (pathOnly) url.search = ''
    for (const key of [...url.searchParams.keys()]) {
      if (SECRET_PARAM.test(key)) url.searchParams.set(key, 'removed')
    }
    return url.toString()
  } catch {
    return ''
  }
}
