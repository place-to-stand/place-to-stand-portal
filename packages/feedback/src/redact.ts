/** Query keys that tend to carry secrets (sign-in links, signed files). */
export const SECRET_PARAM =
  /token|code|key|secret|password|passwd|auth|session|sig|signature|credential|otp|nonce|state|cookie/i

/**
 * Names in text (`token=…`, `"key": …`). Words found inside longer names
 * (`accessToken`), and short ones only on their own, so `statusCode` and
 * `readyState` stay readable while `code` and `state` go.
 */
const SECRET_WORDS =
  'token|secret|password|passwd|api[_-]?key|private[_-]?key|access[_-]?key|session[_-]?id|signature|credential|cookie|otp'
const SECRET_EXACT = 'key|code|state|sig|sid|nonce|auth|authorization'
const SECRET_NAME = `[\\w-]{0,40}(?:${SECRET_WORDS})[\\w-]{0,40}|(?<![\\w-])(?:${SECRET_EXACT})(?![\\w-])`
/** A value: a quoted string (escapes included) or a run up to a separator. */
const VALUE = `"(?:[^"\\\\]|\\\\.){0,2000}"|'(?:[^'\\\\]|\\\\.){0,2000}'|[^\\s&#,;"'{}]{1,2000}`
const SECRET_PAIR = new RegExp(
  `((?:${SECRET_NAME})["']?\\s{0,3}[=:]\\s{0,3})(${VALUE})`,
  'gi'
)
/** Headers whose whole value is a secret, spaces and all. */
const SECRET_HEADER =
  /\b(authorization|proxy-authorization|cookie|set-cookie)(["']?\s{0,3}[=:]\s{0,3})[^\n]*/gi

const KNOWN_KEYS = [
  /\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}/g, // JWT
  /\b(?:sk|pk|rk)_(?:live|test)_[\w]{8,}/g, // Stripe
  /\bAKIA[0-9A-Z]{16}\b/g, // AWS
  /\bgh[opsu]_[A-Za-z0-9]{20,}\b/g, // GitHub
  /\bgithub_pat_[\w]{20,}/g,
  /\bxox[abpr]-[\w-]{10,}/g, // Slack
  /\bAIza[\w-]{30,}/g, // Google
]
const BEARER = /\b(Bearer|Basic|Token)\s{1,3}[\w.~+/=-]{8,1000}/gi
/** An address ends in a real top-level domain, so `react@18.3.1` is left. */
const EMAIL = /[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){0,8}\.[a-z]{2,24}\b/gi
const URL_IN_TEXT = /\bhttps?:\/\/[^\s"'<>()`]{1,2000}/gi

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A path segment that looks like a token: long, random, not a UUID. */
function isSecretSegment(segment: string): boolean {
  if (segment.length < 24 || UUID.test(segment)) return false
  return (
    /^[\w.~+=-]+$/.test(segment) && /\d/.test(segment) && /[a-z]/i.test(segment)
  )
}

/**
 * Longer text is cut before it is searched, so a huge message can't stall
 * the page (or the portal) on these patterns.
 */
export const REDACT_MAX = 8000

/**
 * Text with likely secrets and email addresses taken out: known key
 * formats, tokens, auth headers, values whose names suggest a secret
 * (`token=…`, `"key": …`) and the secret parts of any web address in it.
 */
export function redactText(text: string): string {
  let result = text
    .slice(0, REDACT_MAX)
    .replace(URL_IN_TEXT, url => safeUrl(url) || url)
  for (const pattern of KNOWN_KEYS) result = result.replace(pattern, '[token]')
  return result
    .replace(BEARER, '$1 [removed]')
    .replace(SECRET_HEADER, '$1$2[removed]')
    .replace(SECRET_PAIR, '$1[removed]')
    .replace(EMAIL, '[email]')
}

/** True when an object key's value should never be written down. */
const SECRET_KEY = new RegExp(`^(?:${SECRET_NAME})$`, 'i')
export const isSecretName = (name: string) => SECRET_KEY.test(name)

/**
 * A web address with anything that may be a secret taken out: the fragment
 * (OAuth tokens ride there), query values whose names suggest one and path
 * segments that look like tokens. `pathOnly` keeps just origin and path.
 */
export function safeUrl(href: string, { pathOnly = false } = {}): string {
  try {
    const url = new URL(href)
    url.hash = ''
    url.username = ''
    url.password = ''
    if (pathOnly) url.search = ''
    for (const key of [...url.searchParams.keys()]) {
      if (SECRET_PARAM.test(key)) url.searchParams.set(key, 'removed')
    }
    url.pathname = url.pathname
      .split('/')
      .map(segment => (isSecretSegment(segment) ? 'removed' : segment))
      .join('/')
    return url.toString()
  } catch {
    return ''
  }
}
