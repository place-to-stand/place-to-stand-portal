// permission: public — checks the signed-in user itself
import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import {
  AuthShell,
  authErrorClass,
  authLinkClass,
  authNoticeClass,
  authPrimaryButtonClass,
  authSecondaryButtonClass,
} from '@pts/portal-ui/auth-shell'

import { canUseInternalPortal } from '@/lib/auth/roles'
import { getCurrentUser, signInPathFor } from '@/lib/auth/session'
import { oauthClientName } from '@/lib/mcp/grants'
import {
  authorizationClientId,
  recordTwoFactorApproval,
} from '@/lib/mcp/two-factor-approvals'
import { isAllowedRedirect } from '@/lib/mcp/redirects'
import { getSupabaseServerClient } from '@/lib/supabase/server'

import { decideAuthorization } from './actions'
import { roleCan } from '@/lib/auth/capabilities'

export const metadata: Metadata = {
  title: 'Connect an app',
}

const ADMIN_ACCESS_SUMMARY =
  'It will act as you: read companies, clients and their billing, people, projects, tasks, leads, form submissions, invoices, hour blocks, time logs, the monthly close and activity, and create and update companies, people, tasks, task comments and leads.'

/** What a SALES user's consent grants: what the portal gives them. */
const SALES_ACCESS_SUMMARY =
  'It will act as you: read and update companies, people and leads, log lead updates, read their activity, and work tasks on the projects you belong to.'

function redirectHost(uri: string): string | null {
  try {
    return new URL(uri).hostname
  } catch {
    return null
  }
}

/**
 * OAuth consent screen for Supabase Auth's OAuth 2.1 server.
 * Supabase redirects here with an `authorization_id`; the proxy has already
 * sent signed-out visitors through `/sign-in` and back.
 */
export default async function OAuthConsentPage({
  searchParams,
}: PageProps<'/oauth/consent'>) {
  const params = (await searchParams) as {
    authorization_id?: string
    error?: string
  }
  const authorizationId = params.authorization_id

  const user = await getCurrentUser()

  if (!user) {
    const back = `/oauth/consent?authorization_id=${encodeURIComponent(authorizationId ?? '')}`
    redirect(await signInPathFor(back))
  }

  if (!authorizationId) {
    return (
      <AuthShell
        label='Internal Portal'
        title='Nothing to approve'
        description='This link is missing its authorization request. Start the connection again from the app.'
      >
        {null}
      </AuthShell>
    )
  }

  if (!canUseInternalPortal(user.role)) {
    return (
      <AuthShell
        label='Internal Portal'
        title='Staff only'
        description='Only admin and sales staff can connect apps to the portal.'
        footer={
          <Link className={authLinkClass} href='/'>
            Back to the portal
          </Link>
        }
      >
        {null}
      </AuthShell>
    )
  }

  const supabase = getSupabaseServerClient()
  const { data, error } =
    await supabase.auth.oauth.getAuthorizationDetails(authorizationId)

  if (error || !data) {
    return (
      <AuthShell
        label='Internal Portal'
        title='Unable to load request'
        description='This authorization request has expired or is no longer valid. Start the connection again from the app.'
      >
        {null}
      </AuthShell>
    )
  }

  const target =
    'authorization_id' in data ? data.redirect_uri : data.redirect_url

  if (!isAllowedRedirect(target)) {
    return (
      <AuthShell
        label='Internal Portal'
        title='App not allowed'
        description={`This app would send your access to ${redirectHost(target) ?? 'an unknown address'}. Only Claude (claude.ai, Claude Code), ChatGPT and apps on your own machine can be connected.`}
        footer={
          <Link className={authLinkClass} href='/'>
            Back to the portal
          </Link>
        }
      >
        {null}
      </AuthShell>
    )
  }

  // Already consented: Supabase approves it straight away. This page needs
  // a full two-factor sign-in, so record it as the action does.
  if (!('authorization_id' in data)) {
    try {
      const clientId = await authorizationClientId(authorizationId)
      if (clientId) await recordTwoFactorApproval(user.id, clientId)
    } catch (cause) {
      console.error('Unable to record the two-factor approval', cause)
    }
    redirect(data.redirect_url)
  }

  const host = redirectHost(data.redirect_uri)

  return (
    <AuthShell
      wide
      label='Internal Portal'
      title={`Connect ${oauthClientName(data.client)}`}
      description={
        roleCan(user.role, 'portal.admin')
          ? ADMIN_ACCESS_SUMMARY
          : SALES_ACCESS_SUMMARY
      }
    >
      <div className='space-y-4'>
        {params.error ? (
          <p className={authErrorClass}>
            Unable to record your decision. Try again.
          </p>
        ) : null}

        <p className={authNoticeClass}>
          Signed in as {user.email}. Returns to{' '}
          <span className='font-mono'>{host ?? data.redirect_uri}</span>.
        </p>

        <form action={decideAuthorization} className='space-y-2'>
          <input type='hidden' name='authorizationId' value={authorizationId} />
          <button
            type='submit'
            name='decision'
            value='approve'
            className={authPrimaryButtonClass}
          >
            Connect app
          </button>
          <button
            type='submit'
            name='decision'
            value='deny'
            className={authSecondaryButtonClass}
          >
            Cancel
          </button>
        </form>
      </div>
    </AuthShell>
  )
}
