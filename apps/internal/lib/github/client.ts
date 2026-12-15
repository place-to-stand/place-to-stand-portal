import { eq, and, isNull } from 'drizzle-orm'
import { db } from '@/lib/db'
import { oauthConnections } from '@/lib/db/schema'
import { decryptToken } from '@/lib/oauth/encryption'
import { markConnectionNeedsReauth } from '@/lib/oauth/needs-reauth'

export { resolveRepoLinkAuth } from './resolve-auth'

/**
 * A connection id, a resolved token (with the connection it came from, when
 * it's a person's saved sign-in), or nothing for the person's first one.
 */
export type GitHubAuth =
  | string
  | { token: string; connectionId?: string }
  | undefined

const GITHUB_API_BASE = 'https://api.github.com'

interface GitHubRepo {
  id: number
  name: string
  full_name: string
  owner: { login: string; avatar_url: string }
  default_branch: string
  private: boolean
  description: string | null
  html_url: string
  permissions?: {
    admin: boolean
    push: boolean
    pull: boolean
  }
}

interface GitHubBranch {
  name: string
  commit: {
    sha: string
    url: string
  }
  protected: boolean
}

/**
 * Get GitHub access token for a specific connection
 */
async function getGitHubToken(
  userId: string,
  connectionId?: string
): Promise<{ token: string; connectionId: string }> {
  const conditions = [
    eq(oauthConnections.userId, userId),
    eq(oauthConnections.provider, 'GITHUB'),
    eq(oauthConnections.status, 'ACTIVE'),
    isNull(oauthConnections.deletedAt),
  ]

  if (connectionId) {
    conditions.push(eq(oauthConnections.id, connectionId))
  }

  const [connection] = await db
    .select()
    .from(oauthConnections)
    .where(and(...conditions))
    .limit(1)

  if (!connection) {
    throw new Error('No active GitHub connection')
  }

  return {
    token: decryptToken(connection.accessToken),
    connectionId: connection.id,
  }
}

/**
 * Make authenticated GitHub API request
 */
async function githubFetch<T>(
  userId: string,
  endpoint: string,
  options: RequestInit = {},
  auth?: GitHubAuth
): Promise<T> {
  const { token, connectionId } =
    typeof auth === 'object' && auth !== null
      ? auth
      : await getGitHubToken(userId, auth)

  const response = await fetch(`${GITHUB_API_BASE}${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github.v3+json',
      ...options.headers,
    },
  })

  if (!response.ok) {
    // 401 means GitHub refused the saved sign-in (revoked or expired). An app
    // installation token has no connection id and isn't the owner's to fix.
    if (response.status === 401 && connectionId) {
      await markConnectionNeedsReauth(connectionId, 'GitHub refused the token')
    }
    const error = await response.text()
    throw new Error(`GitHub API error (${response.status}): ${error}`)
  }

  return response.json()
}

/**
 * List repositories user has access to
 */
export async function listUserRepos(
  userId: string,
  options: { page?: number; perPage?: number; connectionId?: string } = {}
): Promise<GitHubRepo[]> {
  const { page = 1, perPage = 100, connectionId } = options

  return githubFetch(
    userId,
    `/user/repos?sort=updated&per_page=${perPage}&page=${page}`,
    {},
    connectionId
  )
}

/**
 * Get single repository details
 */
export async function getRepo(
  userId: string,
  owner: string,
  repo: string,
  auth?: GitHubAuth
): Promise<GitHubRepo> {
  return githubFetch(userId, `/repos/${owner}/${repo}`, {}, auth)
}

/**
 * Get repository branches
 */
export async function listBranches(
  userId: string,
  owner: string,
  repo: string,
  auth?: GitHubAuth
): Promise<GitHubBranch[]> {
  return githubFetch(userId, `/repos/${owner}/${repo}/branches`, {}, auth)
}

/**
 * Get the default connection ID for a user
 */
export async function getDefaultConnectionId(
  userId: string
): Promise<string | null> {
  const [connection] = await db
    .select({ id: oauthConnections.id })
    .from(oauthConnections)
    .where(
      and(
        eq(oauthConnections.userId, userId),
        eq(oauthConnections.provider, 'GITHUB'),
        eq(oauthConnections.status, 'ACTIVE'),
        isNull(oauthConnections.deletedAt)
      )
    )
    .limit(1)

  return connection?.id ?? null
}
