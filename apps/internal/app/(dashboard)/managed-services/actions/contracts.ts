'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { assertCan } from '@/lib/auth/permissions'
import { requireUser } from '@/lib/auth/session'
import { testServiceToken } from '@/lib/managed-services/service-tests'
import { MS_SERVICE_VALUES } from '@/lib/managed-services/services'
import {
  activateContract,
  createContract,
  getContractSetup,
  markBaseline,
  projectsBelongTo,
  readContractTokens,
  recordConnectionTest,
  saveConnectionToken,
  setContractProjects,
  setPosthogProjects,
  setReviewPolicy,
} from '@/lib/queries/managed-services'

type Result = { error?: string }

async function guard() {
  const user = await requireUser()
  assertCan(user, 'managed_services.manage')
  return user
}

const done = () => revalidatePath('/managed-services', 'layout')

const companyId = z.uuid()
const projectIds = z.array(z.uuid()).max(50)
const service = z.enum(MS_SERVICE_VALUES as ['GITHUB', ...string[]])

/** Starts a contract for a company: Setting up, with its projects. */
export async function createManagedContract(input: {
  companyId: string
  projectIds: string[]
}): Promise<Result & { slug?: string }> {
  await guard()
  const parsed = z
    .object({ companyId, projectIds: projectIds.min(1) })
    .safeParse(input)
  if (!parsed.success) return { error: 'Pick a company and its projects.' }
  const { data } = parsed
  if (!(await projectsBelongTo(data.companyId, data.projectIds))) {
    return { error: 'Those projects aren’t this company’s.' }
  }
  const slug = await createContract(data)
  if (!slug) return { error: 'This company already has a contract.' }
  done()
  return { slug }
}

/** Which of the company's projects the contract monitors. */
export async function saveContractProjects(input: {
  companyId: string
  projectIds: string[]
}): Promise<Result> {
  await guard()
  const parsed = z.object({ companyId, projectIds }).safeParse(input)
  if (!parsed.success) return { error: 'Pick the projects to monitor.' }
  const { data } = parsed
  if (!(await projectsBelongTo(data.companyId, data.projectIds))) {
    return { error: 'Those projects aren’t this company’s.' }
  }
  if (!(await setContractProjects(data.companyId, data.projectIds))) {
    return { error: 'This client isn’t monitored.' }
  }
  done()
  return {}
}

/** A monitored project's PostHog projects. */
export async function savePosthogProjects(input: {
  companyId: string
  projectId: string
  posthog: { id: string; name: string }[]
}): Promise<Result> {
  await guard()
  const parsed = z
    .object({
      companyId,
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
    !(await setPosthogProjects(data.companyId, data.projectId, data.posthog))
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
    ? 'This client isn’t monitored.'
    : !token
      ? 'No token saved.'
      : await testServiceToken(svc, token, setup.apps)
  await recordConnectionTest(id, svc, error)
  return error
}

/** Saves (or replaces) a service's token, then tests it. */
export async function saveServiceToken(input: {
  companyId: string
  service: string
  token: string
}): Promise<Result & { testError?: string | null }> {
  const user = await guard()
  const parsed = z
    .object({ companyId, service, token: z.string().trim().min(8).max(500) })
    .safeParse(input)
  if (!parsed.success) return { error: 'Paste the whole token.' }
  const { data } = parsed
  const svc = data.service as (typeof MS_SERVICE_VALUES)[number]
  if (!(await saveConnectionToken(data.companyId, svc, data.token, user.id))) {
    return { error: 'This client isn’t monitored.' }
  }
  const testError = await runTest(data.companyId, svc)
  done()
  return { testError }
}

export async function testServiceConnection(input: {
  companyId: string
  service: string
}): Promise<Result & { testError?: string | null }> {
  await guard()
  const parsed = z.object({ companyId, service }).safeParse(input)
  if (!parsed.success) return { error: 'Pick a service.' }
  const testError = await runTest(
    parsed.data.companyId,
    parsed.data.service as (typeof MS_SERVICE_VALUES)[number]
  )
  done()
  return { testError }
}

export async function saveReviewPolicy(input: {
  companyId: string
  policy: string
}): Promise<Result> {
  await guard()
  const parsed = z
    .object({ companyId, policy: z.enum(['required', 'not_required']) })
    .safeParse(input)
  if (!parsed.success) return { error: 'Pick a review policy.' }
  await setReviewPolicy(parsed.data.companyId, parsed.data.policy)
  done()
  return {}
}

/** Marks the latest full report, triaged, as the baseline. */
export async function markContractBaseline(input: {
  companyId: string
  runId: string
}): Promise<Result> {
  await guard()
  const parsed = z.object({ companyId, runId: z.uuid() }).safeParse(input)
  if (!parsed.success) return { error: 'Pick a report.' }
  if (!(await markBaseline(parsed.data.companyId, parsed.data.runId))) {
    return { error: 'Only a completed full report can be the baseline.' }
  }
  done()
  return {}
}

/** Activates a contract whose setup is complete: its schedules start. */
export async function activateManagedContract(input: {
  companyId: string
}): Promise<Result> {
  const user = await guard()
  const parsed = z.object({ companyId }).safeParse(input)
  if (!parsed.success) return { error: 'Pick a client.' }
  if (!(await activateContract(parsed.data.companyId, user.id))) {
    return { error: 'Finish every setup step first.' }
  }
  done()
  return {}
}
