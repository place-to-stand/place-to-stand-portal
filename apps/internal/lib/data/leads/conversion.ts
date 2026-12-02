import { currentBillingTypeSql } from '@pts/db/terms'
import {
  clientEndedAtSql,
  isClientCompany,
  wasClientCompany,
} from '@pts/db/client-state'
import 'server-only'

import { and, eq, isNull, sql } from 'drizzle-orm'

import type { AppUser } from '@/lib/auth/session'
import { assertAdmin } from '@/lib/auth/permissions'
import { db } from '@/lib/db'
import { companies, contacts, leads } from '@/lib/db/schema'
import { NotFoundError } from '@/lib/errors/http'
import { fetchProjectsForClient } from '@/lib/data/clients'
import type { LeadConversionSummary } from '@/lib/leads/types'

/**
 * What a converted lead became. The client is the lead's company; the
 * contact is the lead's own contact (live), and projects are the client's
 * live projects. Nothing ties a project to the lead, so a client that already
 * existed can show work that predates the lead.
 *
 * Returns null when the lead isn't converted. Archived leads still resolve,
 * since their sheet opens from the leads archive.
 */
export async function fetchLeadConversionSummary(
  user: AppUser,
  leadId: string
): Promise<LeadConversionSummary | null> {
  assertAdmin(user)

  const [lead] = await db
    .select({
      convertedToClientId: sql<
        string | null
      >`case when ${leads.convertedAt} is not null then ${leads.companyId} end`,
      contactId: leads.contactId,
    })
    .from(leads)
    .where(eq(leads.id, leadId))
    .limit(1)

  if (!lead) {
    throw new NotFoundError('Lead not found')
  }

  const companyId = lead.convertedToClientId
  if (!companyId) return null

  const [clientRows, contactRows, projectRows] = await Promise.all([
    db
      .select({
        id: companies.id,
        name: companies.name,
        slug: companies.slug,
        companyId: companies.id,
        deletedAt: clientEndedAtSql,
        billingType: sql<
          'prepaid' | 'net_30' | null
        >`case when ${isClientCompany()} then ${currentBillingTypeSql()} end`,
      })
      .from(companies)
      .where(and(wasClientCompany(), eq(companies.id, companyId)))
      .limit(1),
    db
      .select({
        id: contacts.id,
        name: contacts.name,
        email: contacts.email,
      })
      .from(contacts)
      .where(and(eq(contacts.id, lead.contactId), isNull(contacts.deletedAt)))
      .limit(1),
    // With task counts, for the cards' second line.
    fetchProjectsForClient(user, companyId),
  ])

  const client = clientRows[0]
  if (!client) return null

  return {
    client: {
      id: client.id,
      name: client.name,
      slug: client.slug,
      companyId: client.companyId,
      archived: client.deletedAt !== null,
      billingType: client.billingType ?? null,
    },
    contact: contactRows[0] ?? null,
    projects: projectRows.map(project => ({
      id: project.id,
      name: project.name,
      slug: project.slug,
      status: project.status,
      doneTasks: project.doneTasks,
      totalTasks: project.totalTasks,
    })),
  }
}
