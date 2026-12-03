// Run: npx tsx --test apps/internal/lib/data/reports/payroll.test.mts
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { groupPayrollByPerson, type PayrollClientHours } from './payroll.ts'

const ada = {
  userId: 'u-ada',
  fullName: 'Ada Lovelace',
  email: 'ada@example.com',
  avatarUrl: null,
  updatedAt: '2026-11-01T00:00:00Z',
}
const grace = {
  userId: 'u-grace',
  fullName: 'Grace Hopper',
  email: 'grace@example.com',
  avatarUrl: null,
  updatedAt: '2026-11-01T00:00:00Z',
}

const row = (
  person: typeof ada,
  clientName: string | null,
  totalHours: string | null
): PayrollClientHours => ({
  ...person,
  companyId: clientName ? `c-${clientName}` : null,
  clientName,
  totalHours,
})

test('one row per person, with clients most hours first', () => {
  const rows = groupPayrollByPerson(
    [
      row(ada, 'Harbor Pine', '5.25'),
      row(grace, 'Fieldnote', '3'),
      row(ada, 'Fieldnote', '12'),
      row(ada, 'Acme', '5.25'),
    ],
    90
  )
  assert.equal(rows.length, 2)
  const [first, second] = rows
  assert.equal(first.userId, 'u-ada')
  assert.equal(first.totalHours, 22.5)
  assert.equal(first.amount, 2025)
  assert.deepEqual(
    first.clients.map(c => [c.clientName, c.hours, c.amount]),
    [
      ['Fieldnote', 12, 1080],
      ['Acme', 5.25, 472.5],
      ['Harbor Pine', 5.25, 472.5],
    ]
  )
  assert.equal(second.totalHours, 3)
  assert.equal(second.clients.length, 1)
})

test('client lines add up to the person total', () => {
  const [person] = groupPayrollByPerson(
    [row(ada, 'A', '0.1'), row(ada, 'B', '0.2'), row(ada, 'C', '0.7')],
    90
  )
  assert.equal(person.totalHours, 1)
  const lines = person.clients.reduce((sum, c) => sum + c.amount, 0)
  assert.equal(Math.round(lines * 100), Math.round(person.amount * 100))
})

test('a missing company is named, a client with no hours is left out', () => {
  const [person] = groupPayrollByPerson(
    [row(ada, null, '2'), row(ada, 'Acme', null)],
    90
  )
  assert.equal(person.totalHours, 2)
  assert.deepEqual(
    person.clients.map(c => [c.clientName, c.companyId, c.hours]),
    [['No company', null, 2]]
  )
})
