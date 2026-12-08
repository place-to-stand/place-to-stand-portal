/**
 * Pure balance math for the Mercury client (`./api.ts`), split out so it can
 * be tested without the network.
 */

export type MercuryBalanceAccount = {
  id: string
  name: string
  /** Settled balance now. Negative on a credit account: the amount owed. */
  currentBalance: number
}

export type MercuryPostedTransaction = {
  accountId: string
  amount: number
  postedAt: string | null
}

const round2 = (value: number): number => Math.round(value * 100) / 100

/**
 * Each account's balance as it stood at `cutoffMs`: its current balance minus
 * every transaction that posted on it at or after the cutoff. Works the same
 * for depository and credit accounts, because Mercury signs both alike: a
 * card purchase is negative on the credit account, the autopay that clears
 * it is positive there and negative on checking.
 */
export function balancesAtCutoff(
  accounts: MercuryBalanceAccount[],
  transactions: MercuryPostedTransaction[],
  cutoffMs: number
): Array<{ id: string; name: string; balance: number }> {
  const laterByAccount = new Map<string, number>()
  for (const txn of transactions) {
    if (!txn.postedAt || Date.parse(txn.postedAt) < cutoffMs) continue
    laterByAccount.set(
      txn.accountId,
      (laterByAccount.get(txn.accountId) ?? 0) + txn.amount
    )
  }

  return accounts.map(account => ({
    id: account.id,
    name: account.name,
    // `+ 0` turns -0 into 0 so a cleared card never shows "−$0.00".
    balance:
      round2(account.currentBalance - (laterByAccount.get(account.id) ?? 0)) +
      0,
  }))
}

/** The combined balance of the accounts, to the cent. */
export function sumBalances(accounts: Array<{ balance: number }>): number {
  return round2(accounts.reduce((sum, a) => sum + a.balance, 0)) + 0
}
