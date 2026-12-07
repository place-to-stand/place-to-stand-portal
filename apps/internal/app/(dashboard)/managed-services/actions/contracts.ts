'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { assertCan } from '@/lib/auth/permissions'
import { requireUser } from '@/lib/auth/session'
import { MS_ACCEPTED_RISK_DAYS_MAX } from '@/lib/managed-services/constants'
import { testServiceToken } from '@/lib/managed-services/service-tests'
import { MS_SERVICE_VALUES } from '@/lib/managed-services/services'
import {
  activateContract,
  contractOwner,
  createContract,
  getContractSetup,
  markBaseline,
  projectsBelongTo,
  readContractTokens,
  recordConnectionTest,
  saveConnectionToken,
  setContractProjects,
  setPosthogProjects,
  setAcceptedRiskDays,
  setReviewPolicy,
} from '@/lib/queries/managed-services'

type Result = { error?: string }

async function guard() {
  const user = await requireUser()
  assertCan(user, 'managed_services.manage')
  return user
}

const done = () => revalidatePath('/managed-services', 'layout')

const contractId = z.uuid()
const projectIds = z.array(z.uuid()).max(50)
const service = z.enum(MS_SERVICE_VALUES as ['GITHUB', ...string[]])

/**
 * Starts a contract, Setting up, with its projects: for a client company,
 * or with `companyId: null` for our internal projects.
 */
export async function createManagedContract(input: {
  companyId: string | null
  name: string
  projectIds: string[]
}): Promise<Result & { slug?: string }> {
  await guard()
  const parsed = z
    .object({
      companyId: z.uuid().nullable(),
      name: z.string().trim().max(120),
      projectIds: projectIds.min(1),
    })
    .refine(d => d.companyId || d.name, { message: 'name' })
    .safeParse(input)
  if (!parsed.success) {
    return {
      error: input.companyId
        ? 'Pick a company and its projects.'
        : 'Name the contract and pick its projects.',
    }
  }
  const { data } = parsed
  if (!(await projectsBelongTo(data.companyId, data.projectIds))) {
    return {
      error: data.companyId
        ? 'Those projects aren’t this company’s.'
        : 'Those projects aren’t internal.',
    }
  }
  const slug = await createContract(data)
  if (!slug) return { error: 'This company already has a contract.' }
  done()
  return { slug }
}

/** Which of its owner's projects the contract monitors. */
export async function saveContractProjects(input: {
  contractId: string
  projectIds: string[]
}): Promise<Result> {
  await guard()
  const parsed = z.object({ contractId, projectIds }).safeParse(input)
  if (!parsed.success) return { error: 'Pick the projects to monitor.' }
  const { data } = parsed
  const owner = await contractOwner(data.contractId)
  if (!owner) return { error: 'This contract doesn’t exist.' }
  if (!(await projectsBelongTo(owner.companyId, data.projectIds))) {
    return { error: 'Those projects can’t be monitored by this contract.' }
  }
  if (!(await setContractProjects(data.contractId, data.projectIds))) {
    return { error: 'This contract doesn’t exist.' }
  }
  done()
  return {}
}

/** A monitored project's PostHog projects. */
export async function savePosthogProjects(input: {
  contractId: string
  projectId: string
  posthog: { id: string; name: string }[]
}): Promise<Result> {
  await guard()
  const parsed = z
    .object({
      contractId,
      projectId: z.uuid(),
      posthog: z
        .array(
          z.object({
            id: z.string().trim().regex(/^\d+$/, 'A PostHog project id'),
            name: z.string().trim().min(1).max(120),
          })
        )
        .max(20),
    })
    .safeParse(input)
  if (!parsed.success) {
    return { error: 'Each PostHog project needs a numeric id and a name.' }
  }
  const { data } = parsed
  if (
    !(await setPosthogProjects(data.contractId, data.projectId, data.posthog))
  ) {
    return { error: 'That project isn’t monitored.' }
  }
  done()
  return {}
}

/** Tests a service's stored token against everything it will monitor. */
async function runTest(id: string, svc: (typeof MS_SERVICE_VALUES)[number]) {
  const [setup, tokens] = await Promise.all([
    getContractSetup(id),
    readContractTokens(id),
  ])
  const token = tokens[svc]
  const error = !setup
    ? 'This contract doesn’t exist.'
    : !token
      ? 'No token saved.'
      : await testServiceToken(svc, token, setup.apps)
  await recordConnectionTest(id, svc, error)
  return error
}

/** Saves (or replaces) a service's token, then tests it. */
export async function saveServiceToken(input: {
  contractId: string
  service: string
  token: string
}): Promise<Result & { testError?: string | null }> {
  const user = await guard()
  const parsed = z
    .object({ contractId, service, token: z.string().trim().min(8).max(500) })
    .safeParse(input)
  if (!parsed.success) return { error: 'Paste the whole token.' }
  const { data } = parsed
  const svc = data.service as (typeof MS_SERVICE_VALUES)[number]
  if (!(await saveConnectionToken(data.contractId, svc, data.token, user.id))) {
    return { error: 'This contract doesn’t exist.' }
  }
  const testError = await runTest(data.contractId, svc)
  done()
  return { testError }
}

export async function testServiceConnection(input: {
  contractId: string
  service: string
}): Promise<Result & { testError?: string | null }> {
  await guard()
  const parsed = z.object({ contractId, service }).safeParse(input)
  if (!parsed.success) return { error: 'Pick a service.' }
  const testError = await runTest(
    parsed.data.contractId,
    parsed.data.service as (typeof MS_SERVICE_VALUES)[number]
  )
  done()
  return { testError }
}

export async function saveReviewPolicy(input: {
  contractId: string
  policy: string
}): Promise<Result> {
  await guard()
  const parsed = z
    .object({ contractId, policy: z.enum(['required', 'not_required']) })
    .safeParse(input)
  if (!parsed.success) return { error: 'Pick a review policy.' }
  await setReviewPolicy(parsed.data.contractId, parsed.data.policy)
  done()
  return {}
}

export async function saveAcceptedRiskDays(input: {
  contractId: string
  days: number
}): Promise<Result> {
  await guard()
  const parsed = z
    .object({
      contractId,
      days: z.number().int().min(1).max(MS_ACCEPTED_RISK_DAYS_MAX),
    })
    .safeParse(input)
  if (!parsed.success) {
    return {
      error: `Enter a number of days from 1 to ${MS_ACCEPTED_RISK_DAYS_MAX}.`,
    }
  }
  await setAcceptedRiskDays(parsed.data.contractId, parsed.data.days)
  done()
  return {}
}

/** Marks the latest full report, triaged, as the baseline. */
export async function markContractBaseline(input: {
  contractId: string
  runId: string
}): Promise<Result> {
  await guard()
  const parsed = z.object({ contractId, runId: z.uuid() }).safeParse(input)
  if (!parsed.success) return { error: 'Pick a report.' }
  if (!(await markBaseline(parsed.data.contractId, parsed.data.runId))) {
    return { error: 'Only a completed full report can be the baseline.' }
  }
  done()
  return {}
}

/** Activates a contract whose setup is complete: its schedules start. */
export async function activateManagedContract(input: {
  contractId: string
}): Promise<Result> {
  const user = await guard()
  const parsed = z.object({ contractId }).safeParse(input)
  if (!parsed.success) return { error: 'Pick a contract.' }
  if (!(await activateContract(parsed.data.contractId, user.id))) {
    return { error: 'Finish every setup step first.' }
  }
  done()
  return {}
}
