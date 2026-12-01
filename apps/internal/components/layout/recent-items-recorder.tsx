'use client'

import { useEffect } from 'react'
import { useSearchParams } from 'next/navigation'

import { useViewerAccess } from '@/components/providers/viewer-access-provider'
import { roleCan } from '@/lib/auth/capabilities'
import { rememberRecent } from '@/lib/command-palette/recent-items'
import {
  RECENT_GROUP_BY_SHEET,
  type RecentRef,
} from '@/lib/command-palette/recent-items-utils'
import { UUID_PATTERN } from '@/lib/sheets/entities'
import { parseSheetStack } from '@/lib/sheets/stack'

/**
 * Notes each record sheet as it opens (the top of the stack), for recent
 * items. Mounted once, in the dashboard layout.
 */
export function RecentItemsRecorder() {
  const searchParams = useSearchParams()
  const { userId, role } = useViewerAccess()
  const enabled = Boolean(
    userId && role && roleCan(role, 'portal.recent_items')
  )
  const top = parseSheetStack(new URLSearchParams(searchParams.toString()))
    .filter(item => UUID_PATTERN.test(item.value))
    .at(-1)
  const group = top ? (RECENT_GROUP_BY_SHEET[top.entity] ?? null) : null
  const id = top?.value ?? null

  useEffect(() => {
    if (enabled && userId && group && id) {
      rememberRecent(userId, { group, id })
    }
  }, [enabled, userId, group, id])

  return null
}

/** Notes a record shown as a page of its own (a project's board). */
export function RememberRecent({ group, id }: RecentRef) {
  const { userId, role } = useViewerAccess()
  const enabled = Boolean(
    userId && role && roleCan(role, 'portal.recent_items')
  )
  useEffect(() => {
    if (enabled && userId) rememberRecent(userId, { group, id })
  }, [enabled, userId, group, id])
  return null
}
