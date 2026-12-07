import { NextResponse, type NextRequest } from 'next/server'

import { serverEnv } from '@/lib/env.server'
import { verifyIntakeToken } from '@/lib/integrations/verify-intake-token'
import { sendSecurityNotices } from '@/lib/security-notices/send'

/**
 * Vercel Cron (see vercel.json), every minute: mails the security notices
 * the database recorded (an authenticator app added, removed or reset),
 * with our template. See `sendSecurityNotices`.
 *
 * Auth: Vercel sends `Authorization: Bearer ${CRON_SECRET}`.
 */
export async function GET(request: NextRequest) {
  const authFailure = verifyIntakeToken(request, serverEnv.CRON_SECRET, 'Cron')
  if (authFailure) return authFailure

  try {
    const result = await sendSecurityNotices()
    return NextResponse.json({ ok: true, data: result })
  } catch (error) {
    console.error('Failed to send security notices', error)
    return NextResponse.json(
      { ok: false, error: 'Unable to send security notices.' },
      { status: 500 }
    )
  }
}
