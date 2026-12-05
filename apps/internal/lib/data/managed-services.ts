import 'server-only'

import { cache } from 'react'

import type { AppUser } from '@/lib/auth/session'
import { assertCan } from '@/lib/auth/permissions'
import { NotFoundError } from '@/lib/errors/http'
import {
  countNewReports,
  getContractSetup,
  listContractProjectOptions,
  listContractCandidates,
  getFindingDetail,
  getManagedClientBySlug,
  getMemoryDetail,
  getRunDetail,
  listFindings,
  listManagedClients,
  listMemories,
  listMemoryClients,
  listRuns,
} from '@/lib/queries/managed-services'

/** Managed services: every read is admin-only (`managed_services.manage`). */

/** Contracts whose latest report is New, for the sidebar badge. */
export const fetchNewManagedReportCount = cache(async (user: AppUser) => {
  assertCan(user, 'managed_services.manage')
  return countNewReports()
})

export const fetchManagedClients = cache(async (user: AppUser) => {
  assertCan(user, 'managed_services.manage')
  return listManagedClients()
})

export const fetchManagedClient = cache(async (user: AppUser, slug: string) => {
  assertCan(user, 'managed_services.manage')
  return getManagedClientBySlug(slug)
})

export const fetchManagedRuns = cache(
  async (user: AppUser, contractId: string) => {
    assertCan(user, 'managed_services.manage')
    return listRuns(contractId)
  }
)

export const fetchManagedFindings = cache(
  async (user: AppUser, contractId: string) => {
    assertCan(user, 'managed_services.manage')
    return listFindings(contractId)
  }
)

export const fetchManagedMemories = cache(
  async (user: AppUser, contractId: string) => {
    assertCan(user, 'managed_services.manage')
    return listMemories(contractId)
  }
)

export const fetchFindingDetail = cache(async (user: AppUser, id: string) => {
  assertCan(user, 'managed_services.manage')
  const finding = await getFindingDetail(id)
  if (!finding) throw new NotFoundError('Finding not found')
  return finding
})

export const fetchRunDetail = cache(async (user: AppUser, id: string) => {
  assertCan(user, 'managed_services.manage')
  const run = await getRunDetail(id)
  if (!run) throw new NotFoundError('Run not found')
  return run
})

export const fetchMemoryDetail = cache(async (user: AppUser, id: string) => {
  assertCan(user, 'managed_services.manage')
  const memory = await getMemoryDetail(id)
  if (!memory) throw new NotFoundError('Memory not found')
  return memory
})

export const fetchMemoryClients = cache(async (user: AppUser) => {
  assertCan(user, 'managed_services.manage')
  return listMemoryClients()
})

export const fetchContractSetup = cache(
  async (user: AppUser, contractId: string) => {
    assertCan(user, 'managed_services.manage')
    return getContractSetup(contractId)
  }
)

export const fetchContractCandidates = cache(async (user: AppUser) => {
  assertCan(user, 'managed_services.manage')
  return listContractCandidates()
})

export const fetchContractProjectOptions = cache(
  async (user: AppUser, contractId: string) => {
    assertCan(user, 'managed_services.manage')
    return listContractProjectOptions(contractId)
  }
)
