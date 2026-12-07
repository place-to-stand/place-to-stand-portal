import { billingTypeAsOfSql } from '@pts/db/terms'
import { billedInMonth } from '@pts/db/client-state'
import {
  personAvatarOf,
  personAvatarSql,
  personNameOf,
  personNameSql,
} from '@pts/db/names'
import 'server-only'

import {
  aliasedTable,
  and,
  eq,
  gte,
  isNotNull,
  isNull,
  lte,
  or,
  sql,
} from 'drizzle-orm'

import { db } from '@/lib/db'
import {
  companies,
  commissionTermClosers,
  contacts,
  hourBlocks,
  invoices,
  projects,
  timeLogs,
  users,
} from '@/lib/db/schema'
import { liveDuring, roleAsOfSql } from '@/lib/queries/users/role-terms'
import {
  commissionTermIdAsOfSql,
  originationContactIdAsOfSql,
  originationUserIdAsOfSql,
} from '@/lib/queries/companies/billing/commission-terms'
import type { MonthCursor } from '@/lib/data/reports/types'

/**
 * Billing type is resolved AS OF the report period — the newest
 * `billing_terms.effective_from` <= period start wins, so editing a
 * client's billing type never rewrites already-rendered historical months.
 * NULL resolution (no term at or before the period) fails both comparisons
 * and excludes the client from that month.
 *
 * Closers and origination resolve the same way from `commission_terms`
 * (closer rows hang off the resolved term): the commission joins
 * below match on the as-of assignment, never on the newest term, so
 * reassigning a closer today leaves every closed month exactly as it was paid.
 */
/*
 * Which months count which client work (the close's billing rule):
 *
 * - Prepaid hour blocks count in their billing month (the month bought),
 *   whether or not the company is billed that month: the money came in. So
 *   the hour-block queries (Billing In prepaid, and origination and closer
 *   commission on blocks) do not filter on `billedInMonth`.
 * - Net 30 time counts only in months the company is billed
 *   (`billedInMonth`): hours logged in a month it isn't billed are never
 *   invoiced.
 * - Payroll counts all client work by the month it was worked (see
 *   `fetchEmployeePayroll`).
 */
function isPrepaidAsOf(periodStart: string) {
  return sql`${billingTypeAsOfSql(periodStart)} = 'prepaid'`
}

function isNet30AsOf(periodStart: string) {
  return sql`${billingTypeAsOfSql(periodStart)} = 'net_30'`
}

type PayrollQueryRow = {
  userId: string
  fullName: string | null
  email: string
  avatarUrl: string | null
  updatedAt: string
  /** Null only for a CLIENT project with no company (should not happen). */
  companyId: string | null
  clientName: string | null
  totalHours: string | null
}

type OriginatorKind = 'user' | 'contact'

type OriginationQueryRow = {
  originatorKind: OriginatorKind
  originatorId: string
  originatorName: string
  originatorEmail: string | null
  /** Populated only for user originators so we can render their avatar. */
  originatorAvatarUrl: string | null
  originatorUpdatedAt: string | null
  companyId: string
  clientName: string
  clientBillingType: 'prepaid' | 'net_30'
  hours: string | null
}

type CloserQueryRow = {
  closerKind: 'user' | 'contact'
  closerId: string
  closerName: string
  closerEmail: string
  /** Users only. */
  closerAvatarUrl: string | null
  closerUpdatedAt: string | null
  /** Share of the closer rate this closer takes on this client (0–100]. */
  sharePercent: number
  companyId: string
  clientName: string
  clientBillingType: 'prepaid' | 'net_30'
  /** The client's full billing hours — the data layer applies the share. */
  hours: string | null
}

type PrepaidBillingQueryRow = {
  companyId: string
  clientName: string
  totalHours: string | null
}

type Net30QueryRow = {
  companyId: string
  clientName: string
  totalHours: string | null
}

/**
 * Fetches employee payroll data for ADMIN users who logged time on CLIENT
 * projects in the given date range. Deliberately no `billedInMonth`: payroll
 * counts all client work by the month it was worked, whether or not the
 * client was billed that month. Non-client time (PERSONAL, INTERNAL) is
 * excluded because it isn't billable and therefore can't fund a payroll
 * payout from the partner formula.
 *
 * One row per person per client company, so the close can show which
 * clients each person's hours went to. Returns raw hours — the caller sums
 * them per person and multiplies by the period's payroll rate from the
 * partner rate schedule.
 */
export async function fetchEmployeePayroll(
  startDate: string,
  endDate: string
): Promise<PayrollQueryRow[]> {
  const rows = await db
    .select({
      userId: users.id,
      fullName: personNameSql,
      email: users.email,
      avatarUrl: personAvatarSql,
      updatedAt: users.updatedAt,
      companyId: companies.id,
      clientName: companies.name,
      totalHours: sql<string | null>`SUM(${timeLogs.hours})`,
    })
    .from(timeLogs)
    .innerJoin(users, eq(timeLogs.userId, users.id))
    .innerJoin(projects, eq(projects.id, timeLogs.projectId))
    .leftJoin(companies, eq(companies.id, projects.companyId))
    .where(
      and(
        sql`${roleAsOfSql(startDate)} = 'ADMIN'`,
        eq(projects.type, 'CLIENT'),
        isNull(timeLogs.deletedAt),
        liveDuring(users.deletedAt, startDate),
        isNull(projects.deletedAt),
        gte(timeLogs.loggedOn, startDate),
        lte(timeLogs.loggedOn, endDate)
      )
    )
    .groupBy(
      users.id,
      personNameSql,
      users.email,
      personAvatarSql,
      users.updatedAt,
      companies.id,
      companies.name
    )

  return rows as PayrollQueryRow[]
}

/**
 * Fetches the total billable work hours (admin hours logged on CLIENT
 * projects) for the period — the "accrual" basis behind the Work Billable
 * card (`work_billable_total = hours × billablePerHour`), shown for payroll
 * context. Like payroll, deliberately no `billedInMonth`: all client work
 * counts by the month it was worked, billed or not.
 */
export async function fetchBillableWorkHours(
  startDate: string,
  endDate: string
): Promise<number> {
  const [row] = await db
    .select({
      totalHours: sql<string | null>`SUM(${timeLogs.hours})`,
    })
    .from(timeLogs)
    .innerJoin(users, eq(timeLogs.userId, users.id))
    .innerJoin(projects, eq(projects.id, timeLogs.projectId))
    .where(
      and(
        sql`${roleAsOfSql(startDate)} = 'ADMIN'`,
        eq(projects.type, 'CLIENT'),
        isNull(timeLogs.deletedAt),
        liveDuring(users.deletedAt, startDate),
        isNull(projects.deletedAt),
        gte(timeLogs.loggedOn, startDate),
        lte(timeLogs.loggedOn, endDate)
      )
    )

  const parsed = Number(row?.totalHours ?? '0')
  return Number.isFinite(parsed) ? parsed : 0
}

/**
 * Fetches origination commission rows on a BILLING basis — the same
 * population we count for "Billing In":
 *
 *   Prepaid → hour_blocks.hours_purchased (in the block's billing month)
 *   Net_30  → time_logs.hours on net_30 client projects (when work is logged)
 *
 * Payroll stays on a work basis (time_logs on client projects); origination
 * and closer commission are bound to cash events because the firm pays them
 * out of incoming billing, not out of accrued work. So the payouts side of
 * the monthly close does not reconcile with work_billable_total in a single
 * month — that's expected. House is the firm's nominal share of billing
 * hours, not a cash residual.
 *
 * Runs 4 queries in parallel:
 *   1. Prepaid × user-originated (from hour_blocks)
 *   2. Prepaid × contact-originated (from hour_blocks)
 *   3. Net_30 × user-originated (from time_logs via projects)
 *   4. Net_30 × contact-originated (from time_logs via projects)
 */
export async function fetchOriginationCommissions(
  startDate: string,
  endDate: string
): Promise<OriginationQueryRow[]> {
  const [prepaidUser, prepaidContact, net30User, net30Contact] =
    await Promise.all([
      // 1. Prepaid + internal user originator (from hour_blocks)
      db
        .select({
          originatorId: users.id,
          originatorName: personNameSql,
          originatorEmail: users.email,
          originatorAvatarUrl: personAvatarSql,
          originatorUpdatedAt: users.updatedAt,
          companyId: companies.id,
          clientName: companies.name,
          hours: sql<string | null>`SUM(${hourBlocks.hoursPurchased})`,
        })
        .from(hourBlocks)
        .innerJoin(companies, eq(hourBlocks.companyId, companies.id))
        .innerJoin(users, eq(originationUserIdAsOfSql(startDate), users.id))
        .where(
          and(
            isPrepaidAsOf(startDate),
            isNull(hourBlocks.deletedAt),
            liveDuring(users.deletedAt, startDate),
            gte(hourBlocks.billingMonth, startDate),
            lte(hourBlocks.billingMonth, endDate)
          )
        )
        .groupBy(
          users.id,
          personNameSql,
          users.email,
          personAvatarSql,
          users.updatedAt,
          companies.id,
          companies.name
        ),

      // 2. Prepaid + external contact referrer (from hour_blocks)
      db
        .select({
          originatorId: contacts.id,
          originatorName: contacts.name,
          originatorEmail: contacts.email,
          companyId: companies.id,
          clientName: companies.name,
          hours: sql<string | null>`SUM(${hourBlocks.hoursPurchased})`,
        })
        .from(hourBlocks)
        .innerJoin(companies, eq(hourBlocks.companyId, companies.id))
        .innerJoin(
          contacts,
          eq(originationContactIdAsOfSql(startDate), contacts.id)
        )
        .where(
          and(
            isPrepaidAsOf(startDate),
            isNull(hourBlocks.deletedAt),
            liveDuring(contacts.deletedAt, startDate),
            gte(hourBlocks.billingMonth, startDate),
            lte(hourBlocks.billingMonth, endDate)
          )
        )
        .groupBy(
          contacts.id,
          contacts.name,
          contacts.email,
          companies.id,
          companies.name
        ),

      // 3. Net_30 + internal user originator (from time_logs on client projects)
      db
        .select({
          originatorId: users.id,
          originatorName: personNameSql,
          originatorEmail: users.email,
          originatorAvatarUrl: personAvatarSql,
          originatorUpdatedAt: users.updatedAt,
          companyId: companies.id,
          clientName: companies.name,
          hours: sql<string | null>`SUM(${timeLogs.hours})`,
        })
        .from(timeLogs)
        .innerJoin(projects, eq(timeLogs.projectId, projects.id))
        .innerJoin(companies, eq(projects.companyId, companies.id))
        .innerJoin(users, eq(originationUserIdAsOfSql(startDate), users.id))
        .where(
          and(
            isNet30AsOf(startDate),
            eq(projects.type, 'CLIENT'),
            isNull(timeLogs.deletedAt),
            isNull(projects.deletedAt),
            billedInMonth(startDate),
            liveDuring(users.deletedAt, startDate),
            gte(timeLogs.loggedOn, startDate),
            lte(timeLogs.loggedOn, endDate)
          )
        )
        .groupBy(
          users.id,
          personNameSql,
          users.email,
          personAvatarSql,
          users.updatedAt,
          companies.id,
          companies.name
        ),

      // 4. Net_30 + external contact referrer (from time_logs on client projects)
      db
        .select({
          originatorId: contacts.id,
          originatorName: contacts.name,
          originatorEmail: contacts.email,
          companyId: companies.id,
          clientName: companies.name,
          hours: sql<string | null>`SUM(${timeLogs.hours})`,
        })
        .from(timeLogs)
        .innerJoin(projects, eq(timeLogs.projectId, projects.id))
        .innerJoin(companies, eq(projects.companyId, companies.id))
        .innerJoin(
          contacts,
          eq(originationContactIdAsOfSql(startDate), contacts.id)
        )
        .where(
          and(
            isNet30AsOf(startDate),
            eq(projects.type, 'CLIENT'),
            isNull(timeLogs.deletedAt),
            isNull(projects.deletedAt),
            billedInMonth(startDate),
            liveDuring(contacts.deletedAt, startDate),
            gte(timeLogs.loggedOn, startDate),
            lte(timeLogs.loggedOn, endDate)
          )
        )
        .groupBy(
          contacts.id,
          contacts.name,
          contacts.email,
          companies.id,
          companies.name
        ),
    ])

  const rows: OriginationQueryRow[] = []

  for (const row of prepaidUser) {
    rows.push({
      originatorKind: 'user',
      originatorId: row.originatorId,
      originatorName: row.originatorName ?? row.originatorEmail,
      originatorEmail: row.originatorEmail,
      originatorAvatarUrl: row.originatorAvatarUrl,
      originatorUpdatedAt: row.originatorUpdatedAt,
      companyId: row.companyId,
      clientName: row.clientName,
      clientBillingType: 'prepaid',
      hours: row.hours,
    })
  }
  for (const row of prepaidContact) {
    rows.push({
      originatorKind: 'contact',
      originatorId: row.originatorId,
      originatorName: row.originatorName ?? row.originatorEmail,
      originatorEmail: row.originatorEmail,
      originatorAvatarUrl: null,
      originatorUpdatedAt: null,
      companyId: row.companyId,
      clientName: row.clientName,
      clientBillingType: 'prepaid',
      hours: row.hours,
    })
  }
  for (const row of net30User) {
    rows.push({
      originatorKind: 'user',
      originatorId: row.originatorId,
      originatorName: row.originatorName ?? row.originatorEmail,
      originatorEmail: row.originatorEmail,
      originatorAvatarUrl: row.originatorAvatarUrl,
      originatorUpdatedAt: row.originatorUpdatedAt,
      companyId: row.companyId,
      clientName: row.clientName,
      clientBillingType: 'net_30',
      hours: row.hours,
    })
  }
  for (const row of net30Contact) {
    rows.push({
      originatorKind: 'contact',
      originatorId: row.originatorId,
      originatorName: row.originatorName ?? row.originatorEmail,
      originatorEmail: row.originatorEmail,
      originatorAvatarUrl: null,
      originatorUpdatedAt: null,
      companyId: row.companyId,
      clientName: row.clientName,
      clientBillingType: 'net_30',
      hours: row.hours,
    })
  }

  return rows
}

/**
 * Fetches closer commission rows on the same BILLING basis as
 * `fetchOriginationCommissions`. Closers are paid out of cash events, not
 * accrued work.
 *
 *   Prepaid → hour_blocks.hours_purchased
 *   Net_30  → time_logs.hours on net_30 client projects
 *
 * One row per (closer, client): the as-of term's closer rows, each an admin
 * user or a contact with a share of the closer rate. Clients whose as-of term
 * has no closers are simply absent here, and an archived closer's row is
 * dropped; the data layer reports the unpaid share under House (estimated).
 */
export async function fetchCloserCommissions(
  startDate: string,
  endDate: string
): Promise<CloserQueryRow[]> {
  const closerUsers = aliasedTable(users, 'closer_users')
  const closerContacts = aliasedTable(contacts, 'closer_contacts')

  const closerFields = {
    closerUserId: commissionTermClosers.closerUserId,
    closerContactId: commissionTermClosers.closerContactId,
    sharePercent: commissionTermClosers.sharePercent,
    userName: personNameOf('closer_users'),
    userEmail: closerUsers.email,
    userAvatarUrl: personAvatarOf('closer_users'),
    userUpdatedAt: closerUsers.updatedAt,
    contactName: closerContacts.name,
    contactEmail: closerContacts.email,
    companyId: companies.id,
    clientName: companies.name,
  }
  const closerGroupBy = [
    commissionTermClosers.id,
    commissionTermClosers.closerUserId,
    commissionTermClosers.closerContactId,
    commissionTermClosers.sharePercent,
    personNameOf('closer_users'),
    closerUsers.email,
    personAvatarOf('closer_users'),
    closerUsers.updatedAt,
    closerContacts.name,
    closerContacts.email,
    companies.id,
    companies.name,
  ] as const
  const termClosersJoin = and(
    eq(commissionTermClosers.termId, commissionTermIdAsOfSql(startDate)),
    isNull(commissionTermClosers.deletedAt)
  )
  // A closer is paid only while their user/contact record is live — same rule
  // the origination joins apply.
  const payableCloser = or(
    and(
      isNotNull(closerUsers.id),
      liveDuring(closerUsers.deletedAt, startDate)
    ),
    and(
      isNotNull(closerContacts.id),
      liveDuring(closerContacts.deletedAt, startDate)
    )
  )

  const [prepaid, net30] = await Promise.all([
    // Prepaid: hour_blocks per closer row
    db
      .select({
        ...closerFields,
        hours: sql<string | null>`SUM(${hourBlocks.hoursPurchased})`,
      })
      .from(hourBlocks)
      .innerJoin(companies, eq(hourBlocks.companyId, companies.id))
      .innerJoin(commissionTermClosers, termClosersJoin)
      .leftJoin(
        closerUsers,
        eq(commissionTermClosers.closerUserId, closerUsers.id)
      )
      .leftJoin(
        closerContacts,
        eq(commissionTermClosers.closerContactId, closerContacts.id)
      )
      .where(
        and(
          isPrepaidAsOf(startDate),
          isNull(hourBlocks.deletedAt),
          payableCloser,
          gte(hourBlocks.billingMonth, startDate),
          lte(hourBlocks.billingMonth, endDate)
        )
      )
      .groupBy(...closerGroupBy),

    // Net_30: time_logs on client projects per closer row
    db
      .select({
        ...closerFields,
        hours: sql<string | null>`SUM(${timeLogs.hours})`,
      })
      .from(timeLogs)
      .innerJoin(projects, eq(timeLogs.projectId, projects.id))
      .innerJoin(companies, eq(projects.companyId, companies.id))
      .innerJoin(commissionTermClosers, termClosersJoin)
      .leftJoin(
        closerUsers,
        eq(commissionTermClosers.closerUserId, closerUsers.id)
      )
      .leftJoin(
        closerContacts,
        eq(commissionTermClosers.closerContactId, closerContacts.id)
      )
      .where(
        and(
          isNet30AsOf(startDate),
          eq(projects.type, 'CLIENT'),
          isNull(timeLogs.deletedAt),
          isNull(projects.deletedAt),
          billedInMonth(startDate),
          payableCloser,
          gte(timeLogs.loggedOn, startDate),
          lte(timeLogs.loggedOn, endDate)
        )
      )
      .groupBy(...closerGroupBy),
  ])

  type CloserSelectRow = (typeof prepaid)[number]
  const toRow = (
    row: CloserSelectRow,
    clientBillingType: 'prepaid' | 'net_30'
  ): CloserQueryRow => {
    const isUser = row.closerUserId !== null
    // Both email columns are NOT NULL; the outer joins only widen the type.
    const email = (isUser ? row.userEmail : row.contactEmail) ?? ''
    return {
      closerKind: isUser ? 'user' : 'contact',
      closerId: (row.closerUserId ?? row.closerContactId) as string,
      closerName:
        (isUser ? row.userName : row.contactName)?.trim() || email || 'Unknown',
      closerEmail: email,
      closerAvatarUrl: isUser ? row.userAvatarUrl : null,
      closerUpdatedAt: isUser ? row.userUpdatedAt : null,
      sharePercent: Number(row.sharePercent),
      companyId: row.companyId,
      clientName: row.clientName,
      clientBillingType,
      hours: row.hours,
    }
  }

  return [
    ...prepaid.map(row => toRow(row, 'prepaid')),
    ...net30.map(row => toRow(row, 'net_30')),
  ]
}

/**
 * Fetches billing data for prepaid clients based on hour blocks purchased in
 * the given date range. Returns raw hours — the caller multiplies by the
 * period's billable rate from the partner rate schedule.
 */
export async function fetchPrepaidBilling(
  startDate: string,
  endDate: string
): Promise<PrepaidBillingQueryRow[]> {
  const rows = await db
    .select({
      companyId: companies.id,
      clientName: companies.name,
      totalHours: sql<string | null>`SUM(${hourBlocks.hoursPurchased})`,
    })
    .from(hourBlocks)
    .innerJoin(companies, eq(hourBlocks.companyId, companies.id))
    .where(
      and(
        isPrepaidAsOf(startDate),
        isNull(hourBlocks.deletedAt),
        gte(hourBlocks.billingMonth, startDate),
        lte(hourBlocks.billingMonth, endDate)
      )
    )
    .groupBy(companies.id, companies.name)

  return rows as PrepaidBillingQueryRow[]
}

type SalesTaxQueryRow = {
  invoiceId: string
  invoiceNumber: string | null
  companyId: string
  clientName: string
  paidOn: string
  subtotal: string
  taxRate: string | null
  taxAmount: string
}

/**
 * Fetches every paid invoice that carried sales tax, by the UTC day it was
 * paid — the same clock the webhook uses to date the hour blocks behind
 * Billing In, so the tax lands in the month its revenue does. The amounts are
 * the ones copied onto the Stripe PaymentIntent's metadata at checkout.
 */
export async function fetchSalesTaxCollected(
  startDate: string,
  endDate: string
): Promise<SalesTaxQueryRow[]> {
  const paidOn = sql<string>`(${invoices.paidAt} AT TIME ZONE 'UTC')::date`

  const rows = await db
    .select({
      invoiceId: invoices.id,
      invoiceNumber: invoices.invoiceNumber,
      companyId: companies.id,
      clientName: companies.name,
      paidOn: sql<string>`${paidOn}::text`,
      subtotal: invoices.subtotal,
      taxRate: invoices.taxRate,
      taxAmount: sql<string>`${invoices.taxAmount}`,
    })
    .from(invoices)
    .innerJoin(companies, eq(invoices.companyId, companies.id))
    .where(
      and(
        eq(invoices.status, 'PAID'),
        isNull(invoices.deletedAt),
        isNotNull(invoices.paidAt),
        sql`${invoices.taxAmount} > 0`,
        gte(paidOn, startDate),
        lte(paidOn, endDate)
      )
    )
    .orderBy(invoices.paidAt)

  return rows
}

/**
 * Fetches billing data for net_30 clients based on time logged in the given
 * date range. Returns raw hours — the caller multiplies by the period's
 * billable rate from the partner rate schedule.
 */
export async function fetchNet30Billing(
  startDate: string,
  endDate: string
): Promise<Net30QueryRow[]> {
  const rows = await db
    .select({
      companyId: companies.id,
      clientName: companies.name,
      totalHours: sql<string | null>`SUM(${timeLogs.hours})`,
    })
    .from(timeLogs)
    .innerJoin(projects, eq(timeLogs.projectId, projects.id))
    .innerJoin(companies, eq(projects.companyId, companies.id))
    .where(
      and(
        isNet30AsOf(startDate),
        // Every other net_30 query (origination, closer) scopes to CLIENT
        // projects. Without it this one counts hours the commission sections
        // never see, inflating Billing In and House against nothing.
        eq(projects.type, 'CLIENT'),
        isNull(timeLogs.deletedAt),
        isNull(projects.deletedAt),
        billedInMonth(startDate),
        gte(timeLogs.loggedOn, startDate),
        lte(timeLogs.loggedOn, endDate)
      )
    )
    .groupBy(companies.id, companies.name)

  return rows as Net30QueryRow[]
}

/**
 * Fetches the date bounds for the report based on earliest data across all
 * sources. Returns min cursor (earliest month with data) and max cursor
 * (current month).
 */
export async function fetchReportDateBounds(): Promise<{
  min: MonthCursor
  max: MonthCursor
}> {
  // UTC throughout, matching monthDateRange/isFuturePeriod/currentMonthStartUtc.
  // Local getters would disagree with those on the last hours of a month in
  // a negative-offset timezone.
  const now = new Date()
  const currentCursor: MonthCursor = {
    year: now.getUTCFullYear(),
    month: now.getUTCMonth() + 1, // Convert 0-indexed to 1-indexed
  }

  // Earliest time log date and earliest hour block billing month, read in
  // parallel.
  const [[timeLogRow], [hourBlockRow]] = await Promise.all([
    db
      .select({
        earliestDate: sql<string | null>`MIN(${timeLogs.loggedOn})`,
      })
      .from(timeLogs)
      .where(isNull(timeLogs.deletedAt))
      .limit(1),
    db
      .select({
        earliestDate: sql<string | null>`MIN(${hourBlocks.billingMonth})`,
      })
      .from(hourBlocks)
      .where(isNull(hourBlocks.deletedAt))
      .limit(1),
  ])

  // Parse dates and find the overall minimum.
  //
  // These come from raw `MIN(<date column>)` expressions, so postgres.js
  // applies its own date parser and hands back a Date at UTC midnight rather
  // than the declared string. Reading it with local getters rolls back a day
  // in any negative-offset timezone, which moves the earliest cursor into the
  // previous month whenever the first record falls on the 1st — silently
  // hiding a month from the report navigation. Read in UTC to match the
  // stored calendar date. (Handles a plain 'YYYY-MM-DD' string too: that also
  // parses as UTC midnight.)
  const dates: Date[] = []

  for (const value of [timeLogRow?.earliestDate, hourBlockRow?.earliestDate]) {
    if (!value) {
      continue
    }
    const parsed = new Date(value)
    if (!Number.isNaN(parsed.getTime())) {
      dates.push(parsed)
    }
  }

  // If no data found, return current month for both
  if (dates.length === 0) {
    return { min: currentCursor, max: currentCursor }
  }

  // Find the earliest date
  const earliestDate = dates.reduce((a, b) => (a < b ? a : b))

  const minCursor: MonthCursor = {
    year: earliestDate.getUTCFullYear(),
    month: earliestDate.getUTCMonth() + 1,
  }

  // Don't allow future months
  if (compareMonthCursor(minCursor, currentCursor) > 0) {
    return { min: currentCursor, max: currentCursor }
  }

  return { min: minCursor, max: currentCursor }
}

function compareMonthCursor(a: MonthCursor, b: MonthCursor): number {
  const aValue = a.year * 12 + (a.month - 1)
  const bValue = b.year * 12 + (b.month - 1)

  if (aValue < bValue) return -1
  if (aValue > bValue) return 1
  return 0
}
