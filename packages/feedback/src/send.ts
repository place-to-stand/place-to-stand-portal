import type { FeedbackType, SessionReplay } from './types'

type PostHogLike = {
  get_session_id?: () => string | null | undefined
  get_session_replay_url?: (options?: { withTimestamp?: boolean }) => string
}

/** The visitor's PostHog session, when the page loads PostHog as `window.posthog`. */
export function postHogSessionReplay(): SessionReplay | null {
  const posthog = (globalThis as { posthog?: PostHogLike }).posthog
  if (!posthog?.get_session_id) return null
  try {
    const sessionId = posthog.get_session_id() ?? null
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
  screenshot: File | null
  /** Milliseconds from opening the panel to sending. */
  elapsedMs: number
  replay: SessionReplay | null
}

export type SendResult = { ok: true; id: string } | { ok: false; error: string }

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
  set('pageUrl', window.location.href)
  set('pageTitle', document.title)
  set('viewport', `${window.innerWidth}x${window.innerHeight}`)
  set('language', navigator.language)
  // Reads the visitor's time zone; formats nothing.
  // oxlint-disable-next-line no-restricted-properties -- no portal date helpers on other sites
  set('timezone', Intl.DateTimeFormat().resolvedOptions().timeZone)
  set('posthogSessionId', draft.replay?.sessionId)
  set('posthogReplayUrl', draft.replay?.replayUrl)
  if (draft.screenshot) form.set('screenshot', draft.screenshot)

  let response: Response
  try {
    // Same-site pages send their cookies, so a signed-in portal user is
    // known; other sites send none, and the portal allows none.
    response = await fetch(endpoint, { method: 'POST', body: form })
  } catch {
    return { ok: false, error: 'Could not reach the server. Try again.' }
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
    error: body?.error ?? 'Something went wrong. Try again.',
  }
}
