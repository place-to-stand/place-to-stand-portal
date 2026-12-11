import 'server-only'

import { after } from 'next/server'

import {
  getContractSetup,
  readContractTokens,
  recordConnectionTest,
} from '@/lib/queries/managed-services'
import { listProjectContracts } from '@/lib/queries/managed-services/setup-signals'

import { testServiceToken } from './service-tests'
import type { MsService } from './services'
import { msNeededServices } from './setup'
import type { MsApp } from './types'

/**
 * Testing a contract's stored tokens and recording the result, as the Test
 * button does. Callers guard: nothing here checks who asks.
 */

/** Tests one service's stored token against everything it will monitor. */
export async function testContractService(
  contractId: string,
  service: MsService
) {
  const [setup, tokens] = await Promise.all([
    getContractSetup(contractId),
    readContractTokens(contractId),
  ])
  return setup
    ? testAndRecord(contractId, service, tokens[service], setup.apps)
    : 'This contract doesn’t exist.'
}

async function testAndRecord(
  contractId: string,
  service: MsService,
  token: string | undefined,
  apps: readonly MsApp[]
) {
  const error = token
    ? await testServiceToken(service, token, apps)
    : 'No token saved.'
  await recordConnectionTest(contractId, service, error)
  return error
}

/**
 * Re-tests a contract's connected services after what they monitor changed
 * (only `services`, when given), so Setup doesn't keep showing a pass from
 * before. Run it after the change commits: it never throws, and a service
 * with nothing left to monitor is left alone.
 */
export async function retestContractServices(
  contractId: string,
  services?: readonly MsService[]
) {
  try {
    const [setup, tokens] = await Promise.all([
      getContractSetup(contractId),
      readContractTokens(contractId),
    ])
    if (!setup) return
    const needed = msNeededServices(setup.apps)
    const due = setup.connections
      .map(c => c.service)
      .filter(s => needed.includes(s) && (!services || services.includes(s)))
    await Promise.all(
      due.map(s =>
        testAndRecord(contractId, s, tokens[s], setup.apps).catch(error => {
          console.error(`Managed services: re-testing ${s} failed`, error)
        })
      )
    )
  } catch (error) {
    console.error('Managed services: re-testing services failed', error)
  }
}

/** Re-tests `services` for every contract that monitors the project. */
export async function retestProjectContracts(
  projectId: string,
  services: readonly MsService[]
) {
  if (!services.length) return
  try {
    const contracts = await listProjectContracts(projectId)
    await Promise.all(contracts.map(c => retestContractServices(c, services)))
  } catch (error) {
    console.error('Managed services: re-testing services failed', error)
  }
}

/**
 * After a project sheet save commits: re-tests, for every contract that
 * monitors the project, the services whose links it added or removed. It
 * runs after the response (`after`), so a slow or failed test never holds
 * up or fails the save.
 */
export function retestAfterLinkChanges(
  projectId: string,
  links: {
    linkedRepos: readonly unknown[]
    unlinkedRepos: readonly unknown[]
    linkedIntegrations: readonly { provider: MsService }[]
    unlinkedIntegrations: readonly { provider: MsService }[]
  }
) {
  const services = new Set<MsService>(
    [...links.linkedIntegrations, ...links.unlinkedIntegrations].map(
      l => l.provider
    )
  )
  if (links.linkedRepos.length || links.unlinkedRepos.length) {
    services.add('GITHUB')
  }
  if (!services.size) return
  after(() => retestProjectContracts(projectId, [...services]))
}
