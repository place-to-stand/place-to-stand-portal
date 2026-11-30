import { currentBillingTypeSql } from '@pts/db/terms'
import { isClientCompany } from '@pts/db/client-state'
import 'server-only'

import { and, asc, eq, isNull, or, sql } from 'drizzle-orm'

import type { AppUser } from '@/lib/auth/session'
import { assertCan } from '@/lib/auth/permissions'
import { roleCan, type Capability } from '@/lib/auth/capabilities'
import { db } from '@/lib/db'
import { companies, contacts, projects } from '@/lib/db/schema'
import { createSearchPattern } from '@/lib/pagination/cursor'
import {
  companySheetHref,
  contactSheetHref,
  projectSheetHref,
  projectTasksHref,
} from '@/lib/sheets/hrefs'

import {
  matchCondition,
  matchLimit,
  projectClientLabel,
  type PaletteMatch,
  searchPaletteHourBlocks,
  searchPaletteInvoices,
  searchPaletteLeads,
  searchPaletteSubmissions,
  searchPaletteTasks,
  visibleProjectCondition,
} from './command-palette-records'
import type {
  PaletteGroupKey,
  PaletteRecord,
  PaletteSearchResult,
} from '@/lib/command-palette/types'
import type { RecentRef } from '@/lib/command-palette/recent-items-utils'

/**
 * ⌘K palette record search: every kind of record with a sheet, each result
 * opening it. Matching uses `createSearchPattern`, like the list searches.
 * Admin-only (`portal.command_palette`), so beyond hiding other people's
 * PERSONAL projects there are no per-record visibility rules.
 */
export async function searchCommandPalette(
  user: AppUser,
  query: string
): Promise<PaletteSearchResult> {
  assertCan(user, 'portal.command_palette')
  const match: PaletteMatch = {
    kind: 'search',
    pattern: createSearchPattern(query),
  }

  const [
    companyResults,
    people,
    projectResults,
    leads,
    tasks,
    invoices,
    hourBlocks,
    submissions,
  ] = await Promise.all([
    searchCompanies(match),
    searchPeople(match, roleCan(user.role, 'settings.users')),
    searchProjects(match, user),
    searchPaletteLeads(match),
    searchPaletteTasks(match, user),
    searchPaletteInvoices(match),
    searchPaletteHourBlocks(match),
    searchPaletteSubmissions(match),
  ])

  return {
    companies: companyResults,
    people,
    leads,
    submissions,
    projects: projectResults,
    tasks,
    invoices,
    hourBlocks,
  }
}

/** Every live company; clients carry the client dot and their billing type. */
async function searchCompanies(match: PaletteMatch): Promise<PaletteRecord[]> {
  const rows = await db
    .select({
      id: companies.id,
      name: companies.name,
      isClient: sql<boolean>`${isClientCompany()}`,
      billingType: sql<
        'prepaid' | 'net_30' | null
      >`case when ${isClientCompany()} then ${currentBillingTypeSql()} end`,
    })
    .from(companies)
    .where(
      and(
        isNull(companies.deletedAt),
        matchCondition(
          match,
          companies.id,
          pattern => sql`${companies.name} ILIKE ${pattern}`
        )
      )
    )
    .orderBy(asc(sql`lower(${companies.name})`))
    .limit(matchLimit(match))

  return rows.map(row => ({
    id: row.id,
    title: row.name,
    detail: null,
    href: companySheetHref(row.id),
    entity: row.isClient ? 'client' : 'company',
    billingType: row.isClient ? row.billingType : null,
  }))
}

/**
 * People by name or email. The sign-in dot shows only to viewers who manage
 * sign-ins.
 */
async function searchPeople(
  match: PaletteMatch,
  seesSignIns: boolean
): Promise<PaletteRecord[]> {
  const rows = await db
    .select({
      id: contacts.id,
      name: contacts.name,
      email: contacts.email,
      hasSignIn: sql<boolean>`exists (
        select 1 from users u
        where u.id = ${sql.raw('"contacts"."user_id"')}
          and u.deleted_at is null and u.disabled_at is null
      )`,
    })
    .from(contacts)
    .where(
      and(
        isNull(contacts.deletedAt),
        matchCondition(match, contacts.id, pattern =>
          or(
            sql`${contacts.name} ILIKE ${pattern}`,
            sql`${contacts.email} ILIKE ${pattern}`
          )
        )
      )
    )
    .orderBy(asc(contacts.name))
    .limit(matchLimit(match))

  return rows.map(row => ({
    id: row.id,
    title: row.name,
    detail: row.email,
    href: contactSheetHref(row.id),
    entity: seesSignIns && row.hasSignIn ? 'user' : 'contact',
  }))
}

/**
 * Projects by name, slug or client name; each opens its board, or its
 * sheet when the board can't be addressed.
 */
async function searchProjects(
  match: PaletteMatch,
  user: AppUser
): Promise<PaletteRecord[]> {
  const rows = await db
    .select({
      id: projects.id,
      name: projects.name,
      slug: projects.slug,
      type: projects.type,
      clientName: companies.name,
      // As for tasks: a board URL only while the company is billed.
      clientSlug: sql<
        string | null
      >`case when ${isClientCompany()} then ${companies.slug} end`,
    })
    .from(projects)
    .leftJoin(companies, eq(projects.companyId, companies.id))
    .where(
      and(
        isNull(projects.deletedAt),
        visibleProjectCondition(user),
        matchCondition(match, projects.id, pattern =>
          or(
            sql`${projects.name} ILIKE ${pattern}`,
            sql`${projects.slug} ILIKE ${pattern}`,
            sql`${companies.name} ILIKE ${pattern}`
          )
        )
      )
    )
    .orderBy(asc(companies.name), asc(projects.name))
    .limit(matchLimit(match))

  return rows.map(row => ({
    id: row.id,
    title: row.name,
    detail: projectClientLabel(row.type, row.clientName),
    href:
      projectTasksHref({
        projectSlug: row.slug,
        projectType: row.type,
        clientSlug: row.clientSlug,
      }) ?? projectSheetHref(row.id),
    entity: 'project',
    // Found by slug alone, the row would otherwise be filtered out on screen.
    keywords: row.slug ? [row.slug] : [],
  }))
}

/**
 * Which recent items a viewer gets back: each kind follows the capability
 * that opens its sheet, and the kinds only record search reaches (projects,
 * tasks, billing) stay with record search's admins.
 */
const RECENT_GROUP_CAPABILITY: Record<PaletteGroupKey, Capability> = {
  companies: 'companies.manage',
  people: 'contacts.manage',
  leads: 'leads.manage',
  submissions: 'submissions.manage',
  projects: 'portal.command_palette',
  tasks: 'portal.command_palette',
  invoices: 'portal.command_palette',
  hourBlocks: 'portal.command_palette',
}

/**
 * The records behind someone's recent items (kept in their browser), drawn
 * as ⌘K results, in the order given. Archived records, and kinds the viewer
 * can't open, drop out.
 */
export async function recentPaletteRecords(
  user: AppUser,
  refs: RecentRef[]
): Promise<Array<PaletteRecord & { group: PaletteGroupKey }>> {
  assertCan(user, 'portal.recent_items')
  const ids = (group: PaletteGroupKey): PaletteMatch | null => {
    if (!roleCan(user.role, RECENT_GROUP_CAPABILITY[group])) return null
    const wanted = refs.filter(ref => ref.group === group).map(ref => ref.id)
    return wanted.length > 0 ? { kind: 'ids', ids: wanted } : null
  }
  const run = async (
    group: PaletteGroupKey,
    query: (match: PaletteMatch) => Promise<PaletteRecord[]>
  ) => {
    const match = ids(group)
    if (!match) return []
    const rows = await query(match)
    return rows.map(row => ({ ...row, group }))
  }

  const found = (
    await Promise.all([
      run('companies', searchCompanies),
      run('people', match =>
        searchPeople(match, roleCan(user.role, 'settings.users'))
      ),
      run('projects', match => searchProjects(match, user)),
      run('leads', searchPaletteLeads),
      run('tasks', match => searchPaletteTasks(match, user)),
      run('invoices', searchPaletteInvoices),
      run('hourBlocks', searchPaletteHourBlocks),
      run('submissions', searchPaletteSubmissions),
    ])
  ).flat()

  // A client's billing type is admin-only, like everywhere else.
  const seesBilling = roleCan(user.role, 'clients.manage')
  const byKey = new Map(
    found.map(row => [
      `${row.group}:${row.id}`,
      seesBilling ? row : { ...row, billingType: null },
    ])
  )
  return refs.flatMap(ref => byKey.get(`${ref.group}:${ref.id}`) ?? [])
}
