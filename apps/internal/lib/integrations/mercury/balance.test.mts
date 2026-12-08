// Run: npx tsx --test apps/internal/lib/integrations/mercury/balance.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { balancesAtCutoff, sumBalances } from './balance.ts'

const checking = { id: 'chk', name: 'Checking', currentBalance: 15200.01 }
const card = { id: 'card', name: 'Mercury IO credit', currentBalance: -189.94 }

test('today: the card balance comes off the total', () => {
  const accounts = balancesAtCutoff([checking, card], [], Date.now())
  assert.deepEqual(
    accounts.map(a => a.balance),
    [15200.01, -189.94]
  )
  assert.equal(sumBalances(accounts), 15010.07)
})

test('month end: card spending after the cutoff is backed out', () => {
  // Nov 30 midnight in Chicago. Autopay posted before it (evening of the
  // 30th), so the card owed nothing at month end.
  const cutoff = Date.parse('2026-12-01T06:00:00Z')
  const transactions = [
    { accountId: 'card', amount: 779.13, postedAt: '2026-12-01T02:50:46Z' },
    { accountId: 'card', amount: -53.92, postedAt: '2026-12-01T09:43:07Z' },
    { accountId: 'card', amount: -12.8, postedAt: '2026-12-01T16:08:13Z' },
    { accountId: 'card', amount: -81.61, postedAt: '2026-12-02T03:25:13Z' },
    { accountId: 'card', amount: -8.57, postedAt: '2026-12-02T03:25:38Z' },
    { accountId: 'card', amount: -33.04, postedAt: '2026-12-05T15:15:10Z' },
    { accountId: 'chk', amount: 500, postedAt: '2026-12-03T00:00:00Z' },
    { accountId: 'chk', amount: 100, postedAt: null },
  ]
  const accounts = balancesAtCutoff([checking, card], transactions, cutoff)
  assert.deepEqual(accounts, [
    { id: 'chk', name: 'Checking', balance: 14700.01 },
    { id: 'card', name: 'Mercury IO credit', balance: 0 },
  ])
  assert.ok(!Object.is(accounts[1]!.balance, -0))
})

test('month end: unpaid card spending before the cutoff stays owed', () => {
  const cutoff = Date.parse('2026-12-01T06:00:00Z')
  const accounts = balancesAtCutoff(
    [{ ...card, currentBalance: -120 }],
    [{ accountId: 'card', amount: -20, postedAt: '2026-12-02T00:00:00Z' }],
    cutoff
  )
  assert.equal(accounts[0]!.balance, -100)
})
