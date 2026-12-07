import 'server-only'

import { isRenderedEmail, type RenderedEmail } from '@pts/email'

import { getResendClient } from '@/lib/email/resend'

type OutboundEmail = {
  from: string
  to: string | string[]
  cc?: string[]
  replyTo?: string
  /** From a template in `@pts/email`: nothing else can make one. */
  email: RenderedEmail
  /**
   * Resend deduplicates sends that share a key for 24 hours. Pass one when a
   * caller may legitimately retry after a lost response, so the retry cannot
   * become a second copy. Ignored by Mailpit.
   */
  idempotencyKey?: string
}

/**
 * Local Supabase runs Mailpit on this port. `supabase/config.toml` leaves
 * `smtp_port` commented out, so its HTTP send API is used instead: no SMTP
 * client, and no extra dependency.
 */
const MAILPIT_URL = 'http://127.0.0.1:54324'

/**
 * Sends through Resend when deployed, and into Mailpit when running locally.
 *
 * Local development has no verified Resend sender domain, so Resend would
 * refuse every local send with a 403. Routing local mail to Mailpit makes the
 * flow testable end to end and puts the invite next to Supabase's own emails.
 */
export async function sendEmail(message: OutboundEmail): Promise<void> {
  if (!isRenderedEmail(message.email)) {
    throw new Error(
      'sendEmail takes only an email a template in @pts/email made'
    )
  }
  if (process.env.NODE_ENV === 'production') {
    await sendViaResend(message)
    return
  }

  await sendViaMailpit(message)
}

async function sendViaResend(message: OutboundEmail): Promise<void> {
  const resend = getResendClient()

  const { error } = await resend.emails.send(
    {
      from: message.from,
      to: message.to,
      cc: message.cc?.length ? message.cc : undefined,
      replyTo: message.replyTo,
      subject: message.email.subject,
      text: message.email.text,
      html: message.email.html,
    },
    message.idempotencyKey
      ? { idempotencyKey: message.idempotencyKey }
      : undefined
  )

  if (error) {
    // Resend returns a plain object; keep its fields on a real Error.
    throw Object.assign(new Error(error.message), error)
  }
}

async function sendViaMailpit(message: OutboundEmail): Promise<void> {
  let response: Response

  try {
    response = await fetch(`${MAILPIT_URL}/api/v1/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        From: parseAddress(message.from),
        To: toList(message.to).map(email => ({ Email: email })),
        ...(message.cc?.length
          ? { Cc: message.cc.map(email => ({ Email: email })) }
          : {}),
        ...(message.replyTo ? { ReplyTo: [{ Email: message.replyTo }] } : {}),
        Subject: message.email.subject,
        Text: message.email.text,
        HTML: message.email.html,
      }),
    })
  } catch (cause) {
    // Explicit rather than silent: a caller that rolls back on send failure
    // should not be left guessing whether the mail server was simply down.
    throw new Error(
      `Unable to reach Mailpit at ${MAILPIT_URL}. Is local Supabase running?`,
      { cause }
    )
  }

  if (!response.ok) {
    throw new Error(
      `Mailpit rejected the message (HTTP ${response.status}): ${await response.text()}`
    )
  }
}

function toList(to: string | string[]): string[] {
  return Array.isArray(to) ? to : [to]
}

/** Splits `Name <addr@host>` into Mailpit's address shape. */
function parseAddress(value: string): { Email: string; Name?: string } {
  const match = value.match(/^\s*(.*?)\s*<([^>]+)>\s*$/)

  if (!match) {
    return { Email: value.trim() }
  }

  const [, name, email] = match
  return name ? { Email: email, Name: name } : { Email: email }
}
