// permission: activity.read_crm — canReadActivity narrows it per role
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

import { countActivityLogs, fetchActivityLogs } from '@/lib/activity/queries'
import {
  ACTIVITY_TARGET_TYPES,
  isActivityVerbGroup,
  type ActivityTargetType,
} from '@/lib/activity/types'
import { getCurrentUser } from '@/lib/auth/session'
import { ForbiddenError } from '@/lib/errors/http'

const VALID_TARGET_TYPES: readonly ActivityTargetType[] = ACTIVITY_TARGET_TYPES

const isActivityTargetType = (
  value: string | null
): value is ActivityTargetType => {
  if (!value) {
    return false
  }

  return VALID_TARGET_TYPES.includes(value as ActivityTargetType)
}

export async function GET(request: NextRequest) {
  const user = await getCurrentUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const url = new URL(request.url)
  const params = url.searchParams

  const targetTypeParams = params.getAll('targetType').filter(Boolean)
  const legacyTargetTypeParam = params.get('targetType')
  const targetId = params.get('targetId')
  const projectId = params.get('projectId')
  const companyId = params.get('companyId')
  const cursor = params.get('cursor')
  const limitParam = params.get('limit')
  const verbGroupParam = params.get('verbGroup')
  if (verbGroupParam !== null && !isActivityVerbGroup(verbGroupParam)) {
    return NextResponse.json(
      { error: 'Unsupported activity verb group.' },
      { status: 400 }
    )
  }
  const verbGroup = verbGroupParam ?? undefined

  const requestedTargetTypes = targetTypeParams.length
    ? targetTypeParams
    : legacyTargetTypeParam
      ? [legacyTargetTypeParam]
      : []

  if (!requestedTargetTypes.length && !targetId && !projectId && !companyId) {
    return NextResponse.json(
      { error: 'A target filter is required.' },
      { status: 400 }
    )
  }

  let targetType: ActivityTargetType | ActivityTargetType[] | undefined

  if (requestedTargetTypes.length) {
    const invalid = requestedTargetTypes.filter(
      value => !isActivityTargetType(value)
    )

    if (invalid.length) {
      return NextResponse.json(
        { error: 'Unsupported activity target type.' },
        { status: 400 }
      )
    }

    targetType =
      requestedTargetTypes.length === 1
        ? (requestedTargetTypes[0] as ActivityTargetType)
        : (requestedTargetTypes as ActivityTargetType[])
  }

  let limit: number | undefined

  if (limitParam) {
    const parsed = Number.parseInt(limitParam, 10)

    if (!Number.isFinite(parsed) || parsed <= 0) {
      return NextResponse.json(
        { error: 'Limit must be a positive integer.' },
        { status: 400 }
      )
    }

    limit = parsed
  }

  try {
    // `count=1` answers how many rows the feed holds (a sheet's collapsed
    // Activity header) without loading them.
    if (params.get('count') === '1') {
      const total = await countActivityLogs(user, {
        targetType,
        targetId: targetId ?? undefined,
        projectId: projectId ?? undefined,
        companyId: companyId ?? undefined,
        verbGroup,
      })

      return NextResponse.json({ count: total })
    }

    const result = await fetchActivityLogs(user, {
      targetType,
      targetId: targetId ?? undefined,
      projectId: projectId ?? undefined,
      companyId: companyId ?? undefined,
      cursor: cursor ?? undefined,
      limit,
      verbGroup,
    })

    return NextResponse.json(result)
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    console.error('Failed to resolve activity logs', error)
    return NextResponse.json(
      { error: 'Unable to load activity history.' },
      { status: 500 }
    )
  }
}
