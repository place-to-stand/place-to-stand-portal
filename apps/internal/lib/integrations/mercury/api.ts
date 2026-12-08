/**
 * Thin client for the Mercury REST API, authenticated with the company's
 * read-only API token (MERCURY_API_TOKEN). Unlike Vercel/Supabase this is a
 * single shared connection: the bank balance is company data, not a person's.
 *
 * Every function takes the token as an argument; the server-side callers
 * (`lib/data/reports/profit-share.ts`, `lib/integrations/company-services.ts`)
 * read it from serverEnv.
 */

import { balancesAtCutoff, sumBalances } from './balance'

const MERCURY_API = 'https://api.mercury.com/api/v1'
const PAGE_LIMIT = 1000

export class MercuryApiError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message)
    this.name = 'MercuryApiError'
  }
}

type MercuryAccount = {
  id: string
  name: string
  kind: string
  status: string
  currentBalance: number
}

type MercuryCreditAccount = {
  id: string
  status: string
  /** Negative: the amount owed on the card. */
  currentBalance: number
}

type MercuryTransaction = {
  id: string
  accountId: string
  amount: number
  status: string
  postedAt: string | null
}

async function mercuryFetch<T>(token: string, path: string): Promise<T> {
  const response = await fetch(`${MERCURY_API}${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    cache: 'no-store',
  })

  if (!response.ok) {
    let message = `Mercury responded ${response.status}`
    try {
      const body = (await response.json()) as {
        errors?: { message?: string }
        message?: string
      }
      message = body.errors?.message ?? body.message ?? message
    } catch {
      // Body wasn't JSON; keep the status message.
    }
    throw new MercuryApiError(message, response.status)
  }

  return (await response.json()) as T
}

/** Active depository accounts (checking, savings). Credit accounts are not listed here. */
export async function fetchMercuryAccounts(
  token: string
): Promise<MercuryAccount[]> {
  const { accounts } = await mercuryFetch<{ accounts: MercuryAccount[] }>(
    token,
    `/accounts?limit=${PAGE_LIMIT}`
  )
  return accounts
    .filter(account => account.status === 'active')
    .map(account => ({
      id: account.id,
      name: account.name,
      kind: account.kind,
      status: account.status,
      currentBalance: account.currentBalance,
    }))
}

/**
 * Active Mercury IO credit card accounts. Their balances are negative (what
 * the card owes). Mercury gives them no name, so they get one here. Any
 * other error is thrown: leaving the card out would overstate the balance.
 */
export async function fetchMercuryCreditAccounts(
  token: string
): Promise<Array<{ id: string; name: string; currentBalance: number }>> {
  let accounts: MercuryCreditAccount[]
  try {
    ;({ accounts } = await mercuryFetch<{ accounts: MercuryCreditAccount[] }>(
      token,
      '/credit'
    ))
  } catch (error) {
    // An organization without Mercury IO has no credit endpoint to read.
    if (error instanceof MercuryApiError && error.status === 404) return []
    throw error
  }
  // Sorted by id so the numbering below is the same on every read.
  const active = accounts
    .filter(account => account.status === 'active')
    .sort((a, b) => a.id.localeCompare(b.id))
  return active.map((account, index) => ({
    id: account.id,
    name:
      active.length > 1
        ? `Mercury IO credit ${index + 1}`
        : 'Mercury IO credit',
    currentBalance: account.currentBalance,
  }))
}

/**
 * Every settled transaction posted on or after `postedStart` (YYYY-MM-DD),
 * across all accounts, walking Mercury's cursor pagination to the end.
 */
async function fetchPostedTransactionsSince(
  token: string,
  postedStart: string
): Promise<MercuryTransaction[]> {
  const all: MercuryTransaction[] = []
  let cursor: string | undefined

  for (;;) {
    const params = new URLSearchParams({
      postedStart,
      status: 'sent',
      limit: String(PAGE_LIMIT),
      order: 'asc',
    })
    if (cursor) params.set('start_after', cursor)

    const page = await mercuryFetch<{
      transactions: MercuryTransaction[]
      page?: { nextPage?: string }
    }>(token, `/transactions?${params.toString()}`)

    all.push(...page.transactions)
    cursor = page.page?.nextPage
    if (!cursor || page.transactions.length === 0) break
  }

  return all
}

export type MercuryBalanceAt = {
  /** The instant the balance is taken at (exclusive upper bound), ISO UTC. */
  cutoff: string
  accounts: Array<{ id: string; name: string; balance: number }>
  balance: number
  fetchedAt: string
}

/**
 * The combined Mercury balance as it stood at `cutoff`: checking and savings
 * plus the IO credit card, whose balance is negative (what the card owes),
 * so card spending not yet paid off is subtracted. Each account's balance is
 * its current (settled) balance minus every settled transaction that posted
 * on it at or after the cutoff. Pending transactions are not in the current
 * balance, so they are not backed out either.
 */
export async function fetchMercuryBalanceAt(
  token: string,
  cutoff: Date
): Promise<MercuryBalanceAt> {
  const [depository, credit] = await Promise.all([
    fetchMercuryAccounts(token),
    fetchMercuryCreditAccounts(token),
  ])
  const cutoffMs = cutoff.getTime()

  // postedStart is date-granular; start a day early and filter precisely.
  const postedStart = new Date(cutoffMs - 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10)
  const transactions =
    cutoffMs < Date.now()
      ? await fetchPostedTransactionsSince(token, postedStart)
      : []

  const balances = balancesAtCutoff(
    [...depository, ...credit],
    transactions,
    cutoffMs
  )

  return {
    cutoff: cutoff.toISOString(),
    accounts: balances,
    balance: sumBalances(balances),
    fetchedAt: new Date().toISOString(),
  }
}
