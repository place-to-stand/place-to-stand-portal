import 'server-only'

import {
  fetchFindingDetail,
  fetchMemoryClients,
  fetchMemoryDetail,
  fetchRunDetail,
} from '@/lib/data/managed-services'
import { NotFoundError } from '@/lib/errors/http'

import { NEW_SHEET_VALUE } from '../entities'
import type { SheetInitResolver } from './resolvers'

/** Managed-services sheets: findings and runs come from the runner; memories are written here. */

export const resolveFindingInit: SheetInitResolver<'finding'> = async (
  user,
  id
) => {
  if (id === NEW_SHEET_VALUE) {
    throw new NotFoundError('Findings come from the managed-services runner')
  }
  return { finding: await fetchFindingDetail(user, id) }
}

export const resolveRunInit: SheetInitResolver<'run'> = async (user, id) => {
  if (id === NEW_SHEET_VALUE) {
    throw new NotFoundError('Runs come from the managed-services runner')
  }
  return { run: await fetchRunDetail(user, id) }
}

export const resolveMemoryInit: SheetInitResolver<'memory'> = async (
  user,
  id
) => {
  const clients = await fetchMemoryClients(user)
  if (id === NEW_SHEET_VALUE) {
    return { memory: null, clients }
  }
  return { memory: await fetchMemoryDetail(user, id), clients }
}
