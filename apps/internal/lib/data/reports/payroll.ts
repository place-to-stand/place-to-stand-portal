import type { PayrollRow } from './types'

/** One person's hours on one client company, as the payroll query returns. */
export type PayrollClientHours = {
  userId: string
  fullName: string | null
  email: string
  avatarUrl: string | null
  updatedAt: string
  /** Null only for a CLIENT project with no company (should not happen). */
  companyId: string | null
  clientName: string | null
  totalHours: string | number | null
}

/** Hours are NUMERIC(8,2): settle float noise as they add up. */
const round2 = (value: number): number => Math.round(value * 100) / 100

function toHours(value: string | number | null): number {
  const n = Number(value ?? 0)
  return Number.isFinite(n) ? n : 0
}

/**
 * Folds the per-client payroll rows into one row per person, keeping each
 * person's clients (most hours first, then by name) for the breakdown. Pure,
 * so it can be tested without a database.
 */
export function groupPayrollByPerson(
  rows: PayrollClientHours[],
  ratePerHour: number
): PayrollRow[] {
  const people = new Map<string, PayrollRow>()
  for (const row of rows) {
    const hours = toHours(row.totalHours)
    let person = people.get(row.userId)
    if (!person) {
      person = {
        userId: row.userId,
        fullName: row.fullName,
        email: row.email,
        avatarUrl: row.avatarUrl,
        updatedAt: row.updatedAt,
        totalHours: 0,
        amount: 0,
        clients: [],
      }
      people.set(row.userId, person)
    }
    person.totalHours = round2(person.totalHours + hours)
    // A client with no hours would be a $0.00 line: leave it out.
    if (hours === 0) continue
    person.clients.push({
      companyId: row.companyId,
      clientName: row.clientName ?? 'No company',
      hours,
      amount: Math.round(hours * ratePerHour * 100) / 100,
    })
  }
  return Array.from(people.values()).map(person => ({
    ...person,
    amount: person.totalHours * ratePerHour,
    clients: person.clients.sort(
      (a, b) => b.hours - a.hours || a.clientName.localeCompare(b.clientName)
    ),
  }))
}
