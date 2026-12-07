import type { ConsoleEntry } from './diagnostics'
import { safeUrl } from './redact'
import type { FeedbackType, SessionReplay } from './types'

export type PostHogLike = {
  get_session_id?: () => string | null | undefined
  get_session_replay_url?: (options?: { withTimestamp?: boolean }) => string
}

/**
 * The visitor's PostHog session: from the `posthog` given, else the page's
 * `window.posthog`.
 */
export function postHogSessionReplay(
  posthog: PostHogLike | undefined = (globalThis as { posthog?: PostHogLike })
    .posthog
): SessionReplay | null {
  if (!posthog?.get_session_id) return null
  try {
    const sessionId = posthog.get_session_id() ?? null
    if (!sessionId) return null
    const replayUrl =
      posthog.get_session_replay_url?.({ withTimestamp: true }) ?? null
    return { sessionId, replayUrl }
  } catch {
    return null
  }
}

export type FeedbackDraft = {
  type: FeedbackType
  message: string
  name: string
  email: string
  /** The hidden field people never see; bots fill it in. */
  website: string
  /** The pictures in order, each with where it came from. */
  images: readonly { file: File; source: 'screenshot' | 'upload' }[]
  consoleLog: readonly ConsoleEntry[] | null
  /** Milliseconds from opening the panel to sending. */
  elapsedMs: number
  replay: SessionReplay | null
}

export type SendResult = { ok: true; id: string } | { ok: false; error: string }

/** The page's address with anything that may be a secret taken out. */
export const pageUrlToSend = (href: string) => safeUrl(href)

const SEND_TIMEOUT_MS = 30_000
/** What the portal reads of a console log; anything over is trimmed here. */
const CONSOLE_LOG_BUDGET = 60 * 1024

/**
 * The console log as JSON within the portal's limit: stacks go first,
 * oldest first, then the oldest lines, so the newest errors always arrive.
 */
export function consoleLogJson(
  entries: readonly ConsoleEntry[],
  budget = CONSOLE_LOG_BUDGET
): string | null {
  const kept = entries.map(entry => ({ ...entry }))
  let json = JSON.stringify(kept)
  for (const entry of kept) {
    if (json.length <= budget) break
    if (entry.stack) {
      delete entry.stack
      json = JSON.stringify(kept)
    }
  }
  while (json.length > budget && kept.length > 0) {
    kept.shift()
    json = JSON.stringify(kept)
  }
  return kept.length ? json : null
}

/** Posts one report to the portal and says what it answered. */
export async function sendFeedback(
  endpoint: string,
  projectKey: string,
  draft: FeedbackDraft
): Promise<SendResult> {
  const form = new FormData()
  const set = (key: string, value: string | null | undefined) => {
    if (value) form.set(key, value)
  }
  set('key', projectKey)
  set('type', draft.type)
  set('message', draft.message)
  set('name', draft.name.trim())
  set('email', draft.email.trim())
  set('website', draft.website)
  set('elapsedMs', String(Math.round(draft.elapsedMs)))
  set('pageUrl', pageUrlToSend(window.location.href))
  set('pageTitle', document.title)
  set('viewport', `${window.innerWidth}x${window.innerHeight}`)
  set('language', navigator.language)
  // Reads the visitor's time zone; formats nothing.
  // oxlint-disable-next-line no-restricted-properties -- no portal date helpers on other sites
  set('timezone', Intl.DateTimeFormat().resolvedOptions().timeZone)
  set('posthogSessionId', draft.replay?.sessionId)
  set('posthogReplayUrl', draft.replay?.replayUrl)
  const consoleLog = draft.consoleLog ? consoleLogJson(draft.consoleLog) : null
  if (consoleLog) form.set('consoleLog', consoleLog)
  for (const image of draft.images) {
    form.append('image', image.file)
    form.append('imageSource', image.source)
  }

  let response: Response
  try {
    // Same-site pages send their cookies, so a signed-in portal user is
    // known; other sites send none, and the portal allows none.
    response = await fetch(endpoint, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    })
  } catch {
    return {
      ok: false,
      error: 'Couldn’t send. Check your connection and try again.',
    }
  }
  const body = (await response.json().catch(() => null)) as {
    ok?: boolean
    error?: string
    data?: { id?: string }
  } | null
  if (response.ok && body?.ok && body.data?.id) {
    return { ok: true, id: body.data.id }
  }
  return {
    ok: false,
    error: body?.error ?? 'Couldn’t send. Try again in a moment.',
  }
}
