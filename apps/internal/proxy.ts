import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'

import { REQUEST_PATH_HEADER } from '@/lib/auth/request-path'

const PUBLIC_PATHS = new Set([
  '/sign-in',
  '/unauthorized',
  '/forgot-password',
  '/reset-password',
  // Auth callbacks must run before a session exists — magic link (token_hash)
  // and OAuth (PKCE code) both land here carrying something to exchange. Gating
  // them on authentication bounces the visitor to /sign-in before the exchange
  // can happen, which reads as "the link did nothing". The routes verify their
  // own tokens.
  '/auth/',
  // Reached only after being signed out (strict provisioning), so by definition
  // the visitor is unauthenticated when it renders.
  '/account-not-set-up',
  '/share/',
  '/api/integrations/audit-responses',
  '/api/integrations/contact-submissions',
  '/api/integrations/subscribe-submissions',
  '/api/integrations/stripe',
  // Feedback widget intake: public by design; the route checks the project,
  // the website it came from, rate limits and spam itself.
  '/api/feedback',
  '/api/cron/',
  '/api/public/',
  // Machine surface for the `pts` CLI. Authenticates by bearer token rather
  // than a session cookie, so the cookie gate here would 302 every request to
  // /sign-in and hand the caller an HTML page instead of JSON. Every route
  // under this prefix must resolve its own user via `withCliAuth`
  // (lib/cli/handler.ts) — there is no edge-level fallback.
  '/api/cli/',
  // Remote MCP server. Same reasoning as the CLI: OAuth bearer
  // tokens, not cookies, and the route verifies them itself via `withMcpAuth`.
  // The discovery document must be readable before the client has a token.
  '/api/mcp',
  '/.well-known/oauth-protected-resource',
])
const FORCE_RESET_PATH = '/force-reset-password'
const TWO_FACTOR_PATH = '/two-factor'

/**
 * An entry ending in `/` covers everything under it. Any other entry is one
 * path plus its sub-paths, so `/api/mcp` doesn't make `/api/mcp-admin`
 * public.
 */
function matchesPublicPath(pathname: string, path: string): boolean {
  if (path.endsWith('/')) return pathname.startsWith(path)
  return pathname === path || pathname.startsWith(`${path}/`)
}

/**
 * Check authentication using Supabase Auth
 */
async function checkSupabaseAuth(req: NextRequest): Promise<{
  isAuthenticated: boolean
  mustResetPassword: boolean
  response: NextResponse
}> {
  // The page's own path, for guards that send a session on and back
  // (`requirePage` → the two-factor step). Set here so a client can't.
  const requestHeaders = new Headers(req.headers)
  requestHeaders.set(
    REQUEST_PATH_HEADER,
    req.nextUrl.pathname + req.nextUrl.search
  )
  const res = NextResponse.next({ request: { headers: requestHeaders } })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return req.cookies
            .getAll()
            .map(({ name, value }) => ({ name, value }))
        },
        setAll(cookies) {
          cookies.forEach(({ name, value, options }) => {
            res.cookies.set({ name, value, ...options })
          })
        },
      },
    }
  )

  // Verifies the JWT locally once the project is on asymmetric signing keys
  // (falls back to a getUser() round trip on the legacy HS256 secret). Still
  // refreshes an expired session and writes the new cookies onto `res`, which
  // is the one place in the request lifecycle that can set them.
  const { data, error: claimsError } = await supabase.auth.getClaims()

  // AuthSessionMissingError is expected for unauthenticated users - don't log it
  if (claimsError && claimsError.name !== 'AuthSessionMissingError') {
    console.error(
      'Failed to resolve Supabase session in middleware',
      claimsError
    )
  }

  const claims = claimsError ? null : data?.claims
  // app_metadata: only the service role writes it (lib/auth/must-reset-password.ts).
  const appMetadata = claims?.app_metadata as
    | { must_reset_password?: unknown }
    | undefined

  return {
    isAuthenticated: Boolean(claims?.sub),
    mustResetPassword: appMetadata?.must_reset_password === true,
    response: res,
  }
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Cross-site request forgery guard for cookie-authenticated route handlers.
 *
 * Server actions get an Origin check from Next.js itself; route handlers do
 * not. The Supabase cookie is SameSite=Lax, which already keeps it off
 * cross-site POSTs, so this is defence in depth: a state-changing request
 * that arrives with an Origin header from another site is rejected outright.
 * Requests without an Origin (same-origin fetches in older browsers, curl,
 * the CLI) pass through to their own auth.
 */
function isCrossSiteMutation(req: NextRequest): boolean {
  if (SAFE_METHODS.has(req.method)) return false
  const origin = req.headers.get('origin')
  if (!origin) return false

  // Compare hosts rather than full origins: the local portless proxy and
  // Vercel's edge terminate TLS, so the scheme the browser saw and the one
  // this request carries can legitimately differ.
  let originHost: string
  try {
    originHost = new URL(origin).host
  } catch {
    return true
  }
  const requestHost =
    req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? ''
  return originHost !== requestHost
}

export async function proxy(req: NextRequest) {
  const pathname = req.nextUrl.pathname

  const isPublic = [...PUBLIC_PATHS].some(path =>
    matchesPublicPath(pathname, path)
  )

  if (!isPublic && isCrossSiteMutation(req)) {
    return NextResponse.json(
      { ok: false, error: 'Cross-site request rejected' },
      { status: 403 }
    )
  }
  const { isAuthenticated, mustResetPassword, response } =
    await checkSupabaseAuth(req)

  if (!isAuthenticated && !isPublic) {
    const redirectUrl = req.nextUrl.clone()
    redirectUrl.pathname = '/sign-in'
    redirectUrl.searchParams.set(
      'redirect',
      req.nextUrl.pathname + req.nextUrl.search
    )

    return NextResponse.redirect(redirectUrl)
  }

  if (
    isAuthenticated &&
    mustResetPassword &&
    !pathname.startsWith(FORCE_RESET_PATH) &&
    // The reset needs the two-factor code first when an app is set up.
    pathname !== TWO_FACTOR_PATH
  ) {
    const resetUrl = req.nextUrl.clone()
    resetUrl.pathname = FORCE_RESET_PATH
    resetUrl.searchParams.set(
      'redirect',
      req.nextUrl.pathname + req.nextUrl.search
    )

    return NextResponse.redirect(resetUrl)
  }

  if (isAuthenticated && pathname === '/sign-in') {
    return NextResponse.redirect(new URL('/', req.url))
  }

  if (isAuthenticated && req.method === 'GET') {
    const legacy = legacySheetParamRedirect(req)
    if (legacy) return NextResponse.redirect(legacy)
  }

  return response
}

/**
 * Maps retired sheet params so old links keep working. `?client=<id>` is
 * the company's id, so it becomes
 * `?company=<id>` in place (the param's position is its place in the sheet
 * stack). `?user=<id>` needs a lookup, so it goes to `/settings/users`, which
 * opens that person.
 */
function legacySheetParamRedirect(req: NextRequest): URL | null {
  const { pathname, searchParams } = req.nextUrl
  if (pathname.startsWith('/api/')) return null

  if (searchParams.has('user') && pathname !== '/settings/users') {
    const url = req.nextUrl.clone()
    url.pathname = '/settings/users'
    url.search = ''
    url.searchParams.set('user', searchParams.get('user') ?? '')
    return url
  }

  if (!searchParams.has('client')) return null
  const url = req.nextUrl.clone()
  url.search = ''
  for (const [key, value] of searchParams) {
    if (key === 'client') {
      if (!url.searchParams.has('company'))
        url.searchParams.append('company', value)
    } else {
      url.searchParams.append(key, value)
    }
  }
  return url
}

export const config = {
  matcher: [
    // `icon` and `apple-icon` are the generated metadata routes (app/icon.tsx,
    // app/apple-icon.tsx). They carry no file extension, so without naming them
    // here they get gated like a page: a signed-out tab's icon request redirects
    // to /sign-in, the browser falls back to the static favicon.ico, and the DEV
    // band silently disappears from the sign-in screen only.
    '/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|opengraph-image|twitter-image|robots.txt|sitemap.xml|assets/|relay-HVAq/|.*\\.(?:png|jpg|jpeg|gif|svg|ico|webp)$).*)',
  ],
}
